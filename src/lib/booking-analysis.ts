/**
 * Scraypr Booking Slip — prediction analysis.
 *
 * Every number produced here is derived from the app's EXISTING analytical
 * benchmark model (`SCRAYPR_MATCHES`: 1X2 probabilities, xG, possession, shots,
 * form, head-to-head and Over 2.5 / BTTS probabilities). Nothing is invented:
 *
 *  - `verified` data = figures the model already published for the match.
 *  - `estimated` data = figures this module computes (combined probability,
 *    slippage of edge, derived complementary prices). The UI labels them.
 *
 * Isomorphic on purpose: the client renders instant feedback with it and the
 * server re-runs the same code to produce the authoritative saved/shared slip.
 */

import { SCRAYPR_MATCHES, MatchData } from "./scraypr-data";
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

function findMatch(matchId: string): MatchData | undefined {
  return SCRAYPR_MATCHES.find((m) => m.id === matchId);
}

function formString(form: ("W" | "D" | "L")[]): string {
  return form.slice(0, 5).join("-");
}

function confidenceLabelFor(percent: number): "Very High" | "High" | "Medium" | "Low" {
  if (percent >= 60) return "Very High";
  if (percent >= 45) return "High";
  if (percent >= 28) return "Medium";
  return "Low";
}

/**
 * Model-backed observations for one selection. These read the same fields the
 * Match Details screen shows, so the slip never contradicts the analysis view.
 */
function buildInsights(match: MatchData, market: SelectionMarketId): string[] {
  const insights: string[] = [];
  const favoursHome = match.homeWinProb > match.awayWinProb;

  if (market === "HOME_WIN" || market === "AWAY_WIN") {
    const isHome = market === "HOME_WIN";
    const form = isHome ? match.form.home : match.form.away;
    const wins = form.filter((r) => r === "W").length;
    insights.push(
      `${isHome ? match.homeTeam : match.awayTeam} form: ${formString(form)} (${wins} win${wins === 1 ? "" : "s"} in last ${form.length})`
    );
    insights.push(
      isHome
        ? `Home win rate at ${match.venue}: ${match.form.homeWinRateAtHome}%`
        : `${match.awayTeam} away win rate: ${match.form.awayWinRateAway}%`
    );
    insights.push(
      isHome
        ? `xG ${match.stats.homeXG} vs ${match.stats.awayXG} • ${match.stats.homePossession}% possession`
        : `xG ${match.stats.awayXG} vs ${match.stats.homeXG} • ${match.stats.awayPossession}% possession`
    );
    if ((isHome && favoursHome) || (!isHome && !favoursHome)) {
      insights.push(`Model backs this side: ${match.confidencePercent}% confidence (${match.confidenceLevel})`);
    } else {
      insights.push(`Counter-model pick — model favours ${favoursHome ? match.homeTeam : match.awayTeam}`);
    }
  }

  if (market === "DRAW") {
    insights.push(
      `Draw priced at ${match.drawProb}% — ${match.h2h.draws} draw${match.h2h.draws === 1 ? "" : "s"} in last ${match.h2h.played} meetings`
    );
    insights.push(
      `Combined goals per game across the fixture: ${(match.stats.homeGoalsPerGame + match.stats.awayGoalsPerGame).toFixed(1)}`
    );
    insights.push("Draws are the lowest-probability 1X2 outcome by model design — treat as a risk pick");
  }

  if (market === "OVER_2_5" || market === "UNDER_2_5") {
    insights.push(
      `Goals expectation: ${match.stats.homeGoalsPerGame} + ${match.stats.awayGoalsPerGame} per game • H2H average ${match.h2h.avgGoals}`
    );
    insights.push(
      `Model Over 2.5 probability: ${match.stats.over25Prob}% (Under implied: ${round(100 - match.stats.over25Prob, 1)}%)`
    );
    insights.push(
      `Shots on target: ${match.stats.homeShotsOnTarget} vs ${match.stats.awayShotsOnTarget}`
    );
  }

  if (market === "BTTS_YES" || market === "BTTS_NO") {
    insights.push(
      `Model BTTS probability: ${match.stats.bttsProb}% (No implied: ${round(100 - match.stats.bttsProb, 1)}%)`
    );
    insights.push(
      `Goals conceded per game: ${match.stats.homeConcededPerGame} vs ${match.stats.awayConcededPerGame}`
    );
    insights.push(
      `xG split: ${match.stats.homeXG} vs ${match.stats.awayXG}`
    );
  }

  return insights.slice(0, 4);
}

