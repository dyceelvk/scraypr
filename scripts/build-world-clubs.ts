/**
 * Builds the Sportykit club directory — every football club in the world that
 * Wikidata knows about (CC0), plus a crest wherever Wikimedia Commons has one.
 *
 * Two SPARQL passes:
 *   1. clubs with a country AND a league  → ~18.4k rows, 215 countries
 *   2. the subset that has a logo (P154)   → crest URLs, joined on QID
 *
 * Run with: npx tsx scripts/build-world-clubs.ts
 * Output:   public/data/world-clubs.json
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const ENDPOINT = "https://query.wikidata.org/sparql";
const UA = "SportykitBot/1.0 (https://scraypr.vercel.app; contact@scraypr.app)";
const OUT = join(process.cwd(), "public", "data");

const CLUB_QUERY = `SELECT ?club ?name ?countryName ?leagueName ?founded ?stadiumName ?cityName ?site WHERE {
  ?club wdt:P31/wdt:P279* wd:Q476028 ;
        wdt:P17 ?country ;
        wdt:P118 ?league ;
        rdfs:label ?name .
  FILTER(LANG(?name) = "en")
  ?country rdfs:label ?countryName . FILTER(LANG(?countryName) = "en")
  ?league rdfs:label ?leagueName . FILTER(LANG(?leagueName) = "en")
  OPTIONAL { ?club wdt:P571 ?founded }
  OPTIONAL { ?club wdt:P115 ?stadium . ?stadium rdfs:label ?stadiumName . FILTER(LANG(?stadiumName) = "en") }
  OPTIONAL { ?club wdt:P131 ?city . ?city rdfs:label ?cityName . FILTER(LANG(?cityName) = "en") }
  OPTIONAL { ?club wdt:P856 ?site }
}`;

const LOGO_QUERY = `SELECT ?club ?logo WHERE {
  ?club wdt:P31/wdt:P279* wd:Q476028 ;
        wdt:P17 ?country ;
        wdt:P118 ?league ;
        wdt:P154 ?logo .
}`;

/** CSV keeps the 18k-row payload small; no nested JSON to walk. */
async function sparqlCsv(query: string): Promise<Record<string, string>[]> {
  const res = await fetch(`${ENDPOINT}?format=csv&query=${encodeURIComponent(query)}`, {
    headers: { "User-Agent": UA, Accept: "text/csv" },
  });
  if (!res.ok) throw new Error(`Wikidata ${res.status}: ${await res.text()}`);

  const text = await res.text();
  const lines = text.trim().split(/\r?\n/);
  const header = lines[0].split(",");
  const out: Record<string, string>[] = [];

  for (const line of lines.slice(1)) {
    // Values here never carry commas except in a few club names, so a simple
    // split with a quote-aware fallback is enough.
    const cells = line.match(/("([^"]|"")*"|[^,]*)(,|$)/g) ?? [];
    const row: Record<string, string> = {};
    header.forEach((h, i) => {
      row[h] = (cells[i] ?? "").replace(/,$/, "").replace(/^"|"$/g, "").replace(/""/g, '"');
    });
    out.push(row);
  }
  return out;
}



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

async function main() {
  mkdirSync(OUT, { recursive: true });

  console.log("Pass 1/2 — clubs with a country and a league…");
  const rows = await sparqlCsv(CLUB_QUERY);
  console.log(`  ${rows.length} rows`);

  console.log("Pass 2/2 — crests…");
  const logoRows = await sparqlCsv(LOGO_QUERY);
  const logos = new Map<string, string>();
  for (const r of logoRows) {
    const id = r.club.split("/").pop();
    if (id && r.logo) logos.set(id, `https:${r.logo.replace(/^http/, "")}`);
  }
  console.log(`  ${logos.size} crests`);

  const byId = new Map<string, Club>();
  for (const r of rows) {
    const id = r.club.split("/").pop() ?? r.club;
    const founded = r.founded ? r.founded.slice(0, 4) : null;
    const existing = byId.get(id);
    if (existing) {
      // OPTIONALs fan out into duplicates — fill gaps only.
      existing.stadium ??= r.stadiumName || null;
      existing.city ??= r.cityName || null;
      existing.site ??= r.site || null;
      existing.founded ??= founded;
      existing.logo ??= logos.get(id) ?? null;
      continue;
    }
    byId.set(id, {
      id,
      name: r.name,
      country: r.countryName,
      league: r.leagueName || null,
      logo: logos.get(id) ?? null,
      founded,
      stadium: r.stadiumName || null,
      city: r.cityName || null,
      site: r.site || null,
    });
  }

  const clubs = [...byId.values()].sort((a, b) => a.name.toLowerCase().localeCompare(b.name.toLowerCase()));
  writeFileSync(join(OUT, "world-clubs.json"), JSON.stringify(clubs));

  const countries = new Set(clubs.map((c) => c.country));
  const leagues = new Set(clubs.map((c) => c.league).filter(Boolean));
  const withLogo = clubs.filter((c) => c.logo).length;

  writeFileSync(
    join(OUT, "directory-meta.json"),
    JSON.stringify(
      {
        builtAt: new Date().toISOString(),
        source: "Wikidata (CC0) · crests via Wikimedia Commons",
        clubs: clubs.length,
        countries: countries.size,
        leagues: leagues.size,
        withCrest: withLogo,
      },
      null,
      2
    )
  );

  console.log(
    `\nDone. ${clubs.length} clubs · ${countries.size} countries · ${leagues.size} leagues · ${withLogo} crests`
  );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
