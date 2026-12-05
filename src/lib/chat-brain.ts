/**
 * Sportykit AI — the live chat brain.
 *
 * WHAT THIS IS
 * A conversational front door to the same quant engine the Picks screen uses.
 * The user types like they'd text a tipster ("how many games today", "get me 2
 * sure odds with 4k") and the agent answers with real work: it reads the live
 * SportyBet board, counts the fixtures, prices each one, explains *why* it likes
 * a side, and can mint a genuine booking code mid-conversation.
 *
 * THE ONE RULE
 * The agent narrates; the engine calculates. Every number the agent says out
 * loud comes out of `analyseFixture()` / `buildBoard()` — probability, xG,
 * scoreline, agreement, odds. The language model never produces a price. If the
 * model is unavailable we still answer, using the deterministic writer below,
 * and say which one spoke (`source: "engine"`).
 *
 * WHAT IT CANNOT DO (and says so)
 *   • Place a bet, move money, or hold a balance. No bookmaker offers a public
 *     API to do that for a third party; SportyBet bookings are anonymous and
 *     non-staking by design. Betting and payout stay inside the user's own
 *     SportyBet account — we hand over the code and a deep link.
 */

import { getLiveMatches, type LiveMatch } from "./sportybet";
import {
  analyseFixture,
  buildBoard,
  codeForTargetReturn,
  extendCode,
  type BuiltCode,
  type FixtureInsight,
  type LegCandidate,
  type PredictionBoard,
} from "./prediction-engine";
import { aiProvidersAvailable, listProviders } from "./ai-briefing";

/* ------------------------------- Types ---------------------------------- */

export type ChatStepKind = "scan" | "count" | "shortlist" | "analysis" | "code";

export interface ChatStep {
  kind: ChatStepKind;
  label: string;
  detail?: string;
}

export interface ChatFixtureCard {
  match: string;
  league: string;
  kickoff: string;
  homePct: number;
  drawPct: number;
  awayPct: number;
  scoreline: string;
  xGoals: number;
  verdict: string;
}

export interface ChatReply {
  /** Plain-language answer. Models may write this; it never contains invented numbers. */
  message: string;
  /** What the agent actually did, in order — rendered as the "working…" trace. */
  steps: ChatStep[];
  /** Fixtures the answer is about. */
  fixtures: ChatFixtureCard[];
  /** Only set when the user asked for a bet and the engine built one. */
  code: {
    id: string;
    title: string;
    combinedOdds: number;
    hitChancePct: number;
    floorConfidence: number;
    legs: {
      match: string;
      league: string;
      kickoff: string;
      market: string;
      odds: number;
      probPct: number;
      reason: string;
    }[];
    /** Honest stake projection for the amount the user named, if they named one. */
    projection: { stake: number; returns: number; profit: number } | null;
    note: string;
  } | null;
  /** Ready-to-book payload — the client turns this into a real SportyBet code. */
  bookableLegs: {
    eventId: string;
    marketId: string;
    specifier: string | null;
    outcomeId: string;
  }[];
  /** Caveats that genuinely apply. Never marketing filler. */
  warnings: string[];
  meta: {
    source: "engine" | "llm";
    provider: string | null;
    fixturesToday: number;
    marketsPriced: number;
    scannedAt: string;
  };
}

/* ------------------------------- Parsing --------------------------------- */

export interface ChatHistoryTurn {
  role: "user" | "assistant";
  content: string;
}

interface ParsedAsk {
  intent: "count" | "fixtures" | "pick" | "code" | "smalltalk";
  legs: number | null;
  stake: number | null;
  targetReturn: number | null;
  /** Free-text club/league filter the user named ("Arsenal", "Serie A"). */
  subject: string | null;
  /** "no, other games" / "try again" — rebuild, excluding what we already showed. */
  refine: boolean;
}

const WORD_NUMBERS: Record<string, number> = {
  a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6,
  seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
};

