import { sql } from "drizzle-orm";
import { db } from "@/db";

/**
 * Admin-managed stream links.
 *
 * The operator pastes a server URL per fixture (or per competition) into the
 * admin console; the Watch Live sheet then plays that URL instead of guessing.
 * Nothing is scraped and nothing is embedded without an explicit entry here.
 */

let ready = false;

export async function ensureStreamSchema() {
  if (ready) return;
  try {
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS scraypr_stream_links (
        id SERIAL PRIMARY KEY,
        match_id TEXT,
        home_team TEXT,
        away_team TEXT,
        league TEXT,
        label TEXT NOT NULL,
        url TEXT NOT NULL,
        kind TEXT NOT NULL DEFAULT 'hls',
        is_primary BOOLEAN NOT NULL DEFAULT TRUE,
        active BOOLEAN NOT NULL DEFAULT TRUE,
        created_at TIMESTAMP NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMP NOT NULL DEFAULT NOW()
      );
    `);
    await db.execute(sql`
      CREATE INDEX IF NOT EXISTS scraypr_stream_links_match_idx
        ON scraypr_stream_links (match_id);
    `);
    ready = true;
  } catch {
    // Leave `ready` false; callers treat a missing table as "no streams".
  }
}

export interface StreamLink {
  id: number;
  matchId: string | null;
  homeTeam: string | null;
  awayTeam: string | null;
  league: string | null;
  label: string;
  url: string;
  kind: "hls" | "mp4" | "iframe" | "external" | "youtube";
  isPrimary: boolean;
  active: boolean;
  createdAt: string;
}

function rowToLink(r: Record<string, unknown>): StreamLink {
  return {
    id: Number(r.id),
    matchId: (r.match_id as string) ?? null,
    homeTeam: (r.home_team as string) ?? null,
    awayTeam: (r.away_team as string) ?? null,
    league: (r.league as string) ?? null,
    label: r.label as string,
    url: r.url as string,
    kind: (r.kind as StreamLink["kind"]) ?? "hls",
    isPrimary: Boolean(r.is_primary),
    active: Boolean(r.active),
    createdAt: new Date(r.created_at as string).toISOString(),
  };
}

function guessKind(url: string): StreamLink["kind"] {
  // A YouTube live match plays in YouTube's own player — never re-hosted.
  if (/(?:youtube\.com|youtu\.be)/i.test(url)) return "youtube";
  if (/\.m3u8(\?|$)/i.test(url)) return "hls";
  if (/\.mp4(\?|$)/i.test(url)) return "mp4";
  return "external";
}

export async function listStreams(): Promise<StreamLink[]> {
  await ensureStreamSchema();
  const res = await db.execute(sql`
    SELECT * FROM scraypr_stream_links ORDER BY updated_at DESC, id DESC LIMIT 300
  `);
  return res.rows.map(rowToLink);
}

/** Links an operator has attached to this fixture — primary first. */
export async function streamsForMatch(params: {
  matchId?: string | null;
  home?: string | null;
  away?: string | null;
  league?: string | null;
}): Promise<StreamLink[]> {
  await ensureStreamSchema();

  /**
   * Resolution order, most specific first:
   *   1. this exact fixture      (match_id, or home vs away)
   *   2. this competition        (league only)
   *   3. the operator's catch-all (no fixture, no league) — the "if I didn't set
   *      one for this match, use my other servers" case.
   * If the operator stored nothing at all we return [] and the UI falls back to
   * the official broadcaster links.
   */
  try {
    /**
     * NOTE: drizzle numbers every interpolated value itself, so hand-written
     * `$1` placeholders collide with its own numbering and the query silently
     * matches nothing. Every value below is interpolated where it is used.
     */
    const matchId = params.matchId ?? null;
    const home = params.home ?? null;
    const away = params.away ?? null;
    const league = params.league ?? null;

    const res = await db.execute(sql`
      SELECT id, match_id, home_team, away_team, league, label, url, kind,
             is_primary, active, created_at, COALESCE(rank, 9) AS rank
      FROM (
        SELECT *,
          CASE
            WHEN (${matchId}::text IS NOT NULL AND match_id = ${matchId}::text) THEN 0
            WHEN (${home}::text IS NOT NULL AND ${away}::text IS NOT NULL
                  AND LOWER(home_team) = LOWER(${home}::text)
                  AND LOWER(away_team) = LOWER(${away}::text)) THEN 0
            WHEN (${league}::text IS NOT NULL AND match_id IS NULL AND home_team IS NULL
                  AND LOWER(league) = LOWER(${league}::text)) THEN 1
            WHEN (match_id IS NULL AND home_team IS NULL AND league IS NULL) THEN 2
            ELSE 9
          END AS rank
        FROM scraypr_stream_links
        WHERE active = TRUE
          AND (
            (${matchId}::text IS NOT NULL AND match_id = ${matchId}::text)
            OR (${home}::text IS NOT NULL AND ${away}::text IS NOT NULL
                AND LOWER(home_team) = LOWER(${home}::text)
                AND LOWER(away_team) = LOWER(${away}::text))
            OR (${league}::text IS NOT NULL AND match_id IS NULL AND home_team IS NULL
                AND LOWER(league) = LOWER(${league}::text))
            OR (match_id IS NULL AND home_team IS NULL AND league IS NULL)
          )
      ) ranked
      ORDER BY rank ASC, is_primary DESC, updated_at DESC
      LIMIT 10
    `);
    return res.rows.map(rowToLink);
  } catch (err) {
    // No database (or no table yet) must never break the watch sheet.
    console.error("[streams] lookup failed", (err as Error)?.message);
    return [];
  }
}

export async function addStream(input: {
  matchId?: string | null;
  homeTeam?: string | null;
  awayTeam?: string | null;
  league?: string | null;
  label: string;
  url: string;
  kind?: StreamLink["kind"];
  isPrimary?: boolean;
}): Promise<StreamLink> {
  await ensureStreamSchema();

  if (!/^https?:\/\//i.test(input.url)) {
    throw new Error("The link must start with http:// or https://");
  }

  const kind = input.kind ?? guessKind(input.url);
  const res = await db.execute(sql`
    INSERT INTO scraypr_stream_links
      (match_id, home_team, away_team, league, label, url, kind, is_primary, active)
    VALUES (
      ${input.matchId ?? null}, ${input.homeTeam ?? null}, ${input.awayTeam ?? null},
      ${input.league ?? null}, ${input.label}, ${input.url}, ${kind},
      ${input.isPrimary ?? true}, TRUE
    )
    RETURNING *
  `);
  return rowToLink(res.rows[0]);
}

export async function updateStream(
  id: number,
  patch: { label?: string; url?: string; active?: boolean; isPrimary?: boolean }
): Promise<StreamLink | null> {
  await ensureStreamSchema();
  const res = await db.execute(sql`
    UPDATE scraypr_stream_links SET
      label = COALESCE(${patch.label ?? null}, label),
      url = COALESCE(${patch.url ?? null}, url),
      active = COALESCE(${patch.active ?? null}, active),
      is_primary = COALESCE(${patch.isPrimary ?? null}, is_primary),
      updated_at = NOW()
    WHERE id = ${id}
    RETURNING *
  `);
  return res.rows[0] ? rowToLink(res.rows[0]) : null;
}

export async function deleteStream(id: number) {
  await ensureStreamSchema();
  await db.execute(sql`DELETE FROM scraypr_stream_links WHERE id = ${id}`);
}
