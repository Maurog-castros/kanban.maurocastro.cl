import { boardChat } from "@/lib/board-chat";
import { getDb } from "@/lib/db";
import { executeAgent } from "@/lib/agent-api";
import { ApiError, check } from "@/lib/agent-policy";

async function handle(
  req: Request,
  ctx: { params: Promise<{ path?: string[] }> },
) {
  const json = (data: unknown, status = 200) =>
    Response.json(data, {
      status,
      headers: { "Cache-Control": "private, no-store" },
    });
  try {
    const token = req.headers
      .get("authorization")
      ?.match(/^Bearer (kb_[a-f0-9]{64})$/i)?.[1];
    check(token, "Se requiere Bearer", 401);
    let body: unknown;
    if (req.method !== "GET") {
      check(
        req.headers.get("content-type")?.split(";")[0] === "application/json",
        "Usa application/json",
        415,
      );
      const reader = req.body?.getReader();
      check(reader, "Falta el cuerpo");
      const decoder = new TextDecoder();
      let bytes = 0,
        text = "";
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        bytes += value.length;
        if (bytes > 128000) {
          await reader.cancel();
          throw new ApiError(413, "Máximo 128 KB");
        }
        text += decoder.decode(value, { stream: true });
      }
      try {
        body = JSON.parse(text + decoder.decode());
      } catch {
        throw new ApiError(400, "JSON inválido");
      }
    }
    const { path = [] } = await ctx.params;
    if (path[1] === "chat") {
      const data = await boardChat(
        { token }, path[0], req.method, path.slice(2),
        new URL(req.url).searchParams, body,
      );
      return json(data, req.method === "POST" ? 201 : 200);
    }
    const c = await getDb().getConnection();
    try {
      await c.query("SET TRANSACTION ISOLATION LEVEL READ COMMITTED");
      await c.beginTransaction();
      const data = await executeAgent(
        c,
        token,
        path,
        req.method,
        new URL(req.url).searchParams,
        body,
      );
      await c.commit();
      if ("agentId" in data && path[1] === "lists")
        console.info("agent.list", {
          agentId: data.agentId, board: path[0], method: req.method, list: data.id,
        });
      return json(data, req.method === "POST" ? 201 : 200);
    } catch (e) {
      await c.rollback();
      throw e;
    } finally {
      c.release();
    }
  } catch (e) {
    if (e instanceof ApiError) return json({ error: e.message }, e.status);
    console.error(
      "Error de API de agentes",
      e instanceof Error ? e.name : "unknown",
    );
    return json(
      {
        error:
          "No se confirmó la operación. Revisa el historial antes de reintentar.",
      },
      500,
    );
  }
}
export { handle as GET, handle as POST, handle as PATCH, handle as DELETE };