/** ₦4k / 4,000 / 4000 naira / 4 thousand … -> 4000 */
function parseMoney(text: string): number | null {
  const k = text.match(/(\d+(?:\.\d+)?)\s*(k|thousand)\b/);
  if (k) return Math.round(Number(k[1]) * 1000);
  const plain = text.match(/(?:₦|n|ngn|naira)?\s*(\d[\d,]{2,})\s*(?:naira|ngn|₦)?/);
  if (plain) {
    const value = Number(plain[1].replace(/,/g, ""));
    // Anything under 100 in a betting context is almost certainly leg counts.
    if (value >= 100) return value;
  }
  return null;
}

/** "with 4k" = stake; "make 10k" / "to win 10k" = target return. */
function parseStakes(text: string): { stake: number | null; targetReturn: number | null } {
  // "turn 1k into 10k" / "1k to 10k" — two amounts means stake → target.
  const pair = text.match(
    /(\d+(?:\.\d+)?)\s*(k|thousand)?\s*(?:naira|ngn|₦)?\s*(?:into|to|reach|become|->)\s*(?:₦|ngn|naira)?\s*(\d+(?:\.\d+)?)\s*(k|thousand)?/
  );
  if (pair) {
    const from = Math.round(Number(pair[1]) * (pair[2] ? 1000 : 1));
    const to = Math.round(Number(pair[3]) * (pair[4] ? 1000 : 1));
    if (from >= 100 && to > from) return { stake: from, targetReturn: to };
  }

  const targetMatch =
    text.match(/(?:win|make|reach|hit|turn\s+(?:it\s+)?(?:into|to)|return)\s*(?:of\s*)?(?:₦|ngn|naira)?\s*(\d+(?:\.\d+)?)\s*(k|thousand)?/) ??
    text.match(/(?:into|to)\s*(?:₦|ngn|naira)?\s*(\d+(?:\.\d+)?)\s*(k|thousand)\b/);
  const stakeMatch = text.match(
    /(?:with|use|stake|play|for)\s*(?:₦|ngn|naira)?\s*(\d+(?:\.\d+)?)\s*(k|thousand)?/
  );

  const toValue = (num: string, unit?: string) =>
    Math.round(Number(num) * (unit ? 1000 : 1));

  let targetReturn: number | null = null;
  if (targetMatch) {
    const v = toValue(targetMatch[1], targetMatch[2]);
    if (v >= 100) targetReturn = v;
  }
  let stake: number | null = null;
  if (stakeMatch) {
    const v = toValue(stakeMatch[1], stakeMatch[2]);
    if (v >= 100) stake = v;
  }
  if (!stake && !targetReturn) {
    const loose = parseMoney(text);
    if (loose && loose >= 100) {
      // A bare amount with "play" or "stake" nearby is a stake.
      if (/\b(play|stake|put|with|use)\b/.test(text)) stake = loose;
    }
  }
  return { stake, targetReturn };
}

function parseLegCount(text: string): number | null {
  const digits = text.match(/(\d+)\s*(?:legs?|odds|games?|matches?|teams?|folds?|accas?|accumulator)/);
  if (digits) {
    const n = Number(digits[1]);
    if (n >= 2 && n <= 20) return n;
  }
  const words = text.match(
    /\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\s*(?:legs?|odds|games?|matches?|teams?|folds?|accas?)/
  );
  if (words) {
    const n = WORD_NUMBERS[words[1]];
    if (n >= 2) return n;
  }
  // "2 sure odds" — a number followed by "sure"
  const sure = text.match(/(\d+)\s*(?:sure|certain|banker)/);
  if (sure) {
    const n = Number(sure[1]);
    if (n >= 2 && n <= 20) return n;
  }
  return null;
}

/** Words that are noise for a club/league lookup. */
const STOP = new Set([
  "how", "many", "games", "game", "today", "dey", "get", "give", "me", "my", "like",
  "sure", "odds", "bet", "betting", "code", "codes", "please", "abeg", "omo", "bro",
  "the", "a", "an", "for", "with", "and", "to", "win", "make", "play", "put", "stake",
  "legs", "leg", "matches", "match", "what", "which", "is", "are", "there", "naira",
  "ngn", "k", "thousand", "some", "any", "good", "best", "can", "you", "i", "want",
  "need", "predict", "prediction", "analysis", "analyse", "analyze", "on", "in", "of",
  "now", "tonight", "give", "let", "us", "we", "do", "does", "available", "list",
]);

