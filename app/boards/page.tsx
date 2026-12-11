import type { Metadata } from "next";
import { BoardsDashboard } from "./boards-dashboard";

export const metadata: Metadata = {
  title: "Tableros | Mi Kanban",
  description: "Tus tableros, favoritos y actividad reciente.",
};

export default function BoardsPage() {
  return <BoardsDashboard />;
}
