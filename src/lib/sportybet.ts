/**
 * SportyBet live data + genuine booking-code creation.
 *
 * SOURCE: SportyBet's own web API — the endpoints www.sportybet.com uses. It is
 * NOT an official developer API (SportyBet publishes none); it is undocumented
 * and can change without notice. Everything here is defensive accordingly:
 * short timeouts, a 60s cache, structured errors, and a single attempt on the
 * booking POST (never auto-retried).
 *
 * SAFETY BOUNDARY — this module can do exactly two write-ish things:
 *   1. POST /api/{region}/orders/share  -> creates a SHAREABLE booking code.
 *      It is anonymous, requires no credentials, and stakes nothing.
 *   2. nothing else.
 * There is no code path that places a bet, stakes money, or asks for a password,
 * OTP, PIN or card. Users still place bets themselves in the SportyBet app.
 *
 * Booking codes returned to the user are ALWAYS values produced by SportyBet —
 * never generated locally.
 */

const BASE = process.env.SPORTYBET_API_BASE ?? "https://www.sportybet.com";
const REGION = process.env.SPORTYBET_REGION ?? "ng";
const TIMEOUT_MS = 9000;
const CACHE_TTL_MS = 60_000;
/** How long to stay away from SportyBet after it tells us to slow down. */
const RATE_LIMIT_COOLDOWN_MS = 120_000;
/** A stale board is better than an empty one — but not forever. */
const STALE_OK_MS = 15 * 60_000;
/** Upcoming window / page size. Tunable without a deploy; defaults are the values proven in production. */
const UPCOMING_HOURS = process.env.SPORTYBET_TIMELINE_HOURS ?? "48";
const UPCOMING_PAGE_SIZE = Number(process.env.SPORTYBET_PAGE_SIZE ?? "60") || 60;

/** Module-level: once SportyBet rate-limits this instance, stop asking for a while. */
let cooldownUntil = 0;

const SPORT_FOOTBALL = "sr:sport:1";
const MARKET_IDS = ["1", "18", "29"];

export class SportyBetError extends Error {
  constructor(
    public readonly code:
      | "unreachable"
      | "timeout"
      | "rejected"
      | "no_code"
      | "rate_limited"
      | "malformed",
    message: string
  ) {
    super(message);
    this.name = "SportyBetError";
  }
}

function headers(): Record<string, string> {
  return {
    Accept: "application/json",
    "Content-Type": "application/json",
    "Current-Country": REGION.toUpperCase(),
    "User-Agent":
      "Mozilla/5.0 (compatible; ScrayprBot/1.0; +https://scraypr.vercel.app)",
  };
}

async function request<T>(
  path: string,
  init: RequestInit = {},
  opts: { revalidate?: number } = {}
): Promise<T> {
  const isRead = (init.method ?? "GET").toUpperCase() === "GET";
  if (isRead && Date.now() < cooldownUntil) {
    throw new SportyBetError("rate_limited", "SportyBet asked us to slow down; waiting before the next request.");
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(`${BASE}/api/${REGION}${path}`, {
      ...init,
      headers: headers(),
      signal: controller.signal,
      // Reads can share one upstream fetch across every serverless instance via
      // Next's data cache. Booking POSTs are never cached.
      ...(isRead && opts.revalidate
        ? { next: { revalidate: opts.revalidate } }
        : { cache: "no-store" as const }),
    });

    if (res.status === 429) {
      cooldownUntil = Date.now() + RATE_LIMIT_COOLDOWN_MS;
      throw new SportyBetError("rate_limited", "SportyBet is rate limiting requests. Try again shortly.");
    }

    const text = await res.text();
    let body: unknown = null;
    try {
      body = text ? JSON.parse(text) : null;
    } catch {
      throw new SportyBetError("malformed", `SportyBet returned a non-JSON response (HTTP ${res.status}).`);
    }

    if (!res.ok) {
      throw new SportyBetError(
        "rejected",
        `SportyBet returned HTTP ${res.status}.`
      );
    }
    if ((body as { bizCode?: number } | null)?.bizCode === 19411) {
      cooldownUntil = Date.now() + RATE_LIMIT_COOLDOWN_MS;
      throw new SportyBetError("rate_limited", "SportyBet is rate limiting requests. Try again shortly.");
    }
    return body as T;
  } catch (error) {
    if (error instanceof SportyBetError) throw error;
    if (error instanceof Error && error.name === "AbortError") {
      throw new SportyBetError("timeout", "SportyBet did not respond in time.");
    }
    throw new SportyBetError("unreachable", "Could not reach SportyBet.");
  } finally {
    clearTimeout(timer);
  }
}

