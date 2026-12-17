import type { Lane } from "./board";

export type Exchange = { question: string; answer: string };
export type Note = { card_id: string; message: string };
const clean = (s: string) =>
  s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
export function withoutSources(text: string) {
  return text.replace(/^\s*Fuentes consultadas\s*·[^\n]*$/gim, "").trim();
}
export function recentTurns(value: unknown): Exchange[] {
  if (!Array.isArray(value)) return [];
  return value.slice(-4).flatMap((v) =>
    typeof v?.question === "string" && typeof v?.answer === "string"
      ? [
          {
            question: v.question.slice(0, 1200),
            answer: withoutSources(v.answer).slice(0, 1400),
          },
        ]
      : [],
  );
}
export function evidence(lists: Lane[], notes: Note[], query: string) {
  const words = [...new Set(clean(query).match(/[a-z0-9]{2,}/g) || [])].filter(
    (w) =>
      !/^(de|en|el|un|la|los|las|me|mi|con|por|para|del|que|como|cual|es|una|esta|hay|mis|sobre|tarea|tarjeta|debo|tengo|donde|al|se|lo|te|sin|mas|puedes|dime|hola)$/.test(
        w,
      ),
  );
  const pattern = words.length ? new RegExp(words.join("|")) : /$^/;
  const byCard = new Map<string, string[]>();
  for (const n of notes) {
    const rows = byCard.get(n.card_id) || [];
    rows.push(n.message);
    byCard.set(n.card_id, rows);
  }
  const score = (s: string) => {
    const text = clean(s);
    return words.filter((w) => text.includes(w)).length;
  };
  return lists
    .flatMap((l) =>
      l.cards.map((c) => {
        const lines = [
          c.description || "",
          ...(c.detail?.checks || []).flatMap((g) =>
            g.items.map((i) => (i.done ? "Hecho: " : "Pendiente: ") + i.text),
          ),
          ...(c.detail?.fields || []).map((f) => f.name + " " + f.value),
          ...(byCard.get(c.id) || []).map((n) => "Actividad: " + n),
        ];
        const excerpts = [
          ...new Set(lines.flatMap((t) => t.split(/\r?\n/)).filter(Boolean)),
        ]
          .map((line) => {
            const start = Math.max(0, clean(line).search(pattern) - 130);
            return { line: line.slice(start, start + 450), score: score(line) };
          })
          .sort((a, b) => b.score - a.score);
        const relevance =
          score(c.title + " " + l.title + " " + lines.join(" ")) +
          score(c.title);
        return {
          title: c.title,
          list: l.title,
          due: c.due,
          completed: c.completed,
          relevance,
          excerpts: excerpts.slice(0, 6).map((e) => e.line),
        };
      }),
    )
    .sort((a, b) => b.relevance - a.relevance)
    .slice(0, 8);
}
export function offlineReason(
  reason: string,
  results: ReturnType<typeof evidence>,
  question: string,
) {
  const top = results[0];
  if (!top?.relevance || /^(hola|buenas|gracias)[!. ]*$/i.test(question.trim()))
    return reason;
  return (
    reason +
    "\n\nCoincidencia del tablero · " +
    top.title +
    "\n" +
    top.excerpts.slice(0, 2).join("\n")
  );
}
