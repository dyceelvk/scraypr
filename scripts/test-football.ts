/**
 * Regression tests for the live-fixtures logic: notice detection, live overlay,
 * timezone day buckets, tab selection, and cross-feed team matching.
 *
 * Run:  npm run test:football      (no network, no database)
 */
import { detectNotices, overlayLive } from "../src/lib/use-fixtures";
import { dayBucket, localDayKey, kickoffTime, countdown, dayOffset } from "../src/lib/football/client";
import { selectForDay } from "../src/components/FixturesScreen";
import type { Fixture } from "../src/lib/football/types";

let pass = 0, fail = 0;
const ok = (name: string, cond: boolean, extra = "") => { cond ? pass++ : fail++; console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? "  — " + extra : ""}`); };

const team = (n: string, score: number | null = null) => ({ name: n, short: n, abbr: n.slice(0,3).toUpperCase(), logo: null, espnId: n, score, form: null });
const base = (over: Partial<Fixture> = {}): Fixture => ({
  id: "e1", espnId: "1", sportyId: "sr:match:1", league: { id: "pl", name: "Premier League", short: "EPL", espnId: "700", slug: "eng.1", priority: 1 },
  kickoff: "2026-12-04T20:00:00.000Z", status: "scheduled", clock: "", minute: null, home: team("Arsenal"), away: team("Chelsea"),
  venue: null, shootout: null, events: [], prices: { home: 1.8, draw: 3.5, away: 4.2, over25: 1.7, under25: 2.1, bttsYes: 1.7, bttsNo: 2.1 },
  forecast: { home: 52, draw: 26, away: 22, over25: 55, bttsYes: 54, scoreline: "2-1", confidence: 80, verdict: "x", basis: "market" }, bookable: true, source: "espn", ...over });

// ---- notices
const pre = [base()];
const live0 = [base({ status: "live", clock: "1'", minute: 1, home: team("Arsenal", 0), away: team("Chelsea", 0), bookable: false })];
const live1 = [base({ status: "live", clock: "23'", minute: 23, home: team("Arsenal", 1), away: team("Chelsea", 0), bookable: false, events: [{ minute: "23'", side: "home", kind: "goal", player: "B. Saka" }] })];
const ht = [{ ...live1[0], status: "halftime" as const, clock: "HT" }];
const ft = [{ ...live1[0], status: "finished" as const, clock: "FT" }];
let n = detectNotices(pre, live0);
ok("kick-off detected", n.length === 1 && n[0].kind === "kickoff", n[0]?.body);
n = detectNotices(live0, live1);
ok("goal detected with scorer + minute", n.length === 1 && n[0].kind === "goal" && /Saka/.test(n[0].title) && /1-0/.test(n[0].body) && /23'/.test(n[0].body), `${n[0]?.title} | ${n[0]?.body}`);
ok("goal notice id is unique per score", n[0].id === "e1:goal:1-0");
ok("no notice when nothing changed", detectNotices(live1, live1).length === 0);
n = detectNotices(live1, ht); ok("half-time detected", n.length === 1 && n[0].kind === "halftime");
n = detectNotices(ht, ft); ok("full-time detected", n.length === 1 && n[0].kind === "fulltime" && /1-0/.test(n[0].body));
ok("empty previous snapshot => no flood of notices (first load)", detectNotices([], ft).length === 0);
const away = [{ ...live1[0], away: team("Chelsea", 1), events: [...live1[0].events, { minute: "40'", side: "away" as const, kind: "goal" as const, player: "C. Palmer" }] }];
n = detectNotices(live1, away); ok("away goal names the away scorer", n.length === 1 && /Palmer/.test(n[0].title), n[0]?.title);

// ---- overlay keeps prices/ids, updates live fields
const board = [base(), base({ id: "e2", espnId: "2", sportyId: null, home: team("Leeds"), away: team("Burnley") })];
const merged = overlayLive(board, [live1[0]]);
ok("overlay updates score/status/clock", merged[0].status === "live" && merged[0].home.score === 1 && merged[0].clock === "23'");
ok("overlay keeps prices + sportyId", !!merged[0].prices && merged[0].sportyId === "sr:match:1");
ok("overlay marks live match not bookable", merged[0].bookable === false);
ok("overlay leaves other fixtures alone", merged[1] === board[1]);
ok("overlay appends a live match the board did not have", overlayLive(board, [base({ id: "sr:match:9", status: "live" })]).length === 3);

// ---- timezones: the user's day, not the server's
const t = (iso: string) => Date.parse(iso);
const nowLagos = t("2026-12-04T22:30:00Z");                 // 23:30 Fri in Lagos (UTC+1), already 07:30 Sat in Tokyo
ok("Lagos: 23:30 kick-off tonight is TODAY", dayBucket("2026-12-04T22:30:00Z", nowLagos, "Africa/Lagos") === "today");
ok("Tokyo: the same instant is already TOMORROW", dayBucket("2026-12-04T22:30:00Z", t("2026-12-04T10:00:00Z"), "Asia/Tokyo") === "tomorrow");
ok("Kick-off 00:30 Lagos Sat seen at 23:00 Fri Lagos is TOMORROW", dayBucket("2026-12-04T23:30:00Z", t("2026-12-04T22:00:00Z"), "Africa/Lagos") === "tomorrow");
ok("LA: Fri 20:00 UTC is Fri 12:00 (today)", localDayKey(t("2026-12-04T20:00:00Z"), "America/Los_Angeles") === "2026-12-04");
ok("kickoffTime 20:00Z in Lagos = 21:00", kickoffTime("2026-12-04T20:00:00Z", "Africa/Lagos") === "21:00", kickoffTime("2026-12-04T20:00:00Z", "Africa/Lagos"));
ok("dayOffset +3", dayOffset("2026-12-07T12:00:00Z", t("2026-12-04T12:00:00Z"), "Africa/Lagos") === 3);
ok("countdown 42 min", countdown({ status: "scheduled", kickoff: "2026-12-04T20:00:00Z" }, t("2026-12-04T19:18:00Z")) === "in 42 min");
ok("countdown hidden when > 3h", countdown({ status: "scheduled", kickoff: "2026-12-04T20:00:00Z" }, t("2026-12-04T15:00:00Z")) === null);

// ---- tab selection
const all = [base(), base({ id: "e2", status: "live" }), base({ id: "e3", status: "finished", kickoff: "2026-12-03T20:00:00.000Z" }), base({ id: "e4", kickoff: "2026-12-05T15:00:00.000Z" }), base({ id: "e5", kickoff: "2026-12-12T15:00:00.000Z" })];
const now = t("2026-12-04T12:00:00Z");
ok("Live tab = only in-play", selectForDay(all, "live", "", now, "Africa/Lagos").map(f => f.id).join() === "e2");
ok("Today tab", selectForDay(all, "today", "", now, "Africa/Lagos").map(f => f.id).join() === "e1,e2");
ok("Tomorrow tab", selectForDay(all, "tomorrow", "", now, "Africa/Lagos").map(f => f.id).join() === "e4");
ok("This Week excludes next-week + yesterday", selectForDay(all, "week", "", now, "Africa/Lagos").map(f => f.id).join() === "e1,e2,e4");
ok("Results = finished", selectForDay(all, "results", "", now, "Africa/Lagos").map(f => f.id).join() === "e3");
ok("search by team", selectForDay(all, "today", "chels", now, "Africa/Lagos").length === 2 && selectForDay(all, "today", "zzz", now, "Africa/Lagos").length === 0);
// ---- cross-feed team matching (ESPN names vs SportyBet names)
import { teamSimilarity, pairScore } from "../src/lib/football/match";
const same: [string, string][] = [["Brighton & Hove Albion","Brighton"],["Bayern Munich","FC Bayern München"],["Wolverhampton Wanderers","Wolves"],["Paris Saint-Germain","PSG"],["Borussia Mönchengladbach","Borussia M'gladbach"],["Orlando Pirates","Orlando Pirates FC"],["Manchester United","Man Utd"],["Maghreb As De Fès","Maghreb AS de Fes"]];
for (const [a, b] of same) ok(`same club: ${a} ~ ${b}`, teamSimilarity(a, b) >= 0.8, teamSimilarity(a, b).toFixed(2));
const different: [string, string][] = [["Real Madrid","Real Betis"],["Mali U17","Mali"],["Arsenal","Arsenal W"],["Liverpool","Everton"]];
for (const [a, b] of different) ok(`different: ${a} !~ ${b}`, teamSimilarity(a, b) < 0.5, teamSimilarity(a, b).toFixed(2));
const k = Date.parse("2026-12-05T17:30:00Z");
ok("pair: same teams, same time", pairScore({ home: "Chelsea", away: "Liverpool", kickoff: k }, { home: "Chelsea", away: "Liverpool", kickoff: k }) > 1);
ok("pair: right teams, wrong day => no match", pairScore({ home: "Chelsea", away: "Liverpool", kickoff: k }, { home: "Chelsea", away: "Liverpool", kickoff: k + 86_400_000 }) === 0);
ok("pair: one team wrong => no match", pairScore({ home: "Chelsea", away: "Liverpool", kickoff: k }, { home: "Chelsea", away: "Everton", kickoff: k }) === 0);

console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
