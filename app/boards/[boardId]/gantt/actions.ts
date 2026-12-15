"use server";
import { randomBytes } from "node:crypto";
import type { PoolConnection } from "mysql2/promise";
import { owner, readBoard } from "@/lib/board";
import { getDb } from "@/lib/db";
import { createsCycle, hashToken, readDependencies } from "@/lib/gantt";
import { record } from "@/lib/journal";

async function tx<T>(fn: (c: PoolConnection, user: number) => Promise<T>) {
  const user = await owner(),
    c = await getDb().getConnection();
  try {
    await c.beginTransaction();
    const out = await fn(c, user);
    await c.commit();
    return out;
  } catch (e) {
    await c.rollback();
    throw e;
  } finally {
    c.release();
  }
}

/** Make `card` depend on `on` (finish-to-start). Returns the board's dependencies. */
export async function link(slug: string, card: string, on: string) {
  return tx(async (c, user) => {
    const b = await readBoard(c, user, slug, true);
    if (b.role === "viewer") throw Error("Solo lectura");
    const find = (id: string) => {
      for (const l of b.lists) {
        const t = l.cards.find((x) => x.id === id);
        if (t) return { list: l.id, title: t.title };
      }
      throw Error("Tarjeta inexistente");
    };
    const a = find(card),
      p = find(on);
    const deps = await readDependencies(c, b.id);
    if (deps.some((d) => d.card === card && d.on === on)) return deps;
    if (createsCycle(deps, card, on)) throw Error("Dependencia circular");
    await c.execute("INSERT INTO card_dependencies(card_id,depends_on,created_by) VALUES(?,?,?)", [card, on, user]);
    await record(c, user, card, a.title, a.list, a.list, "agregó la dependencia de " + p.title.slice(0, 200));
    return readDependencies(c, b.id);
  });
}

export async function unlink(slug: string, card: string, on: string) {
  return tx(async (c, user) => {
    const b = await readBoard(c, user, slug, true);
    if (b.role === "viewer") throw Error("Solo lectura");
    const lane = b.lists.find((l) => l.cards.some((x) => x.id === card));
    const p = b.lists.flatMap((l) => l.cards).find((x) => x.id === on);
    if (!lane || !p) throw Error("Tarjeta inexistente");
    await c.execute("DELETE FROM card_dependencies WHERE card_id=? AND depends_on=?", [card, on]);
    const t = lane.cards.find((x) => x.id === card)!;
    await record(c, user, card, t.title, lane.id, lane.id, "quitó la dependencia de " + p.title.slice(0, 200));
    return readDependencies(c, b.id);
  });
}

/** New public read-only link; replaces (revokes) the previous one. Owner only. */
export async function share(slug: string) {
  return tx(async (c, user) => {
    const b = await readBoard(c, user, slug, true);
    if (b.role !== "owner") throw Error("Solo el propietario puede compartir");
    const token = randomBytes(32).toString("base64url");
    await c.execute(
      "INSERT INTO board_shares(board_id,token_hash,created_by) VALUES(?,?,?) ON DUPLICATE KEY UPDATE token_hash=VALUES(token_hash),created_by=VALUES(created_by),created_at=NOW()",
      [b.id, hashToken(token), user],
    );
    return token;
  });
}

export async function unshare(slug: string) {
  return tx(async (c, user) => {
    const b = await readBoard(c, user, slug, true);
    if (b.role !== "owner") throw Error("Solo el propietario puede compartir");
    await c.execute("DELETE FROM board_shares WHERE board_id=?", [b.id]);
  });
}