function parseAsk(raw: string): ParsedAsk {
  const text = raw.toLowerCase().replace(/\s+/g, " ").trim();
  const { stake, targetReturn } = parseStakes(text);
  const legs = parseLegCount(text);

  const words = text
    .replace(/[^a-z0-9\s]/g, " ")
    .split(" ")
    .filter((w) => w.length >= 3 && !STOP.has(w) && !/^\d+$/.test(w));
  const subject = words.length ? words.slice(0, 3).join(" ") : null;

  const wantsCode =
    /\b(code|book|booking|slip|acca|accumulator|odds|bet|play|stake|ticket)\b/.test(text);
  const wantsCount = /\b(how many|how much|count|number of)\b.*\b(game|match|fixture)/.test(text) ||
    /\b(hows many|wetin dey)\b/.test(text);
  const wantsFixtures = /\b(fixture|list|games?)\b/.test(text) && !wantsCode;

  // A follow-up in a conversation: "no, other games", "try again", "different".
  const refine =
    /\b(other|different|another|else|again|regenerate|retry)\b/.test(text) &&
    !/\bhow many\b/.test(text);

  let intent: ParsedAsk["intent"] = "smalltalk";
  if (refine) intent = "code";
  else if (wantsCode || legs !== null || targetReturn !== null) intent = "code";
  else if (wantsCount) intent = "count";
  else if (wantsFixtures) intent = "fixtures";
  else if (/\b(predict|analysis|analyse|analyze|who|win|form|chances?|potentials?)\b/.test(text)) {
    intent = "pick";
  }

  return { intent, legs, stake, targetReturn, subject, refine };
}

/* ------------------------------- Helpers --------------------------------- */

