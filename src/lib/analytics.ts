/**
 * Visits, presence and activity — the data behind the admin board.
 *
 * WHAT IS COLLECTED, AND WHY (this is disclosed in /privacy and in Settings):
 *   • who        — the signed-in user id, or a random device id for visitors
 *   • when       — first/last seen per day (drives "online now" and daily counts)
 *   • where      — country / region / city from the request's edge geo headers
 *   • the address — the IP itself, kept only `IP_RETENTION_DAYS` (default 90) for
 *                  security and abuse investigations, then deleted. A salted hash
 *                  is kept so repeat abuse can still be linked after the raw IP is gone.
 *   • how        — coarse device class, optional referrer
 *   • what       — named events (code_generated, slip_saved, community_joined…)
 *
 * WHAT IS NEVER COLLECTED: precise location (IP geolocation gives no street
 * address, and we never ask the browser), contacts, clipboard, keystrokes, other
 * apps, or anything a user can't read about in the privacy page.
 *
 * A visitor who sends `dnt` (Do Not Track / Global Privacy Control) is counted in
 * aggregate counters only — no row, no IP, no geo.
 */

import { createHash } from "node:crypto";
import { sql } from "drizzle-orm";
import { db } from "@/db";

export const ONLINE_WINDOW_MINUTES = 5;

export function retentionDays(): number {
  const n = Number(process.env.IP_RETENTION_DAYS ?? 90);
  return Number.isFinite(n) && n >= 1 && n <= 3650 ? Math.round(n) : 90;
}

let schemaReady = false;

export async function ensureAnalyticsSchema(): Promise<void> {
  if (schemaReady) return;
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS scraypr_visits (
      id BIGSERIAL PRIMARY KEY,
      visitor_key TEXT NOT NULL,
      user_id INTEGER,
      day DATE NOT NULL,
      ip TEXT,
      ip_hash TEXT,
      country TEXT,
      region TEXT,
      city TEXT,
      device TEXT,
      os TEXT,
      browser TEXT,
      referrer TEXT,
      first_seen TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      last_seen TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      hits INTEGER NOT NULL DEFAULT 1
    );
  `);
  await db.execute(sql`CREATE UNIQUE INDEX IF NOT EXISTS scraypr_visits_key_day_idx ON scraypr_visits (visitor_key, day);`);
  await db.execute(sql`CREATE INDEX IF NOT EXISTS scraypr_visits_last_seen_idx ON scraypr_visits (last_seen DESC);`);
  await db.execute(sql`CREATE INDEX IF NOT EXISTS scraypr_visits_country_idx ON scraypr_visits (country);`);
  await db.execute(sql`CREATE INDEX IF NOT EXISTS scraypr_visits_user_idx ON scraypr_visits (user_id);`);
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS scraypr_events (
      id BIGSERIAL PRIMARY KEY,
      visitor_key TEXT NOT NULL,
      user_id INTEGER,
      kind TEXT NOT NULL,
      detail TEXT,
      path TEXT,
      country TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
  await db.execute(sql`CREATE INDEX IF NOT EXISTS scraypr_events_created_idx ON scraypr_events (created_at DESC);`);
  await db.execute(sql`CREATE INDEX IF NOT EXISTS scraypr_events_kind_idx ON scraypr_events (kind);`);
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS scraypr_counters (
      day DATE NOT NULL,
      kind TEXT NOT NULL,
      hits INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (day, kind)
    );
  `);
  schemaReady = true;
}

/* ------------------------------- Request facts ------------------------------ */

export interface RequestFacts {
  ip: string | null;
  country: string | null;
  region: string | null;
  city: string | null;
  device: string | null;
  os: string | null;
  browser: string | null;
  referrer: string | null;
}

