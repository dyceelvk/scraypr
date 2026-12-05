import { NextResponse } from "next/server";
import { getSupportSettings, publicSupport } from "@/lib/support";

/**
 * GET /api/support — the support card's live contents.
 *
 * Public on purpose: a signed-out visitor may open it too. It only ever returns
 * the channels an admin has filled in and switched on.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const settings = await getSupportSettings();
  return NextResponse.json(
    { status: "ok", support: publicSupport(settings) },
    { headers: { "cache-control": "no-store" } }
  );
}
