import type { Lane } from "./board";
const zone = "America/Santiago";
const day = new Intl.DateTimeFormat("sv-SE", {
  timeZone: zone,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
const clock = new Intl.DateTimeFormat("en-GB", {
  timeZone: zone,
  hour: "2-digit",
  minute: "2-digit",
});
const clean = (s: string) =>
  s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
export function wantsAgenda(text: string) {
  return /\b(calendarios?|calendar|agenda|reuniones?|reunion|citas?|meetings?|videollamadas?|horarios?|a que hora|verifica las horas|entrevistas? (?:de |para )?(?:hoy|manana)|que tengo (?:para )?(?:hoy|manana))\b/.test(
    clean(text),
  );
}
function shift(date: string, n: number) {
  return new Date(Date.parse(date + "T12:00Z") + n * 86400000)
    .toISOString()
    .slice(0, 10);
}
export function targetDay(text: string, now = Date.now()) {
  const t = clean(text),
    today = day.format(now);
  const iso = t.match(/\b\d{4}-\d\d-\d\d\b/)?.[0];
  if (iso)
    return Number.isFinite(Date.parse(iso)) && shift(iso, 0) === iso
      ? iso
      : null;
  if (
    /\b(semana|mes|enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre|lunes|martes|miercoles|jueves|viernes|sabado|domingo|proximos|dias)\b|\d[\/-]\d|\bdia \d/.test(
      t,
    )
  )
    return null;
  if (/\bayer\b/.test(t)) return shift(today, -1);
  if (/\bpasado manana\b/.test(t)) return shift(today, 2);
  if (/\bmanana\b/.test(t) && !/\b(hoy|la manana)\b/.test(t))
    return shift(today, 1);
  return today;
}
// First instant of the local date, including Santiago's midnight DST jump.
function boundary(date: string) {
  let lo = Date.parse(date + "T00:00Z") - 86400000,
    hi = lo + 172800000;
  while (hi - lo > 1) {
    const mid = Math.floor((lo + hi) / 2);
    if (day.format(mid) < date) lo = mid;
    else hi = mid;
  }
  return hi;
}
type EventData = {
  id: string;
  summary?: string;
  status?: string;
  transparency?: string;
  eventType?: string;
  start: { dateTime?: string; date?: string };
  end: { dateTime?: string; date?: string };
  attendees?: { self?: boolean; responseStatus?: string }[];
};
export async function eventsFor(date: string, token: string) {
  const start = boundary(date),
    end = boundary(shift(date, 1));
  const params = new URLSearchParams({
    timeMin: new Date(start).toISOString(),
    timeMax: new Date(end).toISOString(),
    singleEvents: "true",
    orderBy: "startTime",
    timeZone: zone,
    maxResults: "250",
    fields:
      "nextPageToken,items(id,summary,status,transparency,eventType,start,end,attendees(self,responseStatus))",
  });
  const events: EventData[] = [];
  const signal = AbortSignal.timeout(12000);
  for (let i = 0; i < 10; i++) {
    const r = await fetch(
      "https://www.googleapis.com/calendar/v3/calendars/primary/events?" +
        params,
      {
        headers: { Authorization: "Bearer " + token },
        cache: "no-store",
        redirect: "error",
        signal,
      },
    );
    if (!r.ok) throw Error(String(r.status));
    const data = await r.json();
    if (!Array.isArray(data.items)) throw Error("calendar");
    events.push(...data.items);
    if (!data.nextPageToken) return agenda(date, events);
    params.set("pageToken", data.nextPageToken);
  }
  throw Error("partial");
}
export function agenda(date: string, events: EventData[]) {
  const timed: {
      id: string;
      title: string;
      start: number;
      end: number;
      busy: boolean;
      confirmed: boolean;
      line: string;
    }[] = [],
    allDay: string[] = [];
  for (const e of events) {
    const response = e.attendees?.find((a) => a.self)?.responseStatus;
    if (
      response === "declined" ||
      e.status === "cancelled" ||
      e.eventType === "workingLocation"
    )
      continue;
    const title = (e.summary || "Sin título")
      .replace(/[\r\n*]+/g, " ")
      .slice(0, 160);
    if (e.start.date) {
      allDay.push(title);
      continue;
    }
    const start = Date.parse(e.start.dateTime || ""),
      end = Date.parse(e.end.dateTime || "");
    if (!Number.isFinite(start) || !(end > start)) throw Error("invalid event");
    const label = (ms: number) =>
      (day.format(ms) === date ? "" : day.format(ms) + " ") + clock.format(ms);
    const pending =
      response === "needsAction"
        ? " · pendiente de aceptación"
        : response === "tentative" || e.status === "tentative"
          ? " · tentativo"
          : "";
    timed.push({
      id: e.id,
      title,
      start,
      end,
      confirmed: !pending && day.format(start) === date,
      busy: e.transparency !== "transparent",
      line: label(start) + "–" + label(end) + " · " + title + pending,
    });
  }
  timed.sort((a, b) => a.start - b.start);
  const overlaps = timed.flatMap((e, i) =>
    e.busy
      ? timed
          .slice(0, i)
          .filter((p) => p.busy && p.end > e.start)
          .map((p) => p.title + " / " + e.title)
      : [],
  );
  const lines = [
    "Google Calendar · principal · " + date + " · Santiago",
    timed.length + " eventos con horario",
    ...timed.map((e) => e.line),
  ];
  if (allDay.length) lines.push("Todo el día · " + allDay.join(", "));
  if (timed.length > 1)
    lines.push(
      overlaps.length
        ? "Cruces de horario · " + overlaps.join(", ")
        : "Sin cruces entre los eventos con horario.",
    );
  return { date, timed, text: lines.join("\n") };
}
export type Agenda = ReturnType<typeof agenda>;
export function contextFor(data: Agenda, lists: Lane[], subjects: string[]) {
  const lines: string[] = [];
  const match = (title: string) => {
    const words =
      clean(title)
        .match(/[a-z0-9]{4,}/g)
        ?.filter(
          (w) =>
            !/^(reunion|entrevista|meeting|para|invitacion|actualizada|ingeniero|senior|software|evaluacion|presencial|remota|online|zoom|google|teams|lunes|martes|miercoles|jueves|viernes|sabado|domingo)$/.test(
              w,
            ),
        ) || [];
    return data.timed.filter((e) =>
      words.some((w) =>
        clean(e.title)
          .split(/[^a-z0-9]+/)
          .includes(w),
      ),
    );
  };
  for (const l of lists) {
    if (/cerrado|rechazado/.test(clean(l.title))) continue;
    for (const c of l.cards) {
      if (c.completed) continue;
      const hits = match(c.title);
      if (
        c.due === data.date &&
        !hits.length &&
        /entrevista|reunion|evaluacion|meeting|cita/i.test(clean(c.title))
      )
        lines.push("Kanban · sin coincidencia clara en Calendar · " + c.title);
      else if (
        hits.length === 1 &&
        c.due === data.date &&
        c.detail?.time &&
        clock.format(hits[0].start) !== c.detail.time
      )
        lines.push(
          "Kanban · posible diferencia de hora · " +
            c.title +
            " (" +
            c.detail.time +
            ")",
        );
    }
  }
  for (const s of subjects) {
    const hits = match(s);
    if (hits.length === 1)
      lines.push(
        "Gmail · posible relación con " +
          hits[0].title +
          " · " +
          s.replace(/[\r\n*]+/g, " "),
      );
  }
  return lines.length
    ? "\n\nReferencias sin verificar como horarios\n" +
        lines.slice(0, 8).join("\n")
    : "";
}
