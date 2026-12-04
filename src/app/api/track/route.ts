import { NextRequest, NextResponse } from "next/server";
import { factsFromHeaders, recordEvent, recordVisit } from "@/lib/analytics";
import { getSession } from "@/lib/session";

/**
 * POST /api/track — the single ingest point for visits, heartbeats and events.
 *
 * Called by the app shell: once on open, every 60 s while the tab is visible
 * (that is what "online now" reads), and on named actions (code generated, slip
 * saved, pick locked…). Disclosed in /privacy; a Do-Not-Track visitor is counted
 * in aggregate only.
 *
 * Fire-and-forget on the client: never blocks a screen, never throws to the user.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json().catch(() => ({}))) as {
      visit?: boolean;
      event?: string;
      detail?: string;
      path?: string;
      anonId?: string;
      dnt?: boolean;
    };
    const session = await getSession().catch(() => null);
    const userId = session?.userId ?? null;
    const facts = factsFromHeaders(req.headers);

    if (body.visit !== false) {
      await recordVisit({ userId, anonId: body.anonId ?? null, facts, dnt: body.dnt === true });
    }
    if (body.event) {
      await recordEvent({
        userId,
        anonId: body.anonId ?? null,
        kind: body.event,
        detail: body.detail ?? null,
        path: body.path ?? null,
        country: facts.country,
      });
    }
    return NextResponse.json({ status: "ok" });
  } catch (error) {
    // Telemetry must never break a user action.
    console.error("track failed:", error instanceof Error ? error.message : error);
    return NextResponse.json({ status: "ok" });
  }
}
