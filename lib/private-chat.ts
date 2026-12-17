import type {
  Pool,
  PoolConnection,
  RowDataPacket,
  ResultSetHeader,
} from "mysql2/promise";
import { participant } from "./chat";

type DB = Pool | PoolConnection;

export async function privateBoard(db: DB, user: number, slug: string) {
  const [rows] = await db.execute<RowDataPacket[]>(
    `SELECT b.id FROM boards b JOIN board_members m ON m.board_id=b.id
     JOIN users u ON u.id=m.user_id WHERE m.user_id=? AND u.status='active'
     AND b.slug=? AND b.archived_at IS NULL LIMIT 2`,
    [user, slug],
  );
  if (rows.length !== 1) throw Error("Tablero no disponible");
  return Number(rows[0].id);
}

export async function storePrivate(
  db: DB,
  user: number,
  board: number,
  sender: "user" | "agent" | "system",
  text: string,
  request?: string,
) {
  const [result] = await db.execute<ResultSetHeader>(
    `INSERT INTO private_chat_messages(board_id,user_id,sender,body,question)
     SELECT board_id,user_id,?,?,? FROM board_members WHERE board_id=? AND user_id=?`,
    [sender, text, request ?? null, board, user],
  );
  if (result.affectedRows !== 1) throw Error("No se guardó el mensaje");
}

export async function readPrivate(
  db: DB,
  user: number,
  slug: string,
  before?: number,
) {
  if (before !== undefined && (!Number.isSafeInteger(before) || before <= 0))
    throw Error("Cursor inválido");
  const board = await privateBoard(db, user, slug);
  const [rows] = await db.execute<RowDataPacket[]>(
    `SELECT id,sender,body,question,CAST(UNIX_TIMESTAMP(created_at)*1000 AS UNSIGNED) AS at
     FROM private_chat_messages WHERE board_id=? AND user_id=?
     ${before === undefined ? "" : "AND id<?"} ORDER BY id DESC LIMIT 81`,
    before === undefined ? [board, user] : [board, user, before],
  );
  const messages = rows
    .slice(0, 80)
    .reverse()
    .map((row) => ({
      from:
        row.sender === "user"
          ? "Tú"
          : row.sender === "system"
            ? "Sistema"
            : participant.handle,
      text: String(row.body),
      at: Number(row.at),
      request: row.question ? String(row.question) : undefined,
      formatted: !!row.question,
    }));
  return {
    messages,
    before: rows.length > 80 ? Number(rows[79].id) : undefined,
  };
}

export async function clearHistory(
  db: DB,
  user: number,
  slug: string,
  mode: "private" | "shared",
) {
  const board = await privateBoard(db, user, slug);
  if (mode === "private") {
    await db.execute(
      "DELETE FROM private_chat_messages WHERE board_id=? AND user_id=?",
      [board, user],
    );
    return;
  }
  if (mode !== "shared") throw Error("Chat inválido");
  const [[owned]] = await db.execute<RowDataPacket[]>(
    "SELECT id FROM boards WHERE id=? AND owner_id=? AND archived_at IS NULL",
    [board, user],
  );
  if (!owned)
    throw Error("Solo el propietario puede borrar el chat del tablero");
  await db.execute(
    "DELETE m FROM board_chat_messages m JOIN boards b ON b.id=m.board_id WHERE b.id=? AND b.owner_id=? AND b.archived_at IS NULL",
    [board, user],
  );
}
