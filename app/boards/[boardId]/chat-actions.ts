"use server";
import { clearHistory, privateBoard, readPrivate, storePrivate } from "@/lib/private-chat";
import { eventsFor, targetDay, type Agenda } from "@/lib/agenda";
import { timeRequest } from "@/lib/interview-times";
import { syncInterviews } from "@/lib/sync-interviews";
import { accessToken, googleAccess } from "@/lib/google-session";
import { connectionState, type Service } from "@/lib/google-grants";
import { calendarAnswer } from "@/lib/chat-calendar";
import { boardChat } from "@/lib/board-chat";
import { owner, readBoard, type Lane } from "@/lib/board";
import { getDb } from "@/lib/db";
import { type Speaker, command, participant, mentions, normalize } from "@/lib/chat";
import { checkMail } from "@/lib/chat-mail";
import { answer } from "@/lib/chat-engine";
import { setGitHub } from "@/lib/chat-github";
import type { Note } from "@/lib/chat-context";
import { mutate } from "@/lib/mutate";
import type { RowDataPacket } from "mysql2/promise";

type Preview = { calendar: string } | { id: string; revision: number; target: string; agent: number };
type Reply = {
  text: string;
  system?: boolean;
  engine?: string;
  unsaved?: boolean;
  preview?: Preview;
  lists?: Lane[];
  mail?: Awaited<ReturnType<typeof checkMail>>;
};

export async function connectGitHub(data: FormData) {
  return setGitHub(await owner(), String(data.get("token") || "").trim());
}

// A stale tab may still hold private messages after a Google account switch.
async function chatUser(expected: number) {
  const user = await owner();
  if (user !== expected) throw Error("La cuenta cambió. Recarga el tablero.");
  return user;
}

export async function chat(
  expected: number,
  slug: string,
  text: string,
  handle: string,
  confirm?: Preview,
  history?: unknown,
): Promise<Reply> {
  const auto = handle === "" && text === "";
  if (
    typeof text !== "string" ||
    text.length > 1200 ||
    (!auto && (handle !== participant.handle || !text.trim()))
  )
    throw Error();
  const user = await chatUser(expected);
  const db = getDb();
  const board = await privateBoard(db, user, slug);
  if (!auto && !confirm) await storePrivate(db, user, board, "user", text);
  const result = await respond(user, board, slug, text, handle, auto, confirm, history);
  if (!auto && !result.preview) {
    try {
      await storePrivate(db, user, board, result.system ? "system" : "agent", result.text, result.engine ? text : undefined);
    } catch {
      return { ...result, unsaved: true };
    }
  }
  return result;
}

export async function privateHistory(expected: number, slug: string, before?: number) {
  return readPrivate(getDb(), await chatUser(expected), slug, before);
}

