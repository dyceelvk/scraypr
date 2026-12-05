import { NextRequest, NextResponse } from "next/server";
import { isAdmin } from "@/lib/admin";
import { listBotEvents } from "@/lib/bot-guard";

/**
 * GET /api/admin/bot-events — what the guard has seen.
 *
 * Read by the admin board and by `tools/bot_audit.py` (Bearer token), so the
 * audit can run on a schedule without a browser.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const token = process.env.ADMIN_API_TOKEN;
  const authorised = (token && req.headers.get("authorization") === `Bearer ${token}`) || (await isAdmin());
  if (!authorised) {
    return NextResponse.json({ status: "error", message: "Not authorised." }, { status: 401 });
  }
  const limit = Math.min(1000, Number(req.nextUrl.searchParams.get("limit") ?? 200) || 200);
  try {
    const events = await listBotEvents(limit);
    return NextResponse.json({ status: "ok", events }, { headers: { "cache-control": "no-store" } });
  } catch (error) {
    console.error("bot events failed:", error instanceof Error ? error.message : error);
    return NextResponse.json({ status: "error", message: "Could not read events." }, { status: 500 });
  }
}
