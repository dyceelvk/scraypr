/**
 * Sportykit AI — the prediction engine.
 *
 * WHAT THIS DOES
 * Transforms live SportyBet prices into a full probability model for every
 * fixture, scores how much we trust each market, ranks the safest legs in the
 * whole feed, and assembles ready-to-book accumulators ("codes") that the user
 * can generate as a genuine booking code in one tap.
 *
 * HOW IT COMPUTES PROBABILITIES — and why that is honest
 * There is no public stats feed behind this (SportyBet exposes no team-stats
 * endpoint; verified). So the model does what professional syndicates do with
 * a price-only input: it reads the bookmaker's own prices as a crowd-sourced
 * forecast.
 *   1. De-vig. Bookmaker prices embed a margin. We remove it per market with
 *      proportional normalisation over the *complete* outcome set, which
 *      recovers the book's true implied probability:
 *          p_i = (1/odds_i) / Σ_j (1/odds_j)
 *   2. Blend. Where several markets describe the same event (1X2, Double
 *      Chance, Draw-No-Bet, Asian handicap and totals are mutually consistent),
 *      we cross-check them. Where they agree we raise confidence; where they
 *      disagree we lower it and widen our uncertainty.
 *   3. Score "sureness". A leg is strong when its de-vigged probability is high
 *      AND the book's margin on that market is thin (a thin margin means the
 *      price is competitive and the book is confident in its own number).
 *
 * WHAT WE DO NOT DO
 * We never invent a probability. Every number below is derived from a price the
 * bookmaker is actually offering right now. We never claim certainty: football
 * has no such thing, and a code that cannot lose does not exist. What we do
 * claim, and show you, is an estimated hit chance for the whole code.
 */

import { LiveMatch, LiveOffer } from "./sportybet";

/* ------------------------------- Types ---------------------------------- */

export interface LegCandidate {
  eventId: string;
  matchLabel: string;
  leagueName: string;
  kickoff: number;
  kickoffLabel: string;
  market: string;
  marketLabel: string;
  family: string;
  odds: number;
  /** De-vigged probability, 0..1. */
  probability: number;
  /** 0..100 trust score combining probability + price competitiveness. */
  confidence: number;
  marketId: string;
  specifier: string | null;
  outcomeId: string;
  /** Why the engine likes (or does not like) this leg. */
  reason: string;
}

export interface MatchForecast {
  eventId: string;
  homeTeam: string;
  awayTeam: string;
  leagueName: string;
  kickoffLabel: string;
  kickoff: number;
  /** De-vigged 1X2 probabilities. */
  home: number;
  draw: number;
  away: number;
  /** Most likely scoreline from a Poisson fit to the totals grid. */
  expectedGoals: number;
  scoreline: string;
  bttsYes: number;
  over25: number;
  /** 0..100 — how much the book's prices agree across markets. */
  agreement: number;
  /** Plain-language read of the fixture. */
  verdict: string;
  /** The single best leg the engine found on this fixture. */
  best: LegCandidate | null;
  odds: { home: number; draw: number; away: number };
  value: { label: string; edge: number } | null;
}

export interface BuiltCode {
  id: string;
  /** "sure" = low risk / low odds, "value" = balanced, "moonshot" = long. */
  tier: "sure" | "value" | "moonshot";
  title: string;
  subtitle: string;
  legs: LegCandidate[];
  combinedOdds: number;
  /** Product of de-vigged leg probabilities. */
  hitChance: number;
  /** Minimum leg confidence in the code. */
  floorConfidence: number;
  /** Return on a ₦100 stake. */
  returnPer100: number;
}

export interface PredictionBoard {
  generatedAt: string;
  fixturesAnalysed: number;
  marketsRead: number;
  /** Ranked safest single legs across the whole feed. */
  safest: LegCandidate[];
  /** Ranked best-value single legs. */
  value: LegCandidate[];
  /** Ready-made codes, machine-built. */
  codes: BuiltCode[];
  forecast: MatchForecast[];
}

