/**
 * Competition registry.
 *
 * `espn-leagues.json` maps every ESPN soccer league id to its official name
 * (220 competitions, generated from ESPN's own league index). On top of that,
 * the competitions Scraypr users care about most get a stable id and a sort
 * priority, so the Fixtures screen leads with the Premier League and the
 * Champions League instead of an alphabetical wall of 60 competitions.
 */

import ESPN_LEAGUES from "./espn-leagues.json";
import type { FixtureLeague } from "./types";

interface EspnLeagueRow {
  slug: string;
  name: string;
  abbr: string | null;
}
const TABLE = ESPN_LEAGUES as Record<string, EspnLeagueRow>;

/** ESPN league id → our stable id, display names and priority. */
const FEATURED: Record<string, { id: string; name: string; short: string; priority: number; slug: string }> = {
  "700": { id: "premier-league", name: "Premier League", short: "EPL", priority: 1, slug: "eng.1" },
  "740": { id: "laliga", name: "LaLiga", short: "LaLiga", priority: 2, slug: "esp.1" },
  "730": { id: "serie-a", name: "Serie A", short: "Serie A", priority: 3, slug: "ita.1" },
  "720": { id: "bundesliga", name: "Bundesliga", short: "Bundesliga", priority: 4, slug: "ger.1" },
  "710": { id: "ligue-1", name: "Ligue 1", short: "Ligue 1", priority: 5, slug: "fra.1" },
  "775": { id: "ucl", name: "UEFA Champions League", short: "UCL", priority: 6, slug: "uefa.champions" },
  "776": { id: "uel", name: "UEFA Europa League", short: "UEL", priority: 7, slug: "uefa.europa" },
  "20296": { id: "uecl", name: "UEFA Conference League", short: "UECL", priority: 8, slug: "uefa.europa.conf" },
  "8345": { id: "npfl", name: "Nigerian Professional League", short: "NPFL", priority: 9, slug: "nga.1" },
  "2391": { id: "caf-cl", name: "CAF Champions League", short: "CAF CL", priority: 10, slug: "caf.champions" },
  "18000": { id: "caf-cc", name: "CAF Confederation Cup", short: "CAF CC", priority: 11, slug: "caf.confed" },
  "3908": { id: "afcon", name: "Africa Cup of Nations", short: "AFCON", priority: 12, slug: "caf.nations" },
  "3914": { id: "championship", name: "EFL Championship", short: "Championship", priority: 13, slug: "eng.2" },
  "3918": { id: "fa-cup", name: "FA Cup", short: "FA Cup", priority: 14, slug: "eng.fa" },
  "3920": { id: "carabao-cup", name: "Carabao Cup", short: "Carabao", priority: 15, slug: "eng.league_cup" },
  "725": { id: "eredivisie", name: "Eredivisie", short: "Eredivisie", priority: 16, slug: "ned.1" },
  "715": { id: "primeira-liga", name: "Primeira Liga", short: "Primeira", priority: 17, slug: "por.1" },
  "735": { id: "scottish-premiership", name: "Scottish Premiership", short: "SPFL", priority: 18, slug: "sco.1" },
  "3946": { id: "super-lig", name: "Süper Lig", short: "Süper Lig", priority: 19, slug: "tur.1" },
  "21231": { id: "saudi-pro-league", name: "Saudi Pro League", short: "Saudi PL", priority: 20, slug: "ksa.1" },
  "770": { id: "mls", name: "MLS", short: "MLS", priority: 21, slug: "usa.1" },
  "630": { id: "brasileirao", name: "Brasileirão Série A", short: "Brasileirão", priority: 22, slug: "bra.1" },
  "760": { id: "liga-mx", name: "Liga MX", short: "Liga MX", priority: 23, slug: "mex.1" },
  "745": { id: "liga-profesional", name: "Argentine Liga Profesional", short: "Argentina", priority: 24, slug: "arg.1" },
  "3901": { id: "belgian-pro-league", name: "Belgian Pro League", short: "Belgium", priority: 25, slug: "bel.1" },
  "2395": { id: "nations-league", name: "UEFA Nations League", short: "Nations Lg", priority: 26, slug: "uefa.nations" },
};

/** Competitions that have a league table (standings) on the Tables tab. */
export const TABLE_LEAGUES: { id: string; espnId: string }[] = [
  { id: "premier-league", espnId: "700" },
  { id: "laliga", espnId: "740" },
  { id: "serie-a", espnId: "730" },
  { id: "bundesliga", espnId: "720" },
  { id: "ligue-1", espnId: "710" },
  { id: "npfl", espnId: "8345" },
  { id: "championship", espnId: "3914" },
  { id: "eredivisie", espnId: "725" },
  { id: "primeira-liga", espnId: "715" },
  { id: "scottish-premiership", espnId: "735" },
  { id: "super-lig", espnId: "3946" },
  { id: "saudi-pro-league", espnId: "21231" },
  { id: "mls", espnId: "770" },
  { id: "brasileirao", espnId: "630" },
  { id: "liga-mx", espnId: "760" },
];

