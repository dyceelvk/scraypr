/**
 * Sportykit Booking Slip — prediction analysis.
 *
 * Every number produced here comes from a REAL fixture on the live board: the
 * bookmaker's own prices (SportyBet), de-vigged into probabilities, plus the
 * recent form the data feed reports. Nothing is invented:
 *
 *  - prices are exactly what the bookmaker offers right now;
 *  - probabilities are those prices with the bookmaker's margin removed;
 *  - combined probability multiplies the legs (independence assumption — the UI
 *    says so).
 *
 * Isomorphic on purpose: the client renders instant feedback with it and the
 * server re-runs the same code to produce the authoritative saved/shared slip.
 */

import { findFixture, toPriceable } from "./match-registry";
import type { Fixture } from "./football/types";
import {
  SelectionMarketId,
  MARKET_BY_ID,
  combinedOdds,
  combinedProbability,
  formatOdds,
  priceSelection,
  riskBandFromProbability,
  selectionRiskBand,
  potentialReturn,
  potentialProfit,
  RiskBand,
  round,
} from "./booking-slip";

export interface SlipSelectionInput {
  matchId: string;
  market: SelectionMarketId;
}

export interface SlipSelectionAnalysis {
  matchId: string;
  matchTitle: string;
  leagueId: string;
  leagueName: string;
  kickoff: string;
  venue: string;
  homeTeam: string;
  awayTeam: string;
  homeCode: string;
  awayCode: string;
  market: SelectionMarketId;
  marketLabel: string;
  /** Decimal price used for the slip, rounded to 2 dp. */
  odds: number;
  /** True when the price is model-derived (Under 2.5 / BTTS No) rather than stored. */
  isDerivedOdds: boolean;
  /** Model probability for this outcome across all priced markets. */
  modelPercent: number;
  /** Model probability normalised so the priced outcomes sum to 100. */
  normalizedPercent: number;
  fairOdds: number;
  edgePercent: number;
  hasValue: boolean;
  /** Display confidence, derived from the normalised model probability. */
  confidencePercent: number;
  confidenceLabel: "Very High" | "High" | "Medium" | "Low";
  riskBand: RiskBand;
  /** Model-backed observations for this match/market. */
  insights: string[];
  /** Existing "best angle" recommendation from the match model. */
  recommendedPick: string;
}

export interface SlipAnalysis {
  selections: SlipSelectionAnalysis[];
  selectionCount: number;
  /** Product of all selection prices. */
  totalOdds: number;
  /** Estimated probability the whole slip lands (independence assumption). */
  combinedProbability: number;
  riskBand: RiskBand;
  /** Mean model edge across selections, in percent. */
  averageEdge: number;
  valuePickCount: number;
  derivedOddsCount: number;
  averageConfidence: number;
  stake: number;
  potentialReturn: number;
  potentialProfit: number;
  /** Data-integrity problems that make the slip invalid. */
  conflicts: string[];
  /** Soft warnings that do not block saving. */
  warnings: string[];
  /** Human-readable analysis summary. */
  summary: string;
  /** True when at least one number is estimated rather than published. */
  hasEstimatedData: boolean;
}

function confidenceLabelFor(percent: number): "Very High" | "High" | "Medium" | "Low" {
  if (percent >= 60) return "Very High";
  if (percent >= 45) return "High";
  if (percent >= 28) return "Medium";
  return "Low";
}

/** "WWDLW (3 wins in the last 5)". */
function formText(form: string | null): string | null {
  if (!form) return null;
  const wins = form.split("").filter((r) => r === "W").length;
  return `${form} (${wins} win${wins === 1 ? "" : "s"} in the last ${form.length})`;
}

/**
 * Observations for one selection, each traceable to a price or a feed figure.
 * Fewer than four is fine — a short true list beats a padded one.
 */
