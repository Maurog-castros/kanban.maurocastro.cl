import { AgentBadge } from "@/app/agents/identity";
import Link from "next/link";
import { owner, readBoard } from "@/lib/board";
import { getDb } from "@/lib/db";
import { history } from "@/lib/journal";
import type { RowDataPacket } from "mysql2/promise";
import styles from "../../../agents/panel.module.css";
export default async function History({
  params,
  searchParams,
}: {
  params: Promise<{ boardId: string }>;
  searchParams: Promise<{ list?: string; before?: string; author?: string }>;
}) {
  const { boardId } = await params,
    { list, before, author } = await searchParams;
  const user = await owner(),
    c = await getDb().getConnection();
  try {
    const b = await readBoard(c, user, boardId);
    const [lists] = await c.execute<RowDataPacket[]>(
      "SELECT id,title,archived_at FROM board_lists WHERE board_id=? ORDER BY archived_at IS NOT NULL,position",
      [b.id],
    );
    const name = (id: string) => lists.find((l) => l.id === id)?.title;
    const [authors] = await c.execute<RowDataPacket[]>(
      `SELECT DISTINCT u.id,u.display_name FROM users u
       JOIN (SELECT user_id FROM board_members WHERE board_id=?
       UNION SELECT a.user_id FROM card_activity a JOIN cards t ON t.id=a.card_id JOIN board_lists l ON l.id=t.list_id WHERE l.board_id=?) participants ON participants.user_id=u.id ORDER BY u.display_name`,
      [b.id, b.id],
    );
    const selected = Number.isSafeInteger(Number(author))
      ? Number(author)
      : undefined;
    const data = await history(
      c,
      b.id,
      list,
      undefined,
      Number.isSafeInteger(Number(before)) ? Number(before) : undefined,
      selected || undefined,
    );
    const board = "/boards/" + encodeURIComponent(boardId);
    return (
      <main className={styles.page}>
        <Link href={board}>← {b.name}</Link>
        <h1>Historial del tablero</h1>
        <form>
          <select name="list" defaultValue={list || ""} aria-label="Columna">
            <option value="">Todas las columnas</option>
            {lists.map((l) => (
              <option key={l.id} value={l.id}>
                {l.title}
                {l.archived_at ? " · Archivada" : ""}
              </option>
            ))}
          </select>{" "}
          <select name="author" defaultValue={author || ""} aria-label="Autor">
            <option value="">Todos los autores</option>
            {authors.map((a) => (
              <option value={a.id} key={a.id}>
                {a.display_name} · #{a.id}
              </option>
            ))}
          </select>{" "}
          <button>Filtrar</button>
        </form>
        {!data.events.length && <p>Sin actividad registrada.</p>}
        {data.events.map((e) => (
          <section key={e.id}>
            <small>
              {new Date(e.stamp * 1000).toLocaleString("es-CL", {
                timeZone: "America/Santiago",
              })}{" "}
              · Chile ·{" "}
              {e.actor_type === "agent" && <AgentBadge id={e.user_id} />}{" "}
              <strong>{e.actor}</strong> · Evento #{e.id}
            </small>
            <h2>
              {e.archived ? (
                e.title + " · Archivada"
              ) : (
                <Link href={board + "?card=" + e.card_id}>{e.title}</Link>
              )}
            </h2>
            <small>
              {e.target_list
                ? [
                    e.source_list && e.source_list !== e.target_list
                      ? name(e.source_list)
                      : null,
                    name(e.target_list),
                  ]
                    .filter(Boolean)
                    .join(" → ")
                : "Registro anterior · columna actual: " + name(e.current_list)}
            </small>
            <pre>{e.message}</pre>
          </section>
        ))}
        {data.before && (
          <Link
            href={{
              pathname: board + "/history",
              query: {
                list: list || "",
                author: author || "",
                before: data.before,
              },
            }}
          >
            Ver actividad anterior →
          </Link>
        )}
      </main>
    );
  } finally {
    c.release();
  }
}
