"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ANALYSIS_STEPS, analyze, type Analysis } from "@/lib/analysis";
import { SEED_SLIPS, fixtureById, fmtOdds } from "@/lib/data";
import { useStore } from "@/components/store";
import { Badge, CodeCard, ConfidenceBar, EmptyState, ResponsibleNote, SectionHead, cn } from "@/components/ui";
import { IconBot, IconCheck, IconClock, IconRefresh, IconTicket, IconTrace, IconTrophy, IconX } from "@/components/icons";

type TracedLeg = { id?: number; match: string; market: string; pick: string; odds: number; status: string };
type TracedSlip = { id: number; code: string; stake: number; totalOdds: number; confidence: number; status: string; createdAt: string | Date; legs: TracedLeg[] };

const STATUS_META: Record<string, { tone: "volt" | "amber" | "live" | "cyan" | "mute"; label: string }> = {
  tracking: { tone: "cyan", label: "TRACKING" },
  live: { tone: "live", label: "IN PLAY" },
  won: { tone: "volt", label: "WON" },
  lost: { tone: "live", label: "LOST" },
  cut: { tone: "amber", label: "CUT" },
};

function legIcon(status: string) {
  if (status === "won") return <span className="text-volt"><IconCheck size={14} /></span>;
  if (status === "lost") return <span className="text-live"><IconX size={14} /></span>;
  if (status === "live") return <span className="live-dot" />;
  return <span className="text-mute2"><IconClock size={14} /></span>;
}

function TraceTimeline({ status }: { status: string }) {
  const steps = ["Code issued", "Loaded on Sporty", "Kickoff", "In-play trace", "Settlement"];
  const reached = status === "tracking" ? 2 : status === "live" ? 4 : 5;
  return (
    <div className="flex items-center gap-0 mt-3">
      {steps.map((s, i) => (
        <div key={s} className="flex items-center flex-1 last:flex-none">
          <div className="flex flex-col items-center gap-1">
            <span className={cn("w-2.5 h-2.5 rounded-full border", i < reached ? "bg-volt border-volt" : "border-line2 bg-transparent", status === "live" && i === reached - 1 && "live-dot !w-2.5 !h-2.5")} />
            <span className={cn("text-[8px] font-mono whitespace-nowrap", i < reached ? "text-mute" : "text-mute2")}>{s}</span>
          </div>
          {i < steps.length - 1 && <span className={cn("h-px flex-1 mx-1 mb-3.5", i < reached - 1 ? "bg-volt/50" : "bg-line")} />}
        </div>
      ))}
    </div>
  );
}

const seedFallback: TracedSlip[] = SEED_SLIPS.map((s, i) => ({
  id: i + 1,
  code: s.code,
  stake: s.stake,
  totalOdds: +s.legs.reduce((a, l) => a * l.odds, 1).toFixed(2),
  confidence: s.confidence,
  status: s.status,
  createdAt: new Date(Date.now() - s.minsAgo * 60000),
  legs: s.legs.map((l) => {
    const f = fixtureById(l.fixtureId);
    return { match: f ? `${f.home} vs ${f.away}` : l.fixtureId, market: l.market, pick: l.pick, odds: l.odds, status: l.status };
  }),
}));