function buildInsights(f: Fixture, market: SelectionMarketId): string[] {
  const out: string[] = [];
  const fc = f.forecast;
  if (!fc) return out;

  if (market === "HOME_WIN" || market === "AWAY_WIN" || market === "DRAW") {
    out.push(
      `Bookmaker-implied: ${f.home.short} ${fc.home}% · draw ${fc.draw}% · ${f.away.short} ${fc.away}%`
    );
    const hf = formText(f.home.form);
    const af = formText(f.away.form);
    if (market !== "AWAY_WIN" && hf) out.push(`${f.home.short} form: ${hf}`);
    if (market !== "HOME_WIN" && af) out.push(`${f.away.short} form: ${af}`);
    const favoursHome = fc.home > fc.away;
    if (market === "HOME_WIN" || market === "AWAY_WIN") {
      const backed = market === "HOME_WIN";
      out.push(
        backed === favoursHome
          ? "The market favours this side."
          : `Against the market — it favours ${favoursHome ? f.home.short : f.away.short}.`
      );
    } else {
      out.push("The draw is rarely the most likely single result — treat it as a risk pick.");
    }
  }

  if (market === "OVER_2_5" || market === "UNDER_2_5") {
    if (fc.over25 !== null) {
      out.push(`Bookmaker-implied Over 2.5: ${fc.over25}% (Under ${100 - fc.over25}%)`);
    }
    if (fc.scoreline) out.push(`Most likely scoreline from the goals markets: ${fc.scoreline}`);
  }

  if (market === "BTTS_YES" || market === "BTTS_NO") {
    if (fc.bttsYes !== null) {
      out.push(`Bookmaker-implied both-teams-to-score: ${fc.bttsYes}% (No ${100 - fc.bttsYes}%)`);
    }
    if (fc.scoreline) out.push(`Most likely scoreline from the goals markets: ${fc.scoreline}`);
  }

  out.push(`Markets agree with each other ${fc.confidence}%.`);
  return out.slice(0, 4);
}

/** Markets that cannot coexist on the same match inside one accumulator. */
const MUTUALLY_EXCLUSIVE: SelectionMarketId[][] = [
  ["HOME_WIN", "DRAW"],
  ["HOME_WIN", "AWAY_WIN"],
  ["DRAW", "AWAY_WIN"],
  ["OVER_2_5", "UNDER_2_5"],
  ["BTTS_YES", "BTTS_NO"],
];

