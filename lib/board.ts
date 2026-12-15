import { getSafeSession } from "./session";
import { getDb } from "./db";
import { redirect, notFound } from "next/navigation";
import type { RowDataPacket, PoolConnection } from "mysql2/promise";
export type Detail = {
  start?: string;
  reminder?: number;
  fields?: { name: string; value: string }[];
  captions?: Record<string, string>;
  image?: string;
  full?: boolean;
  accessible?: boolean;
  labels: number[];
  cover: number;
  time: string;
  members: number[];
  links: string[];
  checks: { name: string; items: { text: string; done: boolean }[] }[];
};
export type Card = {
  revision?: number;
  lastActivity?: number;
  detail?: Detail;
  id: string;
  title: string;
  description: string;
  due: string;
  completed: boolean;
};
export type Lane = { id: string; title: string; cards: Card[] };
export async function currentUser() {
  const email = (await getSafeSession())?.user?.email;
  if (!email) return null;
  const [[u]] = await getDb().execute<RowDataPacket[]>(
    "SELECT id FROM users WHERE email=? AND status='active'",
    [email],
  );
  return u ? Number(u.id) : null;
}
export async function owner() {
  const user = await currentUser();
  if (!user) redirect("/login");
  return user;
}
export async function readBoard(
  c: PoolConnection,
  user: number,
  slug: string,
  lock = false,
) {
  const [[b]] = await c.execute<RowDataPacket[]>(
    "SELECT b.id,b.name,b.background_value,b.visibility,b.description,EXISTS(SELECT 1 FROM board_stars s WHERE s.board_id=b.id AND s.user_id=m.user_id) starred,m.role FROM boards b JOIN board_members m ON m.board_id=b.id AND m.user_id=? WHERE b.slug=? AND b.archived_at IS NULL" +
      (lock ? " FOR UPDATE" : ""),
    [user, slug],
  );
  if (!b) notFound();
  const lists = await readLists(c, b.id);
  return {
    id: b.id as number,
    name: String(b.name),
    preferences: {
      boardId: Number(b.id),
      palette: String(b.background_value),
      starred: Boolean(b.starred),
      description: String(b.description || ""),
      owner: b.role === "owner",
      admin: b.role === "admin" || b.role === "owner",
      visibility: b.visibility === "public" ? "Pública" : b.visibility === "workspace" ? "Espacio de trabajo" : "Privada",
    },
    role: String(b.role) as "owner" | "admin" | "editor" | "viewer",
    lists,
  };
}

/** Active lists of a board with their active cards, in board order. */
export async function readLists(c: PoolConnection, boardId: number) {
  const [rows] = await c.execute<RowDataPacket[]>(
    "SELECT COALESCE((SELECT MAX(a.id) FROM card_activity a WHERE a.card_id=t.id),0) revision,(SELECT UNIX_TIMESTAMP(a.created_at) FROM card_activity a WHERE a.card_id=t.id ORDER BY a.id DESC LIMIT 1) last_activity,d.data,l.id,l.title,t.id cid,t.title task,t.description,DATE_FORMAT(t.due_date,'%Y-%m-%d') due,t.completed FROM board_lists l LEFT JOIN cards t ON t.list_id=l.id AND t.archived_at IS NULL LEFT JOIN card_detail d ON d.card_id=t.id WHERE l.board_id=? AND l.archived_at IS NULL ORDER BY l.position,l.id,t.position,t.id",
    [boardId],
  );
  const lanes = new Map<string, Lane>();
  for (const r of rows) {
    if (!lanes.has(r.id))
      lanes.set(r.id, { id: r.id, title: r.title, cards: [] });
    if (r.cid)
      lanes.get(r.id)!.cards.push({
        id: r.cid,
        revision: Number(r.revision),
        lastActivity: Number(r.last_activity) * 1000,
        detail: typeof r.data === "string" ? JSON.parse(r.data) : r.data,
        title: r.task,
        description: r.description,
        due: r.due || "",
        completed: Boolean(r.completed),
      });
  }
  return [...lanes.values()];
}

export async function boardMembers(c: PoolConnection, boardId: number) {
  const [rows] = await c.execute<RowDataPacket[]>(
    `SELECT m.role,m.member_type,u.id,u.avatar_url,u.display_name
     FROM board_members m JOIN users u ON u.id=m.user_id
     WHERE m.board_id=? ORDER BY u.display_name,u.id`,
    [boardId],
  );
  return rows.map(x => ({
    role: String(x.role),
    agentId: x.member_type === "agent" ? Number(x.id) : null,
    id: Number(x.id),
    avatar: String(x.avatar_url || ""),
    name: String(x.display_name),
  }));
}
export type BoardMember = Awaited<ReturnType<typeof boardMembers>>[number];
