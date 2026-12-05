import { NextRequest, NextResponse } from "next/server";
import { isAdmin } from "@/lib/admin";
import { getSession } from "@/lib/session";
import { contributionsForAdmin, decideContribution, feedbackSummary } from "@/lib/contributions";

/**
 * GET  /api/admin/contributions — every declared contribution, newest pending
 *      first, with the SCR code and the account behind it. Also the survey
 *      answers, because they belong on the same board.
 * POST /api/admin/contributions — { id, decision: "confirm" | "reject" | "undo" }.
 *
 * Same two ways in as the rest of the admin surface: an admin session, or
 * `Authorization: Bearer $ADMIN_API_TOKEN` for the RielOS console.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function authorised(req: NextRequest): Promise<boolean> {
  const token = process.env.ADMIN_API_TOKEN;
  if (token && req.headers.get("authorization") === `Bearer ${token}`) return true;
  return isAdmin();
}

export async function GET(req: NextRequest) {
  if (!(await authorised(req))) {
    return NextResponse.json({ status: "error", message: "Not authorised." }, { status: 401 });
  }
  try {
    const [contributions, feedback] = await Promise.all([contributionsForAdmin(), feedbackSummary()]);
    return NextResponse.json({ status: "ok", contributions, feedback });
  } catch (error) {
    console.error("admin contributions GET failed:", error instanceof Error ? error.message : error);
    return NextResponse.json({ status: "error", message: "Could not load contributions." }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  if (!(await authorised(req))) {
    return NextResponse.json({ status: "error", message: "Not authorised." }, { status: 401 });
  }
  try {
    const body = await req.json();
    const id = Number(body?.id);
    const decision = String(body?.decision ?? "");
    if (!Number.isFinite(id) || !["confirm", "reject", "undo"].includes(decision)) {
      return NextResponse.json({ status: "error", message: "Bad request." }, { status: 400 });
    }
    const session = await getSession().catch(() => null);
    const reviewer = session ? `user ${session.userId}` : "admin token";
    const ok = await decideContribution({ id, decision: decision as "confirm" | "reject" | "undo", reviewer });
    if (!ok) return NextResponse.json({ status: "error", message: "No such contribution." }, { status: 404 });
    return NextResponse.json({ status: "ok", contributions: await contributionsForAdmin() });
  } catch (error) {
    console.error("admin contributions POST failed:", error instanceof Error ? error.message : error);
    return NextResponse.json({ status: "error", message: "Could not update that." }, { status: 500 });
  }
}
