/**
 * "Report what's wrong" on a building's page: which building, and one or more tags from a list. Nothing in it is typed, and there is no picture.
 * It is its own file, so the page, the server and the script read a report in the same way.
 */
export const TAGS = ["broken", "shape", "place", "name", "unreal", "nearby", "other"] as const;
export type Tag = (typeof TAGS)[number];
export type Report = {
  /** Made once for each report in the browser, so one that is sent twice is kept once. */
  id: string; place: string;
  /** The map id of the building, or of a park's peak or waterfall. */
  on: string; tags: Tag[];
  /** Which version of the site it was, or empty where nobody knows. */
  version: string;
};
/** Whether this site has a database to keep reports in. next.config.ts decides it. */
export const REPORTS = process.env.NEXT_PUBLIC_REPORTS === "1";

const like = (x: unknown, shape: RegExp): x is string => typeof x === "string" && shape.test(x);

/** Reads a report that anyone may have sent, or gives null. Whatever a report doesn't have is left out. */
export function parse(sent: unknown, places: { has(id: string): boolean }): Report | null {
  const { id, place, on, tags, version } = (sent && typeof sent === "object" ? sent : {}) as Record<string, unknown>;
  if (!like(id, /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/) || typeof place !== "string" || !places.has(place) || !like(on, /^[wrn]\d{1,15}$/) || !like(version, /^([0-9a-f]{40})?$/)) return null;
  if (!Array.isArray(tags) || !tags.length || tags.length > TAGS.length || !tags.every((t) => TAGS.includes(t as Tag))) return null;
  return { id, place, on, tags: TAGS.filter((t) => tags.includes(t)), version };
}
