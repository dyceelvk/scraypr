/**
 * The registry of real fixtures the pricing/analysis code looks matches up in.
 *
 * Slip analysis is isomorphic (the client previews, the server re-checks), so it
 * cannot fetch. Whoever holds fresh fixtures — the client provider, or a server
 * route after loading the board — registers them here first. A match can be
 * found by its canonical id, its SportyBet id, or its ESPN id, so a leg added
 * from the Fixtures screen and one added from the AI picks resolve to the same
 * game.
 */

import type { Fixture } from "./football/types";
import type { PriceableMatch } from "./booking-slip";

const byKey = new Map<string, Fixture>();

export function registerFixtures(list: Fixture[]): void {
  for (const f of list) {
    byKey.set(f.id, f);
    if (f.sportyId) byKey.set(f.sportyId, f);
    if (f.espnId) byKey.set(`e${f.espnId}`, f);
  }
  // Keep memory bounded on a long-lived server instance.
  if (byKey.size > 6000) {
    const keep = new Set(list.flatMap((f) => [f.id, f.sportyId ?? "", f.espnId ? `e${f.espnId}` : ""]));
    for (const k of byKey.keys()) if (!keep.has(k)) byKey.delete(k);
  }
}

export function findFixture(id: string): Fixture | undefined {
  return byKey.get(id);
}

/** Leg ids that can be priced: ESPN ids and SportyBet ids. Anything else is a stale pre-launch id. */
export const VALID_MATCH_ID = /^(e\d{3,12}|sr:match:\d{3,12})$/;

const str = (n: number | null | undefined) => (typeof n === "number" ? String(n) : "");

/** A fixture as the slip pricing code sees it. `null` when the match has no bookmaker prices. */
export function toPriceable(f: Fixture): PriceableMatch | null {
  if (!f.prices || !f.forecast) return null;
  return {
    id: f.id,
    homeTeam: f.home.name,
    awayTeam: f.away.name,
    homeWinProb: f.forecast.home,
    drawProb: f.forecast.draw,
    awayWinProb: f.forecast.away,
    stats: { over25Prob: f.forecast.over25 ?? 0, bttsProb: f.forecast.bttsYes ?? 0 },
    odds: {
      homeDecimal: str(f.prices.home),
      drawDecimal: str(f.prices.draw),
      awayDecimal: str(f.prices.away),
      over25Decimal: str(f.prices.over25),
      bttsYesDecimal: str(f.prices.bttsYes),
      under25Decimal: str(f.prices.under25),
      bttsNoDecimal: str(f.prices.bttsNo),
    },
  };
}
