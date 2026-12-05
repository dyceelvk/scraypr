"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  Check,
  Copy,
  Send,
  Loader2,
  ExternalLink,
  ClipboardList,
  ChevronRight,
  AlertTriangle,
  Ticket,
} from "lucide-react";
import { SportykitLogo } from "./SportykitGraphics";

/* ------------------------------- Types ---------------------------------- */

interface FixtureCard {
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

interface CodeLeg {
  match: string;
  league: string;
  kickoff: string;
  market: string;
  odds: number;
  probPct: number;
  reason: string;
}

interface AgentCode {
  id: string;
  title: string;
  combinedOdds: number;
  hitChancePct: number;
  floorConfidence: number;
  legs: CodeLeg[];
  projection: { stake: number; returns: number; profit: number } | null;
  note: string;
}

interface AgentReply {
  message: string;
  steps: { kind: string; label: string; detail?: string }[];
  fixtures: FixtureCard[];
  code: AgentCode | null;
  bookableLegs: {
    eventId: string;
    marketId: string;
    specifier: string | null;
    outcomeId: string;
  }[];
  warnings: string[];
  meta: {
    source: "engine" | "llm";
    provider: string | null;
    fixturesToday: number;
    marketsPriced: number;
    scannedAt: string;
  };
}

interface Turn {
  id: string;
  role: "user" | "assistant";
  text: string;
  reply?: AgentReply;
  steps?: { kind: string; label: string; detail?: string }[];
  pending?: boolean;
}

const SUGGESTIONS = [
  "How many games dey today?",
  "Get me 2 sure odds to play with 4k",
  "Give me a code that turns 1k to 10k",
  "Analyse Arsenal today",
];

// Follow-ups shown under the newest answer — the same way you'd reply in a
// chat thread. They are a shortcut for typing, not a different code path.
const FOLLOW_UPS = ["Other games", "Make it 3 picks", "Analyse the first match", "Explain the risk"];

const naira = (n: number) => `₦${Math.round(n).toLocaleString("en-NG")}`;

/* ----------------------------- Component -------------------------------- */

export function AIChatView({
  onBack,
  initialQuota = null,
}: {
  onBack: () => void;
  /** Allowance handed over by the app bootstrap, so the header is right at once. */
  initialQuota?: { used: number; limit: number; remaining: number } | null;
}) {
  const [turns, setTurns] = useState<Turn[]>([
    {
      id: "intro",
      role: "assistant",
      text:
        "Omo, I'm Sportykit AI. I read the live SportyBet board myself — fixtures, prices, " +
        "every market — and I build the codes.\n\nAsk me anything: how many games dey today, " +
        "analyse a club, or tell me your budget and I'll hand you a real booking code.",
    },
  ]);
  const [input, setInput] = useState("");
  /** Daily AI allowance: 30 requests per account, reset at local midnight. */
  const [quota, setQuota] = useState<{ used: number; limit: number; remaining: number } | null>(
    initialQuota
  );

  const readQuota = useCallback(async () => {
    try {
      const r = await fetch("/api/ai/chat", { cache: "no-store" });
      const d = await r.json();
      if (d?.quota) setQuota(d.quota);
    } catch {
      // Non-fatal: the header simply shows nothing.
    }
  }, []);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const [issued, setIssued] = useState<
    Record<string, { code: string; shareUrl: string; loading?: boolean; error?: string }>
  >({});

  // Keyboard overlap: iOS/Android shrink the *visual* viewport, not the layout
  // viewport. Measuring the difference is what keeps the composer sitting on top
  // of the keyboard instead of underneath it.
  const [keyboardPad, setKeyboardPad] = useState(0);
  const shellRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const measure = () => {
      const vv = window.visualViewport;
      const shell = shellRef.current;
      if (!vv || !shell) {
        setKeyboardPad(0);
        return;
      }
      const rect = shell.getBoundingClientRect();
      const visibleBottom = vv.offsetTop + vv.height;
      const overlap = Math.max(0, Math.min(rect.bottom - visibleBottom, rect.height));
      setKeyboardPad(Math.round(overlap));
    };
    measure();
    const vv = window.visualViewport;
    vv?.addEventListener("resize", measure);
    vv?.addEventListener("scroll", measure);
    window.addEventListener("resize", measure);
    return () => {
      vv?.removeEventListener("resize", measure);
      vv?.removeEventListener("scroll", measure);
      window.removeEventListener("resize", measure);
    };
  }, []);

  const scrollToEnd = useCallback(() => {
    const list = listRef.current;
    if (!list) return;
    requestAnimationFrame(() => {
      list.scrollTop = list.scrollHeight;
    });
  }, []);

  useEffect(() => {
    scrollToEnd();
  }, [turns, keyboardPad, scrollToEnd]);

  useEffect(() => {
    void readQuota();
  }, [readQuota]);

  const send = useCallback(
    async (raw: string) => {
      const text = raw.trim();
      if (!text || busy) return;
      setInput("");
      setBusy(true);

      const userTurn: Turn = { id: `u-${Date.now()}`, role: "user", text };
      const botId = `a-${Date.now()}`;
      setTurns((prev) => [
        ...prev,
        userTurn,
        { id: botId, role: "assistant", text: "", pending: true, steps: [] },
      ]);

      const patchBot = (patch: Partial<Turn>) =>
        setTurns((prev) => prev.map((t) => (t.id === botId ? { ...t, ...patch } : t)));

      // Send the recent thread so follow-ups ("no, other games", "make it 4")
      // read as conversation, and the fixtures already shown so the agent can
      // offer something different instead of repeating itself.
      const history = turns
        .filter((t) => t.text.trim().length > 0 && !t.pending)
        .slice(-6)
        .map((t) => ({ role: t.role, content: t.text.slice(0, 500) }));
      const excludeEventIds = Array.from(
        new Set(
          turns.flatMap((t) => (t.reply?.bookableLegs ?? []).map((l) => l.eventId))
        )
      );

      try {
        const res = await fetch("/api/ai/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ message: text, stream: true, history, excludeEventIds }),
        });

        // 429 = the 30-per-day cap. Say it plainly instead of a dead spinner.
        if (res.status === 429) {
          const data = await res.json().catch(() => null);
          if (data?.quota) setQuota(data.quota);
          patchBot({
            text:
              (data?.message as string) ??
              "You've used all 30 AI requests for today. It resets at midnight.",
            pending: false,
          });
          setBusy(false);
          return;
        }

        if (!res.body) throw new Error("no stream");

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";

        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n");
          buffer = lines.pop() ?? "";
          for (const line of lines) {
            if (!line.trim()) continue;
            let event: Record<string, unknown>;
            try {
              event = JSON.parse(line) as Record<string, unknown>;
            } catch {
              continue;
            }
            if (event.type === "step") {
              const step = event.step as { kind: string; label: string; detail?: string };
              setTurns((prev) =>
                prev.map((t) =>
                  t.id === botId
                    ? {
                        ...t,
                        steps: [...(t.steps ?? []).filter((s) => s.label !== step.label), step],
                      }
                    : t
                )
              );
            } else if (event.type === "result") {
              const reply = event.reply as AgentReply;
              patchBot({ reply, text: reply.message, pending: false, steps: reply.steps });
            } else if (event.type === "quota") {
              setQuota(event.quota as { used: number; limit: number; remaining: number });
            } else if (event.type === "error") {
              patchBot({
                text:
                  typeof event.message === "string"
                    ? event.message
                    : "Something went wrong. Try again.",
                pending: false,
              });
            }
          }
        }
        setTurns((prev) =>
          prev.map((t) =>
            t.id === botId && t.pending
              ? {
                  ...t,
                  pending: false,
                  text: t.text || "I lost that answer on the way back. Ask me again?",
                }
              : t
          )
        );
      } catch {
        patchBot({
          text: "I couldn't reach the server just now. Check your connection and ask me again.",
          pending: false,
        });
      } finally {
        setBusy(false);
        scrollToEnd();
      }
    },
    [busy, scrollToEnd, turns]
  );

  const requestCode = useCallback(
    async (replyId: string, legs: AgentReply["bookableLegs"]) => {
      setIssued((s) => ({ ...s, [replyId]: { code: "", shareUrl: "", loading: true } }));
      try {
        const res = await fetch("/api/booking-slips", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "generate_booking_code", legs }),
        });
        const data = await res.json();
        if (data.status === "ok" && data.booking?.code) {
          setIssued((s) => ({
            ...s,
            [replyId]: { code: data.booking.code, shareUrl: data.booking.shareUrl },
          }));
        } else {
          setIssued((s) => ({
            ...s,
            [replyId]: {
              code: "",
              shareUrl: "",
              error: data.message || "SportyBet didn't return a code. Ask me to rebuild it.",
            },
          }));
        }
      } catch {
        setIssued((s) => ({
          ...s,
          [replyId]: { code: "", shareUrl: "", error: "Network error contacting SportyBet." },
        }));
      }
    },
    []
  );

  const copy = useCallback(async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(key);
      setTimeout(() => setCopied(null), 1800);
    } catch {
      setCopied(null);
    }
  }, []);

  const showSuggestions = useMemo(() => turns.length <= 1, [turns.length]);

  return (
    <div ref={shellRef} className="flex flex-col h-full min-h-0 bg-[var(--sf-shell)]">
      {/* Header */}
      <div className="shrink-0 flex items-center gap-2.5 px-3 py-2.5 border-b border-blue-400/20 bg-[var(--sf-panel)]/95 backdrop-blur">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back to chat list"
          className="w-8 h-8 rounded-xl bg-[var(--sf-raise)] border border-white/10 flex items-center justify-center text-slate-300 hover:text-white cursor-pointer shrink-0"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>
        <SportykitLogo size={30} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <h2 className="text-[13px] font-extrabold text-white truncate">Sportykit AI</h2>
            <p className="text-[9.5px] font-semibold text-cyan-300/90 truncate">
              {quota
                ? `${quota.remaining} of ${quota.limit} requests left today`
                : "10 requests a day on the free plan"}
            </p>
            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[9px] font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-400/30">
              <span className="w-1 h-1 rounded-full bg-emerald-400 animate-pulse" />
              LIVE
            </span>
          </div>
          <p className="text-[10px] text-slate-400 truncate">
            reads the live board · builds the code
          </p>
        </div>
      </div>

      {/* Messages */}
      <div
        ref={listRef}
        className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-3 py-3 space-y-3"
      >
        {turns.map((turn) => {
          const isUser = turn.role === "user";
          return (
            <div key={turn.id} className={`flex ${isUser ? "justify-end" : "justify-start"}`}>
              <div className={`max-w-[92%] ${isUser ? "" : "w-full sm:w-auto"}`}>
                {!isUser && (
                  <div className="flex items-center gap-1.5 mb-1">
                    <span className="w-4 h-4 rounded-full bg-gradient-to-br from-cyan-400 to-purple-600 flex items-center justify-center text-[8px] font-extrabold text-white">
                      AI
                    </span>
                    <span className="text-[10px] font-bold text-cyan-300">Sportykit AI</span>
                    {turn.reply?.meta.source === "llm" && (
                      <span className="text-[9px] text-slate-500">· live</span>
                    )}
                  </div>
                )}

                <div
                  className={`rounded-2xl px-3.5 py-2.5 text-[12.5px] leading-relaxed whitespace-pre-wrap ${
                    isUser
                      ? "bg-gradient-to-br from-cyan-500 to-blue-600 text-white rounded-br-md"
                      : "bg-[var(--sf-panel)] text-slate-100 border border-white/10 rounded-bl-md"
                  }`}
                >
                  {turn.text || (turn.pending ? "" : "…")}
                </div>

                {/* Working trace */}
                {turn.pending && (
                  <div className="mt-2 space-y-1.5 rounded-2xl bg-[var(--sf-panel)] border border-cyan-400/20 px-3 py-2.5">
                    {(turn.steps ?? []).length === 0 && (
                      <div className="flex items-center gap-2 text-[11px] text-cyan-300">
                        <Loader2 className="w-3 h-3 animate-spin" />
                        Scraping the live board…
                      </div>
                    )}
                    {(turn.steps ?? []).map((step) => (
                      <div key={step.label} className="flex items-start gap-2">
                        <Check className="w-3 h-3 text-emerald-400 mt-0.5 shrink-0" />
                        <div className="min-w-0">
                          <p className="text-[11px] font-semibold text-slate-200">{step.label}</p>
                          {step.detail && (
                            <p className="text-[10px] text-slate-400 leading-snug">{step.detail}</p>
                          )}
                        </div>
                      </div>
                    ))}
                    <div className="flex items-center gap-2 pt-0.5 text-[10px] text-cyan-300">
                      <Loader2 className="w-3 h-3 animate-spin" />
                      still working…
                    </div>
                  </div>
                )}

                {/* Fixture cards */}
                {!!turn.reply?.fixtures?.length && (
                  <div className="mt-2 space-y-1.5">
                    {turn.reply.fixtures.map((f, i) => (
                      <div
                        key={`${f.match}-${i}`}
                        className="rounded-2xl bg-[var(--sf-panel)] border border-white/10 px-3 py-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-[11.5px] font-bold text-white truncate">{f.match}</p>
                          <span className="text-[9.5px] text-slate-400 shrink-0">{f.kickoff}</span>
                        </div>
                        <p className="text-[9.5px] text-slate-500 truncate">{f.league}</p>
                        {f.homePct > 0 && (
                          <div className="mt-1.5 flex items-center gap-1 text-[10px] font-semibold">
                            <span className="px-1.5 py-0.5 rounded bg-cyan-500/15 text-cyan-300">
                              {f.homePct}%
                            </span>
                            <span className="px-1.5 py-0.5 rounded bg-white/5 text-slate-300">
                              {f.drawPct}%
                            </span>
                            <span className="px-1.5 py-0.5 rounded bg-purple-500/15 text-purple-300">
                              {f.awayPct}%
                            </span>
                            <span className="ml-auto text-slate-400">
                              {f.scoreline} · {f.xGoals} xG
                            </span>
                          </div>
                        )}
                        {f.verdict && (
                          <p className="mt-1 text-[10px] text-slate-400 leading-snug line-clamp-2">
                            {f.verdict}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {/* Code card */}
                {turn.reply?.code && (
                  <div className="mt-2 rounded-2xl border border-cyan-400/35 bg-gradient-to-b from-[var(--sf-panel)] to-[var(--sf-panel)] p-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <Ticket className="w-3.5 h-3.5 text-cyan-400" />
                        <p className="text-[11.5px] font-extrabold text-white">
                          {turn.reply.code.legs.length}-leg code
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-[13px] font-extrabold text-cyan-300">
                          {turn.reply.code.combinedOdds.toFixed(2)}×
                        </p>
                        <p className="text-[9px] text-slate-400">
                          {turn.reply.code.hitChancePct}% model chance
                        </p>
                      </div>
                    </div>

                    <div className="mt-2 space-y-1.5">
                      {turn.reply.code.legs.map((leg, i) => (
                        <div
                          key={`${leg.match}-${i}`}
                          className="flex items-start justify-between gap-2 rounded-xl bg-[var(--sf-shell)] px-2.5 py-1.5"
                        >
                          <div className="min-w-0">
                            <p className="text-[11px] font-semibold text-slate-100 truncate">
                              {leg.match}
                            </p>
                            <p className="text-[9.5px] text-slate-400 truncate">
                              {leg.market} · {leg.probPct}%
                            </p>
                          </div>
                          <span className="shrink-0 text-[11px] font-extrabold text-white">
                            {leg.odds.toFixed(2)}
                          </span>
                        </div>
                      ))}
                    </div>

                    {turn.reply.code.projection && (
                      <div className="mt-2 flex items-center justify-between rounded-xl bg-emerald-500/10 border border-emerald-400/25 px-2.5 py-1.5">
                        <span className="text-[10px] text-emerald-300">
                          {naira(turn.reply.code.projection.stake)} stake
                        </span>
                        <span className="text-[10px] font-bold text-emerald-200">
                          returns {naira(turn.reply.code.projection.returns)}
                        </span>
                      </div>
                    )}

                    {/* Real booking code */}
                    {(() => {
                      const state = issued[turn.id];
                      if (state?.code) {
                        return (
                          <div className="mt-2 space-y-1.5">
                            <div className="flex items-center justify-between gap-2 rounded-xl bg-[var(--sf-shell)] border border-cyan-400/40 px-3 py-2">
                              <div>
                                <p className="text-[9px] text-slate-400">SportyBet booking code</p>
                                <p className="text-base font-extrabold tracking-[0.2em] text-cyan-300">
                                  {state.code}
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() => copy(state.code, turn.id)}
                                className="flex items-center gap-1 px-2 py-1.5 rounded-lg bg-cyan-500/20 text-cyan-200 text-[10px] font-bold cursor-pointer"
                              >
                                {copied === turn.id ? (
                                  <>
                                    <Check className="w-3 h-3" /> Copied
                                  </>
                                ) : (
                                  <>
                                    <Copy className="w-3 h-3" /> Copy
                                  </>
                                )}
                              </button>
                            </div>
                            <a
                              href={state.shareUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="flex items-center justify-center gap-1.5 w-full py-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 text-white text-[11px] font-extrabold"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                              Load this slip on SportyBet
                            </a>
                          </div>
                        );
                      }
                      if (state?.error) {
                        return (
                          <p className="mt-2 text-[10px] text-amber-300 leading-snug">
                            {state.error}
                          </p>
                        );
                      }
                      return (
                        <button
                          type="button"
                          disabled={state?.loading}
                          onClick={() => requestCode(turn.id, turn.reply!.bookableLegs)}
                          className="mt-2 flex items-center justify-center gap-1.5 w-full py-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 text-white text-[11px] font-extrabold cursor-pointer disabled:opacity-60"
                        >
                          {state?.loading ? (
                            <>
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              Reserving with SportyBet…
                            </>
                          ) : (
                            <>
                              <ClipboardList className="w-3.5 h-3.5" />
                              Generate the booking code
                            </>
                          )}
                        </button>
                      );
                    })()}
                  </div>
                )}

                {/* Completed working trace — kept in the transcript so the user can
                    see exactly what the agent did, not just what it concluded. */}
                {!turn.pending && !!turn.steps?.length && (
                  <div className="mt-2 space-y-1 rounded-2xl bg-[var(--sf-panel)]/60 border border-white/5 px-2.5 py-2">
                    <p className="text-[9px] font-bold uppercase tracking-wide text-slate-500">
                      How I worked it out
                    </p>
                    {turn.steps.map((step) => (
                      <div key={step.label} className="flex items-start gap-1.5">
                        <Check className="w-2.5 h-2.5 text-emerald-400/80 mt-0.5 shrink-0" />
                        <p className="text-[9.5px] text-slate-400 leading-snug">
                          <span className="text-slate-300">{step.label}</span>
                          {step.detail ? ` — ${step.detail}` : ""}
                        </p>
                      </div>
                    ))}
                  </div>
                )}

                {/* Warnings */}
                {!!turn.reply?.warnings?.length && (
                  <div className="mt-2 space-y-1">
                    {turn.reply.warnings.slice(0, 2).map((w) => (
                      <p
                        key={w}
                        className="flex items-start gap-1.5 text-[9.5px] text-slate-500 leading-snug"
                      >
                        <AlertTriangle className="w-2.5 h-2.5 mt-0.5 shrink-0 text-amber-400/70" />
                        {w}
                      </p>
                    ))}
                  </div>
                )}
              </div>
            </div>
          );
        })}

        {!showSuggestions && !busy && (
          <div className="flex flex-wrap gap-1.5 pt-1">
            {FOLLOW_UPS.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => void send(s)}
                className="px-2.5 py-1.5 rounded-full bg-[var(--sf-panel)] border border-white/10 text-[10.5px] font-semibold text-slate-300 hover:bg-[var(--sf-raise)] hover:text-white cursor-pointer"
              >
                {s}
              </button>
            ))}
          </div>
        )}

        {showSuggestions && (
          <div className="flex flex-wrap gap-1.5 pt-1">
            {SUGGESTIONS.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => void send(s)}
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-[var(--sf-panel)] border border-cyan-400/25 text-[10.5px] font-semibold text-cyan-200 hover:bg-[var(--sf-raise)] cursor-pointer"
              >
                {s}
                <ChevronRight className="w-3 h-3" />
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Composer — padded up by exactly the keyboard overlap so it can never be
          buried under the on-screen keyboard. */}
      <div
        style={{ paddingBottom: keyboardPad }}
        className="shrink-0 border-t border-blue-400/20 bg-[var(--sf-panel)]/95 backdrop-blur"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void send(input);
          }}
          className="flex items-end gap-1.5 px-2.5 py-2"
        >
          <textarea
            ref={inputRef}
            rows={1}
            value={input}
            onChange={(e) => setInput(e.target.value.slice(0, 600))}
            onFocus={() => {
              setTimeout(scrollToEnd, 250);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void send(input);
              }
            }}
            placeholder="Ask Sportykit AI… e.g. 2 sure odds with 4k"
            className="flex-1 resize-none max-h-24 bg-[var(--sf-raise)] border border-white/10 rounded-2xl px-3 py-2 text-[12.5px] text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400/50"
          />
          <button
            type="submit"
            disabled={busy || !input.trim()}
            aria-label="Send message"
            className="w-9 h-9 mb-0.5 rounded-full bg-gradient-to-tr from-indigo-600 via-purple-500 to-cyan-400 flex items-center justify-center text-white shadow-[0_0_14px_rgba(139,92,246,0.6)] disabled:opacity-40 cursor-pointer shrink-0"
          >
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
          </button>
        </form>
        <p className="px-3 pb-1.5 text-[9px] text-slate-500 text-center">
          Estimates from live prices, not guarantees. 18+. Bet responsibly.
        </p>
      </div>
    </div>
  );
}
