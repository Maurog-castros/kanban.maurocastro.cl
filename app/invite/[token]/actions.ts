"use server";
import { owner } from "@/lib/board";
import { getDb } from "@/lib/db";
import { createHash } from "node:crypto";
import { redirect } from "next/navigation";
import type { RowDataPacket } from "mysql2/promise";
export async function acceptInvitation(token: string) {
  const user = await owner(), hash = createHash("sha256").update(token).digest("hex"), c = await getDb().getConnection(); let slug = "";
  try { await c.beginTransaction();
    const [[invite]] = await c.execute<RowDataPacket[]>("SELECT i.id,i.board_id,i.email,i.role,b.slug,u.email user_email FROM board_invitations i JOIN boards b ON b.id=i.board_id JOIN users u ON u.id=? WHERE i.token_hash=? AND i.accepted_at IS NULL AND i.expires_at>NOW() AND b.archived_at IS NULL FOR UPDATE", [user, hash]);
    if (!invite || String(invite.email).toLowerCase() !== String(invite.user_email).toLowerCase()) throw Error("Invitación inválida");
    await c.execute("INSERT INTO board_members(board_id,user_id,role,member_type) VALUES(?,?,?,'human') ON DUPLICATE KEY UPDATE role=IF(role IN ('owner','admin'),role,VALUES(role))", [invite.board_id, user, invite.role]);
    await c.execute("UPDATE board_invitations SET accepted_at=NOW() WHERE id=?", [invite.id]); slug = String(invite.slug); await c.commit();
  } catch (error) { await c.rollback(); throw error; } finally { c.release(); }
  redirect(`/boards/${encodeURIComponent(slug)}`);
}
