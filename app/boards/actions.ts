"use server";
import { cardEvents } from "@/lib/card-events";
import { owner, readBoard, type Card } from "@/lib/board";
import { getDb } from "@/lib/db";
import { randomUUID, randomBytes } from "node:crypto";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import type { RowDataPacket } from "mysql2/promise";

function title(s: string, max = 160) {
  if (!s.trim() || s.length > max) throw Error("Título inválido");
  return s.trim();
}
export async function createBoard(data: FormData) {
  const user = await owner(),
    slug = randomBytes(13).toString("hex");
  const c = await getDb().getConnection();
  try {
    await c.beginTransaction();
    const [[w]] = await c.execute<RowDataPacket[]>(
      "SELECT id FROM workspaces WHERE owner_id=? AND archived_at IS NULL LIMIT 1",
      [user],
    );
    await c.execute(
      "INSERT INTO boards(public_id,workspace_id,owner_id,slug,name) VALUES(?,?,?,?,?)",
      [slug, w.id, user, slug, title(String(data.get("name") || ""))],
    );
    await c.execute(
      "INSERT INTO board_members(board_id,user_id,role) VALUES(LAST_INSERT_ID(),?,'owner')",
      [user],
    );
    await c.commit();
  } catch (e) {
    await c.rollback();
    throw e;
  } finally {
    c.release();
  }
  revalidatePath("/boards");
  redirect("/boards/" + slug);
}
export async function star(slug: string, value: boolean) {
  const user = await owner();
  await getDb().execute(
    value
      ? "INSERT IGNORE INTO board_stars(user_id,board_id) SELECT owner_id,id FROM boards WHERE owner_id=? AND slug=?"
      : "DELETE s FROM board_stars s JOIN boards b ON b.id=s.board_id AND b.owner_id=s.user_id WHERE s.user_id=? AND b.slug=?",
    [user, slug],
  );
  revalidatePath("/boards");
}
type Change =
  | { type: "list"; title: string; id?: string }
  | {
      type: "save";
      card: Card;
      position?: number;
      list: string;
      detailSave?: boolean;
      comment?: string;
    }
  | { type: "move"; id: string; list?: string; index: number }
  | { type: "archive"; id: string };
