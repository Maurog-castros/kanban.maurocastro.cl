import test from "node:test";
import assert from "node:assert/strict";
import {
  agenda,
  eventsFor,
  targetDay,
  wantsAgenda,
  contextFor,
} from "../lib/agenda.ts";

const date = "2026-12-17";
function event(summary, from, to, extra = {}) {
  return {
    summary,
    id: summary,
    start: { dateTime: date + "T" + from + ":00-03:00" },
    end: { dateTime: date + "T" + to + ":00-03:00" },
    ...extra,
  };
}
test("Consulta real del 17 de diciembre, sin inventar reuniones ni choques", () => {
  const text =
    "@iamiko tengo 3 reuniones importantes para hoy revisa mi calendario y verifica las horas";
  assert.ok(wantsAgenda(text));
  const result = agenda(date, [
    event("Miko / Mauro", "13:15", "13:45"),
    event("Psicolaboral", "10:00", "10:30"),
    event("Checkr", "12:00", "12:45"),
    event("ChileCompra", "17:00", "18:00", { status: "cancelled" }),
    event("Otro", "12:00", "12:30", {
      attendees: [{ self: true, responseStatus: "declined" }],
    }),
  ]);
  assert.match(result.text, /10:00.*Psicolaboral\n12:00.*Checkr\n13:15.*Miko/);
  assert.match(result.text, /Sin cruces/);
  assert.doesNotMatch(result.text, /ChileCompra|Otro|17:00/);
  const context = contextFor(
    result,
    [
      {
        title: "En curso",
        cards: [
          { title: "ChileCompra entrevista", due: date },
          { title: "Checkr", due: date, detail: { time: "11:00" } },
        ],
      },
    ],
    ["Invitación Checkr"],
  );
  assert.match(context, /sin coincidencia clara.*ChileCompra/);
  assert.match(context, /diferencia de hora.*Checkr/);
  assert.match(context, /Gmail.*Checkr/);
});
test("Zona de Santiago y fechas ambiguas", () => {
  const now = Date.parse("2026-12-18T02:00:00Z");
  assert.equal(targetDay("hoy", now), date);
  assert.equal(targetDay("mañana", now), "2026-12-18");
  assert.equal(targetDay("esta semana", now), null);
  assert.equal(targetDay("2026-02-30", now), null);
  assert.equal(wantsAgenda("¿Qué vence hoy?"), false);
});
test("Eventos contiguos y libres no bloquean, cruces reales sí", () => {
  const data = agenda(date, [
    event("A", "09:00", "10:00"),
    event("B", "10:00", "11:00"),
    event("C", "10:30", "11:30"),
    event("D", "09:15", "10:15", { transparency: "transparent" }),
    { summary: "Cumpleaños", start: { date }, end: { date: "2026-12-18" } },
  ]);
  assert.match(data.text, /Todo el día · Cumpleaños/);
  assert.match(data.text, /Cruces de horario · B \/ C$/);
});
test("Google Calendar paginado y error de permisos sin respuesta parcial", async (t) => {
  let n = 0;
  t.mock.method(globalThis, "fetch", async (url) => {
    const p = new URL(url).searchParams;
    assert.equal(p.get("timeMin"), "2026-12-17T03:00:00.000Z");
    assert.equal(p.get("timeMax"), "2026-12-18T03:00:00.000Z");
    assert.equal(p.get("singleEvents"), "true");
    if (++n === 1) return Response.json({ items: [], nextPageToken: "next" });
    if (n === 2) {
      assert.equal(p.get("pageToken"), "next");
      return Response.json({ items: [event("Demo", "10:00", "11:00")] });
    }
    return new Response(null, { status: 403 });
  });
  assert.equal((await eventsFor(date, "fake")).timed.length, 1);
  await assert.rejects(eventsFor(date, "fake"), /403/);
});
