import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const __dirname = dirname(fileURLToPath(import.meta.url));
const env = Object.fromEntries(
  readFileSync(join(__dirname, ".env"), "utf8")
    .split(/\n/)
    .filter((l) => l.trim() && !l.startsWith("#"))
    .map((l) => {
      const [k, ...v] = l.split("=");
      return [k, v.join("=")];
    }),
);

const BASE = "https://kanban.maurocastro.cl/api/v1/boards";
const TOKEN = `Bearer ${env.iamikoagent}`;

async function api(method, path, body) {
  const url = `${BASE}/${path}`;
  const opts = {
    method,
    headers: {
      Authorization: TOKEN,
      ...(method !== "GET" ? { "Content-Type": "application/json" } : {}),
    },
    ...(body && method !== "GET" ? { body: JSON.stringify(body) } : {}),
  };
  const res = await fetch(url, opts);
  const text = await res.text();
  let data;
  try { data = JSON.parse(text); } catch { data = text; }
  if (!res.ok) {
    console.error(`  ❌ ${method} ${path} → ${res.status}`);
    console.error("  ", typeof data === "string" ? data : JSON.stringify(data, null, 2));
    throw new Error(`HTTP ${res.status}: ${typeof data === "string" ? data : data.error}`);
  }
  return data;
}

async function run() {
  console.log("=== PRUEBA CRUD — iamikoagent ===\n");

  // 1. LIST — ver tableros disponibles
  console.log("1️⃣  LIST boards");
  const boards = await api("GET", "", {});
  console.log("   Agent:", boards.agent?.name);
  console.log("   Boards:", boards.boards?.length || 0);
  if (!boards.boards?.length) {
    console.log("   No hay tableros. Crea uno en https://kanban.maurocastro.cl\n");
    return;
  }

  const slug = boards.boards[0].slug;
  const boardName = boards.boards[0].name;
  console.log(`   Usando: ${slug} (${boardName})\n`);

  // 2. READ — listar cards
  console.log("2️⃣  READ cards");
  const board = await api("GET", `${slug}`, {});
  const lists = board.lists || [];
  console.log(`   Listas: ${lists.length}`);
  let firstCardId = null;
  for (const list of lists) {
    console.log(`   📋 ${list.title}: ${list.cards?.length || 0} cards`);
    if (!firstCardId && list.cards?.length) {
      firstCardId = list.cards[0].id;
    }
  }
  console.log();

  // 3. CREATE — nueva card
  console.log("3️⃣  CREATE card");
  const listId = lists[0]?.id;
  if (!listId) {
    console.log("   No hay listas. Crea una en la UI.\n");
  } else {
    const newCard = await api("POST", `${slug}/cards`, {
      card: {
        title: "🧪 Tarjeta de prueba SAM",
        description: "Creada por script de prueba con API key iamikoagent",
      },
      list: String(listId),
      handoff: {
        objective: "Crear tarjeta de prueba para validar CRUD de la API",
        action: "Script ejecuta POST a /api/v1/boards con token Bearer",
        result: "Tarjeta creada exitosamente en lista de prueba",
        evidence: "ID de tarjeta retornado por la API con estado 201",
        blockers: "Sin bloqueos",
        next: "Proceder a actualizar y eliminar tarjeta",
      },
    });
    firstCardId = newCard.id;
    console.log(`   ✅ Creada: ${newCard.id}`);
    console.log(`   Título: ${newCard.title}`);
    console.log();

    // 4. UPDATE — modificar card
    console.log("4️⃣  UPDATE card");
    const updated = await api("PATCH", `${slug}/cards/${firstCardId}`, {
      card: {
        title: "🧪 Tarjeta de prueba SAM — ACTUALIZADA",
        description: "Modificada por script de prueba",
      },
      revision: newCard.revision,
      handoff: {
        objective: "Actualizar tarjeta de prueba creada anteriormente",
        action: "Script ejecuta PATCH con nuevo título y descripción",
        result: "Tarjeta actualizada con nuevos datos",
        evidence: "Revision incrementada tras actualización",
        blockers: "Sin bloqueos",
        next: "Archivar tarjeta para completar ciclo CRUD",
      },
    });
    console.log(`   ✅ Actualizada: ${updated.id}`);
    console.log(`   Título: ${updated.title}`);
    console.log();

    // 5. DELETE — archivar card
    console.log("5️⃣  DELETE (archive) card");
    await api("DELETE", `${slug}/cards/${firstCardId}`, {
      revision: updated.revision,
      handoff: {
        objective: "Archivar tarjeta de prueba para completar ciclo CRUD",
        action: "Script ejecuta DELETE para remover tarjeta",
        result: "Tarjeta archivada exitosamente",
        evidence: "Tarjeta movida a lista archivada",
        blockers: "Sin bloqueos",
        next: "Verificar tarjeta en historial archivado",
      },
    });
    console.log(`   🗑️  Archivada: ${firstCardId}`);
    console.log();
  }

  // 6. READ archived
  console.log("6️⃣  READ archived cards");
  const archived = await api("GET", `${slug}`, {});
  const archivedLists = archived.archivedLists || [];
  console.log(`   Listas archivadas: ${archivedLists.length}`);
  console.log();

  console.log("=== PRUEBA COMPLETA ===");
}

run().catch((e) => {
  console.error("\n❌ ERROR:", e.message);
  process.exit(1);
});