export async function change(slug: string, a: Change) {
  const user = await owner(),
    c = await getDb().getConnection();
  try {
    await c.beginTransaction();
    const { lists, id } = await readBoard(c, user, slug, true);
    const run = (q: string, p: (string | number | null)[]) => c.execute(q, p);
    const cards = lists.flatMap((l) => l.cards);
    const has = (key: string) => lists.some((l) => l.id === key);
    const log = (key: string, msg: string, comment = false) =>
      run(
        "INSERT INTO card_activity(card_id,user_id,message,comment) VALUES(?,?,?,?)",
        [key, user, msg, Number(comment)],
      );
    if (a.type === "list") {
      if (!a.id)
        await run(
          "INSERT INTO board_lists(id,board_id,title,position) VALUES(?,?,?,?)",
          [randomUUID(), id, title(a.title), lists.length],
        );
      else if (has(a.id))
        await run("UPDATE board_lists SET title=? WHERE id=?", [
          title(a.title),
          a.id,
        ]);
    } else if (a.type === "save" && has(a.list)) {
      const t = a.card;
      const values = [
        title(t.title, 255),
        t.description.slice(0, 10000),
        t.due || null,
        Number(!!t.completed),
      ];
      if (!t.id) {
        const key = randomUUID();
        await run(
          "INSERT INTO cards(title,description,due_date,completed,id,list_id,position) VALUES(?,?,?,?,?,?,?)",
          [...values, key, a.list, cards.length],
        );
        await log(
          key,
          "añadió esta tarjeta a " + lists.find((l) => l.id === a.list)!.title,
        );
      } else if (cards.some((x) => x.id === t.id)) {
        await run(
          "UPDATE cards SET title=?,description=?,due_date=?,completed=? WHERE id=?",
          [...values, t.id],
        );
        const old = lists.find((l) => l.cards.some((x) => x.id === t.id))!;
        if (old.id !== a.list) {
          await run("UPDATE cards SET list_id=?,position=? WHERE id=?", [
            a.list,
            cards.length,
            t.id,
          ]);
          await log(
            t.id,
            "movió la tarjeta a " + lists.find((l) => l.id === a.list)!.title,
          );
        }
        if (Number.isInteger(a.position)) {
          const ids = lists
            .find((x) => x.id === a.list)!
            .cards.map((x) => x.id)
            .filter((x) => x !== t.id);
          ids.splice(a.position!, 0, t.id);
          for (const [i, key] of ids.entries())
            await run("UPDATE cards SET position=? WHERE id=?", [i, key]);
        }
        const names = new Map<number, string>();
        if (a.detailSave && t.detail) {
          const d = t.detail;
          const [members] = await c.execute<RowDataPacket[]>(
            "SELECT m.user_id,u.display_name FROM board_members m JOIN users u ON u.id=m.user_id WHERE m.board_id=?",
            [id],
          );
          for (const m of members) names.set(m.user_id, m.display_name);
          if (
            d.members.some((m) => !members.some((x) => x.user_id === m)) ||
            !Array.isArray(d.labels) ||
            d.labels.some((i) => !Number.isInteger(i) || i < 0 || i > 5) ||
            typeof d.time !== "string" ||
            !Number.isInteger(d.cover) ||
            !Array.isArray(d.checks) ||
            d.checks.some(
              (g) =>
                typeof g.name !== "string" ||
                !Array.isArray(g.items) ||
                g.items.some(
                  (i) =>
                    typeof i.text !== "string" || typeof i.done !== "boolean",
                ),
            ) ||
            d.links.some(
              (x) => typeof x !== "string" || !/^https?:\/\//i.test(x),
            ) ||
            JSON.stringify(d).length > 50000
          )
            throw Error("Datos inválidos");
          await run(
            "INSERT INTO card_detail(card_id,data) VALUES(?,?) ON DUPLICATE KEY UPDATE data=VALUES(data)",
            [t.id, JSON.stringify(d)],
          );
        }
        if (a.comment?.trim()) await log(t.id, title(a.comment, 4000), true);
        const prev = old.cards.find((x) => x.id === t.id)!;
        const events = cardEvents(
          prev,
          { ...t, detail: a.detailSave ? t.detail : prev.detail },
          names,
        );
        if (
          a.position !== undefined &&
          old.id === a.list &&
          old.cards.indexOf(prev) !== a.position
        )
          events.push("cambió la posición a " + (a.position + 1));
        if (events.length)
          await c.query(
            "INSERT INTO card_activity(card_id,user_id,message) VALUES ?",
            [events.map((msg) => [t.id, user, msg.slice(0, 3000)])],
          );
      } else throw Error("Tarjeta inexistente");
    } else if (a.type === "archive") {
      if (cards.some((x) => x.id === a.id))
        await run("UPDATE cards SET archived_at=NOW() WHERE id=?", [a.id]);
      else if (has(a.id))
        await run("UPDATE board_lists SET archived_at=NOW() WHERE id=?", [
          a.id,
        ]);
    } else if (a.type === "move") {
      const target = a.list ? lists.find((l) => l.id === a.list)?.cards : lists;
      const item = (a.list ? cards : lists).find((x) => x.id === a.id);
      if (!target || !item) throw Error("Destino inválido");
      if (a.list)
        await log(
          a.id,
          "movió la tarjeta en " + lists.find((l) => l.id === a.list)!.title,
        );
      const ids = target.map((x) => x.id).filter((k) => k !== item.id);
      ids.splice(a.index, 0, item.id);
      for (const [i, key] of ids.entries()) {
        if (a.list)
          await run("UPDATE cards SET list_id=?,position=? WHERE id=?", [
            a.list,
            i,
            key,
          ]);
        else
          await run("UPDATE board_lists SET position=? WHERE id=?", [i, key]);
      }
    }
    // Compact positions after moves and archives so new items always append.
    const board = await readBoard(c, user, slug);
    if (a.type === "archive" || a.type === "move") {
      for (const [i, l] of board.lists.entries()) {
        if (a.type === "archive")
          await run("UPDATE board_lists SET position=? WHERE id=?", [i, l.id]);
        for (const [j, t] of l.cards.entries())
          await run("UPDATE cards SET position=? WHERE id=?", [j, t.id]);
      }
    }
    await c.commit();
    return board.lists;
  } catch (e) {
    await c.rollback();
    throw e;
  } finally {
    c.release();
  }
}
export async function activity(slug: string, key: string) {
  const user = await owner(),
    c = await getDb().getConnection();
  try {
    const b = await readBoard(c, user, slug);
    if (!b.lists.some((l) => l.cards.some((t) => t.id === key)))
      throw Error("Tarjeta inexistente");
    const [events] = await c.execute<RowDataPacket[]>(
      "SELECT a.id,a.message,a.comment,u.display_name,UNIX_TIMESTAMP(a.created_at) stamp FROM card_activity a JOIN users u ON u.id=a.user_id WHERE a.card_id=? ORDER BY a.id DESC LIMIT 100",
      [key],
    );
    const [members] = await c.execute<RowDataPacket[]>(
      "SELECT u.id,u.display_name FROM users u JOIN board_members m ON m.user_id=u.id WHERE m.board_id=?",
      [b.id],
    );
    return {
      events: events.map((x) => ({
        id: Number(x.id),
        text: String(x.message),
        comment: !!x.comment,
        name: String(x.display_name),
        stamp: Number(x.stamp),
      })),
      members: members.map((x) => ({
        id: Number(x.id),
        name: String(x.display_name),
      })),
    };
  } finally {
    c.release();
  }
}
