// Smoke test: MCP handshake, manifest vs server tools, confirmation bindings, then calls every
// preview fixture and checks each result has JSON data + 1–3 glance blocks.
// Run: bun verify.ts   (uses mock data unless SERVER_URL / config.json is set)

import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const dir = import.meta.dir;
const manifest = await Bun.file(`${dir}/voiceos.integration.json`).json();
const preview = await Bun.file(`${dir}/voiceos.integration.preview.json`).json();

let fails = 0;
const ok = (cond: boolean, msg: string) => {
  console.log(`${cond ? "  ok  " : "  FAIL"} ${msg}`);
  if (!cond) fails++;
};

const client = new Client({ name: "verify", version: "1.0.0" });
await client.connect(
  new StdioClientTransport({ command: process.execPath, args: [`${dir}/server.ts`], env: { ...process.env } as Record<string, string>, stderr: "inherit" }),
);

const { tools } = await client.listTools();
const serverNames = new Set(tools.map((t) => t.name));
const manifestNames = new Set<string>(manifest.tools.map((t: any) => t.name));
console.log("\nTools");
for (const n of manifestNames) ok(serverNames.has(n), `server has ${n}`);
for (const n of serverNames) ok(manifestNames.has(n), `manifest declares ${n}`);

console.log("\nConfirmation bindings");
for (const t of manifest.tools) {
  if (!t.confirmation) continue;
  const props = Object.keys(t.inputSchema.properties ?? {});
  const binds = [...JSON.stringify(t.confirmation).matchAll(/\{\{([\w.]+)\}\}/g)].map((m) => m[1].split(".")[0]);
  for (const b of new Set(binds)) ok(props.includes(b), `${t.name}: {{${b}}} is in inputSchema`);
}

console.log("\nCalls");
for (const [name, fx] of Object.entries<any>(preview.tools)) {
  try {
    const res: any = await client.callTool({ name, arguments: fx.args });
    const data = JSON.parse(res.content[0].text);
    const blocks = data._voiceos_glance?.blocks ?? [];
    ok(!res.isError, `${name} ran${res.isError ? `: ${res.content[0].text}` : ""}`);
    ok(blocks.length >= 1 && blocks.length <= 3, `${name} has ${blocks.length} glance blocks`);
    if (fx.expectedGlanceBlocks) ok(blocks.length === fx.expectedGlanceBlocks, `${name} expected ${fx.expectedGlanceBlocks} blocks`);
    console.log(`        "${data.summary}"`);
  } catch (e: any) {
    ok(false, `${name} threw: ${e.message}`);
  }
}

await client.close();
console.log(fails ? `\n${fails} check(s) failed` : "\nAll good");
process.exit(fails ? 1 : 0);
