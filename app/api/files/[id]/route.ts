import { owner } from "@/lib/board";
import { getDb } from "@/lib/db";
import type { RowDataPacket } from "mysql2/promise";
export async function GET(
  _: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const [[f]] = await getDb().execute<RowDataPacket[]>(
    "SELECT f.filename,f.content,f.mime FROM card_files f JOIN cards t ON t.id=f.card_id JOIN board_lists l ON t.list_id=l.id JOIN boards b ON b.id=l.board_id JOIN board_members m ON m.board_id=b.id AND m.user_id=? WHERE f.id=? AND b.archived_at IS NULL AND l.archived_at IS NULL AND t.archived_at IS NULL",
    [await owner(), (await params).id],
  );
  if (!f) return new Response(null, { status: 404 });
  return new Response(f.content, {
    headers: {
      "Content-Type": f.mime,
      "Content-Disposition":
        (f.mime.startsWith("image/") ? "inline" : "attachment") +
        "; filename*=UTF-8''" +
        encodeURIComponent(f.filename).replaceAll("'", "%27"),
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
    },
  });
}
