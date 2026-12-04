/**
 * Turning a real fixture into a bookable slip selection.
 *
 * A selection is only bookable when the match is on the SportyBet board AND that
 * market has a real price. The ids below (market / outcome / specifier) are the
 * ones SportyBet's own API uses — the same constants the booking code is made
 * from — so the price on screen is the price that gets booked.
 */

import { MARKET_MAP } from "../market-ids";
import { MARKET_BY_ID, type SelectionMarketId } from "../booking-slip";
import { dayLabel, kickoffTime } from "./client";
import type { Fixture, FixturePrices } from "./types";

/** Mirrors the shape the slip store keeps for live legs (see use-booking-slip). */
export interface BookableLeg {
  eventId: string;
  marketId: string;
  specifier: string | null;
  outcomeId: string;
  homeTeam: string;
  awayTeam: string;
  leagueName: string;
  kickoffLabel: string;
  odds: number;
  marketLabel: string;
}

const PRICE_KEY: Record<SelectionMarketId, keyof FixturePrices> = {
  HOME_WIN: "home",
  DRAW: "draw",
  AWAY_WIN: "away",
  OVER_2_5: "over25",
  UNDER_2_5: "under25",
  BTTS_YES: "bttsYes",
  BTTS_NO: "bttsNo",
};

export function priceFor(f: Fixture, market: SelectionMarketId): number | null {
  const v = f.prices?.[PRICE_KEY[market]];
  return typeof v === "number" && v > 1 ? v : null;
}

export function bookableLeg(f: Fixture, market: SelectionMarketId): BookableLeg | null {
  if (!f.bookable || !f.sportyId) return null;
  const odds = priceFor(f, market);
  const ids = MARKET_MAP[market];
  if (odds === null || !ids) return null;
  return {
    eventId: f.sportyId,
    marketId: ids.marketId,
    specifier: ids.specifier,
    outcomeId: ids.outcomeId,
    homeTeam: f.home.name,
    awayTeam: f.away.name,
    leagueName: f.league.name,
    kickoffLabel: `${dayLabel(f.kickoff)} ${kickoffTime(f.kickoff)}`,
    odds,
    marketLabel: MARKET_BY_ID[market].label,
  };
}

/** The 1X2 outcome the market rates highest — what the card's "Add to slip" puts on the slip. */
export function topOutcome(f: Fixture): SelectionMarketId | null {
  const fc = f.forecast;
  if (!fc) return null;
  if (fc.home >= fc.draw && fc.home >= fc.away) return "HOME_WIN";
  return fc.away >= fc.draw ? "AWAY_WIN" : "DRAW";
}
