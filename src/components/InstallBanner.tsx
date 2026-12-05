"use client";

import { useEffect, useState } from "react";
import { Smartphone, X } from "lucide-react";
import { APP_VERSION } from "@/lib/version";

const DISMISS_KEY = "sportykit.installBanner.v1";

/**
 * A slim, dismissible strip that says the phone app exists.
 *
 * The install used to live only inside Account → and again in Settings, so a
 * person could use Sportykit for a week and never learn there was an APK. This
 * is the one line that makes it unmissable without a modal in the way: it sits
 * under the header on every screen, it can be dismissed for good, and it never
 * appears once you are already running the installed app.
 */
export function InstallBanner() {
  const [show, setShow] = useState(false);

  useEffect(() => {
    try {
      if (window.localStorage.getItem(DISMISS_KEY) === "1") return;
    } catch {
      /* private mode — just show it */
    }
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    if (standalone) return;
    const timer = setTimeout(() => setShow(true), 1200);
    return () => clearTimeout(timer);
  }, []);

  if (!show) return null;

  const dismiss = () => {
    setShow(false);
    try {
      window.localStorage.setItem(DISMISS_KEY, "1");
    } catch {
      /* nothing to remember it with */
    }
  };

  return (
    <div className="flex items-center gap-2.5 px-4 py-2 border-b border-[var(--sf-line)] bg-[var(--sf-panel)]">
      <Smartphone className="w-4 h-4 shrink-0 text-[var(--sf-accent)]" />
      <p className="flex-1 min-w-0 text-[11.5px] text-slate-300 truncate">
        <span className="font-bold text-white">Sportykit on your phone</span>
        <span className="text-slate-500"> · v{APP_VERSION} APK</span>
      </p>
      <a
        href="/download"
        className="shrink-0 rounded-full px-3 py-1 text-[11px] font-bold text-[var(--sf-on-accent)] bg-[var(--sf-accent)]"
      >
        Get app
      </a>
      <button
        type="button"
        onClick={dismiss}
        aria-label="Dismiss install banner"
        className="shrink-0 grid place-items-center w-6 h-6 rounded-full text-slate-500 hover:text-white"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}
