import test from "node:test";
import assert from "node:assert/strict";
import { scopes, grantsFor, connectionState } from "../lib/google-grants.ts";

test("La renovación solo se conserva para el mismo usuario y permiso", () => {
  const old = { sub: "one", gmail: { refresh: "previous" } };
  const account = { providerAccountId: "one", scope: scopes.gmail };
  assert.equal(grantsFor(account, old).gmail.refresh, "previous");
  assert.equal(
    grantsFor({ ...account, providerAccountId: "two" }, old).gmail.refresh,
    undefined,
  );
  assert.equal(
    grantsFor({ ...account, scope: scopes.calendar }, old).calendar.refresh,
    undefined,
  );
  assert.deepEqual(
    grantsFor({ ...account, scope: "openid email profile" }, old),
    { gmail: old.gmail },
  );
  assert.equal(
    grantsFor({ ...account, refresh_token: "new" }, old).gmail.refresh,
    "new",
  );
});
test("Conectar Calendar conserva Gmail solo para la misma cuenta", () => {
  const gmail = { access: "mail", refresh: "mail-refresh" };
  const old = { sub: "one", gmail };
  const account = {
    providerAccountId: "one",
    scope: scopes.calendar,
    access_token: "calendar",
    refresh_token: "calendar-refresh",
  };
  const result = grantsFor(account, old);
  assert.deepEqual(result.gmail, gmail);
  assert.equal(result.calendar.refresh, "calendar-refresh");
  assert.equal(
    grantsFor({ ...account, providerAccountId: "two" }, old).gmail,
    undefined,
  );
  const again = grantsFor(
    { providerAccountId: "one", scope: scopes.gmail },
    { ...result, sub: "one" },
  );
  assert.deepEqual(again.calendar, result.calendar);
});
test("No se vuelve a OAuth con acceso activo o errores transitorios", async (t) => {
  let status = 200;
  const probe = t.mock.method(globalThis, "fetch", async () =>
    Response.json({}, { status }),
  );
  assert.equal(await connectionState("gmail"), "connect");
  assert.equal(probe.mock.callCount(), 0);
  for (const k of ["gmail", "calendar"])
    assert.equal(await connectionState(k, "test"), "connected");
  status = 401;
  assert.equal(await connectionState("calendar", "test"), "connect");
  status = 503;
  await assert.rejects(connectionState("gmail", "test"));
});

test("La sesión temporal se distingue de una renovación rechazada o incompleta", async () => {
  const { resolveGrant } = await import("../lib/google-grants.ts");
  const grant = { access: "a", expires: 3600 };
  const reject = async () => null;
  assert.equal(
    (await resolveGrant(grant, "gmail", reject, 0)).state,
    "temporary",
  );
  assert.equal(
    (await resolveGrant(grant, "gmail", reject, 3600000)).state,
    "no_refresh",
  );
  const saved = { ...grant, refresh: "r" };
  assert.equal(
    (await resolveGrant(saved, "gmail", reject, 3600000)).state,
    "rejected",
  );
  const other = async () => ({ access_token: "b", scope: scopes.calendar });
  assert.equal(
    (await resolveGrant(saved, "gmail", other, 3600000)).state,
    "insufficient",
  );
  const renew = async () => ({ access_token: "b", scope: scopes.gmail });
  assert.deepEqual(await resolveGrant(saved, "gmail", renew, 3600000), {
    state: "active",
    access: "b",
  });
  await assert.rejects(
    resolveGrant(
      saved,
      "gmail",
      async () => {
        throw Error("timeout");
      },
      3600000,
    ),
  );
});

test("Cambiar de cuenta sin conceder Gmail no hereda el buzón anterior", () => {
  const previous = { sub: "owner", gmail: { access: "a", refresh: "b" } };
  const member = { providerAccountId: "member", scope: "openid email profile" };
  assert.deepEqual(grantsFor(member, previous), {});
  const connected = grantsFor({
    ...member, scope: scopes.gmail, access_token: "c", refresh_token: "d",
  }, previous);
  assert.equal(connected.gmail.access, "c");
  assert.equal(connected.gmail.refresh, "d");
  assert.equal(previous.gmail.access, "a");
});
