// Escape-room checks for Nova. Run with `npm test`.
import { readFileSync, existsSync } from "node:fs";

const results = [];
const check = (ok, label) => results.push({ ok, label });

const html = existsSync("index.html") ? readFileSync("index.html", "utf8") : "";
check(html.length > 0, "index.html exists");
const title = /<title>([^<]*)<\/title>/i.exec(html)?.[1]?.trim();
check(!!title && title.toLowerCase() !== "coming soon", `page has a real title${title ? ` ("${title}")` : ""}`);
check(/<h1[\s>]/i.test(html), "page has a main heading (h1)");
check(/href=["']style\.css["']/i.test(html) && existsSync("style.css"), "style.css is linked and exists");
check(/src=["']app\.js["']/i.test(html) && existsSync("app.js"), "app.js is linked and exists");
const has = (id) => new RegExp(`id=["']${id}["']`, "i").test(html);
check(has("code-input") && has("code-submit"), 'page has the code box (id="code-input") and button (id="code-submit")');
check(has("message"), 'page has a message area (id="message")');
check(has("lock-1") && has("lock-2") && has("lock-3"), "page shows 3 locks (lock-1, lock-2, lock-3)");
const js = existsSync("app.js") ? readFileSync("app.js", "utf8") : "";
check(["714", "305", "926"].every((c) => js.includes(c)), "app.js knows the 3 lock codes");
check(!/<script[^>]+src=["']https?:/i.test(html), "no external scripts");

const local = [...html.matchAll(/(?:href|src)=["']([^"'#:]+)["']/gi)].map((m) => m[1]).filter((p) => !p.startsWith("/") && !p.startsWith("mailto"));
const missing = local.filter((p) => !existsSync(p));
check(missing.length === 0, `all local links work${missing.length ? ` (missing: ${missing.join(", ")})` : ""}`);

for (const r of results) console.log(`${r.ok ? "PASS" : "FAIL"}  ${r.label}`);
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} checks passed`);
process.exit(failed ? 1 : 0);
