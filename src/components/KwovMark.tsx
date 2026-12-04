"use client";

import { useEffect, useState } from "react";

/**
 * The Kwov mark.
 *
 * A K cut across a meridian: the two things Kwov does — it opens the web (the
 * globe) and it is a letter you can read at 16px. Drawn as SVG so it is sharp on
 * every screen and never depends on an image request.
 */
export function KwovMark({
  size = 32,
  tone = "brand",
}: {
  size?: number;
  /** "brand" = gradient strokes, "mono" = single colour (used on busy artwork). */
  tone?: "brand" | "mono";
}) {
  const stroke = tone === "mono" ? "currentColor" : "url(#kwovMarkGrad)";
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      role="img"
      aria-label="Kwov"
      className="shrink-0"
    >
      <defs>
        <linearGradient id="kwovMarkGrad" x1="4" y1="4" x2="44" y2="44" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#22D3EE" />
          <stop offset="52%" stopColor="#3B82F6" />
          <stop offset="100%" stopColor="#8B5CF6" />
        </linearGradient>
      </defs>
      <rect x="2.6" y="2.6" width="42.8" height="42.8" rx="13" fill="#06122B" stroke={stroke} strokeWidth="2" />
      {/* the meridian */}
      <circle cx="24" cy="24" r="12.6" fill="none" stroke={stroke} strokeWidth="1.6" opacity="0.5" />
      <path d="M11.7 24h11.1" stroke={stroke} strokeWidth="1.2" opacity="0.4" />
      <path d="M25.4 24h11" stroke={stroke} strokeWidth="1.2" opacity="0.4" />
      {/* the K */}
      <path d="M18.6 15v18" stroke="#E6F1FF" strokeWidth="2.8" strokeLinecap="round" />
      <path
        d="M31.4 15 22.6 24l8.8 9"
        fill="none"
        stroke={stroke}
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/**
 * Kwov's entry sequence. Every time Kwov is opened this plays — the mark draws
 * itself, the word lands, then the browser fades in underneath. It is short
 * enough (under two seconds) that it never feels like a toll gate, and a tap
 * anywhere skips it.
 */
export function KwovEntry({ onDone }: { onDone: () => void }) {
  const [leaving, setLeaving] = useState(false);
  // The parent re-renders while the feed loads, so the sequence is keyed to
  // mount only: the timers below never restart, whatever the parent does.
  const [finished, setFinished] = useState(false);

  useEffect(() => {
    const fade = setTimeout(() => setLeaving(true), 1300);
    return () => clearTimeout(fade);
  }, []);

  useEffect(() => {
    if (!leaving || finished) return;
    const end = setTimeout(() => {
      setFinished(true);
      onDone();
    }, 450);
    return () => clearTimeout(end);
  }, [leaving, finished, onDone]);

  return (
    <button
      type="button"
      aria-label="Open Kwov"
      onClick={() => {
        setLeaving(true);
        onDone();
      }}
      className={`kwov-entry ${leaving ? "out" : ""}`}
    >
      <span className="kwov-entry-mark">
        <svg width="78" height="78" viewBox="0 0 48 48" aria-hidden="true">
          <defs>
            <linearGradient id="kwovEntryGrad" x1="4" y1="4" x2="44" y2="44" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#22D3EE" />
              <stop offset="52%" stopColor="#3B82F6" />
              <stop offset="100%" stopColor="#8B5CF6" />
            </linearGradient>
          </defs>
          <rect
            className="kwov-draw-box"
            x="2.6"
            y="2.6"
            width="42.8"
            height="42.8"
            rx="13"
            fill="none"
            stroke="url(#kwovEntryGrad)"
            strokeWidth="2"
          />
          <circle className="kwov-draw-globe" cx="24" cy="24" r="12.6" fill="none" stroke="url(#kwovEntryGrad)" strokeWidth="1.6" />
          <path className="kwov-draw-stem" d="M18.6 15v18" stroke="#E6F1FF" strokeWidth="2.8" strokeLinecap="round" />
          <path
            className="kwov-draw-k"
            d="M31.4 15 22.6 24l8.8 9"
            fill="none"
            stroke="url(#kwovEntryGrad)"
            strokeWidth="2.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>
      <span className="kwov-entry-word">Kwov</span>
      <span className="kwov-entry-line">the web, without leaving Scraypr</span>
    </button>
  );
}