/* --------------------------------- Types --------------------------------- */

export interface LiveOffer {
  /** Scraypr market key, e.g. "OU_2_5_UNDER". */
  market: string;
  label: string;
  odds: number;
  /** result | goals | btts | dc | dnb | handicap */
  family: string;
  /** Low-risk family member — eligible for a "sure" code. */
  safe: boolean;
  /** Exact identifiers needed to book this outcome upstream. */
  eventId: string;
  marketId: string;
  specifier: string | null;
  outcomeId: string;
}

export interface LiveMatch {
  id: string;
  eventId: string;
  leagueName: string;
  country: string;
  homeTeam: string;
  awayTeam: string;
  kickoff: number;
  kickoffLabel: string;
  offers: LiveOffer[];
  live: boolean;
}

export interface BookingLeg {
  eventId: string;
  marketId: string;
  specifier: string | null;
  outcomeId: string;
}

export interface BookingResult {
  code: string;
  shareUrl: string;
  expiresAt: number;
  legs: {
    eventId: string;
    homeTeam: string;
    awayTeam: string;
    marketDesc: string;
    outcome: string;
    odds: number;
  }[];
  unavailable: number;
}

/* ------------------------------- Mapping --------------------------------- */

/**
 * Scraypr market id -> SportyBet identifiers.
 * Verified live: 1X2 = market 1 (outcomes 1/2/3); Over/Under 2.5 = market 18
 * with specifier "total=2.5" (12 = Over, 13 = Under); GG/NG = market 29
 * (74 = Yes, 76 = No).
 */
export const MARKET_MAP: Record<
  string,
  { label: string; marketId: string; specifier: string | null; outcomeId: string }
> = {
  HOME_WIN: { label: "Home Win", marketId: "1", specifier: null, outcomeId: "1" },
  DRAW: { label: "Draw", marketId: "1", specifier: null, outcomeId: "2" },
  AWAY_WIN: { label: "Away Win", marketId: "1", specifier: null, outcomeId: "3" },
  OVER_2_5: { label: "Over 2.5 Goals", marketId: "18", specifier: "total=2.5", outcomeId: "12" },
  UNDER_2_5: { label: "Under 2.5 Goals", marketId: "18", specifier: "total=2.5", outcomeId: "13" },
  BTTS_YES: { label: "Both Teams To Score — Yes", marketId: "29", specifier: null, outcomeId: "74" },
  BTTS_NO: { label: "Both Teams To Score — No", marketId: "29", specifier: null, outcomeId: "76" },
};

/** Canonical description of one harvestable outcome family. */
export interface MarketSpec {
  key: string;          // Scraypr market key, e.g. "OU_2_5_OVER"
  label: string;        // human label, e.g. "Over 2.5 Goals"
  marketId: string;
  specifier: string | null;
  outcomeId: string;
  /** "result" | "goals" | "btts" | "dc" | "dnb" | "handicap" */
  family: string;
  /** True when this is a low-risk / high-probability pick. */
  safe: boolean;
}

