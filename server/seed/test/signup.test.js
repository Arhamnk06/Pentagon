import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { signup, _reset } from "../src/signup.js";

beforeEach(() => _reset());

test("signs up a new user", () => {
  assert.deepEqual(signup("ana@example.com", "longpassword"), { ok: true, email: "ana@example.com" });
});

test("rejects duplicate emails", () => {
  signup("ana@example.com", "longpassword");
  assert.throws(() => signup("ana@example.com", "longpassword"), /already registered/);
});

test("rejects invalid email", () => {
  assert.throws(() => signup("not-an-email", "longpassword"), /invalid email/i);
});

test("rejects short passwords", () => {
  assert.throws(() => signup("bo@example.com", "123"), /password/i);
});