/** Vercel sets these; Cloudflare sets cf-ipcountry. Locally they are absent. */
export function factsFromHeaders(headers: Headers): RequestFacts {
  const h = (name: string) => {
    const v = headers.get(name);
    return v && v.trim() ? decodeURIComponent(v.trim()) : null;
  };
  const forwarded = headers.get("x-forwarded-for") ?? "";
  const ip = (forwarded.split(",")[0] || headers.get("x-real-ip") || "").trim() || null;
  const ua = headers.get("user-agent") ?? "";
  const device = /iPad|Tablet/i.test(ua) ? "tablet" : /Mobi|Android|iPhone/i.test(ua) ? "mobile" : ua ? "desktop" : null;
  const os = /Android/i.test(ua)
    ? "Android"
    : /iPhone|iPad|iOS/i.test(ua)
      ? "iOS"
      : /Windows/i.test(ua)
        ? "Windows"
        : /Mac OS X/i.test(ua)
          ? "macOS"
          : /Linux/i.test(ua)
            ? "Linux"
            : null;
  const browser = /Edg\//i.test(ua)
    ? "Edge"
    : /OPR\/|Opera/i.test(ua)
      ? "Opera"
      : /Chrome\//i.test(ua)
        ? "Chrome"
        : /Safari\//i.test(ua)
          ? "Safari"
          : /Firefox\//i.test(ua)
            ? "Firefox"
            : null;
  return {
    ip,
    country: h("x-vercel-ip-country") ?? h("cf-ipcountry"),
    region: h("x-vercel-ip-country-region"),
    city: h("x-vercel-ip-city"),
    device,
    os,
    browser,
    referrer: headers.get("referer"),
  };
}

/** Salted, non-reversible fingerprint — lets repeat abuse be linked after the raw IP is purged. */
function hashIp(ip: string | null): string | null {
  if (!ip) return null;
  const salt = process.env.IP_HASH_SALT ?? process.env.SESSION_SECRET ?? "scraypr";
  return createHash("sha256").update(`${salt}:${ip}`).digest("hex").slice(0, 32);
}

export function visitorKey(userId: number | null, anonId: string | null): string {
  if (userId) return `user:${userId}`;
  const clean = (anonId ?? "").replace(/[^A-Za-z0-9_-]/g, "").slice(0, 40);
  return `anon:${clean || "unknown"}`;
}

/* --------------------------------- Writes ---------------------------------- */

export async function recordVisit(input: {
  userId: number | null;
  anonId: string | null;
  facts: RequestFacts;
  dnt?: boolean;
}): Promise<void> {
  await ensureAnalyticsSchema();
  const key = visitorKey(input.userId, input.anonId);
  // Do Not Track: aggregate counter only, nothing identifying.
  if (input.dnt || (!input.userId && key === "anon:unknown")) {
    await db.execute(sql`
      INSERT INTO scraypr_counters (day, kind, hits) VALUES (CURRENT_DATE, 'visit', 1)
      ON CONFLICT (day, kind) DO UPDATE SET hits = scraypr_counters.hits + 1;
    `);
    return;
  }
  const f = input.facts;
  await db.execute(sql`
    INSERT INTO scraypr_visits (visitor_key, user_id, day, ip, ip_hash, country, region, city, device, os, browser, referrer)
    VALUES (${key}, ${input.userId}, CURRENT_DATE, ${f.ip}, ${hashIp(f.ip)}, ${f.country}, ${f.region}, ${f.city}, ${f.device}, ${f.os}, ${f.browser}, ${f.referrer})
    ON CONFLICT (visitor_key, day) DO UPDATE SET
      last_seen = NOW(),
      hits = scraypr_visits.hits + 1,
      user_id = COALESCE(EXCLUDED.user_id, scraypr_visits.user_id),
      ip = COALESCE(EXCLUDED.ip, scraypr_visits.ip),
      country = COALESCE(EXCLUDED.country, scraypr_visits.country),
      region = COALESCE(EXCLUDED.region, scraypr_visits.region),
      city = COALESCE(EXCLUDED.city, scraypr_visits.city);
  `);
}

export async function recordEvent(input: {
  userId: number | null;
  anonId: string | null;
  kind: string;
  detail?: string | null;
  path?: string | null;
  country?: string | null;
}): Promise<void> {
  await ensureAnalyticsSchema();
  const kind = input.kind.replace(/[^a-z0-9_]/gi, "_").slice(0, 48);
  if (!kind) return;
  await db.execute(sql`
    INSERT INTO scraypr_events (visitor_key, user_id, kind, detail, path, country)
    VALUES (${visitorKey(input.userId, input.anonId)}, ${input.userId}, ${kind},
            ${(input.detail ?? "").slice(0, 200) || null}, ${(input.path ?? "").slice(0, 120) || null}, ${input.country ?? null});
  `);
}

/** Delete raw IPs (and referrers) older than the retention window. Aggregates stay. */
export async function purgeExpiredIps(): Promise<number> {
  await ensureAnalyticsSchema();
  const days = retentionDays();
  const res = await db.execute<{ id: string }>(sql`
    UPDATE scraypr_visits SET ip = NULL, referrer = NULL
    WHERE ip IS NOT NULL AND last_seen < NOW() - (${days} || ' days')::interval
    RETURNING id;
  `);
  return res.rows.length;
}