/** Every (market, specifier, outcome) triple the feed can give us. */
function marketSpecs(): MarketSpec[] {
  const specs: MarketSpec[] = [];

  // 1X2
  specs.push({ key: "HOME", label: "Home Win", marketId: "1", specifier: null, outcomeId: "1", family: "result", safe: false });
  specs.push({ key: "DRAW", label: "Draw", marketId: "1", specifier: null, outcomeId: "2", family: "result", safe: false });
  specs.push({ key: "AWAY", label: "Away Win", marketId: "1", specifier: null, outcomeId: "3", family: "result", safe: false });

  // Double chance (9 home-or-draw, 10 home-or-away, 11 draw-or-away)
  specs.push({ key: "DC_1X", label: "Home or Draw", marketId: "10", specifier: null, outcomeId: "9", family: "dc", safe: true });
  specs.push({ key: "DC_12", label: "Home or Away", marketId: "10", specifier: null, outcomeId: "10", family: "dc", safe: true });
  specs.push({ key: "DC_X2", label: "Draw or Away", marketId: "10", specifier: null, outcomeId: "11", family: "dc", safe: true });

  // Draw no bet
  specs.push({ key: "DNB_HOME", label: "Home (Draw No Bet)", marketId: "11", specifier: null, outcomeId: "4", family: "dnb", safe: true });
  specs.push({ key: "DNB_AWAY", label: "Away (Draw No Bet)", marketId: "11", specifier: null, outcomeId: "5", family: "dnb", safe: true });

  // Both teams to score
  specs.push({ key: "BTTS_YES", label: "Both Teams To Score — Yes", marketId: "29", specifier: null, outcomeId: "74", family: "btts", safe: false });
  specs.push({ key: "BTTS_NO", label: "Both Teams To Score — No", marketId: "29", specifier: null, outcomeId: "76", family: "btts", safe: true });

  // Total goals — the backbone of low-risk legs
  for (const t of ["0.5", "1.5", "2.5", "3.5", "4.5", "5.5"]) {
    specs.push({ key: `OU_${t.replace(".", "_")}_OVER`, label: `Over ${t} Goals`, marketId: "18", specifier: `total=${t}`, outcomeId: "12", family: "goals", safe: t === "0.5" || t === "1.5" });
    specs.push({ key: `OU_${t.replace(".", "_")}_UNDER`, label: `Under ${t} Goals`, marketId: "18", specifier: `total=${t}`, outcomeId: "13", family: "goals", safe: t === "3.5" || t === "4.5" || t === "5.5" });
  }

  // Team goals (19 = home, 20 = away)
  for (const t of ["0.5", "1.5"]) {
    specs.push({ key: `HG_${t.replace(".", "_")}_OVER`, label: `Home Over ${t}`, marketId: "19", specifier: `total=${t}`, outcomeId: "12", family: "goals", safe: t === "0.5" });
    specs.push({ key: `HG_${t.replace(".", "_")}_UNDER`, label: `Home Under ${t}`, marketId: "19", specifier: `total=${t}`, outcomeId: "13", family: "goals", safe: false });
    specs.push({ key: `AG_${t.replace(".", "_")}_OVER`, label: `Away Over ${t}`, marketId: "20", specifier: `total=${t}`, outcomeId: "12", family: "goals", safe: t === "0.5" });
    specs.push({ key: `AG_${t.replace(".", "_")}_UNDER`, label: `Away Under ${t}`, marketId: "20", specifier: `total=${t}`, outcomeId: "13", family: "goals", safe: false });
  }

  // Asian handicap — used sparingly, only for big favourites
  for (const h of ["1.5", "2.5"]) {
    specs.push({ key: `AH_HOME_PLUS_${h.replace(".", "_")}`, label: `Home +${h} Handicap`, marketId: "16", specifier: `hcp=${h}`, outcomeId: "1714", family: "handicap", safe: true });
    specs.push({ key: `AH_AWAY_PLUS_${h.replace(".", "_")}`, label: `Away +${h} Handicap`, marketId: "16", specifier: `hcp=-${h}`, outcomeId: "1715", family: "handicap", safe: true });
  }
  return specs;
}

export const MARKET_SPECS = marketSpecs();

/** All outcomes present on one event, keyed by Scraypr market key. */
export function harvestOffers(eventId: string, markets: RawMarket[] | undefined): LiveOffer[] {
  const byMarket = new Map<string, RawMarket>();
  for (const m of markets ?? []) {
    byMarket.set(`${String(m.id)}|${m.specifier ?? ""}`, m);
  }
  const offers: LiveOffer[] = [];
  for (const spec of MARKET_SPECS) {
    const market = byMarket.get(`${spec.marketId}|${spec.specifier ?? ""}`);
    if (!market) continue;
    const outcome = (market.outcomes ?? []).find(
      (o) => String(o.id) === spec.outcomeId
    );
    if (!outcome) continue;
    const odds = parseFloat(String(outcome.odds));
    if (!Number.isFinite(odds) || odds <= 1) continue;
    if (outcome.isActive !== undefined && Number(outcome.isActive) === 0) continue;
    offers.push({
      market: spec.key,
      label: spec.label,
      odds,
      eventId,
      marketId: spec.marketId,
      specifier: spec.specifier,
      outcomeId: spec.outcomeId,
      family: spec.family,
      safe: spec.safe,
    });
  }
  return offers;
}

