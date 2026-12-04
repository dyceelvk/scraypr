/* SCRAYPR animated SVG icon set — no star/sparkle glyphs anywhere. */
import type { SVGProps } from "react";

type P = SVGProps<SVGSVGElement> & { size?: number };

function base({ size = 20, ...rest }: P, children: React.ReactNode, viewBox = "0 0 24 24") {
  return (
    <svg
      width={size}
      height={size}
      viewBox={viewBox}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...rest}
    >
      {children}
    </svg>
  );
}

export const IconRadar = (p: P) =>
  base(p, <>
    <circle cx="12" cy="12" r="9" opacity="0.35" />
    <circle cx="12" cy="12" r="5" opacity="0.5" strokeDasharray="2 3" />
    <g className="i-sweep">
      <path d="M12 12 L12 3" />
      <path d="M12 12 L18.5 5.8" opacity="0.4" />
    </g>
    <circle cx="15.5" cy="9" r="1.4" fill="currentColor" stroke="none" className="i-shimmer" />
  </>);

export const IconPlay = (p: P) =>
  base(p, <>
    <rect x="3" y="5" width="18" height="14" rx="3" opacity="0.5" />
    <path d="M10.2 9.2 L15 12 L10.2 14.8 Z" fill="currentColor" stroke="none" />
    <circle cx="12" cy="12" r="4.4" className="i-ping" opacity="0.5" />
  </>);

export const IconGrid = (p: P) =>
  base(p, <>
    <rect x="4" y="4" width="7" height="7" rx="1.6" className="i-shimmer" />
    <rect x="13" y="4" width="7" height="7" rx="1.6" className="i-shimmer d2" />
    <rect x="4" y="13" width="7" height="7" rx="1.6" className="i-shimmer d3" />
    <rect x="13" y="13" width="7" height="7" rx="1.6" className="i-shimmer d4" />
  </>);

export const IconBot = (p: P) =>
  base(p, <>
    <rect x="5" y="8" width="14" height="10" rx="3" />
    <path d="M12 8 V5" />
    <circle cx="12" cy="4" r="1.3" fill="currentColor" stroke="none" />
    <circle cx="12" cy="4" r="2.6" className="i-ping" opacity="0.6" />
    <circle cx="9.4" cy="12.5" r="1.15" fill="currentColor" stroke="none" className="i-blink" />
    <circle cx="14.6" cy="12.5" r="1.15" fill="currentColor" stroke="none" className="i-blink" />
    <path d="M9.5 15.6 h5" opacity="0.7" />
  </>);

export const IconTicket = (p: P) =>
  base(p, <>
    <path d="M4 8 a2 2 0 0 1 2-2 h12 a2 2 0 0 1 2 2 v2 a2 2 0 0 0 0 4 v2 a2 2 0 0 1-2 2 H6 a2 2 0 0 1-2-2 v-2 a2 2 0 0 0 0-4 Z" />
    <path d="M14 6.5 v11" className="i-dash" opacity="0.75" />
    <path d="M7.5 10 h3.4 M7.5 13.5 h2.4" opacity="0.7" />
  </>);

export const IconHive = (p: P) =>
  base(p, <>
    <path d="M7 8 L17 6 M7 8 L12 17 M17 6 L12 17" opacity="0.4" />
    <circle cx="7" cy="8" r="2.4" />
    <circle cx="17" cy="6" r="2.4" />
    <circle cx="12" cy="17" r="2.4" />
    <circle r="1.1" fill="currentColor" stroke="none">
      <animateMotion dur="3.4s" repeatCount="indefinite" path="M7 8 L17 6 L12 17 Z" />
    </circle>
  </>);

export const IconChat = (p: P) =>
  base(p, <>
    <path d="M4 6 a2 2 0 0 1 2-2 h12 a2 2 0 0 1 2 2 v8 a2 2 0 0 1-2 2 H9 l-4 4 v-4 H6 a2 2 0 0 1-2-2 Z" />
    <circle cx="9" cy="10" r="1.1" fill="currentColor" stroke="none" className="i-bounce" />
    <circle cx="12.5" cy="10" r="1.1" fill="currentColor" stroke="none" className="i-bounce d2" />
    <circle cx="16" cy="10" r="1.1" fill="currentColor" stroke="none" className="i-bounce d3" />
  </>);

