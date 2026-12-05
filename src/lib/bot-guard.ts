import { sql } from "drizzle-orm";
import { db } from "@/db";

/**
 * Bot guard.
 *
 * Turnstile answers "is the browser a robot". This answers "is the movement
 * strange": the same IP opening dozens of accounts, a user agent that announces
 * itself as a script, a POST with no language and no referer, a password being
 * tried against many emails. Every request that touches authentication is
 * scored here, stored, and — when the score is high — refused before the
 * password is even compared.
 */

let ready = false;

async function ensureBotSchema(): Promise<void> {
  if (ready) return;
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS scraypr_bot_events (
      id SERIAL PRIMARY KEY,
      at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      kind TEXT NOT NULL,
      action TEXT NOT NULL,
      ip TEXT,
      country TEXT,
      user_agent TEXT,
      email TEXT,
      score INTEGER NOT NULL DEFAULT 0,
      reasons TEXT,
      blocked BOOLEAN NOT NULL DEFAULT FALSE
    )
  `);
  await db.execute(sql`
    CREATE INDEX IF NOT EXISTS scraypr_bot_events_at_idx ON scraypr_bot_events (at)
  `);
  ready = true;
}

export interface BotVerdict {
  /** 0 = clean, higher = stranger. */
  score: number;
  reasons: string[];
  /** Named pieces of evidence, kept for the audit script. */
  facts: { ip: string | null; country: string | null; userAgent: string | null; email: string | null };
  /** True when the request must not proceed. */
  blocked: boolean;
}

const SCRIPT_UA = /(curl|wget|python|java\/|okhttp|go-http|node-fetch|axios|scrapy|bot|spider|crawler|headless|phantom|selenium|puppeteer|playwright)/i;

function headerFacts(req: Request) {
  const h = req.headers;
  return {
    ip:
      h.get("cf-connecting-ip") ??
      h.get("x-real-ip") ??
      h.get("x-forwarded-for")?.split(",")[0]?.trim() ??
      null,
    country: h.get("cf-ipcountry") ?? null,
    userAgent: h.get("user-agent"),
    language: h.get("accept-language"),
    referer: h.get("referer"),
  };
}

/**
 * Score one authentication attempt. `email` lets us notice a script that tries
 * one password across many accounts (or many passwords on one account).
 */
export async function assessAuthAttempt(req: Request, action: string, email?: string | null): Promise<BotVerdict> {
  await ensureBotSchema();
  const facts = headerFacts(req);
  const reasons: string[] = [];
  let score = 0;

  const ua = facts.userAgent ?? "";
  if (!ua) {
    score += 40;
    reasons.push("no user agent");
  } else if (SCRIPT_UA.test(ua)) {
    score += 45;
    reasons.push("script user agent");
  }
  if (!facts.language) {
    score += 15;
    reasons.push("no accept-language");
  }
  if (action !== "signup" && !facts.referer) {
    score += 5;
    reasons.push("no referer");
  }

  if (facts.ip) {
    try {
      const res = await db.execute<{ recent: number; emails: number; failed: number }>(sql`
        SELECT
          COUNT(*) FILTER (WHERE at > NOW() - INTERVAL '10 minutes')::int AS recent,
          COUNT(DISTINCT email) FILTER (WHERE at > NOW() - INTERVAL '1 hour')::int AS emails,
          COUNT(*) FILTER (WHERE at > NOW() - INTERVAL '15 minutes' AND reasons LIKE '%bad password%')::int AS failed
        FROM scraypr_bot_events
        WHERE ip = ${facts.ip}
      `);
      const row = res.rows[0];
      if ((row?.recent ?? 0) >= 25) {
        score += 35;
        reasons.push("high velocity from ip");
      } else if ((row?.recent ?? 0) >= 10) {
        score += 15;
        reasons.push("busy ip");
      }
      if ((row?.emails ?? 0) >= 5) {
        score += 30;
        reasons.push("many emails from ip");
      }
      if ((row?.failed ?? 0) >= 8) {
        score += 25;
        reasons.push("repeated failures from ip");
      }
    } catch {
      /* the guard must never be the reason a login fails */
    }
  }

  return {
    score,
    reasons,
    facts: { ip: facts.ip, country: facts.country, userAgent: facts.userAgent, email: email ?? null },
    // 60 is deliberately high: a password manager, a corporate proxy or an old
    // browser must never be caught by this. It is aimed at scripts, not people.
    blocked: score >= 60,
  };
}

export async function logBotEvent(input: {
  kind: string;
  action: string;
  verdict: BotVerdict;
  blocked: boolean;
}): Promise<void> {
  try {
    await ensureBotSchema();
    await db.execute(sql`
      INSERT INTO scraypr_bot_events (kind, action, ip, country, user_agent, email, score, reasons, blocked)
      VALUES (
        ${input.kind}, ${input.action}, ${input.verdict.facts.ip}, ${input.verdict.facts.country},
        ${input.verdict.facts.userAgent}, ${input.verdict.facts.email},
        ${input.verdict.score}, ${input.verdict.reasons.join(", ")}, ${input.blocked}
      )
    `);
  } catch (error) {
    console.error("bot event log failed:", error instanceof Error ? error.message : error);
  }
}

/** The same-IP budget for anything that creates an account or opens a session. */
export async function tooManyAttempts(req: Request, action: string, limit: number, windowMinutes = 10): Promise<boolean> {
  const facts = headerFacts(req);
  if (!facts.ip) return false;
  try {
    await ensureBotSchema();
    const res = await db.execute<{ n: number }>(sql`
      SELECT COUNT(*)::int AS n FROM scraypr_bot_events
      WHERE ip = ${facts.ip} AND action = ${action}
        AND at > NOW() - (${windowMinutes} || ' minutes')::interval
    `);
    return (res.rows[0]?.n ?? 0) >= limit;
  } catch {
    return false;
  }
}

export interface BotEventRow {
  id: number;
  at: string;
  kind: string;
  action: string;
  ip: string | null;
  country: string | null;
  userAgent: string | null;
  email: string | null;
  score: number;
  reasons: string | null;
  blocked: boolean;
}

export async function listBotEvents(limit = 200): Promise<BotEventRow[]> {
  await ensureBotSchema();
  const res = await db.execute<Record<string, unknown>>(sql`
    SELECT id, at, kind, action, ip, country, user_agent AS "userAgent", email, score, reasons, blocked
    FROM scraypr_bot_events
    ORDER BY at DESC
    LIMIT ${limit}
  `);
  return res.rows.map((r) => ({
    id: Number(r.id),
    at: new Date(String(r.at)).toISOString(),
    kind: String(r.kind),
    action: String(r.action),
    ip: r.ip ? String(r.ip) : null,
    country: r.country ? String(r.country) : null,
    userAgent: r.userAgent ? String(r.userAgent) : null,
    email: r.email ? String(r.email) : null,
    score: Number(r.score ?? 0),
    reasons: r.reasons ? String(r.reasons) : null,
    blocked: Boolean(r.blocked),
  }));
}