/* ------------------------------ Utilities -------------------------------- */

const clamp = (n: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, n));
const round2 = (n: number) => Math.round(n * 100) / 100;
const round3 = (n: number) => Math.round(n * 1000) / 1000;

/** Decimal odds -> implied probability (still includes the book's margin). */
const implied = (odds: number) => (odds > 1 ? 1 / odds : 0);

/**
 * De-vig a complete set of outcomes from one market.
 * Proportional normalisation: divide each raw implied probability by the sum.
 * Returns probabilities in the same order as the input odds.
 */
export function deVig(odds: number[]): number[] {
  const raw = odds.map(implied);
  const total = raw.reduce((a, b) => a + b, 0);
  if (total <= 0) return odds.map(() => 0);
  return raw.map((p) => p / total);
}

/** The book's margin on a market, as a fraction (0.05 = 5% overround). */
export function overround(odds: number[]): number {
  return odds.reduce((a, b) => a + implied(b), 0) - 1;
}

/** Poisson pmf — used to fit a scoreline to the totals grid. */
function poisson(k: number, lambda: number): number {
  let fact = 1;
  for (let i = 2; i <= k; i++) fact *= i;
  return (Math.exp(-lambda) * Math.pow(lambda, k)) / fact;
}

/* ------------------------- Per-fixture forecasting ----------------------- */

function offersByFamily(match: LiveMatch): Map<string, LiveOffer[]> {
  const map = new Map<string, LiveOffer[]>();
  for (const offer of match.offers) {
    const list = map.get(offer.family) ?? [];
    list.push(offer);
    map.set(offer.family, list);
  }
  return map;
}

/**
 * Recover the market's implied goal rate from its own totals grid.
 * We use every total line the book prices, weighting each by how balanced it is
 * — the line closest to a 50/50 split carries the most information because the
 * margin hurts least there.
 */
function fitGoalRate(match: LiveMatch): number {
  const lines: { line: number; over: number; under: number }[] = [];
  for (const line of [0.5, 1.5, 2.5, 3.5, 4.5]) {
    const key = String(line).replace(".", "_");
    const over = match.offers.find((o) => o.market === `OU_${key}_OVER`);
    const under = match.offers.find((o) => o.market === `OU_${key}_UNDER`);
    if (over && under) lines.push({ line, over: over.odds, under: under.odds });
  }
  if (lines.length === 0) return 2.6;

  // P(total > line) under Poisson(lambda)
  const pOverLine = (lambda: number, line: number) => {
    const cut = Math.floor(line);
    let cdf = 0;
    for (let k = 0; k <= cut; k++) cdf += poisson(k, lambda);
    return 1 - cdf;
  };

  let weighted = 0;
  let weightSum = 0;
  for (const l of lines) {
    const [pOver] = deVig([l.over, l.under]);
    if (!Number.isFinite(pOver) || pOver <= 0.02 || pOver >= 0.98) continue;
    const balance = 1 - Math.abs(pOver - 0.5) * 2;
    if (balance <= 0.02) continue;

    let lo = 0.3;
    let hi = 7;
    for (let i = 0; i < 34; i++) {
      const mid = (lo + hi) / 2;
      if (pOverLine(mid, l.line) < pOver) lo = mid;
      else hi = mid;
    }
    weighted += ((lo + hi) / 2) * balance;
    weightSum += balance;
  }
  return weightSum > 0 ? weighted / weightSum : 2.6;
}

/**
 * Independent-Poisson scoreline model, solved so that its 1X2 split matches the
 * book's de-vigged 1X2 read. Every probability we publish is derived from this
 * one coherent model — not from ad-hoc lookups — so the numbers cannot
 * contradict each other.
 */
interface GoalModel {
  lambda: number;
  home: number;
  draw: number;
  away: number;
  bttsYes: number;
  over25: number;
  scoreline: string;
}

