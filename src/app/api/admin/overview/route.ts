import { NextRequest, NextResponse } from "next/server";
import { isAdmin } from "@/lib/admin";
import { getOverview, listEvents, listUsers, purgeExpiredIps, retentionDays } from "@/lib/analytics";

/**
 * GET /api/admin/overview — everything the admin board shows.
 *
 * Two ways in:
 *   • an admin session (ADMIN_EMAILS / is_admin in the database), or
 *   • `Authorization: Bearer $ADMIN_API_TOKEN` — so the RielOS console at
 *     rielincos.com can read the same numbers without duplicating this logic.
 * Nothing here is reachable from the app's navigation.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function authorised(req: NextRequest): Promise<boolean> {
  const token = process.env.ADMIN_API_TOKEN;
  const header = req.headers.get("authorization") ?? "";
  if (token && header === `Bearer ${token}`) return true;
  return isAdmin();
}

export async function GET(req: NextRequest) {
  if (!(await authorised(req))) {
    return NextResponse.json({ status: "error", message: "Not authorised." }, { status: 401 });
  }
  try {
    const [overview, users, events] = await Promise.all([getOverview(), listUsers(200), listEvents(100)]);
    if (req.nextUrl.searchParams.get("purge") === "1") {
      const purged = await purgeExpiredIps();
      return NextResponse.json({ status: "ok", overview, users, events, purged, retentionDays: retentionDays() });
    }
    return NextResponse.json({ status: "ok", overview, users, events, retentionDays: retentionDays() });
  } catch (error) {
    console.error("admin overview failed:", error instanceof Error ? error.message : error);
    return NextResponse.json({ status: "error", message: "Could not load the admin data." }, { status: 500 });
  }
}
