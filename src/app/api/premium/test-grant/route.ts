import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { db } from "@/db";
import { sql } from "drizzle-orm";
import { PLANS, grantPlan, providerStatus, type PlanId } from "@/lib/premium";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * /api/premium/test-grant — a 7-day trial of any paid plan.
 *
 * Why this exists: nobody can judge a paywall without seeing what is behind it,
 * and there is no way to test a live checkout without spending real money. It is
 * a genuine trial, not a fake payment — it records `provider: 'manual'` and a
 * 7-day period, so it expires on its own and never looks like a settled sale.
 *
 * Guard rails:
 *   • one trial per account (checked against scraypr_subscriptions)
 *   • disabled entirely when TRIALS_DISABLED=1 (flip this before public launch
 *     if you would rather sell first and trial later)
 */
export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ status: "error", message: "Sign in first." }, { status: 401 });
  }
  if (process.env.TRIALS_DISABLED === "1") {
    return NextResponse.json(
      { status: "error", message: "Free trials are switched off. Use card, crypto or points." },
      { status: 403 }
    );
  }

  let body: { plan?: string };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ status: "error", message: "Invalid request." }, { status: 400 });
  }
  const planId = body.plan as PlanId | undefined;
  if (!planId || !(planId in PLANS) || PLANS[planId].priceNgn <= 0) {
    return NextResponse.json({ status: "error", message: "Pick a paid plan." }, { status: 400 });
  }

  // One trial per account, ever.
  const prior = await db.execute<{ n: number }>(sql`
    SELECT COUNT(*)::int AS n FROM scraypr_subscriptions
    WHERE user_id = ${session.userId} AND reference LIKE 'man-%'
  `);
  if ((prior.rows[0]?.n ?? 0) > 0) {
    return NextResponse.json(
      { status: "error", message: "You have already used your free trial." },
      { status: 409 }
    );
  }

  const result = await grantPlan(session.userId, planId, 7, "7-day trial");
  return NextResponse.json({
    status: result.ok ? "ok" : "error",
    plan: planId,
    trialDays: 7,
    message: `${PLANS[planId].name} unlocked for 7 days. No card needed — it expires on its own.`,
    providers: providerStatus(),
  });
}
