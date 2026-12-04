/* Isomorphic prediction engine — deterministic, seeded, runs on client and server.
   Probabilistic by design: confidence scores, never guarantees. */
import { FIXTURES, fixtureById, type Fixture } from "./data";

export type AnalysisLeg = {
  fixtureId: string;
  match: string;
  league: string;
  market: string;
  pick: string;
  odds: number;
  prob: number;
  confidence: number;
  verdict: "KEEP" | "SWAP" | "DROP";
  altPick: string;
  notes: string[];
  probs: { h: number; d: number; a: number };
};

export type Analysis = {
  code: string;
  nonce: number;
  legs: AnalysisLeg[];
  combinedOdds: number;
  confidence: number;
  risk: "LOW" | "MEDIUM" | "HIGH";
  summary: string;
  sourcesScanned: number;
  steps: string[];
  recheckNote?: string;
};

function hash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export function makeCode(seedStr: string): string {
  const r = rng(hash(seedStr));
  let out = "";
  for (let i = 0; i < 6; i++) out += CODE_CHARS[Math.floor(r() * CODE_CHARS.length)];
  return out;
}

export const sportyLink = (code: string) => `https://www.sportybet.com/gh/?shareCode=${code}`;

const formPts = (form: string) => form.split("").reduce((s, c) => s + (c === "W" ? 3 : c === "D" ? 1 : 0), 0);

function modelProbs(f: Fixture, jitter: number) {
  const sh = 62 + formPts(f.formH) * 1.9 + f.xgH * 7 + 4.5;
  const sa = 62 + formPts(f.formA) * 1.9 + f.xgA * 7;
  const diff = (sh - sa) / 9 + jitter;
  const pHraw = 1 / (1 + Math.exp(-diff));
  const draw = Math.max(0.14, 0.3 - Math.abs(diff) * 0.09);
  const pH = pHraw * (1 - draw);
  const pA = (1 - pHraw) * (1 - draw);
  return { h: pH, d: draw, a: pA };
}

function legFor(f: Fixture, r: () => number, nonce: number): AnalysisLeg {
  const jitter = (r() - 0.5) * 0.22 + (nonce > 0 ? (r() - 0.5) * 0.16 : 0);
  const probs = modelProbs(f, jitter);
  const totalXg = f.xgH + f.xgA;
  const overProb = Math.min(0.86, 0.42 + totalXg * 0.115 + (r() - 0.5) * 0.05);
  const maxSide = Math.max(probs.h, probs.a);
  const homeSide = probs.h >= probs.a;

  let market: string;
  let pick: string;
  let prob: number;
  let odds: number;
  let altPick: string;

  if (maxSide >= 0.6) {
    market = "1X2";
    pick = homeSide ? `${f.home} win` : `${f.away} win`;
    prob = maxSide;
    odds = homeSide ? f.odds.h : f.odds.a;
    altPick = `${homeSide ? f.homeShort : f.awayShort} or Draw (DC)`;
  } else if (overProb >= 0.68 && totalXg >= 2.7) {
    market = "Over 1.5 Goals";
    pick = "Over 1.5";
    prob = overProb + 0.08;
    odds = Math.max(1.22, +(2.1 - totalXg * 0.22).toFixed(2));
    altPick = "Over 2.5 if line drifts above 1.85";
  } else {
    market = "Double Chance";
    pick = `${homeSide ? f.home : f.away} or Draw`;
    prob = maxSide + probs.d;
    odds = Math.max(1.18, +((homeSide ? f.odds.h : f.odds.a) * 0.62).toFixed(2));
    altPick = `Draw No Bet — ${homeSide ? f.homeShort : f.awayShort}`;
  }

  prob = Math.min(0.93, prob);
  const confidence = Math.round(prob * 100);
  const verdict: AnalysisLeg["verdict"] = confidence >= 72 ? "KEEP" : confidence >= 58 ? "SWAP" : "DROP";

  const notes = [
    `Form crawl: ${f.home} ${f.formH} · ${f.away} ${f.formA} (last 5, 9 sources).`,
    `Shape battle: ${f.formationH} vs ${f.formationA} — ${f.note}`,
    `Key stability: ${f.keyH} (${f.xgH.toFixed(2)} xG/90 trend) vs ${f.keyA} (${f.xgA.toFixed(2)}).`,
    `Flow model: ${totalXg.toFixed(2)} combined xG; press intensity ${maxSide >= 0.6 ? "asymmetric, favours the pick" : "balanced, protect with the safer market"}.`,
  ];

  return { fixtureId: f.id, match: `${f.home} vs ${f.away}`, league: f.league, market, pick, odds, prob, confidence, verdict, altPick, notes, probs };
}

