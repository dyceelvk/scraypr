"use client";
import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { FIXTURES, NEWS, SOURCES, sourceById, type NewsItem } from "@/lib/data";
import { analyze } from "@/lib/analysis";
import { useStore } from "@/components/store";
import { Badge, MatchRow, ResponsibleNote, SectionHead, cn } from "@/components/ui";
import { IconArrowUR, IconBall, IconBot, IconExternal, IconFlame, IconGlobe, IconRadar, IconSignal } from "@/components/icons";

const TAGS = ["All", "Tactics", "Odds move", "Preview", "Transfer", "Injury", "Report", "GPL"] as const;

const CRAWL_STEPS = [
  "Resolving 10 sources across the football internet…",
  "Fetching feeds, shot maps and lineup rooms…",
  "Deduping stories and ranking by signal…",
  "Cross-checking odds boards for line moves…",
  "Digest locked. Serving fresh signal.",
];

function NewsCard({ n }: { n: NewsItem }) {
  const src = sourceById(n.sourceId);
  return (
    <a href={n.url} target="_blank" rel="noreferrer" className="panel panel-hover overflow-hidden block group">
      <div className="relative h-36 overflow-hidden">
        <img src={n.img} alt={n.title} loading="lazy" className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105" />
        <div className="absolute inset-0 bg-gradient-to-t from-ink/70 via-transparent to-transparent" />
        <span className="absolute top-2.5 left-2.5 inline-flex items-center gap-1.5 glass rounded-full px-2.5 py-1 text-[10px] font-semibold">
          <span className="w-1.5 h-1.5 rounded-full" style={{ background: src?.tint }} />
          {src?.name}
        </span>
        <span className="absolute top-2.5 right-2.5 font-mono text-[10px] text-fog/80 glass rounded-full px-2 py-1">{n.time}</span>
      </div>
      <div className="p-3.5">
        <h3 className="font-display font-semibold text-sm leading-snug mb-1.5 group-hover:text-volt transition-colors">{n.title}</h3>
        <p className="text-xs text-mute leading-relaxed line-clamp-2">{n.summary}</p>
        <div className="flex items-center justify-between mt-3">
          <Badge tone={n.tag === "Odds move" ? "amber" : n.tag === "GPL" ? "volt" : "cyan"}>{n.tag}</Badge>
          <span className="text-mute2 group-hover:text-volt transition-colors">
            <IconArrowUR size={15} />
          </span>
        </div>
      </div>
    </a>
  );
}

