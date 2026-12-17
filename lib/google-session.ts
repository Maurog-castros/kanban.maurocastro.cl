import { getToken } from "next-auth/jwt";
import { cookies } from "next/headers";
import { NextRequest } from "next/server";
import type { Grant, Service } from "./google-grants";

export async function googleSession() {
  const req = new NextRequest("https://localhost", {
    headers: { cookie: (await cookies()).toString() },
  });
  return getToken({ req });
}

export async function accessToken(service: Service = "gmail") {
  const grant = (await googleSession())?.[service] as Grant | undefined;
  if (!grant) return;
  if (grant.expires && grant.expires * 1000 > Date.now() + 60000)
    return grant.access;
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
  const data = await r.json();
  if (r.ok && data.access_token) return data.access_token as string;
  if (data.error !== "invalid_grant") throw Error("Google OAuth");
}
