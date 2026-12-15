"use client";
import {
  ChevronDown,
  ChevronRight,
  Columns3,
  Crosshair,
  Download,
  Eye,
  Link2,
  Plus,
} from "lucide-react";
import Link from "next/link";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
} from "react";
import { background } from "@/lib/backgrounds";
import type { Card, Detail, Lane } from "@/lib/board";
import { createsCycle, type Dependency } from "@/lib/dependencies";
import { colors } from "@/lib/labels";
import { change } from "../../actions";
import { Views } from "../views";
import { link, share, unlink, unshare } from "./actions";
import "../board.css";
import "./gantt.css";

const DAY = 86_400_000;
const ROW = 36;
const LEFT = 520;
const SCALES = { Día: 36, Semana: 16, Mes: 5 } as const;
type Scale = keyof typeof SCALES;
const MONTHS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const WEEKDAY = "DLMMJVS";
const pad = (n: number) => String(n).padStart(2, "0");
const FORMATS = {
  "dd/mm/aa": (d: Date) => pad(d.getUTCDate()) + "/" + pad(d.getUTCMonth() + 1) + "/" + String(d.getUTCFullYear()).slice(2),
  "dd mmm": (d: Date) => d.getUTCDate() + " " + MONTHS[d.getUTCMonth()].slice(0, 3),
  "aaaa-mm-dd": (d: Date) => d.toISOString().slice(0, 10),
} as const;
type Format = keyof typeof FORMATS;
const EMPTY: Detail = { labels: [], members: [], checks: [], links: [], cover: -1, time: "" };

const noop = () => () => {};
// Dates are calendar days: keep them in UTC so no timezone shifts a bar.
const parse = (s?: string) =>
  s && /^\d{4}-\d\d-\d\d$/.test(s) ? Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)) : undefined;
const iso = (t: number) => new Date(t).toISOString().slice(0, 10);
const localToday = () => {
  const d = new Date();
  return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
};

type Span = { from: number; to: number; milestone: boolean };
type Mode = "move" | "start" | "end";
type Drag = { id: string; mode: Mode; x0: number; delta: number };
/** Pending dependency drawn from the connector of `from` to the pointer. */
type Linking = { from: string; x: number; y: number };
/** Fields a Gantt edit may change; `start: null` clears the start date. */
type Patch = { due?: string; start?: string | null; completed?: boolean };
type Row =
  | { kind: "lane"; lane: Lane; count: number; open: boolean; summary?: { from: number; to: number } }
  | { kind: "card"; lane: Lane; card: Card; span?: Span }
  | { kind: "add"; lane: Lane };

function span(card: Card): Span | undefined {
  const start = parse(card.detail?.start),
    due = parse(card.due);
  if (start === undefined && due === undefined) return;
  return { from: start ?? due!, to: due ?? start!, milestone: start === undefined || due === undefined };
}
function shift(s: Span, mode: Mode, d: number): Span {
  if (mode === "move" || s.milestone) return { ...s, from: s.from + d * DAY, to: s.to + d * DAY };
  if (mode === "start") return { ...s, from: Math.min(s.from + d * DAY, s.to) };
  return { ...s, to: Math.max(s.to + d * DAY, s.from) };
}
/** Translate a new span back into the card fields it came from. */
function patchFor(card: Card, s: Span): Patch {
  if (!s.milestone) return { start: iso(s.from), due: iso(s.to) };
  return card.due ? { due: iso(s.to) } : { start: iso(s.from) };
}
function apply(card: Card, p: Patch): Card {
  const next = { ...card };
  if (p.due !== undefined) next.due = p.due;
  if (p.completed !== undefined) next.completed = p.completed;
  if (p.start !== undefined) {
    const detail = { ...(card.detail ?? EMPTY) };
    if (p.start) detail.start = p.start;
    else delete detail.start;
    next.detail = detail;
  }
  return next;
}
function color(card: Card) {
  const d = card.detail;
  const i = d && d.cover >= 0 ? d.cover : d?.labels?.[0];
  return i === undefined ? "#4c8df6" : colors[i];
}
const message = (e: unknown, fallback: string) =>
  e instanceof Error && /circular|Solo|propietario/.test(e.message) ? e.message + "." : fallback;

