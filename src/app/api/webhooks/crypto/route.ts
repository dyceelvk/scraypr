import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { activateSubscription, recordPaymentEvent } from "@/lib/premium";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * NOWPayments IPN — the authoritative "this was paid" event for crypto.
 *
 * Signature: `x-nowpayments-sig` is HMAC-SHA512 of the request body with object
 * keys sorted alphabetically (recursively) and serialised compactly, keyed with
 * NOWPAYMENTS_IPN_SECRET. Numbers must be printed exactly as received, which is
 * why we sort the parsed tree before hashing rather than rebuilding an object.
 *
 * Only `finished` counts as paid. `waiting`, `confirming`, `confirmed` and
 * `sending` are in-flight; `partially_paid`, `failed`, `refunded`, `expired` are
 * recorded and ignored.
 *
 * Dashboard: Payment settings → IPN callback URL
 *   https://sportykit.vercel.app/api/webhooks/crypto
 */
function sortDeep(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortDeep);
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(value as Record<string, unknown>).sort()) {
      out[key] = sortDeep((value as Record<string, unknown>)[key]);
    }
    return out;
  }
  return value;
}

export async function POST(req: NextRequest) {
  const secret = (process.env.NOWPAYMENTS_IPN_SECRET ?? "").trim();
  if (!secret) {
    return NextResponse.json(
      { status: "error", message: "NOWPAYMENTS_IPN_SECRET is not set." },
      { status: 503 }
    );
  }

  const raw = await req.text();
  const signature = req.headers.get("x-nowpayments-sig") ?? "";
  if (!/^[a-f0-9]{128}$/i.test(signature)) {
    return NextResponse.json({ status: "error", message: "Missing signature." }, { status: 401 });
  }

  let body: Record<string, unknown>;
  try {
    body = JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ status: "error", message: "Malformed payload." }, { status: 400 });
  }

  const canonical = JSON.stringify(sortDeep(body));
  const expected = crypto.createHmac("sha512", secret).update(canonical).digest("hex");

  const a = Buffer.from(signature.toLowerCase(), "hex");
  const b = Buffer.from(expected, "hex");
  const valid = a.length === b.length && crypto.timingSafeEqual(a, b);
  if (!valid) {
    return NextResponse.json({ status: "error", message: "Bad signature." }, { status: 401 });
  }

  const reference =
    (body.order_id as string | undefined) ?? (body.payment_id ? String(body.payment_id) : null);
  const eventId = `crypto:${String(body.payment_id ?? reference)}:${String(
    body.payment_status ?? "unknown"
  )}`;

  if (!(await recordPaymentEvent(eventId, reference, raw, "crypto"))) {
    return NextResponse.json({ status: "ok", note: "duplicate" });
  }

  if (body.payment_status === "finished" && reference) {
    const activated = await activateSubscription(reference, {
      provider: "crypto",
      externalRef: body.payment_id ? String(body.payment_id) : undefined,
      amountNgn: Math.round(Number(body.price_amount ?? 0) * Number(process.env.NAIRA_PER_USD ?? 1550)),
    });
    return NextResponse.json({ status: "ok", activated: activated.ok, plan: activated.plan });
  }

  return NextResponse.json({ status: "ok", note: String(body.payment_status ?? "ignored") });
}

export async function GET() {
  return NextResponse.json({ status: "ok", endpoint: "crypto-ipn" });
}
