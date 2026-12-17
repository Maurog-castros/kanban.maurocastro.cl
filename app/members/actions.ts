"use server";
import { owner } from "@/lib/board";
import { getDb } from "@/lib/db";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { sendBoardInvitation } from "@/lib/mail";
import { redirect } from "next/navigation";
import type { RowDataPacket } from "mysql2/promise";

export async function createInvitation(data: FormData) {
  const user = await owner(), slug = String(data.get("board") || ""), email = String(data.get("email") || "").trim().toLowerCase();
  const role = data.get("role") === "viewer" ? "viewer" : "editor";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 320) throw Error("Correo inválido");
  const sent = await deliverInvitation(user, slug, email, role);
  redirect(`/members?board=${encodeURIComponent(slug)}&sent=${sent ? "1" : "0"}`);
}

async function deliverInvitation(user: Awaited<ReturnType<typeof owner>>, slug: string, email: string, role: "editor" | "viewer") {
  const token = randomBytes(32).toString("hex"), hash = createHash("sha256").update(token).digest("hex"), c = await getDb().getConnection();
  try {
    await c.beginTransaction();
    const [[board]] = await c.execute<RowDataPacket[]>("SELECT b.id,b.name,COALESCE(s.invitation_expiry_days,7) expiry_days,u.display_name inviter FROM boards b JOIN users u ON u.id=b.owner_id LEFT JOIN workspace_settings s ON s.workspace_id=b.workspace_id WHERE b.slug=? AND b.owner_id=? AND b.archived_at IS NULL FOR UPDATE", [slug, user]);
    if (!board) throw Error("Tablero inexistente");
    const [[member]] = await c.execute<RowDataPacket[]>("SELECT 1 FROM board_members m JOIN users u ON u.id=m.user_id WHERE m.board_id=? AND u.email=?", [board.id, email]);
    if (member) throw Error("Ese correo ya participa en el tablero");
    await c.execute("UPDATE board_invitations SET expires_at=NOW() WHERE board_id=? AND email=? AND accepted_at IS NULL AND expires_at>NOW()", [board.id, email]);
    await c.execute("INSERT INTO board_invitations(id,board_id,email,role,token_hash,invited_by,expires_at) VALUES(?,?,?,?,?,?,DATE_ADD(NOW(),INTERVAL ? DAY))", [randomUUID(), board.id, email, role, hash, user, Number(board.expiry_days)]);
    try {
      await sendBoardInvitation({ to: email, board: String(board.name), inviter: String(board.inviter), role, url: `${process.env.NEXTAUTH_URL}/invite/${token}`, expires: Number(board.expiry_days) });
    } catch (error) {
      console.error("Invitation SMTP failure", error instanceof Error && /^SMTP \d{3}$/.test(error.message) ? error.message : "transport");
      await c.rollback();
      return false;
    }
    await c.commit();
  } catch (error) { await c.rollback(); throw error; } finally { c.release(); }
  return true;
}

export async function cancelInvitation(data: FormData) {
  const user = await owner();
  await getDb().execute("UPDATE board_invitations i JOIN boards b ON b.id=i.board_id SET i.expires_at=NOW() WHERE i.id=? AND b.owner_id=? AND i.accepted_at IS NULL", [String(data.get("id") || ""), user]);
}
