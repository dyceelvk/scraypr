"use client";
import { useEffect, useRef, useState } from "react";
import { AGENTS } from "@/lib/data";
import { analyze, extractCode, findFixturesInText, fixturesForCode, ANALYSIS_STEPS, type Analysis } from "@/lib/analysis";
import { useStore, uid } from "@/components/store";
import { Badge, BotAvatar, CodeCard, ConfidenceBar, ProbSplit, ResponsibleNote, SectionHead, cn } from "@/components/ui";
import { IconBot, IconRadar, IconSend, IconSignal } from "@/components/icons";

type ChatMsg = {
  id: string;
  role: "user" | "bot";
  agentId?: string;
  kind: "text" | "steps" | "analysis";
  text?: string;
  analysis?: Analysis;
  stepIdx?: number;
};

const LOG_LINES = [
  "scout ▸ GET bbc.com/sport/football — 200 · 14 items",
  "scout ▸ GET sofascore.com — momentum graphs parsed",
  "tactico ▸ formation diff: 4-3-3 vs 3-2-4-1 flagged",
  "scout ▸ odds sweep sportybet.com/gh — 3 lines moved",
  "closer ▸ code cache warm · 24 codes indexed",
  "tracer ▸ kickoff queue armed: LIV–MCI 20:00",
  "tactico ▸ xG flow refresh: ARS–CHE 3.06 combined",
  "scout ▸ GET transfermarkt.com — injury room clean",
  "closer ▸ recheck daemon idle · listening",
  "tracer ▸ settlement watch: 2 slips in play",
];

const agentById = (id?: string) => AGENTS.find((a) => a.id === id) ?? AGENTS[1];

