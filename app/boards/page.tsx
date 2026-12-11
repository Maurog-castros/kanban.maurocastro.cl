import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSafeSession } from "@/lib/session";
import { BoardsDashboard } from "./boards-dashboard";

export const metadata: Metadata = {
  title: "Tableros | Mi Kanban",
  description: "Tus tableros, favoritos y actividad reciente.",
};

export default async function BoardsPage() {
  const session = await getSafeSession();

  if (!session?.user?.email) {
    redirect("/login");
  }

  return <BoardsDashboard />;
}
