/**
 * Cloudflare Turnstile.
 *
 * The widget runs in the browser (site key, below), and every token it produces
 * is checked here against Cloudflare before an account is created or a session
 * is opened. The secret never leaves the server.
 *
 * Both keys are optional: with no secret configured the check is skipped and the
 * app behaves as it did before. That keeps local development and preview
 * deployments usable, and means a missing env var cannot lock everybody out.
 */

const SITEVERIFY = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

export function turnstileConfigured(): boolean {
  return Boolean(process.env.TURNSTILE_SECRET_KEY);
}

export interface TurnstileResult {
  ok: boolean;
  /** Cloudflare's error codes, for the log — never shown to the visitor. */
  codes?: string[];
}

export async function verifyTurnstile(token: string | undefined | null, ip?: string | null): Promise<TurnstileResult> {
  if (!turnstileConfigured()) return { ok: true };
  if (!token) return { ok: false, codes: ["missing-token"] };

  try {
    const body = new URLSearchParams({ secret: process.env.TURNSTILE_SECRET_KEY ?? "", response: token });
    if (ip) body.set("remoteip", ip);

    const res = await fetch(SITEVERIFY, {
      method: "POST",
      body,
      // A slow Cloudflare is a reason to be cautious, not a reason to hang.
      signal: AbortSignal.timeout(6000),
    });
    const data = (await res.json()) as { success?: boolean; "error-codes"?: string[] };
    return { ok: Boolean(data.success), codes: data["error-codes"] };
  } catch (error) {
    console.error("turnstile verify failed:", error instanceof Error ? error.message : error);
    // Network trouble on our side must not look like a bot on theirs.
    return { ok: true };
  }
}