/* --------------------------------- Reads ----------------------------------- */

export interface OverviewData {
  generatedAt: string;
  retentionDays: number;
  online: { now: number; signedIn: number; visitors: number };
  totals: { users: number; newToday: number; new7d: number; visitsToday: number; visits7d: number; eventsToday: number };
  countries: { country: string; visitors: number; signedIn: number; online: number }[];
  cities: { city: string; country: string; visitors: number }[];
  devices: { device: string; visits: number }[];
  busy: { path: string; hits: number }[];
  events: { kind: string; hits: number }[];
  recent: {
    id: number;
    at: string;
    who: string;
    userId: number | null;
    country: string | null;
    city: string | null;
    ip: string | null;
    device: string | null;
    path: string | null;
  }[];
  codesToday: number;
  /**
   * "Bets helped" — how often Sportykit got somebody as far as a real, ready-to-
   * place code, and how many people that was. This is the only betting number we
   * can honestly report: we never see a stake or a bet placed in SportyBet.
   */
  funnel: {
    generated7d: number;
    generated30d: number;
    peopleGenerating7d: number;
    peopleGenerating30d: number;
    repeatUsers7d: number;
    repeatUsers30d: number;
    opened30d: number;
    rechecked30d: number;
    daily: { day: string; generated: number; people: number }[];
  };
}

const n = (v: unknown) => (typeof v === "string" ? Number(v) : typeof v === "number" ? v : 0);

