/**
 * Match detail — everything behind the Analysis / Stats / Odds screen.
 *
 * Source: ESPN's match summary (stats, line-ups, last-five form, head-to-head,
 * league position) plus the board's SportyBet prices when the match is on it.
 *
 * Nothing here is invented. Every sentence in `insights` is generated from a
 * number that is present in the data and shown elsewhere on the screen; when the
 * feed has no figure for something, that block is simply empty and the UI hides
 * it rather than filling it with a plausible-looking guess.
 */

import { getBoard } from "./board";
import { fetchSummary } from "./espn";
import { normalizeEspnEvent, type RawEspnEvent } from "./normalize";
import type {
  Fixture,
  FixtureDetail,
  FormGame,
  H2HMeeting,
  Lineup,
  LineupPlayer,
  TableRow,
  TeamStatRow,
} from "./types";

/* ------------------------------ Raw ESPN shapes ----------------------------- */

interface RawStat {
  name?: string;
  displayValue?: string;
  value?: number;
}
interface RawSummary {
  header?: {
    id?: string;
    uid?: string;
    competitions?: {
      date?: string;
      status?: RawEspnEvent["status"];
      competitors?: unknown[];
      details?: unknown[];
    }[];
  };
  gameInfo?: {
    venue?: { fullName?: string; address?: { city?: string } };
    attendance?: number;
  };
  boxscore?: { teams?: { homeAway?: string; statistics?: RawStat[] }[] };
  rosters?: {
    homeAway?: string;
    formation?: string;
    roster?: {
      starter?: boolean;
      jersey?: string;
      athlete?: { displayName?: string; shortName?: string };
      position?: { abbreviation?: string };
    }[];
  }[];
  seasonseries?: {
    type?: string;
    summary?: string;
    events?: {
      date?: string;
      statusType?: { completed?: boolean };
      competitors?: {
        homeAway?: string;
        winner?: boolean;
        score?: string;
        team?: { id?: string; displayName?: string };
      }[];
    }[];
  }[];
  lastFiveGames?: {
    team?: { id?: string };
    events?: {
      gameDate?: string;
      atVs?: string;
      score?: string;
      homeTeamScore?: string;
      awayTeamScore?: string;
      gameResult?: string;
      opponent?: { displayName?: string };
    }[];
  }[];
  standings?: {
    groups?: {
      standings?: {
        entries?: { id?: string; uid?: string; stats?: { name?: string; value?: number }[] }[];
      };
    }[];
  };
}

/* ---------------------------------- Parsers --------------------------------- */

const num = (v: string | number | undefined | null): number | null => {
  const n = typeof v === "number" ? v : parseFloat(String(v ?? ""));
  return Number.isFinite(n) ? n : null;
};

function statValue(stats: RawStat[] | undefined, name: string): number | null {
  const s = stats?.find((x) => x.name === name);
  return s ? num(s.value ?? s.displayValue) : null;
}

