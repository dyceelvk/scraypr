import { NextResponse } from "next/server";
import { getLiveMatches } from "@/lib/sportybet";
import { buildBoard } from "@/lib/prediction-engine";
import { briefBoard } from "@/lib/ai-briefing";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/predict/briefing
 *
 * The language-model half of the analysis. Split from /api/predict so the codes
 * appear instantly instead of waiting on the model. Always 200 — on failure the
 * engine template stands in and `source` says so.
 */
export async function GET() {
  try {
    const matches = await getLiveMatches();
    const board = buildBoard(matches);
    const briefing = await briefBoard(board);
    return NextResponse.json({ status: "ok", briefing });
  } catch (error) {
    return NextResponse.json({
      status: "ok",
      briefing: {
        source: "template",
        provider: null,
        headline: "Analysis unavailable",
        analysis:
          error instanceof Error
            ? error.message
            : "The AI commentary is temporarily unavailable.",
        codeNotes: {},
        warnings: [],
      },
    });
  }
}
