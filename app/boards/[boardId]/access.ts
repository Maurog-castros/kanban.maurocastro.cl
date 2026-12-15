"use server";
import { owner } from "@/lib/board";
import { getDb } from "@/lib/db";
import { revalidatePath } from "next/cache";
import type { ResultSetHeader } from "mysql2/promise";

export async function changeAccess(slug: string, action: "public" | "private" | "admin" | "editor" | "viewer", target?: number) {
  const user = await owner();
  const visibility = action === "public" || action === "private";
  if (!visibility && (!["admin","editor","viewer"].includes(action) || !Number.isSafeInteger(target)))
    throw Error("Permiso inválido");
  const [result] = await getDb().execute<ResultSetHeader>(
    visibility
      ? `UPDATE boards b JOIN board_members m ON m.board_id=b.id
         SET b.visibility=? WHERE b.slug=? AND b.archived_at IS NULL AND m.user_id=?
         AND m.member_type='human' AND m.role IN ('owner','admin')`
      : `UPDATE board_members m JOIN boards b ON b.id=m.board_id
         SET m.role=? WHERE b.slug=? AND b.archived_at IS NULL AND b.owner_id=?
         AND m.user_id=? AND m.member_type='human' AND m.user_id<>b.owner_id
         AND ((?='admin' AND m.role IN ('editor','viewer')) OR (? IN ('editor','viewer') AND m.role='admin'))`,
    visibility ? [action,slug,user] : [action,slug,user,target ?? null,action,action],
  );
  if (!result.affectedRows) throw Error("Sin permiso o miembro desactualizado");
  revalidatePath("/boards/" + slug);
}