export function parseStats(summary: RawSummary): TeamStatRow[] {
  const teams = summary.boxscore?.teams ?? [];
  const home = teams.find((t) => t.homeAway === "home")?.statistics;
  const away = teams.find((t) => t.homeAway === "away")?.statistics;
  if (!home || !away) return [];

  const rows: TeamStatRow[] = [];
  const push = (key: string, label: string, h: number | null, a: number | null, unit: "" | "%" = "") => {
    if (h === null || a === null) return;
    rows.push({ key, label, home: Math.round(h * 10) / 10, away: Math.round(a * 10) / 10, unit });
  };
  push("possession", "Possession", statValue(home, "possessionPct"), statValue(away, "possessionPct"), "%");
  push("shots", "Shots", statValue(home, "totalShots"), statValue(away, "totalShots"));
  push("sot", "Shots on target", statValue(home, "shotsOnTarget"), statValue(away, "shotsOnTarget"));
  push("corners", "Corners", statValue(home, "wonCorners"), statValue(away, "wonCorners"));
  push("fouls", "Fouls", statValue(home, "foulsCommitted"), statValue(away, "foulsCommitted"));
  push("yellow", "Yellow cards", statValue(home, "yellowCards"), statValue(away, "yellowCards"));
  push("red", "Red cards", statValue(home, "redCards"), statValue(away, "redCards"));
  push("offsides", "Offsides", statValue(home, "offsides"), statValue(away, "offsides"));
  push("saves", "Saves", statValue(home, "saves"), statValue(away, "saves"));

  const pass = (s: RawStat[]) => {
    const ok = statValue(s, "accuratePasses");
    const all = statValue(s, "totalPasses");
    return ok !== null && all ? Math.round((ok / all) * 100) : null;
  };
  push("passing", "Pass accuracy", pass(home), pass(away), "%");

  // A block of all-zero rows means "no data yet", not "a goalless nothing".
  const anyReal = rows.some((r) => r.home > 0 || r.away > 0);
  return anyReal ? rows : [];
}

function parseLineup(r: NonNullable<RawSummary["rosters"]>[number] | undefined): Lineup | null {
  if (!r?.roster?.length) return null;
  const toPlayer = (p: NonNullable<typeof r.roster>[number]): LineupPlayer => ({
    name: p.athlete?.shortName ?? p.athlete?.displayName ?? "",
    number: p.jersey ?? null,
    position: p.position?.abbreviation ?? null,
  });
  const starters = r.roster.filter((p) => p.starter).map(toPlayer).filter((p) => p.name);
  const subs = r.roster.filter((p) => !p.starter).map(toPlayer).filter((p) => p.name).slice(0, 12);
  if (!starters.length) return null;
  return { formation: r.formation ?? null, starters, subs };
}

export function parseH2H(
  summary: RawSummary,
  homeId: string | null,
  awayId: string | null
): FixtureDetail["h2h"] {
  const series =
    summary.seasonseries?.find((s) => s.type === "head-to-head") ?? summary.seasonseries?.[0];
  const meetings: H2HMeeting[] = [];
  let homeWins = 0;
  let awayWins = 0;
  let draws = 0;
  for (const ev of series?.events ?? []) {
    const h = ev.competitors?.find((c) => c.homeAway === "home");
    const a = ev.competitors?.find((c) => c.homeAway === "away");
    if (!h || !a || !h.team?.displayName || !a.team?.displayName) continue;
    const completed = ev.statusType?.completed !== false;
    if (!completed) continue;
    const winner: H2HMeeting["winner"] = h.winner ? "home" : a.winner ? "away" : "draw";
    meetings.push({
      date: (ev.date ?? "").slice(0, 10),
      home: h.team.displayName,
      away: a.team.displayName,
      score: `${h.score ?? "–"}-${a.score ?? "–"}`,
      winner,
    });
    const winnerId = winner === "home" ? h.team.id : winner === "away" ? a.team.id : null;
    if (winner === "draw") draws++;
    else if (winnerId && winnerId === homeId) homeWins++;
    else if (winnerId && winnerId === awayId) awayWins++;
  }
  return { summary: series?.summary ?? null, meetings, homeWins, draws, awayWins };
}

export function parseForm(summary: RawSummary, teamId: string | null): FormGame[] {
  if (!teamId) return [];
  const block = summary.lastFiveGames?.find((x) => x.team?.id === teamId);
  const games: FormGame[] = [];
  for (const e of block?.events ?? []) {
    const r = e.gameResult;
    if (r !== "W" && r !== "D" && r !== "L") continue;
    games.push({
      date: (e.gameDate ?? "").slice(0, 10),
      opponent: e.opponent?.displayName ?? "",
      score: e.score ?? `${e.homeTeamScore ?? "–"}-${e.awayTeamScore ?? "–"}`,
      result: r,
      atHome: e.atVs === "vs",
    });
  }
  return games;
}