export default function Gantt({
  slug,
  name,
  lists: initial,
  deps: initialDeps,
  palette,
  mode,
  shared: initiallyShared,
}: {
  slug: string;
  name: string;
  lists: Lane[];
  deps: Dependency[];
  palette: string;
  /** owner: edit + share · edit: edit · view: read-only member · public: anonymous share link */
  mode: "owner" | "edit" | "view" | "public";
  shared: boolean;
}) {
  const editable = mode === "owner" || mode === "edit";
  const isPublic = mode === "public";
  const [lists, setLists] = useState(initial);
  const [deps, setDeps] = useState(initialDeps);
  const [scale, setScale] = useState<Scale>("Día");
  const [format, setFormat] = useState<Format>("dd/mm/aa");
  const [hideDone, setHideDone] = useState(false);
  const [query, setQuery] = useState("");
  const [closed, setClosed] = useState<Set<string>>(new Set());
  const [drag, setDrag] = useState<Drag | null>(null);
  const [linking, setLinking] = useState<Linking | null>(null);
  const [adding, setAdding] = useState<string | null>(null);
  const [saving, setSaving] = useState(0);
  const [error, report] = useState("");
  const [isShared, setShared] = useState(initiallyShared);
  const [shareUrl, setShareUrl] = useState("");
  const [exporting, setExporting] = useState(false);
  // Client-only: the server has no idea of the viewer's calendar day.
  const today = useSyncExternalStore(noop, localToday, () => undefined);
  const scroller = useRef<HTMLDivElement>(null);
  const grid = useRef<HTMLDivElement>(null);
  const links = useRef<SVGSVGElement>(null);
  const shareDialog = useRef<HTMLDialogElement>(null);
  const px = SCALES[scale];
  const fmt = FORMATS[format];
  const show = (s?: string) => (parse(s) === undefined ? "" : fmt(new Date(parse(s)!)));

  // ---- Persistence ---------------------------------------------------------
  // Last state confirmed by the server and a serial queue of edits. Each edit is
  // rebuilt on top of the confirmed state when it runs, so revisions are fresh
  // even when several edits to the same card are queued.
  const confirmed = useRef(initial);
  const confirmedDeps = useRef(initialDeps);
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const inFlight = useRef(0);

  function enqueue(job: () => Promise<void>, fallback: string) {
    inFlight.current++;
    setSaving((n) => n + 1);
    queue.current = queue.current.then(async () => {
      try {
        await job();
      } catch (e) {
        report(message(e, fallback));
      } finally {
        // Only the last queued edit replaces local state: earlier ones would
        // briefly undo optimistic edits that are still waiting their turn.
        if (inFlight.current === 1) {
          setLists(confirmed.current);
          setDeps(confirmedDeps.current);
        }
        inFlight.current--;
        setSaving((n) => n - 1);
      }
    });
  }

  function save(id: string, p: Patch) {
    const lane = lists.find((l) => l.cards.some((c) => c.id === id));
    if (!lane || !editable) return;
    const next = apply(lane.cards.find((c) => c.id === id)!, p);
    const s = parse(next.detail?.start),
      d = parse(next.due);
    if (s !== undefined && d !== undefined && s > d) return report("El inicio debe ser anterior al vencimiento.");
    report("");
    setLists((ls) => ls.map((l) => (l.id === lane.id ? { ...l, cards: l.cards.map((c) => (c.id === id ? next : c)) } : l)));
    enqueue(async () => {
      const base = confirmed.current.flatMap((l) => l.cards).find((c) => c.id === id);
      const list = confirmed.current.find((l) => l.cards.some((c) => c.id === id))?.id;
      if (!base || !list) throw Error("Tarjeta inexistente");
      confirmed.current = await change(slug, { type: "save", list, card: apply(base, p), detailSave: p.start !== undefined });
    }, "No se pudo guardar. Se restauraron las fechas anteriores.");
  }

  function create(list: string, title: string) {
    if (!editable || !title.trim()) return;
    report("");
    enqueue(async () => {
      confirmed.current = await change(slug, {
        type: "save",
        list,
        card: { id: "", title: title.trim(), description: "", due: "", completed: false },
      });
    }, "No se pudo crear la tarjeta.");
  }

  function addDependency(card: string, on: string) {
    if (!editable || card === on || deps.some((d) => d.card === card && d.on === on)) return;
    if (createsCycle(deps, card, on)) return report("Esa dependencia crearía un ciclo.");
    report("");
    setDeps((ds) => [...ds, { card, on }]);
    enqueue(async () => {
      confirmedDeps.current = await link(slug, card, on);
    }, "No se pudo crear la dependencia.");
  }

  function removeDependency(d: Dependency, label: string) {
    if (!editable || !confirm("¿Quitar la dependencia " + label + "?")) return;
    report("");
    setDeps((ds) => ds.filter((x) => x.card !== d.card || x.on !== d.on));
    enqueue(async () => {
      confirmedDeps.current = await unlink(slug, d.card, d.on);
    }, "No se pudo quitar la dependencia.");
  }

  // ---- Drag ----------------------------------------------------------------
  function grab(e: PointerEvent<HTMLElement>, id: string, mode: Mode) {
    if (!editable || e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    try {
      (e.currentTarget.closest(".g-bar, .g-milestone") as HTMLElement).setPointerCapture(e.pointerId);
    } catch {
      // Pointer already gone (e.g. released before React ran): drag without capture.
    }
    setDrag({ id, mode, x0: e.clientX, delta: 0 });
  }
  function slide(e: PointerEvent<HTMLElement>) {
    if (!drag) return;
    const delta = Math.round((e.clientX - drag.x0) / px);
    if (delta !== drag.delta) setDrag({ ...drag, delta });
  }
  function drop(card: Card) {
    if (!drag) return;
    const { mode, delta } = drag;
    setDrag(null);
    const s = span(card);
    if (s && delta) save(card.id, patchFor(card, shift(s, mode, delta)));
  }
  function nudge(e: KeyboardEvent<HTMLElement>, card: Card) {
    const step = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0;
    const s = span(card);
    if (!step || !s || !editable) return;
    e.preventDefault();
    save(card.id, patchFor(card, shift(s, e.shiftKey ? "end" : e.altKey ? "start" : "move", step)));
  }

  // ---- Dependency linking ---------------------------------------------------
  const point = (e: { clientX: number; clientY: number }) => {
    const r = links.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  function startLink(e: PointerEvent<HTMLElement>, from: string) {
    if (!editable || e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    setLinking({ from, ...point(e) });
  }
  const linkFrom = linking?.from;
  useEffect(() => {
    if (!linkFrom) return;
    const move = (e: globalThis.PointerEvent) => setLinking((l) => l && { ...l, ...point(e) });
    const up = (e: globalThis.PointerEvent) => {
      const target = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>("[data-card]")?.dataset.card;
      setLinking(null);
      if (target && target !== linkFrom) addDependency(target, linkFrom);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
  }, [linkFrom]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- Layout --------------------------------------------------------------
  const term = query.trim().toLowerCase();
  const rows = useMemo(() => {
    const out: Row[] = [];
    for (const lane of lists) {
      const cards = lane.cards
        .filter((c) => (!hideDone || !c.completed) && (!term || c.title.toLowerCase().includes(term)))
        .map((card) => {
          const s = span(card);
          return { card, span: s && drag?.id === card.id ? shift(s, drag.mode, drag.delta) : s };
        });
      const spans = cards.flatMap((x) => (x.span ? [x.span] : []));
      const open = !closed.has(lane.id);
      out.push({
        kind: "lane",
        lane,
        open,
        count: cards.length,
        summary: spans.length
          ? { from: Math.min(...spans.map((s) => s.from)), to: Math.max(...spans.map((s) => s.to)) }
          : undefined,
      });
      if (!open) continue;
      for (const c of cards) out.push({ kind: "card", lane, ...c });
      if (editable && !term) out.push({ kind: "add", lane });
    }
    return out;
  }, [lists, hideDone, term, drag, closed, editable]);

  // Visible range: every dated card plus today, padded to whole months.
  const [first, days] = useMemo(() => {
    const points = lists.flatMap((l) =>
      l.cards.flatMap((c) => {
        const s = span(c);
        return s ? [s.from, s.to] : [];
      }),
    );
    if (today !== undefined) points.push(today - 14 * DAY, today + 45 * DAY);
    if (!points.length) points.push(Date.UTC(2026, 0, 1));
    const lo = new Date(Math.min(...points)),
      hi = new Date(Math.max(...points));
    const from = Date.UTC(lo.getUTCFullYear(), lo.getUTCMonth(), 1),
      to = Date.UTC(hi.getUTCFullYear(), hi.getUTCMonth() + 1, 1);
    return [from, Math.round((to - from) / DAY)];
  }, [lists, today]);

  const x = (t: number) => ((t - first) / DAY) * px;
  const width = days * px;
  const height = rows.length * ROW;

  const months = useMemo(() => {
    const out: { label: string; left: number; width: number }[] = [];
    for (let d = new Date(first); d.getTime() < first + days * DAY; d.setUTCMonth(d.getUTCMonth() + 1)) {
      const start = d.getTime(),
        end = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1);
      out.push({
        label: MONTHS[d.getUTCMonth()] + " " + d.getUTCFullYear(),
        left: ((start - first) / DAY) * px,
        width: ((end - start) / DAY) * px,
      });
    }
    return out;
  }, [first, days, px]);

  const dayList = useMemo(() => Array.from({ length: days }, (_, i) => new Date(first + i * DAY)), [first, days]);

  // Clicking the empty track of an unscheduled card schedules three days there.
  function schedule(e: MouseEvent<HTMLElement>, card: Card) {
    if (!editable) return;
    const day = first + Math.floor((e.clientX - e.currentTarget.getBoundingClientRect().left) / px) * DAY;
    save(card.id, { start: iso(day), due: iso(day + 2 * DAY) });
  }

  // Bar ends of every visible card, for the dependency arrows.
  const ends = new Map<string, { title: string; y: number; from: number; to: number; x1: number; x2: number }>();
  rows.forEach((r, i) => {
    if (r.kind !== "card" || !r.span) return;
    const s = r.span;
    const mid = x(s.from) + px / 2;
    ends.set(r.card.id, {
      title: r.card.title,
      y: i * ROW + ROW / 2,
      from: s.from,
      to: s.to,
      x1: s.milestone ? mid - 9 : x(s.from),
      x2: s.milestone ? mid + 9 : x(s.to + DAY),
    });
  });
  const arrows = deps.flatMap((d) => {
    const p = ends.get(d.on),
      s = ends.get(d.card);
    if (!p || !s) return [];
    const { x2: x1, y: y1 } = p,
      { x1: x2, y: y2 } = s;
    const path =
      x2 - x1 >= 16
        ? `M${x1},${y1} h8 V${y2} H${x2}`
        : `M${x1},${y1} h8 V${y2 - Math.sign(y2 - y1 || 1) * (ROW / 2)} H${x2 - 10} V${y2} H${x2}`;
    return [{ d, path, late: s.from <= p.to, label: "«" + p.title + "» → «" + s.title + "»" }];
  });

  const goToday = (smooth = true) => {
    const el = scroller.current;
    if (!el || today === undefined) return;
    const left = el.querySelector<HTMLElement>(".g-cols")?.offsetWidth ?? LEFT;
    el.scrollTo({ left: Math.max(0, x(today) - (el.clientWidth - left) / 3), behavior: smooth ? "smooth" : "auto" });
  };
  // Open centered on today once it is known, and again when the scale changes.
  useEffect(() => goToday(false), [today, scale]); // eslint-disable-line react-hooks/exhaustive-deps

  const toggle = (id: string) =>
    setClosed((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  // ---- Export & share -------------------------------------------------------
  async function exportPng() {
    const el = grid.current;
    if (!el || exporting) return;
    setExporting(true);
    report("");
    try {
      const { toPng } = await import("html-to-image");
      const w = el.scrollWidth,
        h = el.scrollHeight;
      // Stay well under browser canvas limits on long boards.
      const ratio = Math.min(2, Math.sqrt(40_000_000 / (w * h)));
      const url = await toPng(el, {
        width: w,
        height: h,
        pixelRatio: ratio,
        backgroundColor: "#161b23",
        filter: (n) => !(n instanceof HTMLElement && n.classList.contains("g-no-export")),
      });
      const a = document.createElement("a");
      a.href = url;
      a.download =
        (name.replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "") || "gantt") + "-" + (today ? iso(today) : "gantt") + ".png";
      a.click();
    } catch {
      report("No se pudo exportar la imagen.");
    } finally {
      setExporting(false);
    }
  }
  async function newShare() {
    if (isShared && !confirm("El link anterior dejará de funcionar. ¿Generar uno nuevo?")) return;
    try {
      const token = await share(slug);
      setShared(true);
      setShareUrl(location.origin + "/share/" + token);
    } catch (e) {
      report(message(e, "No se pudo generar el link."));
    }
  }
  async function revokeShare() {
    if (!confirm("¿Revocar el link público? Quien lo tenga ya no podrá ver el Gantt.")) return;
    try {
      await unshare(slug);
      setShared(false);
      setShareUrl("");
    } catch (e) {
      report(message(e, "No se pudo revocar el link."));
    }
  }

  const unscheduled = rows.filter((r) => r.kind === "card" && !r.span).length;
  const range = (s: Span) => fmt(new Date(s.from)) + (s.milestone ? "" : " → " + fmt(new Date(s.to)));
  const inside = px >= 16;
  const pending = linking && ends.get(linking.from);

  return (
    <main
      className={"kb gantt" + (drag ? " dragging" : "") + (linking ? " linking" : "")}
      style={{ background: background(palette) }}
    >
      <nav>
        {isPublic ? (
          <span className="brand">
            <Columns3 size={20} /> Mi Kanban
          </span>
        ) : (
          <Link href="/boards">
            <Columns3 size={20} /> Mi Kanban
          </Link>
        )}
        <input
          type="search"
          placeholder="Buscar tarjetas"
          aria-label="Buscar tarjetas"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </nav>
      <header>
        <h1>{name}</h1>
        {isPublic ? (
          <span className="badge">
            <Eye size={14} /> Solo lectura
          </span>
        ) : (
          <Views slug={slug} current="gantt" />
        )}
        <small role="status">{saving > 0 ? "Guardando…" : error}</small>
        <div className="tools">
          <div className="seg" role="group" aria-label="Escala">
            {(Object.keys(SCALES) as Scale[]).map((s) => (
              <button key={s} aria-pressed={scale === s} onClick={() => setScale(s)}>
                {s}
              </button>
            ))}
          </div>
          <select value={format} aria-label="Formato de fecha" onChange={(e) => setFormat(e.target.value as Format)}>
            {(Object.keys(FORMATS) as Format[]).map((f) => (
              <option key={f}>{f}</option>
            ))}
          </select>
          <button aria-pressed={hideDone} onClick={() => setHideDone((v) => !v)}>
            {hideDone ? "Mostrar completadas" : "Ocultar completadas"}
          </button>
          <button onClick={() => goToday()}>
            <Crosshair size={16} /> Hoy
          </button>
          <button onClick={exportPng} disabled={exporting}>
            <Download size={16} /> {exporting ? "Exportando…" : "PNG"}
          </button>
          {mode === "owner" && (
            <button
              className={isShared ? "on" : undefined}
              onClick={() => {
                setShareUrl("");
                shareDialog.current?.showModal();
              }}
            >
              <Link2 size={16} /> Compartir
            </button>
          )}
        </div>
      </header>
      <div
        className="gantt-scroll"
        ref={scroller}
        style={{ "--left": LEFT + "px", "--px": px + "px", "--row": ROW + "px" } as CSSProperties}
      >
        <div className="gantt-grid" ref={grid} style={{ width: `calc(var(--left) + ${width}px)` }}>
          <div className="g-head">
            <div className="g-cols">
              <span>Tarjeta</span>
              <span>Inicio</span>
              <span>Vence</span>
              <span aria-label="Completada">✓</span>
            </div>
            <div className="g-time" style={{ width }}>
              <div className="g-months">
                {months.map((m) => (
                  <span key={m.left} style={{ left: m.left, width: m.width }}>
                    <b>{m.label}</b>
                  </span>
                ))}
              </div>
              <div className="g-days">
                {dayList.map((d, i) => {
                  const wd = d.getUTCDay();
                  const visible = px >= 24 || (px >= 12 && wd === 1);
                  return visible ? (
                    <span
                      key={i}
                      style={{ left: i * px, width: px >= 24 ? px : 7 * px }}
                      className={wd === 0 || wd === 6 ? "we" : undefined}
                    >
                      {d.getUTCDate()}
                      {px >= 24 && <small>{WEEKDAY[wd]}</small>}
                    </span>
                  ) : null;
                })}
              </div>
            </div>
          </div>
          <div className="g-body">
            <div className="g-bg" style={{ width }} aria-hidden>
              {px >= 12 &&
                dayList.map((d, i) =>
                  d.getUTCDay() === 0 || d.getUTCDay() === 6 ? <i key={i} style={{ left: i * px, width: px }} /> : null,
                )}
              {months.map((m) => (
                <b key={m.left} style={{ left: m.left }} />
              ))}
              {today !== undefined && today >= first && today < first + days * DAY && (
                <em style={{ left: x(today) + px / 2 }} title="Hoy" />
              )}
            </div>
            <svg className="g-links" ref={links} width={width} height={height} role="group" aria-label="Dependencias">
              <defs>
                <marker id="g-arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto">
                  <path d="M0,0 L8,4 L0,8 z" fill="#c9d2e0" />
                </marker>
                <marker id="g-arrow-late" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto">
                  <path d="M0,0 L8,4 L0,8 z" fill="#ff8f73" />
                </marker>
              </defs>
              {arrows.map(({ d, path, late, label }) => (
                <g
                  key={d.card + d.on}
                  className={"g-arrow" + (late ? " late" : "") + (editable ? " editable" : "")}
                  onClick={() => removeDependency(d, label)}
                >
                  <title>
                    {label +
                      (late ? " · empieza antes de que termine su dependencia" : "") +
                      (editable ? " · clic para quitar" : "")}
                  </title>
                  {/* Presentation attributes, not CSS: the PNG export drops SVG styles from stylesheets. */}
                  <path className="hit" d={path} fill="none" stroke="transparent" strokeWidth={10} />
                  <path
                    d={path}
                    fill="none"
                    stroke={late ? "#ff8f73" : "#c9d2e0"}
                    strokeWidth={1.5}
                    strokeDasharray={late ? "4 3" : undefined}
                    markerEnd={late ? "url(#g-arrow-late)" : "url(#g-arrow)"}
                  />
                </g>
              ))}
              {linking && pending && (
                <path
                  className="g-pending"
                  d={`M${pending.x2},${pending.y} L${linking.x},${linking.y}`}
                  fill="none"
                  stroke="#88baff"
                  strokeWidth={2}
                  strokeDasharray="5 4"
                  markerEnd="url(#g-arrow)"
                />
              )}
            </svg>
            {rows.map((r) => {
              if (r.kind === "lane") {
                const { lane, open, count, summary } = r;
                return (
                  <div key={"l" + lane.id} className="g-row g-lane">
                    <button className="g-cols" aria-expanded={open} onClick={() => toggle(lane.id)}>
                      <span>
                        {open ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                        {lane.title}
                        <small>{count}</small>
                      </span>
                      <span>{summary && fmt(new Date(summary.from))}</span>
                      <span>{summary && fmt(new Date(summary.to))}</span>
                      <span />
                    </button>
                    <div className="g-track">
                      {summary && (
                        <span
                          className="g-summary"
                          style={{ left: x(summary.from), width: x(summary.to + DAY) - x(summary.from) }}
                        />
                      )}
                    </div>
                  </div>
                );
              }
              if (r.kind === "add")
                return (
                  <div key={"a" + r.lane.id} className="g-row g-add g-no-export">
                    <div className="g-cols">
                      {adding === r.lane.id ? (
                        <input
                          autoFocus
                          aria-label={"Nueva tarjeta en " + r.lane.title}
                          placeholder="Título · Enter para crear, Esc para cerrar"
                          maxLength={255}
                          onKeyDown={(e) => {
                            if (e.key === "Escape") setAdding(null);
                            if (e.key === "Enter" && e.currentTarget.value.trim()) {
                              create(r.lane.id, e.currentTarget.value);
                              e.currentTarget.value = "";
                            }
                          }}
                          onBlur={() => setAdding(null)}
                        />
                      ) : (
                        <button onClick={() => setAdding(r.lane.id)}>
                          <Plus size={14} /> Agregar tarjeta
                        </button>
                      )}
                    </div>
                    <div className="g-track" />
                  </div>
                );
              const { card, span: s } = r;
              const end = ends.get(card.id);
              return (
                <div key={card.id} data-card={card.id} className={"g-row" + (card.completed ? " done" : "")}>
                  <div className="g-cols">
                    {isPublic ? (
                      <span title={card.title}>{card.title}</span>
                    ) : (
                      <Link href={"/boards/" + slug + "?card=" + card.id} title={"Abrir " + card.title}>
                        {card.title}
                      </Link>
                    )}
                    <DateCell
                      label={"Inicio de " + card.title}
                      value={card.detail?.start}
                      max={card.due}
                      text={show(card.detail?.start)}
                      editable={editable}
                      onSave={(v) => save(card.id, { start: v || null })}
                    />
                    <DateCell
                      label={"Vencimiento de " + card.title}
                      value={card.due}
                      min={card.detail?.start}
                      text={show(card.due)}
                      editable={editable}
                      onSave={(v) => save(card.id, { due: v })}
                    />
                    <span>
                      <input
                        type="checkbox"
                        checked={card.completed}
                        disabled={!editable}
                        aria-label={"Completada: " + card.title}
                        onChange={(e) => save(card.id, { completed: e.target.checked })}
                      />
                    </span>
                  </div>
                  <div
                    className={"g-track" + (!s && editable ? " empty" : "")}
                    onClick={!s ? (e) => schedule(e, card) : undefined}
                    title={!s && editable ? "Clic para programar" : undefined}
                  >
                    {s &&
                      (s.milestone ? (
                        <span
                          role="slider"
                          tabIndex={editable ? 0 : -1}
                          aria-label={card.title}
                          aria-valuetext={range(s)}
                          aria-valuenow={s.from}
                          className={"g-milestone" + (editable ? " grab" : "")}
                          style={{ left: x(s.from) + px / 2, background: color(card) }}
                          title={card.title + " · " + range(s)}
                          onPointerDown={(e) => grab(e, card.id, "move")}
                          onPointerMove={slide}
                          onPointerUp={() => drop(card)}
                          onPointerCancel={() => setDrag(null)}
                          onKeyDown={(e) => nudge(e, card)}
                        />
                      ) : (
                        <span
                          role="slider"
                          tabIndex={editable ? 0 : -1}
                          aria-label={card.title}
                          aria-valuetext={range(s)}
                          aria-valuenow={s.from}
                          className={"g-bar" + (editable ? " grab" : "")}
                          style={{ left: x(s.from), width: x(s.to + DAY) - x(s.from), background: color(card) }}
                          title={
                            card.title +
                            " · " +
                            range(s) +
                            (editable
                              ? "\nArrastra para mover · bordes para cambiar duración · ←/→ mueve, Shift amplía fin, Alt mueve inicio"
                              : "")
                          }
                          onPointerDown={(e) => grab(e, card.id, "move")}
                          onPointerMove={slide}
                          onPointerUp={() => drop(card)}
                          onPointerCancel={() => setDrag(null)}
                          onKeyDown={(e) => nudge(e, card)}
                        >
                          {editable && <i className="h start" onPointerDown={(e) => grab(e, card.id, "start")} />}
                          <span>{inside && card.title}</span>
                          {editable && <i className="h end" onPointerDown={(e) => grab(e, card.id, "end")} />}
                        </span>
                      ))}
                    {end && !inside && (
                      <span className="g-label" style={{ left: end.x2 + (editable ? 16 : 6) }}>
                        {card.title}
                      </span>
                    )}
                    {end && editable && (
                      <span
                        className="g-dot g-no-export"
                        style={{ left: end.x2 + 3 }}
                        title="Arrastra hasta otra tarjeta para que dependa de esta"
                        onPointerDown={(e) => startLink(e, card.id)}
                      />
                    )}
                    {drag?.id === card.id && s && (
                      <span className="g-tip" style={{ left: x(s.from) }}>
                        {range(s)}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
      <footer className="g-foot" role="status">
        {unscheduled === 1
          ? "1 tarjeta sin fechas"
          : unscheduled
            ? unscheduled + " tarjetas sin fechas"
            : "Todas las tarjetas visibles tienen fecha"}
        {editable && unscheduled > 0 && " · clic en su fila del cronograma para programarlas"}
        {editable && " · arrastra el punto al final de una barra hasta otra tarjeta para crear una dependencia"}
      </footer>
      {mode === "owner" && (
        <dialog ref={shareDialog} className="g-share" aria-label="Compartir Gantt">
          <h2>Compartir Gantt</h2>
          <p>
            Un link público muestra este Gantt en solo lectura a cualquiera que lo tenga, sin cuenta: títulos, fechas,
            etiquetas y dependencias. No muestra descripciones, miembros, adjuntos ni comentarios.
          </p>
          {shareUrl ? (
            <>
              <p className="warn">Copia el link ahora: por seguridad no se vuelve a mostrar.</p>
              <div className="copy">
                <input readOnly value={shareUrl} aria-label="Link público" onFocus={(e) => e.currentTarget.select()} />
                <button onClick={() => navigator.clipboard?.writeText(shareUrl)}>Copiar</button>
              </div>
            </>
          ) : (
            <p className="state">{isShared ? "Hay un link público activo." : "No hay link público."}</p>
          )}
          <div className="actions">
            {isShared && (
              <button className="danger" onClick={revokeShare}>
                Revocar link
              </button>
            )}
            <button onClick={newShare}>{isShared ? "Generar link nuevo" : "Generar link"}</button>
            <button onClick={() => shareDialog.current?.close()}>Cerrar</button>
          </div>
        </dialog>
      )}
    </main>
  );
}

/** Formatted date that turns into a native date input while editing. */
function DateCell({
  label,
  value,
  text,
  min,
  max,
  editable,
  onSave,
}: {
  label: string;
  value?: string;
  text: string;
  min?: string;
  max?: string;
  editable: boolean;
  onSave: (v: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  if (!editable) return <span>{text}</span>;
  if (!editing)
    return (
      <button className="g-date" aria-label={label + (text ? ": " + text : ": sin fecha")} onClick={() => setEditing(true)}>
        {text || "—"}
      </button>
    );
  return (
    <input
      type="date"
      className="g-date"
      aria-label={label}
      autoFocus
      defaultValue={value || ""}
      min={min || undefined}
      max={max || undefined}
      onKeyDown={(e) => {
        if (e.key === "Escape") setEditing(false);
        if (e.key === "Enter") e.currentTarget.blur();
      }}
      onBlur={(e) => {
        setEditing(false);
        if (e.currentTarget.value !== (value || "")) onSave(e.currentTarget.value);
      }}
    />
  );
}