interface RawOutcome {
  id?: string | number;
  desc?: string;
  odds?: string | number;
  isActive?: number;
}
interface RawMarket {
  id?: string | number;
  desc?: string;
  specifier?: string | null;
  outcomes?: RawOutcome[];
}
interface RawEvent {
  eventId?: string;
  homeTeamName?: string;
  awayTeamName?: string;
  estimateStartTime?: number;
  matchStatus?: string;
  markets?: RawMarket[];
}
interface RawTournament {
  name?: string;
  categoryName?: string;
  events?: RawEvent[];
}
interface RawUpcoming {
  bizCode?: number;
  message?: string;
  data?: { tournaments?: RawTournament[] };
}

/**
 * SportyBet files computer-simulated games ("Simulated Reality League", SRL) and
 * e-sports football under the same sport as real matches. They are not real
 * fixtures and must never be shown as such.
 */
const NOT_REAL_FOOTBALL =
  /simulated|virtual|\bsrl\b|e-?soccer|e-?football|esports?|cyber|battle\s*-\s*\d+\s*mins?|\d+\s*mins?\s*play|fifa\s*\d{2}/i;

export function isRealFootball(tournamentName?: string, categoryName?: string): boolean {
  return !NOT_REAL_FOOTBALL.test(`${categoryName ?? ""} ${tournamentName ?? ""}`);
}

function kickoffLabel(ts: number): string {
  try {
    return new Date(ts).toLocaleString("en-NG", {
      weekday: "short",
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "Africa/Lagos",
      hour12: false,
    });
  } catch {
    return new Date(ts).toUTCString();
  }
}

function mapEvent(event: RawEvent, tournamentName: string, country = ""): LiveMatch | null {
  const eventId = event.eventId;
  if (!eventId) return null;
  const home = event.homeTeamName;
  const away = event.awayTeamName;
  if (!home || !away) return null;

  const offers = harvestOffers(eventId, event.markets);
  if (offers.length === 0) return null;

  const kickoff = Number(event.estimateStartTime) || Date.now();
  return {
    id: eventId,
    eventId,
    leagueName: tournamentName || "Football",
    country,
    homeTeam: home,
    awayTeam: away,
    kickoff,
    kickoffLabel: kickoffLabel(kickoff),
    offers,
    live: (event.matchStatus ?? "").toLowerCase() !== "not start",
  };
}

/* ------------------------------- Fixtures -------------------------------- */

let cache: { at: number; matches: LiveMatch[] } | null = null;

export interface LiveMatchesResult {
  matches: LiveMatch[];
  /** True when upstream failed and this is the last good board. */
  stale: boolean;
  /** When the board was actually fetched from SportyBet (ms). */
  fetchedAt: number;
}

/**
 * Upcoming football fixtures with live odds, plus how fresh they are.
 *
 * Three layers keep SportyBet (which rate-limits) from ever seeing user traffic:
 *   1. an in-memory copy for 60 s,
 *   2. Next's shared data cache (one upstream fetch for every instance),
 *   3. the last good board, served for up to 15 min if upstream is down or
 *      has asked us to slow down.
 */
export async function getLiveMatchesWithMeta(force = false): Promise<LiveMatchesResult> {
  if (!force && cache && Date.now() - cache.at < CACHE_TTL_MS) {
    return { matches: cache.matches, stale: false, fetchedAt: cache.at };
  }

  try {
    const params = new URLSearchParams({
      sportId: SPORT_FOOTBALL,
      marketId: MARKET_IDS.join(","),
      pageSize: String(UPCOMING_PAGE_SIZE),
      pageNum: "1",
      todayGames: "false",
      timeline: UPCOMING_HOURS,
    });
    // Only a forced refresh needs a cache-buster; normal calls must share one URL
    // so the shared data cache can serve them all.
    if (force) params.set("_t", String(Date.now()));

    const raw = await request<RawUpcoming>(
      `/factsCenter/pcUpcomingEvents?${params.toString()}`,
      {},
      // A forced refresh must bypass the shared cache; everything else shares it.
      { revalidate: force ? undefined : 45 }
    );

    if (raw?.bizCode !== 10000) {
      throw new SportyBetError(
        "rejected",
        raw?.message ? `SportyBet rejected the request: ${raw.message}` : "SportyBet rejected the request."
      );
    }

    const matches: LiveMatch[] = [];
    for (const tournament of raw.data?.tournaments ?? []) {
      if (!isRealFootball(tournament.name, tournament.categoryName)) continue;
      for (const event of tournament.events ?? []) {
        const mapped = mapEvent(event, tournament.name ?? "", tournament.categoryName ?? "");
        if (mapped) matches.push(mapped);
      }
      if (matches.length >= UPCOMING_PAGE_SIZE) break;
    }

    matches.sort((a, b) => a.kickoff - b.kickoff);
    cache = { at: Date.now(), matches };
    return { matches, stale: false, fetchedAt: cache.at };
  } catch (error) {
    if (cache && Date.now() - cache.at < STALE_OK_MS) {
      return { matches: cache.matches, stale: true, fetchedAt: cache.at };
    }
    throw error;
  }
}

