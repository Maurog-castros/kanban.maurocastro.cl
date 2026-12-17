import {AgentBadge} from "../agents/identity";
import Link from "next/link";
import { owner } from "@/lib/board";
import { getDb } from "@/lib/db";
import type { RowDataPacket } from "mysql2/promise";
import { cancelInvitation, createInvitation } from "./actions";
import styles from "./members.module.css";
export const metadata = { title: "Miembros | Mi Kanban" };

export default async function MembersPage({ searchParams }: { searchParams: Promise<{ board?: string; sent?: string }> }) {
  const user = await owner(), params = await searchParams;
  const [boards] = await getDb().execute<RowDataPacket[]>("SELECT slug,name FROM boards WHERE owner_id=? AND archived_at IS NULL ORDER BY name", [user]);
  const [[preferences]] = await getDb().execute<RowDataPacket[]>("SELECT COALESCE(s.default_invite_role,'editor') default_invite_role,COALESCE(s.invitation_expiry_days,7) invitation_expiry_days FROM workspaces w LEFT JOIN workspace_settings s ON s.workspace_id=w.id WHERE w.owner_id=? AND w.archived_at IS NULL LIMIT 1", [user]);
  const selected = boards.some((b) => b.slug === params.board) ? params.board! : String(boards[0]?.slug || "");
  const [members] = selected ? await getDb().execute<RowDataPacket[]>("SELECT u.id,u.display_name,u.email,u.avatar_url,m.role,m.member_type FROM board_members m JOIN users u ON u.id=m.user_id JOIN boards b ON b.id=m.board_id WHERE b.slug=? AND b.owner_id=? ORDER BY FIELD(m.role,'owner','editor','viewer'),u.display_name", [selected, user]) : [[]];
  const [pending] = selected ? await getDb().execute<RowDataPacket[]>("SELECT i.id,i.email,i.role,i.expires_at FROM board_invitations i JOIN boards b ON b.id=i.board_id WHERE b.slug=? AND b.owner_id=? AND i.accepted_at IS NULL AND i.expires_at>NOW() ORDER BY i.created_at DESC", [selected, user]) : [[]];
  return <main className={styles.shell}>
    <header className={styles.topbar}><Link href="/boards">▥　Mi Kanban</Link><Link href="/boards">← Volver a tableros</Link></header>
    <div className={styles.layout}><section><p className={styles.eyebrow}>COLABORACIÓN</p><h1>Miembros e invitaciones</h1><p className={styles.lead}>Invita mediante un enlace seguro que vence en {Number(preferences?.invitation_expiry_days || 7)} días. El correo de Google debe coincidir con el invitado.</p>
      <form className={styles.boardPicker}><label>Tablero<select name="board" defaultValue={selected}>{boards.map((b) => <option key={b.slug} value={b.slug}>{b.name}</option>)}</select></label><button>Ver miembros</button></form>
      <div className={styles.list}><h2>Participantes</h2>{members.map((m) => <article key={m.email}><>{m.member_type==="agent"?<AgentBadge id={m.id}/>:<span className={styles.avatar} style={m.avatar_url ? { backgroundImage: `url("${m.avatar_url}")` } : undefined}>{m.avatar_url ? "" : String(m.display_name)[0]}</span>}</><div><strong>{m.display_name}</strong><small>{m.member_type==="agent"?<Link href={"/agents#agent-"+m.id}>Gestionar permisos</Link>:m.email}</small></div><span className={styles.role}>{m.role}</span></article>)}</div>
      <div className={styles.list}><h2>Invitaciones pendientes</h2>{pending.length ? pending.map((i) => <article key={i.id}><div><strong>{i.email}</strong><small>Vence {new Date(i.expires_at).toLocaleDateString("es-CL")}</small></div><span className={styles.role}>{i.role}</span><form action={cancelInvitation}><input type="hidden" name="id" value={i.id} /><button className={styles.cancel}>Cancelar</button></form></article>) : <p className={styles.empty}>No hay invitaciones activas.</p>}</div>
    </section><aside className={styles.inviteCard}><h2>Invitar al tablero</h2><form action={createInvitation}><input type="hidden" name="board" value={selected} /><label>Correo de Google<input type="email" name="email" required maxLength={320} placeholder="persona@empresa.cl" /></label><label>Rol<select name="role" defaultValue={preferences?.default_invite_role || "editor"}><option value="editor">Editor</option><option value="viewer">Solo lectura</option></select></label><button disabled={!selected}>Enviar invitación</button></form>{params.sent === "0" && <div className={styles.created} role="alert"><strong>No se pudo enviar la invitación</strong><small>La invitación no se guardó. Inténtalo de nuevo más tarde.</small></div>}{params.sent === "1" && <div className={styles.created} role="status"><strong>Correo enviado</strong><small>El servidor de correo aceptó la invitación para su envío.</small></div>}</aside></div>
  </main>;
}
