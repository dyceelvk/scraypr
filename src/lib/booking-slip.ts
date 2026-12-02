/**
 * Scraypr Booking Slip — shared odds & probability helpers.
 *
 * This module is deliberately dependency-free and isomorphic so the exact same
 * arithmetic runs on the client (instant feedback while building a slip) and on
 * the server (authoritative validation + persistence). Never duplicate the maths
 * in a component.
 *
 * All prices are DECIMAL odds expressed as numbers (1.62, 4.10, ...). Stored
 * odds in the app's match data are strings, so always pass through `toOdds()`.
 */

export type SelectionMarketId =
  | "HOME_WIN"
  | "DRAW"
  | "AWAY_WIN"
  | "OVER_2_5"
  | "UNDER_2_5"
  | "BTTS_YES"
  | "BTTS_NO";

export type RiskBand = "Low" | "Moderate" | "Elevated" | "High" | "Very High";

export interface MarketDefinition {
  id: SelectionMarketId;
  /** Full label used in summaries, shared text and saved slips. */
  label: string;
  /** Compact 1X2-style label for tight mobile buttons. */
  short: string;
  group: "1X2" | "Goals" | "Both Teams";
}

export const SELECTION_MARKETS: MarketDefinition[] = [
  { id: "HOME_WIN", label: "Home Win", short: "1", group: "1X2" },
  { id: "DRAW", label: "Draw", short: "X", group: "1X2" },
  { id: "AWAY_WIN", label: "Away Win", short: "2", group: "1X2" },
  { id: "OVER_2_5", label: "Over 2.5 Goals", short: "O2.5", group: "Goals" },
  { id: "UNDER_2_5", label: "Under 2.5 Goals", short: "U2.5", group: "Goals" },
  { id: "BTTS_YES", label: "Both Teams To Score — Yes", short: "BTTS Y", group: "Both Teams" },
  { id: "BTTS_NO", label: "Both Teams To Score — No", short: "BTTS N", group: "Both Teams" },
];

export const MARKET_BY_ID: Record<SelectionMarketId, MarketDefinition> =
  SELECTION_MARKETS.reduce((acc, m) => {
    acc[m.id] = m;
    return acc;
  }, {} as Record<SelectionMarketId, MarketDefinition>);

/**
 * The subset of `MatchData` the pricing engine needs. Keeping this structural
 * (rather than importing the full MatchData type) lets both client and server
 * price a selection from either the real match object or a persisted snapshot.
 */
export interface PriceableMatch {
  id: string;
  homeTeam: string;
  awayTeam: string;
  homeWinProb: number;
  drawProb: number;
  awayWinProb: number;
  stats: { over25Prob: number; bttsProb: number };
  odds: {
    homeDecimal: string;
    drawDecimal: string;
    awayDecimal: string;
    over25Decimal: string;
    bttsYesDecimal: string;
  };
}

export interface PricedSelection {
  market: SelectionMarketId;
  marketLabel: string;
  /** Decimal odds as a number, rounded to 2 dp. */
  odds: number;
  /** Model probability for this outcome, 0-100. */
  modelPercent: number;
  /** `modelPercent` normalised across the outcomes Scraypr prices. */
  normalizedPercent: number;
  /** Model implied fair price = 100 / probability. */
  fairOdds: number;
  /** Percentage difference between the offered price and the fair price. */
  edgePercent: number;
  /** Whether the offered price beats the model's fair price. */
  hasValue: boolean;
}

