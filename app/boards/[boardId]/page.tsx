import { boardMembers, currentUser, readBoard } from "@/lib/board";
import { getDb } from "@/lib/db";
import { redirect, notFound } from "next/navigation";
import type { RowDataPacket } from "mysql2/promise";
import { background } from "@/lib/backgrounds";
import Board from "./board";
import PublicCard from "./public-card";
import type { Detail } from "@/lib/board";
import "./board.css";
export const metadata = { title: "Tablero | Mi Kanban" };
export default async function Page({
  params,
}: {
  params: Promise<{ boardId: string }>;
}) {
  const { boardId } = await params,
    user = await currentUser(),
    c = await getDb().getConnection();
  try {
    const [[member]] = await c.execute<RowDataPacket[]>(
      "SELECT 1 FROM boards b JOIN board_members m ON m.board_id=b.id WHERE b.slug=? AND m.user_id=? AND b.archived_at IS NULL",
      [boardId, user],
    );
    if (!user || !member) {
      const [[board]] = await c.execute<RowDataPacket[]>(
        "SELECT id,name,description,background_value FROM boards WHERE slug=? AND visibility='public' AND archived_at IS NULL", [boardId]);
      if (!board) {
        if (!user) redirect("/login");
        notFound();
      }
      const [rows] = await c.execute<RowDataPacket[]>(
        `SELECT d.data,l.id lane,l.title,t.id card,t.title task,t.description body,t.completed,DATE_FORMAT(t.due_date,'%d/%m/%Y') due
         FROM board_lists l LEFT JOIN cards t ON t.list_id=l.id AND t.archived_at IS NULL
         LEFT JOIN card_detail d ON d.card_id=t.id
         WHERE l.board_id=? AND l.archived_at IS NULL ORDER BY l.position,l.id,t.position,t.id`, [board.id]);
      const lanes = new Map<string, RowDataPacket[]>();
      for (const row of rows) {
        if (!lanes.has(row.lane)) lanes.set(row.lane, []);
        lanes.get(row.lane)!.push(row);
      }
      return <main className="kb publicBoard" style={{background: background(board.background_value)}}>
        <header><h1>{board.name}</h1><small>Público · Solo lectura</small>{!user && <a href="/login">Iniciar sesión</a>}</header>
        {board.description && <p>{board.description}</p>}
        <div className="lanes">{[...lanes].map(([id, items]) =>
          <section key={id}><h2>{items[0].title}</h2><div className="tasks">
            {items.map(t => {
              if (!t.card) return null;
              const detail: Partial<Detail> = (typeof t.data === "string" ? JSON.parse(t.data) : t.data) ?? {};
              // Only send public fields across the client boundary.
              return <PublicCard key={t.card}
                lane={t.title} title={t.task} description={t.body || ""}
                completed={Boolean(t.completed)} due={t.due} start={detail.start} time={detail.time}
                labels={detail.labels ?? []}
                checks={(detail.checks ?? []).map(({ name, items }) => ({
                  name, items: items.map(({ text, done }) => ({ text, done })),
                }))}
              />;
            })}
          </div></section>)}</div>
      </main>;
    }
    const b = await readBoard(c, user, boardId);
    await c.execute(
      "INSERT INTO board_visits(user_id,board_id) VALUES(?,?) ON DUPLICATE KEY UPDATE last_viewed_at=NOW(),visit_count=visit_count+1",
      [user, b.id],
    );
    return (
      <Board userId={Number(user)} members={await boardMembers(c,b.id)} key={boardId} slug={boardId} name={b.name} initial={b.lists} preferences={b.preferences} />
    );
  } finally {
    c.release();
  }
}
