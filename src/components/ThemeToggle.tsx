"use client";

import { useCallback, useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";

/**
 * Dark and light, for the whole product.
 *
 * The theme lives on <html data-theme="…">, so every token in globals.css flips
 * at once — shell, panels, hairlines, ink, and the crimson accent (which
 * darkens in light mode so it still passes contrast on white). The choice is
 * remembered on the device; with no choice made, the device's own setting wins.
 */

const KEY = "scraypr.theme.v1";
type Theme = "dark" | "light";

function apply(theme: Theme) {
  document.documentElement.dataset.theme = theme;
  document.documentElement.classList.toggle("dark", theme === "dark");
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", theme === "dark" ? "#0E0E10" : "#F3F3F1");
}

export function useTheme() {
  const [theme, setTheme] = useState<Theme>("dark");

  useEffect(() => {
    let stored: Theme | null = null;
    try {
      stored = window.localStorage.getItem(KEY) as Theme | null;
    } catch {
      stored = null;
    }
    const system: Theme = window.matchMedia?.("(prefers-color-scheme: light)").matches ? "light" : "dark";
    const next = stored === "light" || stored === "dark" ? stored : system;
    apply(next);
    // The state write lands after the paint, never during it.
    queueMicrotask(() => setTheme(next));
  }, []);

  const set = useCallback((next: Theme) => {
    apply(next);
    setTheme(next);
    try {
      window.localStorage.setItem(KEY, next);
    } catch {
      /* private mode: the theme still flips for this session */
    }
  }, []);

  const toggle = useCallback(() => set(theme === "dark" ? "light" : "dark"), [set, theme]);

  return { theme, set, toggle };
}

/** The control: one key, in the top bar and in Settings. */
export function ThemeToggle({ compact = false }: { compact?: boolean }) {
  const { theme, toggle } = useTheme();
  const Icon = theme === "dark" ? Moon : Sun;
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
      title={theme === "dark" ? "Light mode" : "Dark mode"}
      className={
        compact
          ? "w-8 h-8 rounded-lg border border-[var(--sf-line)] bg-[var(--sf-raise)] text-[var(--sf-body)] grid place-items-center cursor-pointer"
          : "inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[var(--sf-line)] bg-[var(--sf-raise)] text-[var(--sf-body)] text-[11px] font-bold cursor-pointer"
      }
    >
      <Icon className="w-3.5 h-3.5" />
      {!compact && (theme === "dark" ? "Light" : "Dark")}
    </button>
  );
}