export async function getOverview(): Promise<OverviewData> {
  await ensureAnalyticsSchema();
  const online = sql`last_seen > NOW() - (${ONLINE_WINDOW_MINUTES} || ' minutes')::interval`;

  const [
    onlineRes, usersRes, visitsRes, eventsRes, countryRes, cityRes, deviceRes,
    pathRes, kindRes, recentRes, codesRes, funnelRes, repeatRes, funnelDailyRes,
  ] =
    await Promise.all([
      db.execute<{ now: string; signed_in: string; visitors: string }>(sql`
        SELECT COUNT(*) AS now,
               COUNT(*) FILTER (WHERE user_id IS NOT NULL) AS signed_in,
               COUNT(*) FILTER (WHERE user_id IS NULL) AS visitors
        FROM scraypr_visits WHERE ${online};
      `),
      db.execute<{ total: string; today: string; week: string }>(sql`
        SELECT (SELECT COUNT(*) FROM scraypr_users) AS total,
               (SELECT COUNT(*) FROM scraypr_users WHERE created_at >= CURRENT_DATE) AS today,
               (SELECT COUNT(*) FROM scraypr_users WHERE created_at >= NOW() - INTERVAL '7 days') AS week;
      `),
      db.execute<{ today: string; week: string }>(sql`
        SELECT COUNT(*) FILTER (WHERE day = CURRENT_DATE) AS today,
               COUNT(*) FILTER (WHERE day >= CURRENT_DATE - 6) AS week
        FROM scraypr_visits;
      `),
      db.execute<{ hits: string }>(sql`SELECT COUNT(*) AS hits FROM scraypr_events WHERE created_at >= CURRENT_DATE;`),
      db.execute<{ country: string; visitors: string; signed_in: string; on_now: string }>(sql`
        SELECT COALESCE(country, 'Unknown') AS country,
               COUNT(DISTINCT visitor_key) AS visitors,
               COUNT(DISTINCT visitor_key) FILTER (WHERE user_id IS NOT NULL) AS signed_in,
               COUNT(DISTINCT visitor_key) FILTER (WHERE ${online}) AS on_now
        FROM scraypr_visits
        WHERE day >= CURRENT_DATE - 29
        GROUP BY 1 ORDER BY visitors DESC LIMIT 15;
      `),
      db.execute<{ city: string; country: string; visitors: string }>(sql`
        SELECT COALESCE(city, 'Unknown') AS city, COALESCE(country, '') AS country, COUNT(DISTINCT visitor_key) AS visitors
        FROM scraypr_visits WHERE city IS NOT NULL AND day >= CURRENT_DATE - 29
        GROUP BY 1, 2 ORDER BY visitors DESC LIMIT 8;
      `),
      db.execute<{ device: string; visits: string }>(sql`
        SELECT COALESCE(device, 'unknown') AS device, SUM(hits) AS visits
        FROM scraypr_visits WHERE day >= CURRENT_DATE - 29 GROUP BY 1 ORDER BY visits DESC;
      `),
      db.execute<{ path: string; hits: string }>(sql`
        SELECT COALESCE(path, '(unknown)') AS path, COUNT(*) AS hits FROM scraypr_events
        WHERE created_at >= CURRENT_DATE - 6 AND path IS NOT NULL GROUP BY 1 ORDER BY hits DESC LIMIT 8;
      `),
      db.execute<{ kind: string; hits: string }>(sql`
        SELECT kind, COUNT(*) AS hits FROM scraypr_events
        WHERE created_at >= CURRENT_DATE - 6 GROUP BY 1 ORDER BY hits DESC LIMIT 10;
      `),
      db.execute<{ id: string; at: string; visitor_key: string; user_id: string | null; country: string | null; city: string | null; ip: string | null; device: string | null }>(sql`
        SELECT v.id, v.last_seen AS at, v.visitor_key, v.user_id, v.country, v.city, v.ip, v.device
        FROM scraypr_visits v ORDER BY v.last_seen DESC LIMIT 25;
      `),
      db.execute<{ hits: string }>(sql`SELECT COUNT(*) AS hits FROM scraypr_events WHERE kind = 'code_generated' AND created_at >= CURRENT_DATE;`),
      db.execute<{
        generated7d: string; generated30d: string;
        people7d: string; people30d: string;
        opened30d: string; rechecked30d: string;
      }>(sql`
        SELECT
          COUNT(*) FILTER (WHERE kind = 'code_generated' AND created_at >= NOW() - INTERVAL '7 days')  AS generated7d,
          COUNT(*) FILTER (WHERE kind = 'code_generated')                                              AS generated30d,
          COUNT(DISTINCT user_id) FILTER (WHERE kind = 'code_generated' AND user_id IS NOT NULL
                                          AND created_at >= NOW() - INTERVAL '7 days')                AS people7d,
          COUNT(DISTINCT user_id) FILTER (WHERE kind = 'code_generated' AND user_id IS NOT NULL)      AS people30d,
          COUNT(*) FILTER (WHERE kind = 'code_opened_sportybet')                                      AS opened30d,
          COUNT(*) FILTER (WHERE kind = 'code_rechecked')                                             AS rechecked30d
        FROM scraypr_events
        WHERE created_at >= NOW() - INTERVAL '30 days';
      `),
      db.execute<{ bucket: string; people: string }>(sql`
        SELECT bucket, COUNT(*) AS people FROM (
          SELECT user_id,
                 CASE WHEN MIN(created_at) >= NOW() - INTERVAL '7 days' THEN 'w7' ELSE 'w30' END AS bucket
          FROM scraypr_events
          WHERE kind = 'code_generated' AND user_id IS NOT NULL
            AND created_at >= NOW() - INTERVAL '30 days'
          GROUP BY user_id
          HAVING COUNT(DISTINCT created_at::date) >= 2
        ) t GROUP BY bucket;
      `),
      db.execute<{ day: string; generated: string; people: string }>(sql`
        SELECT to_char(created_at::date, 'YYYY-MM-DD') AS day,
               COUNT(*) AS generated,
               COUNT(DISTINCT user_id) AS people
        FROM scraypr_events
        WHERE kind = 'code_generated' AND created_at >= CURRENT_DATE - 13
        GROUP BY 1 ORDER BY 1;
      `),
    ]);

  const names = await db.execute<{ id: number; username: string }>(sql`SELECT id, username FROM scraypr_users;`);
  const nameById = new Map(names.rows.map((r) => [r.id, r.username]));

  return {
    generatedAt: new Date().toISOString(),
    retentionDays: retentionDays(),
    online: {
      now: n(onlineRes.rows[0]?.now),
      signedIn: n(onlineRes.rows[0]?.signed_in),
      visitors: n(onlineRes.rows[0]?.visitors),
    },
    totals: {
      users: n(usersRes.rows[0]?.total),
      newToday: n(usersRes.rows[0]?.today),
      new7d: n(usersRes.rows[0]?.week),
      visitsToday: n(visitsRes.rows[0]?.today),
      visits7d: n(visitsRes.rows[0]?.week),
      eventsToday: n(eventsRes.rows[0]?.hits),
    },
    countries: countryRes.rows.map((r) => ({
      country: r.country,
      visitors: n(r.visitors),
      signedIn: n(r.signed_in),
      online: n(r.on_now),
    })),
    cities: cityRes.rows.map((r) => ({ city: r.city, country: r.country, visitors: n(r.visitors) })),
    devices: deviceRes.rows.map((r) => ({ device: r.device, visits: n(r.visits) })),
    busy: pathRes.rows.map((r) => ({ path: r.path, hits: n(r.hits) })),
    events: kindRes.rows.map((r) => ({ kind: r.kind, hits: n(r.hits) })),
    recent: recentRes.rows.map((r) => ({
      id: n(r.id),
      at: r.at,
      who: r.user_id ? nameById.get(n(r.user_id)) ?? `user ${r.user_id}` : "visitor",
      userId: r.user_id ? n(r.user_id) : null,
      country: r.country,
      city: r.city,
      ip: r.ip,
      device: r.device,
      path: null,
    })),
    codesToday: n(codesRes.rows[0]?.hits),
    funnel: {
      generated7d: n(funnelRes.rows[0]?.generated7d),
      generated30d: n(funnelRes.rows[0]?.generated30d),
      peopleGenerating7d: n(funnelRes.rows[0]?.people7d),
      peopleGenerating30d: n(funnelRes.rows[0]?.people30d),
      repeatUsers7d: n(repeatRes.rows.find((r) => r.bucket === "w7")?.people),
      repeatUsers30d: n(repeatRes.rows.find((r) => r.bucket === "w30")?.people),
      opened30d: n(funnelRes.rows[0]?.opened30d),
      rechecked30d: n(funnelRes.rows[0]?.rechecked30d),
      daily: funnelDailyRes.rows.map((r) => ({
        day: r.day,
        generated: n(r.generated),
        people: n(r.people),
      })),
    },
  };
}

