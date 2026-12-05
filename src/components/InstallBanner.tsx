"use client";

import { useEffect, useState } from "react";
import { Smartphone, X } from "lucide-react";
import { APP_VERSION } from "@/lib/version";
import { installCopy, installTarget } from "@/lib/download-app";

const DISMISS_KEY = "sportykit.installBanner.v1";

/**
 * A slim, dismissible strip that says the app can live on the home screen.
 *
 * The install used to live only inside Account → and again in Settings, so a
 * person could use Sportykit for a week and never learn there was an app. This
 * is the one line that makes it unmissable without a modal in the way: it sits
 * under the header on every screen, it can be dismissed for good, and it never
 * appears once you are already running the installed app.
 *
 * On an iPhone the strip no longer links to /download — that handed a phone a
 * 200 KB file it has nothing to do with. It opens the Add to Home Screen steps.
 */
export function InstallBanner({ onInstall }: { onInstall?: () => void }) {
  const [show, setShow] = useState(false);
  const [copy, setCopy] = useState(installCopy());
  // The version number belongs to the APK. On an iPhone there is no APK, and
  // "v2.5.1" only crowds the line until it truncates.
  const [showVersion, setShowVersion] = useState(true);

  useEffect(() => {
    try {
      if (window.localStorage.getItem(DISMISS_KEY) === "1") return;
    } catch {
      /* private mode — just show it */
    }
    if (installTarget() === "installed") return;
    setCopy(installCopy());
    setShowVersion(installTarget() !== "ios");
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
      <p className="flex-1 min-w-0 text-[11.5px] text-[var(--sf-quiet)] truncate">
        <span className="font-bold text-[var(--sf-ink)]">{copy.headline}</span>
        {showVersion && <span className="text-[var(--sf-quiet)]"> · v{APP_VERSION}</span>}
      </p>
      <button
        type="button"
        onClick={() => onInstall?.()}
        className="shrink-0 rounded-full px-3 py-1 text-[11px] font-bold text-[var(--sf-on-accent)] bg-[var(--sf-accent)] cursor-pointer"
      >
        {copy.cta}
      </button>
      <button
        type="button"
        onClick={dismiss}
        aria-label="Dismiss install banner"
        className="shrink-0 grid place-items-center w-6 h-6 rounded-full text-[var(--sf-quiet)] hover:text-[var(--sf-ink)] cursor-pointer"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}
