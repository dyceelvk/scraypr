"use client";

/**
 * The Cloudflare Turnstile widget.
 *
 * Rendered explicitly so it can sit inside our own card instead of pushing the
 * layout around, and so a failed challenge can be reset without reloading the
 * form. If no site key is configured the component renders nothing and the app
 * behaves exactly as before — the server decides whether a token is required.
 */

import React, { useEffect, useRef, useState } from "react";

type TurnstileApi = {
  render: (
    el: HTMLElement,
    opts: {
      sitekey: string;
      theme?: "light" | "dark" | "auto";
      size?: "normal" | "compact" | "flexible";
      callback?: (token: string) => void;
      "error-callback"?: () => void;
      "expired-callback"?: () => void;
    }
  ) => string;
  reset: (id?: string) => void;
  remove: (id: string) => void;
};

declare global {
  interface Window {
    turnstile?: TurnstileApi;
    __turnstileLoading?: Promise<void>;
  }
}

const SRC = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

/** Public site key. Empty string = widget off, and the server decides. */
export const TURNSTILE_SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? "";

function loadScript(): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  if (window.turnstile) return Promise.resolve();
  if (window.__turnstileLoading) return window.__turnstileLoading;
  window.__turnstileLoading = new Promise<void>((resolve, reject) => {
    const el = document.createElement("script");
    el.src = SRC;
    el.async = true;
    el.defer = true;
    el.onload = () => resolve();
    el.onerror = () => reject(new Error("turnstile script blocked"));
    document.head.appendChild(el);
  });
  return window.__turnstileLoading;
}

export type TurnstileStatus = "idle" | "ready" | "solved" | "failed";

export function Turnstile({
  siteKey,
  theme,
  onToken,
  onStatus,
}: {
  siteKey: string;
  theme?: "light" | "dark" | "auto";
  onToken: (token: string | null) => void;
  /** Lets the form hold its submit button until the browser has been checked. */
  onStatus?: (status: TurnstileStatus) => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const widgetId = useRef<string | null>(null);
  const [failed, setFailed] = useState(false);
  // Follow the app's own theme so the widget is not a dark slab on a light card.
  const [resolvedTheme, setResolvedTheme] = useState<"light" | "dark">("dark");

  useEffect(() => {
    const stored = typeof document !== "undefined" ? document.documentElement.dataset.theme : undefined;
    setResolvedTheme(stored === "light" ? "light" : "dark");
  }, [theme, siteKey]);

  useEffect(() => {
    if (!siteKey) return onStatus?.("idle");
    let cancelled = false;
    onStatus?.("ready");

    loadScript()
      .then(() => {
        if (cancelled || !host.current || !window.turnstile) return;
        widgetId.current = window.turnstile.render(host.current, {
          sitekey: siteKey,
          theme: theme ?? resolvedTheme,
          size: "flexible",
          callback: (token) => {
            onToken(token);
            onStatus?.("solved");
          },
          "expired-callback": () => {
            onToken(null);
            onStatus?.("ready");
          },
          "error-callback": () => {
            onToken(null);
            setFailed(true);
            onStatus?.("failed");
          },
        });
      })
      .catch(() => {
        if (cancelled) return;
        setFailed(true);
        onStatus?.("failed");
      });

    return () => {
      cancelled = true;
      if (widgetId.current && window.turnstile) {
        try {
          window.turnstile.remove(widgetId.current);
        } catch {
          /* already gone */
        }
        widgetId.current = null;
      }
    };
  }, [siteKey, theme, resolvedTheme, onToken, onStatus]);

  if (!siteKey) return null;

  return (
    <div className="mt-1">
      <div ref={host} className="min-h-[65px]" />
      {failed && (
        <p className="mt-1 text-[10.5px] leading-snug text-amber-300">
          The verification box could not load — check your connection, then reload this page.
        </p>
      )}
    </div>
  );
}
