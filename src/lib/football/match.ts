/**
 * Joining two feeds that name the same club differently.
 *
 * ESPN says "Brighton & Hove Albion", SportyBet says "Brighton"; ESPN says
 * "Bayern Munich", SportyBet says "FC Bayern München". We never guess from the
 * name alone — a pair is only accepted when BOTH clubs resemble each other AND
 * the kick-off times are close, because two different matches between lookalike
 * clubs at the same hour is vanishingly rare.
 */

const STOP = new Set([
  "fc", "cf", "afc", "sc", "ac", "as", "ssc", "fk", "bk", "if", "sk", "cd", "ud", "sd", "rc", "rcd",
  "us", "ss", "ca", "cs", "fs", "nk", "sv", "tsv", "vfl", "vfb", "fsv", "tsg", "kv", "krc", "rsc",
  "club", "the", "de", "del", "la", "le", "los", "las", "1", "ii",
]);

/** Normalised full name → canonical name. Keys and values are already normalised. */
const ALIASES: Record<string, string> = {
  "man utd": "manchester united",
  "man united": "manchester united",
  "man city": "manchester city",
  spurs: "tottenham hotspur",
  tottenham: "tottenham hotspur",
  wolves: "wolverhampton wanderers",
  wolverhampton: "wolverhampton wanderers",
  "nottm forest": "nottingham forest",
  forest: "nottingham forest",
  newcastle: "newcastle united",
  "west ham": "west ham united",
  "leeds": "leeds united",
  "brighton": "brighton and hove albion",
  "inter milan": "inter",
  internazionale: "inter",
  "atletico madrid": "atletico",
  "atletico de madrid": "atletico",
  "paris saint germain": "psg",
  "paris sg": "psg",
  "bayern munich": "bayern",
  "bayern munchen": "bayern",
  "borussia monchengladbach": "gladbach",
  "borussia mgladbach": "gladbach",
  "borussia m gladbach": "gladbach",
  "monchengladbach": "gladbach",
  "rb leipzig": "leipzig",
  "bayer leverkusen": "leverkusen",
  "eintracht frankfurt": "frankfurt",
  "real betis": "betis",
  "athletic bilbao": "athletic club",
  "real sociedad": "sociedad",
  "sporting cp": "sporting lisbon",
  "sporting lisboa": "sporting lisbon",
  "fc porto": "porto",
  "sl benfica": "benfica",
  "ssc napoli": "napoli",
  "as roma": "roma",
  "olympique marseille": "marseille",
  "olympique lyonnais": "lyon",
  "olympique de marseille": "marseille",
  "as monaco": "monaco",
};

const normCache = new Map<string, string>();

export function normalizeTeamName(raw: string): string {
  const hit = normCache.get(raw);
  if (hit !== undefined) return hit;
  const value = computeNormalizedName(raw);
  if (normCache.size > 5000) normCache.clear();
  normCache.set(raw, value);
  return value;
}

function computeNormalizedName(raw: string): string {
  const base = (raw ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9 ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const core = base
    .split(" ")
    // 4-digit founding years ("1899 Hoffenheim") carry no signal
    .filter((t) => t && !STOP.has(t) && !/^(19|20)\d\d$/.test(t))
    .join(" ");
  // Aliases are checked on the full name AND on the name with club-type words
  // ("FC", "AFC", "SC"…) removed, so "FC Bayern München" finds "bayern munchen".
  return ALIASES[base] ?? ALIASES[core] ?? (core || base);
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  const m = a.length;
  const n = b.length;
  if (!m) return n;
  if (!n) return m;
  let prev = Array.from({ length: n + 1 }, (_, i) => i);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[n];
}

function tokensClose(a: string, b: string): boolean {
  if (a === b) return true;
  if (a.length >= 4 && b.length >= 4 && (a.startsWith(b) || b.startsWith(a))) return true;
  const longest = Math.max(a.length, b.length);
  return longest >= 5 && 1 - levenshtein(a, b) / longest >= 0.78;
}

/** 0..1 — how much two club names look like the same club. */
export function teamSimilarity(a: string, b: string): number {
  const na = normalizeTeamName(a);
  const nb = normalizeTeamName(b);
  if (!na || !nb) return 0;
  if (na === nb) return 1;
  const ta = na.split(" ");
  const tb = nb.split(" ");
  // Youth / women's / reserve sides must agree: "Mali U17" is not "Mali".
  const marker = (t: string[]) => t.filter((x) => /^(u\d\d|w|women|ii|iii|b|reserves?)$/.test(x)).sort().join();
  if (marker(ta) !== marker(tb)) return 0;
  const used = new Set<number>();
  let hit = 0;
  for (const x of ta) {
    const idx = tb.findIndex((y, i) => !used.has(i) && tokensClose(x, y));
    if (idx >= 0) {
      used.add(idx);
      hit++;
    }
  }
  const base = hit / Math.min(ta.length, tb.length);
  // Every token of the shorter name found in the longer one ("Inter" in "Inter
  // Miami") is strong evidence but not proof — keep it below an exact match.
  return base === 1 && ta.length !== tb.length ? 0.8 : base;
}

export interface MatchProbe {
  home: string;
  away: string;
  /** ms since epoch */
  kickoff: number;
}

/**
 * Score a candidate for a probe. 0 means "not the same match". The kick-off gate
 * is strict (±3h) and the names must both resemble each other.
 */
export function pairScore(probe: MatchProbe, cand: MatchProbe): number {
  const dt = Math.abs(probe.kickoff - cand.kickoff);
  if (dt > 3 * 3_600_000) return 0;
  const h = teamSimilarity(probe.home, cand.home);
  const a = teamSimilarity(probe.away, cand.away);
  if (h < 0.5 || a < 0.5) return 0;
  const timeBonus = dt <= 15 * 60_000 ? 0.15 : dt <= 60 * 60_000 ? 0.08 : 0;
  return (h + a) / 2 + timeBonus;
}