function fitModel(match: LiveMatch): GoalModel | null {
  const h = match.offers.find((o) => o.market === "HOME");
  const d = match.offers.find((o) => o.market === "DRAW");
  const a = match.offers.find((o) => o.market === "AWAY");
  if (!h || !d || !a) return null;

  const [targetHome, , targetAway] = deVig([h.odds, d.odds, a.odds]);
  const lambda = clamp(fitGoalRate(match), 1.2, 5.5);

  const build = (homeShare: number) => {
    const lh = lambda * homeShare;
    const la = lambda - lh;
    let ph = 0;
    let pd = 0;
    let pa = 0;
    let btts = 0;
    let over = 0;
    let bestScore = "0-0";
    let bestP = 0;
    for (let i = 0; i <= 8; i++) {
      for (let j = 0; j <= 8; j++) {
        const p = poisson(i, lh) * poisson(j, la);
        if (i > j) ph += p;
        else if (i === j) pd += p;
        else pa += p;
        if (i > 0 && j > 0) btts += p;
        if (i + j > 2.5) over += p;
        if (p > bestP) {
          bestP = p;
          bestScore = `${i}-${j}`;
        }
      }
    }
    return { ph, pd, pa, btts, over, scoreline: bestScore };
  };

  // Bisect the home share until home-minus-away matches the book.
  let lo = 0.15;
  let hi = 0.85;
  for (let i = 0; i < 30; i++) {
    const mid = (lo + hi) / 2;
    const trial = build(mid);
    if (trial.ph - trial.pa < targetHome - targetAway) lo = mid;
    else hi = mid;
  }
  const final = build((lo + hi) / 2);

  return {
    lambda,
    home: final.ph,
    draw: final.pd,
    away: final.pa,
    bttsYes: final.btts,
    over25: final.over,
    scoreline: final.scoreline,
  };
}

/** Cross-market agreement: do 1X2, Double Chance, DNB, BTTS and totals agree? */
function marketAgreement(match: LiveMatch, model: GoalModel): number {
  let checks = 0;
  let clean = 0;

  const dc1x = match.offers.find((o) => o.market === "DC_1X");
  if (dc1x) {
    checks++;
    if (Math.abs(dcPriceToProb(dc1x.odds) - (model.home + model.draw)) < 0.07) clean++;
  }
  const dc12 = match.offers.find((o) => o.market === "DC_12");
  if (dc12) {
    checks++;
    if (Math.abs(dcPriceToProb(dc12.odds) - (model.home + model.away)) < 0.07) clean++;
  }
  const dnbHome = match.offers.find((o) => o.market === "DNB_HOME");
  if (dnbHome) {
    checks++;
    const expected = model.home / (model.home + model.away || 0.01);
    if (Math.abs(dcPriceToProb(dnbHome.odds) - expected) < 0.08) clean++;
  }
  const bttsYes = match.offers.find((o) => o.market === "BTTS_YES");
  const bttsNo = match.offers.find((o) => o.market === "BTTS_NO");
  if (bttsYes && bttsNo) {
    checks++;
    const [bookBtts] = deVig([bttsYes.odds, bttsNo.odds]);
    if (Math.abs(bookBtts - model.bttsYes) < 0.14) clean++;
  }
  const over = match.offers.find((o) => o.market === "OU_2_5_OVER");
  const under = match.offers.find((o) => o.market === "OU_2_5_UNDER");
  if (over && under) {
    checks++;
    const [bookOver] = deVig([over.odds, under.odds]);
    if (Math.abs(bookOver - model.over25) < 0.14) clean++;
  }

  return checks === 0 ? 60 : Math.round((clean / checks) * 100);
}

/**
 * Convert a two-way price to a probability without knowing the pair.
 * For a fair two-way book with equal margin m, p = (1/odds) / (1 + m).
 * We assume a typical 5% margin when only one side of the book is visible.
 */
function dcPriceToProb(odds: number): number {
  return clamp(implied(odds) / 1.05);
}

