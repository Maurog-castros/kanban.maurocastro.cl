import { createHash } from "node:crypto";
import type { PoolConnection, RowDataPacket } from "mysql2/promise";
import { readLists, type Lane } from "./board";
import type { Dependency } from "./dependencies";
export { createsCycle, type Dependency } from "./dependencies";

export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

/** Dependencies whose two cards are active on the board. */
export async function readDependencies(c: PoolConnection, boardId: number) {
  const [rows] = await c.execute<RowDataPacket[]>(
    `SELECT d.card_id card,d.depends_on \`on\` FROM card_dependencies d
     JOIN cards a ON a.id=d.card_id AND a.archived_at IS NULL
     JOIN board_lists la ON la.id=a.list_id AND la.archived_at IS NULL AND la.board_id=?
     JOIN cards b ON b.id=d.depends_on AND b.archived_at IS NULL
     JOIN board_lists lb ON lb.id=b.list_id AND lb.archived_at IS NULL AND lb.board_id=?
     ORDER BY d.created_at`,
    [boardId, boardId],
  );
  return rows.map((r) => ({ card: String(r.card), on: String(r.on) })) as Dependency[];
}

/** Only what the public Gantt draws: no descriptions, members, links, files or fields. */
export function publicLists(lists: Lane[]): Lane[] {
  return lists.map((l) => ({
    id: l.id,
    title: l.title,
    cards: l.cards.map((t) => ({
      id: t.id,
      title: t.title,
      description: "",
      due: t.due,
      completed: t.completed,
      detail: {
        start: t.detail?.start,
        labels: t.detail?.labels ?? [],
        cover: t.detail?.cover ?? -1,
        members: [],
        links: [],
        checks: [],
        time: "",
      },
    })),
  }));
}

/** Board behind a public share token, or undefined when the link is unknown or revoked. */
export async function readShared(c: PoolConnection, token: string) {
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return;
  const [[b]] = await c.execute<RowDataPacket[]>(
    "SELECT b.id,b.name,b.background_value FROM board_shares s JOIN boards b ON b.id=s.board_id AND b.archived_at IS NULL WHERE s.token_hash=?",
    [hashToken(token)],
  );
  if (!b) return;
  return {
    name: String(b.name),
    palette: String(b.background_value),
    lists: publicLists(await readLists(c, b.id)),
    deps: await readDependencies(c, b.id),
  };
}
