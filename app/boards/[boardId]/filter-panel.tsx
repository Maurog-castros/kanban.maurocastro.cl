import { ListFilter, X } from "lucide-react";
import type { BoardMember } from "@/lib/board";
import { colors } from "@/lib/labels";
import { emptyFilters, labelNames, type Filters } from "./filters";
import "./filter.css";

export function FilterPanel({ filters: f, update, members, userId, count }: {
  filters: Filters;
  update: (next: Filters) => void;
  members: BoardMember[];
  userId: number;
  count: number;
}) {
  const active = !!(f.query.trim() || f.members.length || f.status.length ||
    f.due.length || f.labels.length || f.activity.length);

  function option<K extends Exclude<keyof Filters, "query" | "all">>(
    group: K, value: Filters[K][number], text: string, color?: string,
  ) {
    const values: (string | number | boolean)[] = f[group];
    const checked = values.includes(value);
    return (
      <label key={String(value)}>
        <input type="checkbox" checked={checked} onChange={() => {
          const next = checked ? values.filter(v => v !== value) : [...values, value];
          update({ ...f, [group]: next });
        }} />
        <span style={color ? { background: color, color: "white" } : undefined}>{text}</span>
      </label>
    );
  }

  return <>
    <button className="filterTrigger" popoverTarget="boardFilters" data-active={active}>
      <ListFilter size={18} /> Filtrar {active && <strong>{count}</strong>}
    </button>
    <div id="boardFilters" popover="auto" role="dialog" aria-label="Filtrar tarjetas">
      <div className="filterTop">
        <strong>Filtrar</strong>
        <button popoverTarget="boardFilters" popoverTargetAction="hide" aria-label="Cerrar filtros"><X size={18} /></button>
      </div>
      <div className="filterBody">
        <label htmlFor="filterSearch">Palabra clave</label>
        <input id="filterSearch" type="search" placeholder="Introduce una palabra clave…"
          value={f.query} onChange={e => update({ ...f, query: e.target.value })} />
        <p>Busca por título, descripción, miembro o etiqueta.</p>
        <fieldset>
          <legend>Miembros</legend>
          {option("members", -1, "Sin miembros")}
          {option("members", userId, "Asignadas a mí")}
          {members.filter(m => m.id !== userId).map(m => option("members", m.id, m.name))}
        </fieldset>
        <fieldset>
          <legend>Estado</legend>
          {option("status", true, "Completadas")}
          {option("status", false, "Pendientes")}
        </fieldset>
        <fieldset>
          <legend>Vencimiento</legend>
          {option("due", "none", "Sin fecha de vencimiento")}
          {option("due", "late", "Plazo vencido")}
          {option("due", "1", "En las próximas 24 horas")}
          {option("due", "7", "En los próximos 7 días")}
          {option("due", "30", "En los próximos 30 días")}
        </fieldset>
        <fieldset>
          <legend>Etiquetas</legend>
          {option("labels", -1, "Sin etiquetas")}
          {colors.map((color, i) => option("labels", i, labelNames[i], color))}
        </fieldset>
        <fieldset>
          <legend>Actividad</legend>
          {option("activity", 1, "Durante la última semana")}
          {option("activity", 2, "Durante las últimas dos semanas")}
          {option("activity", 4, "Durante las últimas cuatro semanas")}
          {option("activity", 0, "Sin actividad en cuatro semanas")}
        </fieldset>
        <label htmlFor="matchMode">Coincidencia dentro de miembros y etiquetas</label>
        <select id="matchMode" value={f.all ? "all" : "any"}
          onChange={e => update({ ...f, all: e.target.value === "all" })}>
          <option value="any">Cualquier coincidencia</option>
          <option value="all">Todas las coincidencias</option>
        </select>
      </div>
      <div className="filterBottom">
        <span role="status">{count === 1 ? "1 tarjeta" : count + " tarjetas"}</span>
        <button onClick={() => update(emptyFilters)}>Limpiar filtros</button>
      </div>
    </div>
  </>;
}