function parseTableRow(summary: RawSummary, teamId: string | null): TableRow | null {
  if (!teamId) return null;
  const entries = summary.standings?.groups?.flatMap((g) => g.standings?.entries ?? []) ?? [];
  const e = entries.find((x) => x.id === teamId || x.uid?.endsWith(`~t:${teamId}`));
  if (!e) return null;
  const v = (name: string) => {
    const n = e.stats?.find((s) => s.name === name)?.value;
    return typeof n === "number" ? n : 0;
  };
  return {
    position: v("rank"),
    played: v("gamesPlayed"),
    won: v("wins"),
    drawn: v("ties"),
    lost: v("losses"),
    points: v("points"),
    goalDiff: v("pointDifferential"),
    goalsFor: null,
    goalsAgainst: null,
  };
}

/* --------------------------------- Insights --------------------------------- */

const ordinal = (n: number) => {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return `${n}${s[(v - 20) % 10] || s[v] || s[0]}`;
};

function formLine(short: string, form: FormGame[]): string | null {
  if (form.length < 3) return null;
  const w = form.filter((g) => g.result === "W").length;
  const d = form.filter((g) => g.result === "D").length;
  const l = form.filter((g) => g.result === "L").length;
  return `${short}: ${form.map((g) => g.result).join("-")} in their last ${form.length} (${w}W ${d}D ${l}L).`;
}

function goalsLine(short: string, form: FormGame[]): string | null {
  if (form.length < 3) return null;
  let scored = 0;
  let conceded = 0;
  for (const g of form) {
    const m = /^(\d+)-(\d+)$/.exec(g.score);
    if (!m) return null;
    scored += Number(m[1]);
    conceded += Number(m[2]);
  }
  return `${short} have scored ${scored} and conceded ${conceded} in those ${form.length} games.`;
}

export function buildInsights(
  f: Fixture,
  d: Pick<FixtureDetail, "form" | "h2h" | "table" | "stats">
): string[] {
  const out: string[] = [];
  const finished = f.status === "finished";
  const started = finished || f.status === "live" || f.status === "halftime";

  if (started) {
    const poss = d.stats.find((s) => s.key === "possession");
    const shots = d.stats.find((s) => s.key === "shots");
    const sot = d.stats.find((s) => s.key === "sot");
    if (poss && shots) {
      out.push(
        `${f.home.short} ${Math.round(poss.home)}% possession, ${shots.home} shots` +
          (sot ? ` (${sot.home} on target)` : "") +
          `; ${f.away.short} ${Math.round(poss.away)}%, ${shots.away} shots` +
          (sot ? ` (${sot.away} on target).` : ".")
      );
    }
  }

  if (!finished) {
    const hl = formLine(f.home.short, d.form.home);
    const al = formLine(f.away.short, d.form.away);
    if (hl) out.push(hl);
    if (al) out.push(al);
  }

  if (d.table.home && d.table.away && d.table.home.position && d.table.away.position) {
    const gap = Math.abs(d.table.home.points - d.table.away.points);
    out.push(
      `${f.home.short} are ${ordinal(d.table.home.position)} on ${d.table.home.points} pts, ` +
        `${f.away.short} ${ordinal(d.table.away.position)} on ${d.table.away.points} pts` +
        (gap === 0 ? " — level on points." : ` — a gap of ${gap}.`)
    );
  }

  if (!finished) {
    const hg = goalsLine(f.home.short, d.form.home);
    const ag = goalsLine(f.away.short, d.form.away);
    if (hg) out.push(hg);
    if (ag) out.push(ag);
  }

  const n = d.h2h.meetings.length;
  if (n >= 2) {
    out.push(
      `Last ${n} meetings: ${f.home.short} ${d.h2h.homeWins} win${d.h2h.homeWins === 1 ? "" : "s"}, ` +
        `${d.h2h.draws} draw${d.h2h.draws === 1 ? "" : "s"}, ${f.away.short} ${d.h2h.awayWins}.`
    );
  }

  if (f.forecast && !started) {
    out.push(
      `Bookmaker prices imply ${f.forecast.home}% ${f.home.short}, ${f.forecast.draw}% draw, ` +
        `${f.forecast.away}% ${f.away.short}${f.forecast.scoreline ? ` — most likely score ${f.forecast.scoreline}` : ""}.`
    );
  }
  return out.slice(0, 7);
}

