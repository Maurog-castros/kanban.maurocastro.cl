"use client";

import { Archive, ArchiveRestore } from "lucide-react";
import { setArchived } from "./archive";
import { background } from "@/lib/backgrounds";
import Link from "next/link";
import { signOut } from "next-auth/react";
import { useMemo, useState } from "react";
import styles from "./dashboard.module.css";

type Board = {
  id: string;
  boardId: number;
  archivedAt: string | null;
  canRestore: boolean;
  public: boolean;
  name: string;
  description: string;
  palette: string;
  starred: boolean;
  recent: boolean;
};

import {createBoard,star} from "./actions";

function Icon({ name, size = 20 }: { name: "grid" | "home" | "template" | "search" | "plus" | "bell" | "clock" | "star" | "users" | "settings" | "menu" | "close"; size?: number }) {
  const paths: Record<typeof name, React.ReactNode> = {
    grid: <><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></>,
    home: <><path d="m3 11 9-8 9 8"/><path d="M5 10v11h14V10M9 21v-7h6v7"/></>,
    template: <><rect x="3" y="3" width="18" height="18" rx="3"/><path d="M8 3v18M8 9h13"/></>,
    search: <><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></>,
    plus: <path d="M12 5v14M5 12h14"/>,
    bell: <><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"/><path d="M10 21h4"/></>,
    clock: <><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></>,
    star: <path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9L12 3Z"/>,
    users: <><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8"/></>,
    settings: <><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1-2.8 2.8-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.6v.2h-4V21a1.7 1.7 0 0 0-1-1.6 1.7 1.7 0 0 0-1.9.3l-.1.1L4.2 17l.1-.1a1.7 1.7 0 0 0 .3-1.9A1.7 1.7 0 0 0 3 14H2.8v-4H3a1.7 1.7 0 0 0 1.6-1 1.7 1.7 0 0 0-.3-1.9L4.2 7 7 4.2l.1.1a1.7 1.7 0 0 0 1.9.3A1.7 1.7 0 0 0 10 3V2.8h4V3a1.7 1.7 0 0 0 1 1.6 1.7 1.7 0 0 0 1.9-.3l.1-.1L19.8 7l-.1.1a1.7 1.7 0 0 0-.3 1.9 1.7 1.7 0 0 0 1.6 1h.2v4H21a1.7 1.7 0 0 0-1.6 1Z"/></>,
    menu: <path d="M4 7h16M4 12h16M4 17h16"/>,
    close: <path d="m6 6 12 12M18 6 6 18"/>,
  };
  return <svg aria-hidden="true" viewBox="0 0 24 24" width={size} height={size} fill={name === "star" ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{paths[name]}</svg>;
}

function BoardCard({ board, onStar }: { board: Board; onStar: (id: string) => void }) {
  return (
    <article className={styles.boardCard} style={{background: background(board.palette,600)}}>
      <header>
        <h3><Link prefetch={false} className={styles.cardLink} href={`/boards/${board.id}`}>{board.name}</Link></h3>
        <button className={styles.starButton} type="button" onClick={() => onStar(board.id)} aria-label={board.starred ? `Quitar ${board.name} de favoritos` : `Marcar ${board.name} como favorito`} aria-pressed={board.starred}>
          <Icon name="star" size={18} />
        </button>
      </header>
      <p>{board.description}</p>
    </article>
  );
}

export function BoardsDashboard({initialBoards, archived}:{initialBoards:Board[]; archived:boolean}) {
  const [activeBoards, setBoards] = useState(initialBoards);
  const boards = archived ? initialBoards : activeBoards;
  const [restoring, setRestoring] = useState<number | null>(null);
  const [restoreError, setRestoreError] = useState("");
  async function restore(board: Board) {
    if (!confirm("¿Restaurar " + board.name + "? " + (board.public ? "Volverá a ser público." : "Recuperará sus permisos anteriores.") + " Los enlaces Gantt existentes volverán a funcionar.")) return;
    setRestoring(board.boardId);
    setRestoreError("");
    try {
      await setArchived(board.boardId, false);
    } catch {
      setRestoreError("No se pudo restaurar el tablero. Actualiza la página y revisa tus permisos.");
    } finally {
      setRestoring(null);
    }
  }
  const [query, setQuery] = useState("");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const filtered = useMemo(() => boards.filter((board) => `${board.name} ${board.description}`.toLocaleLowerCase("es").includes(query.toLocaleLowerCase("es"))), [boards, query]);
  const starred = filtered.filter((board) => board.starred);
  const recent = filtered.filter((board) => board.recent);

  async function toggleStar(id: string) {
    await star(id,!boards.find(b=>b.id===id)?.starred);
    setBoards((current) => current.map((board) => board.id === id ? { ...board, starred: !board.starred } : board));
  }

  return (
    <div className={styles.appShell}>
      <header className={styles.topbar}>
        <button className={styles.mobileMenu} type="button" onClick={() => setSidebarOpen((open) => !open)} aria-expanded={sidebarOpen} aria-controls="dashboard-sidebar" aria-label={sidebarOpen ? "Cerrar navegación" : "Abrir navegación"}><Icon name={sidebarOpen ? "close" : "menu"} /></button>
        <Link className={styles.brand} href="/boards"><span className={styles.brandMark}><i/><i/><i/></span><strong>Mi Kanban</strong></Link>
        <label className={styles.searchBox}>
          <span className="visually-hidden">Buscar tableros</span><Icon name="search" size={18}/>
          <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar tableros" autoComplete="off" spellCheck="false" />
        </label>
        <button className={styles.createTop} type="button" onClick={() => setCreateOpen(true)}><Icon name="plus" size={18}/><span>Crear</span></button>
        <button className={styles.iconButton} type="button" aria-label="Notificaciones"><Icon name="bell"/></button>
        <button className={styles.avatar} type="button" aria-label="Abrir menú de perfil">MC</button>
        <button className={styles.iconButton} type="button" onClick={() => signOut({ callbackUrl: "/login" })} aria-label="Cerrar sesión" title="Cerrar sesión"><svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/></svg></button>
      </header>

      <aside id="dashboard-sidebar" className={`${styles.sidebar} ${sidebarOpen ? styles.sidebarOpen : ""}`}>
        <nav aria-label="Principal">
          <Link href="/boards" aria-current={archived ? undefined : "page"}><Icon name="grid"/><span>Tableros</span></Link>
          <Link href="/boards?vista=archivados" aria-current={archived ? "page" : undefined}><Archive size={20}/><span>Archivados</span></Link>
          <Link href="/templates"><Icon name="template"/><span>Plantillas</span></Link>
          <Link href="/"><Icon name="home"/><span>Inicio</span></Link>
        </nav>
        <div className={styles.workspaceNav}>
          <p>ESPACIO DE TRABAJO</p>
          <button type="button"><span className={styles.workspaceLogo}>M</span><span>Mi espacio</span><span aria-hidden="true">⌄</span></button>
          <Link href="/boards"><Icon name="grid" size={18}/><span>Tableros</span></Link>
          <Link href="/agents"><Icon name="users" size={18}/><span>Agentes</span></Link>
          <Link href="/members"><Icon name="users" size={18}/><span>Miembros</span></Link>
          <Link href="/settings"><Icon name="settings" size={18}/><span>Configuración</span></Link>
        </div>
      </aside>
      {sidebarOpen && <button className={styles.scrim} type="button" aria-label="Cerrar navegación" onClick={() => setSidebarOpen(false)} />}

      <main className={styles.main}>
        <div className={styles.welcome}>
          <div><p className={styles.eyebrow}>VISTA GENERAL</p><h1>{archived ? "Tableros archivados" : "Buenos días, Mauro"}</h1><p>{archived ? "El propietario y los administradores pueden restaurar estos tableros." : "Retoma lo importante o empieza algo nuevo."}</p></div>
          <button type="button" onClick={() => setCreateOpen(true)}><Icon name="plus"/><span>Nuevo tablero</span></button>
        </div>

        {restoreError && <p role="alert">{restoreError}</p>}
        {archived && !boards.length ? (
          <section className={styles.emptyState}><Archive/><h2>No tienes tableros archivados</h2><Link href="/boards">Volver a tableros</Link></section>
        ) : archived && filtered.length ? (
          <div className={styles.boardGrid}>
            {filtered.map(board => (
              <article key={board.boardId} className={styles.boardCard} style={{background: background(board.palette,600)}}>
                <header><h3>{board.name}</h3><Archive size={18}/></header>
                <p>Archivado el {board.archivedAt}</p>
                {board.canRestore && <footer>
                  <button className={styles.restoreButton} disabled={restoring !== null} onClick={() => restore(board)}>
                    <ArchiveRestore size={16}/>{restoring === board.boardId ? "Restaurando…" : "Restaurar"}
                  </button>
                </footer>}
              </article>
            ))}
          </div>
        ) : query && filtered.length === 0 ? (
          <section className={styles.emptyState} aria-live="polite"><Icon name="search" size={28}/><h2>No encontramos tableros</h2><p>Prueba con otro nombre o limpia la búsqueda.</p><button type="button" onClick={() => setQuery("")}>Limpiar búsqueda</button></section>
        ) : (
          <>
            <section className={styles.boardSection} aria-labelledby="starred-title">
              <div className={styles.sectionHeading}><span><Icon name="star"/><h2 id="starred-title">Favoritos</h2></span><p>Tus tableros más importantes</p></div>
              <div className={styles.boardGrid}>{starred.map((board) => <BoardCard key={board.id} board={board} onStar={toggleStar}/>)}</div>
            </section>
            <section className={styles.boardSection} aria-labelledby="recent-title">
              <div className={styles.sectionHeading}><span><Icon name="clock"/><h2 id="recent-title">Vistos recientemente</h2></span><p>Continúa donde lo dejaste</p></div>
              <div className={styles.boardGrid}>{recent.map((board) => <BoardCard key={board.id} board={board} onStar={toggleStar}/>)}</div>
            </section>
            <section className={styles.workspaceSection} aria-labelledby="workspace-title">
              <header><div><span className={styles.workspaceLogo}>M</span><div><p>TU ESPACIO DE TRABAJO</p><h2 id="workspace-title">Mi espacio</h2></div></div><nav aria-label="Administrar espacio"><Link href="/members"><Icon name="users" size={17}/> Miembros</Link><Link href="/settings"><Icon name="settings" size={17}/> Configuración</Link></nav></header>
              <div className={styles.boardGrid}>{filtered.map((board) => <BoardCard key={board.id} board={board} onStar={toggleStar}/>)}<button className={styles.newBoardCard} type="button" onClick={() => setCreateOpen(true)}><Icon name="plus" size={24}/><strong>Crear un tablero</strong><span>Organiza un nuevo proyecto</span></button></div>
            </section>
          </>
        )}
      </main>

      {createOpen && (
        <div className={styles.dialogBackdrop} role="presentation" onMouseDown={(event) => { if (event.currentTarget === event.target) setCreateOpen(false); }}>
          <section className={styles.createDialog} role="dialog" aria-modal="true" aria-labelledby="create-title">
            <button className={styles.dialogClose} type="button" onClick={() => setCreateOpen(false)} aria-label="Cerrar"><Icon name="close"/></button>
            <h2 id="create-title">Crear un tablero privado</h2>
            <form action={createBoard}><label>Nombre del tablero<input name="name" required maxLength={160} autoFocus /></label>
            <button className={styles.createTop}>Crear tablero</button></form>
          </section>
        </div>
      )}
    </div>
  );
}
