/**
 * League tables (ESPN standings).
 */

import { fetchStandings, FootballFeedError } from "./espn";
import { leagueById } from "./leagues";
import type { StandingsGroup, StandingsResponse, StandingsRow } from "./types";

interface RawStat {
  name?: string;
  value?: number;
}
interface RawEntry {
  team?: {
    id?: string;
    displayName?: string;
    shortDisplayName?: string;
    abbreviation?: string;
    logos?: { href?: string }[];
  };
  note?: { description?: string };
  stats?: RawStat[];
}
interface RawStandings {
  children?: { name?: string; standings?: { entries?: RawEntry[] } }[];
  seasons?: { seasonYears?: string; displayName?: string }[];
  season?: { year?: number; seasonYears?: string; displayName?: string };
}

const LOGO_HOST = "https://a.espncdn.com/i/teamlogos/";

function stat(e: RawEntry, name: string): number {
  const v = e.stats?.find((s) => s.name === name)?.value;
  return typeof v === "number" && Number.isFinite(v) ? v : 0;
}

function rowFrom(e: RawEntry): StandingsRow | null {
  const t = e.team;
  if (!t?.displayName) return null;
  const href = t.logos?.[0]?.href;
  return {
    team: {
      id: t.id ?? "",
      name: t.displayName,
      short: t.shortDisplayName ?? t.displayName,
      abbr: (t.abbreviation ?? t.displayName.slice(0, 3)).toUpperCase(),
      logo: href && href.startsWith(LOGO_HOST) ? href.slice(LOGO_HOST.length) : null,
    },
    position: stat(e, "rank"),
    played: stat(e, "gamesPlayed"),
    won: stat(e, "wins"),
    drawn: stat(e, "ties"),
    lost: stat(e, "losses"),
    points: stat(e, "points"),
    goalDiff: stat(e, "pointDifferential"),
    goalsFor: stat(e, "pointsFor"),
    goalsAgainst: stat(e, "pointsAgainst"),
    note: e.note?.description ?? null,
  };
}

export async function getStandings(leagueId: string): Promise<StandingsResponse | null> {
  const league = leagueById(leagueId);
  if (!league?.slug) return null;
  let raw: RawStandings;
  try {
    raw = await fetchStandings<RawStandings>(league.slug, 300);
  } catch (error) {
    if (error instanceof FootballFeedError) throw error;
    throw new FootballFeedError("espn", "Could not load the league table.");
  }
  const groups: StandingsGroup[] = [];
  for (const child of raw.children ?? []) {
    const rows = (child.standings?.entries ?? [])
      .map(rowFrom)
      .filter((r): r is StandingsRow => r !== null)
      .sort((a, b) => a.position - b.position || b.points - a.points);
    if (rows.length) {
      const multi = (raw.children?.length ?? 0) > 1;
      groups.push({ name: multi ? child.name ?? null : null, rows });
    }
  }
  return {
    ok: groups.length > 0,
    league: { id: league.id, name: league.name, slug: league.slug },
    season:
      raw.seasons?.[0]?.seasonYears ??
      raw.season?.seasonYears ??
      (raw.season?.year ? String(raw.season.year) : null),
    groups,
    generatedAt: new Date().toISOString(),
  };
}
