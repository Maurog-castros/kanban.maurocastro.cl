import { manage } from "./actions";
import type { RowDataPacket } from "mysql2/promise";
import { owner } from "@/lib/board";
import { getDb } from "@/lib/db";
import { policy } from "@/lib/agent-policy";
import { AgentPanel } from "./form";
export const metadata = { title: "Claves API | Mi Kanban" };
export default async function Agents() {
  const user = await owner(),
    db = getDb();
  const [rows] = await db.execute<RowDataPacket[]>(
    "SELECT id,name,slug FROM boards WHERE owner_id=? AND archived_at IS NULL ORDER BY name",
    [user],
  );
  const [agents] = await db.execute<RowDataPacket[]>(
    `SELECT a.user_id id,u.display_name name,a.revoked_at,UNIX_TIMESTAMP(a.issued_at) issued,UNIX_TIMESTAMP(a.last_used_at) last_used,m.board_id,m.role
 FROM agent_accounts a JOIN users u ON u.id=a.user_id LEFT JOIN board_members m ON m.user_id=a.user_id AND m.member_type='agent'
 WHERE a.owner_id=? ORDER BY a.user_id DESC`,
    [user],
  );
  const boards = rows.map((b) => ({
    id: Number(b.id),
    name: String(b.name),
    slug: String(b.slug),
  }));
  const date = (stamp: number) =>
    new Date(stamp * 1000).toLocaleString("es-CL", {
      timeZone: "America/Santiago",
      dateStyle: "short",
      timeStyle: "short",
    });
  return (
    <AgentPanel
      manage={manage}
      boards={boards}
      policy={policy}
      agents={agents
        .filter((a, i) => agents.findIndex((x) => x.id === a.id) === i)
        .map((a) => ({
          id: Number(a.id),
          name: String(a.name).replace(/^Agente · /, ""),
          revoked: !!a.revoked_at,
          issued: date(a.issued),
          last: a.last_used ? date(a.last_used) : "Sin uso",
          roles: Object.fromEntries(
            agents
              .filter((x) => x.id === a.id && x.board_id)
              .map((x) => [x.board_id, x.role]),
          ),
        }))}
    />
  );
}
