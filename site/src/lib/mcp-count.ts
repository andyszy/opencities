import { type Message, TOOLS } from "./mcp.ts";

/** Apps we know, by a part of the name they give. The first match counts, so the narrower names come first. */
const APPS: [RegExp, string][] = [
  [/claude.?code/i, "Claude Code"], [/claude|anthropic/i, "Claude"], [/codex/i, "Codex"], [/chatgpt|openai/i, "ChatGPT"], [/cursor/i, "Cursor"], [/windsurf/i, "Windsurf"],
  [/copilot/i, "GitHub Copilot"], [/visual studio code|vscode/i, "VS Code"], [/antigravity/i, "Antigravity"], [/gemini/i, "Gemini"], [/grok/i, "Grok"], [/inspector/i, "MCP Inspector"],
];

/**
 * What to count for a message to the MCP server, or null for nothing.
 * Both names come from our own fixed lists, never from the message, because someone could put a person's name in it. What an app asks for is never counted either.
 * An app says its name only when it connects, and nothing ties its later calls to that, so these are two separate counts.
 */
export function counted(m: Message): [event: string, about: Record<string, string>] | null {
  if (m.id === undefined || m.id === null) return null;
  if (m.method === "tools/call") return ["connector tool called", { tool: TOOLS.find((t) => t.name === m.params?.name)?.name ?? "unknown" }];
  if (m.method !== "initialize") return null;
  const name = m.params?.clientInfo?.name;
  return ["connector connected", { app: typeof name === "string" && name ? APPS.find(([is]) => is.test(name))?.[1] ?? "other" : "unnamed" }];
}
