import { sql } from "drizzle-orm";
import { db } from "@/db";

/**
 * Contributions and feedback.
 *
 * A contribution is voluntary and made outside the app: the person sends money
 * to the account shown on the support card and puts their SCR code in the
 * transaction description. That declaration only ever says "I have sent this" —
 * nothing here can see a bank. An admin confirms it in the console (Yes / No),
 * and only then does the person see the thank-you.
 */

let ready = false;

export async function ensureContribSchema(): Promise<void> {
  if (ready) return;
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS scraypr_contributions (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL,
      scr_code TEXT NOT NULL,
      note TEXT,
      status TEXT NOT NULL DEFAULT 'pending',
      declared_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      reviewed_at TIMESTAMPTZ,
      reviewed_by TEXT,
      thanks_seen BOOLEAN NOT NULL DEFAULT FALSE
    )
  `);
  await db.execute(sql`
    CREATE INDEX IF NOT EXISTS scraypr_contributions_user_idx ON scraypr_contributions (user_id)
  `);
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS scraypr_feedback (
      id SERIAL PRIMARY KEY,
      user_id INTEGER,
      seconds_used INTEGER NOT NULL DEFAULT 0,
      reaction TEXT,
      message TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  ready = true;
}

export type ContributionStatus = "pending" | "confirmed" | "rejected";

export interface Contribution {
  id: number;
  userId: number;
  scrCode: string;
  note: string | null;
  status: ContributionStatus;
  declaredAt: string;
  reviewedAt: string | null;
  thanksSeen: boolean;
}

const rowToContribution = (r: {
  id: number;
  user_id: number;
  scr_code: string;
  note: string | null;
  status: string;
  declared_at: string | Date;
  reviewed_at: string | Date | null;
  thanks_seen: boolean;
}): Contribution => ({
  id: r.id,
  userId: r.user_id,
  scrCode: r.scr_code,
  note: r.note,
  status: (r.status as ContributionStatus) ?? "pending",
  declaredAt: new Date(r.declared_at).toISOString(),
  reviewedAt: r.reviewed_at ? new Date(r.reviewed_at).toISOString() : null,
  thanksSeen: r.thanks_seen,
});

/** Declare a contribution. Re-declaring while one is pending just updates it. */
export async function declareContribution(input: {
  userId: number;
  scrCode: string;
  note?: string | null;
}): Promise<Contribution> {
  await ensureContribSchema();
  const open = await db.execute<{ id: number }>(sql`
    SELECT id FROM scraypr_contributions
    WHERE user_id = ${input.userId} AND status = 'pending'
    LIMIT 1
  `);
  if (open.rows.length > 0) {
    await db.execute(sql`
      UPDATE scraypr_contributions
      SET scr_code = ${input.scrCode}, note = ${input.note ?? null}, declared_at = NOW()
      WHERE id = ${open.rows[0].id}
    `);
  } else {
    await db.execute(sql`
      INSERT INTO scraypr_contributions (user_id, scr_code, note)
      VALUES (${input.userId}, ${input.scrCode}, ${input.note ?? null})
    `);
  }
  const row = await db.execute<Parameters<typeof rowToContribution>[0]>(sql`
    SELECT id, user_id, scr_code, note, status, declared_at, reviewed_at, thanks_seen
    FROM scraypr_contributions
    WHERE user_id = ${input.userId}
    ORDER BY declared_at DESC LIMIT 1
  `);
  return rowToContribution(row.rows[0]);
}

export async function contributionsFor(userId: number): Promise<Contribution[]> {
  await ensureContribSchema();
  const res = await db.execute<Parameters<typeof rowToContribution>[0]>(sql`
    SELECT id, user_id, scr_code, note, status, declared_at, reviewed_at, thanks_seen
    FROM scraypr_contributions
    WHERE user_id = ${userId}
    ORDER BY declared_at DESC
  `);
  return res.rows.map(rowToContribution);
}

/** Is this person a confirmed contributor? Drives the badge and the reminder. */
export async function isContributor(userId: number): Promise<boolean> {
  await ensureContribSchema();
  const res = await db.execute<{ n: number }>(sql`
    SELECT COUNT(*)::int AS n FROM scraypr_contributions
    WHERE user_id = ${userId} AND status = 'confirmed'
  `);
  return (res.rows[0]?.n ?? 0) > 0;
}

/** A confirmed contribution the person has not been thanked for yet. */
export async function unthankedContribution(userId: number): Promise<Contribution | null> {
  await ensureContribSchema();
  const res = await db.execute<Parameters<typeof rowToContribution>[0]>(sql`
    SELECT id, user_id, scr_code, note, status, declared_at, reviewed_at, thanks_seen
    FROM scraypr_contributions
    WHERE user_id = ${userId} AND status = 'confirmed' AND thanks_seen = FALSE
    ORDER BY reviewed_at ASC NULLS LAST LIMIT 1
  `);
  return res.rows[0] ? rowToContribution(res.rows[0]) : null;
}

export async function markThanksSeen(id: number): Promise<void> {
  await ensureContribSchema();
  await db.execute(sql`UPDATE scraypr_contributions SET thanks_seen = TRUE WHERE id = ${id}`);
}

export interface AdminContribution extends Contribution {
  username: string;
  email: string;
  fullName: string;
}

/** Everything the admin console needs, newest first, with the person attached. */
export async function contributionsForAdmin(limit = 200): Promise<AdminContribution[]> {
  await ensureContribSchema();
  const res = await db.execute<
    Parameters<typeof rowToContribution>[0] & { username: string; email: string; full_name: string }
  >(sql`
    SELECT c.id, c.user_id, c.scr_code, c.note, c.status, c.declared_at, c.reviewed_at, c.thanks_seen,
           u.username, u.email, u.full_name
    FROM scraypr_contributions c
    LEFT JOIN scraypr_users u ON u.id = c.user_id
    ORDER BY (c.status = 'pending') DESC, c.declared_at DESC
    LIMIT ${limit}
  `);
  return res.rows.map((r) => ({
    ...rowToContribution(r),
    username: r.username ?? "—",
    email: r.email ?? "—",
    fullName: r.full_name ?? "—",
  }));
}

/**
 * The admin's three buttons: confirm, reject, or undo a wrong tap.
 * "Undo" returns the row to pending so it can be decided again, rather than
 * deleting the record of what happened.
 */
export async function decideContribution(input: {
  id: number;
  decision: "confirm" | "reject" | "undo";
  reviewer: string;
}): Promise<boolean> {
  await ensureContribSchema();
  if (input.decision === "undo") {
    await db.execute(sql`
      UPDATE scraypr_contributions
      SET status = 'pending', reviewed_at = NULL, reviewed_by = NULL, thanks_seen = FALSE
      WHERE id = ${input.id}
    `);
    return true;
  }
  const status: ContributionStatus = input.decision === "confirm" ? "confirmed" : "rejected";
  const res = await db.execute<{ id: number }>(sql`
    UPDATE scraypr_contributions
    SET status = ${status}, reviewed_at = NOW(), reviewed_by = ${input.reviewer},
        thanks_seen = FALSE
    WHERE id = ${input.id}
    RETURNING id
  `);
  return res.rows.length > 0;
}

/* -------------------------------- Feedback -------------------------------- */

export async function recordFeedback(input: {
  userId: number | null;
  secondsUsed: number;
  reaction?: string | null;
  message?: string | null;
}): Promise<void> {
  await ensureContribSchema();
  await db.execute(sql`
    INSERT INTO scraypr_feedback (user_id, seconds_used, reaction, message)
    VALUES (${input.userId}, ${input.secondsUsed}, ${input.reaction ?? null}, ${input.message ?? null})
  `);
}

/** Has this person answered the survey recently? Asked at most once a month. */
export async function recentFeedback(userId: number, days = 30): Promise<boolean> {
  await ensureContribSchema();
  const res = await db.execute<{ n: number }>(sql`
    SELECT COUNT(*)::int AS n FROM scraypr_feedback
    WHERE user_id = ${userId} AND created_at > NOW() - (${days} || ' days')::interval
  `);
  return (res.rows[0]?.n ?? 0) > 0;
}

export interface FeedbackSummary {
  total: number;
  last7d: number;
  reactions: { reaction: string; count: number }[];
  latest: { at: string; seconds: number; reaction: string | null; message: string | null }[];
}

export async function feedbackSummary(): Promise<FeedbackSummary> {
  await ensureContribSchema();
  const [totals, reactions, latest] = await Promise.all([
    db.execute<{ total: number; last7d: number }>(sql`
      SELECT COUNT(*)::int AS total,
             COUNT(*) FILTER (WHERE created_at > NOW() - INTERVAL '7 days')::int AS last7d
      FROM scraypr_feedback
    `),
    db.execute<{ reaction: string; count: number }>(sql`
      SELECT COALESCE(reaction, 'none') AS reaction, COUNT(*)::int AS count
      FROM scraypr_feedback GROUP BY 1 ORDER BY 2 DESC
    `),
    db.execute<{ at: string; seconds: number; reaction: string | null; message: string | null }>(sql`
      SELECT created_at AS at, seconds_used AS seconds, reaction, message
      FROM scraypr_feedback ORDER BY created_at DESC LIMIT 25
    `),
  ]);
  return {
    total: totals.rows[0]?.total ?? 0,
    last7d: totals.rows[0]?.last7d ?? 0,
    reactions: reactions.rows,
    latest: latest.rows.map((r) => ({
      at: new Date(r.at).toISOString(),
      seconds: r.seconds,
      reaction: r.reaction,
      message: r.message,
    })),
  };
}