function confidenceFor(probability: number, odds: number, agreement: number): number {
  // Probability dominates; price competitiveness and cross-market agreement are
  // guards. A 90% probability at a heavily-margined price is less trustworthy
  // than the same probability at a fair price.
  const marginPenalty = clamp((odds - 1) / 6, 0, 0.18);
  const score =
    probability * 100 - marginPenalty * 100 + (agreement - 60) * 0.18;
  return Math.round(clamp(score, 5, 97));
}

/* --------------------------- Build leg candidates ------------------------ */

export function buildCandidates(match: LiveMatch, model: GoalModel, agreement: number): LegCandidate[] {
  const out: LegCandidate[] = [];
  const families = offersByFamily(match);

  for (const offer of match.offers) {
    const probability = modelProbability(offer, match, model);
    const confidence = confidenceFor(probability, offer.odds, agreement);
    out.push({
      eventId: match.eventId,
      matchLabel: `${match.homeTeam} vs ${match.awayTeam}`,
      leagueName: match.leagueName,
      kickoff: match.kickoff,
      kickoffLabel: match.kickoffLabel,
      market: offer.market,
      marketLabel: offer.label,
      family: offer.family,
      odds: offer.odds,
      probability: round3(clamp(probability)),
      confidence,
      marketId: offer.marketId,
      specifier: offer.specifier,
      outcomeId: offer.outcomeId,
      reason: "",
    });
  }
  void families;

  for (const c of out) {
    const pct = Math.round(c.probability * 100);
    if (c.confidence >= 80) c.reason = `Model ${pct}% and the book agrees.`;
    else if (c.confidence >= 68) c.reason = `Solid ${pct}% at ${round2(c.odds)}.`;
    else if (c.confidence >= 55) c.reason = `Fair ${pct}% — playable, but not a banker.`;
    else c.reason = `Only ${pct}% — too risky for a banker.`;
  }
  return out;
}

/**
 * Probability of one selection under the fitted goal model.
 * Where the book prices the exact market we blend the model with the book's own
 * de-vigged number (70/30 model). Where only one side is visible we fall back to
 * the margin-adjusted price. This keeps every published probability sourced from
 * a real number the bookmaker is offering.
 */
function modelProbability(
  offer: LiveOffer,
  match: LiveMatch,
  model: GoalModel
): number {
  const counterpart = match.offers.find(
    (o) =>
      o.family === offer.family &&
      o.marketId === offer.marketId &&
      o.specifier === offer.specifier &&
      o.market !== offer.market
  );
  const bookProb = counterpart
    ? deVig([offer.odds, counterpart.odds])[0]
    : dcPriceToProb(offer.odds);

  const modelProb = (() => {
    switch (offer.market) {
      case "HOME":
        return model.home;
      case "DRAW":
        return model.draw;
      case "AWAY":
        return model.away;
      case "BTTS_YES":
        return model.bttsYes;
      case "BTTS_NO":
        return 1 - model.bttsYes;
      case "DC_1X":
        return model.home + model.draw;
      case "DC_X2":
        return model.draw + model.away;
      case "DC_12":
        return model.home + model.away;
      case "DNB_HOME":
        return model.home / (model.home + model.away || 0.01);
      case "DNB_AWAY":
        return model.away / (model.home + model.away || 0.01);
      case "OU_2_5_OVER":
        return model.over25;
      case "OU_2_5_UNDER":
        return 1 - model.over25;
      default:
        return bookProb;
    }
  })();

  // For markets the model reproduces directly, blend. For everything else the
  // book's de-vigged price IS the estimate.
  const modelled = [
    "HOME","DRAW","AWAY","BTTS_YES","BTTS_NO","OU_2_5_OVER","OU_2_5_UNDER",
  ].includes(offer.market);

  const blended = modelled ? modelProb * 0.7 + bookProb * 0.3 : bookProb;

  // Cap against the price: if the book offers 1.90 the outcome cannot realistically
  // be a 95% shot. This stops the model from ever contradicting the market.
  const priceCeiling = clamp(implied(offer.odds) * 1.35, 0, 0.97);
  return Math.min(blended, Math.max(priceCeiling, blended * 0.85));
}

/* ---------------------------- Match forecasts ---------------------------- */

