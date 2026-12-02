import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { claimWin, readAccount, recordBetPlayed } from "@/lib/rewards";
import { verifyBookingCode } from "@/lib/code-verifier";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * /api/rewards/claim
 *
 *   POST { action: "claim", code }   → verify a winning code on SportyBet and,
 *                                      if it genuinely won, credit 150 points
 *   POST { action: "played", code }  → count a stake as a bet played (no points)
 *   GET  ?code=XXXX                 → verify without claiming
 *
 * The verdict always comes from SportyBet's own record of the code, matched
 * against the legs we issued. Nothing is awarded on a user's word.
 */
export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ status: "error", message: "Sign in first." }, { status: 401 });
  }

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ status: "error", message: "Invalid request." }, { status: 400 });
  }

  const code = String(body.code ?? "").trim().toUpperCase();
  const action = String(body.action ?? "claim");

  if (!code) {
    return NextResponse.json(
      { status: "error", message: "Enter the booking code you played." },
      { status: 400 }
    );
  }

  if (action === "played") {
    await recordBetPlayed(session.userId, code);
    return NextResponse.json({
      status: "ok",
      message: "Logged as a bet played. Claims are verified automatically once the code settles.",
      account: await readAccount(session.userId),
    });
  }

  const result = await claimWin(session.userId, code, async (c) => {
    const v = await verifyBookingCode(c);
    return {
      reachable: v.reachable,
      legs: v.legs.map((l) => ({
        eventId: l.eventId,
        marketId: l.marketId,
        outcomeId: l.outcomeId,
      })),
      allFinished: v.allFinished,
      allWon: v.allWon,
      detail: v.detail,
    };
  });

  return NextResponse.json({
    status: result.ok ? "ok" : "check",
    verdict: result.verdict,
    message: result.message,
    pointsAwarded: result.pointsAwarded,
    legsTotal: result.legsTotal ?? 0,
    legsWon: result.legsWon ?? 0,
    account: await readAccount(session.userId),
  });
}

export async function GET(req: NextRequest) {
  const code = new URL(req.url).searchParams.get("code") ?? "";
  if (!code) {
    return NextResponse.json(
      { status: "error", message: "Add ?code=YOURCODE to check a slip." },
      { status: 400 }
    );
  }
  const verification = await verifyBookingCode(code);
  return NextResponse.json({ status: "ok", verification });
}
