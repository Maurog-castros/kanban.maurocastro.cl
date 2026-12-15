import { test } from "node:test";
import assert from "node:assert/strict";
import { emptyFilters, filterLists } from "../app/boards/[boardId]/filters.ts";

const now = Date.parse("2026-12-14T12:00");
const day = 86400000;
const members = [{ id: 2, name: "José" }];
const lists = [{ cards: [
  { id: "a", title: "Inicio", description: "Revisión", completed: false,
    due: "2026-12-15", detail: { members: [2], labels: [0, 1], time: "12:00" },
    lastActivity: now - 7 * day },
  { id: "b", completed: true, due: "2026-12-12" },
  { id: "c", completed: false, due: "2026-12-13", lastActivity: now - 15 * day },
  { id: "d", completed: false, due: "" },
] }];
function ids(filters) {
  return filterLists(lists, { ...emptyFilters, ...filters }, members, now)[0].cards.map(c => c.id);
}

test("search and intersect groups without mutating the board", () => {
  for (const query of ["JOSE", "revision", "verde", "Inicio"]) {
    assert.deepEqual(ids({ query, members: [2], status: [false] }), ["a"]);
  }
  assert.deepEqual(ids({ members: [2], status: [true] }), []);
  assert.deepEqual(ids({}), ["a", "b", "c", "d"]);
});
test("match any or all labels and handle missing assignments", () => {
  assert.deepEqual(ids({ labels: [0, 2] }), ["a"]);
  assert.deepEqual(ids({ labels: [0, 2], all: true }), []);
  assert.deepEqual(ids({ labels: [0, 1], all: true }), ["a"]);
  assert.deepEqual(ids({ labels: [-1], members: [-1] }), ["b", "c", "d"]);
});
test("due boundary and overdue pending cards", () => {
  assert.deepEqual(ids({ due: ["1"] }), ["a"]);
  assert.deepEqual(ids({ due: ["late", "none"] }), ["c", "d"]);
});
test("activity boundaries and missing history", () => {
  assert.deepEqual(ids({ activity: [1] }), ["a"]);
  assert.deepEqual(ids({ activity: [4] }), ["a", "c"]);
  assert.deepEqual(ids({ activity: [0] }), ["b", "d"]);
});