/**
 * Upcoming football fixtures with live odds. Throws SportyBetError when upstream
 * is down AND there is no recent board to fall back on, so the UI can say so.
 */
export async function getLiveMatches(force = false): Promise<LiveMatch[]> {
  return (await getLiveMatchesWithMeta(force)).matches;
}

/* ------------------------------ In-play scores ----------------------------- */

export interface SportyLiveEvent {
  eventId: string;
  homeTeam: string;
  awayTeam: string;
  leagueName: string;
  country: string;
  kickoff: number;
  homeScore: number;
  awayScore: number;
  /** Minute of play, when SportyBet reports one ("56:09" → 56). */
  minute: number | null;
  /** Raw status: "H1", "H2", "HT", … */
  status: string;
  venue: string | null;
}

interface RawLiveEvent {
  eventId?: string;
  homeTeamName?: string;
  awayTeamName?: string;
  estimateStartTime?: number;
  matchStatus?: string;
  setScore?: string;
  playedSeconds?: string;
  fixtureVenue?: { name?: string };
}
interface RawLiveTournament {
  name?: string;
  categoryName?: string;
  events?: RawLiveEvent[];
}
interface RawLive {
  bizCode?: number;
  message?: string;
  data?: RawLiveTournament[];
}

let liveCache: { at: number; events: SportyLiveEvent[] } | null = null;
const LIVE_TTL_MS = 20_000;

/** Parse "1:0" → [1, 0]. */
function parseScore(value: string | undefined): [number, number] {
  const m = /^(\d+):(\d+)$/.exec((value ?? "").trim());
  return m ? [Number(m[1]), Number(m[2])] : [0, 0];
}

/**
 * Matches in play right now, with scores. Complements the ESPN feed: it is keyed
 * by the same ids as the booking slip, and covers competitions ESPN does not.
 * Failure is non-fatal — callers treat it as "no extra live data".
 */
export async function getSportyLiveEvents(): Promise<{ events: SportyLiveEvent[]; stale: boolean }> {
  if (liveCache && Date.now() - liveCache.at < LIVE_TTL_MS) {
    return { events: liveCache.events, stale: false };
  }
  try {
    const params = new URLSearchParams({ sportId: SPORT_FOOTBALL, marketId: "1" });
    const raw = await request<RawLive>(
      `/factsCenter/liveOrPrematchEvents?${params.toString()}`,
      {},
      { revalidate: 15 }
    );
    if (raw?.bizCode !== 10000) {
      throw new SportyBetError("rejected", raw?.message ?? "SportyBet rejected the live request.");
    }
    const events: SportyLiveEvent[] = [];
    for (const t of raw.data ?? []) {
      if (!isRealFootball(t.name, t.categoryName)) continue;
      for (const e of t.events ?? []) {
        if (!e.eventId || !e.homeTeamName || !e.awayTeamName) continue;
        const status = (e.matchStatus ?? "").trim();
        if (!status || /not start/i.test(status)) continue;
        const [homeScore, awayScore] = parseScore(e.setScore);
        const mm = /^(\d+)/.exec(e.playedSeconds ?? "");
        events.push({
          eventId: e.eventId,
          homeTeam: e.homeTeamName,
          awayTeam: e.awayTeamName,
          leagueName: t.name ?? "",
          country: t.categoryName ?? "",
          kickoff: Number(e.estimateStartTime) || Date.now(),
          homeScore,
          awayScore,
          minute: mm ? Number(mm[1]) : null,
          status,
          venue: e.fixtureVenue?.name ?? null,
        });
      }
    }
    liveCache = { at: Date.now(), events };
    return { events, stale: false };
  } catch (error) {
    if (liveCache && Date.now() - liveCache.at < STALE_OK_MS) {
      return { events: liveCache.events, stale: true };
    }
    throw error;
  }
}

