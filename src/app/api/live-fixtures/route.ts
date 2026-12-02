import { NextRequest, NextResponse } from "next/server";
import { getLiveMatches, SportyBetError } from "@/lib/sportybet";

/**
 * Live fixtures + real market prices from SportyBet.
 *
 * Returns `source: "live"` when the upstream feed answered, and `source:
 * "unavailable"` (HTTP 200, with a reason) when it did not — so the client can
 * fall back to the model's reference data and label it honestly rather than
 * showing stale numbers as if they were live.
 */
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const force = req.nextUrl.searchParams.get("refresh") === "1";
  try {
    const matches = await getLiveMatches(force);
    return NextResponse.json({
      status: "ok",
      source: "live",
      bookmaker: "SportyBet",
      count: matches.length,
      fetchedAt: new Date().toISOString(),
      matches,
    });
  } catch (error) {
    const message =
      error instanceof SportyBetError
        ? error.message
        : "Live odds are temporarily unavailable.";
    console.error("Live fixtures unavailable:", message);
    return NextResponse.json({
      status: "ok",
      source: "unavailable",
      bookmaker: "SportyBet",
      count: 0,
      matches: [],
      reason: message,
    });
  }
}
