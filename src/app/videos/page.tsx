"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { VIDEOS, fixtureById, fmtOdds } from "@/lib/data";
import { useStore } from "@/components/store";
import { SectionHead, cn } from "@/components/ui";
import { IconBookmark, IconComment, IconHeart, IconPlay, IconShare, IconTicket, IconVolume } from "@/components/icons";

export default function VideosPage() {
  const [active, setActive] = useState(0);
  const [muted, setMuted] = useState(true);
  const [likes, setLikes] = useState<Record<string, boolean>>({});
  const [marks, setMarks] = useState<Record<string, boolean>>({});
  const containerRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<(HTMLDivElement | null)[]>([]);
  const videoRefs = useRef<(HTMLVideoElement | null)[]>([]);
  const { add, toast } = useStore();

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const obs = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          const idx = Number((e.target as HTMLElement).dataset.idx ?? 0);
          const vid = videoRefs.current[idx];
          if (!vid) continue;
          if (e.intersectionRatio >= 0.6) {
            setActive(idx);
            vid.play().catch(() => {});
          } else {
            vid.pause();
          }
        }
      },
      { root: container, threshold: [0, 0.6, 1] }
    );
    itemRefs.current.forEach((el) => el && obs.observe(el));
    return () => obs.disconnect();
  }, []);

  useEffect(() => {
    videoRefs.current.forEach((v) => {
      if (v) v.muted = muted;
    });
  }, [muted]);

  const scrollTo = useCallback((idx: number) => {
    const el = itemRefs.current[idx];
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
  }, []);

  return (
    <div className="grid xl:grid-cols-[1fr_300px] gap-5 items-start">
      <div>
        <SectionHead
          icon={<IconPlay size={20} />}
          title="Videos"
          sub="Previews play as you scroll — swipe the feed, tap the sound"
          right={
            <button className="btn btn-ghost !py-1.5 text-xs" onClick={() => setMuted((m) => !m)}>
              <IconVolume size={15} muted={muted} />
              {muted ? "Sound off" : "Sound on"}
            </button>
          }
        />
        <div ref={containerRef} className="snapfeed overflow-y-auto rounded-2xl border border-line bg-ink h-[calc(100dvh-250px)] min-h-[430px]">
          {VIDEOS.map((v, i) => {
            const f = v.fixtureId ? fixtureById(v.fixtureId) : null;
            return (
              <div
                key={v.id}
                data-idx={i}
                ref={(el) => {
                  itemRefs.current[i] = el;
                }}
                className="snapitem relative h-full w-full overflow-hidden"
              >
                <video
                  ref={(el) => {
                    videoRefs.current[i] = el;
                  }}
                  src={v.src}
                  poster={v.poster}
                  loop
                  muted
                  playsInline
                  preload="metadata"
                  className="absolute inset-0 w-full h-full object-cover"
                  onClick={(e) => {
                    const vid = e.currentTarget;
                    if (vid.paused) vid.play().catch(() => {});
                    else vid.pause();
                  }}
                />
                <div className="absolute inset-0 bg-gradient-to-t from-ink/85 via-transparent to-ink/40 pointer-events-none" />

                {/* top row */}
                <div className="absolute top-3 left-3 right-3 flex items-center justify-between">
                  <span className={cn("inline-flex items-center gap-2 glass rounded-full px-3 py-1 font-mono text-[10px]", active === i ? "text-volt" : "text-mute")}>
                    <span className={active === i ? "volt-dot" : "w-1.5 h-1.5 rounded-full bg-mute2"} />
                    {active === i ? "PLAYING" : "PREVIEW"} · {v.dur}
                  </span>
                  <button className="glass rounded-full p-2 text-fog hover:text-volt transition-colors" onClick={() => setMuted((m) => !m)} aria-label="Toggle sound">
                    <IconVolume size={16} muted={muted} />
                  </button>
                </div>

                {/* action rail */}
                <div className="absolute right-3 bottom-24 flex flex-col gap-3 items-center">
                  <button
                    className={cn("glass rounded-full p-2.5 transition-all", likes[v.id] ? "text-live scale-105" : "text-fog hover:text-live")}
                    onClick={() => setLikes((s) => ({ ...s, [v.id]: !s[v.id] }))}
                    aria-label="Like"
                  >
                    <IconHeart size={19} filled={likes[v.id]} />
                  </button>
                  <button className="glass rounded-full p-2.5 text-fog hover:text-cyan transition-colors" onClick={() => toast("Discuss this clip in a community watch-along", "cyan")} aria-label="Comments">
                    <IconComment size={19} />
                  </button>
                  <button
                    className={cn("glass rounded-full p-2.5 transition-colors", marks[v.id] ? "text-amber" : "text-fog hover:text-amber")}
                    onClick={() => setMarks((s) => ({ ...s, [v.id]: !s[v.id] }))}
                    aria-label="Save"
                  >
                    <IconBookmark size={19} filled={marks[v.id]} />
                  </button>
                  <button
                    className="glass rounded-full p-2.5 text-fog hover:text-volt transition-colors"
                    onClick={() => {
                      navigator.clipboard?.writeText(`${location.origin}/videos#${v.id}`).catch(() => {});
                      toast("Clip link copied", "volt");
                    }}
                    aria-label="Share"
                  >
                    <IconShare size={19} />
                  </button>
                </div>

                {/* info */}
                <div className="absolute left-3 right-16 bottom-4">
                  <span className="inline-flex items-center gap-1.5 glass rounded-full px-2.5 py-1 text-[10px] font-semibold mb-2">
                    <span className="w-1.5 h-1.5 rounded-full bg-volt" />
                    {v.source} · {v.views} views
                  </span>
                  <h3 className="font-display font-bold text-base leading-snug drop-shadow">{v.title}</h3>
                  {f && f.status !== "ft" && (
                    <div className="flex items-center gap-1.5 mt-2.5 flex-wrap">
                      <span className="text-[10px] text-mute font-semibold mr-1 inline-flex items-center gap-1">
                        <IconTicket size={13} /> {f.homeShort}–{f.awayShort}
                      </span>
                      {(["h", "d", "a"] as const).map((side) => (
                        <button
                          key={side}
                          className="odds !min-w-[46px] !py-1 glass"
                          onClick={() => {
                            const label = side === "h" ? `${f.home} win` : side === "d" ? "Draw" : `${f.away} win`;
                            add({ fixtureId: f.id, match: `${f.home} vs ${f.away}`, market: "1X2", pick: label, odds: f.odds[side] });
                            toast(`${label} added to slip`, "volt");
                          }}
                        >
                          <small>{side === "h" ? "1" : side === "d" ? "X" : "2"}</small>
                          <b>{fmtOdds(f.odds[side])}</b>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* up next */}
      <aside className="hidden xl:block sticky top-[110px]">
        <SectionHead title="Up next" sub="Jump anywhere in the feed" />
        <div className="space-y-2.5">
          {VIDEOS.map((v, i) => (
            <button key={v.id} className={cn("w-full flex gap-2.5 panel p-2 text-left transition-colors cursor-pointer", active === i ? "border-volt/50" : "hover:border-line2")} onClick={() => scrollTo(i)}>
              <img src={v.poster} alt="" loading="lazy" className="w-20 h-12 object-cover rounded-lg flex-none" />
              <div className="min-w-0">
                <p className={cn("text-xs font-semibold leading-snug line-clamp-2", active === i && "text-volt")}>{v.title}</p>
                <p className="font-mono text-[9px] text-mute2 mt-0.5">{v.source} · {v.dur}</p>
              </div>
            </button>
          ))}
        </div>
      </aside>
    </div>
  );
}