export default function BotsPage() {
  const { legs, toast } = useStore();
  const [msgs, setMsgs] = useState<ChatMsg[]>([
    {
      id: "hello",
      role: "bot",
      agentId: "scout",
      kind: "text",
      text: "Scout online. I walk the football internet so you don’t have to. Command me: name a match, drop a SportyBet code, or tell me to analyze your slip — Tactico models it, Closer locks a fresh code, Tracer follows it to settlement.",
    },
  ]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [log, setLog] = useState<string[]>(LOG_LINES.slice(0, 4));
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [msgs]);

  useEffect(() => {
    let i = 4;
    const t = setInterval(() => {
      setLog((prev) => [...prev.slice(-5), LOG_LINES[i % LOG_LINES.length]]);
      i++;
    }, 2600);
    return () => clearInterval(t);
  }, []);

  const runPipeline = (ids: string[], seedCode: string | undefined, nonce: number, command: string) => {
    if (busy) return;
    setBusy(true);
    setMsgs((m) => [...m, { id: uid(), role: "user", kind: "text", text: command }]);
    const stepsId = uid();
    setMsgs((m) => [...m, { id: stepsId, role: "bot", agentId: "scout", kind: "steps", stepIdx: 0 }]);
    fetch("/api/analyze", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ fixtureIds: ids, code: seedCode, nonce }) }).catch(() => {});
    let i = 0;
    const t = setInterval(() => {
      i++;
      if (i >= ANALYSIS_STEPS.length) {
        clearInterval(t);
        const result = analyze(ids, { nonce, seedCode });
        setMsgs((m) => [
          ...m.filter((x) => x.id !== stepsId),
          { id: uid(), role: "bot", agentId: "tactico", kind: "text", text: result.recheckNote ? `${result.recheckNote} ${result.summary}` : result.summary },
          { id: uid(), role: "bot", agentId: "closer", kind: "analysis", analysis: result },
        ]);
        setBusy(false);
        toast(nonce > 0 ? `Recheck complete — new code ${result.code}` : `Code ${result.code} locked`, "amber");
      } else {
        setMsgs((m) => m.map((x) => (x.id === stepsId ? { ...x, stepIdx: i, agentId: i < 2 ? "scout" : i < 4 ? "tactico" : "closer" } : x)));
      }
    }, 400);
  };

  const send = (raw?: string) => {
    const text = (raw ?? input).trim();
    if (!text || busy) return;
    setInput("");
    const code = extractCode(text);
    if (code) {
      runPipeline(fixturesForCode(code), code, 0, text);
      return;
    }
    if (/slip/i.test(text) && legs.length) {
      runPipeline(legs.map((l) => l.fixtureId), undefined, 0, text);
      return;
    }
    if (/slip/i.test(text) && !legs.length) {
      setMsgs((m) => [...m, { id: uid(), role: "user", kind: "text", text }, { id: uid(), role: "bot", agentId: "scout", kind: "text", text: "Your slip is empty. Tap odds anywhere in Explore, Videos or the live rail — then say “analyze my slip” and we’ll build the code." }]);
      return;
    }
    const hits = findFixturesInText(text);
    if (hits.length) {
      runPipeline(hits, undefined, 0, text);
      return;
    }
    if (/best|today|pick|sure|win/i.test(text)) {
      runPipeline(["ars-che", "psg-mar", "ahl-esp"], undefined, 0, text);
      return;
    }
    setMsgs((m) => [...m, { id: uid(), role: "user", kind: "text", text }, { id: uid(), role: "bot", agentId: "scout", kind: "text", text: "I couldn’t map that to a fixture yet. Try “predict Arsenal vs Chelsea”, “best picks today”, “analyze my slip”, or paste a 6-character SportyBet code like K7Q2MF." }]);
  };

  return (
    <div className="grid lg:grid-cols-[290px_1fr] gap-5 items-start">
      {/* agent roster */}
      <aside className="space-y-4 lg:sticky lg:top-[110px] order-2 lg:order-1">
        <div className="panel p-4">
          <SectionHead title="Bot crew" sub="Always on patrol" />
          <div className="space-y-3">
            {AGENTS.map((a) => (
              <div key={a.id} className="flex gap-3">
                <BotAvatar color={a.color} size={38} />
                <div className="min-w-0">
                  <p className="text-sm font-display font-semibold flex items-center gap-2">
                    {a.name}
                    <span className="volt-dot" style={{ background: a.color }} />
                  </p>
                  <p className="text-[10px] font-mono" style={{ color: a.color }}>{a.role}</p>
                  <p className="text-[11px] text-mute leading-snug mt-0.5">{a.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
        <div className="panel p-4 bg-ink/60">
          <div className="flex items-center gap-2 mb-2.5 text-volt">
            <IconSignal size={16} />
            <span className="font-display font-semibold text-xs text-fog">Live crawl log</span>
          </div>
          <div className="space-y-1.5 font-mono text-[10px] text-mute2">
            {log.map((l, i) => (
              <p key={`${l}-${i}`} className={cn("console-line truncate", i === log.length - 1 && "text-volt")}>{l}</p>
            ))}
          </div>
        </div>
      </aside>

      {/* chat */}
      <section className="order-1 lg:order-2">
        <SectionHead icon={<IconBot size={20} />} title="Bot room" sub="Command predictions, codes and rechecks — plain language works" />
        <div className="panel flex flex-col h-[calc(100dvh-280px)] min-h-[440px]">
          <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-4">
            {msgs.map((m) => {
              if (m.role === "user")
                return (
                  <div key={m.id} className="flex justify-end fadeup">
                    <div className="bg-volt/12 border border-volt/35 rounded-2xl rounded-br-md px-4 py-2.5 max-w-[80%] text-sm">{m.text}</div>
                  </div>
                );
              const agent = agentById(m.agentId);
              return (
                <div key={m.id} className="flex gap-3 fadeup">
                  <BotAvatar color={agent.color} size={34} />
                  <div className="max-w-[85%] min-w-0 flex-1">
                    <p className="text-[10px] font-mono mb-1" style={{ color: agent.color }}>
                      {agent.name} · {agent.role}
                    </p>
                    {m.kind === "text" && <div className="panel !rounded-2xl !rounded-tl-md px-4 py-2.5 text-sm leading-relaxed">{m.text}</div>}
                    {m.kind === "steps" && (
                      <div className="panel !rounded-2xl !rounded-tl-md px-4 py-3">
                        <div className="scantrack mb-2.5">
                          <div className="scanbar" />
                        </div>
                        <div className="space-y-1">
                          {ANALYSIS_STEPS.slice(0, (m.stepIdx ?? 0) + 1).map((s, i) => (
                            <p key={s} className={cn("font-mono text-[10px] console-line", i === m.stepIdx ? "text-volt" : "text-mute2")}>
                              {i < (m.stepIdx ?? 0) ? "✓ " : "▸ "}{s}
                            </p>
                          ))}
                        </div>
                      </div>
                    )}
                    {m.kind === "analysis" && m.analysis && (
                      <div className="space-y-2.5">
                        {m.analysis.legs.map((l) => (
                          <div key={l.fixtureId} className="panel !rounded-2xl !rounded-tl-md p-3.5">
                            <div className="flex items-center justify-between gap-2 flex-wrap mb-1.5">
                              <span className="font-display font-semibold text-sm">{l.match}</span>
                              <Badge tone={l.verdict === "KEEP" ? "volt" : l.verdict === "SWAP" ? "amber" : "live"}>{l.verdict}</Badge>
                            </div>
                            <p className="text-xs text-mute mb-2">
                              {l.league} · <span className="text-fog font-semibold">{l.market}: {l.pick}</span> @ <span className="font-mono text-amber">{l.odds.toFixed(2)}</span>
                            </p>
                            <ConfidenceBar value={l.confidence} />
                            <div className="mt-2.5">
                              <ProbSplit h={l.probs.h} d={l.probs.d} a={l.probs.a} />
                            </div>
                            <details className="mt-2.5">
                              <summary className="text-[11px] text-cyan cursor-pointer select-none">Why this pick — {m.analysis!.sourcesScanned} sources</summary>
                              <ul className="mt-1.5 space-y-1 text-[11px] text-mute leading-snug list-none">
                                {l.notes.map((n) => (
                                  <li key={n} className="flex gap-1.5"><span className="text-cyan">▸</span>{n}</li>
                                ))}
                                {l.verdict !== "KEEP" && <li className="flex gap-1.5"><span className="text-amber">▸</span>Safer alternative: {l.altPick}</li>}
                              </ul>
                            </details>
                          </div>
                        ))}
                        <CodeCard
                          code={m.analysis.code}
                          note={`Combined ${m.analysis.combinedOdds.toFixed(2)} · ${m.analysis.risk} risk · model confidence ${m.analysis.confidence}%`}
                          rechecking={busy}
                          onRecheck={() => runPipeline(m.analysis!.legs.map((l) => l.fixtureId), m.analysis!.code, m.analysis!.nonce + 1, `Recheck code ${m.analysis!.code}`)}
                        />
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
            {busy && (
              <div className="flex gap-2 items-center pl-12">
                <span className="typing-dot" />
                <span className="typing-dot" />
                <span className="typing-dot" />
              </div>
            )}
          </div>
          <div className="border-t border-line p-3">
            <div className="flex gap-2 overflow-x-auto pb-2">
              {["Predict Arsenal vs Chelsea", "Analyze my slip", "Best picks today", "Recheck K7Q2MF"].map((c) => (
                <button key={c} className="chip" onClick={() => send(c)} disabled={busy}>
                  {c}
                </button>
              ))}
            </div>
            <div className="flex gap-2">
              <input
                className="input flex-1"
                placeholder="Command the bots… e.g. predict Liverpool vs Man City, or paste a Sporty code"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && send()}
                disabled={busy}
              />
              <button className="btn btn-volt !px-4" onClick={() => send()} disabled={busy} aria-label="Send">
                <IconSend size={17} />
              </button>
            </div>
            <div className="mt-2 flex items-center justify-between gap-3">
              <ResponsibleNote />
              <span className="hidden sm:inline-flex items-center gap-1.5 font-mono text-[10px] text-mute2 flex-none">
                <IconRadar size={12} /> {legs.length} in slip
              </span>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}