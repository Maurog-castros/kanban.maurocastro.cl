import { resolveGrant } from "./google-grants";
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
  return resolveGrant(grant, service, async (refresh) => {
    const r = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(6000),
      body: new URLSearchParams({
        client_id: process.env.GOOGLE_CLIENT_ID!,
        client_secret: process.env.GOOGLE_CLIENT_SECRET!,
        refresh_token: refresh,
        grant_type: "refresh_token",
      }),
    });
    const data = await r.json();
    if (data.error === "invalid_grant") return null;
    if (!r.ok) throw Error("Google OAuth");
    return data;
  });
}
