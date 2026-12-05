"use client";

import React, { useEffect, useRef, useState } from "react";
import { AlertTriangle, ExternalLink, Loader2, Volume2, VolumeX } from "lucide-react";
import { isYouTube, youtubeEmbed } from "@/lib/youtube";

/**
 * StreamPlayer — plays whatever the operator pasted into the admin board.
 *
 * The bug behind "Watch Now does nothing": an `.m3u8` URL handed straight to
 * `<video src>` is a no-op on every Chromium-based browser — only Safari plays
 * HLS natively. `hls.js` fixes exactly that. Anything that is neither HLS,
 * MP4/WebM nor a plain file opens in a new tab, because a cross-origin page
 * cannot be embedded.
 *
 * If a source fails the player climbs down the list on its own, so a dead
 * primary server never leaves a black rectangle behind.
 */
export function StreamPlayer({
  sources,
  activeUrl,
  onPick,
  className = "",
}: {
  sources: { key: string; label: string; url: string; kind: string }[];
  activeUrl: string | null;
  onPick?: (url: string) => void;
  className?: string;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [failed, setFailed] = useState<string[]>([]);
  const [ytMuted, setYtMuted] = useState(true);
  const [ready, setReady] = useState(false);
  const [loading, setLoading] = useState(false);
  // Server render: assume playable. First client render resolves the real answer.
  const [hlsNative, setHlsNative] = useState<boolean | null>(null);
  const [hlsJs, setHlsJs] = useState<"unknown" | "ok" | "no">("unknown");

  const kindOf = (url: string) => {
    const found = sources.find((s) => s.url === url);
    if (found && (found.kind === "hls" || found.kind === "mp4")) return found.kind;
    if (isYouTube(url)) return "youtube";
    if (/\.m3u8(\?|$)/i.test(url)) return "hls";
    if (/\.(mp4|webm|ogg|mov)(\?|$)/i.test(url)) return "mp4";
    return "page";
  };

  const playable = sources.filter((s) => !["page"].includes(kindOf(s.url)) && !failed.includes(s.url));
  const current =
    activeUrl && kindOf(activeUrl) !== "page" && !failed.includes(activeUrl)
      ? activeUrl
      : playable[0]?.url ?? null;

  /**
   * Resolve, before anything renders, whether this browser can play HLS:
   *   • Safari / iOS play `.m3u8` natively,
   *   • Chrome/Firefox need hls.js — and whether it loads at all decides it.
   * A plain `<video src="*.m3u8">` is a no-op in Chrome, which is exactly why
   * "Watch Now" used to look broken.
   */
  useEffect(() => {
    let alive = true;
    void (async () => {
      await Promise.resolve();
      if (!alive) return;
      const v = document.createElement("video");
      setHlsNative(!!v.canPlayType("application/vnd.apple.mpegurl"));
    })();
    import("hls.js")
      .then(({ default: Hls }) => alive && setHlsJs(Hls.isSupported() ? "ok" : "no"))
      .catch(() => alive && setHlsJs("no"));
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (!current) return;

    const state = { hls: null as { destroy: () => void } | null };
    const fail = () => {
      setFailed((f) => (f.includes(current) ? f : [...f, current]));
      state.hls?.destroy();
      const next = sources.find((s) => s.url !== current && !failed.includes(s.url) && kindOf(s.url) !== "page");
      if (next) onPick?.(next.url);
    };

    const isHls = kindOf(current) === "hls";
    if (isHls) {
      let destroyed = false;
      void (async () => {
        await Promise.resolve();
        if (!destroyed) setLoading(true);
      })();
      import("hls.js")
        .then(({ default: Hls }) => {
          if (destroyed) return;
          if (!Hls.isSupported()) {
            fail();
            return;
          }
          const hls = new Hls({ enableWorker: true, lowLatencyMode: true });
          state.hls = hls;
          hls.on(Hls.Events.ERROR, (_e, data) => {
            // A fatal network error on a level usually just means that rendition
            // 404s; let hls.js fall back before giving up on the whole stream.
            if (data?.fatal) {
              if (data.type === "networkError") {
                try {
                  hls.startLoad();
                  return;
                } catch {
                  /* fall through to failing over */
                }
              }
              fail();
            }
          });
          hls.on(Hls.Events.MANIFEST_PARSED, () => {
            setReady(true);
            setLoading(false);
            video.play().catch(() => {});
          });
          hls.on(Hls.Events.LEVEL_LOADED, () => {
            setReady(true);
            setLoading(false);
            video.play().catch(() => {});
          });
          hls.loadSource(current);
          hls.attachMedia(video);
        })
        .catch(() => fail());
      return () => {
        destroyed = true;
        state.hls?.destroy();
      };
    }

    video.src = current;
    void (async () => {
      await Promise.resolve();
      setReady(true);
      setLoading(true);
    })();
    video.play().catch(() => {});
    return () => {
      video.removeAttribute("src");
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current]);

  // Playable unless the browser has told us it cannot handle a single source.
  const canPlayHls = hlsNative || hlsJs === "ok";
  const decided = hlsNative !== null && hlsJs !== "unknown";
  if (!playable.length && decided && !canPlayHls) {
    return (
      <div className={`aspect-video flex flex-col items-center justify-center gap-2 px-4 text-center bg-black ${className}`}>
        <AlertTriangle className="w-5 h-5 text-amber-400" />
        <p className="text-[10.5px] text-slate-300">
          {sources.length
            ? "Those server links won't play in the app — open them in a browser instead."
            : "No server has been set for this match yet."}
        </p>
        {sources[0] && (
          <a
            href={sources[0].url}
            target="_blank"
            rel="noopener noreferrer"
            className="px-3 py-1.5 rounded-xl bg-cyan-400 text-[var(--sf-shell)] text-[11px] font-bold"
          >
            Open {sources[0].label}
          </a>
        )}
      </div>
    );
  }

  // A YouTube live match plays through YouTube's own embed player — their
  // controls, their ads, their rights. We never proxy or restream the video.
  if (current && kindOf(current) === "youtube") {
    const embed = youtubeEmbed(current, { autoplay: true, muted: ytMuted });
    return (
      <div className={`relative bg-black ${className}`}>
        <iframe
          src={embed ?? ""}
          title="Live match on YouTube"
          allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
          allowFullScreen
          referrerPolicy="origin"
          className="w-full aspect-video bg-black"
        />
        <div className="flex items-center justify-between gap-1.5 border-t border-white/10 bg-[var(--sf-shell)] px-2 py-1.5">
          <button
            type="button"
            onClick={() => setYtMuted((m) => !m)}
            className="flex items-center gap-1 rounded-lg bg-[var(--sf-raise)] px-2 py-1 text-[9.5px] font-bold text-white border border-white/15 cursor-pointer"
            aria-label={ytMuted ? "Unmute this stream" : "Mute this stream"}
          >
            {ytMuted ? <VolumeX className="w-2.5 h-2.5" /> : <Volume2 className="w-2.5 h-2.5" />}
            {ytMuted ? "Muted" : "Sound on"}
          </button>
          <a
            href={current}
            target="_blank"
            rel="noopener noreferrer"
            className="px-2 py-1 rounded-lg bg-[var(--sf-raise)] border border-white/15 text-[9.5px] font-bold text-cyan-200 flex items-center gap-1"
          >
            <ExternalLink className="w-2.5 h-2.5" /> YouTube
          </a>
        </div>
      </div>
    );
  }

  return (
    <div className={`relative bg-black ${className}`}>
      <video
        ref={videoRef}
        controls
        autoPlay
        playsInline
        muted
        onError={() => setFailed((f) => (current && !f.includes(current) ? [...f, current] : f))}
        onPlaying={() => setLoading(false)}
        className="w-full aspect-video bg-black"
      />
      {loading && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <Loader2 className="w-5 h-5 text-cyan-300 animate-spin" />
        </div>
      )}
      <a
        href={current ?? "#"}
        target="_blank"
        rel="noopener noreferrer"
        className="absolute top-1.5 right-1.5 px-2 py-1 rounded-lg bg-black/70 border border-white/15 text-[9.5px] font-bold text-cyan-200 flex items-center gap-1"
      >
        <ExternalLink className="w-2.5 h-2.5" /> Open
      </a>
    </div>
  );
}
