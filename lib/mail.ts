import { createHmac, randomUUID } from "node:crypto";
import { connect } from "node:tls";

function mailDomain() {
  const host = new URL(process.env.NEXTAUTH_URL || "https://kanban.maurocastro.cl").hostname;
  return host.split(".").slice(-2).join(".");
}

export function invitationMailbox() {
  return `invitaciones@${mailDomain()}`;
}

export function invitationMailboxPassword() {
  if (process.env.SMTP_PASSWORD) return process.env.SMTP_PASSWORD;
  const secret = process.env.NEXTAUTH_SECRET;
  if (!secret) throw Error("Falta NEXTAUTH_SECRET");
  return `${createHmac("sha256", secret).update("kanban-invitation-mailbox-v1").digest("base64url")}!aA1`;
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]!);
}

export async function sendBoardInvitation(input: { to: string; board: string; inviter: string; role: "editor" | "viewer"; url: string; expires: number }) {
  const account = invitationMailbox();
  const role = input.role === "viewer" ? "solo lectura" : "editor";
  const subject = `${input.inviter} te invitó a ${input.board}`;
  const text = `${input.inviter} te invitó al tablero “${input.board}” como ${role}.\n\nAceptar invitación: ${input.url}\n\nEl enlace vence en ${input.expires} días.`;
  const html = `<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;color:#172033"><h1 style="font-size:24px">Te invitaron a Mi Kanban</h1><p><strong>${escapeHtml(input.inviter)}</strong> te invitó al tablero <strong>${escapeHtml(input.board)}</strong> como ${role}.</p><p style="margin:28px 0"><a href="${escapeHtml(input.url)}" style="padding:12px 18px;border-radius:8px;background:#1769e0;color:white;text-decoration:none;font-weight:bold">Aceptar invitación</a></p><p style="color:#667085;font-size:13px">El enlace vence en ${input.expires} días. Si no esperabas esta invitación, ignora este correo.</p></div>`;
  await smtpSend({ account, password: invitationMailboxPassword(), to: input.to, subject, text, html });
}

function b64(value: string) { return Buffer.from(value).toString("base64").replace(/.{1,76}/g, "$&\r\n").trim(); }

async function smtpSend(message: { account: string; password: string; to: string; subject: string; text: string; html: string }) {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(message.to)) throw Error("Destinatario inválido");
  const host = process.env.SMTP_HOST || process.env.FTPS_SERVER || `mail.${mailDomain()}`;
  const socket = connect({ host, port: 465, servername: host, rejectUnauthorized: true });
  socket.setTimeout(12000, () => socket.destroy(Error("SMTP timeout")));
  let buffer = "", waiting: ((value: string) => void) | undefined;
  socket.on("data", (chunk) => { buffer += chunk.toString(); const lines = buffer.split("\r\n"); buffer = lines.pop() || ""; for (const line of lines) if (/^\d{3} /.test(line) && waiting) { const done = waiting; waiting = undefined; done(line); } });
  const response = () => new Promise<string>((resolve, reject) => { waiting = resolve; socket.once("error", reject); });
  const command = async (value: string, expected: number) => { socket.write(value + "\r\n"); const line = await response(); if (Number(line.slice(0, 3)) !== expected) throw Error(`SMTP ${line.slice(0, 3)}`); };
  try {
    const greeting = await response(); if (!greeting.startsWith("220")) throw Error("SMTP sin saludo");
    await command(`EHLO ${mailDomain()}`, 250);
    await command("AUTH LOGIN", 334);
    await command(Buffer.from(message.account).toString("base64"), 334);
    await command(Buffer.from(message.password).toString("base64"), 235);
    await command(`MAIL FROM:<${message.account}>`, 250);
    await command(`RCPT TO:<${message.to}>`, 250);
    await command("DATA", 354);
    const boundary = `kanban-${Date.now().toString(36)}`;
    const body = [
      `Date: ${new Date().toUTCString().replace("GMT", "+0000")}`,
      `Message-ID: <${randomUUID()}@${mailDomain()}>`,
      `From: Mi Kanban <${message.account}>`, `To: <${message.to}>`, `Subject: =?UTF-8?B?${Buffer.from(message.subject).toString("base64")}?=`, "MIME-Version: 1.0", `Content-Type: multipart/alternative; boundary="${boundary}"`, "", `--${boundary}`, "Content-Type: text/plain; charset=UTF-8", "Content-Transfer-Encoding: base64", "", b64(message.text), `--${boundary}`, "Content-Type: text/html; charset=UTF-8", "Content-Transfer-Encoding: base64", "", b64(message.html), `--${boundary}--`, ""].join("\r\n").replace(/^\./gm, "..");
    await command(body + "\r\n.", 250);
    await command("QUIT", 221);
  } finally { socket.destroy(); }
}
