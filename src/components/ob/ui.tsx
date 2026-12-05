import { useEffect, useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, Copy, X } from "lucide-react";
import { cn } from "@/lib/cn";

/* ───────────────────────────── Button ───────────────────────────── */

type ButtonVariant = "primary" | "secondary" | "ghost" | "soft" | "danger";
type ButtonSize = "sm" | "md" | "lg";

const VARIANTS: Record<ButtonVariant, string> = {
  primary:
    "bg-brand text-white shadow-[0_10px_30px_-10px_rgba(59,130,246,0.75),inset_0_1px_0_rgba(255,255,255,0.3)] hover:brightness-110 active:brightness-95",
  secondary:
    "bg-ink-700/80 text-slate-100 ring-1 ring-white/10 hover:bg-ink-600/80 hover:ring-white/15",
  ghost: "text-slate-300 hover:text-white hover:bg-white/5",
  soft: "bg-brand-soft text-cyan-100 ring-1 ring-cyan-300/25 hover:ring-cyan-300/45",
  danger: "bg-rose-500/12 text-rose-200 ring-1 ring-rose-400/30 hover:bg-rose-500/20",
};

const SIZES: Record<ButtonSize, string> = {
  sm: "h-8 px-3 text-[12.5px] rounded-lg gap-1.5",
  md: "h-10 px-4 text-[13.5px] rounded-xl gap-2",
  lg: "h-12 px-5 text-[14.5px] rounded-2xl gap-2",
};

export function Button({
  variant = "secondary",
  size = "md",
  className,
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant; size?: ButtonSize }) {
  return (
    <button
      className={cn(
        "inline-flex items-center justify-center font-semibold transition-all duration-150 cursor-pointer select-none",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/70 focus-visible:ring-offset-2 focus-visible:ring-offset-ink-950",
        "disabled:opacity-45 disabled:pointer-events-none",
        VARIANTS[variant],
        SIZES[size],
        className
      )}
      {...props}
    >
      {children}
    </button>
  );
}

/* ───────────────────────────── Chip ───────────────────────────── */

type Tone = "neutral" | "cyan" | "blue" | "violet" | "emerald" | "amber" | "rose" | "gold";

const TONES: Record<Tone, string> = {
  neutral: "bg-white/[0.05] text-slate-300 ring-white/10",
  cyan: "bg-cyan-400/12 text-cyan-200 ring-cyan-300/30",
  blue: "bg-blue-500/14 text-blue-200 ring-blue-400/30",
  violet: "bg-violet-500/14 text-violet-200 ring-violet-400/30",
  emerald: "bg-emerald-400/12 text-emerald-200 ring-emerald-400/30",
  amber: "bg-amber-400/12 text-amber-200 ring-amber-400/30",
  rose: "bg-rose-500/12 text-rose-200 ring-rose-400/30",
  gold: "bg-amber-400/14 text-amber-200 ring-amber-300/40",
};

export function Chip({
  tone = "neutral",
  className,
  children,
}: {
  tone?: Tone;
  className?: string;
  children: ReactNode;
}) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold tracking-wide ring-1 ring-inset",
        TONES[tone],
        className
      )}
    >
      {children}
    </span>
  );
}