function ExploreInner() {
  const sp = useSearchParams();
  const initialQ = sp.get("q") ?? "";
  const [q, setQ] = useState(initialQ);
  const [tag, setTag] = useState<(typeof TAGS)[number]>("All");
  const [source, setSource] = useState<string>("all");
  const [crawlInput, setCrawlInput] = useState("");
  const [crawlStep, setCrawlStep] = useState(-1);
  const [crawlDone, setCrawlDone] = useState<string | null>(null);
  const { toast } = useStore();

  useEffect(() => setQ(initialQ), [initialQ]);

  const filtered = useMemo(() => {
    const t = q.trim().toLowerCase();
    return NEWS.filter(
      (n) =>
        (tag === "All" || n.tag === tag) &&
        (source === "all" || n.sourceId === source) &&
        (!t || n.title.toLowerCase().includes(t) || n.summary.toLowerCase().includes(t))
    );
  }, [q, tag, source]);

  const live = FIXTURES.filter((f) => f.status === "live");
  const upcoming = FIXTURES.filter((f) => f.status === "upcoming" && f.day === "today");

  const runCrawl = () => {
    const query = crawlInput.trim();
    if (!query) {
      toast("Tell the bots what to crawl — a team, a league, a market", "cyan");
      return;
    }
    setCrawlDone(null);
    setCrawlStep(0);
    let i = 0;
    const t = setInterval(() => {
      i++;
      if (i >= CRAWL_STEPS.length) {
        clearInterval(t);
        setCrawlStep(-1);
        setCrawlDone(query);
      } else setCrawlStep(i);
    }, 480);
  };

  const digest = useMemo(() => {
    if (!crawlDone) return null;
    const a = analyze(["ars-che", "psg-mar"], { nonce: crawlDone.length });
    return a;
  }, [crawlDone]);

  return (
    <div className="space-y-6">
      {/* hero */}
      <section className="panel pitchbg relative overflow-hidden p-6 lg:p-8 fadeup">
        <div className="absolute -right-10 -top-10 text-volt/10 hidden md:block">
          <IconBall size={220} />
        </div>
        <div className="relative max-w-2xl">
          <span className="tag text-volt flex items-center gap-2 mb-3">
            <IconRadar size={16} /> Explore · the whole football internet
          </span>
          <h1 className="font-display font-bold text-3xl lg:text-[2.6rem] leading-[1.05] tracking-tight">
            Every source. Every league.
            <br />
            <span className="text-volt">One crawl away.</span>
          </h1>
          <p className="text-mute text-sm mt-3 max-w-lg leading-relaxed">
            Scraypr’s bots walk news rooms, stats boards, odds markets and terrace cams across the web — no walls, no limits. Browse it all here, or send the bots after something specific.
          </p>
          <div className="flex flex-col sm:flex-row gap-2 mt-5">
            <input
              className="input flex-1"
              placeholder="e.g. Arsenal pressing stats, GPL title race, over 2.5 value…"
              value={crawlInput}
              onChange={(e) => setCrawlInput(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && runCrawl()}
            />
            <button className="btn btn-volt" onClick={runCrawl} disabled={crawlStep >= 0}>
              <IconRadar size={17} />
              {crawlStep >= 0 ? "Crawling…" : "Send the bots"}
            </button>
          </div>
          {crawlStep >= 0 && (
            <div className="mt-4 panel !bg-ink/60 p-3.5 fadeup">
              <div className="scantrack mb-3">
                <div className="scanbar" />
              </div>
              <div className="space-y-1.5">
                {CRAWL_STEPS.slice(0, crawlStep + 1).map((s, i) => (
                  <p key={s} className={cn("font-mono text-[11px] console-line", i === crawlStep ? "text-volt" : "text-mute2")}>
                    {i < crawlStep ? "✓ " : "▸ "}
                    {s}
                  </p>
                ))}
              </div>
            </div>
          )}
          {crawlDone && digest && (
            <div className="mt-4 panel !bg-ink/60 border-cyan/30 p-4 fadeup">
              <div className="flex items-center gap-2 mb-2">
                <span className="text-cyan">
                  <IconBot size={18} />
                </span>
                <span className="font-display font-semibold text-sm">Bot digest — “{crawlDone}”</span>
              </div>
              <p className="text-xs text-mute leading-relaxed">
                Walked {digest.sourcesScanned} sources. Strongest signals right now: {digest.legs[0].match} → {digest.legs[0].pick} ({digest.legs[0].confidence}% model confidence), and PSG’s left overload keeps producing goals. {digest.summary}
              </p>
              <div className="flex gap-2 mt-3">
                <Link href="/bots" className="btn btn-cyan !py-1.5 text-xs">
                  Command a full prediction <IconArrowUR size={13} />
                </Link>
                <button className="btn btn-ghost !py-1.5 text-xs" onClick={() => setCrawlDone(null)}>
                  Dismiss
                </button>
              </div>
            </div>
          )}
          <div className="flex flex-wrap gap-x-5 gap-y-1.5 mt-5 font-mono text-[11px] text-mute2">
            <span><b className="text-volt">{SOURCES.length}</b> sources wired</span>
            <span><b className="text-volt">{NEWS.length * 3}</b> items crawled today</span>
            <span><b className="text-live">{live.length}</b> matches live</span>
            <span><b className="text-amber">24</b> codes locked</span>
          </div>
        </div>
      </section>

      {/* filters */}
      <section className="space-y-2.5">
        <div className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1">
          {TAGS.map((t) => (
            <button key={t} className={cn("chip", tag === t && "chip-on")} onClick={() => setTag(t)}>
              {t}
            </button>
          ))}
          <span className="w-px bg-line flex-none mx-1" />
          <button className={cn("chip", source === "all" && "chip-on")} onClick={() => setSource("all")}>
            All sources
          </button>
          {SOURCES.slice(0, 6).map((s) => (
            <button key={s.id} className={cn("chip inline-flex items-center gap-1.5", source === s.id && "chip-on")} onClick={() => setSource(s.id)}>
              <span className="w-1.5 h-1.5 rounded-full" style={{ background: s.tint }} />
              {s.name}
            </button>
          ))}
        </div>
        {q && (
          <p className="text-xs text-mute">
            Searching the crawl for <span className="text-volt font-semibold">“{q}”</span> · {filtered.length} hit{filtered.length === 1 ? "" : "s"}
            <button className="ml-2 text-mute2 hover:text-live underline underline-offset-2" onClick={() => setQ("")}>
              clear
            </button>
          </p>
        )}
      </section>

      {/* feed + rail */}
      <section className="grid lg:grid-cols-[1fr_330px] gap-5 items-start">
        <div>
          {filtered.length ? (
            <div className="grid sm:grid-cols-2 gap-4 stagger">
              {filtered.map((n) => (
                <NewsCard key={n.id} n={n} />
              ))}
            </div>
          ) : (
            <div className="panel p-10 text-center">
              <p className="font-display font-semibold">Nothing in this slice of the crawl</p>
              <p className="text-mute text-xs mt-1">Loosen the filters or send the bots after it.</p>
            </div>
          )}

          {/* open web */}
          <div className="mt-8">
            <SectionHead icon={<IconGlobe size={20} />} title="Walk the whole web" sub="No limits — every source opens live, straight from Scraypr" />
            <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3 stagger">
              {SOURCES.map((s) => (
                <a key={s.id} href={s.url} target="_blank" rel="noreferrer" className="panel panel-hover p-3.5 group">
                  <div className="flex items-center justify-between mb-2">
                    <span className="w-2 h-2 rounded-full" style={{ background: s.tint }} />
                    <span className="text-mute2 group-hover:text-volt transition-colors">
                      <IconExternal size={14} />
                    </span>
                  </div>
                  <p className="font-display font-semibold text-sm">{s.name}</p>
                  <p className="font-mono text-[10px] text-mute2 mt-0.5">{s.host}</p>
                  <p className="text-[11px] text-mute mt-1.5 leading-snug">{s.desc}</p>
                </a>
              ))}
            </div>
          </div>
        </div>

        {/* right rail */}
        <aside className="space-y-5 lg:sticky lg:top-[110px]">
          <div>
            <SectionHead icon={<IconSignal size={18} />} title="Live now" sub="Tap an odd to start a slip" />
            <div className="space-y-3">
              {live.map((f) => (
                <MatchRow key={f.id} f={f} />
              ))}
            </div>
          </div>
          <div>
            <SectionHead title="Kicking off today" />
            <div className="space-y-3">
              {upcoming.slice(0, 3).map((f) => (
                <MatchRow key={f.id} f={f} compact />
              ))}
            </div>
          </div>
          <div className="panel p-4">
            <div className="flex items-center gap-2 mb-3 text-amber">
              <IconFlame size={17} />
              <span className="font-display font-semibold text-sm text-fog">Trending markets</span>
            </div>
            {[
              { label: "PSG to win", odd: "1.55", heat: "82% of slips" },
              { label: "Arsenal–Chelsea over 2.5", odd: "1.72", heat: "live wire" },
              { label: "Bayern over 1.5 team goals", odd: "1.40", heat: "Kane factor" },
            ].map((m) => (
              <div key={m.label} className="flex items-center justify-between py-2 border-b border-line last:border-0">
                <div>
                  <p className="text-xs font-semibold">{m.label}</p>
                  <p className="text-[10px] text-mute2">{m.heat}</p>
                </div>
                <span className="font-mono text-amber text-sm font-bold">{m.odd}</span>
              </div>
            ))}
            <Link href="/slips" className="btn btn-ghost w-full mt-3 !py-2 text-xs">
              Open slip builder <IconArrowUR size={13} />
            </Link>
          </div>
          <div className="panel p-4 border-cyan/25">
            <div className="flex items-center gap-2 mb-2 text-cyan">
              <IconBot size={18} />
              <span className="font-display font-semibold text-sm text-fog">Bots on patrol</span>
            </div>
            <p className="text-[11px] text-mute leading-relaxed">
              Scout re-crawled 42 items in the last hour. Tactico flagged a midfield rotation leak in the Clásico. Closer locked 3 codes since kickoff.
            </p>
            <Link href="/bots" className="btn btn-cyan w-full mt-3 !py-2 text-xs">
              Enter the bot room <IconArrowUR size={13} />
            </Link>
          </div>
        </aside>
      </section>

      <footer className="border-t border-line pt-4 flex flex-col sm:flex-row gap-2 items-start sm:items-center justify-between">
        <p className="font-mono text-[10px] text-mute2">Demo crawl snapshot · production crawlers refresh continuously · SCRAYPR</p>
        <div className="max-w-md">
          <ResponsibleNote />
        </div>
      </footer>
    </div>
  );
}

export default function ExplorePage() {
  return (
    <Suspense fallback={<div className="panel p-10 text-center text-mute text-sm">Loading the crawl…</div>}>
      <ExploreInner />
    </Suspense>
  );
}