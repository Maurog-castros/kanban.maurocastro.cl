import type { Lane } from "./board";

export const participant = { id: 20, handle: "@iamiko" };
export function mentionStart(value: string, cursor: number) {
  const token = value
    .slice(0, cursor)
    .match(/(?:^|\s)(@\w*)$/)?.[1]
    ?.toLowerCase();
  return token &&
    token !== participant.handle &&
    participant.handle.startsWith(token)
    ? cursor - token.length
    : -1;
}

export const normalize = (s: string) =>
  s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
export type Speaker = { name: string; role: string; board: string } & (
  | { mode: "private"; email: string }
  | { mode: "board" }
);

export function speakerContext(speaker: Speaker) {
  const roles: Record<string, string> = {
    owner: "propietario", admin: "administrador", editor: "editor", viewer: "solo lectura",
  };
  return {
    nombre: speaker.name.includes("@") ? "" : speaker.name.trim(),
    rol: roles[speaker.role] || "miembro",
    tablero: speaker.board,
  };
}

export function identityReply(question: string, speaker: Speaker) {
  const q = normalize(question).replace(/[¿?¡!.,]/g, " ").trim().replace(/\s+/g, " ");
  if (!/^(?:hola )?(?:quien soy(?: yo)?|como me llamo|cual es mi (?:nombre|rol|correo|email)|que rol tengo|con que cuenta estoy)(?: en (?:este|el) tablero)?$/.test(q))
    return;
  const { nombre, rol, tablero } = speakerContext(speaker);
  if (speaker.mode === "board" && /correo|email|cuenta/.test(q))
    return "Puedes consultar tu cuenta en el chat privado.";
  const account = speaker.mode === "private" ? speaker.email : "";
  const who = nombre && account ? nombre + " (" + account + ")" : nombre || account;
  return (who ? "Eres " + who + ". " : "") + "Tu rol en «" + tablero + "» es " + rol + ".";
}

export function handles(people: { id: number; name: string }[]) {
  const base = people.map(
    (p) =>
      normalize(p.name.replace(/^Agente · /, "")).match(/[a-z0-9_]+/)?.[0] ||
      "agente",
  );
  return people.map((p, i) => ({
    ...p,
    handle:
      "@" +
      base[i] +
      (base.filter((x) => x === base[i]).length > 1 ? "_" + p.id : ""),
  }));
}
export function mentions(text: string) {
  return [
    ...text.matchAll(/(?:^|\s)(@[\p{L}\p{N}_-]+)(?=$|[\s,.:;!?¿¡])/gu),
  ].map((m) => m[1].toLowerCase());
}
export function command(text: string, handle: string) {
  const [first, ...rest] = text.trim().split(/\s+/);
  if (first.toLowerCase() !== handle || mentions(text).length !== 1) return;
  const match = /^(fecha|completa|reabre|mueve) (.+)$/i.exec(rest.join(" "));
  if (!match) return;
  const op = match[1].toLowerCase(),
    parts = match[2].split(" | ");
  if (
    parts.length !== (["fecha", "mueve"].includes(op) ? 2 : 1) ||
    parts.some((x) => !x.trim())
  )
    return;
  const [query, value] = parts;
  if (
    op === "fecha" &&
    (!/^[1-9]\d{3}-\d\d-\d\d$/.test(value) ||
      !Number.isFinite(Date.parse(value)) ||
      new Date(value).toISOString().slice(0, 10) !== value)
  )
    return;
  return { op, query, value };
}
export function report(lists: Lane[], question: string, today: string) {
  const q = normalize(question.replace(/@\S+/g, ""));
  const cards = lists.flatMap((l) =>
    l.cards.map((c) => ({ ...c, lane: l.title })),
  );
  const terms =
    q
      .match(/[a-z0-9]{3,}/g)
      ?.filter(
        (t) =>
          !/^(que|las|los|del|para|con|hay|una|mis|hoy|por|como|estan|esta|cual|tengo|dame|sin|son|mas|sobre|del|analisis|resumen|fecha.*|compromiso.*|vence.*|vencid.*|pendiente.*|actualiz.*|cambio.*|tarjeta.*|tablero|postulacion.*)$/.test(
            t,
          ),
      ) || [];
  const matches = cards.filter((c) =>
    terms.some((t) => normalize(c.title + " " + c.lane).includes(t)),
  );
  const scope = matches.length ? matches : cards;
  const pending = scope.filter((c) => !c.completed),
    late = pending.filter((c) => c.due && c.due < today);
  const recent = /cambio|actualiz|novedad|reciente/.test(q);
  const day = /manana/.test(q)
    ? new Date(Date.parse(today) + 86400000).toISOString().slice(0, 10)
    : /hoy/.test(q)
      ? today
      : q.match(/\d{4}-\d\d-\d\d/)?.[0];
  const rows = recent
    ? scope
        .slice()
        .sort((a, b) => (b.lastActivity || 0) - (a.lastActivity || 0))
    : /vencid|atrasad/.test(q)
      ? late
      : day
        ? pending.filter((c) => c.due === day)
        : /sin fecha/.test(q)
          ? pending.filter((c) => !c.due)
          : (matches.length ? matches : pending).sort((a, b) =>
              (a.due || "z").localeCompare(b.due || "z"),
            );
  const counts = new Map<string, number>();
  pending.forEach((c) => counts.set(c.lane, (counts.get(c.lane) || 0) + 1));
  const top = [...counts].sort((a, b) => b[1] - a[1])[0];
  return [
    matches.length ? "Coincidencias" : "Tablero completo",
    pending.length +
      " pendientes · " +
      late.length +
      " vencidas · " +
      pending.filter((c) => !c.due).length +
      " sin fecha",
    top ? "Mayor carga en " + top[0] + " (" + top[1] + ")" : "",
    rows.length ? "" : "Sin resultados para este filtro.",
    ...rows.slice(0, 10).map(
      (c) =>
        "• " +
        c.title +
        " · " +
        c.lane +
        " · " +
        (c.completed ? "Completada" : c.due || "Sin fecha") +
        (recent && c.lastActivity
          ? " · Actividad " +
            new Date(c.lastActivity).toLocaleString("es-CL", {
              timeZone: "America/Santiago",
            })
          : "") +
        (matches.length === 1
          ? "\n" + (c.description || "").slice(0, 600)
          : ""),
    ),
    rows.length > 10 ? "Mostrando 10 de " + rows.length : "",
  ]
    .filter(Boolean)
    .join("\n");
}