/** Rows created before Sportykit dropped tiers still say "Premium Member". */
export function normaliseTier(tier: string | null | undefined): string {
  const value = String(tier ?? "").trim();
  if (!value || /premium|elite|free/i.test(value)) return "Sportykit Member";
  return value;
}

export interface UserRow {
  id: number;
  username: string;
  email: string;
  tier: string;
  points: number;
  joined: string;
  country: string | null;
  city: string | null;
  ip: string | null;
  lastSeen: string | null;
  visits: number;
  online: boolean;
}

export async function listUsers(limit = 200): Promise<UserRow[]> {
  await ensureAnalyticsSchema();
  const res = await db.execute<{
    id: number; username: string; email: string; membership_tier: string; wallet_points: number;
    created_at: string; country: string | null; city: string | null; ip: string | null;
    last_seen: string | null; visits: string; online: boolean;
  }>(sql`
    SELECT u.id, u.username, u.email, u.membership_tier, u.wallet_points, u.created_at,
           v.country, v.city, v.ip, v.last_seen,
           COALESCE(v.hits, 0) AS visits,
           COALESCE(v.last_seen > NOW() - (${ONLINE_WINDOW_MINUTES} || ' minutes')::interval, FALSE) AS online
    FROM scraypr_users u
    LEFT JOIN LATERAL (
      SELECT country, city, ip, last_seen, hits FROM scraypr_visits
      WHERE user_id = u.id ORDER BY last_seen DESC LIMIT 1
    ) v ON TRUE
    ORDER BY u.created_at DESC LIMIT ${limit};
  `);
  return res.rows.map((r) => ({
    id: n(r.id),
    username: r.username,
    email: r.email,
    tier: normaliseTier(r.membership_tier),
    points: n(r.wallet_points),
    joined: r.created_at,
    country: r.country,
    city: r.city,
    ip: r.ip,
    lastSeen: r.last_seen,
    visits: n(r.visits),
    online: Boolean(r.online),
  }));
}

export async function listEvents(limit = 100): Promise<{ id: number; at: string; kind: string; detail: string | null; path: string | null; country: string | null; who: string }[]> {
  await ensureAnalyticsSchema();
  const res = await db.execute<{ id: string; at: string; kind: string; detail: string | null; path: string | null; country: string | null; user_id: string | null }>(sql`
    SELECT id, created_at AS at, kind, detail, path, country, user_id FROM scraypr_events
    ORDER BY created_at DESC LIMIT ${limit};
  `);
  const names = await db.execute<{ id: number; username: string }>(sql`SELECT id, username FROM scraypr_users;`);
  const nameById = new Map(names.rows.map((r) => [r.id, r.username]));
  return res.rows.map((r) => ({
    id: n(r.id),
    at: r.at,
    kind: r.kind,
    detail: r.detail,
    path: r.path,
    country: r.country,
    who: r.user_id ? nameById.get(n(r.user_id)) ?? `user ${r.user_id}` : "visitor",
  }));
}
