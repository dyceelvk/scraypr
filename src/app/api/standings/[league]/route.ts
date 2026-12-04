import { NextRequest, NextResponse } from "next/server";
import { getStandings } from "@/lib/football/standings";

/** GET /api/standings/<league-id> — e.g. /api/standings/premier-league */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ league: string }> }) {
  const { league } = await params;
  if (!/^[a-z0-9-]{2,40}$/.test(league)) {
    return NextResponse.json({ ok: false, error: "Unknown league." }, { status: 400 });
  }
  try {
    const table = await getStandings(league);
    if (!table || !table.ok) {
      return NextResponse.json(
        { ok: false, error: "No league table for that competition." },
        { status: 404, headers: { "Cache-Control": "public, s-maxage=300" } }
      );
    }
    return NextResponse.json(table, {
      headers: { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=900" },
    });
  } catch (error) {
    console.error("standings failed:", league, error instanceof Error ? error.message : error);
    return NextResponse.json(
      { ok: false, error: "The league table is temporarily unavailable." },
      { status: 502, headers: { "Cache-Control": "no-store" } }
    );
  }
}
