import { cardEvents } from "./card-events";
import { readBoard, type Card } from "./board";
import { record } from "./journal";
import { randomUUID } from "node:crypto";
import type { PoolConnection, RowDataPacket } from "mysql2/promise";
export function title(s: string, max = 160) {
  if (!s.trim() || s.length > max) throw Error("Título inválido");
  return s.trim();
}
export type Change =
  | { type: "list"; title: string; id?: string }
  | {
      type: "save";
      card: Card;
      position?: number;
      list: string;
      detailSave?: boolean;
      comment?: string;
    }
  | {
      type: "move";
      id: string;
      list?: string;
      index: number;
      revision?: number;
    }
  | { type: "archive"; id: string; revision?: number };
export async function mutate(
  c: PoolConnection,
  user: number,
  slug: string,
  a: Change,
) {
  const { lists, id, role } = await readBoard(c, user, slug, true);
  if (role === "viewer") throw Error("Solo lectura");
  const run = (q: string, p: (string | number | null)[]) => c.execute(q, p);
  const cards = lists.flatMap((l) => l.cards);
  const has = (key: string) => lists.some((l) => l.id === key);
  if (a.type === "move" || a.type === "archive") {
    const existing = cards.find((x) => x.id === a.id);
    if (existing && existing.revision !== a.revision)
      throw Error("Recarga antes de mover o archivar");
  }
  let created = "";
  const log = (key: string, msg: string, comment = false) => {
    const source = lists.find((l) => l.cards.some((t) => t.id === key));
    const target =
      ((a.type === "save" || a.type === "move") && a.list) || source?.id;
    const name =
      a.type === "save"
        ? a.card.title.trim()
        : cards.find((t) => t.id === key)?.title;
    if (!target || !name) throw Error("Tarjeta inexistente");
    return record(c, user, key, name, source?.id ?? null, target, msg, comment);
  };
  if (a.type === "list") {
    if (!a.id) {
      created = randomUUID();
      await run(
        "INSERT INTO board_lists(id,board_id,title,position) VALUES(?,?,?,?)",
        [created, id, title(a.title), lists.length],
      );
    } else if (has(a.id))
      await run("UPDATE board_lists SET title=? WHERE id=?", [
        title(a.title),
        a.id,
      ]);
  } else if (a.type === "save" && has(a.list)) {
    const t = a.card;
    const values = [
      title(t.title, 255),
      t.description.slice(0, 10000),
      t.due || null,
      Number(!!t.completed),
    ];
    if (!t.id) {
      const key = (created = randomUUID());
      await run(
        "INSERT INTO cards(title,description,due_date,completed,id,list_id,position) VALUES(?,?,?,?,?,?,?)",
        [...values, key, a.list, cards.length],
      );
      await log(
        key,
        "añadió esta tarjeta a " + lists.find((l) => l.id === a.list)!.title,
      );
    } else if (cards.some((x) => x.id === t.id)) {
      if (t.revision !== cards.find((x) => x.id === t.id)?.revision)
        throw Error("Recarga la tarjeta antes de guardar");
      await run(
        "UPDATE cards SET title=?,description=?,due_date=?,completed=? WHERE id=?",
        [...values, t.id],
      );
      const old = lists.find((l) => l.cards.some((x) => x.id === t.id))!;
      if (old.id !== a.list) {
        await run("UPDATE cards SET list_id=?,position=? WHERE id=?", [
          a.list,
          cards.length,
          t.id,
        ]);
        await log(
          t.id,
          "movió la tarjeta a " + lists.find((l) => l.id === a.list)!.title,
        );
      }
      if (Number.isInteger(a.position)) {
        const ids = lists
          .find((x) => x.id === a.list)!
          .cards.map((x) => x.id)
          .filter((x) => x !== t.id);
        ids.splice(a.position!, 0, t.id);
        for (const [i, key] of ids.entries())
          await run("UPDATE cards SET position=? WHERE id=?", [i, key]);
      }
      const names = new Map<number, string>();
      if (a.detailSave && t.detail) {
        const d = t.detail;
        const previous = old.cards.find((x) => x.id === t.id)?.detail;
        const [members] = await c.execute<RowDataPacket[]>(
          "SELECT m.user_id,u.display_name FROM board_members m JOIN users u ON u.id=m.user_id WHERE m.board_id=?",
          [id],
        );
        for (const m of members) names.set(m.user_id, m.display_name);
        if (
          d.members.some((m) => !names.has(m) && !previous?.members.includes(m)) ||
          !Array.isArray(d.labels) ||
          d.labels.some((i) => !Number.isInteger(i) || i < 0 || i > 9) ||
          typeof d.time !== "string" ||
          d.cover < -1 ||
          d.cover > 9 ||
          (d.image &&
            !/^(\/api\/files\/[a-f0-9-]{36}|https:\/\/images\.unsplash\.com\/photo-[\w-]+\?[\w=&-]+)$/.test(
              d.image,
            )) ||
          (d.fields &&
            (!Array.isArray(d.fields) ||
              d.fields.some(
                (f) =>
                  typeof f.name !== "string" || typeof f.value !== "string",
              ))) ||
          (d.captions &&
            Object.values(d.captions).some((v) => typeof v !== "string")) ||
          (d.start &&
            (!/^\d{4}-\d\d-\d\d$/.test(d.start) ||
              (t.due && d.start > t.due))) ||
          (d.reminder != null && ![-1, 0, 10, 60, 1440].includes(d.reminder)) ||
          !Number.isInteger(d.cover) ||
          !Array.isArray(d.checks) ||
          d.checks.some(
            (g) =>
              typeof g.name !== "string" ||
              !Array.isArray(g.items) ||
              g.items.some(
                (i) =>
                  typeof i.text !== "string" || typeof i.done !== "boolean",
              ),
          ) ||
          d.links.some(
            (x) =>
              typeof x !== "string" ||
              (!/^\/api\/files\/[a-f0-9-]{36}$/.test(x) &&
                !/^https?:\/\//i.test(x)),
          ) ||
          JSON.stringify(d).length > 50000
        )
          throw Error("Datos inválidos");

        for (const url of previous?.links ?? []) {
          if (
            url.startsWith("/api/files/") &&
            !d.links.includes(url) &&
            d.image !== url
          )
            await run("DELETE FROM card_files WHERE id=? AND card_id=?", [
              url.slice(11),
              t.id,
            ]);
        }
        await run(
          "INSERT INTO card_detail(card_id,data) VALUES(?,?) ON DUPLICATE KEY UPDATE data=VALUES(data)",
          [t.id, JSON.stringify(d)],
        );
      }
      if (a.comment?.trim()) await log(t.id, title(a.comment, 4000), true);
      const prev = old.cards.find((x) => x.id === t.id)!;
      const events = cardEvents(
        prev,
        { ...t, detail: a.detailSave ? t.detail : prev.detail },
        names,
      );
      if (
        a.position !== undefined &&
        old.id === a.list &&
        old.cards.indexOf(prev) !== a.position
      )
        events.push("cambió la posición a " + (a.position + 1));
      for (const event of events) await log(t.id, event.slice(0, 3000));
    } else throw Error("Tarjeta inexistente");
  } else if (a.type === "archive") {
    if (cards.some((x) => x.id === a.id)) {
      await log(a.id, "archivó la tarjeta");
      await run("UPDATE cards SET archived_at=NOW() WHERE id=?", [a.id]);
    } else if (has(a.id))
      await run("UPDATE board_lists SET archived_at=NOW() WHERE id=?", [a.id]);
  } else if (a.type === "move") {
    const target = a.list ? lists.find((l) => l.id === a.list)?.cards : lists;
    const item = (a.list ? cards : lists).find((x) => x.id === a.id);
    if (!target || !item) throw Error("Destino inválido");
    if (a.list)
      await log(
        a.id,
        "movió la tarjeta en " + lists.find((l) => l.id === a.list)!.title,
      );
    const ids = target.map((x) => x.id).filter((k) => k !== item.id);
    ids.splice(a.index, 0, item.id);
    for (const [i, key] of ids.entries()) {
      if (a.list)
        await run("UPDATE cards SET list_id=?,position=? WHERE id=?", [
          a.list,
          i,
          key,
        ]);
      else await run("UPDATE board_lists SET position=? WHERE id=?", [i, key]);
    }
  }
  // Compact positions after moves and archives so new items always append.
  const board = await readBoard(c, user, slug);
  if (a.type === "archive" || a.type === "move") {
    // A move already rewrote the target list; only the source list has a gap.
    const source =
      a.type === "move" && a.list
        ? lists.find((l) => l.cards.some((t) => t.id === a.id))?.id
        : undefined;
    for (const [i, l] of board.lists.entries()) {
      if (a.type === "move" && (!a.list || l.id !== source || source === a.list))
        continue;
      if (a.type === "archive")
        await run("UPDATE board_lists SET position=? WHERE id=?", [i, l.id]);
      for (const [j, t] of l.cards.entries())
        await run("UPDATE cards SET position=? WHERE id=?", [j, t.id]);
    }
  }
  return { ...board, created };
}
