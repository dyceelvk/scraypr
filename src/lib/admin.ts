import { sql } from "drizzle-orm";
import { db } from "@/db";
import { getSession } from "@/lib/session";

/**
 * Who may open the admin console.
 *
 * Two ways in:
 *   1. the account email is in ADMIN_EMAILS (comma separated env var), or
 *   2. the account already has is_admin = TRUE in the database.
 *
 * The very first admin is seeded from ADMIN_EMAILS so there is always a way in
 * without hand-editing SQL.
 */

let columnReady = false;

export async function ensureAdminColumn() {
  if (columnReady) return;
  await db.execute(sql`ALTER TABLE scraypr_users ADD COLUMN IF NOT EXISTS is_admin BOOLEAN NOT NULL DEFAULT FALSE`);
  columnReady = true;
}

export function adminEmails(): string[] {
  return (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

export async function isAdmin(): Promise<boolean> {
  const session = await getSession();
  if (!session) return false;

  try {
    await ensureAdminColumn();
    const res = await db.execute<{ email: string; is_admin: boolean }>(sql`
      SELECT email, is_admin FROM scraypr_users WHERE id = ${session.userId} LIMIT 1
    `);
    const row = res.rows[0];
    if (!row) return false;
    if (row.is_admin) return true;
    return adminEmails().includes(String(row.email).toLowerCase());
  } catch {
    return false;
  }
}

/**
 * First-run bootstrap.
 *
 * Until somebody is an admin there is no way in without hand-editing SQL, so the
 * first signed-in account to ask can claim the console. Once any admin exists
 * the door shuts: later claims are refused, and ADMIN_EMAILS / is_admin still
 * work exactly as before.
 */
export async function claimAdmin(): Promise<{ ok: boolean; message: string }> {
  const session = await getSession();
  if (!session) return { ok: false, message: "Sign in first." };

  await ensureAdminColumn();
  if (await isAdmin()) return { ok: true, message: "You're already an admin." };

  const existing = await db.execute<{ n: number }>(sql`
    SELECT COUNT(*)::int AS n FROM scraypr_users WHERE is_admin = TRUE
  `);
  if ((existing.rows[0]?.n ?? 0) > 0) {
    return { ok: false, message: "An admin already exists for this app." };
  }

  await db.execute(sql`UPDATE scraypr_users SET is_admin = TRUE WHERE id = ${session.userId}`);
  return { ok: true, message: "You're now the admin of this console." };
}

/** Absolute link to the console, used in the "you're an admin" hint. */
export const ADMIN_PATH = "/admin";
