import type { PoolConnection, RowDataPacket } from "mysql2/promise";
import { readBoard, type Card, type Detail, type Lane } from "./board";
import { check, digest, policy, validateHandoff } from "./agent-policy";
import { history, record } from "./journal";
import { mutate } from "./mutate";

function listRevision({ id, title, cards }: Lane) {
  return digest(JSON.stringify([
    id, title, cards.map((card) => [card.id, card.revision]),
  ])).toString("hex");
}

function dateValid(value: string) {
  if (!value) return true;
  const d = new Date(value + "T12:00Z");
  return (
    /^[1-9]\d{3}-\d\d-\d\d$/.test(value) &&
    Number.isFinite(+d) &&
    d.toISOString().slice(0, 10) === value
  );
}
function object(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === "object" && !Array.isArray(v);
}
function changes(data: Record<string, unknown>, old?: Card): Card {
  const raw = "card" in data ? data.card : {};
  check(
    object(raw) &&
      Object.keys(raw).every((k) =>
        ["title", "description", "due", "completed", "detail"].includes(k),
      ),
    "Campos de tarjeta inválidos",
  );
  const card = { ...old, ...raw, id: old?.id ?? "" } as Card;
  check(
    typeof card.title === "string" &&
      card.title.trim() &&
      card.title.length <= 255,
    "Título obligatorio, máximo 255 caracteres",
  );
  card.title = card.title.trim();
  if (!old) {
    if (!("description" in raw)) card.description = "";
    if (!("due" in raw)) card.due = "";
    if (!("completed" in raw)) card.completed = false;
  }
  check(
    typeof card.description === "string" &&
      card.description.length <= 10000 &&
      typeof card.completed === "boolean" &&
      typeof card.due === "string" &&
      dateValid(card.due),
    "Descripción, fecha o estado inválido",
  );
  if ("detail" in raw) {
    const d = raw.detail;
    check(
      object(d) &&
        Object.keys(d).every((k) =>
          ["checks", "labels", "fields", "time", "start", "members"].includes(
            k,
          ),
        ),
      "Detalle no admitido",
    );
    if ("checks" in d)
      check(
        Array.isArray(d.checks) &&
          d.checks.every(
            (g) =>
              object(g) &&
              typeof g.name === "string" &&
              Array.isArray(g.items) &&
              g.items.every(
                (i) =>
                  object(i) &&
                  typeof i.text === "string" &&
                  typeof i.done === "boolean",
              ),
          ),
        "Checklist inválido",
      );
    if ("members" in d)
      check(
        Array.isArray(d.members) && d.members.every(Number.isSafeInteger),
        "Miembros inválidos",
      );
    if ("labels" in d)
      check(
        Array.isArray(d.labels) &&
          d.labels.every((x) => Number.isInteger(x) && x >= 0 && x <= 9),
        "Etiquetas inválidas",
      );
    if ("fields" in d)
      check(
        Array.isArray(d.fields) &&
          d.fields.every(
            (f) =>
              object(f) &&
              typeof f.name === "string" &&
              typeof f.value === "string",
          ),
        "Campos inválidos",
      );
    if ("time" in d)
      check(
        typeof d.time === "string" &&
          (!d.time || /^([01]\d|2[0-3]):[0-5]\d$/.test(d.time)),
        "Hora inválida",
      );
    if ("start" in d)
      check(
        typeof d.start === "string" && dateValid(d.start),
        "Inicio inválido",
      );
    card.detail = {
      ...(old?.detail ?? {
        checks: [],
        links: [],
        members: [],
        labels: [],
        cover: -1,
        time: "",
      }),
      ...d,
    } as Detail;
    check(
      JSON.stringify(card.detail).length <= 50000,
      "Detalle demasiado grande",
    );
  }
  check(
    !card.detail?.start || !card.due || card.detail.start <= card.due,
    "Inicio posterior al vencimiento",
  );
  return card;
}
export async function authenticateAgent(c: PoolConnection, token: string) {
  check(/^kb_[a-f0-9]{64}$/.test(token), "Clave inválida", 401);
  const [[agent]] = await c.execute<RowDataPacket[]>(
    `SELECT a.user_id,a.owner_id,u.display_name FROM agent_accounts a JOIN users u ON u.id=a.user_id JOIN users o ON o.id=a.owner_id WHERE a.key_hash=? AND a.revoked_at IS NULL AND u.status='active' AND o.status='active' FOR UPDATE`,
    [digest(token)],
  );
  check(agent, "Clave inválida", 401);
  const user = agent.user_id;
  await c.execute(
    "UPDATE agent_accounts SET last_used_at=NOW() WHERE user_id=?",
    [user],
  );
  const [boards] = await c.execute<RowDataPacket[]>(
    `SELECT b.slug,b.name,b.id,m.role FROM board_members m JOIN boards b ON b.id=m.board_id WHERE m.user_id=? AND m.member_type='agent' AND b.owner_id=? AND b.archived_at IS NULL`,
    [user, agent.owner_id],
  );
  return { agent, user, boards };
}

