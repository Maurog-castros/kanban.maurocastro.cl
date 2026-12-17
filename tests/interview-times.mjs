import test from "node:test";
import assert from "node:assert/strict";
import { agenda } from "../lib/agenda.ts";
import {
  timeRequest,
  interviewTimes,
  timedCard,
} from "../lib/interview-times.ts";

const date = "2026-12-17";
const request =
  "@iamiko actualiza la hora de las entrevistas en el tablero actualmente solo aparece la fecha";
const event = (summary, h) => ({
  id: summary,
  summary,
  start: { dateTime: date + "T" + h + ":00:00Z" },
  end: { dateTime: date + "T" + h + ":30:00Z" },
});
const bice = event(
  "Psicolaboral - Evaluación y Observabilidad / Banco BICE",
  13,
);
const checkr = event("Checkr Meeting // David", 15);
const card = {
  id: "1",
  title: "Banco BICE (vía Experis/Manpower) · Ingeniero IA",
  due: date,
  detail: {
    fields: [
      {
        name: "Empresa",
        value: "Banco BICE (cliente) vía Experis / ManpowerGroup",
      },
    ],
    reminder: 10,
  },
};
const lists = [
  {
    title: "Entrevistas agendadas",
    id: "a",
    cards: [
      card,
      {
        title: "Checkr · Sr. Software Engineer",
        due: date,
        detail: { time: "12:00" },
      },
      {
        title: "ChileCompra · Entrevista final",
        due: date,
        detail: { time: "17:00" },
      },
    ],
  },
];
test("pedido de la captura actualiza solo BICE y conserva campos", () => {
  assert.ok(timeRequest(request));
  assert.ok(!timeRequest("revisa mi calendario de google"));
  const { changes, skipped } = interviewTimes(
    agenda(date, [bice, checkr, event("Miko / Mauro", 16)]),
    lists,
    request,
  );
  assert.deepEqual(
    changes.map((x) => [x.name, x.time]),
    [["Banco BICE", "10:00"]],
  );
  assert.equal(skipped.length, 2);
  const updated = timedCard(card, "10:00");
  assert.equal(updated.detail.reminder, 10);
  assert.equal(updated.due, date);
  assert.deepEqual(updated.detail.fields, card.detail.fields);
});
test("descarta coincidencias ambiguas, eventos pendientes, cancelados y otro día", () => {
  for (const events of [
    [bice, bice],
    [{ ...bice, status: "cancelled" }],
    [{ ...bice, attendees: [{ self: true, responseStatus: "needsAction" }] }],
    [event("Banco Estado", 13)],
  ]) {
    assert.equal(
      interviewTimes(agenda(date, events), lists, request).changes.length,
      0,
    );
  }
  const data = agenda(date, [bice]);
  for (const other of [
    { ...card, due: "2026-12-18" },
    { ...card, completed: true },
  ]) {
    assert.equal(
      interviewTimes(data, [{ ...lists[0], cards: [other] }], request).changes
        .length,
      0,
    );
  }
  assert.equal(
    interviewTimes(data, [{ ...lists[0], cards: [card, card] }], request)
      .changes.length,
    0,
  );
});
