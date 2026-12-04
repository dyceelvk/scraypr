/**
 * The fixture board — the one place the two feeds are merged.
 *
 *   ESPN       the complete schedule: kick-off times, live scores & minute,
 *              goals/cards, results, form. Covers hundreds of competitions.
 *   SportyBet  real bookmaker prices and the ids a booking code needs.
 *
 * A fixture is an ESPN match decorated with SportyBet prices when we can prove
 * (names AND kick-off time) that both feeds mean the same game. Matches only
 * SportyBet lists still appear — so nothing a user can bet on is missing.
 *
 * Every failure degrades instead of breaking: ESPN down → SportyBet-only board;
 * SportyBet down/rate-limited → schedule and scores without prices.
 */

import {
  getLiveMatchesWithMeta,
  getSportyLiveEvents,
  type LiveMatch,
  type LiveOffer,
  type SportyLiveEvent,
} from "../sportybet";
import { forecastMatch } from "../prediction-engine";
import { addDaysUtc, getScoreboardFixtures, utcYmd } from "./espn";
import { leagueForSportyName } from "./leagues";
import { pairScore, type MatchProbe } from "./match";
import type {
  BoardResponse,
  Fixture,
  FixtureForecast,
  FixturePrices,
  FixtureStatus,
  SourceHealth,
} from "./types";

/* --------------------------------- Prices ---------------------------------- */

function oddsOf(offers: LiveOffer[], market: string): number | null {
  const o = offers.find((x) => x.market === market);
  return o ? o.odds : null;
}

export function pricesFromOffers(offers: LiveOffer[]): FixturePrices | null {
  const prices: FixturePrices = {
    home: oddsOf(offers, "HOME"),
    draw: oddsOf(offers, "DRAW"),
    away: oddsOf(offers, "AWAY"),
    over25: oddsOf(offers, "OU_2_5_OVER"),
    under25: oddsOf(offers, "OU_2_5_UNDER"),
    bttsYes: oddsOf(offers, "BTTS_YES"),
    bttsNo: oddsOf(offers, "BTTS_NO"),
  };
  return Object.values(prices).some((v) => v !== null) ? prices : null;
}

/** Round three probabilities (0..100) to whole numbers that add up to exactly 100. */
export function toWholePercents(values: number[]): number[] {
  const floors = values.map((v) => Math.floor(v));
  let short = 100 - floors.reduce((a, b) => a + b, 0);
  const order = values
    .map((v, i) => ({ i, frac: v - Math.floor(v) }))
    .sort((a, b) => b.frac - a.frac);
  for (const { i } of order) {
    if (short <= 0) break;
    floors[i] += 1;
    short -= 1;
  }
  return floors;
}

export function forecastFor(match: LiveMatch): FixtureForecast | null {
  try {
    const f = forecastMatch(match);
    if (!f) return null;
    const [home, draw, away] = toWholePercents([f.home * 100, f.draw * 100, f.away * 100]);
    return {
      home,
      draw,
      away,
      over25: Number.isFinite(f.over25) ? Math.round(f.over25 * 100) : null,
      bttsYes: Number.isFinite(f.bttsYes) ? Math.round(f.bttsYes * 100) : null,
      scoreline: f.scoreline || null,
      confidence: Math.round(f.agreement),
      verdict: f.verdict,
      basis: "market",
    };
  } catch {
    return null;
  }
}

/* ------------------------------ SportyBet → Fixture ------------------------- */

function initials(name: string): string {
  const words = name.replace(/[^A-Za-z0-9 ]/g, " ").split(/\s+/).filter(Boolean);
  const first = words.find((w) => !/^(fc|cf|afc|sc|ac|as)$/i.test(w)) ?? words[0] ?? "TBC";
  return first.slice(0, 3).toUpperCase();
}

function sportyTeam(name: string, score: number | null) {
  return { name, short: name, abbr: initials(name), logo: null, espnId: null, score, form: null };
}

function sportyLiveStatus(raw: string): FixtureStatus {
  return /^ht$|half.?time/i.test(raw.trim()) ? "halftime" : "live";
}

function clockFor(status: FixtureStatus, minute: number | null): string {
  if (status === "halftime") return "HT";
  return minute !== null ? `${minute}'` : "Live";
}

function fixtureFromSporty(m: LiveMatch, live?: SportyLiveEvent): Fixture {
  const inPlay = !!live || m.live;
  const status: FixtureStatus = live ? sportyLiveStatus(live.status) : inPlay ? "live" : "scheduled";
  const minute = live?.minute ?? null;
  return {
    id: m.eventId,
    espnId: null,
    sportyId: m.eventId,
    league: leagueForSportyName(m.leagueName, m.country),
    kickoff: new Date(m.kickoff).toISOString(),
    status,
    clock: status === "scheduled" ? "" : clockFor(status, minute),
    minute: status === "live" ? minute : null,
    home: sportyTeam(m.homeTeam, live ? live.homeScore : null),
    away: sportyTeam(m.awayTeam, live ? live.awayScore : null),
    venue: live?.venue ?? null,
    shootout: null,
    events: [],
    prices: pricesFromOffers(m.offers),
    forecast: inPlay ? null : forecastFor(m),
    bookable: m.offers.length > 0 && !inPlay,
    source: "sportybet",
  };
}