/** Markets that cannot coexist on the same match inside one accumulator. */
const MUTUALLY_EXCLUSIVE: SelectionMarketId[][] = [
  ["HOME_WIN", "DRAW"],
  ["HOME_WIN", "AWAY_WIN"],
  ["DRAW", "AWAY_WIN"],
  ["OVER_2_5", "UNDER_2_5"],
  ["BTTS_YES", "BTTS_NO"],
];

export function analyseSelection(
  input: SlipSelectionInput
): SlipSelectionAnalysis | null {
  const match = findMatch(input.matchId);
  if (!match) return null;

  const priced = priceSelection(match, input.market);
  if (!priced) return null;

  const confidencePercent = round(priced.normalizedPercent, 1);

  return {
    matchId: match.id,
    matchTitle: `${match.homeTeam} vs ${match.awayTeam}`,
    leagueId: match.leagueId,
    leagueName: match.leagueName,
    kickoff: match.kickoff,
    venue: match.venue,
    homeTeam: match.homeTeam,
    awayTeam: match.awayTeam,
    homeCode: String(match.homeCode),
    awayCode: String(match.awayCode),
    market: input.market,
    marketLabel: MARKET_BY_ID[input.market]?.label ?? input.market,
    odds: priced.odds,
    isDerivedOdds: isDerivedMarket(input.market),
    modelPercent: priced.modelPercent,
    normalizedPercent: priced.normalizedPercent,
    fairOdds: priced.fairOdds,
    edgePercent: priced.edgePercent,
    hasValue: priced.hasValue,
    confidencePercent,
    confidenceLabel: confidenceLabelFor(confidencePercent),
    riskBand: selectionRiskBand(confidencePercent),
    insights: buildInsights(match, input.market),
    recommendedPick: match.recommendedPick,
  };
}

/** Under 2.5 and BTTS No have no stored price in the model, so they are derived. */
function isDerivedMarket(market: SelectionMarketId): boolean {
  return market === "UNDER_2_5" || market === "BTTS_NO";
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
        `${analysis.matchTitle} already has a selection — one leg per match keeps the accumulator valid.`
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
    warnings.push("A single leg is not an accumulator — add more matches to build a slip.");
  }
  if (selections.length > 8) {
    warnings.push(
      `${selections.length} legs: at these prices the slip is unlikely to land. Consider trimming to 3–5.`
    );
  }
  if (selections.length >= 2 && probability < 5) {
    warnings.push(
      `Estimated hit chance is only ${probability}% — the combined odds look attractive but the slip is a long shot.`
    );
  }
  if (averageEdge < 0 && selections.length > 0) {
    warnings.push(
      "Average model edge is negative — the offered prices sit below the model's fair price."
    );
  }
  if (derivedOddsCount > 0) {
    warnings.push(
      `${derivedOddsCount} selection${derivedOddsCount === 1 ? " uses a" : "s use"} model-estimated price (no stored price exists for that market).`
    );
  }

  // 4. Summary text.
  let summary: string;
  if (selections.length === 0) {
    summary =
      "No selections yet. Add matches from Fixtures or a match's Odds tab to build your booking slip.";
  } else if (selections.length === 1) {
    summary = `1 selection at ${formatOdds(totalOdds)}. Estimated hit chance ${probability}%. Add at least one more leg to make it an accumulator.`;
  } else {
    summary = `${selections.length} selections combined at ${formatOdds(totalOdds)}. Scraypr's model puts the estimated hit chance at ${probability}% (${riskBand.toLowerCase()} risk), averaging ${averageConfidence}% confidence per leg with an average model edge of ${averageEdge > 0 ? "+" : ""}${averageEdge}%.`;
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
