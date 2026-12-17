"use client";
import { AlignLeft, Clock, SquareCheck, Columns3 } from "lucide-react";
import { FilterPanel } from "./filter-panel";
import { emptyFilters, filterLists } from "./filters";
import { Views } from "./views";
import { background } from "@/lib/backgrounds";
import { HistoryDrawer } from "./history/drawer";
import { Chat } from "./chat";
import { MessagesSquare } from "lucide-react";
import { BoardMenu, type Preferences } from "./menu";
import Link from "next/link";
import { useEffect, useId, useState, useRef, type CSSProperties, type ReactNode } from "react";
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MeasuringStrategy,
  MouseSensor,
  TouchSensor,
  closestCenter,
  closestCorners,
  getFirstCollision,
  pointerWithin,
  rectIntersection,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
  type UniqueIdentifier,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  horizontalListSortingStrategy,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
  defaultAnimateLayoutChanges,
  type AnimateLayoutChanges,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import type { Lane, Card, BoardMember } from "@/lib/board";
import { change } from "../actions";
import "./board.css";
import { coverStyle, DetailView } from "./detail";

const LANE = "lane:";
const laneKey = (id: string) => LANE + id;
const isLane = (id: UniqueIdentifier) => String(id).startsWith(LANE);
const laneOf = (lists: Lane[], id: UniqueIdentifier) => {
  const key = String(id);
  return isLane(key)
    ? lists.find((l) => laneKey(l.id) === key)
    : lists.find((l) => l.cards.some((c) => c.id === key));
};
// Keep the dropped item in place instead of animating it back from its old slot.
const animateLayoutChanges: AnimateLayoutChanges = (args) =>
  args.isSorting || args.wasDragging ? false : defaultAnimateLayoutChanges(args);

