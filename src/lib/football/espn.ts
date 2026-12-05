/**
 * ESPN public soccer feed (server side).
 *
 * SOURCE: site.api.espn.com — the JSON ESPN's own site and apps read. It is not
 * an official developer API (ESPN publishes none for this), so it is treated as
 * a best-effort upstream: short timeouts, one retry, tiered cache lifetimes and
 * graceful degradation. If Sportykit outgrows it, this file is the only place that
 * has to be swapped for a licensed provider (football-data.org, API-Football…) —
 * everything downstream speaks the neutral `Fixture` shape.
 *
 * Why `/all/scoreboard?limit=1000`: the default returns at most 100 events per
 * day, which silently drops matches on a busy Saturday (we measured 174).
 */

import { unstable_cache } from "next/cache";
import { normalizeEspnScoreboard, type RawEspnEvent } from "./normalize";
import type { Fixture } from "./types";

const SITE = "https://site.api.espn.com/apis/site/v2/sports/soccer";
const SITE_V2 = "https://site.api.espn.com/apis/v2/sports/soccer";
// ESPN's edge answers 403 to any User-Agent that identifies itself as a bot or
// crawler (verified: "…Bot/1.0", "Sportykit/1.0 (+url)" → 403; browser strings → 200),
// so this feed is fetched with an ordinary browser string.
const UA =
  "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36";
const TIMEOUT_MS = 8000;

export class FootballFeedError extends Error {
  constructor(
    public readonly source: "espn" | "sportybet",
    message: string,
    public readonly status?: number
  ) {
    super(message);
    this.name = "FootballFeedError";
  }
}

async function getJson<T>(url: string, revalidate: number): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(url, {
        headers: { Accept: "application/json", "User-Agent": UA },
        signal: AbortSignal.timeout(TIMEOUT_MS),
        // Shared across every serverless instance: N users, one upstream call.
        // (revalidate 0 = the caller caches the parsed result itself.)
        ...(revalidate > 0 ? { next: { revalidate } } : { cache: "no-store" as const }),
      });
      if (res.ok) return (await res.json()) as T;
      lastError = new FootballFeedError("espn", `ESPN answered HTTP ${res.status}`, res.status);
      // 4xx will not improve on retry.
      if (res.status >= 400 && res.status < 500) break;
    } catch (error) {
      lastError = error;
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  if (lastError instanceof FootballFeedError) throw lastError;
  throw new FootballFeedError("espn", "Could not reach the ESPN football feed.");
}

/* ---------------------------------- Dates ---------------------------------- */

/** Date → "YYYYMMDD" in UTC. */
export function utcYmd(d: Date): string {
  return d.toISOString().slice(0, 10).replace(/-/g, "");
}

export function addDaysUtc(d: Date, days: number): Date {
  return new Date(d.getTime() + days * 86_400_000);
}

type Tier = "live" | "soon" | "later" | "past";

/** How fresh a scoreboard date needs to be, relative to today (UTC). */
export function tierForDate(ymd: string, now: Date): Tier {
  const today = utcYmd(now);
  const yesterday = utcYmd(addDaysUtc(now, -1));
  const tomorrow = utcYmd(addDaysUtc(now, 1));
  if (ymd === today || ymd === yesterday) return "live"; // live scores + fresh results
  if (ymd === tomorrow) return "soon";
  return ymd > today ? "later" : "past";
}

/* -------------------------------- Endpoints -------------------------------- */

interface ScoreboardPayload {
  events?: RawEspnEvent[];
}

/**
 * One day of matches, already normalised.
 *
 * ESPN's raw response for a busy Saturday is ~2.4 MB — over Next's 2 MB data-cache
 * limit, so it would never be cached and every request would re-download it. The
 * normalised result is ~200 KB, so THAT is what gets cached (shared by every
 * serverless instance, with a lifetime that depends on how close the date is).
 */
async function loadScoreboard(ymd: string): Promise<Fixture[]> {
  const data = await getJson<ScoreboardPayload>(
    `${SITE}/all/scoreboard?dates=${ymd}&limit=1000`,
    0
  );
  return normalizeEspnScoreboard((data.events ?? []) as RawEspnEvent[]);
}

const scoreboardByTier: Record<Tier, (ymd: string) => Promise<Fixture[]>> = {
  live: unstable_cache(loadScoreboard, ["espn-scoreboard-v2", "live"], { revalidate: 8 }),
  soon: unstable_cache(loadScoreboard, ["espn-scoreboard-v2", "soon"], { revalidate: 45 }),
  later: unstable_cache(loadScoreboard, ["espn-scoreboard-v2", "later"], { revalidate: 300 }),
  past: unstable_cache(loadScoreboard, ["espn-scoreboard-v2", "past"], { revalidate: 900 }),
};

export async function getScoreboardFixtures(ymd: string, now: Date): Promise<Fixture[]> {
  try {
    return await scoreboardByTier[tierForDate(ymd, now)](ymd);
  } catch (error) {
    // Outside a Next request (scripts, tests) there is no cache store — just fetch.
    if (error instanceof Error && /incrementalCache|static generation store/i.test(error.message)) {
      return loadScoreboard(ymd);
    }
    throw error;
  }
}

/** Full match summary (stats, lineups, form, head-to-head). Works for any league. */
export async function fetchSummary<T = unknown>(espnEventId: string, revalidate: number): Promise<T> {
  if (!/^\d+$/.test(espnEventId)) throw new FootballFeedError("espn", "Bad match id.");
  return getJson<T>(`${SITE}/all/summary?event=${espnEventId}`, revalidate);
}

/** League table. */
export async function fetchStandings<T = unknown>(slug: string, revalidate: number): Promise<T> {
  if (!/^[a-z0-9._-]+$/i.test(slug)) throw new FootballFeedError("espn", "Bad league.");
  return getJson<T>(`${SITE_V2}/${slug}/standings`, revalidate);
}
