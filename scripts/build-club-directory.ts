/**
 * Builds the Sportykit club directory from TheSportsDB (thesportsdb.com).
 *
 * The public test key only returns 10 rows per call, so the crawl is split:
 *   • one request per country  (search_all_teams.php?s=Soccer&c=<country>)
 *   • then targeted searches for the biggest clubs so nothing important is missed
 *   • players are pulled per club (lookup_all_players.php?id=<teamId>)
 *
 * Run with:  npx tsx scripts/build-club-directory.ts
 *
 * Output: public/data/clubs.json + public/data/players/<clubId>.json
 * Badges stay as remote URLs — TheSportsDB's R2 image host is free and public,
 * and it keeps the bundle small.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const API = "https://www.thesportsdb.com/api/v1/json/123";
const OUT = join(process.cwd(), "public", "data");
const PLAYER_OUT = join(OUT, "players");

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

interface RawTeam {
  idTeam: string;
  strTeam: string;
  strTeamShort: string | null;
  strTeamAlternate: string | null;
  strBadge: string | null;
  strLogo: string | null;
  strBanner: string | null;
  strEquipment: string | null;
  strCountry: string | null;
  strLeague: string | null;
  strStadium: string | null;
  strLocation: string | null;
  strDescriptionEN: string | null;
  intFormedYear: string | null;
  strWebsite: string | null;
  strTwitter: string | null;
  strFacebook: string | null;
  strInstagram: string | null;
  strYoutube: string | null;
  strColour1: string | null;
  strColour2: string | null;
  strColour3: string | null;
  strKeywords: string | null;
  strSport?: string | null;
}

export interface Club {
  id: string;
  name: string;
  short: string;
  alt: string[];
  badge: string | null;
  logo: string | null;
  banner: string | null;
  kit: string | null;
  country: string;
  league: string;
  stadium: string | null;
  location: string | null;
  formed: string | null;
  colours: string[];
  website: string | null;
  social: { twitter?: string; facebook?: string; instagram?: string; youtube?: string };
  about: string | null;
}

export interface Player {
  id: string;
  name: string;
  position: string;
  number: string | null;
  nationality: string | null;
  born: string | null;
  photo: string | null;
  status: string | null;
  clubId: string;
  clubName: string;
}

/** Countries worth crawling first — every confederation is represented. */
const PRIORITY_COUNTRIES = [
  "England", "Spain", "Italy", "Germany", "France", "Portugal", "Netherlands",
  "Belgium", "Scotland", "Turkey", "Russia", "Ukraine", "Greece", "Switzerland",
  "Austria", "Denmark", "Sweden", "Norway", "Poland", "Romania", "Serbia",
  "Croatia", "Czech Republic", "Ireland", "Israel", "Cyprus", "Bulgaria",
  "Nigeria", "Ghana", "Egypt", "South Africa", "Morocco", "Algeria", "Tunisia",
  "Senegal", "Ivory Coast", "Cameroon", "Kenya", "Tanzania", "Uganda", "Zambia",
  "Zimbabwe", "Angola", "Ethiopia", "Sudan", "Libya", "Mali", "Guinea",
  "Burkina Faso", "Congo DR", "Brazil", "Argentina", "Uruguay", "Colombia",
  "Chile", "Peru", "Ecuador", "Paraguay", "Bolivia", "Venezuela", "Mexico",
  "United States", "Canada", "Costa Rica", "Honduras", "Jamaica", "Panama",
  "Japan", "South Korea", "China", "Australia", "Saudi Arabia", "Qatar",
  "United Arab Emirates", "Iran", "Iraq", "India", "Indonesia", "Thailand",
  "Vietnam", "Malaysia", "New Zealand",
];

