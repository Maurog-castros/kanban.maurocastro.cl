import type {
  PoolConnection,
  ResultSetHeader,
  RowDataPacket,
} from "mysql2/promise";
export async function record(
  c: PoolConnection,
  user: number,
  card: string,
  title: string,
  source: string | null,
  target: string,
  message: string,
  comment = false,
  handoff?: object,
) {
  const [r] = await c.execute<ResultSetHeader>(
    "INSERT INTO card_activity(card_id,user_id,message,comment) VALUES(?,?,?,?)",
    [card, user, message, Number(comment)],
  );
  await c.execute(
    "INSERT INTO activity_context(activity_id,source_list,target_list,task_title,handoff) VALUES(?,?,?,?,?)",
    [
      r.insertId,
      source,
      target,
      title,
      handoff ? JSON.stringify(handoff) : null,
    ],
  );
  return r.insertId;
}
export async function history(
  c: PoolConnection,
  board: number,
  list?: string,
  card?: string,
  before?: number,
  author?: number,
) {
  const filters = ["l.board_id=?"];
  const args: (string | number)[] = [board];
  if (author !== undefined) {
    filters.push("a.user_id=?");
    args.push(author);
  }
  if (list) {
    filters.push(
      "(x.source_list=? OR x.target_list=? OR (x.activity_id IS NULL AND l.id=?))",
    );
    args.push(list, list, list);
  }
  if (card) {
    filters.push("t.id=?");
    args.push(card);
  }
  if (before) {
    filters.push("a.id<?");
    args.push(before);
  }
  const [rows] = await c.execute<RowDataPacket[]>(
    `SELECT a.id,a.card_id,COALESCE(x.task_title,t.title) title,a.user_id,u.display_name actor,
 IF(g.user_id IS NULL,'human','agent') actor_type, UNIX_TIMESTAMP(a.created_at) stamp,
 a.message,a.comment,x.source_list,x.target_list,x.handoff,l.id current_list,
 src.title source_list_title,dst.title target_list_title,l.title current_list_title,
 (t.archived_at IS NOT NULL OR l.archived_at IS NOT NULL) archived
 FROM card_activity a JOIN users u ON u.id=a.user_id JOIN cards t ON t.id=a.card_id
 JOIN board_lists l ON l.id=t.list_id LEFT JOIN activity_context x ON x.activity_id=a.id
 LEFT JOIN board_lists src ON src.id=x.source_list AND src.board_id=l.board_id
 LEFT JOIN board_lists dst ON dst.id=x.target_list AND dst.board_id=l.board_id
 LEFT JOIN agent_accounts g ON g.user_id=u.id WHERE ${filters.join(" AND ")} ORDER BY a.id DESC LIMIT 51`,
    args,
  );
  return {
    events: rows.slice(0, 50).map((r): RowDataPacket => ({
      ...r,
      handoff:
        typeof r.handoff === "string" ? JSON.parse(r.handoff) : r.handoff,
    })),
    before: rows.length > 50 ? rows[49].id : null,
  };
}
