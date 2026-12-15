import type { BoardMember, Lane } from "@/lib/board";

export const labelNames = ["Verde", "Amarillo", "Rojo", "Morado", "Azul", "Rosa", "Naranja", "Turquesa", "Oliva", "Gris"];
export type Filters = {
  query: string;
  members: number[];
  labels: number[];
  status: boolean[];
  due: string[];
  activity: number[];
  all: boolean;
};
export const emptyFilters: Filters = {
  query: "", members: [], labels: [], status: [], due: [], activity: [], all: false,
};

const normalize = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const day = 86400000;

export function filterLists(lists: Lane[], f: Filters, members: BoardMember[], now: number) {
  const query = normalize(f.query.trim());
  const names = new Map(members.map(m => [m.id, m.name]));
  function selected(ids: number[], options: number[]) {
    if (!ids.length) return options.includes(-1) && (!f.all || options.length === 1);
    return f.all ? options.every(id => ids.includes(id)) : options.some(id => ids.includes(id));
  }
  return lists.map(lane => ({
    ...lane,
    cards: lane.cards.filter(card => {
      const d = card.detail;
      const assigned = d?.members ?? [];
      const labels = d?.labels ?? [];
      if (query && !normalize([
        card.title, card.description, ...assigned.map(id => names.get(id)),
        ...labels.map(id => labelNames[id]),
      ].join(" ")).includes(query)) return false;
      if (f.members.length && !selected(assigned, f.members)) return false;
      if (f.labels.length && !selected(labels, f.labels)) return false;
      if (f.status.length && !f.status.includes(card.completed)) return false;
      if (f.due.length) {
        const delta = Date.parse(card.due + "T" + (d?.time || "23:59")) - now;
        if (!f.due.some(value => {
          if (!card.due) return value === "none";
          if (value === "late") return delta < 0 && !card.completed;
          return delta >= 0 && delta <= Number(value) * day;
        })) return false;
      }
      const age = card.lastActivity ? now - card.lastActivity : Infinity;
      return !f.activity.length || f.activity.some(weeks =>
        weeks === 0 ? age > 28 * day : age <= weeks * 7 * day);
    }),
  }));
}
