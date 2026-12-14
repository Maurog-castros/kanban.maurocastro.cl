"use server";
import { owner } from "@/lib/board";
import { getDb } from "@/lib/db";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { RowDataPacket } from "mysql2/promise";
export async function updateWorkspaceSettings(data: FormData) {
  const user = await owner(), name = String(data.get("name") || "").trim(), logoColor = String(data.get("logoColor") || "").toLowerCase();
  const defaultRole = data.get("defaultRole") === "viewer" ? "viewer" : "editor", expiryDays = Number(data.get("expiryDays"));
  if (!name || name.length > 160) throw Error("Nombre inválido");
  if (!/^#[0-9a-f]{6}$/.test(logoColor)) throw Error("Color inválido");
  if (![1,3,7,14,30].includes(expiryDays)) throw Error("Vigencia inválida");
  const db = getDb();
  const [[workspace]] = await db.execute<RowDataPacket[]>("SELECT id FROM workspaces WHERE owner_id=? AND archived_at IS NULL LIMIT 1", [user]);
  if (!workspace) throw Error("Espacio inexistente");
  await db.execute("UPDATE workspaces SET name=?,logo_color=? WHERE id=?", [name, logoColor, workspace.id]);
  await db.execute("INSERT INTO workspace_settings(workspace_id,default_invite_role,invitation_expiry_days) VALUES(?,?,?) ON DUPLICATE KEY UPDATE default_invite_role=VALUES(default_invite_role),invitation_expiry_days=VALUES(invitation_expiry_days)", [workspace.id, defaultRole, expiryDays]);
  revalidatePath("/settings"); revalidatePath("/members"); revalidatePath("/boards");
  redirect("/settings?saved=1");
}
