/**
 * Sportykit — public booking-code verifier.
 *
 * WHAT THIS IS FOR
 * Two jobs:
 *   1. Let a user check any SportyBet booking code before they stake: what matches
 *      are in it, at what odds, and what has already settled.
 *   2. Let our rewards ledger confirm a claim. A code only pays points if
 *      SportyBet itself says the selections won — we never take a screenshot or a
 *      user's word for it, and we never mark anything won ourselves.
 *
 * WHAT SPORTYBET ACTUALLY EXPOSES (verified against the live API)
 *   GET /api/ng/orders/share/<CODE>  → the ticket's selections plus a per-outcome
 *      record: matchStatus, period and the running setScore for each event.
 *   There is NO public endpoint that states a settled market result
 *   (`eventDetail`, `eventStats`, `pcFinishedEvents`, `pcEventsByDate` and
 *   `eventResult` all return 404 bizCode 19001). So "won" is only provable for
 *       markets we can settle ourselves from the score board:
 *     1X2 (market 1), Double Chance (10), Draw No Bet (11), Over/Under (18),
 *     Both Teams To Score (29), Odd/Even (26), home/away/team goals (19, 20).
 *   Anything else (handicaps, correct score, player markets) comes back as
 *   `unprovable` and earns no points. We would rather pay fewer points than
 *   invent a result.
 */

import { getBooking } from "./sportybet";

export type LegState = "pending" | "won" | "lost" | "unprovable";

export interface VerifiedLeg {
  eventId: string;
  match: string;
  league: string;
  marketId: string;
  marketLabel: string;
  outcomeId: string;
  outcomeLabel: string;
  odds: number | null;
  score: string | null;
  period: string | null;
  status: string | null;
  state: LegState;
  /** Plain-language reason for the state. */
  because: string;
}

export interface Verification {
  reachable: boolean;
  code: string;
  legs: VerifiedLeg[];
  allFinished: boolean;
  allWon: boolean;
  /** True when every settled leg is provable and won. */
  claimable: boolean;
  detail: string;
  reason?: string;
}

const FINISHED_PERIODS = new Set(["FT", "AET", "AP", "Finished", "Ended", "End"]);
const NOT_STARTED = /not start|scheduled|abandon|postpon|cancel/i;

interface RawOutcome {
  eventId?: string;
  marketId?: string;
  outcomeId?: string;
  odds?: string;
  desc?: string;
  status?: number | string;
  matchStatus?: string;
  period?: string;
  setScore?: string;
  homeTeamName?: string;
  awayTeamName?: string;
  sport?: { category?: { tournament?: { name?: string } } };
  markets?: {
    id?: string;
    desc?: string;
    name?: string;
    specifier?: string;
    outcomes?: { id?: string; desc?: string; odds?: string }[];
  }[];
  scores?: { home?: number; away?: number } | string;
}

function parseScore(raw: RawOutcome): { home: number; away: number } | null {
  // `setScore` is the current score. Note that setScore "0:0" is also what
  // SportyBet sends for fixtures that have not kicked off, so it is only
  // trusted once the period/status says the match is actually live or over.
  const text = typeof raw.setScore === "string" ? raw.setScore : "";
  const m = text.match(/(\d+)\s*:\s*(\d+)/);
  if (m) return { home: Number(m[1]), away: Number(m[2]) };

  if (raw.scores && typeof raw.scores === "object") {
    const s = raw.scores as { home?: number; away?: number };
    if (typeof s.home === "number" && typeof s.away === "number") {
      return { home: s.home, away: s.away };
    }
  }
  if (typeof raw.scores === "string") {
    const m2 = raw.scores.match(/(\d+)\s*[:-]\s*(\d+)/);
    if (m2) return { home: Number(m2[1]), away: Number(m2[2]) };
  }
  return null;
}

function marketLabel(raw: RawOutcome): string {
  const mk = raw.markets?.find((m) => String(m.id) === String(raw.marketId));
  return mk?.desc ?? mk?.name ?? `Market ${raw.marketId ?? "?"}`;
}

function outcomeLabel(raw: RawOutcome): string {
  const mk = raw.markets?.find((m) => String(m.id) === String(raw.marketId));
  const oc = mk?.outcomes?.find((o) => String(o.id) === String(raw.outcomeId));
  return oc?.desc ?? "Selection";
}

/**
 * Settle one leg from the score. Returns `unprovable` for markets whose outcome
 * cannot be read off the score alone — never a guess.
 */
