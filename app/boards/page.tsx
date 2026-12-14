import type { Metadata } from "next";
import { owner } from "@/lib/board";
import { getDb } from "@/lib/db";
import type { RowDataPacket } from "mysql2/promise";
import { BoardsDashboard } from "./boards-dashboard";

export const metadata: Metadata = {
  title: "Tableros | Mi Kanban",
  description: "Tus tableros, favoritos y actividad reciente.",
};

export default async function BoardsPage() {
  const user = await owner();
  const [rows] = await getDb().execute<RowDataPacket[]>(
    "SELECT b.slug,b.name,b.description,b.background_value,s.board_id starred,v.last_viewed_at recent FROM boards b JOIN board_members m ON m.board_id=b.id AND m.user_id=? LEFT JOIN board_stars s ON s.board_id=b.id AND s.user_id=m.user_id LEFT JOIN board_visits v ON v.board_id=b.id AND v.user_id=m.user_id WHERE b.archived_at IS NULL ORDER BY recent DESC,b.id",
    [user],
  );
  return (
    <BoardsDashboard
      initialBoards={rows.map((r) => ({
        id: r.slug,
        name: r.name,
        description: r.description || "",
        palette: r.background_value,
        starred: !!r.starred,
        recent: !!r.recent,
      }))}
    />
  );
}
