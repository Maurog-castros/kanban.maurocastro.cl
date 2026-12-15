"use server";
import { owner } from "@/lib/board";
import { colors, photos } from "@/lib/backgrounds";
import { getDb } from "@/lib/db";
import type { ResultSetHeader } from "mysql2/promise";
import { revalidatePath } from "next/cache";
export async function saveBackground(slug: string, key: string) {
  const user = await owner();
  const image = photos.some(([, id]) => id === key);
  if (!image && !colors.some(([, id]) => id === key))
    throw Error("Fondo inválido");
  const [r] = await getDb().execute<ResultSetHeader>(
    "UPDATE boards b JOIN board_members m ON m.board_id=b.id SET background_type=?,background_value=? WHERE slug=? AND m.user_id=? AND m.member_type='human' AND m.role IN ('owner','admin') AND b.archived_at IS NULL",
    [image ? "image" : "gradient", key, slug, user],
  );
  if (!r.affectedRows) throw Error("Sin acceso");
  revalidatePath("/boards");
  revalidatePath("/boards/" + slug);
}
