import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { ensureUserCode } from "@/lib/social";
import {
  contributionsFor,
  declareContribution,
  isContributor,
  markThanksSeen,
  unthankedContribution,
} from "@/lib/contributions";

/**
 * The person's own side of contributions.
 *
 *   GET    → their SCR code, whether they are a confirmed contributor, and any
 *            confirmed contribution they have not been thanked for yet.
 *   POST   → "I have contributed" (with the code they used, optional note).
 *   PATCH  → they have seen the thank-you.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ status: "error", message: "Not signed in." }, { status: 401 });
  try {
    const [scrCode, mine, contributor, thanks] = await Promise.all([
      ensureUserCode(session.userId),
      contributionsFor(session.userId),
      isContributor(session.userId),
      unthankedContribution(session.userId),
    ]);
    return NextResponse.json(
      {
        status: "ok",
        scrCode,
        contributor,
        contributions: mine,
        thanks: thanks ? { id: thanks.id, scrCode: thanks.scrCode, reviewedAt: thanks.reviewedAt } : null,
      },
      { headers: { "cache-control": "no-store" } }
    );
  } catch (error) {
    console.error("contributions GET failed:", error instanceof Error ? error.message : error);
    return NextResponse.json({ status: "error", message: "Could not load contributions." }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ status: "error", message: "Not signed in." }, { status: 401 });
  try {
    const body = await req.json().catch(() => ({}));
    const scrCode = String(body?.scrCode ?? "").trim() || (await ensureUserCode(session.userId));
    const note = body?.note ? String(body.note).slice(0, 500) : null;
    const contribution = await declareContribution({ userId: session.userId, scrCode, note });
    return NextResponse.json({
      status: "ok",
      contribution,
      message: "Noted. We will check the transfer and confirm it — thank you.",
    });
  } catch (error) {
    console.error("contributions POST failed:", error instanceof Error ? error.message : error);
    return NextResponse.json({ status: "error", message: "Could not record that." }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ status: "error", message: "Not signed in." }, { status: 401 });
  try {
    const body = await req.json().catch(() => ({}));
    const id = Number(body?.id);
    if (!Number.isFinite(id)) {
      return NextResponse.json({ status: "error", message: "Missing contribution." }, { status: 400 });
    }
    const mine = await contributionsFor(session.userId);
    if (!mine.some((c) => c.id === id)) {
      return NextResponse.json({ status: "error", message: "Not yours." }, { status: 403 });
    }
    await markThanksSeen(id);
    return NextResponse.json({ status: "ok" });
  } catch (error) {
    console.error("contributions PATCH failed:", error instanceof Error ? error.message : error);
    return NextResponse.json({ status: "error", message: "Could not update that." }, { status: 500 });
  }
}
