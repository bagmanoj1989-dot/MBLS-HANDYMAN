import test from "node:test";
import assert from "node:assert/strict";

import { isValidHttpUrl, normalizeProjectUrl } from "../lib/config/url";

test("a bare Supabase host is upgraded to https", () => {
  assert.equal(normalizeProjectUrl("abcdefghijklm.supabase.co"), "https://abcdefghijklm.supabase.co");
});

test("trailing slashes and surrounding quotes are removed", () => {
  assert.equal(normalizeProjectUrl('  "https://abcdefghijklm.supabase.co//"  '), "https://abcdefghijklm.supabase.co");
});

test("a copied REST or auth endpoint keeps only the project origin", () => {
  assert.equal(normalizeProjectUrl("https://abcdefghijklm.supabase.co/rest/v1/"), "https://abcdefghijklm.supabase.co");
  assert.equal(normalizeProjectUrl("https://abcdefghijklm.supabase.co/auth/v1"), "https://abcdefghijklm.supabase.co");
});

test("an already correct URL is left alone", () => {
  const url = "https://abcdefghijklm.supabase.co";
  assert.equal(normalizeProjectUrl(url), url);
  assert.equal(isValidHttpUrl(url), true);
});

test("a database connection string is not accepted as a project URL", () => {
  const connection = "postgresql://postgres:secret@db.abcdefghijklm.supabase.co:5432/postgres";
  assert.equal(isValidHttpUrl(normalizeProjectUrl(connection)), false);
});

test("empty and placeholder values are not valid URLs", () => {
  for (const value of ["", "   ", "your-project-url", "https://"]) {
    assert.equal(isValidHttpUrl(normalizeProjectUrl(value)), false, `expected ${JSON.stringify(value)} to be invalid`);
  }
});

test("normalisation is idempotent", () => {
  const once = normalizeProjectUrl("abcdefghijklm.supabase.co/rest/v1");
  assert.equal(normalizeProjectUrl(once), once);
});
