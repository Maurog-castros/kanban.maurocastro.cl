import type {
  PoolConnection,
  RowDataPacket,
  ResultSetHeader,
} from "mysql2/promise";
import { authenticateAgent } from "./agent-api";
import { check } from "./agent-policy";
import { readLists } from "./board";
import { participant } from "./chat";
import { answer } from "./chat-engine";
import { getDb } from "./db";

type Caller = { token: string } | { user: number };
export type SharedMessage = {
  id: number;
  authorId: number;
  author: string;
  kind: "message" | "question" | "answer" | "fallback";
  text: string;
  at: number;
};

async function transaction<T>(work: (c: PoolConnection) => Promise<T>) {
  const c = await getDb().getConnection();
  try {
    await c.query("SET TRANSACTION ISOLATION LEVEL READ COMMITTED");
    await c.beginTransaction();
    const result = await work(c);
    await c.commit();
    return result;
  } catch (error) {
    await c.rollback();
    throw error;
  } finally {
    c.release();
  }
}

async function authorize(
  c: PoolConnection,
  caller: Caller,
  slug: string,
  write: boolean,
  ask: boolean,
) {
  const account =
    "token" in caller ? await authenticateAgent(c, caller.token) : null;
  const user = "user" in caller ? caller.user : account!.user;
  const [matches] = await c.execute<RowDataPacket[]>(
    `SELECT b.id,b.slug,b.name,u.display_name,m.role FROM boards b JOIN board_members m ON m.board_id=b.id
     JOIN users u ON u.id=m.user_id WHERE b.slug=? AND m.user_id=? AND u.status='active'
     AND b.archived_at IS NULL` + (write ? " FOR UPDATE" : ""),
    [slug, user],
  );
  const board = matches[0];
  check(
    board &&
      board.slug === slug &&
      (!account || account.boards.some((b) => b.id === board.id)),
    "Tablero inexistente",
    404,
  );
  check(matches.length === 1, "Tablero ambiguo", 409);
  check(
    !write ||
      (account
        ? board.role === "editor"
        : ["owner", "admin", "editor"].includes(board.role)),
    "Solo lectura",
    403,
  );
  if (ask) {
    const [[bot]] = await c.execute<RowDataPacket[]>(
      `SELECT a.user_id FROM agent_accounts a JOIN users u ON u.id=a.user_id
       JOIN board_members m ON m.user_id=u.id JOIN boards b ON b.id=m.board_id AND b.owner_id=a.owner_id
       WHERE b.id=? AND m.member_type='agent' AND a.user_id=? AND a.revoked_at IS NULL AND u.status='active' FOR UPDATE`,
      [board.id, participant.id],
    );
    check(bot, "IAmiko no está disponible en este tablero", 409);
  }
  return {
    board: Number(board.id), user, canWrite: board.role !== "viewer",
    speaker: { mode: "board" as const, name: String(board.display_name), role: String(board.role), board: String(board.name) },
  };
}

async function page(c: PoolConnection, board: number, query: URLSearchParams) {
  const after = query.has("after");
  check(!(after && query.has("before")), "Usa un solo cursor");
  const cursor = query.get(after ? "after" : "before") ?? "0";
  check(
    /^\d+$/.test(cursor) && Number.isSafeInteger(Number(cursor)),
    "Cursor inválido",
  );
  const [rows] = await c.execute<RowDataPacket[]>(
    `SELECT m.id,m.author_id authorId,u.display_name author,m.kind,m.body AS text,
     CAST(UNIX_TIMESTAMP(m.created_at)*1000 AS UNSIGNED) AS at
     FROM board_chat_messages m JOIN users u ON u.id=m.author_id
     WHERE m.board_id=? ${after ? "AND m.id>?" : query.has("before") ? "AND m.id<?" : ""}
     ORDER BY m.id ${after ? "ASC" : "DESC"} LIMIT 81`,
    [board, ...(after || query.has("before") ? [Number(cursor)] : [])],
  );
  const messages = rows.slice(0, 80) as SharedMessage[];
  return {
    messages: after ? messages : messages.reverse(),
    hasMore: rows.length > 80,
  };
}

export async function boardChat(
  caller: Caller,
  slug: string,
  method: string,
  path: string[],
  query: URLSearchParams,
  body: unknown,
  run = transaction,
) {
  const ask = path.length === 1 && path[0] === "ask";
  const write = method === "POST";
  const prepared = await run(async (c) => {
    const access = await authorize(c, caller, slug, write, ask && write);
    check(!path.length || (ask && write), "Recurso inexistente", 404);
    check(write || method === "GET", "Método no permitido", 405);
    const { board, user, canWrite } = access;
    if (!write)
      return { result: { ...(await page(c, board, query)), canWrite } };
    check(
      body &&
        typeof body === "object" &&
        "text" in body &&
        Object.keys(body).length === 1 &&
        typeof body.text === "string" &&
        body.text.trim() &&
        body.text.length <= 1200,
      "Envía text de 1 a 1200 caracteres",
    );
    const text = body.text.trim();
    if (!ask) return { result: await publish(c, board, user, text) };
    const lists = await readLists(c, board);
    const { messages } = await page(c, board, new URLSearchParams());
    const turns = messages.flatMap((m, i) =>
      m.kind === "answer" &&
      messages[i - 1]?.kind === "question" &&
      messages[i - 1].authorId === user
        ? [{ question: messages[i - 1].text, answer: m.text }]
        : [],
    );
    return { board, user, text, lists, turns, speaker: access.speaker };
  });
  if (prepared.result) return prepared.result;
  // Never hold the board lock or a pool connection during inference.
  const reply = await answer(
    prepared.user,
    participant.id,
    participant.handle,
    prepared.lists,
    [],
    prepared.text,
    prepared.turns,
    prepared.speaker,
  );
  return run(async (c) => {
    const { board, user } = await authorize(c, caller, slug, true, true);
    check(
      board === prepared.board && user === prepared.user,
      "El acceso cambió",
      409,
    );
    return publish(c, board, user, prepared.text, reply);
  });
}


async function publish(
  c: PoolConnection,
  board: number,
  user: number,
  text: string,
  reply?: { text: string; system?: boolean },
) {
  const insert =
    "INSERT INTO board_chat_messages(board_id,author_id,kind,body) VALUES (?,?,?,?)";
  const [row] = await c.execute<ResultSetHeader>(insert, [
    board,
    user,
    reply ? "question" : "message",
    text,
  ]);
  if (reply)
    await c.execute(insert, [
      board,
      participant.id,
      reply.system ? "fallback" : "answer",
      reply.text,
    ]);
  return page(
    c,
    board,
    new URLSearchParams({ after: String(row.insertId - 1) }),
  );
}
