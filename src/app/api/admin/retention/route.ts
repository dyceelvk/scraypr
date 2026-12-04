import { NextRequest, NextResponse } from "next/server";
import { isAdmin } from "@/lib/admin";
import { purgeExpiredIps, retentionDays } from "@/lib/analytics";

/** POST /api/admin/retention — delete raw IPs older than the retention window, now. */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const token = process.env.ADMIN_API_TOKEN;
  const authed = (token && req.headers.get("authorization") === `Bearer ${token}`) || (await isAdmin());
  if (!authed) return NextResponse.json({ status: "error", message: "Not authorised." }, { status: 401 });
  const purged = await purgeExpiredIps();
  return NextResponse.json({ status: "ok", purged, retentionDays: retentionDays() });
}
