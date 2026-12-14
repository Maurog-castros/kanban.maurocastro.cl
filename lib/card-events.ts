import type { Card, Detail } from "./board";
const colors = [
  "verde",
  "amarillo",
  "rojo",
  "violeta",
  "azul",
  "rosa",
  "naranja",
  "turquesa",
  "lima",
  "gris",
];
const empty: Detail = {
  labels: [],
  members: [],
  links: [],
  checks: [],
  time: "",
  cover: -1,
};
function date(card: Card, d: Detail) {
  return card.due
    ? [card.due.split("-").reverse().join("/"), d.time]
        .filter(Boolean)
        .join(" a las ")
    : "";
}
export function cardEvents(
  before: Card,
  after: Card,
  names: Map<number, string>,
) {
  const a = before.detail ?? empty,
    b = after.detail ?? empty,
    events: string[] = [];
  if (before.title !== after.title)
    events.push(`cambió el título de «${before.title}» a «${after.title}»`);
  if (before.description !== after.description)
    events.push(
      after.description ? "editó la descripción" : "quitó la descripción",
    );
  if (before.completed !== after.completed)
    events.push(after.completed ? "completó la tarjeta" : "reabrió la tarjeta");
  if (date(before, a) !== date(after, b))
    events.push(
      after.due
        ? "estableció el vencimiento para el " + date(after, b)
        : "quitó el vencimiento",
    );
  for (const [key, label] of [
    ["start", "el inicio"],
    ["reminder", "el recordatorio"],
    ["fields", "los campos personalizados"],
    ["full", "el tamaño de portada"],
    ["accessible", "el patrón de colores"],
  ] as const)
    if (JSON.stringify(a[key]) !== JSON.stringify(b[key]))
      events.push("actualizó " + label);
  if ((a.image || "") !== (b.image || ""))
    events.push(
      b.image ? "añadió una imagen de portada" : "quitó la imagen de portada",
    );
  else if (a.cover !== b.cover)
    events.push(
      b.cover < 0
        ? "quitó la portada"
        : "cambió la portada a " + colors[b.cover],
    );
  function diff<T>(prev: T[], next: T[], name: (v: T) => string) {
    for (const v of prev)
      if (!next.includes(v)) events.push("quitó " + name(v));
    for (const v of next)
      if (!prev.includes(v)) events.push("añadió " + name(v));
  }
  diff(a.labels, b.labels, (i) => "la etiqueta " + colors[i]);
  diff(a.members, b.members, (i) => "a " + (names.get(i) ?? "un miembro"));
  diff(a.links, b.links, (url) =>
    url.startsWith("/")
      ? "el archivo " + (b.captions?.[url] || a.captions?.[url] || "adjunto")
      : "un enlace a " + new URL(url).hostname,
  );
  const remaining = [...a.checks];
  for (const group of b.checks) {
    const index = remaining.findIndex((x) => x.name === group.name);
    const prev = index < 0 ? undefined : remaining.splice(index, 1)[0];
    if (!prev) events.push("añadió el checklist «" + group.name + "»");
    const items = [...(prev?.items ?? [])];
    for (const item of group.items) {
      const j = items.findIndex((x) => x.text === item.text);
      const old = j < 0 ? undefined : items.splice(j, 1)[0];
      const label = "«" + item.text + "» en " + group.name;
      if (!old) events.push("añadió " + label);
      if (!!old?.done !== item.done)
        events.push((item.done ? "completó " : "desmarcó ") + label);
    }
    for (const x of items)
      events.push("quitó «" + x.text + "» de " + group.name);
  }
  for (const x of remaining) events.push("quitó el checklist «" + x.name + "»");
  return events;
}
