import { NextResponse } from "next/server";
import { readObject } from "@/lib/r2";
import { readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { join } from "node:path";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/clubs?q=arsenal&country=England&limit=40
 * GET /api/clubs?id=Q9617                     → one club
 *
 * The directory itself is a static JSON file built by
 * `scripts/build-world-clubs.ts` from Wikidata (CC0), so this route only
 * filters and paginates — it never hits the network at request time.
 */
interface Club {
  id: string;
  name: string;
  country: string;
  league: string | null;
  logo: string | null;
  founded: string | null;
  stadium: string | null;
  city: string | null;
  site: string | null;
}

let cache: Club[] | null = null;

/**
 * Crest override table: Wikidata id -> our own R2 copy (`scripts/crest-map`).
 * Wikidata's Special:FilePath URL is an HTML redirect page, so an <img> pointed
 * straight at it often paints nothing. Every club we have copied is rewritten to
 * a real PNG we serve ourselves; the rest keep their original file-page URL.
 */
let crests: Record<string, string> = {};
let crestsAt = 0;
const CREST_TTL = 10 * 60 * 1000;

async function loadCrests(): Promise<Record<string, string>> {
  if (crestsAt && Date.now() - crestsAt < CREST_TTL) return crests;
  const merged: Record<string, string> = {};
  try {
    const raw = await readFile(join(process.cwd(), "public", "data", "club-crests.json"), "utf8");
    Object.assign(merged, JSON.parse(raw) as Record<string, string>);
  } catch {
    // No bundled map: fine, the live index below may still have entries.
  }
  try {
    // Every club whose badge was resolved ahead of time (crestwork/resolve_wiki.py)
    // — the bulk of the directory, served as part of the app's own data.
    const raw = await readFile(join(process.cwd(), "public", "data", "wiki-crests.json"), "utf8");
    Object.assign(merged, JSON.parse(raw) as Record<string, string>);
  } catch {
    // No resolved table is fine: the live lookup below still covers what is asked
    // for at request time.
  }
  try {
    // The live index lives next to the copied crests, so adding a crest later
    // does not need another deploy.
    const { bytes } = await readObject("scraypr/crests2/index.json");
    if (bytes) {
      const text = new TextDecoder().decode(bytes);
      Object.assign(merged, JSON.parse(text) as Record<string, string>);
    }
  } catch {
    // Missing index is not an error.
  }
  crests = merged;
  crestsAt = Date.now();
  return crests;
}

/**
 * Last-resort crest for a club the library has no file for: its own English
 * Wikipedia article's lead image, served through our media proxy so the app
 * still never hotlinks a third-party host.
 *
 * Results are memoised (successes and misses) and the lookup is bounded by a
 * timeout, so a slow Wikipedia never stalls the directory.
 */
const wikiCache = new Map<string, string | null>();

/**
 * Wikipedia article titles whose name differs from the directory's. The
 * directory carries the club's common name ("Celtic", "Boca Juniors"), while
 * the article with the crest is titled differently ("Celtic F.C."). Without
 * these aliases the lead-image lookup lands on a disambiguation page and the
 * club renders with no badge.
 */
const WIKI_ALIASES: Record<string, string> = {
  celtic: "Celtic F.C.",
  rangers: "Rangers F.C.",
  "boca juniors": "Boca Juniors",
  "river plate": "Club Atlético River Plate",
  benfica: "S.L. Benfica",
  galatasaray: "Galatasaray S.K.",
  fenerbahce: "Fenerbahçe S.K. (football)",
  "fenerbahçe": "Fenerbahçe S.K. (football)",
  persepolis: "Persepolis F.C.",
  "espérance": "Espérance Sportive de Tunis",
  "esperance": "Espérance Sportive de Tunis",
  "raja casablanca": "Raja CA",
  "wydad ac": "Wydad AC",
  "simba sc": "Simba S.C.",
  "tp mazembe": "TP Mazembe",
  "tigres": "Tigres UANL",
  "urawa red diamonds": "Urawa Red Diamonds",
  "auckland city": "Auckland City FC",
  "inter miami": "Inter Miami CF",
  "la galaxy": "LA Galaxy",
  "kaizer chiefs": "Kaizer Chiefs F.C.",
  "mamelodi sundowns": "Mamelodi Sundowns F.C.",
  "al ahly": "Al Ahly SC",
  "al-nassr": "Al Nassr FC",
  "al nassr": "Al Nassr FC",
  "al hilal": "Al Hilal SFC",
  zamalek: "Zamalek SC",
};

/**
 * The article title for a club, following the alias table first. A directory
 * name that is only part of the real title ("Al-Nassr", "Espérance") is matched
 * against the aliases too, so the lookup still finds the badge.
 */
function wikiTitle(name: string): string {
  const norm = (s: string) => s.trim().toLowerCase().replace(/[.\-]/g, " ").replace(/\s+/g, " ");
  const key = norm(name);
  for (const [alias, title] of Object.entries(WIKI_ALIASES)) {
    if (norm(alias) === key) return title;
  }
  return name;
}

/** Lead image of one article; a disambiguation page never yields a crest. */
async function leadImageOf(title: string): Promise<string | null> {
  try {
    const res = await fetch(
      `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(
        title.replace(/ /g, "_")
      )}?redirect=true`,
      {
        headers: { "User-Agent": "SportykitBot/1.0 (+https://scraypr.vercel.app)" },
        signal: AbortSignal.timeout(3500),
        cache: "no-store",
      }
    );
    if (!res.ok) return null;
    const data = (await res.json()) as {
      type?: string;
      originalimage?: { source?: string };
      thumbnail?: { source?: string };
    };
    if (data.type === "disambiguation") return null;
    return data.thumbnail?.source ?? data.originalimage?.source ?? null;
  } catch {
    return null;
  }
}

/**
 * The club's article: the name as written, then the usual football suffixes,
 * then Wikipedia's own search. Only an article whose type is not a
 * disambiguation page is accepted, so a club never inherits a page with no badge.
 */
async function wikipediaLeadImage(
  name: string
): Promise<{ title: string; src: string } | null> {
  const candidates = [wikiTitle(name)];
  if (!/(f\.?c\.?|s\.?c\.?|club|cf)$/i.test(name)) {
    candidates.push(`${name} F.C.`, `${name} (football club)`, `${name} S.C.`);
  }
  for (const title of candidates) {
    const hit = await leadImageOf(title);
    if (hit) return { title, src: hit };
  }
  try {
    const res = await fetch(
      `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
        `${name} football club`
      )}&srlimit=3&format=json&origin=*`,
      {
        headers: { "User-Agent": "SportykitBot/1.0 (+https://scraypr.vercel.app)" },
        signal: AbortSignal.timeout(3500),
        cache: "no-store",
      }
    );
    if (!res.ok) return null;
    const data = (await res.json()) as { query?: { search?: { title?: string }[] } };
    for (const row of data.query?.search ?? []) {
      if (!row.title) continue;
      const hit = await leadImageOf(row.title);
      if (hit) return { title: row.title, src: hit };
    }
    return null;
  } catch {
    return null;
  }
}

async function wikipediaCrest(name: string): Promise<string | null> {
  const key = name.toLowerCase();
  if (wikiCache.has(key)) return wikiCache.get(key)!;
  const hit = await wikipediaLeadImage(name);
  // The URL names the article we actually resolved, so the proxy fetches exactly
  // the file Wikipedia served.
  const proxied = hit
    ? `/api/crest/${encodeURIComponent(hit.title)}?src=${encodeURIComponent(hit.src)}`
    : null;
  wikiCache.set(key, proxied);
  return proxied;
}

/**
 * Resolve a crest path for this build.
 *
 * `/media/...` means "our own file". When the file is in the static bundle the
 * path is served directly; when it is not (the full library lives in object
 * storage), the same key goes through the media proxy, which reads the file off
 * disk or falls back to storage. Either way the club gets a badge instead of a
 * path that 404s.
 */
function resolveCrest(path: string | undefined): string | null {
  if (!path) return null;
  const m = /^\/media\/(.+)$/.exec(path);
  if (!m) return path;
  try {
    if (existsSync(join(process.cwd(), "public", "media", m[1]))) return path;
  } catch {
    // Fall through to the media proxy.
  }
  return `/api/media/${m[1]}`;
}

function withCrest(club: Club, map: Record<string, string>): Club {
  return { ...club, logo: resolveCrest(map[club.id]) };
}


/** Fill in the remaining crests in parallel, eight clubs at a time. */
async function withFallbackCrests(page: Club[], map: Record<string, string>): Promise<Club[]> {
  const needs = page.filter((c) => !map[c.id] && !c.logo?.startsWith("/media"));
  if (!needs.length) return page;
  const found = new Map<string, string>();
  let cursor = 0;
  const workers = Array.from({ length: 8 }, async () => {
    while (cursor < needs.length) {
      const club = needs[cursor++];
      const crest = await wikipediaCrest(club.name);
      if (crest) found.set(club.id, crest);
    }
  });
  await Promise.all(workers);
  return page.map((c) => (found.has(c.id) ? { ...c, logo: found.get(c.id)! } : c));
}

async function loadClubs(): Promise<Club[]> {
  if (cache) return cache;
  const raw = await readFile(join(process.cwd(), "public", "data", "world-clubs.json"), "utf8");
  cache = JSON.parse(raw) as Club[];
  return cache;
}

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const [rawClubs, crestMap] = await Promise.all([loadClubs(), loadCrests()]);
    const clubs = Object.keys(crestMap).length
      ? rawClubs.map((c) => withCrest(c, crestMap))
      : rawClubs;

    const id = url.searchParams.get("id");
    if (id) {
      const club = clubs.find((c) => c.id === id);
      if (!club) {
        return NextResponse.json({ status: "not_found" }, { status: 404 });
      }
      return NextResponse.json({ status: "ok", club });
    }

    const q = (url.searchParams.get("q") ?? "").trim().toLowerCase();
    const country = (url.searchParams.get("country") ?? "").trim();
    const limit = Math.min(Number(url.searchParams.get("limit") ?? 40) || 40, 200);
    const offset = Math.max(Number(url.searchParams.get("offset") ?? 0) || 0, 0);

    let hit = clubs;
    if (country) hit = hit.filter((c) => c.country === country);
    if (q) {
      hit = hit.filter(
        (c) =>
          c.name.toLowerCase().includes(q) ||
          (c.league ?? "").toLowerCase().includes(q) ||
          c.country.toLowerCase().includes(q)
      );
      // Prefix matches first — typing "ars" should lead with Arsenal.
      hit = [...hit].sort((a, b) => {
        const ap = a.name.toLowerCase().startsWith(q) ? 0 : 1;
        const bp = b.name.toLowerCase().startsWith(q) ? 0 : 1;
        return ap - bp || a.name.localeCompare(b.name);
      });
    }

    // Keep the countries that actually have clubs here, most-populated first, so
    // Nigeria/Brazil/England are one tap away instead of buried alphabetically.
    const counts = new Map<string, number>();
    for (const c of clubs) counts.set(c.country, (counts.get(c.country) ?? 0) + 1);
    const countries = [...counts.keys()].sort((a, b) => {
      const diff = (counts.get(b) ?? 0) - (counts.get(a) ?? 0);
      return diff !== 0 ? diff : a.localeCompare(b);
    });

    return NextResponse.json({
      status: "ok",
      total: clubs.length,
      matched: hit.length,
      offset,
      results: await withFallbackCrests(hit.slice(offset, offset + limit), crestMap),
      countries,
    });
  } catch (error) {
    console.error("clubs route failed", error);
    return NextResponse.json(
      { status: "error", message: "Club directory unavailable." },
      { status: 500 }
    );
  }
}
