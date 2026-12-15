"use client";
import {
  ChartGantt,
  ChevronDown,
  ChevronRight,
  Columns3,
  Crosshair,
  SquareKanban,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import { background } from "@/lib/backgrounds";
import type { Card, Lane } from "@/lib/board";
import { colors } from "@/lib/labels";
import "../board.css";
import "./gantt.css";

const DAY = 86_400_000;
const ROW = 36;
const LEFT = 520;
const SCALES = { Día: 36, Semana: 16, Mes: 5 } as const;
type Scale = keyof typeof SCALES;
const FORMATS = {
  "dd/mm/aa": (d: Date) => pad(d.getUTCDate()) + "/" + pad(d.getUTCMonth() + 1) + "/" + String(d.getUTCFullYear()).slice(2),
  "dd mmm": (d: Date) => d.getUTCDate() + " " + MONTHS[d.getUTCMonth()].slice(0, 3),
  "aaaa-mm-dd": (d: Date) => d.toISOString().slice(0, 10),
} as const;
type Format = keyof typeof FORMATS;
const MONTHS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const WEEKDAY = "DLMMJVS";

const noop = () => () => {};
const pad = (n: number) => String(n).padStart(2, "0");
// Dates are calendar days: keep them in UTC so no timezone shifts a bar.
const parse = (s?: string) => (s && /^\d{4}-\d\d-\d\d$/.test(s) ? Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)) : undefined);
const localToday = () => {
  const d = new Date();
  return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
};

type Span = { from: number; to: number; milestone: boolean };
function span(card: Card): Span | undefined {
  const start = parse(card.detail?.start),
    due = parse(card.due);
  if (start === undefined && due === undefined) return;
  const from = start ?? due!,
    to = due ?? start!;
  return { from, to, milestone: start === undefined || due === undefined };
}
function color(card: Card) {
  const d = card.detail;
  const i = d && d.cover >= 0 ? d.cover : d?.labels?.[0];
  return i === undefined ? "#4c8df6" : colors[i];
}

export default function Gantt({
  slug,
  name,
  lists,
  palette,
}: {
  slug: string;
  name: string;
  lists: Lane[];
  palette: string;
}) {
  const [scale, setScale] = useState<Scale>("Día");
  const [format, setFormat] = useState<Format>("dd/mm/aa");
  const [hideDone, setHideDone] = useState(false);
  const [query, setQuery] = useState("");
  const [closed, setClosed] = useState<Set<string>>(new Set());
  // Client-only: the server has no idea of the viewer's calendar day.
  const today = useSyncExternalStore(noop, localToday, () => undefined);
  const scroller = useRef<HTMLDivElement>(null);
  const px = SCALES[scale];
  const fmt = FORMATS[format];

  const term = query.trim().toLowerCase();
  const groups = useMemo(
    () =>
      lists.map((lane) => {
        const cards = lane.cards
          .filter((c) => (!hideDone || !c.completed) && (!term || c.title.toLowerCase().includes(term)))
          .map((card) => ({ card, span: span(card) }));
        const spans = cards.flatMap((x) => (x.span ? [x.span] : []));
        return {
          lane,
          cards,
          summary: spans.length
            ? { from: Math.min(...spans.map((s) => s.from)), to: Math.max(...spans.map((s) => s.to)) }
            : undefined,
        };
      }),
    [lists, hideDone, term],
  );

  // Visible range: every dated card plus today, padded to whole months.
  const [first, days] = useMemo(() => {
    const points = lists.flatMap((l) => l.cards.flatMap((c) => {
      const s = span(c);
      return s ? [s.from, s.to] : [];
    }));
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

  const dayList = useMemo(
    () => Array.from({ length: days }, (_, i) => new Date(first + i * DAY)),
    [first, days],
  );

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

  const unscheduled = groups.reduce((n, g) => n + g.cards.filter((c) => !c.span).length, 0);

  return (
    <main className="kb gantt" style={{ background: background(palette) }}>
      <nav>
        <Link href="/boards">
          <Columns3 size={20} /> Mi Kanban
        </Link>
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
        <div className="views" role="tablist" aria-label="Vista">
          <Link href={"/boards/" + slug} role="tab" aria-selected={false}>
            <SquareKanban size={16} /> Tablero
          </Link>
          <span role="tab" aria-selected>
            <ChartGantt size={16} /> Gantt
          </span>
        </div>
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
        </div>
      </header>
      <div className="gantt-scroll" ref={scroller} style={{ "--left": LEFT + "px", "--px": px + "px", "--row": ROW + "px" } as CSSProperties}>
        <div className="gantt-grid" style={{ width: `calc(var(--left) + ${width}px)` }}>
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
                  const show = px >= 24 || (px >= 12 && wd === 1);
                  return show ? (
                    <span key={i} style={{ left: i * px, width: px >= 24 ? px : 7 * px }} className={wd === 0 || wd === 6 ? "we" : undefined}>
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
            {groups.map(({ lane, cards, summary }) => {
              const open = !closed.has(lane.id);
              return (
                <section key={lane.id} className="g-group">
                  <div className="g-row g-lane">
                    <button className="g-cols" aria-expanded={open} onClick={() => toggle(lane.id)}>
                      <span>
                        {open ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                        {lane.title}
                        <small>{cards.length}</small>
                      </span>
                      <span>{summary && fmt(new Date(summary.from))}</span>
                      <span>{summary && fmt(new Date(summary.to))}</span>
                      <span />
                    </button>
                    <div className="g-track">
                      {summary && (
                        <span className="g-summary" style={{ left: x(summary.from), width: x(summary.to + DAY) - x(summary.from) }} />
                      )}
                    </div>
                  </div>
                  {open &&
                    cards.map(({ card, span: s }) => (
                      <div key={card.id} className={"g-row" + (card.completed ? " done" : "")}>
                        <div className="g-cols">
                          <span title={card.title}>{card.title}</span>
                          <span>{card.detail?.start ? fmt(new Date(parse(card.detail.start)!)) : ""}</span>
                          <span>{card.due ? fmt(new Date(parse(card.due)!)) : ""}</span>
                          <span>
                            <input type="checkbox" checked={card.completed} readOnly disabled aria-label="Completada" />
                          </span>
                        </div>
                        <div className="g-track">
                          {s &&
                            (s.milestone ? (
                              <span
                                className="g-milestone"
                                style={{ left: x(s.from) + px / 2, background: color(card) }}
                                title={card.title + " · " + fmt(new Date(s.from))}
                              />
                            ) : (
                              <span
                                className="g-bar"
                                style={{ left: x(s.from), width: x(s.to + DAY) - x(s.from), background: color(card) }}
                                title={card.title + " · " + fmt(new Date(s.from)) + " → " + fmt(new Date(s.to))}
                              >
                                {px >= 16 && card.title}
                              </span>
                            ))}
                        </div>
                      </div>
                    ))}
                </section>
              );
            })}
          </div>
        </div>
      </div>
      <footer className="g-foot" role="status">
        {unscheduled === 1 ? "1 tarjeta sin fechas" : unscheduled ? unscheduled + " tarjetas sin fechas" : "Todas las tarjetas tienen fecha"}
      </footer>
    </main>
  );
}