function settle(
  marketId: string,
  outcomeId: string,
  home: number,
  away: number,
  specifier: string | null
): { state: LegState; because: string } {
  const total = home + away;

  if (marketId === "1") {
    const result = home > away ? "1" : home === away ? "X" : "2";
    const won = outcomeId === result;
    return {
      state: won ? "won" : "lost",
      because: `Full time ${home}-${away} is a ${result === "1" ? "home win" : result === "2" ? "away win" : "draw"}`,
    };
  }

  if (marketId === "10") {
    const dc =
      home > away ? ["9", "10"] : home === away ? ["9", "11"] : ["10", "11"];
    const won = dc.includes(outcomeId);
    return { state: won ? "won" : "lost", because: `Full time ${home}-${away}` };
  }

  if (marketId === "11") {
    if (home === away) return { state: "won", because: `Full time ${home}-${away} is a draw (stake returned)` };
    const homeWon = home > away;
    const won = (outcomeId === "4" && homeWon) || (outcomeId === "5" && !homeWon);
    return { state: won ? "won" : "lost", because: `Full time ${home}-${away}` };
  }

  if (marketId === "18") {
    const line = Number((specifier ?? "").replace(/[^\d.]/g, "")) || 2.5;
    if (outcomeId === "12") {
      const won = total > line;
      return { state: won ? "won" : "lost", because: `${total} goals vs line ${line}` };
    }
    if (outcomeId === "13") {
      const won = total < line;
      if (total === line) return { state: "won", because: `${total} goals — push, stake returned` };
      return { state: won ? "won" : "lost", because: `${total} goals vs line ${line}` };
    }
    return { state: "unprovable", because: "Unknown totals outcome" };
  }

  if (marketId === "29") {
    const btts = home > 0 && away > 0;
    const won = (outcomeId === "74" && btts) || (outcomeId === "76" && !btts);
    return {
      state: won ? "won" : "lost",
      because: btts ? `Both teams scored (${home}-${away})` : `Only one side scored (${home}-${away})`,
    };
  }

  if (marketId === "26") {
    const odd = total % 2 === 1;
    const won = (outcomeId === "70" && odd) || (outcomeId === "72" && !odd);
    return { state: won ? "won" : "lost", because: `${total} goals is ${odd ? "odd" : "even"}` };
  }

  if (marketId === "19") {
    const line = Number((specifier ?? "").replace(/[^\d.]/g, "")) || 0.5;
    if (outcomeId === "12") {
      const won = home > line;
      return { state: won ? "won" : "lost", because: `Home scored ${home} vs line ${line}` };
    }
    if (outcomeId === "13") {
      const won = home < line;
      if (home === line) return { state: "won", because: `Home scored ${home} — push` };
      return { state: won ? "won" : "lost", because: `Home scored ${home} vs line ${line}` };
    }
  }

  if (marketId === "20") {
    const line = Number((specifier ?? "").replace(/[^\d.]/g, "")) || 0.5;
    if (outcomeId === "12") {
      const won = away > line;
      return { state: won ? "won" : "lost", because: `Away scored ${away} vs line ${line}` };
    }
    if (outcomeId === "13") {
      const won = away < line;
      if (away === line) return { state: "won", because: `Away scored ${away} — push` };
      return { state: won ? "won" : "lost", because: `Away scored ${away} vs line ${line}` };
    }
  }

  return {
    state: "unprovable",
    because: "SportyBet publishes no settled result for this market, so points can't be verified for it",
  };
}

/**
 * Verify a booking code against SportyBet. Never throws.
 */
export async function verifyBookingCode(code: string): Promise<Verification> {
  const clean = code.trim().toUpperCase();

  let booking;
  try {
    booking = await getBooking(clean);
  } catch (error) {
    return {
      reachable: false,
      code: clean,
      legs: [],
      allFinished: false,
      allWon: false,
      claimable: false,
      detail: "SportyBet could not be reached",
      reason: error instanceof Error ? error.message : "Unknown error",
    };
  }

  const raw = (booking as unknown as { raw?: RawOutcome[] }).raw ?? [];
  if (raw.length === 0) {
    return {
      reachable: false,
      code: clean,
      legs: [],
      allFinished: false,
      allWon: false,
      claimable: false,
      detail: "SportyBet returned no selections for that code",
      reason: "The code may have expired (booking codes lapse after a few days).",
    };
  }

  const legs: VerifiedLeg[] = raw.map((o) => {
    const marketId = String(o.marketId ?? "");
    const outcomeId = String(o.outcomeId ?? "");
    const spec =
      o.markets?.find((m) => String(m.id) === marketId)?.specifier ?? null;
    const score = parseScore(o);
    const period = o.period ?? null;
    const status = o.matchStatus ?? null;
    const finished =
      (status ? FINISHED_PERIODS.has(status) : false) ||
      (period ? FINISHED_PERIODS.has(period) : false);

    let state: LegState = "pending";
    let because = "Not settled yet";

    const started = status ? !NOT_STARTED.test(status) : false;
    if (!started && !finished) {
      state = "pending";
      because = "Match hasn't finished yet";
    } else if (finished && score) {
      const s = settle(marketId, outcomeId, score.home, score.away, spec);
      state = s.state;
      because = s.because;
    } else if (!finished) {
      state = "pending";
      because = period ? `In play (${period})` : "Match hasn't finished yet";
    } else {
      state = "unprovable";
      because = "No final score published for this match";
    }

    return {
      eventId: String(o.eventId ?? ""),
      match: `${o.homeTeamName ?? "Home"} vs ${o.awayTeamName ?? "Away"}`,
      league: o.sport?.category?.tournament?.name ?? "",
      marketId,
      marketLabel: marketLabel(o),
      outcomeId,
      outcomeLabel: outcomeLabel(o),
      odds: o.odds ? Number(o.odds) : null,
      score: score ? `${score.home}-${score.away}` : null,
      period,
      status,
      state,
      because,
    };
  });

  const pending = legs.filter((l) => l.state === "pending").length;
  const lost = legs.filter((l) => l.state === "lost").length;
  const unprovable = legs.filter((l) => l.state === "unprovable").length;
  const allFinished = pending === 0;
  const allWon = allFinished && lost === 0 && unprovable === 0;

  const detail =
    pending > 0
      ? `${pending} of ${legs.length} picks still to finish`
      : lost > 0
        ? `${lost} of ${legs.length} picks lost`
        : unprovable > 0
          ? `${unprovable} of ${legs.length} picks can't be verified from SportyBet's public data`
          : `All ${legs.length} picks won`;

  return {
    reachable: true,
    code: clean,
    legs,
    allFinished,
    allWon,
    claimable: allWon,
    detail,
  };
}
