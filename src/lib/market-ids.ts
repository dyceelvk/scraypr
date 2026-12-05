/**
 * Sportykit market id -> SportyBet identifiers.
 * Verified live: 1X2 = market 1 (outcomes 1/2/3); Over/Under 2.5 = market 18
 * with specifier "total=2.5" (12 = Over, 13 = Under); GG/NG = market 29
 * (74 = Yes, 76 = No).
 *
 * Kept in its own dependency-free module so client code can build a bookable leg
 * without bundling the SportyBet server client.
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
