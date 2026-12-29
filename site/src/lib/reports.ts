import type { Store } from "./firestore.ts";
import { type Base, DAY, HOUR, limitsOf } from "./limits.ts";
import { parse, type Report } from "./report.ts";

/**
 * The reports that people sent from a building's page, in the list `reports`. How often a connection sent one is in `limits`, under a code made from it, for a day.
 */
export const KEPT = 180 * DAY;
/** How many reports one connection may send in an hour and in a day, and everybody together in a day. */
export const LIMITS = { hour: 10, day: 30, all: 500 };
const HEAVIEST = 1000;

const json = (x: string) => { try { return JSON.parse(x) as unknown; } catch { return null; } };
/** Which places a report in the database may name. It was compared with the list when it came in. */
const LISTED = { has: (id: string) => /^[a-z]{2}\/[a-z0-9-]+$/.test(id) };

async function keep(base: Base, { id, place, on, tags, version }: Report, from: string): Promise<"sent" | "often"> {
  const { store } = base, now = base.now(), limits = limitsOf(base), day = Math.floor(now / DAY), path = `reports/${id}`, counted: string[] = [];
  if (await store.get(path)) return "sent";
  // It counts before it is kept, so many at once can't get past a limit. One that is refused counts nowhere.
  for (const [what, most] of [[`report ${from} ${Math.floor(now / HOUR)}`, LIMITS.hour], [`report ${from} day ${day}`, LIMITS.day], [`reports ${day}`, LIMITS.all]] as const) {
    // A connection that is over its limit is stopped by reading alone.
    if (!(await limits.room(what, most))) { if (counted.length) await limits.back(...counted); return "often"; }
    counted.push(what);
    if (!(await limits.take(what, most))) { await limits.back(...counted); return "often"; }
  }
  // The same report may have arrived twice at the same moment. The other one is kept, and nothing counts twice.
  if (!(await store.commit([{ add: path, data: { place, on, tags: tags.join(" "), version, at: now } }]))) await limits.back(...counted);
  return "sent";
}

/** Takes a report from our own page, and gives the number to answer with. `places` lists the ids of every place on the map. */
export async function receive(request: Request, base: Base | null, places: () => Promise<{ has(id: string): boolean }>): Promise<202 | 400 | 403 | 429 | 503> {
  if (!base) return 503;
  // Only our own pages may send one, so another site can't do it in a visitor's name.
  if (request.headers.get("Sec-Fetch-Site") !== "same-origin" || Number(request.headers.get("Content-Length") ?? 0) > HEAVIEST) return 403;
  const text = await request.text().catch(() => "");
  if (text.length > HEAVIEST) return 403;
  const report = parse(json(text), await places());
  if (!report) return 400;
  return (await keep(base, report, request.headers.get("x-real-ip") ?? "")) === "often" ? 429 : 202;
}

/** The newest reports. One that can't be read any more is left out. */
export async function newest(store: Pick<Store, "find">, most: number) {
  return (await store.find("reports", "at", "GREATER_THAN", 0, most, true)).flatMap(({ id, data }) => { const report = parse({ ...data, id, tags: String(data.tags).split(" ") }, LISTED); return report ? [{ report, at: Number(data.at) }] : []; });
}

/** Deletes reports after 180 days. */
export async function clean({ store, now }: Pick<Base, "store" | "now">, most = 300) {
  let gone = 0;
  for (const { id } of await store.find("reports", "at", "LESS_THAN", now() - KEPT, most)) if (await store.commit([{ drop: `reports/${id}` }])) gone++;
  return gone;
}