/* ---------------------------- Booking codes ------------------------------ */

interface RawBookingOutcome {
  eventId?: string;
  homeTeamName?: string;
  awayTeamName?: string;
  markets?: RawMarket[];
}
interface RawBooking {
  bizCode?: number;
  message?: string;
  data?: {
    shareCode?: string;
    shareURL?: string;
    deadline?: number;
    outcomes?: RawBookingOutcome[];
    unavailableOutcomes?: unknown[];
  };
}

/**
 * Create a genuine SportyBet booking code for the given legs.
 *
 * Anonymous and NON-STAKING: it reserves selections and returns a share code.
 * Never auto-retried — a retry could produce a duplicate code, and a silent
 * retry is exactly the kind of thing you don't do on a betting endpoint.
 */
export async function createBooking(legs: BookingLeg[]): Promise<BookingResult> {
  if (legs.length === 0) {
    throw new SportyBetError("rejected", "No selections to book.");
  }

  const raw = await request<RawBooking>("/orders/share", {
    method: "POST",
    body: JSON.stringify({
      selections: legs.map((leg) => ({
        eventId: leg.eventId,
        marketId: leg.marketId,
        specifier: leg.specifier,
        outcomeId: leg.outcomeId,
      })),
    }),
  });

  if (raw?.bizCode !== 10000) {
    throw new SportyBetError(
      "rejected",
      raw?.message
        ? `SportyBet refused the booking: ${raw.message}`
        : "SportyBet refused the booking."
    );
  }

  const data = raw.data;
  if (!data?.shareCode) {
    throw new SportyBetError(
      "no_code",
      "SportyBet accepted the request but returned no booking code. The odds may have moved — refresh and try again."
    );
  }

  const decoded: BookingResult["legs"] = (data.outcomes ?? []).map((outcome) => {
    const markets = outcome.markets ?? [];
    const first = markets[0];
    const pick = first?.outcomes?.[0];
    return {
      eventId: outcome.eventId ?? "",
      homeTeam: outcome.homeTeamName ?? "",
      awayTeam: outcome.awayTeamName ?? "",
      marketDesc: first?.desc ?? "",
      outcome: pick?.desc ?? "",
      odds: parseFloat(String(pick?.odds ?? "0")) || 0,
    };
  });

  return {
    code: data.shareCode,
    shareUrl:
      data.shareURL ?? `https://www.sportybet.com/${REGION}/?shareCode=${data.shareCode}`,
    expiresAt: Number(data.deadline) || 0,
    legs: decoded,
    unavailable: (data.unavailableOutcomes ?? []).length,
  };
}

/** Read an existing booking code back from SportyBet (read-only). */
export async function getBooking(code: string): Promise<BookingResult> {
  const clean = code.trim().toUpperCase();
  if (!/^[A-Z0-9]{4,12}$/.test(clean)) {
    throw new SportyBetError("rejected", `"${code}" does not look like a SportyBet booking code.`);
  }
  const raw = await request<RawBooking>(`/orders/share/${encodeURIComponent(clean)}`);
  if (raw?.bizCode !== 10000 || !raw.data?.shareCode) {
    throw new SportyBetError("rejected", `Booking code ${clean} was not found or has expired.`);
  }
  const data = raw.data;
  return {
    code: data.shareCode!,
    shareUrl: data.shareURL ?? `https://www.sportybet.com/${REGION}/?shareCode=${data.shareCode}`,
    expiresAt: Number(data.deadline) || 0,
    legs: (data.outcomes ?? []).map((o) => {
      const market = (o.markets ?? [])[0];
      const pick = market?.outcomes?.[0];
      return {
        eventId: o.eventId ?? "",
        homeTeam: o.homeTeamName ?? "",
        awayTeam: o.awayTeamName ?? "",
        marketDesc: market?.desc ?? "",
        outcome: pick?.desc ?? "",
        odds: parseFloat(String(pick?.odds ?? "0")) || 0,
      };
    }),
    unavailable: 0,
  };
}

/** True when live SportyBet access is reachable (used by the health check). */
export async function isLive(): Promise<boolean> {
  try {
    await getLiveMatches(true);
    return true;
  } catch {
    return false;
  }
}