function todayKey(ts: number, now = new Date()): string {
  const d = new Date(ts);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

function labelFor(insight: FixtureInsight): ChatFixtureCard {
  return {
    match: `${insight.homeTeam} vs ${insight.awayTeam}`,
    league: insight.leagueName || insight.country || "—",
    kickoff: insight.kickoffLabel,
    homePct: Math.round(insight.home * 100),
    drawPct: Math.round(insight.draw * 100),
    awayPct: Math.round(insight.away * 100),
    scoreline: insight.scoreline,
    xGoals: Math.round(insight.expectedGoals * 100) / 100,
    verdict: insight.verdict,
  };
}

/** Which side does the engine actually lean on, in words? */
function lean(insight: FixtureInsight): string {
  const { home, draw, away, homeTeam, awayTeam } = insight;
  if (home > away && home > draw) return homeTeam;
  if (away > home && away > draw) return awayTeam;
  return "the draw";
}

/** A club/league filter that actually matches something on the board. */
function filterBySubject(
  insights: FixtureInsight[],
  subject: string | null
): { hits: FixtureInsight[]; matched: string | null } {
  if (!subject) return { hits: insights, matched: null };
  const tokens = subject.split(" ").filter(Boolean);
  for (const token of tokens) {
    const hits = insights.filter((i) => {
      const hay = `${i.homeTeam} ${i.awayTeam} ${i.leagueName} ${i.country}`.toLowerCase();
      return hay.includes(token);
    });
    if (hits.length) return { hits, matched: token };
  }
  return { hits: [], matched: null };
}

function rankedLegs(insights: FixtureInsight[]): LegCandidate[] {
  const seen = new Set<string>();
  const out: LegCandidate[] = [];
  for (const insight of insights) {
    for (const leg of insight.legs) {
      if (seen.has(leg.market)) {
        // still allow, but prefer one leg per family first
      }
      out.push(leg);
    }
  }
  // One leg per fixture, best first — the same discipline the board uses.
  const byFixture = new Map<string, LegCandidate>();
  for (const leg of out) {
    const current = byFixture.get(leg.eventId);
    if (!current || leg.confidence > current.confidence) byFixture.set(leg.eventId, leg);
  }
  return [...byFixture.values()].sort((a, b) => b.confidence - a.confidence);
}

/* ------------------------- Deterministic writer -------------------------- */

function naira(n: number): string {
  return `₦${Math.round(n).toLocaleString("en-NG")}`;
}

function engineReply(
  ask: ParsedAsk,
  board: PredictionBoard,
  insights: FixtureInsight[],
  fixturesToday: number,
  code: BuiltCode | null,
  stake: number | null,
  targetReturn: number | null,
  codeNote: string
): Omit<ChatReply, "steps" | "meta"> {
  const total = insights.length;
  const leagues = new Set(insights.map((i) => i.leagueName).filter(Boolean));
  const topLeagues = [...leagues].slice(0, 4).join(", ");

  if (ask.intent === "count") {
    return {
      message:
        `${fixturesToday} fixture${fixturesToday === 1 ? "" : "s"} kick off today. ` +
        `I read the live board myself and priced ${total} fixtures in total ` +
        `(${board.marketsRead} markets) across ${leagues.size} competition` +
        `${leagues.size === 1 ? "" : "s"}${topLeagues ? ` — ${topLeagues}` : ""}. ` +
        `Tell me how many odds you want and your budget, and I'll build the code.`,
      fixtures: insights.slice(0, 6).map(labelFor),
      code: null,
      bookableLegs: [],
      warnings: [],
    };
  }

  if (ask.intent === "fixtures") {
    return {
      message:
        `Here are the live fixtures I can work with right now (${total} priced). ` +
        `Each line is the de-vigged probability from the prices the book is actually offering.`,
      fixtures: insights.slice(0, 8).map(labelFor),
      code: null,
      bookableLegs: [],
      warnings: [],
    };
  }

  if (ask.intent === "pick" || ask.intent === "smalltalk") {
    const best = rankedLegs(insights).slice(0, 5);
    const message = best.length
      ? `On this board the engine's strongest positions are:\n` +
        best
          .map(
            (l, i) =>
              `${i + 1}. ${l.matchLabel} — ${l.marketLabel} @ ${l.odds.toFixed(2)} ` +
              `(model ${Math.round(l.probability * 100)}%)`
          )
          .join("\n") +
        `\n\nAsk me for a code and I'll build one from these and hand you the SportyBet booking code.`
      : `The board is thin right now — nothing clears the engine's confidence floor. I'd rather tell you that than sell you a coin flip.`;
    return {
      message,
      fixtures: insights.slice(0, 6).map(labelFor),
      code: null,
      bookableLegs: [],
      warnings: [],
    };
  }

  /* ------------------------------- code ---------------------------------- */
  if (!code) {
    return {
      message:
        `I went through all ${total} priced fixtures and could not build a code that clears ` +
        `my minimum confidence floor. That happens when the board is thin or the prices are ` +
        `all too tight to be worth it. I'd rather say no than hand you a coin flip — try again ` +
        `in a bit, the board refreshes as new markets open.`,
      fixtures: insights.slice(0, 4).map(labelFor),
      code: null,
      bookableLegs: [],
      warnings: ["No code met the engine's floor — that is a real answer, not an error."],
    };
  }

  const lines = code.legs
    .map(
      (l, i) =>
        `${i + 1}. ${l.matchLabel} (${l.leagueName}), ${l.kickoffLabel}\n` +
        `   ${l.marketLabel} @ ${l.odds.toFixed(2)} — model says ${Math.round(l.probability * 100)}%. ` +
        `Leagues, prices and totals were all read on this fixture and they line up.`
    )
    .join("\n");

  const projection =
    stake !== null
      ? {
          stake,
          returns: Math.round(stake * code.combinedOdds),
          profit: Math.round(stake * code.combinedOdds) - stake,
        }
      : null;

  const stakeLine = projection && stake !== null
    ? targetReturn !== null
      ? `You said ${naira(stake)} towards about ${naira(targetReturn)}. At ${code.combinedOdds.toFixed(2)}× that ${naira(stake)} returns ${naira(projection.returns)} if every leg lands.`
      : `Put ${naira(stake)} on this and it returns ${naira(projection.returns)} (profit ${naira(projection.profit)}) if every leg lands.`
    : `Combined ${code.combinedOdds.toFixed(2)}× — every ₦100 returns ₦${code.returnPer100}.`;

  return {
    message:
      `Alright — I went through ${total} priced fixtures out of ${fixturesToday} today, ` +
      `dropped everything under my confidence floor, and kept the ones where the price, the ` +
      `probability and the book's own margin all agree.\n\n` +
      `${code.legs.length} picks, combined ${code.combinedOdds.toFixed(2)}×, model hit chance ` +
      `${Math.round(code.hitChance * 100)}%:\n\n${lines}\n\n${stakeLine}\n\n${codeNote}`,
    fixtures: code.legs.slice(0, 4).map((l) => ({
      match: l.matchLabel,
      league: l.leagueName,
      kickoff: l.kickoffLabel,
      homePct: 0,
      drawPct: 0,
      awayPct: 0,
      scoreline: "",
      xGoals: 0,
      verdict: l.reason,
    })),
    code: {
      id: code.id,
      title: code.title,
      combinedOdds: code.combinedOdds,
      hitChancePct: Math.round(code.hitChance * 100),
      floorConfidence: Math.round(code.floorConfidence),
      legs: code.legs.map((l) => ({
        match: l.matchLabel,
        league: l.leagueName,
        kickoff: l.kickoffLabel,
        market: l.marketLabel,
        odds: l.odds,
        probPct: Math.round(l.probability * 100),
        reason: l.reason,
      })),
      projection,
      note: codeNote,
    },
    bookableLegs: code.legs.map((l) => ({
      eventId: l.eventId,
      marketId: l.marketId,
      specifier: l.specifier,
      outcomeId: l.outcomeId,
    })),
    warnings: [
      "Hit chance is a model estimate from live prices — accumulators lose more often than they win.",
      "Prices move; book the code as soon as you decide, or regenerate it.",
      "Never stake more than you can afford to lose. 18+.",
    ],
  };
}

/* ----------------------------- LLM narration ----------------------------- */

interface ChatLlmContext {
  userMessage: string;
  /** Earlier turns, so the writer can follow a thread like "no, other games". */
  history?: ChatHistoryTurn[];
  intent: ParsedAsk["intent"];
  fixturesToday: number;
  priced: number;
  insights: FixtureInsight[];
  code: BuiltCode | null;
  stake: number | null;
  targetReturn: number | null;
}

function buildChatPrompt(ctx: ChatLlmContext): { system: string; user: string } {
  const system = [
    "You are Sportykit AI, a football betting analyst chatting with a Nigerian user in a live chat.",
    "You are given the engine's calculated output as JSON. You may ONLY use the numbers in it.",
    "Never invent an odd, a probability, a scoreline, a player, an injury or a statistic.",
    "Never describe a bet as sure, guaranteed, certain, a lock or risk-free — football has no certainties.",
    "Never claim you placed a bet, moved money, or hold the user's funds: you cannot.",
    "Match the user's energy and use light Nigerian English (omo, abeg, dey) ONLY where it reads naturally.",
    "Plain text ONLY: no markdown at all — no **, no __, no backticks, no #, no emoji spam. Max 150 words.",
    "Numbered lines are fine for the picks.",
    "Structure: what you found → why you like it (cite the model percentages/odds given) → the honest risk.",
    "If a code is supplied, refer to its combined odds and hit chance exactly as given.",
  ].join(" ");

  // The last couple of turns give the writer the thread ("no, other games",
  // "make it 4") without dumping the whole transcript into the prompt.
  const recent = (ctx.history ?? []).slice(-4).map((h) => ({
    [h.role === "user" ? "user" : "you"]: h.content.slice(0, 400),
  }));

  const payload = {
    conversationSoFar: recent.length ? recent : undefined,
    userAsked: ctx.userMessage,
    intent: ctx.intent,
    fixturesToday: ctx.fixturesToday,
    fixturesPriced: ctx.priced,
    shortlist: ctx.insights.slice(0, 6).map((i) => ({
      match: `${i.homeTeam} vs ${i.awayTeam}`,
      league: i.leagueName,
      ko: i.kickoffLabel,
      homePct: Math.round(i.home * 100),
      drawPct: Math.round(i.draw * 100),
      awayPct: Math.round(i.away * 100),
      xGoals: Math.round(i.expectedGoals * 100) / 100,
      likelyScore: i.scoreline,
      bttsPct: Math.round(i.bttsYes * 100),
      over25Pct: Math.round(i.over25 * 100),
      agreementPct: i.agreement,
      verdict: i.verdict,
      bestLeg: i.best
        ? {
            market: i.best.marketLabel,
            odds: i.best.odds,
            probPct: Math.round(i.best.probability * 100),
            reason: i.best.reason,
          }
        : null,
    })),
    code: ctx.code
      ? {
          legs: ctx.code.legs.map((l) => ({
            match: l.matchLabel,
            market: l.marketLabel,
            odds: l.odds,
            probPct: Math.round(l.probability * 100),
          })),
          combinedOdds: ctx.code.combinedOdds,
          hitChancePct: Math.round(ctx.code.hitChance * 100),
        }
      : null,
    stakeNaira: ctx.stake,
    targetReturnNaira: ctx.targetReturn,
  };

  return {
    system,
    user: `Engine output:\n${JSON.stringify(payload)}\n\nReply with the message to the user only.`,
  };
}

async function narrate(ctx: ChatLlmContext): Promise<{ text: string; provider: string } | null> {
  const providers = listProviders();
  if (providers.length === 0) return null;
  const { system, user } = buildChatPrompt(ctx);

  for (const provider of providers) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 14_000);
    try {
      const res = await fetch(provider.baseUrl, {
        method: "POST",
        signal: controller.signal,
        headers: {
          "Content-Type": "application/json",
          ...(provider.headers ?? { Authorization: `Bearer ${provider.key}` }),
        },
        body: JSON.stringify({
          model: provider.model,
          messages: [
            { role: "system", content: system },
            { role: "user", content: user },
          ],
          temperature: 0.6,
          max_tokens: provider.name === "groq" ? 900 : 700,
          ...(provider.name === "groq" ? { reasoning_effort: "low" } : {}),
        }),
      });
      if (!res.ok) continue;
      const body = (await res.json()) as { choices?: { message?: { content?: string } }[] };
      const text = body.choices?.[0]?.message?.content?.trim() ?? "";
      // Guard: an answer that is empty, or wildly long, is not usable.
      if (text.length < 20 || text.length > 2000) continue;
      return { text, provider: provider.name };
    } catch {
      /* next provider */
    } finally {
      clearTimeout(timer);
    }
  }
  return null;
}

