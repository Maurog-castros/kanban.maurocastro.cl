"use client";
import { useEffect, useRef, useState } from "react";
import { History, RefreshCw, X, ChevronLeft, ChevronRight } from "lucide-react";
import { AgentBadge } from "@/app/agents/identity";
import { loadHistory } from "./load";
import { EventDetails } from "./event-details";
import { clockWarning } from "@/lib/history-time";
import s from "./drawer.module.css";

type Page = Awaited<ReturnType<typeof loadHistory>>;
type Props = {
  slug: string;
  open: boolean;
  setOpen: (open: boolean) => void;
  onCard: (id: string) => boolean;
};

export function HistoryDrawer({ slug, open, setOpen, onCard }: Props) {
  const tab = useRef<HTMLButtonElement>(null);
  const [list, setList] = useState("");
  const [author, setAuthor] = useState("");
  const [version, refresh] = useState(0);
  function close() {
    setOpen(false);
    tab.current?.focus();
  }
  return (
    <div
      className={s.drawer}
      data-open={open}
      onKeyDown={(e) => {
        if (open && e.key === "Escape") close();
      }}
    >
      <button
        ref={tab}
        className={s.tab}
        aria-expanded={open}
        aria-controls="board-history"
        aria-label={open ? "Ocultar historial" : "Mostrar historial"}
        onClick={() => (open ? close() : setOpen(true))}
      >
        <History size={18} />
        <span>Historial</span>
        {open ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
      </button>
      <aside
        id="board-history"
        className={s.panel}
        aria-label="Historial del tablero"
        hidden={!open}
      >
        <div className={s.heading}>
          <History size={18} />
          <strong>Historial del tablero</strong>
          <button
            title="Actualizar"
            aria-label="Actualizar historial"
            onClick={() => refresh((v) => v + 1)}
          >
            <RefreshCw size={16} />
          </button>
          <button aria-label="Cerrar historial" onClick={close}>
            <X size={18} />
          </button>
        </div>
        {open && (
          <Feed
            key={JSON.stringify([slug, list, author, version])}
            {...{ slug, list, author, setList, setAuthor, onCard }}
          />
        )}
      </aside>
    </div>
  );
}

function Feed({
  slug,
  list,
  author,
  setList,
  setAuthor,
  onCard,
}: {
  slug: string;
  list: string;
  author: string;
  setList: (value: string) => void;
  setAuthor: (value: string) => void;
  onCard: Props["onCard"];
}) {
  const [data, setData] = useState<Page>();
  const [warning, setWarning] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let current = true;
    loadHistory(slug, list, author)
      .then((page) => {
        if (!current) return;
        setWarning(clockWarning(page.serverMs, Date.now()));
        setData(page);
      })
      .catch(() => {
        if (current)
          setError(
            "No se pudo cargar el historial. Pulsa Actualizar para reintentar.",
          );
      });
    return () => {
      current = false;
    };
  }, [slug, list, author]);

  async function older() {
    if (!data?.before || busy) return;
    setBusy(true);
    setError("");
    try {
      const next = await loadHistory(slug, list, author, data.before);
      setData({ ...next, events: [...data.events, ...next.events] });
    } catch {
      setError("No se pudo cargar la actividad anterior.");
    } finally {
      setBusy(false);
    }
  }
  if (!data) return <div role="status">{error || "Cargando historial…"}</div>;
  return (
    <>
      <div className={s.filters}>
        <select
          aria-label="Columna"
          value={list}
          onChange={(e) => setList(e.target.value)}
        >
          <option value="">Todas las columnas</option>
          {data.lists.map((l) => (
            <option key={l.id} value={l.id}>
              {l.title}
              {l.archived && " · Archivada"}
            </option>
          ))}
        </select>
        <select
          aria-label="Autor"
          value={author}
          onChange={(e) => setAuthor(e.target.value)}
        >
          <option value="">Todos los autores</option>
          {data.authors.map((a) => (
            <option key={a.id} value={a.id}>
              {a.display_name} · #{a.id}
            </option>
          ))}
        </select>
      </div>
      {error && <div role="alert">{error}</div>}
      <div className={s.feed}>
        {warning && <p role="status">{warning}</p>}
        {!data.events.length && <p>Sin actividad registrada.</p>}
        {data.events.map((e) => (
          <section key={e.id}>
            {e.archived ? (
              <strong>{e.title} · Archivada</strong>
            ) : (
              <button
                className={s.card}
                onClick={() =>
                  setError(
                    onCard(e.card_id)
                      ? ""
                      : "Tarjeta no disponible. Actualiza el tablero.",
                  )
                }
              >
                {e.title}
              </button>
            )}
            <EventDetails>
              <small>{e.date} · Santiago · #{e.id}</small>
              <div>
                {e.actor_type === "agent" && <AgentBadge id={e.user_id} />}{" "}
                {e.actor}
              </div>
              <small>{e.route}</small>
              <p>{e.message}</p>
            </EventDetails>
          </section>
        ))}
        {data.before && (
          <button disabled={busy} onClick={older}>
            {busy ? "Cargando…" : "Ver actividad anterior"}
          </button>
        )}
      </div>
    </>
  );
}