export const IconShield = (p: P) =>
  base(p, <>
    <path d="M12 3 L19 6 v6 c0 4.4-3 7.4-7 9 c-4-1.6-7-4.6-7-9 V6 Z" />
    <path d="M8 11.5 h8" className="i-scan" opacity="0.8" />
    <path d="M9.6 14.5 l1.8 1.8 3.4-3.6" opacity="0.5" />
  </>);

export const IconBall = (p: P) =>
  base(p, <>
    <circle cx="12" cy="12" r="8.2" />
    <path d="M12 8.4 L15.4 10.9 L14.1 14.9 H9.9 L8.6 10.9 Z" opacity="0.85" />
    <path d="M12 3.8 V8.4 M15.4 10.9 L19.6 9.6 M14.1 14.9 L16.6 18.4 M9.9 14.9 L7.4 18.4 M8.6 10.9 L4.4 9.6" opacity="0.45" />
    <circle r="1.5" fill="currentColor" stroke="none">
      <animateMotion dur="4s" repeatCount="indefinite" path="M12 2.2 a9.8 9.8 0 1 1 -0.01 0 Z" />
    </circle>
  </>);

export const IconSearch = (p: P) => base(p, <><circle cx="11" cy="11" r="6.5" /><path d="M16 16 L21 21" /></>);
export const IconSend = (p: P) => base(p, <><path d="M4 12 L20 4 L14 20 L11 13 Z" /><path d="M11 13 L20 4" opacity="0.6" /></>);
export const IconCopy = (p: P) => base(p, <><rect x="8" y="8" width="12" height="12" rx="2.4" /><path d="M16 4 H6 a2 2 0 0 0-2 2 v10" opacity="0.6" /></>);
export const IconCheck = (p: P) => base(p, <path d="M4.5 12.5 L10 18 L19.5 6.5" />);
export const IconExternal = (p: P) => base(p, <><path d="M9 5 H6 a2 2 0 0 0-2 2 v11 a2 2 0 0 0 2 2 h11 a2 2 0 0 0 2-2 v-3" opacity="0.6" /><path d="M13 4 h7 v7" /><path d="M20 4 L11 13" /></>);
export const IconRefresh = (p: P) =>
  base(p, <g className="i-refresh"><path d="M20 12 a8 8 0 1 1-2.34-5.66" /><path d="M20 3 v4 h-4" /></g>);
export const IconPlus = (p: P) => base(p, <path d="M12 5 v14 M5 12 h14" />);
export const IconX = (p: P) => base(p, <path d="M6 6 L18 18 M18 6 L6 18" />);
export const IconTrophy = (p: P) =>
  base(p, <>
    <path d="M8 4 h8 v5 a4 4 0 0 1-8 0 Z" />
    <path d="M8 5 H4.5 a3.5 3.5 0 0 0 3.6 3.6 M16 5 h3.5 a3.5 3.5 0 0 1-3.6 3.6" opacity="0.6" />
    <path d="M12 13 v3 M8.5 20 h7 M10 16 h4 v4 h-4 Z" opacity="0.8" />
    <path d="M10.2 6.5 h3.6" className="i-shimmer" opacity="0.9" />
  </>);
export const IconFlame = (p: P) =>
  base(p, <path className="i-flicker" d="M12 3 c1 3-4 5-4 10 a4 4 0 0 0 8 0 c0-2-1-3.5-2-4.5 c0 1.5-1 2-1.6 2 C13.4 8 14 5.5 12 3 Z" />);
export const IconGlobe = (p: P) =>
  base(p, <>
    <circle cx="12" cy="12" r="8.5" />
    <g className="i-spin-slow" opacity="0.6">
      <ellipse cx="12" cy="12" rx="4" ry="8.5" />
    </g>
    <path d="M3.5 12 h17 M5 7.5 h14 M5 16.5 h14" opacity="0.45" />
  </>);
export const IconLock = (p: P) => base(p, <><rect x="5" y="10" width="14" height="10" rx="2.4" /><path d="M8 10 V7 a4 4 0 0 1 8 0 v3" /><circle cx="12" cy="15" r="1.4" fill="currentColor" stroke="none" className="i-shimmer" /></>);
export const IconEye = (p: P) => base(p, <><path d="M2.5 12 C5 7 8.5 5 12 5 s7 2 9.5 7 c-2.5 5-6 7-9.5 7 s-7-2-9.5-7 Z" /><circle cx="12" cy="12" r="2.6" className="i-shimmer" /></>);
export const IconSignal = (p: P) =>
  base(p, <>
    <path d="M5 19 v-4" className="i-eq" strokeWidth="2.4" />
    <path d="M10 19 v-8" className="i-eq d2" strokeWidth="2.4" />
    <path d="M15 19 v-11" className="i-eq d3" strokeWidth="2.4" />
    <path d="M20 19 v-14" className="i-eq" strokeWidth="2.4" />
  </>);