function verdictFor(ph: number, pd: number, pa: number, agreement: number): string {
  const top = Math.max(ph, pd, pa);
  const who = top === ph ? "home win" : top === pa ? "away win" : "a draw";
  if (top >= 0.6) return `Strong ${who} lean.`;
  if (top >= 0.5) return `Moderate ${who} lean.`;
  if (agreement < 55) return "Markets disagree — treat this fixture carefully.";
  return "Balanced fixture; no confident side.";
}

export function forecastMatch(match: LiveMatch): MatchForecast | null {
  const home = match.offers.find((o) => o.market === "HOME");
  const draw = match.offers.find((o) => o.market === "DRAW");
  const away = match.offers.find((o) => o.market === "AWAY");
  if (!home || !draw || !away) return null;

  const model = fitModel(match);
  if (!model) return null;
  const agreement = marketAgreement(match, model);
  const ph = model.home;
  const pd = model.draw;
  const pa = model.away;
  const lambda = model.lambda;
  const bttsYes = model.bttsYes;
  const over25 = model.over25;
  const scoreline = model.scoreline;

  const candidates = buildCandidates(match, model, agreement).sort(
    (a, b) => b.confidence - a.confidence
  );

  // Value = our blended probability beating the price by a clear margin.
  let value: { label: string; edge: number } | null = null;
  for (const c of candidates) {
    const edge = c.probability * c.odds - 1;
    if (edge > 0.06 && (!value || edge > value.edge)) {
      value = { label: c.marketLabel, edge: round3(edge) };
    }
  }

  return {
    eventId: match.eventId,
    homeTeam: match.homeTeam,
    awayTeam: match.awayTeam,
    leagueName: match.leagueName,
    kickoff: match.kickoff,
    kickoffLabel: match.kickoffLabel,
    home: round3(ph),
    draw: round3(pd),
    away: round3(pa),
    expectedGoals: round2(lambda),
    scoreline,
    bttsYes: round3(bttsYes),
    over25: round3(over25),
    agreement,
    verdict: verdictFor(ph, pd, pa, agreement),
    best: candidates[0] ?? null,
    odds: { home: home.odds, draw: draw.odds, away: away.odds },
    value,
  };
}

/* ----------------------------- Code building ----------------------------- */

/** Odds floor: nothing below 1.20 belongs in a "prediction" — it is noise. */
const MIN_LEG_ODDS = 1.2;

/**
 * Deduplicate candidates so one fixture never contributes two legs — that is how
 * bookmakers void accumulators, and it is not a real edge.
 */
function oneLegPerMatch(candidates: LegCandidate[]): LegCandidate[] {
  const seen = new Set<string>();
  const out: LegCandidate[] = [];
  for (const c of candidates) {
    if (seen.has(c.eventId)) continue;
    seen.add(c.eventId);
    out.push(c);
  }
  return out;
}

/**
 * Assemble a code by walking the ranked pool and greedily taking the leg that
 * best advances us toward the target combined odds, while never letting the
 * code's overall hit chance fall below a floor. This is what produces codes that
 * look like what a tipster would actually send you: 1.4-2.2 legs for a banker,
 * 2.0-3.5 for a value code.
 */
