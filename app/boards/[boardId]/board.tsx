"use client";
import { AlignLeft, Clock, SquareCheck, Columns3 } from "lucide-react";
import { background } from "@/lib/backgrounds";
import { BoardMenu, type Preferences } from "./menu";
import Link from "next/link";
import { Fragment, useEffect, useState, useRef } from "react";
import type { Lane, Card, BoardMember } from "@/lib/board";
import { change } from "../actions";
import "./board.css";
import { coverStyle, DetailView } from "./detail";

export default function Board({
  slug,
  name,
  initial,
  preferences,
  members,
}: {
  slug: string;
  name: string;
  initial: Lane[];
  preferences: Preferences;
  members: BoardMember[];
}) {
  const [palette, setPalette] = useState(preferences.palette);
  const [lists, set] = useState(initial),
    [query, search] = useState(""),
    [busy, pending] = useState(false),
    [error, report] = useState("");
  const [edit, open] = useState<{ lane?: Lane; card?: Card } | null>(null);
  const [now, tick] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => tick(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    const id = new URLSearchParams(location.search).get("card");
    for (const lane of initial) {
      const card = lane.cards.find((c) => c.id === id);
      if (card) {
        queueMicrotask(() => {
          open({ lane, card });
          dialog.current?.showModal();
        });
        break;
      }
    }
  }, [initial]);
  const dialog = useRef<HTMLDialogElement>(null);
  const drag = useRef<{ id: string; card: boolean; height?: number } | null>(
    null,
  );
  const [dragOver, setDragOver] = useState<{
    list: string;
    index: number;
    id: string;
    height: number;
  } | null>(null);
  async function submit(a: Parameters<typeof change>[1]) {
    if (busy) return;
    pending(true);
    report("");
    try {
      set(await change(slug, a));
      dialog.current?.close();
    } catch {
      report("No se pudo guardar. Recarga para comprobar si hubo otra edición.");
    } finally {
      pending(false);
    }
  }
  function show(lane?: Lane, card?: Card) {
    report("");
    open({ lane, card });
    dialog.current?.showModal();
  }
  function add(l: Lane) {
    show(l, { id: "", title: "", description: "", completed: false, due: "" });
  }
  function revision(id:string){
    return lists.flatMap(lane=>lane.cards).find(card=>card.id===id)?.revision;
  }
  function archive(id: string) {
    if (confirm("¿Archivar este elemento y su contenido?"))
      submit({ type: "archive", id,revision:revision(id) });
  }
  function drop(index: number, list?: string) {
    const d = drag.current;
    setDragOver(null);
    if (d && d.card === !!list) {
      drag.current = null;
      submit({ type: "move", id: d.id, index, list,revision:revision(d.id) });
    }
  }
  function cardTarget(list: string, index: number) {
    const d = drag.current;
    if (!d?.card) return;
    setDragOver((current) => {
      const next = {
        list,
        index,
        id: d.id,
        height: d.height || 54,
      };
      return current?.list === list &&
        current.index === index &&
        current.id === d.id
        ? current
        : next;
    });
  }
  const t = edit?.card,
    l = edit?.lane;
  return (
    <main
      className="kb"
      style={{ background: background(palette) }}
      aria-busy={busy}
    >
      <nav>
        <Link href="/boards">
          <Columns3 size={20} /> Mi Kanban
        </Link>
        <input
          type="search"
          placeholder="Buscar tarjetas"
          aria-label="Buscar tarjetas"
          value={query}
          onChange={(e) => search(e.target.value)}
        />
        <button onClick={() => show()}>＋ Lista</button>
      </nav>
      <header>
        <h1>{name}</h1>
        <small role="status">{busy ? "Guardando…" : error}</small>
        <BoardMenu
          slug={slug}
          name={name}
          lists={lists}
          preferences={preferences}
          palette={palette}
          onChange={setPalette}
        />
      </header>
      <div className="lanes">
        {lists.map((lane, i) => (
          <section
            key={lane.id}
            draggable={!busy}
            onDragStart={() => {
              setDragOver(null);
              drag.current = { id: lane.id, card: false };
            }}
            onDragEnd={() => {
              drag.current = null;
              setDragOver(null);
            }}
            onDragOver={(e) => {
              e.preventDefault();
              if (
                drag.current?.card &&
                !(e.target as Element).closest("article")
              )
                cardTarget(lane.id, lane.cards.length);
            }}
            onDrop={(e) => {
              if (drag.current?.card) {
                e.stopPropagation();
                drop(
                  dragOver?.list === lane.id
                    ? dragOver.index
                    : lane.cards.length,
                  lane.id,
                );
              } else drop(i);
            }}
          >
            <h2>
              <button onClick={() => show(lane)}>{lane.title}</button>
              <small>{lane.cards.length}</small>
              <button
                aria-label={"Opciones de " + lane.title}
                onClick={() => show(lane)}
              >
                •••
              </button>
            </h2>
            <div
              className="tasks"
              onDragOver={(e) => {
                e.preventDefault();
                if (e.target === e.currentTarget)
                  cardTarget(lane.id, lane.cards.length);
              }}
              onDrop={(e) => {
                e.stopPropagation();
                drop(
                  dragOver?.list === lane.id
                    ? dragOver.index
                    : lane.cards.length,
                  lane.id,
                );
              }}
            >
              {lane.cards.map(
                (card, j) =>
                  card.title
                    .toLowerCase()
                    .includes(query.trim().toLowerCase()) && (
                    <Fragment key={card.id}>
                      {dragOver?.list === lane.id &&
                        dragOver.index === j &&
                        dragOver.id !== card.id && (
                          <div
                            className="cardDropPlaceholder"
                            style={{ height: dragOver.height }}
                            aria-hidden="true"
                          />
                        )}
                      <article
                        className={dragOver?.id === card.id ? "dragging" : ""}
                        style={
                          card.detail?.full && coverStyle(card.detail)
                            ? {
                                background:
                                  "linear-gradient(#0005,#0009)," +
                                  coverStyle(card.detail),
                                color: "white",
                              }
                            : {}
                        }
                        draggable={!busy}
                        onDragStart={(e) => {
                          e.stopPropagation();
                          e.dataTransfer.effectAllowed = "move";
                          drag.current = {
                            id: card.id,
                            card: true,
                            height:
                              e.currentTarget.getBoundingClientRect().height,
                          };
                          setDragOver({
                            list: lane.id,
                            index: j,
                            id: card.id,
                            height: drag.current.height || 54,
                          });
                        }}
                        onDragOver={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          const rect = e.currentTarget.getBoundingClientRect();
                          cardTarget(
                            lane.id,
                            e.clientY < rect.top + rect.height / 2 ? j : j + 1,
                          );
                        }}
                        onDrop={(e) => {
                          e.stopPropagation();
                          drop(dragOver?.index ?? j, lane.id);
                        }}
                        onDragEnd={() => {
                          drag.current = null;
                          setDragOver(null);
                        }}
                      >
                        {!card.detail?.full && coverStyle(card.detail) && (
                          <button
                            aria-label={"Abrir portada de " + card.title}
                            onClick={() => show(lane, card)}
                            className="cardCover"
                            style={{
                              display: "block",
                              height: card.detail?.image ? 100 : 24,
                              background: coverStyle(card.detail),
                            }}
                          />
                        )}
                        <input
                          style={{
                            top:
                              10 +
                              (card.detail?.labels.length ? 14 : 0) +
                              (!card.detail?.full && coverStyle(card.detail)
                                ? card.detail?.image
                                  ? 100
                                  : 24
                                : 0),
                          }}
                          type="checkbox"
                          aria-label={"Completar " + card.title}
                          checked={card.completed}
                          onChange={() =>
                            submit({
                              type: "save",
                              list: lane.id,
                              card: { ...card, completed: !card.completed },
                            })
                          }
                        />
                        <button onClick={() => show(lane, card)}>
                          <span className="labels">
                            {card.detail?.labels.map((i) => (
                              <i
                                style={{
                                  background: coverStyle({
                                    ...card.detail!,
                                    cover: i,
                                    image: "",
                                  }),
                                }}
                                key={i}
                                className={"tag tag" + i}
                              />
                            ))}
                          </span>
                          <span className="cardTitle">{card.title}</span>
                          {!card.completed &&
                            card.due &&
                            card.detail?.reminder != null &&
                            card.detail.reminder >= 0 &&
                            Date.parse(
                              card.due + "T" + (card.detail.time || "23:59"),
                            ) -
                              card.detail.reminder * 60000 <=
                              now && (
                              <small>
                                🔔 Recordatorio · {card.due} {card.detail.time}
                              </small>
                            )}
                          <span className="cardMeta">
                            {card.due && (
                              <time
                                className={
                                  !card.completed &&
                                  card.due <
                                    new Date().toLocaleDateString("sv-SE")
                                    ? "late"
                                    : ""
                                }
                              >
                                <Clock size={14} />
                                {new Date(
                                  card.due + "T12:00",
                                ).toLocaleDateString("es-CL", {
                                  day: "numeric",
                                  month: "short",
                                  year: "numeric",
                                })}
                              </time>
                            )}
                            {card.description && (
                              <AlignLeft
                                size={15}
                                aria-label="Con descripción"
                              />
                            )}
                            {card.detail?.checks.map((g, i) => (
                              <span key={i} title={g.name}>
                                <SquareCheck size={14} />
                                {g.items.filter((x) => x.done).length}/
                                {g.items.length}
                              </span>
                            ))}
                          </span>
                        </button>
                      </article>
                    </Fragment>
                  ),
              )}
              {dragOver?.list === lane.id &&
                dragOver.index >= lane.cards.length &&
                dragOver.id !== lane.cards.at(-1)?.id && (
                  <div
                    className="cardDropPlaceholder"
                    style={{ height: dragOver.height }}
                    aria-hidden="true"
                  />
                )}
            </div>
            <button
              className="plus"
              onDragOver={(e) => {
                e.preventDefault();
                e.stopPropagation();
                cardTarget(lane.id, lane.cards.length);
              }}
              onDrop={(e) => {
                e.stopPropagation();
                drop(lane.cards.length, lane.id);
              }}
              onClick={() => add(lane)}
            >
              ＋ Añade una tarjeta
            </button>
          </section>
        ))}
        <button className="more" onClick={() => show()}>
          ＋ Añadir lista
        </button>
      </div>
      <dialog
        className={t?.id ? "expanded" : ""}
        aria-label={t?.id ? "Detalle de tarjeta" : "Edición"}
        ref={dialog}
        onClose={() => open(null)}
      >
        {t?.id && l ? (
          <DetailView
            initialMembers={members}
            card={t}
            lane={l}
            lists={lists}
            slug={slug}
            update={set}
            close={() => dialog.current?.close()}
            archive={() => archive(t.id)}
          />
        ) : (
          edit && (
            <form
              key={t?.id || l?.id || "new"}
              onSubmit={(e) => {
                e.preventDefault();
                const data = new FormData(e.currentTarget),
                  title = String(data.get("title"));
                if (!title.trim()) return;
                if (t && l)
                  submit({
                    type: "save",
                    list: l.id,
                    card: {
                      ...t,
                      title,
                      description: String(data.get("description")),
                      due: String(data.get("due")),
                    },
                  });
                else submit({ type: "list", id: l?.id, title });
              }}
            >
              <h2>
                {t
                  ? t.id
                    ? "Editar tarjeta"
                    : "Nueva tarjeta"
                  : l
                    ? "Editar lista"
                    : "Nueva lista"}
                <button
                  type="button"
                  aria-label="Cerrar"
                  onClick={() => dialog.current?.close()}
                >
                  ✕
                </button>
              </h2>
              <label>
                Título
                <input
                  autoFocus
                  required
                  name="title"
                  maxLength={t ? 255 : 160}
                  defaultValue={t ? t.title : l?.title}
                />
              </label>
              {t && (
                <>
                  <label>
                    Descripción
                    <textarea
                      name="description"
                      maxLength={10000}
                      defaultValue={t.description}
                    />
                  </label>
                  <label>
                    Vencimiento
                    <input type="date" name="due" defaultValue={t.due} />
                  </label>
                </>
              )}
              {l && (!t || t.id) && (
                <>
                  <label>
                    Mover inmediatamente
                    <select
                      value=""
                      onChange={(e) => {
                        const [key, n] = e.target.value.split(":");
                        submit({
                          type: "move",
                          id: t?.id || l.id,
                          revision:t?.revision,
                          list: t ? key : undefined,
                          index: Number(n),
                        });
                      }}
                    >
                      <option disabled value="">
                        Elegir posición
                      </option>
                      {t
                        ? lists.map((x) => (
                            <optgroup key={x.id} label={x.title}>
                              {Array.from(
                                { length: x.cards.length + Number(x !== l) },
                                (_, i) => (
                                  <option key={i} value={x.id + ":" + i}>
                                    {x.title} · {i + 1}
                                  </option>
                                ),
                              )}
                            </optgroup>
                          ))
                        : lists.map((x, i) => (
                            <option key={x.id} value={":" + i}>
                              {i + 1}
                            </option>
                          ))}
                    </select>
                  </label>
                  <button type="button" onClick={() => archive(t?.id || l.id)}>
                    Archivar {t ? "tarjeta" : "lista"}
                  </button>
                </>
              )}
              {error && <span role="alert">{error}</span>}
              <button disabled={busy} className="save">
                {busy ? "Guardando…" : "Guardar"}
              </button>
            </form>
          )
        )}
      </dialog>
    </main>
  );
}
