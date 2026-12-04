/**
 * ESPN scoreboard event → Fixture.
 *
 * Pure functions, no I/O, so they are testable against saved payloads.
 */

import { espnLeagueIdFromUid, leagueForEspnId } from "./leagues";
import type {
  Fixture,
  FixtureEvent,
  FixtureStatus,
  FixtureTeam,
} from "./types";

/* ------------------------------ Raw ESPN shapes ----------------------------- */

interface RawTeam {
  id?: string;
  displayName?: string;
  shortDisplayName?: string;
  abbreviation?: string;
  name?: string;
  logo?: string;
}
interface RawCompetitor {
  homeAway?: "home" | "away";
  score?: string;
  form?: string;
  shootoutScore?: number | string;
  team?: RawTeam;
}
interface RawDetail {
  type?: { text?: string };
  clock?: { displayValue?: string };
  team?: { id?: string };
  scoringPlay?: boolean;
  redCard?: boolean;
  yellowCard?: boolean;
  penaltyKick?: boolean;
  ownGoal?: boolean;
  shootout?: boolean;
  athletesInvolved?: { displayName?: string; shortName?: string }[];
}
interface RawCompetition {
  competitors?: RawCompetitor[];
  venue?: { fullName?: string; displayName?: string };
  details?: RawDetail[];
}
export interface RawEspnEvent {
  id: string;
  uid?: string;
  date: string;
  name?: string;
  season?: { slug?: string };
  status?: {
    displayClock?: string;
    period?: number;
    type?: { name?: string; state?: string; detail?: string; shortDetail?: string };
  };
  venue?: { fullName?: string; displayName?: string };
  competitions?: RawCompetition[];
}

/* -------------------------------- Status ------------------------------------ */

export function mapStatus(name: string, state: string): FixtureStatus {
  if (/POSTPONED/.test(name)) return "postponed";
  if (/CANCEL/.test(name)) return "cancelled";
  if (/SUSPENDED|ABANDONED|DELAYED/.test(name)) return "suspended";
  if (/HALFTIME|HALF_TIME/.test(name)) return "halftime";
  if (state === "in") return "live";
  if (state === "post") return "finished";
  return "scheduled";
}

/** "56'" → 56, "90'+4'" → 94, "HT" → null. */
export function minuteFromClock(clock: string | undefined | null): number | null {
  const m = /^(\d+)'?(?:\s*\+\s*(\d+)'?)?/.exec((clock ?? "").trim());
  if (!m) return null;
  return Number(m[1]) + (m[2] ? Number(m[2]) : 0);
}

function clockLabel(status: FixtureStatus, rawClock: string, detail: string, name: string): string {
  switch (status) {
    case "live":
      if (/SHOOTOUT/.test(name)) return "Pens";
      return rawClock && rawClock !== "0'" ? rawClock : "Live";
    case "halftime":
      return "HT";
    case "finished":
      // "FT", "AET", "FT-Pens" — ESPN's own wording is already right.
      return detail || "FT";
    case "postponed":
      return "Postponed";
    case "cancelled":
      return "Cancelled";
    case "suspended":
      return /DELAYED/.test(name) ? "Delayed" : "Suspended";
    default:
      return "";
  }
}

/* ------------------------------- Teams / events ----------------------------- */

const LOGO_HOST = "https://a.espncdn.com/i/teamlogos/";

/** Keep only the path after the logo host; anything from another host is dropped. */
function logoPath(url: string | undefined): string | null {
  return url && url.startsWith(LOGO_HOST) ? url.slice(LOGO_HOST.length) : null;
}

function toTeam(c: RawCompetitor | undefined, withScore: boolean): FixtureTeam {
  const t = c?.team ?? {};
  const name = t.displayName ?? t.name ?? "TBC";
  const n = Number(c?.score);
  return {
    name,
    short: t.shortDisplayName ?? name,
    abbr: (t.abbreviation ?? name.slice(0, 3)).toUpperCase(),
    logo: logoPath(t.logo),
    espnId: t.id ?? null,
    score: withScore && Number.isFinite(n) ? n : null,
    form: c?.form && /^[WDL]{1,5}$/.test(c.form) ? c.form : null,
  };
}

function toEvents(
  details: RawDetail[] | undefined,
  homeId: string | null,
  awayId: string | null
): FixtureEvent[] {
  const out: FixtureEvent[] = [];
  for (const d of details ?? []) {
    if (d.shootout) continue; // penalty-shootout kicks are shown as a score, not minutes
    let kind: FixtureEvent["kind"] | null = null;
    if (d.redCard) kind = "red";
    else if (d.yellowCard) kind = "yellow";
    else if (d.scoringPlay) kind = d.ownGoal ? "own-goal" : d.penaltyKick ? "penalty" : "goal";
    if (!kind) continue;
    const teamId = d.team?.id ?? null;
    const side: "home" | "away" | null =
      teamId && teamId === homeId ? "home" : teamId && teamId === awayId ? "away" : null;
    if (!side) continue;
    const a = d.athletesInvolved?.[0];
    out.push({
      minute: d.clock?.displayValue ?? "",
      side,
      kind,
      player: a?.shortName ?? a?.displayName ?? "",
    });
  }
  return out;
}

/* --------------------------------- Event ------------------------------------ */

export function normalizeEspnEvent(raw: RawEspnEvent): Fixture | null {
  const comp = raw.competitions?.[0];
  const home = comp?.competitors?.find((c) => c.homeAway === "home");
  const away = comp?.competitors?.find((c) => c.homeAway === "away");
  if (!home || !away || !raw.id) return null;

  const kickoffMs = Date.parse(raw.date);
  if (!Number.isFinite(kickoffMs)) return null;

  const typeName = raw.status?.type?.name ?? "";
  const state = raw.status?.type?.state ?? "pre";
  const status = mapStatus(typeName, state);
  const started = status === "live" || status === "halftime" || status === "finished" || status === "suspended";
  const rawClock = raw.status?.displayClock ?? "";
  const detail = raw.status?.type?.detail ?? raw.status?.type?.shortDetail ?? "";

  const homeTeam = toTeam(home, started);
  const awayTeam = toTeam(away, started);

  const hs = Number(home.shootoutScore);
  const as = Number(away.shootoutScore);
  const shootout =
    Number.isFinite(hs) && Number.isFinite(as) && (hs > 0 || as > 0) ? { home: hs, away: as } : null;

  return {
    id: `e${raw.id}`,
    espnId: raw.id,
    sportyId: null,
    league: leagueForEspnId(espnLeagueIdFromUid(raw.uid), raw.season?.slug),
    kickoff: new Date(kickoffMs).toISOString(),
    status,
    clock: clockLabel(status, rawClock, detail, typeName),
    minute: status === "live" ? minuteFromClock(rawClock) : null,
    home: homeTeam,
    away: awayTeam,
    venue: comp?.venue?.fullName ?? comp?.venue?.displayName ?? raw.venue?.fullName ?? raw.venue?.displayName ?? null,
    shootout,
    events: started ? toEvents(comp?.details, homeTeam.espnId, awayTeam.espnId) : [],
    prices: null,
    forecast: null,
    bookable: false,
    source: "espn",
  };
}

export function normalizeEspnScoreboard(events: RawEspnEvent[]): Fixture[] {
  const out: Fixture[] = [];
  const seen = new Set<string>();
  for (const e of events) {
    const f = normalizeEspnEvent(e);
    if (f && !seen.has(f.id)) {
      seen.add(f.id);
      out.push(f);
    }
  }
  return out;
}
