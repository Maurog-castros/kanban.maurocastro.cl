import type { RowDataPacket } from "mysql2/promise";
import { owner, readBoard } from "@/lib/board";
import { getDb } from "@/lib/db";
import { readDependencies } from "@/lib/gantt";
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
    const [[shared]] = await c.execute<RowDataPacket[]>(
      "SELECT EXISTS(SELECT 1 FROM board_shares WHERE board_id=?) on_",
      [b.id],
    );
    return (
      <Gantt
        key={boardId}
        slug={boardId}
        name={b.name}
        lists={b.lists}
        deps={await readDependencies(c, b.id)}
        palette={b.preferences.palette}
        mode={b.role === "owner" ? "owner" : b.role === "editor" ? "edit" : "view"}
        shared={Boolean(shared.on_)}
      />
    );
  } finally {
    c.release();
  }
}
