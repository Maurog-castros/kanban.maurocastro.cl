import { AgentBadge } from "@/app/agents/identity";
import Link from "next/link";
import { loadHistory } from "./load";
import { EventDetails } from "./event-details";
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
  const data = await loadHistory(boardId, list, author, before);
  const { lists, authors } = data;
  const board = "/boards/" + encodeURIComponent(boardId);
  return (
    <main className={styles.page}>
      <Link href={board}>← {data.name}</Link>
      <h1>Historial del tablero</h1>
      <form>
        <select name="list" defaultValue={list || ""} aria-label="Columna">
          <option value="">Todas las columnas</option>
          {lists.map((l) => (
            <option key={l.id} value={l.id}>
              {l.title}
              {l.archived ? " · Archivada" : ""}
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
          <h2>
            {e.archived ? (
              e.title + " · Archivada"
            ) : (
              <Link href={board + "?card=" + e.card_id}>{e.title}</Link>
            )}
          </h2>
          <EventDetails>
            <small>
              {e.date} · Santiago ·{" "}
              {e.actor_type === "agent" && <AgentBadge id={e.user_id} />}{" "}
              <strong>{e.actor}</strong> · Evento #{e.id}
            </small>
            <small>{e.route}</small>
            <pre>{e.message}</pre>
          </EventDetails>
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
}