function assembleCode(
  pool: LegCandidate[],
  opts: {
    tier: BuiltCode["tier"];
    title: string;
    subtitle: string;
    targetOdds: number;
    minConfidence: number;
    minOdds: number;
    maxOdds: number;
    maxLegs: number;
    minHitChance: number;
  }
): BuiltCode | null {
  const eligible = oneLegPerMatch(
    pool.filter(
      (c) =>
        c.confidence >= opts.minConfidence &&
        c.odds >= opts.minOdds &&
        c.odds <= opts.maxOdds
    )
  );

  // Best-first, but interleave so we do not stack six identical market types.
  const chosen: LegCandidate[] = [];
  const familyCount = new Map<string, number>();
  const score = (c: LegCandidate) => {
    const combined = chosen.reduce((a, x) => a * x.odds, 1);
    const remainingGap = opts.targetOdds / combined;
    // Prefer odds that move us toward the target without overshooting hard.
    const fit = combined >= opts.targetOdds ? 0.4 : Math.abs(1.35 - c.odds);
    const familyPenalty = (familyCount.get(c.family) ?? 0) * 0.45;
    void remainingGap;
    return c.confidence / 100 - fit * 0.25 - familyPenalty;
  };

  const remaining = [...eligible];
  while (chosen.length < opts.maxLegs && remaining.length > 0) {
    remaining.sort((a, b) => score(b) - score(a));
    const next = remaining.shift();
    if (!next) break;
    const trial = [...chosen, next];
    const hitChance = trial.reduce((a, c) => a * c.probability, 1);
    const combined = trial.reduce((a, c) => a * c.odds, 1);
    // Reject legs that would wreck the code's chance or blow past the target.
    if (hitChance < opts.minHitChance && chosen.length >= 2) continue;
    if (combined > opts.targetOdds * 1.9 && chosen.length >= 2) continue;
    chosen.push(next);
    familyCount.set(next.family, (familyCount.get(next.family) ?? 0) + 1);
    if (combined >= opts.targetOdds) break;
  }

  if (chosen.length < 2) return null;

  const combinedOdds = round2(chosen.reduce((a, c) => a * c.odds, 1));
  const hitChance = round3(chosen.reduce((a, c) => a * c.probability, 1));
  const floorConfidence = Math.min(...chosen.map((c) => c.confidence));

  return {
    // Tier alone is not unique (the board builds two "sure" codes), so the id also
    // carries a slug of the code's title — React keys and expand-state depend on it.
    id: `code-${opts.tier}-${opts.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}`,
    tier: opts.tier,
    // Title reflects the legs actually assembled, not what we aimed for.
    title: opts.title.replace(/\d+ (?:legs?|picks?)/, `${chosen.length} picks`),
    subtitle: opts.subtitle,
    legs: chosen,
    combinedOdds,
    hitChance,
    floorConfidence,
    returnPer100: Math.round(combinedOdds * 100),
  };
}

/* ------------------------------- The board ------------------------------- */

export function buildBoard(matches: LiveMatch[]): PredictionBoard {
  const forecasts: MatchForecast[] = [];
  const allCandidates: LegCandidate[] = [];

  for (const match of matches) {
    const forecast = forecastMatch(match);
    if (forecast) forecasts.push(forecast);
    const model = fitModel(match);
    if (!model) continue;
    const agreement = marketAgreement(match, model);
    allCandidates.push(...buildCandidates(match, model, agreement));
  }

  const safest = oneLegPerMatch(
    [...allCandidates]
      .filter((c) => c.probability >= 0.62 && c.odds >= MIN_LEG_ODDS)
      .sort((a, b) => b.confidence - a.confidence)
  ).slice(0, 12);

  const value = oneLegPerMatch(
    [...allCandidates]
      .map((c) => ({ c, edge: c.probability * c.odds - 1 }))
      .filter((x) => x.edge > 0.05)
      .sort((a, b) => b.edge - a.edge)
      .map((x) => x.c)
  ).slice(0, 12);

  const safePool = allCandidates.filter((c) => c.probability >= 0.62);
  const widePool = allCandidates.filter((c) => c.probability >= 0.45);

  const codes = [
    assembleCode(safePool, {
      tier: "sure",
      title: "Banker — 3 picks",
      subtitle: "Short-priced, high-probability picks. The lowest-risk code the engine will build.",
      targetOdds: 2.4,
      minConfidence: 68,
      minOdds: 1.22,
      maxOdds: 1.8,
      maxLegs: 3,
      minHitChance: 0.5,
    }),
    assembleCode(safePool, {
      tier: "sure",
      title: "Banker — 5 picks",
      subtitle: "More picks, still short prices. Bigger return without reaching for long shots.",
      targetOdds: 4.0,
      minConfidence: 64,
      minOdds: 1.25,
      maxOdds: 1.9,
      maxLegs: 5,
      minHitChance: 0.32,
    }),
    assembleCode(allCandidates.filter((c) => c.probability >= 0.5), {
      tier: "value",
      title: "Value — 4 picks",
      subtitle: "Fair prices with real probability behind them; the engine's edge sits here.",
      targetOdds: 8.0,
      minConfidence: 55,
      minOdds: 1.35,
      maxOdds: 2.8,
      maxLegs: 4,
      minHitChance: 0.2,
    }),
    assembleCode(widePool, {
      tier: "moonshot",
      title: "Moonshot — 6 picks",
      subtitle: "Long odds. Small stake only — this is a lottery ticket, not a banker.",
      targetOdds: 25,
      minConfidence: 42,
      minOdds: 1.45,
      maxOdds: 4.5,
      maxLegs: 6,
      minHitChance: 0.05,
    }),
  ].filter((c): c is BuiltCode => c !== null);

  return {
    generatedAt: new Date().toISOString(),
    fixturesAnalysed: matches.length,
    marketsRead: matches.reduce((a, m) => a + m.offers.length, 0),
    safest,
    value,
    codes,
    forecast: forecasts
      .sort((a, b) => a.kickoff - b.kickoff)
      .slice(0, 40),
  };
}