export default function Board({
  userId,
  slug,
  name,
  initial,
  preferences,
  members,
}: {
  userId: number;
  slug: string;
  name: string;
  initial: Lane[];
  preferences: Preferences;
  members: BoardMember[];
}) {
  const [historyOpen, setHistoryOpen] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [unread, notify] = useState(false);
  const [palette, setPalette] = useState(preferences.palette);
  const [lists, set] = useState(initial),
    [filters, setFilters] = useState(emptyFilters),
    [busy, pending] = useState(false),
    [saving, setSaving] = useState(0),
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
  // Last state confirmed by the server and the serial queue of mutations.
  const confirmed = useRef(initial);
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const inFlight = useRef(0);

  function enqueue(a: Parameters<typeof change>[1], revert: Lane[]) {
    inFlight.current++;
    setSaving((n) => n + 1);
    const job = queue.current.then(async () => {
      try {
        const id = a.type === "move" || a.type === "archive" ? a.id : "";
        const revision = confirmed.current
          .flatMap((l) => l.cards)
          .find((c) => c.id === id)?.revision;
        const next = await change(slug, id ? { ...a, revision } as typeof a : a);
        confirmed.current = next;
        if (inFlight.current === 1) set(next);
      } catch {
        report("No se pudo mover. Se restauró el orden anterior.");
        set(inFlight.current === 1 ? confirmed.current : revert);
      } finally {
        inFlight.current--;
        setSaving((n) => n - 1);
      }
    });
    queue.current = job;
    return job;
  }

  async function submit(a: Parameters<typeof change>[1]) {
    if (busy) return;
    pending(true);
    report("");
    try {
      await queue.current;
      const next = await change(slug, a);
      confirmed.current = next;
      set(next);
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
  function revision(id: string) {
    return lists.flatMap((lane) => lane.cards).find((card) => card.id === id)
      ?.revision;
  }
  function archive(id: string) {
    if (confirm("¿Archivar este elemento y su contenido?"))
      submit({ type: "archive", id, revision: revision(id) });
  }

  // ---- Drag and drop -------------------------------------------------------
  const [active, setActive] = useState<{
    id: string;
    lane: boolean;
    width: number;
  } | null>(null);
  const snapshot = useRef<Lane[]>(lists);
  const lastOver = useRef<UniqueIdentifier | null>(null);
  const dndId = useId();
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: 180, tolerance: 6 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );

  const collision: CollisionDetection = (args) => {
    if (active?.lane)
      return closestCenter({
        ...args,
        droppableContainers: args.droppableContainers.filter((c) =>
          isLane(c.id),
        ),
      });
    const hits = pointerWithin(args);
    let over = getFirstCollision(hits.length ? hits : rectIntersection(args), "id");
    if (over != null) {
      const lane = isLane(over) ? laneOf(lists, over) : undefined;
      if (lane?.cards.length) {
        const ids = new Set(lane.cards.map((c) => c.id));
        over =
          closestCorners({
            ...args,
            droppableContainers: args.droppableContainers.filter((c) =>
              ids.has(String(c.id)),
            ),
          })[0]?.id ?? over;
      }
      lastOver.current = over;
      return [{ id: over }];
    }
    return lastOver.current ? [{ id: lastOver.current }] : [];
  };

  function onDragStart({ active: a }: DragStartEvent) {
    snapshot.current = lists;
    report("");
    setActive({
      id: String(a.id),
      lane: isLane(a.id),
      width: a.rect.current.initial?.width ?? 256,
    });
  }

  function onDragOver({ active: a, over }: DragOverEvent) {
    if (!over || isLane(a.id)) return;
    const from = laneOf(lists, a.id),
      to = laneOf(lists, over.id);
    if (!from || !to || from.id === to.id) return;
    set((prev) => {
      const src = prev.find((l) => l.id === from.id)!,
        dst = prev.find((l) => l.id === to.id)!;
      const card = src.cards.find((c) => c.id === a.id);
      if (!card) return prev;
      let index = dst.cards.length;
      if (!isLane(over.id)) {
        const i = dst.cards.findIndex((c) => c.id === over.id);
        const below =
          a.rect.current.translated &&
          a.rect.current.translated.top > over.rect.top + over.rect.height / 2;
        index = i + (below ? 1 : 0);
      }
      return prev.map((l) =>
        l.id === src.id
          ? { ...l, cards: l.cards.filter((c) => c.id !== a.id) }
          : l.id === dst.id
            ? { ...l, cards: [...l.cards.slice(0, index), card, ...l.cards.slice(index)] }
            : l,
      );
    });
  }

  function onDragEnd({ active: a, over }: DragEndEvent) {
    setActive(null);
    lastOver.current = null;
    const before = snapshot.current;
    if (!over) return set(before);
    if (isLane(a.id)) {
      const from = lists.findIndex((l) => laneKey(l.id) === a.id),
        to = lists.findIndex((l) => laneKey(l.id) === over.id);
      if (from < 0 || to < 0 || from === to) return;
      const next = arrayMove(lists, from, to);
      set(next);
      enqueue({ type: "move", id: lists[from].id, index: to }, before);
      return;
    }
    const lane = laneOf(lists, a.id);
    if (!lane) return set(before);
    let cards = lane.cards;
    if (!isLane(over.id) && over.id !== a.id && laneOf(lists, over.id)?.id === lane.id)
      cards = arrayMove(
        cards,
        cards.findIndex((c) => c.id === a.id),
        cards.findIndex((c) => c.id === over.id),
      );
    const next = lists.map((l) => (l.id === lane.id ? { ...l, cards } : l));
    const index = cards.findIndex((c) => c.id === a.id);
    const origin = laneOf(before, a.id);
    const originIndex = origin?.cards.findIndex((c) => c.id === a.id);
    set(next);
    if (origin?.id === lane.id && originIndex === index) return;
    enqueue({ type: "move", id: String(a.id), list: lane.id, index }, before);
  }

  function onDragCancel() {
    setActive(null);
    lastOver.current = null;
    set(snapshot.current);
  }

  const visible = filterLists(lists, filters, members, now);
  const dragged = active
    ? active.lane
      ? visible.find((l) => laneKey(l.id) === active.id)
      : lists.flatMap((l) => l.cards).find((c) => c.id === active.id)
    : undefined;
  const t = edit?.card,
    l = edit?.lane;
  return (
    <main
      className={"kb" + (active ? " isDragging" : "")}
      style={{ background: background(palette) }}
      aria-busy={busy || saving > 0}
      data-chat-open={chatOpen}
    >
      <nav>
        <Link href="/boards">
          <Columns3 size={20} /> Mi Kanban
        </Link>
        <input
          type="search"
          placeholder="Buscar tarjetas"
          aria-label="Buscar tarjetas"
          value={filters.query}
          onChange={(e) => setFilters({ ...filters, query: e.target.value })}
        />
        <button onClick={() => show()}>＋ Lista</button>
      </nav>
      <header>
        <h1>{name}</h1>
        <Views slug={slug} current="board" />
        <small role="status">
          {busy || saving > 0 ? "Guardando…" : error}
        </small>
        <FilterPanel filters={filters} update={setFilters} members={members} userId={userId}
          count={visible.reduce((sum, lane) => sum + lane.cards.length, 0)} />
        <button className="historyToggle" aria-expanded={chatOpen}
          onClick={() => { setHistoryOpen(false); setChatOpen(!chatOpen); }}>
          <MessagesSquare size={17} /> Chat{unread ? " •" : ""}
        </button>
        <BoardMenu
          historyOpen={historyOpen}
          onHistory={() => { setChatOpen(false); setHistoryOpen(!historyOpen); }}
          people={members}
          slug={slug}
          name={name}
          lists={lists}
          preferences={preferences}
          palette={palette}
          onChange={setPalette}
        />
      </header>
      <div className="boardWorkspace">
      <Chat key={userId + ":" + slug} slug={slug} userId={userId} members={members} open={chatOpen}
        close={() => setChatOpen(false)} notify={notify} disabled={busy || saving > 0}
        update={next => { if (!inFlight.current) { confirmed.current = next; set(next); } }} />
      <HistoryDrawer slug={slug} open={historyOpen} setOpen={value => { setChatOpen(false); setHistoryOpen(value); }}
        onCard={(id) => {
          for (const lane of lists) {
            const card = lane.cards.find((item) => item.id === id);
            if (card) {
              show(lane, card);
              return true;
            }
          }
          return false;
        }}
      />
      <DndContext
        id={dndId}
        sensors={sensors}
        collisionDetection={collision}
        measuring={{ droppable: { strategy: MeasuringStrategy.Always } }}
        onDragStart={onDragStart}
        onDragOver={onDragOver}
        onDragEnd={onDragEnd}
        onDragCancel={onDragCancel}
        accessibility={{
          screenReaderInstructions: {
            draggable:
              "Para mover, presiona espacio o Enter, usa las flechas y vuelve a presionar espacio para soltar. Escape cancela.",
          },
        }}
      >
        <div className="lanes">
          <SortableContext
            items={lists.map((lane) => laneKey(lane.id))}
            strategy={horizontalListSortingStrategy}
          >
            {lists.map((lane, index) => (
              <SortableLane key={lane.id} lane={lane} disabled={busy}>
                {(handle) => (
                  <>
                    <h2 {...handle}>
                      <button onClick={() => show(lane)}>{lane.title}</button>
                      <small>{visible[index].cards.length}</small>
                      <button
                        aria-label={"Opciones de " + lane.title}
                        onClick={() => show(lane)}
                      >
                        •••
                      </button>
                    </h2>
                    <div className="tasks">
                      <SortableContext
                        items={visible[index].cards.map((c) => c.id)}
                        strategy={verticalListSortingStrategy}
                      >
                        {visible[index].cards.map(
                          (card) => (
                              <SortableCard
                                key={card.id}
                                id={card.id}
                                disabled={busy}
                                style={cardStyle(card)}
                              >
                                <CardBody
                                  card={card}
                                  now={now}
                                  open={() => show(lane, card)}
                                  toggle={() =>
                                    submit({
                                      type: "save",
                                      list: lane.id,
                                      card: {
                                        ...card,
                                        completed: !card.completed,
                                      },
                                    })
                                  }
                                />
                              </SortableCard>
                            ),
                        )}
                      </SortableContext>
                    </div>
                    <button className="plus" onClick={() => add(lane)}>
                      ＋ Añade una tarjeta
                    </button>
                  </>
                )}
              </SortableLane>
            ))}
          </SortableContext>
          <button className="more" onClick={() => show()}>
            ＋ Añadir lista
          </button>
        </div>
        <DragOverlay dropAnimation={{ duration: 160, easing: "cubic-bezier(.2,.8,.2,1)" }}>
          {dragged && active ? (
            active.lane ? (
              <section className="dragOverlay lane" style={{ width: active.width }}>
                <h2>
                  <button>{(dragged as Lane).title}</button>
                  <small>{(dragged as Lane).cards.length}</small>
                </h2>
                <div className="tasks">
                  {(dragged as Lane).cards.map((card) => (
                    <article key={card.id} style={cardStyle(card)}>
                      <CardBody card={card} now={now} />
                    </article>
                  ))}
                </div>
              </section>
            ) : (
              <article
                className="dragOverlay"
                style={{ ...cardStyle(dragged as Card), width: active.width }}
              >
                <CardBody card={dragged as Card} now={now} />
              </article>
            )
          ) : null}
        </DragOverlay>
      </DndContext>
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

function cardStyle(card: Card): CSSProperties {
  return card.detail?.full && coverStyle(card.detail)
    ? {
        background: "linear-gradient(#0005,#0009)," + coverStyle(card.detail),
        color: "white",
      }
    : {};
}

type Handle = Record<string, unknown> & {
  ref: (node: HTMLElement | null) => void;
};

function SortableLane({
  lane,
  disabled,
  children,
}: {
  lane: Lane;
  disabled: boolean;
  children: (handle: Handle) => ReactNode;
}) {
  const {
    setNodeRef,
    setActivatorNodeRef,
    attributes,
    listeners,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: laneKey(lane.id),
    disabled,
    animateLayoutChanges,
    data: { type: "lane" },
  });
  return (
    <section
      ref={setNodeRef}
      className={isDragging ? "dragSource" : ""}
      style={{ transform: CSS.Translate.toString(transform), transition }}
    >
      {children({
        ref: setActivatorNodeRef,
        ...attributes,
        ...listeners,
        "aria-roledescription": "lista arrastrable",
      })}
    </section>
  );
}

function SortableCard({
  id,
  disabled,
  style,
  children,
}: {
  id: string;
  disabled: boolean;
  style: CSSProperties;
  children: ReactNode;
}) {
  const {
    setNodeRef,
    attributes,
    listeners,
    transform,
    transition,
    isDragging,
  } = useSortable({ id, disabled, animateLayoutChanges, data: { type: "card" } });
  return (
    <article
      ref={setNodeRef}
      className={isDragging ? "dragSource" : ""}
      style={{
        ...style,
        transform: CSS.Translate.toString(transform),
        transition,
      }}
      {...attributes}
      {...listeners}
      aria-roledescription="tarjeta arrastrable"
    >
      {children}
    </article>
  );
}

function CardBody({
  card,
  now,
  open,
  toggle,
}: {
  card: Card;
  now: number;
  open?: () => void;
  toggle?: () => void;
}) {
  const cover = !card.detail?.full && coverStyle(card.detail);
  return (
    <>
      {cover && (
        <button
          tabIndex={open ? 0 : -1}
          aria-label={"Abrir portada de " + card.title}
          onClick={open}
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
            (cover ? (card.detail?.image ? 100 : 24) : 0),
        }}
        type="checkbox"
        tabIndex={toggle ? 0 : -1}
        aria-label={"Completar " + card.title}
        checked={card.completed}
        readOnly={!toggle}
        onChange={toggle}
      />
      <button tabIndex={open ? 0 : -1} onClick={open}>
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
          Date.parse(card.due + "T" + (card.detail.time || "23:59")) -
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
                card.due < new Date().toLocaleDateString("sv-SE")
                  ? "late"
                  : ""
              }
            >
              <Clock size={14} />
              {new Date(card.due + "T12:00").toLocaleDateString("es-CL", {
                day: "numeric",
                month: "short",
                year: "numeric",
              })}
              {card.detail?.time && " · " + card.detail.time}
            </time>
          )}
          {card.description && (
            <AlignLeft size={15} aria-label="Con descripción" />
          )}
          {card.detail?.checks.map((g, i) => (
            <span key={i} title={g.name}>
              <SquareCheck size={14} />
              {g.items.filter((x) => x.done).length}/{g.items.length}
            </span>
          ))}
        </span>
      </button>
    </>
  );
}
