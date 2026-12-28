import type { Totals } from "./wishes.ts";

/** Tells PostHog something our own server counted. It belongs to the site and not to a person, so there is no profile, no place and no visitor. */
export async function post(host: string, token: string, event: string, about: Record<string, string | number>, uuid?: string) {
  const r = await fetch(`${host.replace(/\/$/, "")}/i/v0/e/`, {
    method: "POST", headers: { "Content-Type": "application/json" }, cache: "no-store", signal: AbortSignal.timeout(5_000),
    body: JSON.stringify({ api_key: token, event, distinct_id: "opencities-server", uuid, properties: { ...about, $process_person_profile: false, $geoip_disable: true } }),
  });
  if (!r.ok) console.error(`PostHog answered ${r.status} to "${event}"`);
  return r.ok;
}

/** The day's two totals. The id is the same all day, so a second try doesn't count twice. */
export const postTotals = (host: string, token: string, day: string, n: Totals) =>
  post(host, token, "email totals", { weekly_subscribers: n.weekly_subscribers, waiting_for_city: n.waiting_for_city }, `00000000-0000-4000-8000-0000${day.replaceAll("-", "")}`);
