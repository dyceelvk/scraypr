import { NextResponse } from "next/server";
import { getLiveSlice } from "@/lib/football/board";

/**
 * GET /api/fixtures/live
 *
 * The light slice the app polls every few seconds: matches in play, matches that
 * just finished, matches about to kick off. Same ids as /api/fixtures, ~3 KB.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const slice = await getLiveSlice();
    if (!slice.ok) {
      return NextResponse.json(
        { ok: false, error: "Live scores are unreachable right now.", sources: slice.sources },
        { status: 503, headers: { "Cache-Control": "no-store" } }
      );
    }
    return NextResponse.json(slice, {
      headers: { "Cache-Control": "public, s-maxage=6, stale-while-revalidate=24" },
    });
  } catch (error) {
    console.error("live slice failed:", error instanceof Error ? error.message : error);
    return NextResponse.json(
      { ok: false, error: "Live scores are temporarily unavailable." },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }
}