/** Kick-off label that reads the same on server and client: Nigerian time, 24 h. */
function kickoffLabelNg(iso: string): string {
  try {
    return new Intl.DateTimeFormat("en-GB", {
      timeZone: "Africa/Lagos",
      weekday: "short",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(Date.parse(iso));
  } catch {
    return iso;
  }
}

export function analyseSelection(
  input: SlipSelectionInput
): SlipSelectionAnalysis | null {
  const fixture = findFixture(input.matchId);
  if (!fixture) return null;
  const priceable = toPriceable(fixture);
  if (!priceable) return null;

  const priced = priceSelection(priceable, input.market);
  if (!priced) return null;

  const confidencePercent = round(priced.normalizedPercent, 1);

  return {
    // The leg's own key — a SportyBet id or a canonical id — so the slip UI can
    // find and remove it.
    matchId: input.matchId,
    matchTitle: `${fixture.home.name} vs ${fixture.away.name}`,
    leagueId: fixture.league.id,
    leagueName: fixture.league.name,
    kickoff: kickoffLabelNg(fixture.kickoff),
    venue: fixture.venue ?? "",
    homeTeam: fixture.home.name,
    awayTeam: fixture.away.name,
    homeCode: fixture.home.abbr,
    awayCode: fixture.away.abbr,
    market: input.market,
    marketLabel: MARKET_BY_ID[input.market]?.label ?? input.market,
    odds: priced.odds,
    isDerivedOdds: false,
    modelPercent: priced.modelPercent,
    normalizedPercent: priced.normalizedPercent,
    fairOdds: priced.fairOdds,
    edgePercent: priced.edgePercent,
    hasValue: priced.hasValue,
    confidencePercent,
    confidenceLabel: confidenceLabelFor(confidencePercent),
    riskBand: selectionRiskBand(confidencePercent),
    insights: buildInsights(fixture, input.market),
    recommendedPick: fixture.forecast?.verdict ?? "",
  };
}

/**
 * Analyse a whole slip: dedupe, detect conflicts, price everything, compute
 * combined odds/probability/risk and produce a readable summary.
 */
export function analyseSlip(
  inputs: SlipSelectionInput[],
  stake = 100
): SlipAnalysis {
  const selections: SlipSelectionAnalysis[] = [];
  const conflicts: string[] = [];
  const warnings: string[] = [];
  const seenMatches = new Set<string>();
  const byMatch = new Map<string, SelectionMarketId[]>();

  // 1. Resolve valid selections, dropping duplicates and unavailable markets.
  for (const input of inputs) {
    const analysis = analyseSelection(input);
    if (!analysis) continue;

    const existingMarkets = byMatch.get(analysis.matchId) ?? [];
    if (existingMarkets.includes(analysis.market)) continue; // duplicate — silently ignore

    if (existingMarkets.length > 0) {
      const conflict = MUTUALLY_EXCLUSIVE.some(
        (pair) =>
          pair.includes(analysis.market) && pair.some((m) => existingMarkets.includes(m))
      );
      if (conflict) {
        conflicts.push(
          `${analysis.matchTitle}: cannot combine ${existingMarkets
            .map((m) => MARKET_BY_ID[m].label)
            .join(" + ")} with ${analysis.marketLabel} in one slip.`
        );
        continue;
      }
      // Two non-conflicting markets on the same match are also disallowed in a
      // standard accumulator (correlated legs), so flag rather than stack odds.
      conflicts.push(
        `${analysis.matchTitle} already has a selection — one pick per match keeps the accumulator valid.`
      );
      continue;
    }

    byMatch.set(analysis.matchId, [analysis.market]);
    seenMatches.add(analysis.matchId);
    selections.push(analysis);
  }

  // 2. Aggregate maths.
  const oddsList = selections.map((s) => s.odds);
  const totalOdds = combinedOdds(oddsList);
  const probability = combinedProbability(
    selections.map((s) => s.confidencePercent)
  );
  const riskBand = riskBandFromProbability(probability);
  const averageEdge = selections.length
    ? round(selections.reduce((sum, s) => sum + s.edgePercent, 0) / selections.length, 1)
    : 0;
  const averageConfidence = selections.length
    ? round(selections.reduce((sum, s) => sum + s.confidencePercent, 0) / selections.length, 1)
    : 0;
  const valuePickCount = selections.filter((s) => s.hasValue).length;
  const derivedOddsCount = selections.filter((s) => s.isDerivedOdds).length;
  const safeStake = Number.isFinite(stake) && stake > 0 ? round(stake, 2) : 0;

  // 3. Soft warnings — guidance, never blocking.
  if (selections.length === 1) {
    warnings.push("A single pick is not an accumulator — add more matches to build a slip.");
  }
  if (selections.length > 8) {
    warnings.push(
      `${selections.length} picks: at these prices the slip is unlikely to land. Consider trimming to 3–5.`
    );
  }
  if (selections.length >= 2 && probability < 5) {
    warnings.push(
      `Estimated hit chance is only ${probability}% — the combined odds look attractive but the slip is a long shot.`
    );
  }
  if (averageEdge < 0 && selections.length > 0) {
    warnings.push(
      "Prices include the bookmaker's margin, so the expected return is slightly below the stake on any slip."
    );
  }

  // 4. Summary text.
  let summary: string;
  if (selections.length === 0) {
    summary =
      "No selections yet. Add matches from Fixtures or a match's Odds tab to build your booking slip.";
  } else if (selections.length === 1) {
    summary = `1 selection at ${formatOdds(totalOdds)}. Estimated hit chance ${probability}%. Add at least one more pick to make it an accumulator.`;
  } else {
    summary = `${selections.length} selections combined at ${formatOdds(totalOdds)}. With the bookmaker's margin removed, the estimated hit chance is ${probability}% (${riskBand.toLowerCase()} risk), averaging ${averageConfidence}% per leg. That is an estimate from live prices, not a guarantee.`;
  }

  return {
    selections,
    selectionCount: selections.length,
    totalOdds,
    combinedProbability: probability,
    riskBand,
    averageEdge,
    valuePickCount,
    derivedOddsCount,
    averageConfidence,
    stake: safeStake,
    potentialReturn: potentialReturn(safeStake, totalOdds),
    potentialProfit: potentialProfit(safeStake, totalOdds),
    conflicts,
    warnings,
    summary,
    hasEstimatedData: true,
  };
}
