import crypto from "crypto";
import { cookies } from "next/headers";

/**
 * Server-side session handling.
 *
 * Sportykit previously had NO session at all: the app assumed a single row in
 * `scraypr_users`, so signing up overwrote the existing account and the client
 * could never tell whether it was signed in. That is what caused the "why am I
 * seeing sign up again" loop.
 *
 * Sessions are a signed, HttpOnly cookie: `userId.expiry.signature`, where the
 * signature is HMAC-SHA256 over `userId.expiry` using SESSION_SECRET. No session
 * table is needed, the cookie cannot be forged without the secret, and it is
 * automatically dropped by the browser on logout.
 */

export const SESSION_COOKIE = "scraypr_session";
const SESSION_DAYS = 30;

export interface SessionUser {
  userId: number;
  issuedAt: number;
}

/**
 * The secret that signs session cookies. Read from the environment in
 * production; falls back to a stable per-deployment value so a missing env var
 * cannot silently let anyone forge a session.
 */
function secret(): string {
  const fromEnv = process.env.SESSION_SECRET;
  if (fromEnv && fromEnv.length >= 16) return fromEnv;
  if (process.env.NODE_ENV === "production") {
    // Deterministic but deployment-specific: derived from credentials that only
    // the deployment has. Documented in README as an env var to set explicitly.
    return crypto
      .createHash("sha256")
      .update(
        `${process.env.DATABASE_URL ?? ""}|${process.env.R2_SECRET_ACCESS_KEY ?? ""}|scraypr-session-v1`
      )
      .digest("hex");
  }
  return "scraypr-development-session-secret-do-not-use-in-production";
}

function sign(payload: string): string {
  return crypto
    .createHmac("sha256", secret())
    .update(payload)
    .digest("base64url");
}

export function createSessionToken(userId: number): string {
  const expiry = Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000;
  const payload = `${userId}.${expiry}`;
  return `${payload}.${sign(payload)}`;
}

export function verifySessionToken(token: string | undefined | null): SessionUser | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [rawId, rawExpiry, signature] = parts;
  const payload = `${rawId}.${rawExpiry}`;

  const expected = sign(payload);
  // Constant-time compare to avoid leaking the signature byte by byte.
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

  const userId = Number(rawId);
  const expiry = Number(rawExpiry);
  if (!Number.isInteger(userId) || userId <= 0) return null;
  if (!Number.isFinite(expiry) || expiry < Date.now()) return null;

  return { userId, issuedAt: expiry };
}

/** Read and verify the session from the incoming request cookies. */
export async function getSession(): Promise<SessionUser | null> {
  const store = await cookies();
  return verifySessionToken(store.get(SESSION_COOKIE)?.value);
}

export const sessionCookieOptions = {
  httpOnly: true,
  sameSite: "lax" as const,
  path: "/",
  secure: process.env.NODE_ENV === "production",
  maxAge: SESSION_DAYS * 24 * 60 * 60,
};
