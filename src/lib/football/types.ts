/**
 * Live football data — shared types.
 *
 * These are plain JSON shapes so the same objects cross the server → client
 * boundary untouched (no Dates, no classes).
 */

export type FixtureStatus =
  | "scheduled"
  | "live"
  | "halftime"
  | "finished"
  | "postponed"
  | "cancelled"
  | "suspended";

export interface FixtureTeam {
  name: string;
  /** Short display name, e.g. "Man United". */
  short: string;
  /** 2–4 letter code, e.g. "MUN". */
  abbr: string;
  /**
   * Crest path from the data feed, relative to the feed's logo host
   * (e.g. "soccer/500/359.png"). Build a URL with `teamLogoUrl()`. Crests belong to
   * their clubs and are shown for identification only.
   */
  logo: string | null;
  espnId: string | null;
  /** Current / final score. `null` until the match has started. */
  score: number | null;
  /** Last five results, newest last, e.g. "WWDLW". `null` when the feed has none. */
  form: string | null;
}

export interface FixtureLeague {
  /** Stable key, e.g. "premier-league". */
  id: string;
  name: string;
  short: string;
  espnId: string | null;
  /** ESPN slug, e.g. "eng.1" — needed for standings. */
  slug: string | null;
  /** Lower sorts first. 100 = everything else. */
  priority: number;
}

export interface FixtureEvent {
  /** Display minute, e.g. "45'+2'". */
  minute: string;
  side: "home" | "away";
  kind: "goal" | "own-goal" | "penalty" | "yellow" | "red";
  player: string;
}

/** Decimal prices from the bookmaker feed. `null` = market not offered. */
export interface FixturePrices {
  home: number | null;
  draw: number | null;
  away: number | null;
  over25: number | null;
  under25: number | null;
  bttsYes: number | null;
  bttsNo: number | null;
}

/** The engine's read of a fixture, derived from live market prices. */
export interface FixtureForecast {
  /** Whole percentages that sum to 100. */
  home: number;
  draw: number;
  away: number;
  over25: number | null;
  bttsYes: number | null;
  scoreline: string | null;
  /** 0–100: how much the bookmaker's own markets agree with each other. */
  confidence: number;
  verdict: string;
  basis: "market";
}

export interface Fixture {
  /** Canonical id: "e<espnId>" for ESPN-covered matches, else the SportyBet id. */
  id: string;
  espnId: string | null;
  /** Present when the match is on the SportyBet board, i.e. it can be booked. */
  sportyId: string | null;
  league: FixtureLeague;
  /** ISO 8601, UTC. */
  kickoff: string;
  status: FixtureStatus;
  /** What the clock should say: "56'", "HT", "FT", or "" before kick-off. */
  clock: string;
  /** Minute of play while live, otherwise `null`. */
  minute: number | null;
  home: FixtureTeam;
  away: FixtureTeam;
  venue: string | null;
  /** Penalty shoot-out score, when there was one. */
  shootout: { home: number; away: number } | null;
  /** Goals and cards so far (live and finished matches). */
  events: FixtureEvent[];
  prices: FixturePrices | null;
  forecast: FixtureForecast | null;
  /** True when SportyBet lists the match, so a booking code can be made. */
  bookable: boolean;
  source: "espn" | "sportybet";
}

export interface SourceHealth {
  ok: boolean;
  count: number;
  /** True when the numbers come from the last good fetch, not a fresh one. */
  stale?: boolean;
  error?: string;
}

export interface BoardResponse {
  ok: boolean;
  /** ISO time the server assembled this response. */
  generatedAt: string;
  range: { from: string; to: string };
  sources: { espn: SourceHealth; sportybet: SourceHealth };
  fixtures: Fixture[];
}

/* ------------------------------ Match detail ------------------------------ */

export interface TeamStatRow {
  key: string;
  label: string;
  home: number;
  away: number;
  /** "%" renders the value with a percent sign. */
  unit: "" | "%";
}

export interface LineupPlayer {
  name: string;
  number: string | null;
  position: string | null;
}

export interface Lineup {
  formation: string | null;
  starters: LineupPlayer[];
  subs: LineupPlayer[];
}

export interface H2HMeeting {
  date: string;
  home: string;
  away: string;
  score: string;
  winner: "home" | "away" | "draw" | null;
}

export interface FormGame {
  date: string;
  opponent: string;
  score: string;
  result: "W" | "D" | "L";
  atHome: boolean;
}

export interface TableRow {
  position: number;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  points: number;
  goalDiff: number;
  /** Not every feed block carries goals; the full league table does. */
  goalsFor: number | null;
  goalsAgainst: number | null;
}

export interface FixtureDetail {
  fixture: Fixture;
  venue: { name: string | null; city: string | null; attendance: number | null };
  stats: TeamStatRow[];
  lineups: { home: Lineup | null; away: Lineup | null };
  h2h: {
    summary: string | null;
    meetings: H2HMeeting[];
    homeWins: number;
    draws: number;
    awayWins: number;
  };
  form: { home: FormGame[]; away: FormGame[] };
  table: { home: TableRow | null; away: TableRow | null };
  /** Plain-language observations, each one traceable to the numbers above. */
  insights: string[];
  generatedAt: string;
}

export interface StandingsRow extends TableRow {
  team: { id: string; name: string; short: string; abbr: string; logo: string | null };
  /** The feed's qualification note, e.g. "Champions League". */
  note: string | null;
}

export interface StandingsGroup {
  /** e.g. "Eastern Conference"; `null` for a single table. */
  name: string | null;
  rows: StandingsRow[];
}

export interface StandingsResponse {
  ok: boolean;
  league: { id: string; name: string; slug: string };
  /** e.g. "2026-27". */
  season: string | null;
  groups: StandingsGroup[];
  generatedAt: string;
}
