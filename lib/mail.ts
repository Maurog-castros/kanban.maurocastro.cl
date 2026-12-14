import { createHmac } from "node:crypto";
import nodemailer from "nodemailer";

function mailDomain() {
  const host = new URL(process.env.NEXTAUTH_URL || "https://kanban.maurocastro.cl").hostname;
  return host.split(".").slice(-2).join(".");
}

export function invitationMailbox() {
  return `invitaciones@${mailDomain()}`;
}

export function invitationMailboxPassword() {
  const secret = process.env.NEXTAUTH_SECRET;
  if (!secret) throw Error("Falta NEXTAUTH_SECRET");
  return `${createHmac("sha256", secret).update("kanban-invitation-mailbox-v1").digest("base64url")}!aA1`;
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]!);
}

export async function sendBoardInvitation(input: { to: string; board: string; inviter: string; role: "editor" | "viewer"; url: string; expires: number }) {
  const account = invitationMailbox();
  const transport = nodemailer.createTransport({
    host: process.env.SMTP_HOST || process.env.FTPS_SERVER || `mail.${mailDomain()}`,
    port: 465,
    secure: true,
    auth: { user: account, pass: invitationMailboxPassword() },
  });
  const role = input.role === "viewer" ? "solo lectura" : "editor";
  const subject = `${input.inviter} te invitó a ${input.board}`;
  await transport.sendMail({
    from: `Mi Kanban <${account}>`, to: input.to, subject,
    text: `${input.inviter} te invitó al tablero “${input.board}” como ${role}.\n\nAceptar invitación: ${input.url}\n\nEl enlace vence en ${input.expires} días.`,
    html: `<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;color:#172033"><h1 style="font-size:24px">Te invitaron a Mi Kanban</h1><p><strong>${escapeHtml(input.inviter)}</strong> te invitó al tablero <strong>${escapeHtml(input.board)}</strong> como ${role}.</p><p style="margin:28px 0"><a href="${escapeHtml(input.url)}" style="padding:12px 18px;border-radius:8px;background:#1769e0;color:white;text-decoration:none;font-weight:bold">Aceptar invitación</a></p><p style="color:#667085;font-size:13px">El enlace vence en ${input.expires} días. Si no esperabas esta invitación, ignora este correo.</p></div>`,
  });
}
