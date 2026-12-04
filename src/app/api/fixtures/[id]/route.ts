import { NextRequest, NextResponse } from "next/server";
import { getFixtureDetail } from "@/lib/football/detail";
import { FootballFeedError } from "@/lib/football/espn";

/**
 * GET /api/fixtures/<id>
 *
 * One match in depth: events, stats, line-ups, form, head-to-head, league
 * position, plus bookmaker prices when the match is on the SportyBet board.
 * `id` is "e<espnId>" or a SportyBet id ("sr:match:…").
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ID = /^(e\d{3,12}|sr:match:\d{3,12})$/;

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id: raw } = await params;
  const id = decodeURIComponent(raw);
  if (!ID.test(id)) {
    return NextResponse.json({ ok: false, error: "Unknown match id." }, { status: 400 });
  }
  try {
    const detail = await getFixtureDetail(id);
    if (!detail) {
      return NextResponse.json(
        { ok: false, error: "That match is no longer on the board." },
        { status: 404, headers: { "Cache-Control": "public, s-maxage=30" } }
      );
    }
    const s = detail.fixture.status;
    const cache =
      s === "live" || s === "halftime"
        ? "public, s-maxage=8, stale-while-revalidate=30"
        : s === "finished"
        ? "public, s-maxage=300, stale-while-revalidate=900"
        : "public, s-maxage=30, stale-while-revalidate=120";
    return NextResponse.json({ ok: true, ...detail }, { headers: { "Cache-Control": cache } });
  } catch (error) {
    if (error instanceof FootballFeedError && (error.status === 404 || error.status === 400)) {
      return NextResponse.json(
        { ok: false, error: "That match isn't available." },
        { status: 404, headers: { "Cache-Control": "public, s-maxage=60" } }
      );
    }
    console.error("fixture detail failed:", id, error instanceof Error ? error.message : error);
    return NextResponse.json(
      { ok: false, error: "Match details are temporarily unavailable." },
      { status: 502, headers: { "Cache-Control": "no-store" } }
    );
  }
}
