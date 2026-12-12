import test from "node:test";
import assert from "node:assert/strict";

import { decodeJwtClaims, keyMatchesProject, keyShape, projectRefFromUrl } from "../lib/config/keys";

const PROJECT_URL = "https://abcdefghijklm.supabase.co";
const OTHER_URL = "https://zyxwvutsrqpon.supabase.co";

const b64 = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");

/** Build an unsigned JWT with the given claims — enough for shape inspection. */
function jwt(claims: Record<string, unknown>): string {
  return `${b64({ alg: "HS256", typ: "JWT" })}.${b64(claims)}.c2lnbmF0dXJl`;
}

test("the project ref is read from a Supabase host only", () => {
  assert.equal(projectRefFromUrl(PROJECT_URL), "abcdefghijklm");
  assert.equal(projectRefFromUrl("https://example.com"), null);
  assert.equal(projectRefFromUrl("not a url"), null);
});

test("a key from the same project is accepted", () => {
  const key = jwt({ ref: "abcdefghijklm", role: "anon", exp: 4102444800 });
  const shape = keyShape(key, PROJECT_URL);

  assert.equal(shape.looks_like_key, true);
  assert.equal(shape.role, "anon");
  assert.equal(shape.ref_matches_project, true);
  assert.equal(shape.expired, false);
  assert.equal(keyMatchesProject(key, PROJECT_URL), true);
});

test("a key from another project is rejected", () => {
  const key = jwt({ ref: "zyxwvutsrqpon", role: "anon", exp: 4102444800 });
  const shape = keyShape(key, PROJECT_URL);

  assert.equal(shape.ref_matches_project, false);
  assert.equal(keyMatchesProject(key, PROJECT_URL), false);
});

test("a bare token is not mistaken for a key", () => {
  // The observed misconfiguration: a 24-character non-URL value pasted as a key.
  const shape = keyShape("abcdefghijklmnopqrstuvwx", PROJECT_URL);

  assert.equal(shape.segments, 0);
  assert.equal(shape.looks_like_key, false);
  assert.equal(keyMatchesProject("abcdefghijklmnopqrstuvwx", PROJECT_URL), false);
});

test("an expired key is rejected", () => {
  const key = jwt({ ref: "abcdefghijklm", role: "anon", exp: 1000000000 });

  assert.equal(keyShape(key, PROJECT_URL).expired, true);
  assert.equal(keyMatchesProject(key, PROJECT_URL), false);
});

test("a new-style opaque key is left for the server to judge", () => {
  assert.equal(keyMatchesProject("sb_publishable_abc123", PROJECT_URL), true);
  assert.equal(keyShape("sb_secret_abc123", PROJECT_URL).role, null);
});

test("malformed JWTs decode to null instead of throwing", () => {
  assert.equal(decodeJwtClaims("a.b"), null);
  assert.equal(decodeJwtClaims("a.%%%.c"), null);
  assert.equal(decodeJwtClaims(""), null);
});
