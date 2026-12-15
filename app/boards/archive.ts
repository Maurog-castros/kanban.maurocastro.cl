"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { ResultSetHeader } from "mysql2/promise";
import { owner } from "@/lib/board";
import { getDb } from "@/lib/db";

export async function setArchived(boardId: number, archived: boolean) {
  const user = await owner();
  if (!Number.isSafeInteger(boardId) || typeof archived !== "boolean")
    throw Error("Solicitud inválida");

  const [result] = await getDb().execute<ResultSetHeader>(
    `UPDATE boards b JOIN board_members m ON m.board_id=b.id
     SET b.archived_at=${archived ? "NOW()" : "NULL"}
     WHERE b.id=? AND m.user_id=? AND m.member_type='human'
       AND m.role IN ('owner','admin')
       AND b.archived_at IS ${archived ? "NULL" : "NOT NULL"}`,
    [boardId, user],
  );
  if (!result.affectedRows) throw Error("Sin permiso o tablero desactualizado");
  revalidatePath("/boards", "layout");
  if (archived) redirect("/boards");
}
