import { owner, readBoard } from "@/lib/board";
import { getDb } from "@/lib/db";
import Gantt from "./gantt";
export const metadata = { title: "Gantt | Mi Kanban" };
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
    return (
      <Gantt
        key={boardId}
        slug={boardId}
        name={b.name}
        lists={b.lists}
        palette={b.preferences.palette}
      />
    );
  } finally {
    c.release();
  }
}