export async function executeAgent(
  c: PoolConnection,
  token: string,
  path: string[],
  method: string,
  query: URLSearchParams,
  body: unknown,
) {
  const { agent, user, boards } = await authenticateAgent(c, token);
  if (!path.length && method === "GET")
    return { agent: { id: user, name: agent.display_name }, boards, policy };
  const [slug, resource, key] = path;
  const access = boards.find((b) => b.slug === slug);
  check(access && path.length <= 3, "Recurso inexistente", 404);
  const writing = method !== "GET";
  check(!writing || access.role === "editor", "Solo lectura", 403);
  const b = await readBoard(c, user, slug, writing);
  check(b.id === access.id, "Tablero ambiguo", 409);
  const list = b.lists.find((l) => l.cards.some((t) => t.id === key)),
    old = list?.cards.find((t) => t.id === key);
  if (!writing) {
    if (!resource) {
      const [members] = await c.execute<RowDataPacket[]>(
        "SELECT m.user_id id,u.display_name name,m.member_type type FROM board_members m JOIN users u ON u.id=m.user_id WHERE m.board_id=?",
        [b.id],
      );
      const [archivedLists] = await c.execute<RowDataPacket[]>(
        "SELECT id,title FROM board_lists WHERE board_id=? AND archived_at IS NOT NULL",
        [b.id],
      );
      return {
        name: b.name,
        role: b.role,
        description: b.preferences.description,
        lists: b.lists.map((lane) => ({ ...lane, revision: listRevision(lane) })),
        archivedLists,
        members,
      };
    }
    const before = Number(query.get("before") || 0);
    check(Number.isSafeInteger(before) && before >= 0, "Cursor inválido");
    if (query.has("author"))
      check(
        Number.isSafeInteger(Number(query.get("author"))) &&
          Number(query.get("author")) > 0,
        "Autor inválido",
      );
    if (resource === "history" && !key)
      return history(
        c,
        b.id,
        query.get("list") || undefined,
        undefined,
        before,
        query.has("author") ? Number(query.get("author")) : undefined,
      );
    if (resource === "cards" && key) {
      const timeline = await history(c, b.id, undefined, key, before);
      if (old) return { card: old, list: list!.id, ...timeline };
      const [[archived]] = await c.execute<RowDataPacket[]>(
        "SELECT t.id,t.title,t.description,t.completed,t.list_id,DATE_FORMAT(t.due_date,'%Y-%m-%d') due,d.data detail FROM cards t JOIN board_lists l ON l.id=t.list_id LEFT JOIN card_detail d ON d.card_id=t.id WHERE t.id=? AND l.board_id=? AND (l.archived_at IS NOT NULL OR t.archived_at IS NOT NULL)",
        [key, b.id],
      );
      check(archived, "Tarjeta inexistente", 404);
      return {
        card: {
          ...archived,
          detail:
            typeof archived.detail === "string"
              ? JSON.parse(archived.detail)
              : archived.detail,
          archived: true,
        },
        list: archived.list_id,
        ...timeline,
      };
    }
    check(false, "Recurso inexistente", 404);
  }
  const create = method === "POST",
    archive = method === "DELETE";
  if (resource === "lists") {
    check(create ? !key : !!key && (archive || method === "PATCH"), "Ruta inválida", 404);
    check(object(body) && Object.keys(body).every((field) =>
      (field === "title" && !archive) || (field === "revision" && !create)
    ), "Cuerpo inválido");
    const current = b.lists.find((lane) => lane.id === key);
    if (!create) {
      check(current, "Lista inexistente", 404);
      check(body.revision === listRevision(current),
        "Revisión desactualizada. Vuelve a leer el tablero.", 409);
    }
    const title = archive ? current?.title : body.title;
    check(typeof title === "string" && title.trim() && title.length <= 160, "Título inválido");
    check(archive || !/kb_[a-f0-9]{64}/i.test(title), "No incluyas claves API en las listas");
    const result = await mutate(c, user, slug, archive
      ? { type: "archive", id: key }
      : { type: "list", id: key, title });
    const id = result.created || key;
    const updated = result.lists.find((lane) => lane.id === id);
    if (archive ? updated : !updated) throw Error("Cambio de lista no confirmado");
    return { id, title: updated?.title ?? title, archived: archive,
      revision: updated ? listRevision(updated) : null, agentId: user };
  }
  check(resource === "cards" && (create ? !key : !!key), "Ruta inválida", 404);
  check(
    object(body) &&
      Object.keys(body).every((k) =>
        ["card", "list", "revision", "handoff"].includes(k),
      ),
    "Cuerpo inválido",
  );
  check(
    !/kb_[a-f0-9]{64}/i.test(JSON.stringify(body)),
    "No incluyas claves API en las tarjetas",
  );
  const note = validateHandoff(body.handoff);
  if (!create) {
    check(old && list, "Tarjeta inexistente", 404);
    check(
      body.revision === old.revision,
      "Revisión desactualizada. Vuelve a leer la tarjeta y el historial.",
      409,
    );
  } else check(!("revision" in body), "No incluyas revision al crear");
  check(
    !archive || (!("card" in body) && !("list" in body)),
    "Archivar no admite cambios de datos",
  );
  const target = b.lists.find((l) => l.id === (body.list ?? list?.id));
  check(target, "Columna inválida");
  const card = archive ? old! : changes(body, old);
  if (card.detail && object(body.card) && "detail" in body.card) {
    const [members] = await c.execute<RowDataPacket[]>(
      "SELECT user_id FROM board_members WHERE board_id=?",
      [b.id],
    );
    check(
      card.detail.members.every(
        (id) =>
          old?.detail?.members.includes(id) ||
          members.some((m) => m.user_id === id),
      ),
      "Miembro ajeno al tablero",
    );
  }
  const result = await mutate(
    c,
    user,
    slug,
    archive
      ? { type: "archive", id: key, revision: old!.revision }
      : {
          type: "save",
          list: target.id,
          card,
          detailSave: !!old && object(body.card) && "detail" in body.card,
        },
  );
  const id = result.created || key;
  if (create && card.detail)
    await c.execute("INSERT INTO card_detail(card_id,data) VALUES(?,?)", [
      id,
      JSON.stringify(card.detail),
    ]);
  const revision = await record(
    c,
    user,
    id,
    card.title,
    list?.id ?? null,
    target.id,
    "registró un avance\n" + note,
    false,
    body.handoff as object,
  );
  return { id, revision, list: target.id, archived: archive };
}