export default function SlipsPage() {
  const { legs, remove, clear, stake, setStake, toast } = useStore();
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [stepIdx, setStepIdx] = useState(-1);
  const [traced, setTraced] = useState<TracedSlip[]>(seedFallback);
  const [syncing, setSyncing] = useState(false);

  const combined = legs.reduce((a, l) => a * l.odds, 1);

  const loadTraced = useCallback(() => {
    fetch("/api/slips")
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((rows: TracedSlip[]) => Array.isArray(rows) && rows.length && setTraced(rows))
      .catch(() => {});
  }, []);

  useEffect(() => loadTraced(), [loadTraced]);

  const runAnalysis = (nonce: number) => {
    if (!legs.length || stepIdx >= 0) return;
    setAnalysis(null);
    setStepIdx(0);
    const ids = legs.map((l) => l.fixtureId);
    let i = 0;
    const t = setInterval(() => {
      i++;
      if (i >= ANALYSIS_STEPS.length) {
        clearInterval(t);
        setStepIdx(-1);
        const result = analyze(ids, { nonce, seedCode: nonce > 0 ? analysis?.code : undefined });
        setAnalysis(result);
        fetch("/api/analyze", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ fixtureIds: ids, nonce }) }).catch(() => {});
        toast(nonce > 0 ? `Rechecked — fresh code ${result.code}` : `Strategy locked · code ${result.code}`, "amber");
      } else setStepIdx(i);
    }, 380);
  };

  const saveTrace = async () => {
    if (!analysis) return;
    try {
      const res = await fetch("/api/slips", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          code: analysis.code,
          stake,
          confidence: analysis.confidence,
          legs: analysis.legs.map((l) => ({ fixtureId: l.fixtureId, market: l.market, pick: l.pick, odds: l.odds })),
        }),
      });
      if (!res.ok) throw new Error();
      toast(`Tracer armed on ${analysis.code} — we follow it to settlement`, "cyan");
      loadTraced();
    } catch {
      toast("Could not arm the trace — try again", "live");
    }
  };

  const syncTrace = async () => {
    setSyncing(true);
    try {
      const res = await fetch("/api/slips", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "sync" }) });
      const data = (await res.json()) as { advanced: number; slips: TracedSlip[] };
      if (data.slips?.length) setTraced(data.slips);
      toast(data.advanced ? `Trace sync: ${data.advanced} slip(s) advanced` : "All traces up to date", "cyan");
    } catch {
      toast("Trace sync unavailable", "live");
    }
    setSyncing(false);
  };

  return (
    <div className="grid lg:grid-cols-[390px_1fr] gap-5 items-start">
      {/* builder */}
      <aside className="lg:sticky lg:top-[110px] space-y-4">
        <div className="panel p-4">
          <SectionHead icon={<IconTicket size={19} />} title="Slip builder" sub={`${legs.length} selection${legs.length === 1 ? "" : "s"} picked from across the app`} />
          {legs.length === 0 ? (
            <EmptyState icon={<IconTicket size={30} />} title="No games selected yet" sub="Tap odds in Explore, Videos or the live rail — stack more than one game, then let the bots analyze the whole slip." />
          ) : (
            <div className="space-y-2">
              {legs.map((l) => (
                <div key={l.fixtureId} className="flex items-center gap-2.5 panel !bg-ink/50 p-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold truncate">{l.match}</p>
                    <p className="text-[10px] text-mute">{l.market}: <span className="text-fog">{l.pick}</span></p>
                  </div>
                  <span className="font-mono text-amber text-sm font-bold">{fmtOdds(l.odds)}</span>
                  <button className="text-mute2 hover:text-live transition-colors" onClick={() => remove(l.fixtureId)} aria-label="Remove">
                    <IconX size={15} />
                  </button>
                </div>
              ))}
            </div>
          )}
          <div className="grid grid-cols-2 gap-3 mt-4">
            <div>
              <label className="tag text-mute2 block mb-1.5">Stake (GHS)</label>
              <input type="number" min={1} className="input font-mono" value={stake} onChange={(e) => setStake(Math.max(0, Number(e.target.value)))} />
            </div>
            <div className="panel !bg-ink/50 p-2.5 text-center">
              <p className="tag text-mute2 mb-1">Combined</p>
              <p className="font-mono text-amber font-bold text-lg">{legs.length ? combined.toFixed(2) : "–"}</p>
              <p className="text-[9px] text-mute2">returns {legs.length ? (combined * stake).toFixed(2) : "–"}</p>
            </div>
          </div>
          <div className="flex gap-2 mt-4">
            <button className="btn btn-volt flex-1" disabled={!legs.length || stepIdx >= 0} onClick={() => runAnalysis(0)}>
              <IconBot size={17} />
              {stepIdx >= 0 ? "Bots analyzing…" : "Analyze with bots"}
            </button>
            <button className="btn btn-ghost" disabled={!legs.length} onClick={() => { clear(); setAnalysis(null); }}>
              Clear
            </button>
          </div>
          {legs.length > 0 && legs.length < 2 && <p className="text-[10px] text-mute2 mt-2">Tip: stack 2+ games and the bots will price the full ladder, flag weak legs and suggest swaps.</p>}
          <div className="mt-3">
            <ResponsibleNote />
          </div>
        </div>
        <Link href="/" className="btn btn-ghost w-full text-xs">
          Back to Explore for more picks
        </Link>
      </aside>

      {/* analysis + traces */}
      <section className="space-y-5">
        {stepIdx >= 0 && (
          <div className="panel p-4 fadeup">
            <div className="scantrack mb-3">
              <div className="scanbar" />
            </div>
            <div className="space-y-1.5">
              {ANALYSIS_STEPS.slice(0, stepIdx + 1).map((s, i) => (
                <p key={s} className={cn("font-mono text-[11px] console-line", i === stepIdx ? "text-volt" : "text-mute2")}>
                  {i < stepIdx ? "✓ " : "▸ "}{s}
                </p>
              ))}
            </div>
          </div>
        )}

        {analysis && stepIdx < 0 && (
          <div className="space-y-3 fadeup">
            <SectionHead icon={<IconBot size={19} />} title="Bot strategy report" sub={analysis.recheckNote ?? `Scanned ${analysis.sourcesScanned} sources · ${analysis.risk} risk build`} />
            <div className="grid md:grid-cols-2 gap-3">
              {analysis.legs.map((l) => (
                <div key={l.fixtureId} className="panel p-3.5">
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <p className="font-display font-semibold text-sm truncate">{l.match}</p>
                    <Badge tone={l.verdict === "KEEP" ? "volt" : l.verdict === "SWAP" ? "amber" : "live"}>{l.verdict}</Badge>
                  </div>
                  <p className="text-xs text-mute mb-2">{l.market}: <span className="text-fog font-semibold">{l.pick}</span> @ <span className="font-mono text-amber">{l.odds.toFixed(2)}</span></p>
                  <ConfidenceBar value={l.confidence} />
                  {l.verdict !== "KEEP" && <p className="text-[10px] text-amber mt-2">Safer swap: {l.altPick}</p>}
                </div>
              ))}
            </div>
            <div className="grid md:grid-cols-[1fr_320px] gap-3 items-start">
              <div className="panel p-4">
                <p className="text-sm leading-relaxed">{analysis.summary}</p>
                <div className="flex items-center gap-4 mt-3 font-mono text-xs">
                  <span className="text-mute">Model confidence</span>
                  <div className="flex-1"><ConfidenceBar value={analysis.confidence} /></div>
                </div>
                <button className="btn btn-cyan w-full mt-4" onClick={saveTrace}>
                  <IconTrace size={16} /> Save slip & arm the tracer
                </button>
              </div>
              <CodeCard code={analysis.code} note={`v${analysis.nonce + 1} · combined ${analysis.combinedOdds.toFixed(2)}`} onRecheck={() => runAnalysis(analysis.nonce + 1)} rechecking={stepIdx >= 0} />
            </div>
          </div>
        )}

        <div>
          <SectionHead
            icon={<IconTrace size={19} />}
            title="Traced slips"
            sub="Tracer follows every code from kickoff to settlement — entered, cut, won or lost"
            right={
              <button className={cn("btn btn-ghost !py-1.5 text-xs spin-hover", syncing && "opacity-60 pointer-events-none")} onClick={syncTrace}>
                <IconRefresh size={14} /> {syncing ? "Syncing" : "Sync trace"}
              </button>
            }
          />
          <div className="grid md:grid-cols-2 gap-3 stagger">
            {traced.map((s) => {
              const meta = STATUS_META[s.status] ?? STATUS_META.tracking;
              return (
                <div key={s.id} className="panel panel-hover p-4">
                  <div className="flex items-center justify-between gap-2 mb-2.5">
                    <span className="font-mono font-bold text-amber tracking-[0.2em]">{s.code}</span>
                    <Badge tone={meta.tone}>
                      {s.status === "live" && <span className="live-dot" />}
                      {s.status === "won" && <IconTrophy size={11} />}
                      {meta.label}
                    </Badge>
                  </div>
                  <div className="space-y-1.5">
                    {s.legs.map((l, i) => (
                      <div key={i} className="flex items-center gap-2 text-xs">
                        {legIcon(l.status)}
                        <span className="truncate flex-1 text-mute"><span className="text-fog font-medium">{l.pick}</span> · {l.match}</span>
                        <span className="font-mono text-mute">{fmtOdds(l.odds)}</span>
                      </div>
                    ))}
                  </div>
                  <div className="flex items-center justify-between mt-3 pt-2.5 border-t border-line font-mono text-[11px]">
                    <span className="text-mute2">stake {s.stake.toFixed(0)} · odds {s.totalOdds.toFixed(2)}</span>
                    <span className={s.status === "won" ? "text-volt font-bold" : s.status === "lost" || s.status === "cut" ? "text-live" : "text-mute"}>
                      {s.status === "won" ? `+${(s.stake * s.totalOdds).toFixed(2)}` : s.status === "lost" || s.status === "cut" ? `−${s.stake.toFixed(2)}` : `→ ${(s.stake * s.totalOdds).toFixed(2)}`}
                    </span>
                  </div>
                  <TraceTimeline status={s.status} />
                </div>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
}