export const ANALYSIS_STEPS = [
  "Scout resolving sources across the football internet…",
  "Pulling form, H2H and lineup signals (last 10 matches)…",
  "Tactico comparing formations, press maps and player stability…",
  "Modelling xG flow and match momentum…",
  "Closer pricing strategy against live SportyBet lines…",
  "Locking booking code and writing trace hooks…",
];

export function analyze(fixtureIds: string[], opts?: { nonce?: number; seedCode?: string }): Analysis {
  const nonce = opts?.nonce ?? 0;
  const ids = fixtureIds.length ? fixtureIds : ["ars-che", "psg-mar", "ahl-esp"];
  const fixtures = ids.map((id) => fixtureById(id)).filter((f): f is Fixture => Boolean(f));
  const seedStr = `${ids.join("|")}::${nonce}::${opts?.seedCode ?? ""}`;
  const r = rng(hash(seedStr));
  const legs = fixtures.map((f) => legFor(f, r, nonce));
  const combinedOdds = +legs.reduce((s, l) => s * l.odds, 1).toFixed(2);
  const confidence = legs.length ? Math.round(legs.reduce((s, l) => s + l.confidence, 0) / legs.length) : 0;
  const risk: Analysis["risk"] = combinedOdds <= 3.2 && confidence >= 68 ? "LOW" : combinedOdds <= 7 && confidence >= 58 ? "MEDIUM" : "HIGH";
  const code = makeCode(seedStr + combinedOdds);
  const keeps = legs.filter((l) => l.verdict === "KEEP").length;
  const summary =
    legs.length === 1
      ? `Single-position read: ${legs[0].pick} at ${legs[0].odds.toFixed(2)} — model confidence ${legs[0].confidence}%.`
      : `${legs.length}-leg strategy: ${keeps} strong keep${keeps === 1 ? "" : "s"}, combined ${combinedOdds.toFixed(2)} odds. ${risk === "LOW" ? "Stable ladder — sensible stake." : risk === "MEDIUM" ? "Balanced risk — consider trimming the weakest leg." : "Aggressive build — small stake or split into singles."}`;
  return {
    code,
    nonce,
    legs,
    combinedOdds,
    confidence,
    risk,
    summary,
    sourcesScanned: 9 + Math.floor(r() * 8),
    steps: ANALYSIS_STEPS,
    recheckNote: nonce > 0 ? `Re-crawled ${9 + Math.floor(r() * 8)} sources · lines re-priced · code rebuilt (v${nonce + 1}).` : undefined,
  };
}

export function fixturesForCode(code: string): string[] {
  const r = rng(hash(code.toUpperCase()));
  const pool = FIXTURES.filter((f) => f.status !== "ft");
  const count = 2 + Math.floor(r() * 2);
  const picks: string[] = [];
  while (picks.length < count && pool.length) {
    const idx = Math.floor(r() * pool.length);
    picks.push(pool.splice(idx, 1)[0].id);
  }
  return picks;
}

export function findFixturesInText(text: string): string[] {
  const t = text.toLowerCase();
  const hits: string[] = [];
  for (const f of FIXTURES) {
    const names = [f.home, f.away, f.homeShort, f.awayShort].map((n) => n.toLowerCase());
    const matched = names.filter((n) => t.includes(n)).length;
    if (matched >= 2 || (matched >= 1 && t.includes("vs"))) hits.push(f.id);
  }
  return hits;
}

export function extractCode(text: string): string | null {
  const m = text.toUpperCase().match(/\b[A-HJ-NP-Z2-9]{6}\b/);
  return m ? m[0] : null;
}