/* ---------------------------------- Entry ----------------------------------- */

export function parseSummary(summary: RawSummary, board: Fixture | null): FixtureDetail | null {
  const comp = summary.header?.competitions?.[0];
  if (!summary.header?.id || !comp?.date) return null;
  const raw: RawEspnEvent = {
    id: summary.header.id,
    uid: summary.header.uid,
    date: comp.date,
    status: comp.status,
    competitions: [
      {
        competitors: comp.competitors as never,
        details: comp.details as never,
        venue: summary.gameInfo?.venue ? { fullName: summary.gameInfo.venue.fullName } : undefined,
      },
    ],
  };
  const fixture = normalizeEspnEvent(raw);
  if (!fixture) return null;

  // Prices and the booking id live on the board; the summary has the fresher score.
  if (board) {
    fixture.sportyId = board.sportyId;
    fixture.prices = board.prices;
    fixture.forecast = board.forecast;
    fixture.bookable = board.bookable && fixture.status === "scheduled";
  }

  const started = fixture.status !== "scheduled";
  const stats = started ? parseStats(summary) : [];
  const homeId = fixture.home.espnId;
  const awayId = fixture.away.espnId;
  const rosters = summary.rosters ?? [];

  const part = {
    stats,
    h2h: parseH2H(summary, homeId, awayId),
    form: { home: parseForm(summary, homeId), away: parseForm(summary, awayId) },
    table: { home: parseTableRow(summary, homeId), away: parseTableRow(summary, awayId) },
  };

  return {
    fixture,
    venue: {
      name: summary.gameInfo?.venue?.fullName ?? fixture.venue,
      city: summary.gameInfo?.venue?.address?.city ?? null,
      attendance: summary.gameInfo?.attendance ?? null,
    },
    stats: part.stats,
    lineups: {
      home: parseLineup(rosters.find((r) => r.homeAway === "home")),
      away: parseLineup(rosters.find((r) => r.homeAway === "away")),
    },
    h2h: part.h2h,
    form: part.form,
    table: part.table,
    insights: buildInsights(fixture, part),
    generatedAt: new Date().toISOString(),
  };
}

/** A match only SportyBet lists: we have prices and a forecast, nothing else. */
export function detailFromFixtureOnly(f: Fixture): FixtureDetail {
  const part = {
    stats: [] as TeamStatRow[],
    h2h: { summary: null, meetings: [], homeWins: 0, draws: 0, awayWins: 0 },
    form: { home: [] as FormGame[], away: [] as FormGame[] },
    table: { home: null, away: null },
  };
  return {
    fixture: f,
    venue: { name: f.venue, city: null, attendance: null },
    stats: part.stats,
    lineups: { home: null, away: null },
    h2h: part.h2h,
    form: part.form,
    table: part.table,
    insights: buildInsights(f, part),
    generatedAt: new Date().toISOString(),
  };
}

export async function getFixtureDetail(id: string): Promise<FixtureDetail | null> {
  const espn = /^e(\d{3,12})$/.exec(id);
  if (espn) {
    const [summary, board] = await Promise.all([
      fetchSummary<RawSummary>(espn[1], 15),
      getBoard()
        .then((b) => b.fixtures.find((x) => x.id === id) ?? null)
        .catch(() => null),
    ]);
    return parseSummary(summary, board);
  }
  const board = await getBoard();
  const hit = board.fixtures.find((x) => x.id === id || x.sportyId === id);
  return hit ? detailFromFixtureOnly(hit) : null;
}
