"use server";
import { cardEvents } from "@/lib/card-events";
import { owner, readBoard, type Card } from "@/lib/board";
import { getDb } from "@/lib/db";
import { randomUUID, randomBytes } from "node:crypto";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import type { ResultSetHeader, RowDataPacket } from "mysql2/promise";
import { templates } from "@/lib/templates";

function title(s: string, max = 160) {
  if (!s.trim() || s.length > max) throw Error("Título inválido");
  return s.trim();
}
export async function createBoard(data: FormData) {
  const key = data.get("template");
  const template = templates.find(t => t.id === key);
  if (key !== null && !template) throw Error("Plantilla inválida");
  const user = await owner(),
    slug = randomBytes(13).toString("hex");
  const c = await getDb().getConnection();
  try {
    await c.beginTransaction();
    const [[w]] = await c.execute<RowDataPacket[]>(
      "SELECT id FROM workspaces WHERE owner_id=? AND archived_at IS NULL LIMIT 1",
      [user],
    );
    const [board] = await c.execute<ResultSetHeader>(
      "INSERT INTO boards(public_id,workspace_id,owner_id,slug,name,background_value) VALUES(?,?,?,?,?,?)",
      [slug, w.id, user, slug, title(String(data.get("name") || "")), template?.palette ?? "ocean"],
    );
    await c.execute(
      "INSERT INTO board_members(board_id,user_id,role) VALUES(?,?,'owner')",
      [board.insertId, user],
    );
    if (template) {
      const lists = template.lists.map(([name, ...cards], position) => ({
        id: randomUUID(), name, position, cards,
      }));
      await c.query("INSERT INTO board_lists(id,board_id,title,position) VALUES ?", [
        lists.map(l => [l.id, board.insertId, l.name, l.position]),
      ]);
      if (data.has("examples")) {
        const rows = lists.flatMap(l => l.cards.map((name, position) =>
          [randomUUID(), l.id, name, "", position],
        ));
        if (rows.length) await c.query(
          "INSERT INTO cards(id,list_id,title,description,position) VALUES ?", [rows],
        );
      }
    }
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
      ? "INSERT IGNORE INTO board_stars(user_id,board_id) SELECT ?,b.id FROM boards b JOIN board_members m ON m.board_id=b.id AND m.user_id=? WHERE b.slug=?"
      : "DELETE s FROM board_stars s JOIN boards b ON b.id=s.board_id JOIN board_members m ON m.board_id=b.id AND m.user_id=s.user_id WHERE s.user_id=? AND b.slug=?",
    value ? [user, user, slug] : [user, slug],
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
    const { lists, id, role } = await readBoard(c, user, slug, true);
    if (role === "viewer") throw Error("Solo lectura");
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
            d.labels.some((i) => !Number.isInteger(i) || i < 0 || i > 9) ||
            typeof d.time !== "string" ||
            d.cover < -1 ||
            d.cover > 9 ||
            (d.image &&
              !/^(\/api\/files\/[a-f0-9-]{36}|https:\/\/images\.unsplash\.com\/photo-[\w-]+\?[\w=&-]+)$/.test(
                d.image,
              )) ||
            (d.fields &&
              (!Array.isArray(d.fields) ||
                d.fields.some(
                  (f) =>
                    typeof f.name !== "string" || typeof f.value !== "string",
                ))) ||
            (d.captions &&
              Object.values(d.captions).some((v) => typeof v !== "string")) ||
            (d.start &&
              (!/^\d{4}-\d\d-\d\d$/.test(d.start) ||
                (t.due && d.start > t.due))) ||
            (d.reminder != null &&
              ![-1, 0, 10, 60, 1440].includes(d.reminder)) ||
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
              (x) =>
                typeof x !== "string" ||
                (!/^\/api\/files\/[a-f0-9-]{36}$/.test(x) &&
                  !/^https?:\/\//i.test(x)),
            ) ||
            JSON.stringify(d).length > 50000
          )
            throw Error("Datos inválidos");
          const previous = old.cards.find((x) => x.id === t.id)?.detail;
          for (const url of previous?.links ?? []) {
            if (
              url.startsWith("/api/files/") &&
              !d.links.includes(url) &&
              d.image !== url
            )
              await run("DELETE FROM card_files WHERE id=? AND card_id=?", [
                url.slice(11),
                t.id,
              ]);
          }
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
      "SELECT a.user_id,u.avatar_url,a.id,a.message,a.comment,u.display_name,UNIX_TIMESTAMP(a.created_at) stamp FROM card_activity a JOIN users u ON u.id=a.user_id WHERE a.card_id=? ORDER BY a.id DESC",
      [key],
    );
    const [members] = await c.execute<RowDataPacket[]>(
      "SELECT u.id,u.avatar_url,u.display_name FROM users u JOIN board_members m ON m.user_id=u.id WHERE m.board_id=?",
      [b.id],
    );
    const [reactions] = await c.execute<RowDataPacket[]>(
      "SELECT r.activity_id,r.emoji,COUNT(*) total,MAX(r.user_id=?) mine FROM card_reactions r JOIN card_activity a ON a.id=r.activity_id WHERE a.card_id=? GROUP BY r.activity_id,r.emoji",
      [user, key],
    );
    await c.execute(
      "INSERT INTO card_visits(user_id,card_id) VALUES(?,?) ON DUPLICATE KEY UPDATE viewed=CURRENT_TIMESTAMP",
      [user, key],
    );
    const [recent] = await c.execute<RowDataPacket[]>(
      `SELECT b.name board,b.slug,t.id,t.title COLLATE utf8mb4_unicode_ci AS title,UNIX_TIMESTAMP(v.viewed) stamp FROM card_visits v JOIN cards t ON t.id=v.card_id JOIN board_lists l ON t.list_id=l.id JOIN boards b ON l.board_id=b.id JOIN board_members m ON m.board_id=b.id AND m.user_id=? WHERE v.user_id=? AND t.id<>? AND t.archived_at IS NULL AND l.archived_at IS NULL AND b.archived_at IS NULL
    UNION ALL SELECT b.name,b.slug,NULL,b.name,UNIX_TIMESTAMP(v.last_viewed_at) FROM board_visits v JOIN boards b ON v.board_id=b.id JOIN board_members m ON m.board_id=b.id AND m.user_id=? WHERE v.user_id=? AND b.archived_at IS NULL ORDER BY stamp DESC LIMIT 20`,
      [user, user, key, user, user],
    );
    return {
      recent: recent.map((r) => ({
        title: String(r.title),
        board: String(r.board),
        href:
          "/boards/" +
          encodeURIComponent(r.slug) +
          (r.id ? "?card=" + r.id : ""),
        stamp: Number(r.stamp) * 1000,
      })),
      events: events.map((x) => ({
        id: Number(x.id),
        avatar: String(x.avatar_url || ""),
        mine: x.user_id === user,
        reactions: reactions
          .filter((r) => r.activity_id === x.id)
          .map((r) => ({
            emoji: String(r.emoji),
            count: Number(r.total),
            mine: !!r.mine,
          })),
        text: String(x.message),
        comment: !!x.comment,
        name: String(x.display_name),
        stamp: Number(x.stamp),
      })),
      members: members.map((x) => ({
        id: Number(x.id),
        avatar: String(x.avatar_url || ""),
        name: String(x.display_name),
      })),
    };
  } finally {
    c.release();
  }
}
export async function commentAction(
  slug: string,
  key: string,
  id: number,
  action: "edit" | "delete" | "react",
  value: string,
) {
  const user = await owner(),
    c = await getDb().getConnection();
  try {
    await c.beginTransaction();
    const b = await readBoard(c, user, slug, true);
    if (b.role === "viewer") throw Error("Solo lectura");
    if (!b.lists.some((l) => l.cards.some((t) => t.id === key))) throw Error();
    const [[a]] = await c.execute<RowDataPacket[]>(
      "SELECT user_id FROM card_activity WHERE id=? AND card_id=? AND comment=1 FOR UPDATE",
      [id, key],
    );
    if (!a) throw Error();
    if (action === "react") {
      const args = [id, user, title(value, 16)];
      const [rows] = await c.execute<RowDataPacket[]>(
        "SELECT 1 FROM card_reactions WHERE activity_id=? AND user_id=? AND emoji=?",
        args,
      );
      await c.execute(
        rows.length
          ? "DELETE FROM card_reactions WHERE activity_id=? AND user_id=? AND emoji=?"
          : "INSERT INTO card_reactions(activity_id,user_id,emoji) VALUES(?,?,?)",
        args,
      );
    } else if (a.user_id === user) {
      if (action === "edit")
        await c.execute("UPDATE card_activity SET message=? WHERE id=?", [
          title(value, 4000),
          id,
        ]);
      if (action === "delete")
        await c.execute("DELETE FROM card_activity WHERE id=?", [id]);
    } else throw Error();
    await c.commit();
  } catch (e) {
    await c.rollback();
    throw e;
  } finally {
    c.release();
  }
  return activity(slug, key);
}
export async function upload(slug: string, key: string, data: FormData) {
  const user = await owner(),
    file = data.get("file");
  if (!(file instanceof File) || !file.size || file.size > 850000)
    throw Error();
  const buf = Buffer.from(await file.arrayBuffer()),
    sig = buf.toString("hex", 0, 8);
  const mime = sig.startsWith("ffd8ff")
    ? "image/jpeg"
    : sig === "89504e470d0a1a0a"
      ? "image/png"
      : buf.toString("ascii", 0, 4) === "RIFF" &&
          buf.toString("ascii", 8, 12) === "WEBP"
        ? "image/webp"
        : "application/octet-stream";
  const c = await getDb().getConnection(),
    id = randomUUID();
  try {
    const b = await readBoard(c, user, slug);
    if (b.role === "viewer") throw Error("Solo lectura");
    if (!b.lists.some((l) => l.cards.some((t) => t.id === key))) throw Error();
    await c.execute(
      "DELETE f FROM card_files f LEFT JOIN card_detail d ON f.card_id=d.card_id WHERE f.card_id=? AND f.created_at<NOW()-INTERVAL 1 DAY AND (d.data IS NULL OR LOCATE(f.id,d.data)=0)",
      [key],
    );
    await c.execute(
      "INSERT INTO card_files(id,card_id,filename,mime,content) VALUES(?,?,?,?,?)",
      [id, key, file.name.slice(0, 255), mime, buf],
    );
    return { url: "/api/files/" + id, image: mime.startsWith("image") };
  } finally {
    c.release();
  }
}