export const IconArrowUR = (p: P) => base(p, <><path d="M7 17 L17 7" /><path d="M9 7 h8 v8" /></>);
export const IconHeart = (p: P & { filled?: boolean }) => {
  const { filled, ...rest } = p;
  return base(rest, <path d="M12 20 C6 16 3.5 12.5 3.5 9.3 A4.3 4.3 0 0 1 12 7 a4.3 4.3 0 0 1 8.5 2.3 C20.5 12.5 18 16 12 20 Z" fill={filled ? "currentColor" : "none"} />);
};
export const IconComment = (p: P) => base(p, <><path d="M4 6 a2 2 0 0 1 2-2 h12 a2 2 0 0 1 2 2 v8 a2 2 0 0 1-2 2 H9 l-5 4 Z" /><path d="M8 9 h8 M8 12 h5" opacity="0.6" /></>);
export const IconShare = (p: P) => base(p, <><circle cx="6" cy="12" r="2.4" /><circle cx="17" cy="5.5" r="2.4" /><circle cx="17" cy="18.5" r="2.4" /><path d="M8.2 10.8 L14.8 6.7 M8.2 13.2 L14.8 17.3" opacity="0.6" /></>);
export const IconBookmark = (p: P & { filled?: boolean }) => {
  const { filled, ...rest } = p;
  return base(rest, <path d="M7 4 h10 a1 1 0 0 1 1 1 v15 l-6-4 -6 4 V5 a1 1 0 0 1 1-1 Z" fill={filled ? "currentColor" : "none"} />);
};
export const IconUsers = (p: P) =>
  base(p, <>
    <circle cx="9" cy="8.5" r="3.2" />
    <path d="M3.5 19 a5.5 5.5 0 0 1 11 0" />
    <circle cx="16.5" cy="9.5" r="2.6" opacity="0.55" />
    <path d="M15.4 14.6 a5 5 0 0 1 5.1 4.4" opacity="0.55" />
    <circle cx="9" cy="8.5" r="4.6" className="i-ping" opacity="0.3" />
  </>);
export const IconCode = (p: P) => base(p, <><path d="M8 7 L3.5 12 L8 17" /><path d="M16 7 L20.5 12 L16 17" /><path d="M13.4 5 L10.6 19" className="i-dash" opacity="0.7" /></>);
export const IconTrace = (p: P) =>
  base(p, <>
    <path d="M4 18 C8 18 8 6 12 6 s4 12 8 12" strokeDasharray="3 3" className="i-dash" />
    <circle cx="4" cy="18" r="1.8" fill="currentColor" stroke="none" />
    <circle cx="20" cy="18" r="1.8" fill="currentColor" stroke="none" className="i-shimmer" />
  </>);
export const IconLogout = (p: P) => base(p, <><path d="M14 4 H6 a2 2 0 0 0-2 2 v12 a2 2 0 0 0 2 2 h8" opacity="0.6" /><path d="M10 12 h10 M16 8 l4 4 -4 4" /></>);
export const IconVolume = (p: P & { muted?: boolean }) => {
  const { muted, ...rest } = p;
  return base(rest, <>
    <path d="M4 10 v4 h3 l4 4 V6 L7 10 Z" fill="currentColor" stroke="none" opacity="0.9" />
    {muted ? <path d="M15 9.5 L20 14.5 M20 9.5 L15 14.5" /> : <><path d="M14.5 9 a4.5 4.5 0 0 1 0 6" className="i-shimmer" /><path d="M17 6.8 a8 8 0 0 1 0 10.4" className="i-shimmer d2" opacity="0.6" /></>}
  </>);
};
export const IconVideoCam = (p: P) =>
  base(p, <>
    <rect x="3" y="7" width="12" height="10" rx="2.4" />
    <path d="M15 11 L21 7.5 v9 L15 13" />
    <circle cx="7" cy="12" r="1.2" fill="currentColor" stroke="none" className="i-blink" />
  </>);
export const IconClock = (p: P) => base(p, <><circle cx="12" cy="12" r="8.5" /><path d="M12 7 v5 l3.4 2" /></>);
export const IconMinus = (p: P) => base(p, <path d="M6 12 h12" />);