import test from "node:test";
import assert from "node:assert/strict";
import { identityReply, speakerContext, command, handles, mentions, mentionStart, report } from "../lib/chat.ts";

test("solo menciones completas y explícitas", () => {
  assert.deepEqual(mentions("persona@claude.cl hola"), []);
  assert.deepEqual(mentions("@Claude, @iamiko ¿fechas?"), ["@claude","@iamiko"]);
  assert.deepEqual(handles([{id:1,name:"Agente · Sol"},{id:2,name:"Sol"}]).map(a=>a.handle),["@sol_1","@sol_2"]);
});

test("editar requiere una orden directa, única y válida", () => {
  for (const text of ["completa BICE","@sol no completa BICE","@sol @luna completa BICE","@sol fecha BICE | 2026-02-30","@sol mueve BICE"]) {
    assert.equal(command(text,"@sol"), undefined);
  }
  assert.equal(command("@sol fecha BICE | 2026-12-18","@sol").value,"2026-12-18");
});

test("las fechas excluyen compromisos completados", () => {
  const lists=[{title:"Entrevistas",cards:[{title:"Uno",due:"2026-12-17"},{title:"Dos",due:"2026-12-17",completed:true},{title:"Tres",due:"2026-12-16"}]}];
  const result=report(lists,"@sol ¿Qué vence mañana?","2026-12-16");
  assert.match(result,/Uno/);
  assert.doesNotMatch(result,/Dos|Tres/);
});

test("selector de IAmiko al escribir @ o un prefijo", () => {
  assert.equal(mentionStart("@", 1), 0);
  assert.equal(mentionStart("hola @ia", 8), 5);
  assert.equal(mentionStart("a@ia", 4), -1);
  assert.equal(mentionStart("@claude", 7), -1);
  assert.equal(mentionStart("@iamiko", 7), -1);
});

test("Identidad de la sesión, sin correo en contexto del modelo ni chat compartido", () => {
  const member = { mode: "private", name: "Ana", email: "ana@example.org", board: "Ventas", role: "editor" };
  assert.equal(identityReply("¿Quién soy?", member), "Eres Ana (ana@example.org). Tu rol en «Ventas» es editor.");
  assert.deepEqual(speakerContext(member), { nombre: "Ana", rol: "editor", tablero: "Ventas" });
  const shared = { ...member, mode: "board", role: "owner" };
  assert.equal(identityReply("quien soy", shared), "Eres Ana. Tu rol en «Ventas» es propietario.");
  assert.doesNotMatch(identityReply("¿Cuál es mi correo?", shared), /@/);
  assert.equal(identityReply("revisa mi correo", member), undefined);
});
