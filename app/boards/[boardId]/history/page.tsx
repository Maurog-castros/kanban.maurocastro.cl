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
  searchParams: Promise<{ list?: string; before?: string }>;
}) {
  const { boardId } = await params,
    { list, before } = await searchParams;
  const user = await owner(),
    c = await getDb().getConnection();
  try {
    const b = await readBoard(c, user, boardId);
    const [lists] = await c.execute<RowDataPacket[]>(
      "SELECT id,title,archived_at FROM board_lists WHERE board_id=? ORDER BY archived_at IS NOT NULL,position",
      [b.id],
    );
    const name = (id: string) => lists.find((l) => l.id === id)?.title;
    const data = await history(
      c,
      b.id,
      list,
      undefined,
      Number.isSafeInteger(Number(before)) ? Number(before) : undefined,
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
          <button>Filtrar</button>
        </form>
        {!data.events.length && <p>Sin actividad registrada.</p>}
        {data.events.map((e) => (
          <section key={e.id}>
            <small>
              {new Date(e.stamp * 1000).toLocaleString("es-CL", {
                timeZone: "America/Santiago",
              })}{" "}
              · Chile · {e.actor} · #{e.id}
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
              query: { list: list || "", before: data.before },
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
