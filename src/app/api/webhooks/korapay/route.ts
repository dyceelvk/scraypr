import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { activateSubscription, recordPaymentEvent } from "@/lib/premium";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Korapay webhook — the authoritative "this was paid" event for card / transfer
 * / USSD / pay-with-bank.
 *
 * Signature: `x-korapay-signature` is HMAC-SHA256 of `JSON.stringify(body.data)`
 * keyed with KORAPAY_SECRET_KEY. Note it signs the *data object only*, not the
 * whole body — and the re-serialisation must match Korapay's byte-for-byte, so
 * we take it from the parsed payload exactly as they sent it.
 *
 * Dashboard: Settings → API Configuration → webhook URL
 *   https://sportykit.vercel.app/api/webhooks/korapay
 */
export async function POST(req: NextRequest) {
  const secret = (process.env.KORAPAY_SECRET_KEY ?? "").trim();
  if (!secret) {
    return NextResponse.json(
      { status: "error", message: "KORAPAY_SECRET_KEY is not set." },
      { status: 503 }
    );
  }

  const raw = await req.text();
  let event: {
    event?: string;
    data?: {
      reference?: string;
      status?: string;
      amount?: number | string;
      currency?: string;
      payment_reference?: string;
      transaction_reference?: string;
    };
  };
  try {
    event = JSON.parse(raw) as typeof event;
  } catch {
    return NextResponse.json({ status: "error", message: "Malformed payload." }, { status: 400 });
  }

  const signature = req.headers.get("x-korapay-signature") ?? "";
  const expected = crypto
    .createHmac("sha256", secret)
    .update(JSON.stringify(event.data ?? {}))
    .digest("hex");

  const a = Buffer.from(signature || "");
  const b = Buffer.from(expected);
  const valid = a.length === b.length && crypto.timingSafeEqual(a, b);
  if (!valid) {
    return NextResponse.json({ status: "error", message: "Bad signature." }, { status: 401 });
  }

  const reference =
    event.data?.reference ?? event.data?.payment_reference ?? event.data?.transaction_reference ?? null;
  const eventId = `korapay:${event.event}:${reference ?? crypto.createHash("sha1").update(raw).digest("hex")}`;

  // Replays are acknowledged but never applied twice.
  if (!(await recordPaymentEvent(eventId, reference, raw, "korapay"))) {
    return NextResponse.json({ status: "ok", note: "duplicate" });
  }

  const paid =
    event.event === "charge.success" &&
    reference &&
    (event.data?.status === "success" || event.data?.status === undefined);

  if (paid && reference) {
    const activated = await activateSubscription(reference, {
      provider: "korapay",
      amountNgn: Math.round(Number(event.data?.amount ?? 0)),
    });
    return NextResponse.json({ status: "ok", activated: activated.ok, plan: activated.plan });
  }

  return NextResponse.json({ status: "ok", note: event.event ?? "ignored" });
}

/** Korapay pings the URL when you save it. */
export async function GET() {
  return NextResponse.json({ status: "ok", endpoint: "korapay-webhook" });
}
