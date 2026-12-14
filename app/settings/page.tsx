import Link from "next/link";
import type { RowDataPacket } from "mysql2/promise";
import { owner } from "@/lib/board";
import { getDb } from "@/lib/db";
import { updateWorkspaceSettings } from "./actions";
import styles from "./settings.module.css";
export const metadata = { title: "Configuración | Mi Kanban" };
const capabilities = [
  ["Tableros y tarjetas", "Ilimitados", "active"], ["Colaboradores por invitación", "Ilimitados", "active"],
  ["Campos personalizados y checklist", "Disponible", "active"], ["Fechas, recordatorios y etiquetas", "Disponible", "active"],
  ["Comentarios, reacciones y actividad", "Disponible", "active"], ["Archivos adjuntos", "850 KB por archivo", "limited"],
  ["Búsqueda de tarjetas", "Disponible", "active"], ["Roles editor y solo lectura", "Disponible", "active"],
  ["Bandeja de entrada y captura con IA", "Pendiente", "planned"], ["Planificador y listas plegables", "Pendiente", "planned"],
  ["Automatización y replicación", "Pendiente", "planned"], ["Exportación JSON/CSV y plantillas", "Pendiente", "planned"],
  ["Vistas Tabla, Cronograma, Panel y Mapa", "Pendiente", "planned"], ["Power-Ups, Jira y búsquedas guardadas", "No implementado", "off"],
  ["SSO SAML y administración empresarial", "No implementado", "off"],
] as const;
export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ saved?: string }> }) {
  const user = await owner(), params = await searchParams;
  const [[workspace]] = await getDb().execute<RowDataPacket[]>("SELECT w.id,w.name,w.logo_color,COALESCE(s.default_invite_role,'editor') default_invite_role,COALESCE(s.invitation_expiry_days,7) invitation_expiry_days FROM workspaces w LEFT JOIN workspace_settings s ON s.workspace_id=w.id WHERE w.owner_id=? AND w.archived_at IS NULL LIMIT 1", [user]);
  if (!workspace) throw Error("Espacio inexistente");
  return <main className={styles.shell}><header className={styles.topbar}><Link href="/boards">▥　Mi Kanban</Link><Link href="/boards">← Volver a tableros</Link></header><div className={styles.layout}>
    <nav className={styles.sidebar} aria-label="Administración"><p>ESPACIO DE TRABAJO</p><Link href="/boards">▤ Tableros</Link><Link href="/members">♙ Miembros</Link><Link className={styles.selected} href="/settings">⚙ Configuración</Link></nav>
    <section className={styles.content}><p className={styles.eyebrow}>ADMINISTRACIÓN</p><h1>Configuración</h1><p className={styles.lead}>Preferencias reales del espacio. Las capacidades pendientes aparecen como pendientes, no como falsas funciones premium.</p>{params.saved === "1" && <p className={styles.saved} role="status">Configuración guardada.</p>}
      <form action={updateWorkspaceSettings} className={styles.panel}><div className={styles.panelHead}><div><h2>Identidad e invitaciones</h2><p>Estos valores se aplican al espacio y a los nuevos enlaces.</p></div><span className={styles.logo} style={{ background: workspace.logo_color }}>M</span></div><div className={styles.grid}><label>Nombre del espacio<input name="name" required maxLength={160} defaultValue={workspace.name} /></label><label>Color identificador<div className={styles.colorRow}><input type="color" name="logoColor" defaultValue={workspace.logo_color} /><code>{workspace.logo_color}</code></div></label><label>Rol predeterminado<select name="defaultRole" defaultValue={workspace.default_invite_role}><option value="editor">Editor</option><option value="viewer">Solo lectura</option></select></label><label>Vigencia de invitaciones<select name="expiryDays" defaultValue={String(workspace.invitation_expiry_days)}>{[1,3,7,14,30].map((days) => <option key={days} value={days}>{days} {days === 1 ? "día" : "días"}</option>)}</select></label></div><button>Guardar configuración</button></form>
      <section className={styles.panel}><div className={styles.panelHead}><div><h2>Capacidades del producto</h2><p>Estado técnico actual; no es una tabla comercial inventada.</p></div></div><div className={styles.capabilities}>{capabilities.map(([name,value,state]) => <div key={name}><span>{name}</span><strong className={styles[state]}>{value}</strong></div>)}</div></section>
    </section></div></main>;
}