/** Round to a fixed number of decimals without float drift (e.g. 1.005 -> 1.01). */
export function round(value: number, decimals = 2): number {
  const factor = 10 ** decimals;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

/** Parse a decimal-odds string ("4.10") into a usable number, guarding junk. */
export function toOdds(value: string | number | null | undefined): number {
  const parsed = typeof value === "number" ? value : parseFloat(String(value ?? ""));
  if (!Number.isFinite(parsed) || parsed <= 1) return 0;
  return round(parsed, 2);
}

/**
 * Offers for every market Scraypr can price for a match.
 *
 * IMPORTANT: the existing match data only carries prices for the 4 outcomes the
 * model was benchmarked on (1, X, 2, Over 2.5, BTTS Yes). The complementary
 * outcomes (Under 2.5, BTTS No) have no stored price, so we DERIVE them from the
 * model probability with a bookmaker-standard margin. Derived prices are flagged
 * with `isDerived` so the UI can label them as model-estimated rather than
 * sourced, exactly as required (no fabricated "verified" odds).
 */
export function marketOffersForMatch(
  match: PriceableMatch
): {
  market: SelectionMarketId;
  label: string;
  short: string;
  odds: number;
  modelPercent: number;
  isDerived: boolean;
  available: boolean;
}[] {
  const overProb = clampPercent(match.stats?.over25Prob);
  const bttsProb = clampPercent(match.stats?.bttsProb);

  const stored: Record<string, { price: number; prob: number }> = {
    HOME_WIN: { price: toOdds(match.odds?.homeDecimal), prob: clampPercent(match.homeWinProb) },
    DRAW: { price: toOdds(match.odds?.drawDecimal), prob: clampPercent(match.drawProb) },
    AWAY_WIN: { price: toOdds(match.odds?.awayDecimal), prob: clampPercent(match.awayWinProb) },
    OVER_2_5: { price: toOdds(match.odds?.over25Decimal), prob: overProb },
    BTTS_YES: { price: toOdds(match.odds?.bttsYesDecimal), prob: bttsProb },
  };

  return SELECTION_MARKETS.map((def) => {
    if (stored[def.id]) {
      const { price, prob } = stored[def.id];
      return {
        market: def.id,
        label: def.label,
        short: def.short,
        odds: price,
        modelPercent: prob,
        isDerived: false,
        available: price > 1 && prob > 0,
      };
    }

    // Complementary outcome: derive a price from the model probability.
    const complementProb =
      def.id === "UNDER_2_5" ? 100 - overProb : 100 - bttsProb;
    const prob = clampPercent(complementProb);
    const derived = derivePriceFromProbability(prob);
    return {
      market: def.id,
      label: def.label,
      short: def.short,
      odds: derived,
      modelPercent: prob,
      isDerived: true,
      available: derived > 1 && prob > 0,
    };
  });
}

/**
 * Turn a model probability into a decimal price with a standard margin applied,
 * mirroring how a sportsbook converts a fair probability into an offered price.
 */
export function derivePriceFromProbability(probability: number): number {
  const prob = clampPercent(probability);
  if (prob <= 0) return 0;
  const fair = 100 / prob;
  return round(fair * (1 - BOOKMAKER_MARGIN), 2);
}

/** House margin applied to derived prices, expressed as a fraction of the fair price. */
export const BOOKMAKER_MARGIN = 0.05;

function clampPercent(value: number | null | undefined): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return 0;
  return Math.min(100, Math.max(0, value));
}

/**
 * Price one specific selection for one match. Returns `null` when the market is
 * unavailable for that match (rather than inventing a number).
 */
export function priceSelection(
  match: PriceableMatch,
  market: SelectionMarketId
): PricedSelection | null {
  const offer = marketOffersForMatch(match).find((o) => o.market === market);
  if (!offer || !offer.available) return null;

  // Normalise WITHIN the selection's own market group (1X2, Goals, BTTS), never
  // across all seven markets. Draining a 65% home-win probability into a 21.7%
  // figure just because six other markets exist would contradict the 65% the app
  // shows on the Home card and Match Details screen.
  const group = MARKET_BY_ID[market]?.group;
  const siblingsInGroup = marketOffersForMatch(match).filter(
    (o) => MARKET_BY_ID[o.market]?.group === group
  );
  const normalised = normaliseProbabilities(siblingsInGroup);
  const normalizedPercent = normalised[market] ?? offer.modelPercent;

  const fairOdds = offer.modelPercent > 0 ? round(100 / offer.modelPercent, 2) : 0;
  const edgePercent =
    fairOdds > 0 && offer.odds > 0
      ? round(((offer.odds - fairOdds) / fairOdds) * 100, 1)
      : 0;

  return {
    market,
    marketLabel: MARKET_BY_ID[market].label,
    odds: offer.odds,
    modelPercent: offer.modelPercent,
    normalizedPercent,
    fairOdds,
    edgePercent,
    hasValue: edgePercent > 0,
  };
}

