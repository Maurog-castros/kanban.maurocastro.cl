import { notFound } from "next/navigation";
import { getDb } from "@/lib/db";
import { readShared } from "@/lib/gantt";
import Gantt from "../../boards/[boardId]/gantt/gantt";

export const metadata = {
  title: "Gantt compartido | Mi Kanban",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};
// Always read live data: a revoked link must stop working immediately.
export const dynamic = "force-dynamic";

export default async function Shared({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params,
    c = await getDb().getConnection();
  try {
    const b = await readShared(c, token);
    if (!b) notFound();
    return <Gantt slug="" name={b.name} lists={b.lists} deps={b.deps} palette={b.palette} mode="public" shared />;
  } finally {
    c.release();
  }
}
