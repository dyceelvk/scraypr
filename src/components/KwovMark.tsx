"use client";

import { useEffect, useRef, useState } from "react";

/**
 * The Kwovit mark.
 *
 * This is the K + V + I tile from Kwovit's own brand file (the same geometry the
 * kwovit app draws in its splash: a 68×68 rounded tile, the K stem in bone, the
 * V arms in the amber gradient, and the small join stroke that closes the V).
 * It is not redrawn or reinterpreted here — only scaled, and optionally animated
 * with the splash's own draw-on / pulse / blink timings.
 */
const BRAND_STEM = "var(--sf-ink)";
const BRAND_EDGE = "var(--sf-line2)";
const BRAND_TILE = "var(--sf-panel)";

export function KwovitTile({
  size = 34,
  animate = false,
  className = "",
}: {
  size?: number;
  /** Draw the arms on, then breathe — the splash timing, at any size. */
  animate?: boolean;
  className?: string;
}) {
  const uid = animate ? "kwovit-grad-animated" : "kwovit-grad-static";
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 68 68"
      role="img"
      aria-label="Kwov"
      className={`shrink-0 ${className}`}
    >
      <defs>
        <linearGradient id={`${uid}-arms`} x1="0%" y1="0%" x2="100%" y2="100%">
          {/* Sportykit's crimson, not Kwovit's amber: the mark belongs to this
              product's palette in both themes, geometry untouched. */}
          <stop offset="0%" stopColor="var(--sf-accent)" />
          <stop offset="100%" stopColor="var(--sf-accent-2)" />
        </linearGradient>
        <linearGradient id={`${uid}-glow`} x1="0%" y1="100%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="var(--sf-accent)" stopOpacity="0.20" />
          <stop offset="100%" stopColor="var(--sf-accent)" stopOpacity="0.06" />
        </linearGradient>
      </defs>

      <g className={animate ? "kwovit-tile" : undefined}>
        <rect x="0" y="0" width="68" height="68" rx="16" fill={BRAND_TILE} stroke={BRAND_EDGE} strokeWidth="1.5" />
        <rect x="1.5" y="1.5" width="65" height="65" rx="14.5" fill={`url(#${uid}-glow)`} />
        <rect
          x="17.5"
          y="19"
          width="6.5"
          height="30"
          rx="3.25"
          fill={BRAND_STEM}
          className={animate ? "kwovit-stem" : undefined}
        />
        <path
          d="M 47 19.5 L 28.5 34"
          fill="none"
          stroke={`url(#${uid}-arms)`}
          strokeWidth="6.5"
          strokeLinecap="round"
          className={animate ? "kwovit-arms" : undefined}
        />
        <path
          d="M 28.5 34 L 38.5 48.5 L 47 37.5"
          fill="none"
          stroke={`url(#${uid}-arms)`}
          strokeWidth="6.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={animate ? "kwovit-arms" : undefined}
        />
        <path d="M 38.5 48.5 L 40.5 45.8" fill="none" stroke={BRAND_TILE} strokeWidth="2.2" strokeLinecap="round" />
      </g>
    </svg>
  );
}

/** Kept as the old name so every existing call site gets the real mark. */
export function KwovMark({ size = 32 }: { size?: number; tone?: "brand" | "mono" }) {
  return <KwovitTile size={size} />;
}

/**
 * Kwov's opening sequence — the splash from the kwovit app, played inside
 * Sportykit: the tile draws itself, the wordmark settles, the cursor blinks.
 * Short enough to feel like opening something; a tap skips it.
 */
export function KwovEntry({ onDone }: { onDone: () => void }) {
  const [leaving, setLeaving] = useState(false);
  /* The parent re-renders while the feed loads. Keeping the callback in a ref and
     the timers in a mount-only effect is what stops the entry screen from being
     left up forever — the mistake the kwovit splash comment warns about. */
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;
  const finished = useRef(false);

  const finish = () => {
    if (finished.current) return;
    finished.current = true;
    onDoneRef.current();
  };

  useEffect(() => {
    const fade = setTimeout(() => setLeaving(true), 1500);
    const escape = setTimeout(finish, 4000); // never strands the user on a splash
    return () => {
      clearTimeout(fade);
      clearTimeout(escape);
    };
  }, []);

  useEffect(() => {
    if (!leaving) return;
    const end = setTimeout(finish, 420);
    return () => clearTimeout(end);
  }, [leaving]);

  return (
    <button
      type="button"
      aria-label="Open Kwov"
      onClick={() => {
        setLeaving(true);
        finish();
      }}
      className={`kwov-entry ${leaving ? "out" : ""}`}
    >
      <span className="kwov-entry-mark">
        <KwovitTile size={76} animate />
      </span>
      <span className="kwov-entry-word">
        kwov<span className="kwovit-cursor" aria-hidden="true" />
      </span>
      <span className="kwov-entry-line">the web, without leaving Sportykit</span>
    </button>
  );
}

/**
 * The inline version of that same animation — what Kwov shows while it is
 * fetching the day's stories. Same mark, same wordmark, same blinking cursor;
 * it never takes over the screen.
 */
export function KwovitLoading({ label = "Opening Kwov…", mark = true }: { label?: string; mark?: boolean }) {
  return (
    <div className="kwovit-load" role="status" aria-live="polite">
      {mark && <KwovitTile size={38} animate />}
      <span className="kwovit-load-word">
        kwov<span className="kwovit-cursor" aria-hidden="true" />
      </span>
      <span className="kwovit-load-text">{label}</span>
    </div>
  );
}
