import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { after } from "next/server";
import { answer, type Message } from "@/lib/mcp";
import { counted } from "@/lib/mcp-count";
import { post } from "@/lib/totals";

// A read-only MCP server. It answers from the files in this repo, so it needs no keys and stores nothing. What it says is in lib/mcp.ts, and what we count is in lib/mcp-count.ts.
const files = {
  place: (path: string) => readFile(join(/*turbopackIgnore: true*/ process.cwd(), "public/places", path), "utf8"),
  repo: (path: string) => readFile(join(/*turbopackIgnore: true*/ process.cwd(), "..", path), "utf8"),
};
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "content-type, accept, authorization, mcp-protocol-version, mcp-session-id", "Access-Control-Allow-Methods": "POST, OPTIONS" };

/** Set only on opencities.dev. Without them, as in every fork and local copy, nothing is sent. */
const HOST = process.env.NEXT_PUBLIC_POSTHOG_HOST, TOKEN = process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN;
/** Counts it once the answer is out, so nobody waits for PostHog, and a failure there changes nothing here. */
function count(m: Message) {
  const c = HOST && TOKEN ? counted(m) : null;
  if (c) after(() => post(HOST!, TOKEN!, ...c).catch((e) => console.error("Counting a connector call:", e instanceof Error ? e.message : "")));
}

export async function POST(request: Request) {
  const text = await request.text();
  if (text.length > 20_000) return new Response(null, { status: 413, headers: cors });
  let body: Message;
  try { body = JSON.parse(text); } catch { return Response.json({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }, { status: 400, headers: cors }); }
  if (Array.isArray(body) || typeof body !== "object" || !body) return Response.json({ jsonrpc: "2.0", id: null, error: { code: -32600, message: "Send one message at a time" } }, { status: 400, headers: cors });
  count(body);
  const out = await answer(body, files);
  return out ? Response.json(out, { headers: cors }) : new Response(null, { status: 202, headers: cors });
}
export const OPTIONS = () => new Response(null, { status: 204, headers: cors });
export const GET = () => new Response("This is an MCP server. Connect to it from Claude Code, Codex, Antigravity, Grok Build or any other agent.", { status: 405, headers: { ...cors, Allow: "POST" } });