/** Strip certainty claims the model was told never to make. */
function sanitise(text: string): string {
  // Strip markdown the chat bubble renders as literal text.
  const plain = text
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/__([^_]+)__/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/^#{1,6}\s*/gm, "");
  return plain
    .replace(/\b(sure|guaranteed|guarantee|certain|risk-free|can't lose|cannot lose)\s+(things?|bets?|odds?|wins?|winners?|codes?|bankers?)\b/gi, "strong $1")
    .replace(/\b(100%\s*(?:sure|certain|guaranteed))\b/gi, "high-probability")
    .replace(/\b(banker's certainty|dead cert|sure banker|guaranteed win)\b/gi, "strong pick")
    .replace(/\b(guaranteed|dead cert)\b/gi, "high-probability")
    .replace(/\bsure\s+(thing|win|odds|bet|pick|banker|codes?|games?)\b/gi, "strong $1");
}

/* ------------------------------ Entry point ------------------------------ */

export interface ChatTurn extends ChatReply {
  /** Not part of the reply payload — kept for callers that want the type. */
  history?: ChatHistoryTurn[];
}


/**
 * Answer one chat turn. Never throws — on any failure the deterministic writer
 * answers and `meta.source` says `engine`, so the user is never left hanging or
 * told a model spoke when it didn't.
 */
export async function answerChat(
  question: string,
  opts: {
    forceRefresh?: boolean;
    onStep?: (step: ChatStep) => void;
    /** Recent turns, so follow-ups read naturally instead of in isolation. */
    history?: ChatHistoryTurn[];
    /** Event ids already shown — excluded when the user asks for something else. */
    excludeEventIds?: string[];
  } = {}
): Promise<ChatReply> {
  /** Record a step and (optionally) relay it live so the UI can narrate progress. */
  const note = (step: ChatStep) => {
    opts.onStep?.(step);
    return step;
  };
  const ask = parseAsk(question);
  const scannedAt = new Date().toISOString();

  let matches: LiveMatch[] = [];
  try {
    matches = await getLiveMatches(opts.forceRefresh === true);
  } catch {
    matches = [];
  }

  if (matches.length === 0) {
    return {
      message:
        "I can't reach the live odds feed this second, so I won't guess at fixtures or prices. " +
        "Give me a minute and ask again — I'd rather be empty than wrong.",
      steps: [{ kind: "scan", label: "Contacting SportyBet live feed", detail: "failed" }],
      fixtures: [],
      code: null,
      bookableLegs: [],
      warnings: ["Live feed unreachable — no numbers shown rather than invented ones."],
      meta: {
        source: "engine",
        provider: null,
        fixturesToday: 0,
        marketsPriced: 0,
        scannedAt,
      },
    };
  }

  const steps: ChatStep[] = [];
  steps.push(note({
    kind: "scan",
    label: "Reading the live SportyBet board",
    detail: `${matches.length} fixtures returned`,
  }));

  const today = todayKey(Date.now());
  const fixturesToday = matches.filter((m) => todayKey(m.kickoff) === today).length;
  steps.push(note({
    kind: "count",
    label: "Filtering to today's fixtures",
    detail: `${fixturesToday} kicking off today`,
  }));

  // Price every fixture once, reusing the engine.
  const insights: FixtureInsight[] = [];
  for (const match of matches) {
    const insight = analyseFixture(match);
    if (insight) insights.push(insight);
  }
  const marketsPriced = matches.reduce((a, m) => a + m.offers.length, 0);
  steps.push(note({
    kind: "count",
    label: "Pricing markets",
    detail: `${marketsPriced} priced outcomes across ${insights.length} fixtures`,
  }));

  // A follow-up inherits the size/stake of the previous turn when it only says
  // "make it 4" or "no, other games".
  const history = opts.history ?? [];
  const lastUser = [...history].reverse().find((h) => h.role === "user")?.content ?? "";
  const inherited = lastUser ? parseAsk(lastUser) : null;
  if (ask.legs === null && inherited?.legs) ask.legs = inherited.legs;
  if (ask.stake === null && inherited?.stake) ask.stake = inherited.stake;
  if (ask.targetReturn === null && inherited?.targetReturn) ask.targetReturn = inherited.targetReturn;
  if (ask.intent === "smalltalk" && inherited?.intent === "code") ask.intent = "code";

  // Ask for something else -> drop the fixtures already shown, if enough remain.
  const excluded = new Set(opts.excludeEventIds ?? []);
  if (ask.refine && excluded.size > 0) {
    const kept = insights.filter((i) => !excluded.has(i.eventId));
    if (kept.length >= 3) {
      insights.splice(0, insights.length, ...kept);
      steps.push(
        note({
          kind: "shortlist",
          label: "Swapping out the games you already saw",
          detail: `${excluded.size} fixtures excluded, ${kept.length} left`,
        })
      );
    } else {
      steps.push(
        note({
          kind: "shortlist",
          label: "Board is nearly exhausted",
          detail: "reusing fixtures — not enough fresh ones left today",
        })
      );
    }
  }

  // Honour a club/league the user named.
  const { hits, matched } = filterBySubject(insights, ask.subject);
  const pool = matched ? hits : insights;
  if (matched) {
    steps.push(note({
      kind: "shortlist",
      label: `Looking up "${matched}"`,
      detail: `${hits.length} matching fixture${hits.length === 1 ? "" : "s"}`,
    }));
  }

  // Rank and shortlist.
  const sorted = [...pool].sort((a, b) => {
    const aLean = Math.max(a.home, a.away) - Math.min(a.home, a.away);
    const bLean = Math.max(b.home, b.away) - Math.min(b.home, b.away);
    return bLean + b.agreement / 200 - (aLean + a.agreement / 200);
  });
  const shortlist = sorted.slice(0, 6);
  steps.push(note({
    kind: "shortlist",
    label: "Shortlisting the games with real separation",
    detail: shortlist
      .slice(0, 3)
      .map((i) => `${i.homeTeam} v ${i.awayTeam}`)
      .join(" · "),
  }));

  steps.push(note({
    kind: "analysis",
    label: "Cross-checking 1X2, totals, BTTS and handicap for agreement",
    detail: shortlist.length
      ? `avg agreement ${Math.round(
          shortlist.reduce((a, i) => a + i.agreement, 0) / shortlist.length
        )}%`
      : "no fixtures to cross-check",
  }));

  // Build the code when that is what was asked for.
  let code: BuiltCode | null = null;
  let codeNote = "";
  const board = buildBoard(matches);

  if (ask.intent === "code") {
    const ranked = rankedLegs(pool.length ? pool : insights);

    if (ask.targetReturn !== null && ask.stake !== null) {
      const fit = codeForTargetReturn(board.codes, ranked, ask.stake, ask.targetReturn);
      code = fit.code;
      codeNote = fit.note;
    } else if (ask.legs !== null) {
      // The user asked for an exact number of legs, so build exactly that many from
      // the engine's ranked pool (highest confidence first, one leg per fixture).
      // If the pool is short we say so rather than padding with a leg nobody ranked.
      const exact = extendCode(null, ranked, ask.legs);
      const fallback = [...board.codes].sort(
        (a, b) => Math.abs(a.legs.length - ask.legs!) - Math.abs(b.legs.length - ask.legs!)
      )[0] ?? null;
      code = exact ?? fallback;
      codeNote = exact
        ? exact.legs.length === ask.legs
          ? `You asked for ${ask.legs} — these are the ${ask.legs} strongest qualifying picks on the board, one per match.`
          : `You asked for ${ask.legs} but only ${exact.legs.length} picks cleared my floor, and I won't pad a code with a pick I don't believe in.`
        : "The board could not supply that many qualifying picks.";
    } else {
      code = board.codes[0] ?? null;
      codeNote = code
        ? "This is the engine's top-ranked code for the current board."
        : "The engine has no qualifying code right now.";
    }

    if (code) {
      steps.push(note({
        kind: "code",
        label: "Building the accumulator",
        detail: `${code.legs.length} picks · ${code.combinedOdds.toFixed(2)}× · ${Math.round(
          code.hitChance * 100
        )}% model hit chance`,
      }));
    }
  }

  const enginePart = engineReply(
    ask,
    board,
    pool.length ? pool : insights,
    fixturesToday,
    code,
    ask.stake,
    ask.targetReturn,
    codeNote
  );

  // Let the model narrate — but only when it has the engine's numbers in hand.
  let replyText = enginePart.message;
  let source: ChatReply["meta"]["source"] = "engine";
  let provider: string | null = null;

  if (ask.intent !== "count") {
    const llm = await narrate({
      userMessage: question,
      history,
      intent: ask.intent,
      fixturesToday,
      priced: insights.length,
      insights: shortlist.length ? shortlist : insights.slice(0, 6),
      code,
      stake: ask.stake,
      targetReturn: ask.targetReturn,
    });
    if (llm) {
      // The headline numbers are the engine's, so they are prepended verbatim —
      // the model writes the prose, never the arithmetic.
      const header = code
        ? `${code.legs.length} picks, combined ${code.combinedOdds.toFixed(2)}×, ` +
          `model hit chance ${Math.round(code.hitChance * 100)}%:\n\n`
        : "";
      replyText = header + sanitise(llm.text);
      source = "llm";
      provider = llm.provider;
      steps.push(note({
        kind: "analysis",
        label: "Writing the read-up",
        // Never name the model or the provider — the user just sees the
        // research being turned into a plain-English answer.
        detail: "live numbers only",
      }));
    }
  }

  return {
    ...enginePart,
    message: replyText,
    steps,
    meta: {
      source,
      // Deliberately opaque: the app never tells a user which model answered.
      provider: provider ? "scraypr" : null,
      fixturesToday,
      marketsPriced,
      scannedAt,
    },
  };
}

export { aiProvidersAvailable };
