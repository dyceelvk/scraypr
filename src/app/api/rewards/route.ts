import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import {
  ensureRewardAccount,
  listEvents,
  listPayoutRequests,
  getPayoutAccount,
  savePayoutAccount,
  requestPayout,
  readAccount,
} from "@/lib/rewards";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * /api/rewards
 *   GET                 → account, ledger, payout account, payout requests
 *   POST { action }     → "save_payout_account" | "request_payout"
 *
 * Every number here is read from the database on the server. The client never
 * sends a balance, a points total or an amount — only the action it wants.
 */
export async function GET() {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ status: "error", message: "Sign in first." }, { status: 401 });
  }

  try {
    const account = await ensureRewardAccount(session.userId);
    const [events, payoutAccount, requests] = await Promise.all([
      listEvents(session.userId, 30),
      getPayoutAccount(session.userId),
      listPayoutRequests(session.userId),
    ]);
    return NextResponse.json({
      status: "ok",
      account,
      events,
      payoutAccount,
      payoutRequests: requests,
    });
  } catch (error) {
    return NextResponse.json({
      status: "error",
      message: error instanceof Error ? error.message : "Could not load your rewards.",
    });
  }
}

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

  const action = String(body.action ?? "");

  try {
    if (action === "save_payout_account") {
      const payoutAccount = await savePayoutAccount(session.userId, {
        bankName: String(body.bankName ?? ""),
        accountNumber: String(body.accountNumber ?? ""),
        accountName: String(body.accountName ?? ""),
      });
      return NextResponse.json({
        status: "ok",
        message: "Payout account saved. Our team will fund this account.",
        payoutAccount,
        account: await readAccount(session.userId),
      });
    }

    if (action === "request_payout") {
      const request = await requestPayout(session.userId);
      return NextResponse.json({
        status: "ok",
        message: `Cash-out queued — ₦${request.amountNaira.toLocaleString()} to ${request.bankName} ${request.accountNumber}. Our staff will fund it.`,
        request,
        account: await readAccount(session.userId),
      });
    }

    return NextResponse.json({ status: "error", message: "Unknown action." }, { status: 400 });
  } catch (error) {
    return NextResponse.json({
      status: "error",
      message: error instanceof Error ? error.message : "That didn't work.",
    });
  }
}