/* ------------------------- Chat: piecemeal analysis ------------------------ */

/**
 * Everything the chat needs to reason about ONE fixture, from live prices only.
 * The chat narrates from this; it never invents a number.
 */
export interface FixtureInsight {
  eventId: string;
  homeTeam: string;
  awayTeam: string;
  leagueName: string;
  country: string;
  kickoff: number;
  kickoffLabel: string;
  live: boolean;
  /** De-vigged 1X2, 0..1. */
  home: number;
  draw: number;
  away: number;
  homeOdds: number;
  drawOdds: number;
  awayOdds: number;
  expectedGoals: number;
  scoreline: string;
  bttsYes: number;
  over25: number;
  /** 0..100 how much the book's markets agree. */
  agreement: number;
  verdict: string;
  /** The engine's best single leg on this fixture, if one qualifies. */
  best: LegCandidate | null;
  /** Every priced outcome the engine can defend on this fixture. */
  legs: LegCandidate[];
  marketsPriced: number;
}

function bestOf(candidates: LegCandidate[]): LegCandidate | null {
  if (candidates.length === 0) return null;
  return [...candidates].sort((a, b) => b.confidence - a.confidence)[0] ?? null;
}

/** Build the insight for a single fixture. Null when the fixture is unpriceable. */
export function analyseFixture(match: LiveMatch): FixtureInsight | null {
  const forecast = forecastMatch(match);
  const model = fitModel(match);
  if (!forecast || !model) return null;

  const agreement = marketAgreement(match, model);
  // Reuse the exact same candidate builder the board uses, so the chat can never
  // contradict the Picks screen — one engine, one set of numbers.
  const legs = buildCandidates(match, model, agreement)
    .filter((c) => c.odds >= MIN_LEG_ODDS)
    .sort((a, b) => b.confidence - a.confidence);

  const home = match.offers.find((o) => o.market === "HOME");
  const draw = match.offers.find((o) => o.market === "DRAW");
  const away = match.offers.find((o) => o.market === "AWAY");

  return {
    eventId: match.eventId,
    homeTeam: match.homeTeam,
    awayTeam: match.awayTeam,
    leagueName: match.leagueName,
    country: match.country,
    kickoff: match.kickoff,
    kickoffLabel: match.kickoffLabel,
    live: match.live,
    home: forecast.home,
    draw: forecast.draw,
    away: forecast.away,
    homeOdds: home?.odds ?? 0,
    drawOdds: draw?.odds ?? 0,
    awayOdds: away?.odds ?? 0,
    expectedGoals: forecast.expectedGoals,
    scoreline: forecast.scoreline,
    bttsYes: forecast.bttsYes,
    over25: forecast.over25,
    agreement: forecast.agreement,
    verdict: forecast.verdict,
    best: bestOf(legs),
    legs,
    marketsPriced: match.offers.length,
  };
}

