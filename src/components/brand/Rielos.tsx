/**
 * The RielOS identity, as components.
 *
 * RielOS is the company (rielincos.com) — the thing that owns and funds
 * Sportykit. Its mark is not Sportykit's mark and must not be used as one:
 * Sportykit keeps its crimson S, and this is reserved for the company and its
 * console.
 *
 * Geometry is taken verbatim from the identity file the founder supplied
 * ("Company B · R + O"): a 64-unit grid, one 4.6-unit monoline stroke, round
 * caps, the bowl of the R being a complete O so RielOS reads inside the mark.
 * The wordmark is drawn from the same file in the same line weight.
 *
 * Drawn with `currentColor`, so a surface decides the ink: near-black on light,
 * white on dark, signal red when it is being a statement rather than a label.
 */

import React from "react";

const STROKE = 4.6;

/** Concept B — the R whose bowl is a whole O. */
const SYMBOL_PATHS = [
  "M20 52V14",
  "M44 26a12 12 0 1 1-24 0 12 12 0 1 1 24 0",
  "M32 38C39 39 43 45 46 52",
] as const;

/** R I E L O S, one path per letter, positioned on the source grid. */
const LETTERS = [
  { x: 0, d: "M2 24V2H10A6 6 0 0 1 10 14H2M9 14L15 24" },
  { x: 26, d: "M2 2V24" },
  { x: 38, d: "M14 2H2V24H14M2 13H12" },
  { x: 62, d: "M2 2V24H14" },
  { x: 86, d: "M13 2A11 11 0 1 1 13 24A11 11 0 1 1 13 2Z" },
  { x: 117, d: "M20 6C18 3 15 2 12 2C7 2 4 4.5 4 7.5C4 11 8 12 12 13C16 14 20 15 20 18.5C20 21.5 17 24 12 24C8.5 24 5.5 22.5 4 20" },
] as const;

export function RielosMark({
  size = 28,
  className = "",
  title,
}: {
  size?: number;
  className?: string;
  /** Give it a name when it stands alone; decorative next to the wordmark. */
  title?: string;
}) {
  return (
    <svg
      viewBox="0 0 64 64"
      width={size}
      height={size}
      className={className}
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      fill="none"
      stroke="currentColor"
      strokeWidth={STROKE}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {SYMBOL_PATHS.map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}

/** Mark + wordmark, locked up exactly as the source file sets it (232 × 64). */
export function RielosLockup({
  height = 26,
  className = "",
  title = "RielOS",
}: {
  height?: number;
  className?: string;
  title?: string;
}) {
  return (
    <svg
      viewBox="0 0 232 64"
      height={height}
      width={(height * 232) / 64}
      className={className}
      role="img"
      aria-label={title}
      fill="none"
    >
      <g stroke="currentColor" strokeWidth={STROKE} strokeLinecap="round" strokeLinejoin="round">
        {SYMBOL_PATHS.map((d) => (
          <path key={d} d={d} />
        ))}
      </g>
      <g
        transform="translate(78 18.5) scale(1.1)"
        stroke="currentColor"
        strokeWidth="3.2"
        strokeLinecap="butt"
        strokeLinejoin="miter"
      >
        {LETTERS.map((letter) => (
          <path key={letter.x} transform={`translate(${letter.x} 0)`} d={letter.d} />
        ))}
      </g>
    </svg>
  );
}

/**
 * The console's signature line: mark, wordmark, and what this thing is.
 * `tone` picks the ink, not the meaning — the mark is one colour by design.
 */
export function RielosSignature({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-1.5 ${className}`}>
      <RielosMark size={14} />
      <span className="text-[11.5px] font-semibold tracking-tight">RielOS</span>
    </span>
  );
}
