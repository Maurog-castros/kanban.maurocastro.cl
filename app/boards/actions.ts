"use server";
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
  | { type: "save"; card: Card; list: string }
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
      if (!t.id)
        await run(
          "INSERT INTO cards(title,description,due_date,completed,id,list_id,position) VALUES(?,?,?,?,?,?,?)",
          [...values, randomUUID(), a.list, cards.length],
        );
      else if (cards.some((x) => x.id === t.id))
        await run(
          "UPDATE cards SET title=?,description=?,due_date=?,completed=? WHERE id=?",
          [...values, t.id],
        );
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