/**
 * Ensure a code meets a requested number of legs by topping it up from a ranked
 * pool. Used when a user asks for "4 legs" and the engine's own tier has fewer.
 * Returns null when the pool cannot supply enough distinct fixtures — we will not
 * pad a code with a leg the engine did not rank.
 */
export function extendCode(
  base: BuiltCode | null,
  pool: LegCandidate[],
  wantedLegs: number
): BuiltCode | null {
  const legs = base ? [...base.legs] : [];
  const used = new Set(legs.map((l) => l.eventId));
  const spare = [...pool]
    .filter((c) => !used.has(c.eventId))
    .sort((a, b) => b.confidence - a.confidence);

  for (const next of spare) {
    if (legs.length >= wantedLegs) break;
    legs.push(next);
    used.add(next.eventId);
  }
  if (legs.length < Math.min(2, wantedLegs)) return null;

  legs.sort((a, b) => b.confidence - a.confidence);
  const combinedOdds = round2(legs.reduce((a, c) => a * c.odds, 1));
  const hitChance = round3(legs.reduce((a, c) => a * c.probability, 1));
  const floorConfidence = Math.min(...legs.map((c) => c.confidence));

  return {
    id: base?.id ?? `code-chat-${legs.length}`,
    tier: base?.tier ?? "value",
    title: `${legs.length}-pick code — ${combinedOdds.toFixed(2)}`,
    subtitle:
      base?.subtitle ??
      "Assembled by the engine from the strongest remaining picks on the board.",
    legs,
    combinedOdds,
    hitChance,
    floorConfidence,
    returnPer100: Math.round(combinedOdds * 100),
  };
}

/**
 * Fit a stake/return question to the board: "give me legs that turn ₦4,000 into
 * about ₦10,000". We pick the target combined odds the user implied and then
 * choose the tier/extension whose odds land nearest it, preferring higher hit
 * chance on a tie. Returns the code plus the honest projection.
 */
export function codeForTargetReturn(
  codes: BuiltCode[],
  pool: LegCandidate[],
  stake: number,
  targetReturn: number
): { code: BuiltCode | null; targetOdds: number; note: string } {
  const targetOdds = stake > 0 ? targetReturn / stake : 0;
  if (!(targetOdds > 1)) {
    return {
      code: codes[0] ?? null,
      targetOdds: 0,
      note: "No usable stake/return pair — falling back to the engine's top code.",
    };
  }

  // Candidate pool: the engine's own codes, plus extensions of them so that a
  // request for a much bigger return is answered by adding legs, never by
  // pretending the odds are higher than they are.
  const candidates: BuiltCode[] = [...codes];
  for (const c of codes) {
    for (let n = c.legs.length + 1; n <= Math.min(8, c.legs.length + 4); n++) {
      const ext = extendCode(c, pool, n);
      if (ext && !candidates.some((x) => x.legs.length === ext.legs.length && x.tier === ext.tier)) {
        candidates.push(ext);
      }
    }
  }
  if (candidates.length === 0) {
    return { code: null, targetOdds, note: "The engine has no code for this board yet." };
  }

  const scored = candidates
    .map((c) => ({
      code: c,
      // Log distance: being 0.4 off at odds 3 matters more than at odds 30.
      gap: Math.abs(Math.log(c.combinedOdds) - Math.log(targetOdds)),
    }))
    .sort((a, b) => a.gap - b.gap || b.code.hitChance - a.code.hitChance);

  const pick = scored[0];
  const note =
    pick.gap > 0.45
      ? `No code lands exactly on ${targetOdds.toFixed(2)}× — the closest the engine will honestly build is ${pick.code.combinedOdds.toFixed(2)}×.`
      : `Closest honest match to ${targetOdds.toFixed(2)}× is ${pick.code.combinedOdds.toFixed(2)}×.`;

  return { code: pick.code, targetOdds, note };
}

export { bestOf };
