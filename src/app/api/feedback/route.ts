import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { recentFeedback, recordFeedback } from "@/lib/contributions";

/**
 * POST /api/feedback — one answer to the "how is it going?" card: how long they
 * had been in the app, which face they tapped, and whatever they typed.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const session = await getSession().catch(() => null);
    const userId = session?.userId ?? null;

    // At most one answer a month per account: a second tab must not spam it.
    if (userId && (await recentFeedback(userId, 1))) {
      return NextResponse.json({ status: "ok", duplicate: true });
    }

    const seconds = Math.max(0, Math.min(86_400, Number(body?.seconds) || 0));
    const reaction = body?.reaction ? String(body.reaction).slice(0, 16) : null;
    const message = body?.message ? String(body.message).slice(0, 2000) : null;

    if (!reaction && !message) {
      return NextResponse.json({ status: "error", message: "Nothing to record." }, { status: 400 });
    }

    await recordFeedback({ userId, secondsUsed: seconds, reaction, message });
    return NextResponse.json({ status: "ok" });
  } catch (error) {
    console.error("feedback POST failed:", error instanceof Error ? error.message : error);
    return NextResponse.json({ status: "error", message: "Could not record that." }, { status: 500 });
  }
}
