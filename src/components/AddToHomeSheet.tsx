"use client";

/**
 * "Add to Home Screen" — the iPhone install.
 *
 * iOS has no install prompt and no APK, so the honest thing is to show the two
 * taps Apple requires, in Apple's own words. This replaced a sheet that said
 * "Install Sportykit on iPhone" while its steps pointed at a Share button the
 * person could not see yet, and it replaces a browser menu the phone does not
 * have. Chrome and Firefox on iOS cannot add a real web app, so those get told
 * to switch to Safari instead of hunting for a menu that will not work.
 *
 * Colours come from the app's tokens: the old sheet hardcoded white text on a
 * themed panel, which is unreadable the moment the app is in light mode.
 */

import React, { useState } from "react";
import { Check, Copy, Share, X } from "lucide-react";
import { CANONICAL_HOST, IOS_STEPS, iosBrowser } from "@/lib/download-app";

const BROWSER_LABEL: Record<string, string> = {
  chrome: "Chrome",
  firefox: "Firefox",
  edge: "Edge",
  other: "this browser",
};

export function AddToHomeSheet({
  open,
  onClose,
  url,
}: {
  open: boolean;
  onClose: () => void;
  /** Canonical address to type into Safari if they are in another browser. */
  url?: string;
}) {
  const [copied, setCopied] = useState(false);
  if (!open) return null;

  const browser = iosBrowser();
  const inSafari = browser === "safari";
  const address = url ?? CANONICAL_HOST;

  async function copy() {
    try {
      await navigator.clipboard.writeText(`https://${address.replace(/^https?:\/\//, "")}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* clipboard blocked — the address is on screen anyway */
    }
  }

  return (
    <div
      className="fixed inset-0 z-[95] flex items-end justify-center bg-black/55 px-3 pb-3 backdrop-blur-sm sm:items-center sm:pb-0"
      role="dialog"
      aria-modal="true"
      aria-labelledby="a2hs-title"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-sm overflow-hidden rounded-3xl border border-[var(--sf-line)] bg-[var(--sf-panel)] p-5 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-[var(--sf-accent-wash)]">
            <Share className="h-5 w-5 text-[var(--sf-accent)]" aria-hidden />
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="-mr-1 -mt-1 grid h-8 w-8 place-items-center rounded-full text-[var(--sf-quiet)] hover:text-[var(--sf-ink)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <h2 id="a2hs-title" className="mt-3 text-[19px] font-extrabold leading-tight text-[var(--sf-ink)]">
          Put Sportykit on your Home Screen
        </h2>
        <p className="mt-1.5 text-[12.5px] leading-relaxed text-[var(--sf-quiet)]">
          iPhones do not download app files. The home-screen install gives you the same thing: Sportykit opens
          full-screen, with its own icon, and no address bar.
        </p>

        {inSafari ? (
          <ol className="mt-4 space-y-2.5">
            {IOS_STEPS.map((step, index) => (
              <li key={step} className="flex items-start gap-2.5">
                <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-[var(--sf-accent-wash)] text-[10.5px] font-bold text-[var(--sf-accent)]">
                  {index + 1}
                </span>
                <span className="text-[12.5px] leading-snug text-[var(--sf-ink)]">{step}</span>
              </li>
            ))}
          </ol>
        ) : (
          <div className="mt-4 rounded-2xl border border-[var(--sf-line)] bg-[var(--sf-raise)] p-3.5">
            <p className="text-[12.5px] leading-snug text-[var(--sf-ink)]">
              You are in {BROWSER_LABEL[browser] ?? BROWSER_LABEL.other}. Only Safari can add a web app on iOS —
              {" "}
              {BROWSER_LABEL[browser] ?? "It"} would only save a bookmark.
            </p>
            <p className="mt-2 text-[11.5px] leading-snug text-[var(--sf-quiet)]">
              Copy the address, open it in Safari, then Share → Add to Home Screen.
            </p>
            <div className="mt-2.5 flex items-center gap-2">
              <code className="flex-1 truncate rounded-xl bg-[var(--sf-panel)] px-2.5 py-1.5 text-[11.5px] text-[var(--sf-ink)]">
                {address}
              </code>
              <button
                type="button"
                onClick={copy}
                className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-[var(--sf-accent-wash)] text-[var(--sf-accent)] cursor-pointer"
                aria-label="Copy address"
              >
                {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              </button>
            </div>
          </div>
        )}

        <button
          type="button"
          onClick={onClose}
          className="scraypr-btn-gradient mt-4 grid h-11 w-full place-items-center rounded-xl text-[13px] font-bold cursor-pointer"
        >
          Got it
        </button>
        <p className="mt-2 text-center text-[10.5px] leading-snug text-[var(--sf-quiet)]">
          Stuck? Write to support@rielincos.com and we will walk you through it.
        </p>
      </div>
    </div>
  );
}
