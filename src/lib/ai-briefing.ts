/**
 * Sportykit AI — the language-model layer.
 *
 * WHAT THE AI DOES HERE
 * The deterministic quant engine (prediction-engine.ts) owns every number: the
 * probabilities, the legs, the odds, the hit chance. The LLM never invents a
 * price or a probability — it receives the engine's finished JSON and writes the
 * short human briefing on top: why these legs, what the risk really is, what to
 * watch. That split is deliberate. A language model is good at explaining a
 * model; it is not allowed to be the model.
 *
 * PROVIDERS (all free-tier, no credit card, OpenAI-compatible chat completions)
 *   AZURE_OPENAI_*  — Azure OpenAI deployment (highest priority if configured)
 *   GEMINI_API_KEY  — Google AI Studio, very generous free tier
 *   GROQ_API_KEY    — fastest inference, 1k requests/day free
 *   OPENROUTER_API_KEY — many :free models behind one key
 *
 * Keys live ONLY in server env vars (Vercel). Nothing is ever sent to the
 * browser. If no key is configured the product still ships: `pickBriefing()`
 * falls back to a deterministic, template-written briefing built from the same
 * engine numbers. The UI is told which one it got (`source`), so it can be
 * honest about it.
 */

import type { BuiltCode, LegCandidate, PredictionBoard } from "./prediction-engine";

/* ------------------------------- Types ---------------------------------- */

export type BriefingSource = "llm" | "template";

export interface AiBriefing {
  source: BriefingSource;
  provider: string | null;
  /** One-line headline for the board, e.g. "Tonight's bankers are in the Bundesliga". */
  headline: string;
  /** Two or three sentences of reasoning about the top code. */
  analysis: string;
  /** Per-code one-liners keyed by code id. */
  codeNotes: Record<string, string>;
  /** Genuine risk warnings the user should read before staking. */
  warnings: string[];
  /**
   * Set when the engine and the AI disagree about a leg's strength. The UI
   * surfaces these so we never quietly present a model conflict as fact.
   */
  flagged?: string[];
}

export interface ProviderConfig {
  name: string;
  baseUrl: string;
  model: string;
  key: string;
  headers?: Record<string, string>;
}

/* ------------------------------ Providers -------------------------------- */

function providers(): ProviderConfig[] {
  const list: ProviderConfig[] = [];

  // Azure OpenAI — used when the user has an Azure deployment configured.
  const azureKey = process.env.AZURE_OPENAI_API_KEY;
  const azureEndpoint = process.env.AZURE_OPENAI_ENDPOINT;
  const azureDeployment = process.env.AZURE_OPENAI_DEPLOYMENT;
  const azureVersion = process.env.AZURE_OPENAI_API_VERSION ?? "2024-10-21";
  if (azureKey && azureEndpoint && azureDeployment) {
    const base = azureEndpoint.replace(/\/+$/, "");
    list.push({
      name: "azure-openai",
      baseUrl: `${base}/openai/deployments/${azureDeployment}/chat/completions?api-version=${azureVersion}`,
      model: azureDeployment,
      key: azureKey,
      headers: { "api-key": azureKey },
    });
  }

  if (process.env.GEMINI_API_KEY) {
    list.push({
      name: "gemini",
      baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
      model: process.env.GEMINI_MODEL ?? "gemini-2.5-flash",
      key: process.env.GEMINI_API_KEY,
    });
  }

  if (process.env.GROQ_API_KEY) {
    list.push({
      name: "groq",
      baseUrl: "https://api.groq.com/openai/v1/chat/completions",
      model: process.env.GROQ_MODEL ?? "openai/gpt-oss-120b",
      key: process.env.GROQ_API_KEY,
    });
  }

  if (process.env.OPENROUTER_API_KEY) {
    list.push({
      name: "openrouter",
      baseUrl: "https://openrouter.ai/api/v1/chat/completions",
      model: process.env.OPENROUTER_MODEL ?? "google/gemma-4-31b-it:free",
      key: process.env.OPENROUTER_API_KEY,
      headers: { "HTTP-Referer": "https://sportykit.vercel.app", "X-Title": "Sportykit" },
    });
  }

  return list;
}

/** Exported so other agent surfaces (chat) reuse the exact same provider chain. */
export function listProviders(): ProviderConfig[] {
  return providers();
}

export function aiIsConfigured(): boolean {
  return providers().length > 0;
}

export function aiProvidersAvailable(): string[] {
  return providers().map((p) => `${p.name}:${p.model}`);
}

/* -------------------------------- Prompt --------------------------------- */

function compactLeg(leg: LegCandidate) {
  return {
    match: leg.matchLabel,
    league: leg.leagueName,
    ko: leg.kickoffLabel,
    market: leg.marketLabel,
    odds: leg.odds,
    modelProbPct: Math.round(leg.probability * 100),
  };
}