function slugify(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

/** Pull the ESPN league id out of an event uid like "s:600~l:740~e:401882786". */
export function espnLeagueIdFromUid(uid: string | undefined | null): string | null {
  const m = /~l:(\d+)/.exec(uid ?? "");
  return m ? m[1] : null;
}

/** "2026-27-saudi-pro-league" → "Saudi Pro League"; generic stage slugs → null. */
export function nameFromSeasonSlug(slug: string | undefined | null): string | null {
  const rest = (slug ?? "").replace(/^\d{4}(-\d{2,4})?-/, "").replace(/-\d{4}(-\d{2,4})?$/, "");
  if (!rest || /^(regular-season|group-stage|league-phase|round-of-\d+|quarterfinals?|semifinals?|finals?|playoffs?.*|knockout.*|apertura|clausura|torneo.*|second-stage|first-stage|promotion.*|relegation.*)$/.test(rest)) return null;
  return rest
    .split("-")
    .map((w) => (w.length <= 2 ? w.toUpperCase() : w[0].toUpperCase() + w.slice(1)))
    .join(" ");
}

export function leagueForEspnId(espnId: string | null, seasonSlug?: string | null): FixtureLeague {
  const seasonName = nameFromSeasonSlug(seasonSlug);
  if (!espnId) {
    return { id: "football", name: "Football", short: "Football", espnId: null, slug: null, priority: 100 };
  }
  const featured = FEATURED[espnId];
  const row = TABLE[espnId];
  if (featured) {
    return { ...featured, espnId };
  }
  const name = row?.name ?? seasonName ?? "Football";
  return {
    id: row ? slugify(row.slug || name) : slugify(name) !== "football" ? slugify(name) : `espn-${espnId}`,
    name,
    short: row?.abbr && row.abbr.length <= 16 ? row.abbr : name,
    espnId,
    slug: row?.slug ?? null,
    priority: 100,
  };
}

/** The league ESPN uses for a given Scraypr league id (for standings lookups). */
export function leagueById(id: string): FixtureLeague | null {
  const hit = Object.entries(FEATURED).find(([, f]) => f.id === id);
  if (hit) return leagueForEspnId(hit[0]);
  const row = Object.entries(TABLE).find(([, r]) => slugify(r.slug) === id);
  return row ? leagueForEspnId(row[0]) : null;
}

/**
 * SportyBet tournament names → registry. SportyBet names are PER COUNTRY — there
 * is a "Premier League" in England, Armenia, Tanzania, Seychelles… — so a name
 * only maps to a featured league when its country matches too.
 * Used only for matches ESPN does not cover.
 */
const SPORTY_ALIASES: { name: RegExp; category: RegExp; espnId: string }[] = [
  { name: /^premier league$/i, category: /^england$/i, espnId: "700" },
  { name: /^la ?liga$/i, category: /^spain$/i, espnId: "740" },
  { name: /^serie a$/i, category: /^italy$/i, espnId: "730" },
  { name: /^bundesliga$/i, category: /^germany$/i, espnId: "720" },
  { name: /^ligue 1$/i, category: /^france$/i, espnId: "710" },
  { name: /^championship$/i, category: /^england$/i, espnId: "3914" },
  { name: /^fa cup$/i, category: /^england$/i, espnId: "3918" },
  { name: /^eredivisie$/i, category: /^netherlands$/i, espnId: "725" },
  { name: /^(liga portugal|primeira liga)$/i, category: /^portugal$/i, espnId: "715" },
  { name: /^super lig$/i, category: /^turkey$/i, espnId: "3946" },
  { name: /champions league$/i, category: /international clubs|^uefa|^europe/i, espnId: "775" },
  { name: /europa league$/i, category: /international clubs|^uefa|^europe/i, espnId: "776" },
  { name: /conference league$/i, category: /international clubs|^uefa|^europe/i, espnId: "20296" },
  { name: /^caf champions league$/i, category: /international clubs|^africa/i, espnId: "2391" },
  { name: /^caf confederation cup$/i, category: /international clubs|^africa/i, espnId: "18000" },
  { name: /npfl|premier league|professional football league|premier football league/i, category: /^nigeria$/i, espnId: "8345" },
];

/** Names that exist in many countries get the country appended so they stay unambiguous. */
const GENERIC_NAME = /^(premier league|first league|second league|super league|championship|liga \d|division \d|league cup|cup|liga|serie [a-z])$/i;

export function leagueForSportyName(tournament: string, category?: string): FixtureLeague {
  const name = (tournament || "").trim();
  const country = (category ?? "").trim();
  for (const a of SPORTY_ALIASES) {
    if (a.name.test(name) && a.category.test(country)) return leagueForEspnId(a.espnId);
  }
  const base = name || "Football";
  const label = country && GENERIC_NAME.test(base) ? `${base} (${country})` : base;
  return {
    id: slugify(`${country} ${base}`) || "football",
    name: label,
    short: label,
    espnId: null,
    slug: null,
    priority: 100,
  };
}
