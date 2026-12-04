import { NextResponse } from "next/server";
import { getBoard } from "@/lib/football/board";

/**
 * GET /api/fixtures
 *
 * The live fixture board: yesterday's results through the next six days, merged
 * from the ESPN schedule/scores feed and SportyBet prices. Identical for every
 * user, so it is served from the CDN for 15 s (then revalidated in the
 * background) — a thousand users cost one upstream fetch, and SportyBet never
 * sees user traffic.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const board = await getBoard();
    if (!board.ok) {
      return NextResponse.json(
        { ok: false, error: "Both fixture feeds are unreachable right now.", sources: board.sources },
        { status: 503, headers: { "Cache-Control": "no-store" } }
      );
    }
    return NextResponse.json(board, {
      headers: { "Cache-Control": "public, s-maxage=15, stale-while-revalidate=45" },
    });
  } catch (error) {
    console.error("fixtures board failed:", error instanceof Error ? error.message : error);
    return NextResponse.json(
      { ok: false, error: "Fixtures are temporarily unavailable." },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }
}
