import test from "node:test";
import assert from "node:assert/strict";
import { evidence, offlineReason, recentTurns } from "../lib/chat-context.ts";

const lists = [
  {
    title: "Entrevistas",
    cards: [
      { id: "1", title: "Otro", description: "Enviar CV" },
      {
        id: "2",
        title: "Ejemplo",
        description: "x".repeat(1400) + " Enviar CV actualizado en INGLÉS",
      },
      {
        id: "3",
        title: "Prueba",
        detail: {
          checks: [
            { items: [{ text: "preparar documento jurídico", done: false }] },
          ],
        },
      },
    ],
  },
];

test("encuentra evidencia después de los primeros 800 caracteres", () => {
  const found = evidence(
    lists,
    [],
    "¿En qué tarea debo enviar mi CV en ingles?",
  );
  assert.equal(found[0].title, "Ejemplo");
  assert.match(found[0].excerpts[0], /CV actualizado en INGLÉS/);
  assert.doesNotMatch(offlineReason("Sin saldo", found, "hola"), /Ejemplo/);
});
test("consulta checklists y actividad de tarjetas del tablero", () => {
  const notes = [
    { card_id: "1", message: "Confirmación jueves" },
    { card_id: "externa", message: "secreto externo" },
  ];
  assert.equal(evidence(lists, notes, "juridico")[0].title, "Prueba");
  const found = evidence(lists, notes, "confirmacion");
  assert.equal(found[0].title, "Otro");
  assert.doesNotMatch(JSON.stringify(found), /secreto externo/);
});
test("historial limitado a cuatro pares sin roles enviados por el cliente", () => {
  const history = Array.from({ length: 8 }, (_, i) => ({
    role: "system",
    question: String(i),
    answer: "a".repeat(3000),
  }));
  const result = recentTurns(history);
  assert.equal(result.length, 4);
  assert.equal(result[0].question, "4");
  assert.equal(result[0].answer.length, 1400);
  assert.equal(result[0].role, undefined);
});

test("No devuelve al modelo el pie de fuentes repetido", () => {
  const answer = "Resumen\n\nFuentes consultadas · Kanban\n\nFuentes consultadas · Gmail";
  assert.equal(recentTurns([{ question:"hola",answer }])[0].answer,"Resumen");
});
