"use client";
import { ChartGantt, ChevronDown, SquareKanban, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useRef } from "react";
import "./views.css";

/** Board views. Add new ones here; each lives at /boards/<slug><path>. */
export const VIEWS: { id: string; name: string; path: string; icon: LucideIcon }[] = [
  { id: "board", name: "Tablero", path: "", icon: SquareKanban },
  { id: "gantt", name: "Gantt", path: "/gantt", icon: ChartGantt },
];

export function Views({ slug, current }: { slug: string; current: string }) {
  const menu = useRef<HTMLDetailsElement>(null);
  const active = VIEWS.find((v) => v.id === current) ?? VIEWS[0];
  const Icon = active.icon;
  return (
    <details
      className="views-menu"
      ref={menu}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) e.currentTarget.open = false;
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") e.currentTarget.open = false;
      }}
    >
      <summary aria-label={"Vista: " + active.name}>
        <Icon size={16} /> {active.name} <ChevronDown size={14} />
      </summary>
      <nav aria-label="Vistas">
        <b>Vistas</b>
        {VIEWS.map(({ id, name, path, icon: I }) => (
          <Link
            key={id}
            href={"/boards/" + slug + path}
            aria-current={id === current ? "page" : undefined}
            onClick={() => menu.current?.removeAttribute("open")}
          >
            <I size={16} /> {name}
          </Link>
        ))}
      </nav>
    </details>
  );
}
