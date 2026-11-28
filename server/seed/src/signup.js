// Tiny signup service the agents work on during the demo.
const users = new Map();

export function signup(email, password) {
  // TODO: validate email format and password length (min 8 chars)
  if (users.has(email)) throw new Error("Email already registered");
  users.set(email, { email, password });
  return { ok: true, email };
}

export function _reset() {
  users.clear();
}
