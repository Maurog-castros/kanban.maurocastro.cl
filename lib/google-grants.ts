export const scopes = {
  gmail: "https://www.googleapis.com/auth/gmail.readonly",
  calendar: "https://www.googleapis.com/auth/calendar.events.readonly",
};
export type Service = keyof typeof scopes;
export type Grant = { access?: string; expires?: number; refresh?: string };
type Session = Partial<Record<Service, Grant>> & { sub?: string };

export function grantsFor(
  account: {
    providerAccountId: string;
    scope?: string;
    access_token?: string;
    expires_at?: number;
    refresh_token?: string;
  },
  previous?: Session | null,
) {
  const same =
    previous?.sub === account.providerAccountId ? previous : undefined;
  const allowed = new Set(account.scope?.split(" "));
  const grants: Session = {};
  for (const service of Object.keys(scopes) as Service[]) {
    if (!allowed.has(scopes[service])) {
      // A login or incremental authorization can omit an existing connection.
      // Keep its own credentials, never those of the newly connected service.
      if (same?.[service]) grants[service] = same[service];
      continue;
    }
    grants[service] = {
      access: account.access_token,
      expires: account.expires_at,
      refresh: account.refresh_token || same?.[service]?.refresh,
    };
  }
  return grants;
}

export async function connectionState(service: Service, access?: string) {
  if (!access) return "connect";
  const url =
    service === "gmail"
      ? "https://gmail.googleapis.com/gmail/v1/users/me/profile?fields=historyId"
      : "https://www.googleapis.com/calendar/v3/calendars/primary/events?maxResults=1&fields=kind";
  const response = await fetch(url, {
    headers: { Authorization: "Bearer " + access },
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(6000),
  });
  if (response.ok) return "connected";
  if (response.status === 401) return "connect";
  if (response.status === 403) {
    const body = await response.json().catch(() => null);
    if (
      body?.error?.errors?.some(
        (e: { reason: string }) => e.reason === "insufficientPermissions",
      )
    )
      return "connect";
  }
  throw Error("Google no disponible");
}

export async function resolveGrant(
  grant: Grant | undefined,
  service: Service,
  refresh: (
    value: string,
  ) => Promise<{ access_token?: string; scope?: string } | null>,
  now = Date.now(),
) {
  if (!grant) return { state: "missing" as const };
  if (grant.access && grant.expires && grant.expires * 1000 > now + 60000)
    return {
      state: grant.refresh ? ("active" as const) : ("temporary" as const),
      access: grant.access,
    };
  if (!grant.refresh) return { state: "no_refresh" as const };
  const renewed = await refresh(grant.refresh);
  if (!renewed) return { state: "rejected" as const };
  if (renewed.scope && !renewed.scope.split(" ").includes(scopes[service]))
    return { state: "insufficient" as const };
  if (typeof renewed.access_token !== "string" || !renewed.access_token)
    throw Error("Google OAuth");
  return { state: "active" as const, access: renewed.access_token };
}