function buildPrompt(board: PredictionBoard) {
  const top = board.codes[0];
  const payload = {
    fixturesAnalysed: board.fixturesAnalysed,
    marketsRead: board.marketsRead,
    codes: board.codes.map((c: BuiltCode) => ({
      tier: c.tier,
      title: c.title,
      combinedOdds: c.combinedOdds,
      hitChancePct: Math.round(c.hitChance * 100),
      legs: c.legs.map(compactLeg),
    })),
    topFixtures: board.forecast.slice(0, 8).map((f) => ({
      match: `${f.homeTeam} vs ${f.awayTeam}`,
      league: f.leagueName,
      ko: f.kickoffLabel,
      homePct: Math.round(f.home * 100),
      drawPct: Math.round(f.draw * 100),
      awayPct: Math.round(f.away * 100),
      xGoals: f.expectedGoals,
      likelyScore: f.scoreline,
      marketAgreementPct: f.agreement,
      verdict: f.verdict,
    })),
  };

  const system = [
    "You are Sportykit AI, a football betting analyst writing for a Nigerian bettor.",
    "You are given a quant engine's finished output. NEVER invent numbers: use only",
    "the odds, probabilities and hit chances supplied. Never claim a bet is certain —",
    "football has no certainties, and saying so is a hard rule.",
    "Never use the words sure, guaranteed, certain, banker's certainty, lock or",
    "risk-free to describe an outcome — these are model estimates, not promises.",
    "Reply with STRICT JSON only, no markdown fences, matching this shape:",
    '{"headline":string,"analysis":string,"codeNotes":{ [codeTitle]:string },"warnings":[string]}',
    "headline: max 70 chars, punchy, mentions the league or the theme.",
    "analysis: 2-3 sentences on why the top code holds together and what would break it.",
    "codeNotes: one short sentence per code title, plain language.",
    "warnings: 1-3 concrete, honest risk notes (e.g. rotation, early kick-offs across time zones, low-odds legs adding little).",
  ].join(" ");

  const user = [
    "Engine output:",
    JSON.stringify(top ? payload : { ...payload, codes: [] }),
    "",
    "Write the briefing JSON now.",
  ].join("\n");

  return { system, user };
}

/* --------------------------------- Call ---------------------------------- */

interface ChatChoice {
  message?: { content?: string };
}

function extractJson(text: string): unknown {
  const trimmed = text.trim().replace(/^```(?:json)?/i, "").replace(/```$/, "").trim();
  const tryParse = (candidate: string): unknown => {
    try {
      return JSON.parse(candidate);
    } catch {
      return null;
    }
  };

  const direct = tryParse(trimmed);
  if (direct) return direct;

  const start = trimmed.indexOf("{");
  if (start === -1) return null;

  // Walk the string tracking brace depth and string state so we can recover the
  // longest balanced object. Reasoning models occasionally get cut off by the
  // token ceiling mid-JSON; salvaging the complete prefix beats losing the reply.
  let depth = 0;
  let inString = false;
  let escaped = false;
  let best = "";
  for (let i = start; i < trimmed.length; i++) {
    const ch = trimmed[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') inString = true;
    else if (ch === "{") depth++;
    else if (ch === "}") {
      depth--;
      if (depth === 0) {
        const candidate = trimmed.slice(start, i + 1);
        const parsed = tryParse(candidate);
        if (parsed) best = candidate;
      }
    }
  }
  return best ? tryParse(best) : null;
}

function coerce(raw: unknown): Omit<AiBriefing, "source" | "provider"> | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  const headline = typeof o.headline === "string" ? o.headline.slice(0, 120) : "";
  const analysis = typeof o.analysis === "string" ? o.analysis.slice(0, 700) : "";
  if (!headline && !analysis) return null;

  const codeNotes: Record<string, string> = {};
  if (o.codeNotes && typeof o.codeNotes === "object") {
    for (const [k, v] of Object.entries(o.codeNotes as Record<string, unknown>)) {
      if (typeof v === "string") codeNotes[k] = v.slice(0, 240);
    }
  }
  const warnings = Array.isArray(o.warnings)
    ? (o.warnings as unknown[]).filter((w): w is string => typeof w === "string").slice(0, 4)
    : [];

  return { headline, analysis, codeNotes, warnings };
}

