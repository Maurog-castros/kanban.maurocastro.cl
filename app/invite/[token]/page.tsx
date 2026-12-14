import { createHash } from "node:crypto";
import { redirect, notFound } from "next/navigation";
import { getSafeSession } from "@/lib/session";
import { getDb } from "@/lib/db";
import type { RowDataPacket } from "mysql2/promise";
import { acceptInvitation } from "./actions";
export const metadata = { title: "Invitación | Mi Kanban" };
export default async function InvitationPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params; if (!/^[a-f0-9]{64}$/.test(token)) notFound();
  const hash = createHash("sha256").update(token).digest("hex");
  const [[invite]] = await getDb().execute<RowDataPacket[]>("SELECT b.name,i.email,i.role FROM board_invitations i JOIN boards b ON b.id=i.board_id WHERE i.token_hash=? AND i.accepted_at IS NULL AND i.expires_at>NOW() AND b.archived_at IS NULL", [hash]);
  if (!invite) notFound(); const session = await getSafeSession(); if (!session?.user?.email) redirect(`/login?callbackUrl=${encodeURIComponent(`/invite/${token}`)}`);
  const matches = session.user.email.toLowerCase() === String(invite.email).toLowerCase();
  return <main style={{minHeight:"100svh",display:"grid",placeItems:"center",padding:"1.5rem",color:"#edf3fc",background:"#0c111c"}}><section style={{width:"min(100%,32rem)",padding:"2rem",border:"1px solid #34445e",borderRadius:"1rem",background:"#151e2c"}}><p style={{color:"#70adff",fontWeight:900}}>INVITACIÓN AL TABLERO</p><h1>{invite.name}</h1><p>Invitación para <strong>{invite.email}</strong> con rol <strong>{invite.role}</strong>.</p>{matches ? <form action={acceptInvitation.bind(null,token)}><button style={{padding:".8rem 1rem",border:0,borderRadius:".6rem",background:"#7eb5ff",fontWeight:850}}>Aceptar y entrar</button></form> : <p role="alert" style={{color:"#ffb4a9"}}>Iniciaste sesión con {session.user.email}. Debes usar el correo invitado.</p>}</section></main>;
}