async function respond(user: number, board: number, slug: string, text: string, handle: string, auto: boolean, confirm?: Preview, history?: unknown): Promise<Reply> {
  let schedule: Agenda | undefined;
  if (timeRequest(text)) {
    const date = targetDay(text);
    if (!date) return {text:"Indica una fecha AAAA-MM-DD para sincronizar las entrevistas."};
    try {
      const token = await accessToken("calendar");
      if (!token) return {text:"Conecta Google Calendar en Configuración. No se modificaron tarjetas."};
      schedule = await eventsFor(date, token);
    } catch {
      return {text:"No pude verificar Google Calendar. No se modificaron tarjetas."};
    }
  }
  const c = await getDb().getConnection();
  let notes: Note[] = [];
  let speaker: Speaker;
  let lists: Lane[],
    agentId = 0;
  try {
    await c.beginTransaction();
    const b = await readBoard(c, user, slug, !!confirm);
    if (b.id !== board) throw Error();
    lists = b.lists;
    const [rows] = await c.execute<RowDataPacket[]>(
      `SELECT m.role,actor.display_name,actor.email FROM agent_accounts a
       JOIN users actor ON actor.id=? AND actor.status='active'
       JOIN users u ON u.id=a.user_id AND u.status='active'
       JOIN boards b ON b.id=?
       LEFT JOIN board_members m ON m.board_id=b.id AND m.user_id=a.user_id
         AND m.member_type='agent' AND b.owner_id=a.owner_id
       WHERE a.user_id=? AND a.revoked_at IS NULL` +
        (confirm ? " FOR UPDATE" : ""),
      [user, b.id, participant.id],
    );
    if (!rows.length) return { system: true, text: "IAmiko no está disponible." };
    speaker = {
      mode: "private", name: String(rows[0].display_name), email: String(rows[0].email),
      board: b.name, role: b.role,
    };
    // Private answers use the member's access. Only assigned editors can write.
    const canEdit = b.role !== "viewer" && rows[0].role === "editor";
    agentId = participant.id;
    if (schedule) {
      if (!canEdit)
        return {text:"Se requieren permisos de edición para ambos."};
      if (confirm && (!("calendar" in confirm) || typeof confirm.calendar !== "string")) throw Error();
      const result = await syncInterviews(c, user, agentId, slug, lists, schedule, text, confirm?.calendar);
      await c.commit();
      return result;
    }
    if (confirm && "calendar" in confirm) throw Error();
    const cmd = auto
      ? undefined
      : command(mentions(text).length ? text : handle + " " + text, handle);
    if (confirm && !cmd) throw Error();
    if (cmd) {
      if (!canEdit)
        return { text: "Se requieren permisos de edición para ambos." };
      const found = lists
        .flatMap((l) => l.cards.map((card) => ({ card, l })))
        .filter((x) => normalize(x.card.title).includes(normalize(cmd.query)));
      if (found.length !== 1)
        return {
          text: "Coincidencias: " + found.length + ". Usa un título único.",
        };
      const { card, l } = found[0];
      let target = l;
      const next = { ...card };
      if (cmd.op === "mueve") {
        const lanes = lists.filter(
          (x) => normalize(x.title) === normalize(cmd.value),
        );
        if (lanes.length !== 1)
          return { text: "Indica el nombre exacto de una lista única." };
        target = lanes[0];
      } else if (cmd.op === "fecha") {
        if (card.detail?.start && card.detail.start > cmd.value)
          return { text: "El compromiso es anterior al inicio." };
        next.due = cmd.value;
      } else next.completed = cmd.op === "completa";
      if (
        target === l &&
        card.due === next.due &&
        card.completed === next.completed
      )
        return { text: "La tarjeta ya tiene ese valor." };
      const preview = {
        id: card.id,
        revision: card.revision || 0,
        target: target.id,
        agent: agentId,
      };
      if (!confirm)
        return {
          text:
            card.title +
            "\n" +
            (target !== l
              ? l.title + " → " + target.title
              : cmd.op === "fecha"
                ? (card.due || "Sin fecha") + " → " + next.due
                : next.completed
                  ? "Marcar como completada"
                  : "Reabrir"),
          preview,
        };
      if (
        confirm.id !== preview.id ||
        confirm.revision !== preview.revision ||
        confirm.target !== preview.target ||
        confirm.agent !== agentId
      )
        return { text: "La tarjeta cambió. Repite el pedido." };
      const updated = await mutate(c, agentId, slug, {
        type: "save",
        list: target.id,
        card: next,
        comment:
          "Cambio solicitado por usuario #" +
          user +
          " desde el chat · " +
          cmd.op,
      });
      await c.commit();
      return { text: "Actualizada · " + card.title, lists: updated.lists };
    }
    if (!auto) {
      const [activity] = await c.execute<RowDataPacket[]>(
        "SELECT a.card_id,LEFT(a.message,2500) message FROM card_activity a JOIN cards t ON t.id=a.card_id JOIN board_lists l ON l.id=t.list_id WHERE l.board_id=? AND l.archived_at IS NULL AND t.archived_at IS NULL ORDER BY a.id DESC LIMIT 160",
        [b.id],
      );
      notes = activity.map((a) => ({ card_id: a.card_id, message: a.message }));
    }
    await c.commit();
  } finally {
    try {
      await c.rollback();
    } finally {
      c.release();
    }
  }
  if (auto) {
    const mail = await checkMail(lists);
    return {
      mail,
      text: mail.connect
        ? "Conecta Gmail para revisar tu correo."
        : mail.items.length
          ? "Posibles novedades de los últimos 7 días"
          : "Sin coincidencias recientes en Gmail.",
    };
  }
  if (
    /\b(actualiza|cambia|mueve|completa|reabre|fecha)\s/i.test(text) &&
    /^(?:@\S+\s+)+(actualiza|cambia|mueve|completa|reabre|fecha)\s/i.test(text)
  )
    return {
      text: "Para sincronizar horarios escribe «actualiza las horas de las entrevistas de hoy». Para cambiar la fecha usa «fecha Título | AAAA-MM-DD».",
    };
  return answer(user, agentId, handle, lists, notes, text, history, speaker);
}

export async function sharedChat(slug: string, text?: string, ask = false, before?: number) {
  return boardChat(
    { user: await owner() }, slug, text === undefined ? "GET" : "POST",
    ask ? ["ask"] : [], new URLSearchParams(before ? {before:String(before)} : {}), { text },
  );
}

export async function upcomingMeetings(expected: number) {
  await chatUser(expected);
  return calendarAnswer("hoy", [], false, true);
}

export async function googleConnection(expected: number, service: Service) {
  await chatUser(expected);
  if (service !== "gmail" && service !== "calendar") throw Error();
  const grant = await googleAccess(service);
  if (grant.state !== "active") return "renew";
  const state = await connectionState(service, grant.access);
  return state === "connected" ? state : "renew";
}

export async function clearChat(expected: number, slug: string, mode: "private" | "shared") {
  await clearHistory(getDb(), await chatUser(expected), slug, mode);
}
