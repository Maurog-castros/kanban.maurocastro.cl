"use server";

import { notFound } from "next/navigation";
import { owner } from "@/lib/board";
import { getDb } from "@/lib/db";
import { history } from "@/lib/journal";
import type { RowDataPacket } from "mysql2/promise";

export async function loadHistory(
  boardId: string,
  list?: string,
  author?: string,
  before?: string,
) {
  const user = await owner(),
    c = await getDb().getConnection();
  try {
    const [[b]] = await c.execute<RowDataPacket[]>(
      `SELECT b.id,b.name FROM boards b JOIN board_members m ON m.board_id=b.id
       WHERE b.slug=? AND m.user_id=? AND b.archived_at IS NULL`,
      [boardId, user],
    );
    if (!b) notFound();
    const [lists] = await c.execute<RowDataPacket[]>(
      "SELECT id,title,archived_at FROM board_lists WHERE board_id=? ORDER BY archived_at IS NOT NULL,position",
      [b.id],
    );
    const name = (id: string) => lists.find((l) => l.id === id)?.title;
    const [authors] = await c.execute<RowDataPacket[]>(
      `SELECT DISTINCT u.id,u.display_name FROM users u
       JOIN (SELECT user_id FROM board_members WHERE board_id=?
       UNION SELECT a.user_id FROM card_activity a JOIN cards t ON t.id=a.card_id JOIN board_lists l ON l.id=t.list_id WHERE l.board_id=?) participants ON participants.user_id=u.id ORDER BY u.display_name`,
      [b.id, b.id],
    );
    const selected = Number.isSafeInteger(Number(author))
      ? Number(author)
      : undefined;
    const data = await history(
      c,
      b.id,
      list,
      undefined,
      Number.isSafeInteger(Number(before)) ? Number(before) : undefined,
      selected || undefined,
    );
    return {
      name: String(b.name),
      lists: lists.map((l) => ({
        id: String(l.id),
        title: String(l.title),
        archived: !!l.archived_at,
      })),
      authors: authors.map((a) => ({
        id: Number(a.id),
        display_name: String(a.display_name),
      })),
      before: data.before ? String(data.before) : null,
      events: data.events.map((e) => ({
        id: Number(e.id),
        card_id: String(e.card_id),
        title: String(e.title),
        archived: !!e.archived,
        actor: String(e.actor),
        user_id: Number(e.user_id),
        actor_type: String(e.actor_type),
        message: String(e.message ?? ""),
        date: new Date(e.stamp * 1000).toLocaleString("es-CL", {
          timeZone: "America/Santiago",
        }),
        route: e.target_list
          ? [
              e.source_list !== e.target_list && name(e.source_list),
              name(e.target_list),
            ]
              .filter(Boolean)
              .join(" → ")
          : "Registro anterior · columna actual: " + name(e.current_list),
      })),
    };
  } finally {
    c.release();
  }
}