/** Ask the first working provider. Returns null if none answered sensibly. */
async function callLlm(
  board: PredictionBoard
): Promise<{ briefing: Omit<AiBriefing, "source"> ; provider: string } | null> {
  const { system, user } = buildPrompt(board);

  for (const provider of providers()) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12_000);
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
          temperature: 0.4,
          // Reasoning models (gpt-oss on Groq) spend part of the budget thinking,
          // so give real headroom or the JSON gets truncated mid-object.
          max_tokens: provider.name === "groq" ? 1600 : 900,
          ...(provider.name === "groq"
            ? { reasoning_effort: "low", response_format: { type: "json_object" } }
            : {}),
        }),
      });

      if (!res.ok) {
        console.warn(`[scraypr-ai] ${provider.name} HTTP ${res.status}`);
        continue;
      }

      const body = (await res.json()) as { choices?: ChatChoice[] };
      const text = body.choices?.[0]?.message?.content ?? "";
      const parsed = coerce(extractJson(text));
      if (parsed) {
        return { briefing: { ...parsed, provider: provider.name }, provider: provider.name };
      }
      console.warn(`[scraypr-ai] ${provider.name} returned unusable output`);
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      console.warn(`[scraypr-ai] ${provider.name} failed: ${msg}`);
    } finally {
      clearTimeout(timer);
    }
  }
  return null;
}

/* ------------------------------- Fallback -------------------------------- */

/**
 * Deterministic briefing built purely from engine output.
 * Used when no model key is configured or every provider is down — the app must
 * still brief the user, and it must never look like it is guessing.
 */
function templateBriefing(board: PredictionBoard): AiBriefing {
  const top = board.codes[0];
  const codeNotes: Record<string, string> = {};
  for (const code of board.codes) {
    codeNotes[code.title] =
      `${code.legs.length} picks at combined ${code.combinedOdds.toFixed(2)}. ` +
      `Model hit chance ${Math.round(code.hitChance * 100)}% — weakest pick is ${Math.round(
        code.floorConfidence
      )} confidence.`;
  }

  if (!top) {
    return {
      source: "template",
      provider: null,
      headline: "No code meets the engine's safety bar right now",
      analysis:
        "The engine analysed the live board and found no combination that clears its minimum confidence floor. It will keep scanning as prices move.",
      codeNotes,
      warnings: ["Do not force a bet when the engine finds no edge."],
    };
  }

  const league = top.legs[0]?.leagueName ?? "the live board";
  return {
    source: "template",
    provider: null,
    headline: `${top.legs.length} banker picks, ${Math.round(top.hitChance * 100)}% model chance`,
    analysis:
      `The engine's strongest code is ${top.title} at combined odds ${top.combinedOdds.toFixed(2)}, ` +
      `built from ${league}. Its weakest pick still scores ${Math.round(top.floorConfidence)} confidence, ` +
      `and the model puts the whole code at roughly ${Math.round(top.hitChance * 100)}% to land. ` +
      `That is an estimate from live prices, not a guarantee.`,
    codeNotes,
    warnings: [
      "Hit chance is a model estimate from live prices — accumulators lose more often than they win.",
      "Late team news and rotation can change a fixture after the code is built.",
      "Never stake more than you can afford to lose. 18+.",
    ],
  };
}

/* ------------------------------ Public API ------------------------------- */

/**
 * Produce the briefing for a board. Never throws: on any failure it degrades to
 * the template briefing and says so via `source`.
 */
export async function briefBoard(board: PredictionBoard): Promise<AiBriefing> {
  if (providers().length === 0) return templateBriefing(board);

  if (board.codes.length === 0) {
    const t = templateBriefing(board);
    return t;
  }

  const result = await callLlm(board);
  if (!result) {
    const t = templateBriefing(board);
    return { ...t, warnings: [...t.warnings, "AI commentary is unavailable right now; showing engine summary."] };
  }

  // Guardrail: the AI must not contradict the engine's own numbers. If it names
  // a different combined odds figure we drop the sentence rather than publish a
  // conflicting claim.
  const analysis = result.briefing.analysis;
  const survives = !/\b\d+(\.\d+)?%/g.test(analysis)
    ? true
    : Math.abs(board.codes[0].combinedOdds - Number((analysis.match(/(\d+\.\d+)\s*(?:combined|odds)/i) ?? [])[1] ?? board.codes[0].combinedOdds)) < 0.05;

  /** Strip certainty claims the model was told never to make. */
  const sanitise = (text: string) =>
    text
      .replace(/\b(sure|guaranteed|certain|risk-free|can't lose|cannot lose)\b/gi, "strong")
      .replace(/\bbanker's certainty\b/gi, "strong pick")
      .replace(/\b100% sure\b/gi, "high-probability");

  return {
    source: "llm",
    provider: result.provider,
    headline: sanitise(result.briefing.headline),
    analysis: sanitise(survives ? analysis : templateBriefing(board).analysis),
    codeNotes: Object.fromEntries(
      Object.entries(result.briefing.codeNotes).map(([k, v]) => [k, sanitise(v)])
    ),
    warnings: result.briefing.warnings.length
      ? result.briefing.warnings
      : templateBriefing(board).warnings,
    flagged: survives ? [] : ["AI commentary replaced by engine summary (number mismatch)."],
  };
}

export { templateBriefing };
