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
  return (await googleAccess(service)).access;
}

export async function googleAccess(service: Service) {
  const grant = (await googleSession())?.[service] as Grant | undefined;
  if (!grant) return { state: "missing" as const };
  if (grant.access && grant.expires && grant.expires * 1000 > Date.now() + 60000)
    return { state: "active" as const, access: grant.access };
  if (!grant.refresh) return { state: "expired" as const };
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
  if (r.ok && typeof data.access_token === "string" && data.access_token)
    return { state: "active" as const, access: data.access_token };
  if (data.error !== "invalid_grant") throw Error("Google OAuth");
  return { state: "expired" as const };
}
