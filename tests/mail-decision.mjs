import test from "node:test";
import assert from "node:assert/strict";
import {validateDecision} from "../lib/mail-decision.ts";

const cards=[{id:"A",title:"Demo · DevOps — sin respuesta",description:"Entrevista",completed:false,due:"",revision:7},{id:"B",title:"Otra empresa"}];
const lists=[{id:"L",title:"Cerrados",cards}];
const letter={id:"m",subject:"Demo",sender:"Equipo",body:"Queremos invitarte a la entrevista final.",date:"16-12-2026"};
const proposal={cardId:"A",messageId:"m",status:"Invitación a entrevista final",quote:letter.body};
const check=(patch)=>validateDecision({...proposal,...patch},[letter],lists,"Demo");
test("rechaza otra empresa, correo incorrecto, enlace o cita inventada",()=>{
 for(const patch of [{cardId:"B"},{messageId:"x"},{status:"https://example.org"},{quote:"No seguiremos con tu proceso"}])assert.equal(check(patch),undefined);
});
test("la decisión conserva lista, revisión e historial sin mutar el original",()=>{
 const result=check({});
 assert.equal(result.list,"L");
 assert.equal(result.card.revision,7);
 assert.equal(result.card.completed,false);
 assert.match(result.card.description,/Historial anterior\nEntrevista/);
 assert.match(result.card.title,/DevOps — Invitación/);
 assert.equal(cards[0].description,"Entrevista");
});
