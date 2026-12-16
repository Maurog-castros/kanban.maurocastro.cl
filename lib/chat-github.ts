import { cookies } from "next/headers";
import { encode, decode } from "next-auth/jwt";
const name = "kanban-github";
const age = 8 * 3600;
function secret() {
  const value = process.env.NEXTAUTH_SECRET;
  if (!value) throw Error("Falta la clave de sesión");
  return value;
}
export async function setGitHub(user: number, key: string) {
  const jar = await cookies();
  if (!key) {
    jar.delete(name);
    return "GitHub desconectado.";
  }
  if (!/^github_pat_[A-Za-z0-9_]{30,240}$/.test(key))
    return "Usa un token fine-grained de GitHub.";
  const r = await fetch("https://api.github.com/user", {
    headers: { Authorization: "Bearer " + key },
    cache: "no-store",
    signal: AbortSignal.timeout(7000),
  });
  if (!r.ok) return "GitHub no pudo verificar el acceso.";
  const token = await encode({
    secret: secret(),
    salt: name,
    token: { sub: String(user), key },
    maxAge: age,
  });
  jar.set(name, token, {
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    httpOnly: true,
    path: "/",
    maxAge: age,
  });
  return "GitHub conectado por 8 h · @" + (await r.json()).login;
}
export async function githubSearch(user: number, query: string) {
  const raw = (await cookies()).get(name)?.value;
  const session = raw
    ? await decode({ token: raw, secret: secret(), salt: name }).catch(
        () => null,
      )
    : null;
  const key = session?.sub === String(user) ? session.key : null;
  const headers: Record<string, string> = {
    Accept: "application/vnd.github+json",
  };
  if (typeof key === "string") headers.Authorization = "Bearer " + key;
  const q = query.trim() || "is:open";
  if (!key && !/repo:|org:|user:/.test(q))
    return {
      error:
        "Conecta GitHub para consultar tus tareas o especifica repo:dueño/repositorio público.",
    };
  const filter =
    key && !/(repo|org|user|author|assignee|involves):/.test(q)
      ? " involves:@me"
      : "";
  const r = await fetch(
    "https://api.github.com/search/issues?per_page=8&sort=updated&q=" +
      encodeURIComponent(q + filter),
    { headers, cache: "no-store", signal: AbortSignal.timeout(8000) },
  );
  if (!r.ok)
    return {
      error:
        "GitHub respondió " + r.status + ". Verifica la conexión y permisos.",
    };
  const data = await r.json();
  return {
    access: key ? "conectado" : "público",
    total: data.total_count,
    items: data.items.map(
      (x: {
        title: string;
        body?: string;
        state: string;
        html_url: string;
        updated_at: string;
      }) => ({
        title: x.title,
        body: x.body?.slice(0, 600),
        state: x.state,
        url: x.html_url,
        updated: x.updated_at,
      }),
    ),
  };
}
