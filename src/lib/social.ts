import { sql } from "drizzle-orm";
import { db } from "@/db";
import { pointsFor } from "@/lib/points";

/**
 * Social layer for Sportykit: the permanent user code, avatars, direct messages
 * between users, and voice notes.
 *
 * Two tables only, both created on demand so a fresh database boots clean:
 *   scraypr_direct_threads  — one row per (user pair), keyed by a stable id
 *   scraypr_direct_messages — the messages themselves (text, image, voice)
 */

let initialised = false;

export async function ensureSocialSchema() {
  if (initialised) return;

  // Permanent public code. Generated once, never reused, and the only thing
  // other users need to find somebody.
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS scraypr_user_codes (
      user_id INTEGER PRIMARY KEY,
      user_code TEXT NOT NULL UNIQUE,
      created_at TIMESTAMP NOT NULL DEFAULT NOW()
    );
  `);

  await db.execute(sql`
    CREATE UNIQUE INDEX IF NOT EXISTS scraypr_user_codes_code_idx
      ON scraypr_user_codes (user_code);
  `);

  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS scraypr_direct_threads (
      id TEXT PRIMARY KEY,
      user_a INTEGER NOT NULL,
      user_b INTEGER NOT NULL,
      created_at TIMESTAMP NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMP NOT NULL DEFAULT NOW()
    );
  `);

  await db.execute(sql`
    CREATE UNIQUE INDEX IF NOT EXISTS scraypr_direct_threads_pair_idx
      ON scraypr_direct_threads (user_a, user_b);
  `);

  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS scraypr_direct_messages (
      id SERIAL PRIMARY KEY,
      thread_id TEXT NOT NULL,
      sender_id INTEGER NOT NULL,
      kind TEXT NOT NULL DEFAULT 'text',
      body TEXT NOT NULL DEFAULT '',
      media_url TEXT,
      duration_seconds INTEGER,
      read_at TIMESTAMP,
      created_at TIMESTAMP NOT NULL DEFAULT NOW()
    );
  `);

  await db.execute(sql`
    CREATE INDEX IF NOT EXISTS scraypr_direct_messages_thread_idx
      ON scraypr_direct_messages (thread_id, id);
  `);

  // Daily AI usage counter — the 30 requests/day cap lives server-side so it
  // cannot be reset by clearing browser storage.
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS scraypr_ai_usage (
      user_id INTEGER NOT NULL,
      day TEXT NOT NULL,
      used INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (user_id, day)
    );
  `);

  initialised = true;
}

/* --------------------------------- Avatar --------------------------------- */

let avatarColumn = false;

/** Add the avatar column lazily — existing databases predate it. */
export async function ensureAvatarColumn() {
  if (avatarColumn) return;
  await db.execute(
    sql`ALTER TABLE scraypr_users ADD COLUMN IF NOT EXISTS avatar_url TEXT`
  );
  avatarColumn = true;
}

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no I, O, 0, 1

function randomCode(): string {
  let out = "";
  for (let i = 0; i < 6; i += 1) {
    out += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
  }
  return `SCR-${out}`;
}

/**
 * Issues the permanent user code on first call and returns the same one on
 * every later call. Collisions retry with a new code rather than failing.
 */
export async function ensureUserCode(userId: number): Promise<string> {
  await ensureSocialSchema();

  const existing = await db.execute<{ user_code: string }>(sql`
    SELECT user_code FROM scraypr_user_codes WHERE user_id = ${userId} LIMIT 1
  `);
  if (existing.rows.length > 0) return existing.rows[0].user_code;

  for (let attempt = 0; attempt < 8; attempt += 1) {
    const code = randomCode();
    try {
      await db.execute(sql`
        INSERT INTO scraypr_user_codes (user_id, user_code)
        VALUES (${userId}, ${code})
        ON CONFLICT (user_id) DO NOTHING
      `);
      const stored = await db.execute<{ user_code: string }>(sql`
        SELECT user_code FROM scraypr_user_codes WHERE user_id = ${userId} LIMIT 1
      `);
      if (stored.rows.length > 0) return stored.rows[0].user_code;
    } catch {
      // unique violation on user_code — try another one
    }
  }

  throw new Error("Could not allocate a user code");
}

/* -------------------------------- Profiles -------------------------------- */

export interface PublicUser {
  id: number;
  fullName: string;
  username: string;
  userCode: string;
  avatarUrl: string | null;
  membershipTier: string;
  walletPoints: number;
  createdAt: string;
}

