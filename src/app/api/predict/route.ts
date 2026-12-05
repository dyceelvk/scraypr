import { NextResponse } from "next/server";
import { getLiveMatches } from "@/lib/sportybet";
import { buildBoard } from "@/lib/prediction-engine";
import { briefBoard, aiProvidersAvailable } from "@/lib/ai-briefing";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/predict
 *
 * Runs the Sportykit AI prediction engine over the live SportyBet feed and returns
 * ranked legs, ready-built codes and per-fixture forecasts.
 *
 * `?refresh=1` bypasses the 60s upstream cache.
 *
 * The response is ALWAYS 200. When the feed is unreachable we return
 * `source: "unavailable"` with a plain-language reason so the UI can say so
 * honestly instead of showing stale or invented numbers.
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const force = url.searchParams.get("refresh") === "1";

  try {
    const matches = await getLiveMatches(force);
    if (matches.length === 0) {
      return NextResponse.json({
        status: "ok",
        source: "unavailable",
        reason: "The live odds feed returned no fixtures right now.",
      });
    }

    const board = buildBoard(matches);

    // The language model is SLOW (up to ~12s). It must never block the codes —
    // the user gets the engine output immediately and the commentary streams in
    // after. `?briefing=1` asks for both in one round trip.
    const wantBriefing = url.searchParams.get("briefing") === "1";
    const briefing = wantBriefing ? await briefBoard(board) : null;

    return NextResponse.json({
      status: "ok",
      source: "live",
      bookmaker: "SportyBet",
      generatedAt: board.generatedAt,
      fixturesAnalysed: board.fixturesAnalysed,
      marketsRead: board.marketsRead,
      briefing,
      aiConfigured: aiProvidersAvailable().length > 0,
      codes: board.codes,
      safest: board.safest,
      value: board.value,
      forecast: board.forecast,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "The live odds feed is unavailable.";
    return NextResponse.json({
      status: "ok",
      source: "unavailable",
      reason: message,
    });
  }
}
