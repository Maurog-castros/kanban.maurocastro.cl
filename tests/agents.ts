import { syncInterviews } from "../lib/sync-interviews";
import { agenda } from "../lib/agenda";
import { clearHistory, readPrivate, storePrivate, privateBoard } from "../lib/private-chat";
import { boardChat } from "../lib/board-chat";
import { participant } from "../lib/chat";
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { getDb } from "../lib/db";
import { executeAgent } from "../lib/agent-api";
import { digest } from "../lib/agent-policy";
import { boardMembers } from "../lib/board";
import { mutate } from "../lib/mutate";
import type { ResultSetHeader } from "mysql2/promise";

async function test() {
  const db = getDb(),
    c = await db.getConnection();
  try {
    await c.beginTransaction();
    const insert = async (sql: string, params: (string | number | Buffer)[]) =>
      (await c.execute<ResultSetHeader>(sql, params))[0].insertId;
    const uid = () => randomBytes(13).toString("hex");
    const person = () =>
      insert("INSERT INTO users(email,display_name) VALUES(?,'Prueba')", [
        uid() + "@example.invalid",
      ]);
    const owner = await person(),
      editor = await person(),
      viewer = await person();
    const token = () => "kb_" + randomBytes(32).toString("hex");
    const first = token(),
      second = token();
    const workspace = await insert(
      "INSERT INTO workspaces(public_id,owner_id,name,slug) VALUES(?,?,'Test',?)",
      [uid(), owner, uid()],
    );
    const slug = uid(),
      other = uid();
    for (const name of [slug, other]) {
      const board = await insert(
        "INSERT INTO boards(public_id,workspace_id,owner_id,slug,name) VALUES(?,?,?,?,'Test')",
        [uid(), workspace, owner, name],
      );
      if (name === other) continue;
      await insert(
        "INSERT INTO board_members(board_id,user_id,role) VALUES(?,?,'owner')",
        [board, owner],
      );
      for (const [id, key, role] of [
        [editor, first, "editor"],
        [viewer, second, "viewer"],
      ] as const) {
        await insert(
          "INSERT INTO agent_accounts(user_id,owner_id,key_hash) VALUES(?,?,?)",
          [id, owner, digest(key)],
        );
        await insert(
          "INSERT INTO board_members(board_id,user_id,role,member_type) VALUES(?,?,?,'agent')",
          [board, id, role],
        );
      }
      const roster = await boardMembers(c, board);
      assert.deepEqual(
        roster.filter(m => m.agentId).map(m => m.id).sort((x,y)=>x-y),
        [editor, viewer],
      );
      assert.equal(roster.find(m=>m.id===owner)?.agentId, null);
      for (let i = 0; i < 2; i++)
        await insert(
          "INSERT INTO board_lists(id,board_id,title,position) VALUES(?,?,?,?)",
          [randomUUID(), board, "Columna " + i, i],
        );
    }
    type ResponseData = {
      boards?: unknown[];
      lists?: (import("../lib/board").Lane & { revision: string })[];
      card?: import("../lib/board").Card & { archived?: boolean };
      events?: import("mysql2/promise").RowDataPacket[];
      revision?: number | string | null;
      id?: string;
    };
    const request = (
      path: string[],
      method = "GET",
      body?: unknown,
      key = first,
      filter = "",
    ): Promise<ResponseData> =>
      executeAgent(
        c,
        key,
        path,
        method,
        new URLSearchParams(filter),
        body,
      ) as Promise<ResponseData>;
    await assert.rejects(request([], "GET", null, token()), { status: 401 });
    await assert.rejects(request([other]), { status: 404 });
    const lists = [slug, "lists"];
    const draft = { title: "  Pendientes  " };
    await assert.rejects(request(lists, "POST", draft, second), { status: 403 });
    await assert.rejects(request(lists, "POST", { title: " " }), { status: 400 });
    await assert.rejects(request(lists, "POST", { title: first }), { status: 400 });
    const added = await request(lists, "POST", draft);
    const lane = [...lists, added.id!];
    const active = (await request([slug])).lists!.at(-1)!;
    assert.equal(active.id, added.id);
    assert.equal(active.title, "Pendientes");
    assert.ok(added.revision);
    assert.equal(active.revision, added.revision);
    const renamed = await request(lane, "PATCH", {
      title: "Revisión", revision: added.revision,
    });
    assert.equal((await request([slug])).lists!.at(-1)?.title, "Revisión");
    await assert.rejects(request(lane, "DELETE", { revision: added.revision }), { status: 409 });
    await request(lane, "DELETE", { revision: renamed.revision });
    assert.ok(!(await request([slug])).lists!.some(l => l.id === added.id));
    await assert.rejects(request(lane, "PATCH", draft), { status: 404 });
    const chat = (key: string, text?: string, filter = "", path: string[] = [], name = slug) =>
      boardChat({ token: key }, name, text === undefined ? "GET" : "POST",
        path, new URLSearchParams(filter), { text }, async work => work(c));
    await assert.rejects(chat(token()), { status: 401 });
    await assert.rejects(chat(first, undefined, "", [], other), { status: 404 });
    await assert.rejects(chat(second, "denegado"), { status: 403 });
    await assert.rejects(chat(first, " "), { status: 400 });
    await assert.rejects(chat(first, undefined, "after=-1"), { status: 400 });
    await assert.rejects(chat(first, "hola", "", ["ask"]), { status: 409 });
    const privateId = await privateBoard(c, owner, slug);
    await storePrivate(c, owner, privateId, "user", "privado");
    await storePrivate(c, owner, privateId, "agent", "respuesta", "privado");
    const saved = await readPrivate(c, owner, slug);
    assert.deepEqual(saved.messages.map(m => m.text), ["privado", "respuesta"]);
    assert.ok(saved.messages.every(m => m.at > 0));
    assert.equal((await readPrivate(c, editor, slug)).messages.length, 0);
    await assert.rejects(readPrivate(c, owner, other));
    assert.equal((await chat(second)).messages.length, 0);
    await c.query("INSERT INTO private_chat_messages(board_id,user_id,sender,body) VALUES ?", [
      Array.from({length:80},()=>[privateId,owner,"user","otro"]),
    ]);
    const recent = await readPrivate(c, owner, slug);
    assert.equal(recent.messages.length, 80);
    assert.deepEqual((await readPrivate(c, owner, slug, recent.before)).messages,saved.messages);
    console.log("Historial privado OK");
    const posted = (await chat(first, "mensaje")).messages[0];
    assert.equal(posted.authorId, editor);
    assert.equal((await chat(second)).messages[0].text, "mensaje");
    assert.equal((await chat(second, undefined, "after=" + posted.id)).messages.length, 0);
    const original = participant.id;
    const originalFetch = globalThis.fetch;
    const prefix = "CHAT_AGENT_" + viewer + "_";
    try {
      participant.id = viewer;
      delete process.env[prefix + "URL"];
      const asked = await chat(first, "pendientes", "", ["ask"]);
      assert.deepEqual(asked.messages.map(m=>m.kind), ["question","fallback"]);
      assert.equal((await chat(second, undefined, "before=" + asked.messages[0].id)).messages.length, 1);
      process.env[prefix + "URL"] = "https://provider.invalid";
      process.env[prefix + "MODEL"] = "mock";
      let offered: string[] = [];
      globalThis.fetch = async (_, init) => {
        const request = JSON.parse(String(init?.body));
        offered = request.tools.map((t: { function: { name: string } }) => t.function.name);
        return Response.json({ choices: [{ message: { content: "Respuesta de prueba" } }] });
      };
      const blocked = await chat(first, "Consulta Gmail y GitHub", "", ["ask"]);
      assert.equal(blocked.messages[1].kind, "fallback");
      const reply = await chat(first, "Consulta el tablero", "", ["ask"]);
      assert.deepEqual(offered, ["tablero"]);
      assert.equal(reply.messages[1].kind, "answer");
      assert.equal(reply.messages[1].authorId, viewer);
    } finally {
      globalThis.fetch = originalFetch;
      delete process.env[prefix + "URL"];
      delete process.env[prefix + "MODEL"];
      participant.id = original;
    }
    await assert.rejects(clearHistory(c, editor, slug, "shared"));
    await assert.rejects(clearHistory(c, owner, other, "private"));
    await storePrivate(c, editor, privateId, "user", "otro usuario");
    await clearHistory(c, owner, slug, "private");
    assert.equal((await readPrivate(c, owner, slug)).messages.length, 0);
    assert.equal((await readPrivate(c, editor, slug)).messages.length, 1);
    assert.ok((await chat(second)).messages.length);
    await clearHistory(c, owner, slug, "shared");
    assert.equal((await chat(second)).messages.length, 0);
    assert.equal((await readPrivate(c, editor, slug)).messages.length, 1);
    console.log("Chat compartido y borrado aislado OK");
    const root = await request([]);
    assert.equal(root.boards?.length, 1);
    const [a, b] = (await request([slug])).lists!;
    const handoff = {
      objective: "Validar el acceso por tablero",
      action: "Crear una tarea aislada para pruebas",
      result: "Registro de prueba inicializado",
      evidence: "Verificar identificador devuelto por la API",
      blockers: "Sin bloqueos",
      next: "Probar el traslado entre columnas",
    };
    const payload = {
      list: a.id,
      card: { title: "Prueba", detail: { labels: [1], members: [editor] } },
      handoff,
    };
    const cards = [slug, "cards"];
    await assert.rejects(request(cards, "POST", payload, second), {
      status: 403,
    });
    await assert.rejects(request(cards, "POST", { ...payload, handoff: {} }), {
      status: 400,
    });
    const created = await request(cards, "POST", payload);
    const path = [...cards, created.id!];
    const moved = await request(path, "PATCH", {
      revision: created.revision,
      list: b.id,
      card: { completed: true },
      handoff,
    });
    await assert.rejects(
      request(path, "PATCH", { revision: created.revision, handoff }),
      { status: 409 },
    );
    const read = await request(path, "GET", null, second);
    assert.equal(read.card?.completed, true);
    assert.equal(read.card?.detail?.members[0], editor);
    assert.equal(read.events?.[0].handoff.next, handoff.next);
    assert.equal(read.card?.revision, moved.revision);
    const timeline = (await request([slug, "history"], "GET", null, second)).events!;
    assert.ok(timeline.some(e => e.source_list_title === a.title &&
      e.target_list_title === b.title && e.current_list_title === b.title));
    assert.ok(timeline.every((e, i) => !i || timeline[i - 1].id > e.id));
    await assert.rejects(request([other, "history"]), { status: 404 });
    for (const lane of [a, b]) {
      const history = await request(
        [slug, "history"],
        "GET",
        null,
        second,
        "list=" + lane.id,
      );
      assert(
        history.events?.some(
          (e) => e.source_list === a.id && e.target_list === b.id,
        ),
      );
    }
    await mutate(c, owner, slug, {
      type: "save",
      card: {
        ...read.card!,
        description: "Revisión humana",
        detail: { ...read.card!.detail!, members: [editor, viewer] },
      },
      detailSave: true,
      list: b.id,
    });
    await assert.rejects(
      request(path, "DELETE", { revision: moved.revision, handoff }),
      { status: 409 },
    );
    await c.execute("UPDATE board_members SET role='editor' WHERE user_id=?", [
      viewer,
    ]);
    const latest = await request(path);
    assert.deepEqual(latest.card?.detail?.members, [editor, viewer]);
    await request(
      path,
      "PATCH",
      { revision: latest.card?.revision, handoff },
      second,
    );
    for (const actor of [viewer, editor, owner]) {
      const events = (
        await request(
          [slug, "history"],
          "GET",
          null,
          first,
          "author=" + actor + "&list=" + b.id,
        )
      ).events!;
      assert(events.length > 0);
      assert(
        events.every(
          (e) =>
            e.user_id === actor &&
            e.actor_type === (actor === owner ? "human" : "agent"),
        ),
      );
    }
    const interview = await request(cards, "POST", {
      ...payload, card:{...payload.card,title:"Banco BICE · Entrevista",due:"2026-12-17"},
    });
    const interviewLists = (await request([slug])).lists!;
    const sync = (hour:number, confirmation?:string) =>
      syncInterviews(c,owner,editor,slug,interviewLists,agenda("2026-12-17",[
        {id:"event",summary:"Psicolaboral / Banco BICE",start:{dateTime:"2026-12-17T"+hour+":00:00Z"},end:{dateTime:"2026-12-17T"+hour+":30:00Z"}}
      ]),"actualiza la hora de las entrevistas",confirmation);
    const plan = await sync(13);
    assert.ok(plan.preview);
    assert.equal((await sync(14,plan.preview.calendar)).lists,undefined);
    const interviewPath = [...cards, interview.id!];
    assert.equal((await request(interviewPath)).card?.detail?.time,"");
    await sync(13,plan.preview.calendar);
    const savedInterview = (await request(interviewPath)).card!;
    assert.equal(savedInterview.detail?.time,"10:00");
    assert.deepEqual(savedInterview.detail?.labels,[1]);
    assert.equal(savedInterview.due,"2026-12-17");
    console.log("Calendar → hora de vencimiento OK");
    const current = await request(path);
    await request(path, "DELETE", {
      revision: current.card?.revision,
      handoff,
    });
    assert.equal((await request(path)).card?.archived, true);
    await c.execute(
      "UPDATE agent_accounts SET key_hash=NULL,revoked_at=NOW() WHERE user_id=?",
      [editor],
    );
    await assert.rejects(request([]), { status: 401 });
    await c.execute("DELETE FROM board_members WHERE user_id=?", [editor]);
    const former = await request(
      [slug, "history"],
      "GET",
      null,
      second,
      "author=" + editor,
    );
    assert(
      former.events?.some(
        (e) => e.user_id === editor && e.actor_type === "agent",
      ),
    );
    console.log(
      "OK autoría, permisos, CRUD, continuidad, movimientos, conflicto humano, archivo y revocación",
    );
  } finally {
    await c.rollback();
    c.release();
    await db.end();
  }
}
test().catch((e) => {
  console.error(
    e.code ?? e.name,
    e.status ?? "",
    e.stack
      ?.split("\n")
      .find(
        (s: string) =>
          s.includes("tests/agents") || s.includes("tests\\agents"),
      ),
  );
  process.exitCode = 1;
});