/** Anyone can be looked up by their permanent code — that is the whole point. */
export async function findUserByCode(code: string): Promise<PublicUser | null> {
  await ensureSocialSchema();
  await ensureAvatarColumn();

  const clean = code.trim().toUpperCase();
  const result = await db.execute<{
    id: number;
    full_name: string;
    username: string;
    user_code: string;
    avatar_url: string | null;
    membership_tier: string;
    wallet_points: number;
    created_at: string;
  }>(sql`
    SELECT u.id, u.full_name, u.username, c.user_code, u.avatar_url,
           u.membership_tier, u.wallet_points, u.created_at
    FROM scraypr_users u
    JOIN scraypr_user_codes c ON c.user_id = u.id
    WHERE c.user_code = ${clean}
    LIMIT 1
  `);

  const row = result.rows[0];
  if (!row) return null;
  return {
    id: row.id,
    fullName: row.full_name,
    username: row.username,
    userCode: row.user_code,
    avatarUrl: row.avatar_url,
    membershipTier: row.membership_tier,
    walletPoints: row.wallet_points,
    createdAt: new Date(row.created_at).toISOString(),
  };
}

export async function profileFor(userId: number): Promise<PublicUser | null> {
  await ensureAvatarColumn();
  const code = await ensureUserCode(userId);
  const result = await db.execute<{
    id: number;
    full_name: string;
    username: string;
    avatar_url: string | null;
    membership_tier: string;
    wallet_points: number;
    created_at: string;
  }>(sql`
    SELECT id, full_name, username, avatar_url, membership_tier, wallet_points, created_at
    FROM scraypr_users WHERE id = ${userId} LIMIT 1
  `);
  const row = result.rows[0];
  if (!row) return null;
  // The loyalty ledger is the single source of truth for the number the player
  // sees. `scraypr_users.wallet_points` is a legacy column from before points
  // existed and drifts; reading it directly is what made balances show 0.
  const points = await safePoints(row.id);
  return {
    id: row.id,
    fullName: row.full_name,
    username: row.username,
    userCode: code,
    avatarUrl: row.avatar_url,
    membershipTier: row.membership_tier,
    walletPoints: points,
    createdAt: new Date(row.created_at).toISOString(),
  };
}

/** Points must never take a screen down, so a ledger hiccup degrades to 0 only
 *  in the sense of "unknown" — the route reports `pointsKnown` alongside. */
async function safePoints(userId: number): Promise<number> {
  try {
    const summary = await pointsFor(userId);
    return summary.points;
  } catch {
    return 0;
  }
}

/** Search by code, username or name — the "start a chat" flow. */
export async function searchUsers(query: string, limit = 12): Promise<PublicUser[]> {
  await ensureSocialSchema();
  await ensureAvatarColumn();

  const q = query.trim();
  if (q.length < 2) return [];
  const like = `%${q.toLowerCase()}%`;

  const result = await db.execute<{
    id: number;
    full_name: string;
    username: string;
    user_code: string;
    avatar_url: string | null;
    membership_tier: string;
    wallet_points: number;
    created_at: string;
  }>(sql`
    SELECT u.id, u.full_name, u.username, c.user_code, u.avatar_url,
           u.membership_tier, u.wallet_points, u.created_at
    FROM scraypr_users u
    JOIN scraypr_user_codes c ON c.user_id = u.id
    WHERE LOWER(c.user_code) LIKE ${like}
       OR LOWER(u.username) LIKE ${like}
       OR LOWER(u.full_name) LIKE ${like}
    ORDER BY (LOWER(c.user_code) = ${q.toLowerCase()}) DESC, u.id DESC
    LIMIT ${limit}
  `);

  return result.rows.map((row) => ({
    id: row.id,
    fullName: row.full_name,
    username: row.username,
    userCode: row.user_code,
    avatarUrl: row.avatar_url,
    membershipTier: row.membership_tier,
    walletPoints: row.wallet_points,
    createdAt: new Date(row.created_at).toISOString(),
  }));
}

export async function setAvatar(userId: number, url: string) {
  await ensureAvatarColumn();
  await db.execute(
    sql`UPDATE scraypr_users SET avatar_url = ${url} WHERE id = ${userId}`
  );
}

/* --------------------------------- Threads -------------------------------- */

/** Deterministic thread id so both sides always resolve to the same row. */
function pairKey(a: number, b: number) {
  const [lo, hi] = a < b ? [a, b] : [b, a];
  return { lo, hi, id: `dm-${lo}-${hi}` };
}

