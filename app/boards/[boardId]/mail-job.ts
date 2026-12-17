"use server";
import type { RowDataPacket, ResultSetHeader } from "mysql2/promise";
import { owner, readBoard } from "@/lib/board";
import { getDb } from "@/lib/db";
import { participant } from "@/lib/chat";
import { requestLetters } from "@/lib/chat-mail";
import { decide } from "@/lib/mail-decision";
import { mutate } from "@/lib/mutate";

const access = `SELECT j.*, UNIX_TIMESTAMP(j.finished_at)*1000 AS receipt_at FROM agent_mail_requests j JOIN boards b ON b.id=j.board_id AND b.owner_id=j.owner_id
 JOIN board_members m ON m.board_id=b.id AND m.user_id=j.agent_id AND m.member_type='agent' AND m.role='editor'
 JOIN agent_accounts a ON a.user_id=j.agent_id AND a.owner_id=j.owner_id AND a.revoked_at IS NULL
 JOIN users u ON u.id=a.user_id AND u.status='active'
 WHERE b.slug=? AND b.archived_at IS NULL AND j.owner_id=? AND j.agent_id=?`;

export async function runMailJob(slug: string) {
  const user = await owner();
  const params = [slug, user, participant.id];
  const db = getDb();
  const [[job]] = await db.execute<RowDataPacket[]>(
    access + " ORDER BY j.before_ts DESC LIMIT 1",
    params,
  );
  if (!job) return null;
  if (job.finished_at) return { receipt: String(job.receipt), at: Number(job.receipt_at) };
  const c = await db.getConnection();
  const lists = await (async () => {
    try {
      const board = await readBoard(c, user, slug);
      if (board.id !== job.board_id || !board.preferences.owner) throw Error();
      return board.lists;
    } finally {
      c.release();
    }
  })();
  const company = String(job.company);
  const letters = await requestLetters(
    company,
    Number(job.after_ts),
    Number(job.before_ts),
  );
  if (!letters)
    return {
      connect: true,
      notice:
        "Conecta Gmail para que IAmiko revise la actualización de " +
        company +
        ".",
    };
  if (!letters.length)
    return {
      notice:
        "No encontré un correo reciente de " +
        company +
        " en esta cuenta. No cambié el tablero.",
    };
  const decision = await decide(participant.id, company, letters, lists);
  if (!decision)
    return {
      notice:
        "IAmiko no pudo verificar una novedad inequívoca de " +
        company +
        ". No se modificó la tarjeta.",
    };
  const tx = await db.getConnection();
  try {
    await tx.beginTransaction();
    const [[current]] = await tx.execute<RowDataPacket[]>(
      access + " AND j.id=? FOR UPDATE",
      [...params, job.id],
    );
    if (
      !current ||
      current.company !== company ||
      current.before_ts !== job.before_ts ||
      current.after_ts !== job.after_ts
    )
      throw Error();
    if (current.finished_at) {
      await tx.rollback();
      return { receipt: String(current.receipt), at: Number(current.receipt_at) };
    }
    const board = await readBoard(tx, user, slug, true);
    if (
      !board.preferences.owner ||
      board.id !== job.board_id ||
      !board.lists.some(
        (l) =>
          l.id === decision.list &&
          l.cards.some(
            (t) =>
              t.id === decision.card.id &&
              t.revision === decision.card.revision,
          ),
      )
    )
      throw Error();
    const result = await mutate(tx, participant.id, slug, {
      type: "save",
      list: decision.list,
      card: decision.card,
      comment:
        "Actualización solicitada desde Gmail · " +
        company +
        " · " +
        decision.letter.date,
    });
    const [saved] = await tx.execute<ResultSetHeader>(
      "UPDATE agent_mail_requests SET message_id=?,receipt=?,finished_at=NOW() WHERE id=? AND finished_at IS NULL",
      [decision.letter.id, decision.receipt, job.id],
    );
    if (saved.affectedRows !== 1) throw Error();
    await tx.commit();
    return { receipt: decision.receipt, at: Date.now(), lists: result.lists };
  } catch (error) {
    await tx.rollback();
    throw error;
  } finally {
    tx.release();
  }
}