function fixtureFromSportyLive(ev: SportyLiveEvent): Fixture {
  const status = sportyLiveStatus(ev.status);
  return {
    id: ev.eventId,
    espnId: null,
    sportyId: ev.eventId,
    league: leagueForSportyName(ev.leagueName, ev.country),
    kickoff: new Date(ev.kickoff).toISOString(),
    status,
    clock: clockFor(status, ev.minute),
    minute: status === "live" ? ev.minute : null,
    home: sportyTeam(ev.homeTeam, ev.homeScore),
    away: sportyTeam(ev.awayTeam, ev.awayScore),
    venue: ev.venue,
    shootout: null,
    events: [],
    prices: null,
    forecast: null,
    bookable: false,
    source: "sportybet",
  };
}

/* --------------------------------- Merging ---------------------------------- */

const ACTIVE = new Set<FixtureStatus>(["scheduled", "live", "halftime", "suspended", "postponed"]);

function bestCandidate(
  probe: MatchProbe,
  candidates: Fixture[],
  taken: Set<string>
): Fixture | null {
  let best: Fixture | null = null;
  let bestScore = 0;
  for (const f of candidates) {
    if (taken.has(f.id)) continue;
    const score = pairScore(probe, {
      home: f.home.name,
      away: f.away.name,
      kickoff: Date.parse(f.kickoff),
    });
    if (score > bestScore) {
      best = f;
      bestScore = score;
    }
  }
  return best;
}

/** SportyBet knows the game is in play but ESPN still says "scheduled" → trust the fresher one. */
function overlaySportyLive(f: Fixture, ev: SportyLiveEvent): void {
  if (f.status !== "scheduled") return;
  const status = sportyLiveStatus(ev.status);
  f.status = status;
  f.clock = clockFor(status, ev.minute);
  f.minute = status === "live" ? ev.minute : null;
  f.home = { ...f.home, score: ev.homeScore };
  f.away = { ...f.away, score: ev.awayScore };
  f.bookable = false;
}

export function mergeSporty(
  espnFixtures: Fixture[],
  upcoming: LiveMatch[],
  liveEvents: SportyLiveEvent[]
): Fixture[] {
  const result = [...espnFixtures];
  const candidates = result.filter((f) => ACTIVE.has(f.status));
  const taken = new Set<string>();
  const extra: Fixture[] = [];
  const bySportyId = new Map<string, Fixture>();
  const liveById = new Map(liveEvents.map((e) => [e.eventId, e]));

  for (const m of [...upcoming].sort((a, b) => a.kickoff - b.kickoff)) {
    const hit = bestCandidate(
      { home: m.homeTeam, away: m.awayTeam, kickoff: m.kickoff },
      candidates,
      taken
    );
    const live = liveById.get(m.eventId);
    if (hit) {
      taken.add(hit.id);
      hit.sportyId = m.eventId;
      hit.prices = pricesFromOffers(m.offers);
      const inPlay = live != null || hit.status === "live" || hit.status === "halftime";
      hit.forecast = inPlay ? null : forecastFor(m);
      hit.bookable = m.offers.length > 0 && !inPlay && hit.status === "scheduled";
      bySportyId.set(m.eventId, hit);
    } else {
      const f = fixtureFromSporty(m, live);
      extra.push(f);
      bySportyId.set(m.eventId, f);
    }
  }

  // In-play scores for matches that were not in the upcoming list (already started).
  for (const ev of liveEvents) {
    const known = bySportyId.get(ev.eventId);
    if (known) {
      overlaySportyLive(known, ev);
      continue;
    }
    const hit = bestCandidate(
      { home: ev.homeTeam, away: ev.awayTeam, kickoff: ev.kickoff },
      candidates,
      taken
    );
    if (hit) {
      taken.add(hit.id);
      hit.sportyId = ev.eventId;
      overlaySportyLive(hit, ev);
    } else {
      extra.push(fixtureFromSportyLive(ev));
    }
  }

  return [...result, ...extra];
}

export function sortFixtures(list: Fixture[]): Fixture[] {
  return list.sort(
    (a, b) =>
      a.kickoff.localeCompare(b.kickoff) ||
      a.league.priority - b.league.priority ||
      a.home.name.localeCompare(b.home.name)
  );
}

/* --------------------------------- Loading ---------------------------------- */