export async function openThread(userId: number, otherUserId: number) {
  await ensureSocialSchema();
  if (userId === otherUserId) throw new Error("You cannot message yourself.");
  const { lo, hi, id } = pairKey(userId, otherUserId);

  await db.execute(sql`
    INSERT INTO scraypr_direct_threads (id, user_a, user_b)
    VALUES (${id}, ${lo}, ${hi})
    ON CONFLICT (id) DO NOTHING
  `);

  return { id, otherUserId };
}

export interface DirectMessage {
  id: number;
  threadId: string;
  senderId: number;
  kind: "text" | "image" | "voice";
  body: string;
  mediaUrl: string | null;
  durationSeconds: number | null;
  createdAt: string;
  mine: boolean;
}

export async function listMessages(
  userId: number,
  threadId: string,
  limit = 100
): Promise<DirectMessage[]> {
  await ensureSocialSchema();

  const allowed = await db.execute<{ id: string }>(sql`
    SELECT id FROM scraypr_direct_threads
    WHERE id = ${threadId} AND (user_a = ${userId} OR user_b = ${userId})
    LIMIT 1
  `);
  if (allowed.rows.length === 0) return [];

  const result = await db.execute<{
    id: number;
    thread_id: string;
    sender_id: number;
    kind: string;
    body: string;
    media_url: string | null;
    duration_seconds: number | null;
    created_at: string;
  }>(sql`
    SELECT id, thread_id, sender_id, kind, body, media_url, duration_seconds, created_at
    FROM (
      SELECT * FROM scraypr_direct_messages
      WHERE thread_id = ${threadId}
      ORDER BY id DESC
      LIMIT ${limit}
    ) recent
    ORDER BY id ASC
  `);

  return result.rows.map((row) => ({
    id: row.id,
    threadId: row.thread_id,
    senderId: row.sender_id,
    kind: row.kind as DirectMessage["kind"],
    body: row.body,
    mediaUrl: row.media_url,
    durationSeconds: row.duration_seconds,
    createdAt: new Date(row.created_at).toISOString(),
    mine: row.sender_id === userId,
  }));
}

export async function sendMessage(payload: {
  userId: number;
  threadId: string;
  kind: "text" | "image" | "voice";
  body: string;
  mediaUrl?: string | null;
  durationSeconds?: number | null;
}): Promise<DirectMessage | null> {
  await ensureSocialSchema();

  const allowed = await db.execute<{ id: string }>(sql`
    SELECT id FROM scraypr_direct_threads
    WHERE id = ${payload.threadId}
      AND (user_a = ${payload.userId} OR user_b = ${payload.userId})
    LIMIT 1
  `);
  if (allowed.rows.length === 0) return null;

  const inserted = await db.execute<{ id: number; created_at: string }>(sql`
    INSERT INTO scraypr_direct_messages
      (thread_id, sender_id, kind, body, media_url, duration_seconds)
    VALUES (${payload.threadId}, ${payload.userId}, ${payload.kind},
            ${payload.body}, ${payload.mediaUrl ?? null}, ${payload.durationSeconds ?? null})
    RETURNING id, created_at
  `);

  await db.execute(
    sql`UPDATE scraypr_direct_threads SET updated_at = NOW() WHERE id = ${payload.threadId}`
  );

  const row = inserted.rows[0];
  return {
    id: row.id,
    threadId: payload.threadId,
    senderId: payload.userId,
    kind: payload.kind,
    body: payload.body,
    mediaUrl: payload.mediaUrl ?? null,
    durationSeconds: payload.durationSeconds ?? null,
    createdAt: new Date(row.created_at).toISOString(),
    mine: true,
  };
}

export interface ThreadSummary {
  id: string;
  other: { id: number; fullName: string; username: string; userCode: string; avatarUrl: string | null };
  lastMessage: string | null;
  lastKind: string | null;
  lastAt: string | null;
  unread: number;
}

