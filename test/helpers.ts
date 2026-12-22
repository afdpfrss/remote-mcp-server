import { env, exports } from "cloudflare:workers";
import schema from "../schema.sql?raw";
import seed from "../seed.sql?raw";

export async function setupDb() {
  const stmts = [...schema.split(/;\s*\n/), ...seed.split(/;\s*\n/)]
    .map((s) => s.replace(/^--.*$/gm, "").trim())
    .filter(Boolean);
  await env.DB.batch(stmts.map((s) => env.DB.prepare(s)));
}

let id = 0;
export async function rpc(method: string, params: unknown, token?: string) {
  const res = await exports.default.fetch("http://example.com/mcp", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
      "mcp-protocol-version": "2025-06-18",
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ jsonrpc: "2.0", id: ++id, method, params }),
  });
  const raw = await res.text();
  let body: any = undefined;
  if (res.ok) {
    const line = raw.startsWith("{") ? raw : raw.split("\n").find((l) => l.startsWith("data:"))?.slice(5);
    body = line ? JSON.parse(line) : undefined;
  }
  return { status: res.status, body, raw };
}

export const callTool = (name: string, args: unknown, token?: string) =>
  rpc("tools/call", { name, arguments: args }, token);
