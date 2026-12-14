"use server";
import { randomBytes, randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import type { RowDataPacket, ResultSetHeader } from "mysql2/promise";
import { owner } from "@/lib/board";
import { getDb } from "@/lib/db";
import { digest } from "@/lib/agent-policy";

export async function manage(data: FormData) {
  const user = await owner(),
    c = await getDb().getConnection();
  const action = String(data.get("action"));
  let id = Number(data.get("id")),
    key = "";
  try {
    await c.beginTransaction();
    if (action === "create") {
      const name = String(data.get("name") || "").trim();
      if (!name || name.length > 80) throw Error();
      await c.execute("SELECT id FROM users WHERE id=? FOR UPDATE", [user]);
      const [[duplicate]] = await c.execute<RowDataPacket[]>(
        "SELECT a.user_id FROM agent_accounts a JOIN users u ON u.id=a.user_id WHERE a.owner_id=? AND u.display_name=?",
        [user, "Agente · " + name],
      );
      if (duplicate) {
        await c.rollback();
        return {
          error: "Ya existe esta cuenta. Usa un nombre distinto.",
          key: "",
        };
      }
      const [result] = await c.execute<ResultSetHeader>(
        "INSERT INTO users(display_name,email) VALUES(?,?)",
        ["Agente · " + name, randomUUID() + "@agents.invalid"],
      );
      id = result.insertId;
      await c.execute(
        "INSERT INTO agent_accounts(user_id,owner_id) VALUES(?,?)",
        [id, user],
      );
    }
    const [[account]] = await c.execute<RowDataPacket[]>(
      "SELECT user_id FROM agent_accounts WHERE user_id=? AND owner_id=? FOR UPDATE",
      [id, user],
    );
    if (!account) throw Error();
    if (action === "create" || action === "access") {
      const [boards] = await c.execute<RowDataPacket[]>(
        "SELECT id FROM boards WHERE owner_id=? AND archived_at IS NULL FOR UPDATE",
        [user],
      );
      if (!boards.length) throw Error();
      for (const b of boards) {
        const role = data.get("board-" + b.id);
        if (role === "viewer" || role === "editor") {
          await c.execute(
            "INSERT INTO board_members(board_id,user_id,role,member_type) VALUES(?,?,?,'agent') ON DUPLICATE KEY UPDATE role=VALUES(role)",
            [b.id, id, role],
          );
        } else if (role === "none") {
          await c.execute(
            "DELETE FROM board_members WHERE board_id=? AND user_id=? AND member_type='agent'",
            [b.id, id],
          );
        }
      }
    }
    if (action === "create" || action === "rotate") {
      key = "kb_" + randomBytes(32).toString("hex");
      await c.execute(
        "UPDATE agent_accounts SET key_hash=?,issued_at=NOW(),revoked_at=NULL,last_used_at=NULL WHERE user_id=?",
        [digest(key), id],
      );
    } else if (action === "revoke") {
      await c.execute(
        "UPDATE agent_accounts SET key_hash=NULL,revoked_at=NOW() WHERE user_id=?",
        [id],
      );
    } else if (action !== "access") throw Error();
    await c.commit();
  } catch {
    await c.rollback();
    return { error: "No se guardaron los cambios.", key: "" };
  } finally {
    c.release();
  }
  revalidatePath("/agents");
  return { key, error: "" };
}
