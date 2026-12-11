import type { Metadata } from "next";
import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { BoardsDashboard } from "./boards-dashboard";

export const metadata: Metadata = {
  title: "Tableros | Mi Kanban",
  description: "Tus tableros, favoritos y actividad reciente.",
};

export default async function BoardsPage() {
  const session = await getServerSession(authOptions);

  if (!session?.user?.email) {
    redirect("/login");
  }

  return <BoardsDashboard />;
}
