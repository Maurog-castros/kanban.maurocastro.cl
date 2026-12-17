import { getToken } from "next-auth/jwt";
import { cookies } from "next/headers";
import { NextRequest } from "next/server";
import { normalize } from "./chat";
import type { Lane } from "./board";

export async function accessToken(service: "gmail" | "calendar" = "gmail") {
  const req = new NextRequest("https://localhost", {
    headers: { cookie: (await cookies()).toString() },
  });
  const token = await getToken({ req });
  const grant = token?.[service] as
    { access: string; expires: number; refresh?: string } | undefined;
  if (!grant) return;
  if (grant.expires * 1000 > Date.now() + 60000) return grant.access;
  if (!grant.refresh) return;
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    signal: AbortSignal.timeout(6000),
    body: new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID!,
      client_secret: process.env.GOOGLE_CLIENT_SECRET!,
      refresh_token: grant.refresh,
      grant_type: "refresh_token",
    }),
  });
  if (r.ok) return (await r.json()).access_token as string;
}

export async function checkMail(lists: Lane[], search?: string) {
  const access = await accessToken();
  if (!access) return { connect: true, items: [] };
  const cards = lists
    .flatMap((l) => l.cards.filter((c) => !c.completed))
    .map((c) => ({
      title: c.title,
      words:
        normalize(c.title.split(/\s[—–|:-]\s|\s\(/)[0])
          .match(/[a-z0-9]{4,}/g)
          ?.filter(
            (w) =>
              !/^(banco|empresa|entrevista|reunion|postulacion|ingeniero|desarrollador|software|senior|proyecto|prueba|tarea|para|concurso|equipo|trabajo|chile|contacto|proceso|evaluacion)$/.test(
                w,
              ),
          ) || [],
    }))
    .filter((c) => c.words.length);
  const terms = [...new Set(cards.flatMap((c) => c.words))];
  if (!terms.length && !search) return { connect: false, items: [] };
  const signal = AbortSignal.timeout(12000);
  async function read(path: string) {
    const r = await fetch(
      "https://gmail.googleapis.com/gmail/v1/users/me/messages" + path,
      {
        headers: { Authorization: "Bearer " + access },
        signal,
        cache: "no-store",
      },
    );
    if (!r.ok) throw Error("Gmail");
    return r.json();
  }
  const query =
    search || "newer_than:7d -from:me {" + terms.slice(0, 100).join(" ") + "}";
  const data = await read("?maxResults=15&q=" + encodeURIComponent(query));
  const ids: { id: string }[] = data.messages || [];
  const items = await Promise.all(
    ids.map(async ({ id }) => {
      const m = await read(
        "/" +
          id +
          (search
            ? "?format=full&fields=internalDate,snippet,payload(headers)"
            : "?format=metadata&metadataHeaders=Subject&metadataHeaders=From"),
      );
      const headers = m.payload.headers as { name: string; value: string }[];
      const subject =
        headers.find((h) => h.name.toLowerCase() === "subject")?.value ||
        "(Sin asunto)";
      const sender =
        headers.find((h) => h.name.toLowerCase() === "from")?.value || "";
      const source = normalize(sender + " " + subject);
      const card = cards.find((c) => c.words.some((w) => source.includes(w)));
      return card || search
        ? {
            id,
            subject: subject.slice(0, 180),
            title: card?.title || sender.slice(0, 100),
            snippet: search ? String(m.snippet || "").slice(0, 500) : "",
            at: Number(m.internalDate),
          }
        : null;
    }),
  );
  return { connect: false, items: items.filter((x) => x !== null) };
}

type Part = {
  mimeType?: string;
  filename?: string;
  body?: { data?: string };
  parts?: Part[];
  headers?: { name: string; value: string }[];
};
function plain(part: Part, type: string): string {
  if (part.filename) return "";
  if (part.mimeType === type && part.body?.data)
    return Buffer.from(part.body.data, "base64url").toString("utf8");
  return (part.parts || [])
    .map((p) => plain(p, type))
    .filter(Boolean)
    .join(" ");
}
export async function requestLetters(
  company: string,
  after: number,
  before: number,
) {
  const access = await accessToken();
  if (!access) return null;
  const signal = AbortSignal.timeout(18000);
  async function read(path: string) {
    const r = await fetch(
      "https://gmail.googleapis.com/gmail/v1/users/me/messages" + path,
      {
        headers: { Authorization: "Bearer " + access },
        signal,
        cache: "no-store",
        redirect: "error",
      },
    );
    if (!r.ok) throw Error("Gmail");
    return r.json();
  }
  const q =
    '"' +
    company +
    '" after:' +
    after +
    " before:" +
    before +
    " -from:me -in:spam -in:trash";
  const data = await read("?maxResults=6&q=" + encodeURIComponent(q));
  const ids: { id: string }[] = data.messages || [];
  const letters = await Promise.all(
    ids.map(async ({ id }) => {
      const m = await read("/" + id + "?format=full");
      const p: Part = m.payload;
      const header = (name: string) =>
        p.headers?.find((h) => h.name.toLowerCase() === name)?.value || "";
      const body = (
        plain(p, "text/plain") ||
        plain(p, "text/html")
          .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, " ")
          .replace(/<[^>]*>/g, " ")
          .replace(/&nbsp;/gi, " ")
      )
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 4000);
      return {
        id,
        subject: header("subject").slice(0, 180),
        sender: header("from").slice(0, 180),
        body,
        date: new Date(Number(m.internalDate)).toLocaleDateString("es-CL", {
          timeZone: "America/Santiago",
        }),
      };
    }),
  );
  return letters.filter(
    (l) =>
      l.body &&
      [l.subject, l.sender, l.body].some((v) =>
        normalize(v).includes(normalize(company)),
      ),
  );
}