/* ───────────────────────────── Segmented ───────────────────────────── */

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  size = "md",
  className,
}: {
  options: { value: T; label: ReactNode; badge?: ReactNode }[];
  value: T;
  onChange: (value: T) => void;
  size?: "sm" | "md";
  className?: string;
}) {
  return (
    <div
      className={cn(
        "inline-flex items-center gap-1 rounded-xl bg-ink-800/90 p-1 ring-1 ring-white/8",
        className
      )}
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            onClick={() => onChange(opt.value)}
            className={cn(
              "relative inline-flex items-center gap-1.5 rounded-lg font-semibold transition-colors cursor-pointer",
              size === "sm" ? "h-7 px-2.5 text-[12px]" : "h-9 px-3.5 text-[13px]",
              active ? "text-white" : "text-slate-400 hover:text-slate-200"
            )}
          >
            {active && (
              <motion.span
                layoutId={`seg-${options.map((o) => o.value).join("-")}`}
                transition={{ type: "spring", stiffness: 420, damping: 34 }}
                className="absolute inset-0 rounded-lg bg-gradient-to-b from-white/14 to-white/6 ring-1 ring-white/14 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]"
              />
            )}
            <span className="relative z-10 inline-flex items-center gap-1.5">
              {opt.label}
              {opt.badge}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/* ───────────────────────────── Probability bar ───────────────────────────── */

export function ProbBar({
  home,
  draw,
  away,
  homeLabel,
  awayLabel,
  compact = false,
}: {
  home: number;
  draw: number;
  away: number;
  homeLabel?: string;
  awayLabel?: string;
  compact?: boolean;
}) {
  const total = home + draw + away || 1;
  const segments = [
    { key: "home", value: (home / total) * 100, color: "from-cyan-400 to-sky-500", text: "text-cyan-200", label: homeLabel ?? "Home" },
    { key: "draw", value: (draw / total) * 100, color: "from-slate-400/70 to-slate-500/70", text: "text-slate-300", label: "Draw" },
    { key: "away", value: (away / total) * 100, color: "from-violet-400 to-fuchsia-500", text: "text-violet-200", label: awayLabel ?? "Away" },
  ];
  return (
    <div className="w-full">
      <div className="flex h-2 w-full overflow-hidden rounded-full bg-ink-800 ring-1 ring-white/6">
        {segments.map((s) => (
          <motion.div
            key={s.key}
            initial={{ width: 0 }}
            animate={{ width: `${s.value}%` }}
            transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
            className={cn("h-full bg-gradient-to-r", s.color, s.key !== "away" && "border-r border-ink-950/60")}
          />
        ))}
      </div>
      {!compact && (
        <div className="mt-1.5 flex items-center justify-between text-[11px] font-semibold">
          {segments.map((s) => (
            <span key={s.key} className={cn("num", s.text)}>
              {s.label} {Math.round(s.value)}%
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

/* ───────────────────────────── Confidence ring ───────────────────────────── */

export function ConfidenceRing({
  value,
  size = 64,
  label,
  tone = "cyan",
}: {
  value: number;
  size?: number;
  label?: string;
  tone?: "cyan" | "emerald" | "violet" | "amber";
}) {
  const stroke = Math.max(4, size * 0.085);
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const offset = c - (Math.min(100, Math.max(0, value)) / 100) * c;
  const stops: Record<string, [string, string]> = {
    cyan: ["#67e8f9", "var(--sf-accent)"],
    emerald: ["#6ee7b7", "#10b981"],
    violet: ["var(--sf-accent)", "#a855f7"],
    amber: ["#fde68a", "#f59e0b"],
  };
  const [a, b] = stops[tone];
  const id = `ring-${tone}-${size}`;
  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={a} />
            <stop offset="100%" stopColor={b} />
          </linearGradient>
        </defs>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth={stroke} />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={`url(#${id})`}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          initial={{ strokeDashoffset: c }}
          animate={{ strokeDashoffset: offset }}
          transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center gap-0.5 px-1 text-center">
        <span
          className="num font-display font-bold text-white leading-none"
          style={{ fontSize: size * (label ? 0.26 : 0.3) }}
        >
          {Math.round(value)}
        </span>
        {label && (
          <span
            className="max-w-full truncate text-[8.5px] font-semibold uppercase leading-none tracking-wide text-slate-400"
            style={{ maxWidth: size * 0.62 }}
          >
            {label}
          </span>
        )}
      </div>
    </div>
  );
}

/* ───────────────────────────── Form pills ───────────────────────────── */

export function FormPills({ form }: { form: ("W" | "D" | "L")[] }) {
  return (
    <div className="flex items-center gap-1">
      {form.map((r, i) => (
        <span
          key={i}
          className={cn(
            "inline-flex h-5 w-5 items-center justify-center rounded-md text-[10px] font-bold",
            r === "W" && "bg-emerald-400/15 text-emerald-300 ring-1 ring-emerald-400/30",
            r === "D" && "bg-slate-400/12 text-slate-300 ring-1 ring-slate-400/25",
            r === "L" && "bg-rose-500/12 text-rose-300 ring-1 ring-rose-400/30"
          )}
        >
          {r}
        </span>
      ))}
    </div>
  );
}

/* ───────────────────────────── Stat ───────────────────────────── */

export function Stat({
  label,
  value,
  hint,
  tone,
  className,
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  tone?: "cyan" | "emerald" | "amber" | "violet";
  className?: string;
}) {
  const toneText = {
    cyan: "text-cyan-200",
    emerald: "text-emerald-200",
    amber: "text-amber-200",
    violet: "text-violet-200",
  }[tone ?? "cyan"];
  return (
    <div className={cn("min-w-0", className)}>
      <div className="text-[11px] font-medium uppercase tracking-[0.08em] text-slate-400">{label}</div>
      <div className={cn("num mt-1 font-display text-xl font-bold tracking-tight", tone ? toneText : "text-white")}>{value}</div>
      {hint && <div className="mt-0.5 text-[11.5px] text-slate-400">{hint}</div>}
    </div>
  );
}

/* ───────────────────────────── Section header ───────────────────────────── */

export function SectionHeader({
  title,
  subtitle,
  action,
  className,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex items-end justify-between gap-3", className)}>
      <div className="min-w-0">
        <h2 className="font-display text-[17px] font-bold tracking-tight text-white">{title}</h2>
        {subtitle && <p className="mt-0.5 text-[12.5px] text-slate-400">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

/* ───────────────────────────── Toggle ───────────────────────────── */

export function Toggle({
  checked,
  onChange,
  label,
  hint,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  hint?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="flex w-full items-center justify-between gap-4 rounded-xl px-1 py-2 text-left transition-colors hover:bg-white/[0.02] cursor-pointer"
    >
      <span className="min-w-0">
        <span className="block text-[13.5px] font-medium text-slate-100">{label}</span>
        {hint && <span className="mt-0.5 block text-[12px] text-slate-400">{hint}</span>}
      </span>
      <span
        className={cn(
          "relative h-6 w-11 shrink-0 rounded-full transition-colors",
          checked ? "bg-gradient-to-r from-cyan-400 to-blue-500" : "bg-white/10"
        )}
      >
        <span
          className={cn(
            "absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform",
            checked ? "translate-x-5" : "translate-x-0"
          )}
        />
      </span>
    </button>
  );
}

/* ───────────────────────────── Modal ───────────────────────────── */

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  children,
  maxWidth = "max-w-lg",
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  subtitle?: ReactNode;
  children: ReactNode;
  maxWidth?: string;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-ink-950/75 backdrop-blur-sm"
          />
          <motion.div
            initial={{ opacity: 0, y: 24, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.98 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className={cn(
              "relative z-10 w-full overflow-hidden rounded-t-3xl sm:rounded-3xl panel-raised",
              maxWidth
            )}
          >
            <div className="flex items-start justify-between gap-3 border-b border-white/8 px-5 py-4">
              <div className="min-w-0">
                <h3 className="font-display text-[17px] font-bold text-white">{title}</h3>
                {subtitle && <p className="mt-0.5 text-[12.5px] text-slate-400">{subtitle}</p>}
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close"
                className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-white/6 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="max-h-[75dvh] overflow-y-auto px-5 py-4">{children}</div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

/* ───────────────────────────── Copy button ───────────────────────────── */

export function CopyButton({ value, label = "Copy", className }: { value: string; label?: string; className?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={() => {
        navigator.clipboard?.writeText(value).catch(() => {});
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1600);
      }}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[12px] font-semibold text-slate-300 ring-1 ring-white/10 transition-colors hover:bg-white/6 hover:text-white cursor-pointer",
        className
      )}
    >
      {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
      {copied ? "Copied" : label}
    </button>
  );
}

/* ───────────────────────────── Empty state ───────────────────────────── */

export function EmptyState({
  icon,
  title,
  body,
  action,
}: {
  icon: ReactNode;
  title: string;
  body: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-white/12 bg-white/[0.015] px-6 py-12 text-center">
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-soft text-cyan-200 ring-1 ring-cyan-300/25">
        {icon}
      </div>
      <h3 className="font-display text-[15px] font-bold text-white">{title}</h3>
      <p className="mt-1 max-w-sm text-[13px] text-slate-400">{body}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
