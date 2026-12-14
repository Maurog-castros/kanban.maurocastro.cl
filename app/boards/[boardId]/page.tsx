import { boardMembers, owner, readBoard } from "@/lib/board";
import { getDb } from "@/lib/db";
import Board from "./board";
export const metadata = { title: "Tablero | Mi Kanban" };
export default async function Page({
  params,
}: {
  params: Promise<{ boardId: string }>;
}) {
  const { boardId } = await params,
    user = await owner(),
    c = await getDb().getConnection();
  try {
    const b = await readBoard(c, user, boardId);
    await c.execute(
      "INSERT INTO board_visits(user_id,board_id) VALUES(?,?) ON DUPLICATE KEY UPDATE last_viewed_at=NOW(),visit_count=visit_count+1",
      [user, b.id],
    );
    return (
      <Board members={await boardMembers(c,b.id)} key={boardId} slug={boardId} name={b.name} initial={b.lists} preferences={b.preferences} />
    );
  } finally {
    c.release();
  }
}
