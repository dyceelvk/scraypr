/**
 * Sportykit points — the one number the player sees on every screen.
 *
 * POINTS vs COINS
 *   • **Points** are the loyalty currency. They are earned from things a player
 *     actually does in the app: signing up, opening the app on a new day, making
 *     a pick, saving a match, sharing a slip, chatting, watching a match.
 *   • **Coins** are the signup wallet and stay locked until the play requirement
 *     is met (see `rewards.ts`) — points are what a player can see working from
 *     the first minute.
 *
 * RULES
 *   • Every account is granted the welcome bonus the first time it is read, so a
 *     balance is never 0.
 *   • Server-authoritative: the client only names an action, never an amount.
 *   • Actions are idempotent per day where that makes sense (`daily_open`), and
 *     rate-limited where an action can repeat (`pick_made`, `match_saved` …), so
 *     the economy cannot be farmed by tapping the same button.
 *   • Points convert to naira at 1 point = ₦1 for payouts, from the payout
 *     threshold in `rewards.ts`.
 */

import { db } from "@/db";
import { sql } from "drizzle-orm";

/* ------------------------------- Constants -------------------------------- */

/** Points every account starts with, once. */
export const WELCOME_POINTS = 500;

export type PointAction =
  | "daily_open"
  | "pick_made"
  | "match_saved"
  | "slip_shared"
  | "chat_message"
  | "watch_match"
  | "ai_analysis"
  | "profile_complete"
  | "community_reaction";

/** The earn table: how many points an action pays and how often it can pay. */
export const POINT_RULES: Record<
  PointAction,
  { points: number; dailyCap: number; label: string }
> = {
  daily_open: { points: 25, dailyCap: 1, label: "Daily opener" },
  pick_made: { points: 40, dailyCap: 5, label: "Make a pick" },
  match_saved: { points: 15, dailyCap: 5, label: "Save a match" },
  slip_shared: { points: 30, dailyCap: 3, label: "Share a slip" },
  chat_message: { points: 5, dailyCap: 20, label: "Community chat" },
  watch_match: { points: 10, dailyCap: 3, label: "Watch a match" },
  ai_analysis: { points: 10, dailyCap: 5, label: "Ask the AI analyst" },
  profile_complete: { points: 100, dailyCap: 1, label: "Complete your profile" },
  community_reaction: { points: 3, dailyCap: 10, label: "React to a post" },
};

/* -------------------------------- Schema ---------------------------------- */

let ready = false;

export async function ensurePointsSchema() {
  if (ready) return;
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS scraypr_point_ledger (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL,
      action TEXT NOT NULL,
      points INTEGER NOT NULL,
      note TEXT NOT NULL DEFAULT '',
      created_at DATE NOT NULL DEFAULT CURRENT_DATE
    );
  `);
  await db.execute(sql`
    CREATE INDEX IF NOT EXISTS scraypr_point_ledger_user_day
      ON scraypr_point_ledger (user_id, action, created_at);
  `);
  // A fast running total, so no screen ever has to sum the ledger.
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS scraypr_point_totals (
      user_id INTEGER PRIMARY KEY,
      points INTEGER NOT NULL DEFAULT 0,
      lifetime INTEGER NOT NULL DEFAULT 0,
      updated_at TIMESTAMP NOT NULL DEFAULT NOW()
    );
  `);
  ready = true;
}

/* --------------------------------- Reads ---------------------------------- */

export interface PointsSummary {
  points: number;
  lifetime: number;
  naira: number;
  rankLabel: string;
  nextRank: { label: string; at: number; remaining: number } | null;
  todayEarned: number;
  todayActions: { action: PointAction; label: string; points: number; count: number; cap: number }[];
  history: { id: number; action: string; note: string; points: number; at: string }[];
}

const RANKS = [
  { label: "Rookie", at: 0 },
  { label: "Supporter", at: 1_000 },
  { label: "Analyst", at: 2_500 },
  { label: "Sharp", at: 5_000 },
  { label: "Elite", at: 10_000 },
  { label: "Legend", at: 25_000 },
];

export function rankFor(points: number) {
  let current = RANKS[0];
  let next: { label: string; at: number } | null = null;
  for (let i = 0; i < RANKS.length; i++) {
    if (points >= RANKS[i].at) {
      current = RANKS[i];
      next = RANKS[i + 1] ?? null;
    }
  }
  return {
    rankLabel: current.label,
    nextRank: next
      ? { label: next.label, at: next.at, remaining: Math.max(0, next.at - points) }
      : null,
  };
}

