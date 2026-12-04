/**
 * Animated SVG icons. The app never uses star / sparkle glyphs for AI — the
 * model is drawn as a live orb, the help assistant as a small robot, and
 * points as a turning hex. All motion respects prefers-reduced-motion.
 */

import { cn } from "@/lib/cn";

type IconProps = { size?: number; className?: string };

/** The model: a pulsing core inside two counter-rotating arcs. */
export function AiOrb({ size = 16, className }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden className={cn("shrink-0", className)}>
      <circle cx="12" cy="12" r="10" stroke="currentColor" strokeOpacity="0.16" strokeWidth="1.2" />
      <g className="origin-center animate-spin" style={{ animationDuration: "7s" }}>
        <path d="M12 2.6A9.4 9.4 0 0 1 21.4 12" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
        <circle cx="21.4" cy="12" r="1.3" fill="currentColor" />
      </g>
      <g className="origin-center animate-spin" style={{ animationDuration: "11s", animationDirection: "reverse" }}>
        <path d="M12 21.4A9.4 9.4 0 0 1 2.6 12" stroke="currentColor" strokeOpacity="0.55" strokeWidth="1.5" strokeLinecap="round" />
      </g>
      <circle cx="12" cy="12" r="3.4" fill="currentColor" className="animate-pulse-dot" />
    </svg>
  );
}

/** The help robot: bobbing head, blinking eyes, pulsing antenna. */
export function RobotIcon({ size = 20, className }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden className={cn("shrink-0 animate-float-slow", className)}>
      <line x1="12" y1="3" x2="12" y2="6.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      <circle cx="12" cy="2.6" r="1.4" fill="currentColor" className="animate-pulse-dot" />
      <rect x="4.5" y="6.5" width="15" height="12" rx="4" stroke="currentColor" strokeWidth="1.6" />
      <rect x="2.6" y="10.5" width="1.9" height="4.2" rx="0.95" fill="currentColor" opacity="0.7" />
      <rect x="19.5" y="10.5" width="1.9" height="4.2" rx="0.95" fill="currentColor" opacity="0.7" />
      <g className="animate-eye-blink">
        <circle cx="9.3" cy="11.8" r="1.35" fill="currentColor" />
        <circle cx="14.7" cy="11.8" r="1.35" fill="currentColor" />
      </g>
      <path d="M9.4 15.4h5.2" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" opacity="0.75" />
      <path d="M8.5 21h7" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" opacity="0.5" />
    </svg>
  );
}

/** Points: a slowly turning hex with a live core. */
export function PointsIcon({ size = 16, className }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden className={cn("shrink-0", className)}>
      <g className="origin-center animate-spin" style={{ animationDuration: "16s" }}>
        <path d="M12 2.8 20 7.4v9.2L12 21.2 4 16.6V7.4z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
      </g>
      <path d="M12 8.2 15.2 12 12 15.8 8.8 12z" fill="currentColor" className="animate-pulse-dot" />
    </svg>
  );
}

/** Radar sweep for "board live" and scanning states. */
export function RadarIcon({ size = 16, className }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden className={cn("shrink-0", className)}>
      <circle cx="12" cy="12" r="9.2" stroke="currentColor" strokeOpacity="0.3" strokeWidth="1.3" />
      <circle cx="12" cy="12" r="5.2" stroke="currentColor" strokeOpacity="0.3" strokeWidth="1.3" />
      <g className="origin-center animate-spin" style={{ animationDuration: "3.2s" }}>
        <path d="M12 12 12 2.8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        <path d="M12 12 20 7.2A9.2 9.2 0 0 0 12 2.8z" fill="currentColor" opacity="0.28" />
      </g>
      <circle cx="12" cy="12" r="1.5" fill="currentColor" />
    </svg>
  );
}

/** Signal bars for "live" and model pulse. */
export function PulseIcon({ size = 16, className }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden className={cn("shrink-0", className)}>
      <path d="M3 12h3.2l2.2-5.5 3.4 11 2.6-8 1.8 2.5H21" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