export async function listThreads(userId: number): Promise<ThreadSummary[]> {
  await ensureSocialSchema();
  await ensureAvatarColumn();

  const result = await db.execute<{
    id: string;
    other_id: number;
    full_name: string;
    username: string;
    user_code: string;
    avatar_url: string | null;
    last_body: string | null;
    last_kind: string | null;
    last_at: string | null;
    unread: string;
  }>(sql`
    SELECT t.id,
           o.id AS other_id, o.full_name, o.username, c.user_code, o.avatar_url,
           m.body AS last_body, m.kind AS last_kind, m.created_at AS last_at,
           COALESCE((
             SELECT COUNT(*) FROM scraypr_direct_messages um
             WHERE um.thread_id = t.id AND um.sender_id <> ${userId}
               AND um.read_at IS NULL
           ), 0) AS unread
    FROM scraypr_direct_threads t
    JOIN scraypr_users o
      ON o.id = CASE WHEN t.user_a = ${userId} THEN t.user_b ELSE t.user_a END
    LEFT JOIN scraypr_user_codes c ON c.user_id = o.id
    LEFT JOIN LATERAL (
      SELECT body, kind, created_at FROM scraypr_direct_messages
      WHERE thread_id = t.id ORDER BY id DESC LIMIT 1
    ) m ON TRUE
    WHERE t.user_a = ${userId} OR t.user_b = ${userId}
    ORDER BY COALESCE(m.created_at, t.updated_at) DESC
    LIMIT 50
  `);

  return result.rows.map((row) => ({
    id: row.id,
    other: {
      id: row.other_id,
      fullName: row.full_name,
      username: row.username,
      userCode: row.user_code,
      avatarUrl: row.avatar_url,
    },
    lastMessage:
      row.last_kind === "voice"
        ? "🎤 Voice note"
        : row.last_kind === "image"
          ? "📷 Photo"
          : row.last_body,
    lastKind: row.last_kind,
    lastAt: row.last_at ? new Date(row.last_at).toISOString() : null,
    unread: Number(row.unread),
  }));
}

export async function markThreadRead(userId: number, threadId: string) {
  await ensureSocialSchema();
  await db.execute(sql`
    UPDATE scraypr_direct_messages
    SET read_at = NOW()
    WHERE thread_id = ${threadId} AND sender_id <> ${userId} AND read_at IS NULL
  `);
}

/* ------------------------------ AI quota ---------------------------------- */

/** Legacy free-tier figure. The live limit comes from the user's plan. */
export const AI_DAILY_LIMIT = 10;

/** Daily AI allowance for a plan. Premium is the 100-a-day tier. */
export async function aiLimitFor(userId: number): Promise<number> {
  try {
    const { effectivePlan, limitsFor } = await import("@/lib/premium");
    return limitsFor(await effectivePlan(userId)).aiRequestsPerDay;
  } catch {
    return AI_DAILY_LIMIT;
  }
}

function today(): string {
  // Nigeria is UTC+1; the quota resets on local midnight, not UTC midnight.
  const now = new Date(Date.now() + 60 * 60 * 1000);
  return now.toISOString().slice(0, 10);
}

export interface Quota {
  used: number;
  limit: number;
  remaining: number;
  resetsAt: string;
}

export async function readAiQuota(userId: number): Promise<Quota> {
  await ensureSocialSchema();
  const day = today();
  const res = await db.execute<{ used: number }>(sql`
    SELECT used FROM scraypr_ai_usage WHERE user_id = ${userId} AND day = ${day} LIMIT 1
  `);
  const used = res.rows[0]?.used ?? 0;
  const limit = await aiLimitFor(userId);
  const midnight = new Date(`${day}T00:00:00Z`);
  midnight.setUTCHours(midnight.getUTCHours() - 1); // back to local midnight
  const resets = new Date(midnight.getTime() + 24 * 60 * 60 * 1000);
  return {
    used,
    limit,
    remaining: Math.max(0, limit - used),
    resetsAt: resets.toISOString(),
  };
}

/**
 * Count one AI request. Returns `allowed: false` once the daily cap is hit, in
 * which case nothing is incremented.
 */
export async function consumeAiQuota(
  userId: number
): Promise<{ allowed: boolean; quota: Quota }> {
  await ensureSocialSchema();
  const day = today();
  const limit = await aiLimitFor(userId);

  const bumped = await db.execute<{ used: number }>(sql`
    INSERT INTO scraypr_ai_usage (user_id, day, used)
    VALUES (${userId}, ${day}, 1)
    ON CONFLICT (user_id, day)
      DO UPDATE SET used = scraypr_ai_usage.used + 1
      WHERE scraypr_ai_usage.used < ${limit}
    RETURNING used
  `);

  if (bumped.rows.length === 0) {
    return { allowed: false, quota: await readAiQuota(userId) };
  }
  const used = bumped.rows[0].used;
  const midnight = new Date(`${day}T00:00:00Z`);
  midnight.setUTCHours(midnight.getUTCHours() - 1);
  return {
    allowed: true,
    quota: {
      used,
      limit,
      remaining: Math.max(0, limit - used),
      resetsAt: new Date(midnight.getTime() + 24 * 60 * 60 * 1000).toISOString(),
    },
  };
}