/** Clubs that must exist even if a country crawl returns the 10-row cap. */
const MUST_HAVE_CLUBS = [
  "Arsenal", "Chelsea", "Manchester United", "Manchester City", "Liverpool",
  "Tottenham", "Newcastle", "Aston Villa", "Everton", "West Ham", "Leeds",
  "Real Madrid", "Barcelona", "Atletico Madrid", "Sevilla", "Valencia",
  "Juventus", "Inter Milan", "AC Milan", "Napoli", "Roma", "Lazio",
  "Bayern Munich", "Borussia Dortmund", "RB Leipzig", "Bayer Leverkusen",
  "Paris Saint-Germain", "Marseille", "Lyon", "Monaco", "Lille",
  "Benfica", "Porto", "Sporting CP", "Ajax", "PSV", "Feyenoord", "Anderlecht",
  "Celtic", "Rangers", "Galatasaray", "Fenerbahce", "Besiktas", "Olympiacos",
  "Zenit", "Shakhtar Donetsk", "Dinamo Zagreb", "Red Star Belgrade",
  "Al Ahly", "Zamalek", "Kaizer Chiefs", "Mamelodi Sundowns", "Enyimba",
  "Raja Casablanca", "Esperance", "Al Hilal", "Al Nassr", "Al Ittihad",
  "Flamengo", "Palmeiras", "Santos", "Corinthians", "Boca Juniors",
  "River Plate", "Racing Club", "Independiente", "Penarol", "Nacional",
  "Club America", "Monterrey", "Tigres", "LA Galaxy", "Inter Miami",
  "Seattle Sounders", "Toronto FC", "Urawa Red Diamonds", "Yokohama F. Marinos",
  "Jeonbuk Motors", "Shanghai Port", "Sydney FC", "Melbourne Victory",
  "Auckland City", "Mumbai City", "Persija Jakarta", "Buriram United",
  "Al Sadd", "Al Ain", "Persepolis", "Esteghlal",
];

function toClub(raw: RawTeam): Club {
  const alt = (raw.strTeamAlternate || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .concat([raw.strTeam, raw.strTeamShort || ""].filter(Boolean));

  return {
    id: raw.idTeam,
    name: raw.strTeam,
    short: raw.strTeamShort || raw.strTeam.split(" ")[0].slice(0, 4).toUpperCase(),
    alt,
    badge: raw.strBadge || null,
    logo: raw.strLogo || null,
    banner: raw.strBanner || null,
    kit: raw.strEquipment || null,
    country: raw.strCountry || "—",
    league: raw.strLeague || "—",
    stadium: raw.strStadium || null,
    location: raw.strLocation || null,
    formed: raw.intFormedYear || null,
    colours: [raw.strColour1, raw.strColour2, raw.strColour3].filter(
      (c): c is string => !!c && c !== "null"
    ),
    website: raw.strWebsite || null,
    social: {
      twitter: raw.strTwitter || undefined,
      facebook: raw.strFacebook || undefined,
      instagram: raw.strInstagram || undefined,
      youtube: raw.strYoutube || undefined,
    },
    about: raw.strDescriptionEN
      ? raw.strDescriptionEN.replace(/\s+/g, " ").slice(0, 900)
      : null,
  };
}

async function getJson<T>(path: string): Promise<T | null> {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const res = await fetch(`${API}/${path}`);
      if (!res.ok) {
        await sleep(600);
        continue;
      }
      return (await res.json()) as T;
    } catch {
      await sleep(600);
    }
  }
  return null;
}