/**
 * Remove the model's overround so the probabilities across all priced outcomes
 * sum to 100. Scraypr's stored probabilities are rounded display values that can
 * total slightly above/below 100; normalising keeps "combined probability" honest.
 */
export function normaliseProbabilities(
  offers: { market: SelectionMarketId; modelPercent: number }[]
): Record<string, number> {
  const total = offers.reduce((sum, o) => sum + o.modelPercent, 0);
  const out: Record<string, number> = {};
  if (total <= 0) {
    offers.forEach((o) => {
      out[o.market] = 0;
    });
    return out;
  }
  offers.forEach((o) => {
    out[o.market] = round((o.modelPercent / total) * 100, 1);
  });
  return out;
}

/** Multiply decimal odds together — the standard accumulator calculation. */
export function combinedOdds(oddsList: number[]): number {
  if (oddsList.length === 0) return 0;
  // A leg priced at (or below) 1.00 is not a valid selection; treating it as 1
  // would silently let an invalid leg ride along at no cost, so the whole slip
  // is treated as invalid instead of quietly dropping the leg.
  if (oddsList.some((o) => !Number.isFinite(o) || o <= 1)) return 0;
  return round(
    oddsList.reduce((acc, o) => acc * o, 1),
    2
  );
}

/** Stake x combined odds. Returns 0 for an incomplete slip. */
export function potentialReturn(stake: number, totalOdds: number): number {
  if (!Number.isFinite(stake) || stake <= 0 || totalOdds <= 1) return 0;
  return round(stake * totalOdds, 2);
}

export function potentialProfit(stake: number, totalOdds: number): number {
  const ret = potentialReturn(stake, totalOdds);
  return ret > 0 ? round(ret - stake, 2) : 0;
}

/**
 * Combined probability that every selection lands, assuming independence
 * (the standard accumulator assumption). Reported to the UI as an ESTIMATE.
 */
export function combinedProbability(probabilities: number[]): number {
  if (probabilities.length === 0) return 0;
  const product = probabilities.reduce((acc, p) => acc * (p / 100), 1);
  return round(product * 100, 2);
}

/** Map a combined probability onto a human risk band. */
export function riskBandFromProbability(probability: number): RiskBand {
  if (probability >= 45) return "Low";
  if (probability >= 25) return "Moderate";
  if (probability >= 12) return "Elevated";
  if (probability >= 5) return "High";
  return "Very High";
}

/** Per-selection risk relative to the rest of the slip. */
export function selectionRiskBand(probability: number): RiskBand {
  if (probability >= 60) return "Low";
  if (probability >= 45) return "Moderate";
  if (probability >= 30) return "Elevated";
  if (probability >= 18) return "High";
  return "Very High";
}

/** Tailwind classes for each risk band, so colour language stays consistent. */
export function riskBandClasses(band: RiskBand): {
  text: string;
  bg: string;
  border: string;
} {
  switch (band) {
    case "Low":
      return { text: "text-emerald-300", bg: "bg-emerald-500/15", border: "border-emerald-400/40" };
    case "Moderate":
      return { text: "text-cyan-300", bg: "bg-cyan-500/15", border: "border-cyan-400/40" };
    case "Elevated":
      return { text: "text-amber-300", bg: "bg-amber-500/15", border: "border-amber-400/40" };
    case "High":
      return { text: "text-orange-300", bg: "bg-orange-500/15", border: "border-orange-400/40" };
    default:
      return { text: "text-rose-300", bg: "bg-rose-500/15", border: "border-rose-400/40" };
  }
}

/** Format a number as a clean money-style string with thousands separators. */
export function formatAmount(value: number): string {
  if (!Number.isFinite(value)) return "0";
  return value.toLocaleString("en-US", {
    minimumFractionDigits: value % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  });
}

/** Format decimal odds for display ("1.62"), or a dash when unavailable. */
export function formatOdds(value: number): string {
  return value > 1 ? value.toFixed(2) : "—";
}
