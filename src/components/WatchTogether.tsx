"use client";

import React, { useCallback, useEffect, useState } from "react";
import { ChevronDown, Loader2, Radio, Tv } from "lucide-react";
import { StreamPlayer } from "./StreamPlayer";

/**
 * WatchTogether — the match the operator is streaming, inside the chat.
 *
 * The admin board attaches a link to one fixture, to a competition, or to
 * *every* live match. This asks the server which of those applies right now and
 * offers the picture inside the room, so a community can watch and talk in the
 * same screen. Nothing is fetched from the broadcaster: the server only reports
 * links the operator entered, and YouTube links play through YouTube's own
 * player.
 */

type LiveNow = {
  match: { homeTeam: string; awayTeam: string; league: string; score: string | null } | null;
  streams: { label: string; url: string; kind: string }[];
};

export function WatchTogether({ compact = false }: { compact?: boolean }) {
  const [data, setData] = useState<LiveNow | null>(null);
  const [open, setOpen] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [playing, setPlaying] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/live-now", { cache: "no-store" });
      if (!res.ok) return;
      const json = (await res.json()) as LiveNow;
      setData(json);
      setPlaying((prev) => prev ?? json.streams[0]?.url ?? null);
    } catch {
      /* the room simply has no picture */
    }
  }, []);

  useEffect(() => {
    void (async () => {
      await Promise.resolve();
      setLoaded(true);
      await load();
    })();
  }, [load]);

  // Refresh the scoreline every minute while the panel is open.
  useEffect(() => {
    if (!open) return;
    const timer = window.setInterval(() => void load(), 60_000);
    return () => window.clearInterval(timer);
  }, [open, load]);

  if (!loaded || !data || data.streams.length === 0) return null;

  const title = data.match ? `${data.match.homeTeam} v ${data.match.awayTeam}` : "Live match";

  return (
    <div
      className={`shrink-0 border-b border-white/10 bg-[var(--sf-shell)] ${
        compact ? "px-3 py-2" : "px-3 py-2.5"
      }`}
    >
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full items-center gap-2 cursor-pointer"
      >
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-rose-500/15 text-rose-300 ring-1 ring-rose-400/30">
          <Tv className="h-3.5 w-3.5" />
        </span>
        <span className="min-w-0 flex-1 text-left">
          <span className="flex items-center gap-1.5 text-[11.5px] font-extrabold text-white">
            <Radio className="h-3 w-3 text-rose-400" />
            {open ? "Watching live" : "Watch live in this room"}
          </span>
          <span className="block truncate text-[9.5px] text-slate-400">
            {title}
            {data.match?.score ? ` · ${data.match.score}` : ""}
            {data.match?.league ? ` · ${data.match.league}` : ""}
          </span>
        </span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>

      {open && (
        <div className="mt-2 space-y-1.5">
          <StreamPlayer
            sources={data.streams.map((s, i) => ({ key: `w${i}`, label: s.label, url: s.url, kind: s.kind }))}
            activeUrl={playing}
            onPick={setPlaying}
            className="overflow-hidden rounded-xl border border-cyan-400/25"
          />
          <p className="text-[9px] leading-snug text-slate-500">
            Plays through the source&apos;s own player. If the feed stops, the room stays — the
            chat never depends on the video.
          </p>
        </div>
      )}
    </div>
  );
}

/** The same panel, sized for a one-to-one conversation. */
export function WatchTogetherInline() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    void (async () => {
      await Promise.resolve();
      setReady(true);
    })();
  }, []);
  if (!ready) return <div className="flex justify-center py-1"><Loader2 className="h-3 w-3 animate-spin text-cyan-300" /></div>;
  return <WatchTogether compact />;
}