async function main() {
  mkdirSync(PLAYER_OUT, { recursive: true });
  const clubs = new Map<string, Club>();

  const add = (raw: RawTeam | null | undefined) => {
    if (!raw || !raw.idTeam || !raw.strTeam) return;
    if (!clubs.has(raw.idTeam)) clubs.set(raw.idTeam, toClub(raw));
  };

  console.log(`Crawling ${PRIORITY_COUNTRIES.length} countries…`);
  for (const [i, country] of PRIORITY_COUNTRIES.entries()) {
    const data = await getJson<{ teams: RawTeam[] | null }>(
      `search_all_teams.php?s=Soccer&c=${encodeURIComponent(country)}`
    );
    for (const t of data?.teams ?? []) add(t);
    if (i % 10 === 0) console.log(`  ${i + 1}/${PRIORITY_COUNTRIES.length} ${country} → ${clubs.size} clubs`);
    await sleep(180);
  }

  console.log(`Searching ${MUST_HAVE_CLUBS.length} must-have clubs…`);
  for (const [i, name] of MUST_HAVE_CLUBS.entries()) {
    const data = await getJson<{ teams: RawTeam[] | null }>(
      `searchteams.php?t=${encodeURIComponent(name)}`
    );
    for (const t of data?.teams ?? []) {
      // Keep football clubs only; the search endpoint is sport-agnostic.
      if (t.strSport === "Soccer" || /football/i.test(t.strTeam || "")) add(t);
    }
    if (i % 15 === 0) console.log(`  ${i + 1}/${MUST_HAVE_CLUBS.length} → ${clubs.size} clubs`);
    await sleep(180);
  }

  // Poland/England etc. sometimes come back under their league name instead.
  for (const league of ["English Premier League", "Spanish La Liga", "Italian Serie A", "German Bundesliga", "French Ligue 1"]) {
    const data = await getJson<{ teams: RawTeam[] | null }>(
      `search_all_teams.php?l=${encodeURIComponent(league)}`
    );
    for (const t of data?.teams ?? []) add(t);
    await sleep(180);
  }

  const list = [...clubs.values()].sort((a, b) =>
    a.name.localeCompare(b.name, "en")
  );
  console.log(`\nTotal clubs: ${list.length}`);

  // Players for the most relevant clubs (badge present, big leagues first).
  const withSquad = list
    .filter((c) => c.badge)
    .sort((a, b) => (a.country === "Nigeria" ? -1 : 0) - (b.country === "Nigeria" ? -1 : 0))
    .slice(0, 260);

  console.log(`Fetching squads for ${withSquad.length} clubs…`);
  const squads: Record<string, Player[]> = {};
  for (const [i, club] of withSquad.entries()) {
    const data = await getJson<{ player: (Record<string, string> | null)[] | null }>(
      `lookup_all_players.php?id=${club.id}`
    );
    const players: Player[] = (data?.player ?? [])
      .filter((p): p is Record<string, string> => !!p && !!p.strPlayer)
      .map((p) => ({
        id: p.idPlayer,
        name: p.strPlayer,
        position: p.strPosition || "—",
        number: p.strNumber || null,
        nationality: p.strNationality || null,
        born: p.dateBorn || null,
        photo: p.strThumb || p.strCutout || null,
        status: p.strStatus || null,
        clubId: club.id,
        clubName: club.name,
      }));
    squads[club.id] = players;
    if (i % 20 === 0) console.log(`  ${i + 1}/${withSquad.length} ${club.name} → ${players.length} players`);
    await sleep(160);
  }

  writeFileSync(join(OUT, "clubs.json"), JSON.stringify(list));
  writeFileSync(join(OUT, "squads.json"), JSON.stringify(squads));

  const countryCount = new Set(list.map((c) => c.country)).size;
  const leagueCount = new Set(list.map((c) => c.league)).size;
  const playerCount = Object.values(squads).reduce((n, s) => n + s.length, 0);
  writeFileSync(
    join(OUT, "directory-meta.json"),
    JSON.stringify(
      {
        builtAt: new Date().toISOString(),
        source: "TheSportsDB",
        clubs: list.length,
        countries: countryCount,
        leagues: leagueCount,
        clubsWithSquads: withSquad.length,
        players: playerCount,
      },
      null,
      2
    )
  );

  console.log(
    `\nDone. ${list.length} clubs · ${countryCount} countries · ${leagueCount} leagues · ${playerCount} players`
  );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
