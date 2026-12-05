import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { sql } from "drizzle-orm";
import crypto from "crypto";

/**
 * POST /api/auth/reset — finish a Supabase password recovery.
 *
 * The recovery mail links to /reset-password#access_token=…; that token is a
 * short-lived user session, so it is the proof that whoever sets the new
 * password actually opened the mailbox. Supabase Auth stores the password; the
 * local scrypt hash is refreshed too so the fallback path stays in step.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const URL_BASE = (process.env.SUPABASE_URL ?? "").replace(/\/$/, "");
const ANON_KEY = process.env.SUPABASE_ANON_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || "";

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  return `${salt}:${crypto.scryptSync(password, salt, 64).toString("hex")}`;
}

export async function POST(req: NextRequest) {
  const { accessToken, password } = (await req.json().catch(() => ({}))) as {
    accessToken?: string;
    password?: string;
  };

  if (!URL_BASE || !ANON_KEY) {
    return NextResponse.json(
      { status: "error", message: "Password recovery is not configured on this deployment." },
      { status: 503 }
    );
  }
  if (!accessToken) {
    return NextResponse.json(
      { status: "error", message: "That recovery link is incomplete. Request a new one." },
      { status: 400 }
    );
  }
  if (!password || password.length < 6) {
    return NextResponse.json(
      { status: "error", message: "Password must be at least 6 characters." },
      { status: 400 }
    );
  }

  const res = await fetch(`${URL_BASE}/auth/v1/user`, {
    method: "PUT",
    headers: {
      apikey: ANON_KEY,
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ password }),
    cache: "no-store",
  });
  const body = (await res.json().catch(() => null)) as { email?: string; msg?: string } | null;

  if (!res.ok) {
    return NextResponse.json(
      {
        status: "error",
        message: "That recovery link has expired. Request a new one and try again.",
      },
      { status: 401 }
    );
  }

  const email = (body?.email ?? "").toLowerCase();
  if (email) {
    await db
      .execute(sql`UPDATE scraypr_users SET password_hash = ${hashPassword(password)} WHERE lower(email) = ${email}`)
      .catch(() => undefined);
  }

  return NextResponse.json({ status: "ok", message: "Your password has been updated. You can log in now." });
}