/** Read (and if necessary create) the totals row, granting the welcome bonus. */
async function ensureTotals(userId: number): Promise<{ points: number; lifetime: number }> {
  await ensurePointsSchema();
  const existing = await db.execute<{ points: number; lifetime: number }>(sql`
    SELECT points, lifetime FROM scraypr_point_totals WHERE user_id = ${userId} LIMIT 1
  `);
  if (existing.rows[0]) return existing.rows[0];

  await db.execute(sql`
    INSERT INTO scraypr_point_totals (user_id, points, lifetime)
    VALUES (${userId}, ${WELCOME_POINTS}, ${WELCOME_POINTS})
    ON CONFLICT (user_id) DO NOTHING
  `);
  await db.execute(sql`
    INSERT INTO scraypr_point_ledger (user_id, action, points, note)
    VALUES (${userId}, 'welcome', ${WELCOME_POINTS}, 'Welcome bonus — thanks for joining Sportykit.')
  `);
  const row = await db.execute<{ points: number; lifetime: number }>(sql`
    SELECT points, lifetime FROM scraypr_point_totals WHERE user_id = ${userId} LIMIT 1
  `);
  return row.rows[0] ?? { points: WELCOME_POINTS, lifetime: WELCOME_POINTS };
}

export async function pointsFor(userId: number): Promise<PointsSummary> {
  const totals = await ensureTotals(userId);

  const todayRows = await db.execute<{ action: string; count: number; sum: number }>(sql`
    SELECT action, COUNT(*)::int AS count, COALESCE(SUM(points), 0)::int AS sum
    FROM scraypr_point_ledger
    WHERE user_id = ${userId} AND created_at = CURRENT_DATE
    GROUP BY action
  `);
  const counts = new Map(todayRows.rows.map((r) => [r.action, Number(r.count)]));

  const todayActions = (Object.keys(POINT_RULES) as PointAction[]).map((action) => ({
    action,
    label: POINT_RULES[action].label,
    points: POINT_RULES[action].points,
    count: counts.get(action) ?? 0,
    cap: POINT_RULES[action].dailyCap,
  }));

  const historyRows = await db.execute<{
    id: number;
    action: string;
    note: string;
    points: number;
    at: string;
  }>(sql`
    SELECT id, action, note, points, to_char(created_at, 'YYYY-MM-DD') AS at
    FROM scraypr_point_ledger
    WHERE user_id = ${userId}
    ORDER BY id DESC
    LIMIT 25
  `);

  const todayEarned = todayActions.reduce(
    (sum, a) => sum + Math.min(a.count, a.cap) * 0,
    0
  ) + Number(
    (await db.execute<{ sum: number }>(sql`
      SELECT COALESCE(SUM(points), 0)::int AS sum
      FROM scraypr_point_ledger
      WHERE user_id = ${userId} AND created_at = CURRENT_DATE
    `)).rows[0]?.sum ?? 0
  );

  return {
    points: Number(totals.points),
    lifetime: Number(totals.lifetime),
    naira: Number(totals.points), // 1 point = ₦1 at payout
    ...rankFor(Number(totals.points)),
    todayEarned,
    todayActions,
    history: historyRows.rows.map((r) => ({
      id: Number(r.id),
      action: r.action,
      note: r.note,
      points: Number(r.points),
      at: r.at,
    })),
  };
}

/** Direct ledger movement (stakes, corrections). Clamped at zero. */
export async function adjustPoints(
  userId: number,
  delta: number,
  action: string,
  note: string
): Promise<number> {
  const totals = await ensureTotals(userId);
  const next = Math.max(0, Number(totals.points) + delta);
  const applied = next - Number(totals.points);
  await db.execute(sql`
    INSERT INTO scraypr_point_ledger (user_id, action, points, note)
    VALUES (${userId}, ${action}, ${applied}, ${note})
  `);
  await db.execute(sql`
    UPDATE scraypr_point_totals
    SET points = ${next},
        lifetime = lifetime + ${Math.max(0, applied)},
        updated_at = NOW()
    WHERE user_id = ${userId}
  `);
  return next;
}

/* --------------------------------- Earn ----------------------------------- */

export interface EarnResult {
  ok: boolean;
  awarded: number;
  reason?: string;
  summary?: PointsSummary;
}

/**
 * Award points for an action, enforcing the daily cap. The client names the
 * action only — the amount always comes from POINT_RULES on the server.
 */
export async function earnPoints(
  userId: number,
  action: PointAction
): Promise<EarnResult> {
  const rule = POINT_RULES[action];
  if (!rule) return { ok: false, awarded: 0, reason: "Unknown action." };
  await ensureTotals(userId);

  const counted = await db.execute<{ count: number }>(sql`
    SELECT COUNT(*)::int AS count FROM scraypr_point_ledger
    WHERE user_id = ${userId} AND action = ${action} AND created_at = CURRENT_DATE
  `);
  const used = Number(counted.rows[0]?.count ?? 0);
  if (used >= rule.dailyCap) {
    return {
      ok: false,
      awarded: 0,
      reason: `You have already earned the ${rule.label} points for today.`,
      summary: await pointsFor(userId),
    };
  }

  await db.execute(sql`
    INSERT INTO scraypr_point_ledger (user_id, action, points, note)
    VALUES (${userId}, ${action}, ${rule.points}, ${rule.label})
  `);
  await db.execute(sql`
    UPDATE scraypr_point_totals
    SET points = points + ${rule.points},
        lifetime = lifetime + ${rule.points},
        updated_at = NOW()
    WHERE user_id = ${userId}
  `);

  return { ok: true, awarded: rule.points, summary: await pointsFor(userId) };
}