async function loadEspn(
  dates: string[],
  now: Date
): Promise<{ fixtures: Fixture[]; health: SourceHealth }> {
  const results = await Promise.allSettled(dates.map((d) => getScoreboardFixtures(d, now)));
  const seen = new Set<string>();
  const fixtures: Fixture[] = [];
  for (const r of results) {
    if (r.status !== "fulfilled") continue;
    for (const f of r.value) {
      if (!seen.has(f.id)) {
        seen.add(f.id);
        fixtures.push(f);
      }
    }
  }
  const failed = results.filter((r) => r.status === "rejected").length;
  if (failed === dates.length) {
    const reason = results.find((r) => r.status === "rejected") as PromiseRejectedResult | undefined;
    return {
      fixtures: [],
      health: {
        ok: false,
        count: 0,
        error: reason?.reason instanceof Error ? reason.reason.message : "ESPN feed unavailable.",
      },
    };
  }
  return {
    fixtures,
    health: {
      ok: true,
      count: fixtures.length,
      ...(failed > 0 ? { stale: true, error: `${failed} of ${dates.length} days did not load.` } : {}),
    },
  };
}

async function loadSporty(wantUpcoming: boolean): Promise<{
  upcoming: LiveMatch[];
  live: SportyLiveEvent[];
  health: SourceHealth;
}> {
  const [upcomingRes, liveRes] = await Promise.allSettled([
    wantUpcoming ? getLiveMatchesWithMeta() : Promise.resolve(null),
    getSportyLiveEvents(),
  ]);
  const upcoming = upcomingRes.status === "fulfilled" && upcomingRes.value ? upcomingRes.value.matches : [];
  const live = liveRes.status === "fulfilled" ? liveRes.value.events : [];
  const upcomingOk = !wantUpcoming || upcomingRes.status === "fulfilled";
  const stale =
    (upcomingRes.status === "fulfilled" && upcomingRes.value?.stale) ||
    (liveRes.status === "fulfilled" && liveRes.value.stale) ||
    false;
  const failure = [upcomingRes, liveRes].find((r) => r.status === "rejected") as
    | PromiseRejectedResult
    | undefined;
  return {
    upcoming,
    live,
    health: {
      ok: upcomingOk || live.length > 0,
      count: upcoming.length + live.length,
      ...(stale ? { stale: true } : {}),
      ...(failure ? { error: failure.reason instanceof Error ? failure.reason.message : "Prices unavailable." } : {}),
    },
  };
}

function ymdRange(now: Date, back: number, ahead: number): string[] {
  const out: string[] = [];
  for (let i = -back; i <= ahead; i++) out.push(utcYmd(addDaysUtc(now, i)));
  return out;
}

const ymdToIso = (ymd: string) => `${ymd.slice(0, 4)}-${ymd.slice(4, 6)}-${ymd.slice(6, 8)}`;

/** The full board: yesterday's results through the coming week. */
export async function getBoard(
  opts: { back?: number; ahead?: number; now?: Date } = {}
): Promise<BoardResponse> {
  const now = opts.now ?? new Date();
  const dates = ymdRange(now, opts.back ?? 1, opts.ahead ?? 6);
  const [espn, sporty] = await Promise.all([loadEspn(dates, now), loadSporty(true)]);
  const fixtures = sortFixtures(mergeSporty(espn.fixtures, sporty.upcoming, sporty.live));
  return {
    ok: espn.health.ok || sporty.health.ok,
    generatedAt: new Date().toISOString(),
    range: { from: ymdToIso(dates[0]), to: ymdToIso(dates[dates.length - 1]) },
    sources: { espn: espn.health, sportybet: sporty.health },
    fixtures,
  };
}

/**
 * The light slice polled every few seconds: what is in play, what just
 * finished, what is about to kick off. Same ids as the full board, so the client
 * overlays it without a join.
 */
export async function getLiveSlice(opts: { now?: Date } = {}): Promise<BoardResponse> {
  const now = opts.now ?? new Date();
  const dates = ymdRange(now, 1, 1);
  const [espn, sporty] = await Promise.all([loadEspn(dates, now), loadSporty(false)]);
  const merged = mergeSporty(espn.fixtures, [], sporty.live);
  const t = now.getTime();
  const relevant = merged.filter((f) => {
    const k = Date.parse(f.kickoff);
    if (f.status === "live" || f.status === "halftime") return true;
    if (f.status === "finished") return t - k < 4 * 3_600_000;
    if (f.status === "scheduled" || f.status === "suspended") return Math.abs(k - t) < 25 * 60_000;
    return false;
  });
  return {
    ok: espn.health.ok || sporty.health.ok,
    generatedAt: new Date().toISOString(),
    range: { from: ymdToIso(dates[0]), to: ymdToIso(dates[dates.length - 1]) },
    sources: { espn: espn.health, sportybet: sporty.health },
    fixtures: sortFixtures(relevant),
  };
}
