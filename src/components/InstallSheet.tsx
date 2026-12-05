"use client";

/**
 * "Get the app" — and the app asks first.
 *
 * The old entry point guessed: an iPhone went straight to home-screen steps, an
 * Android went straight at an APK. Guessing is wrong often enough to matter — a
 * person on an iPhone may be setting up an Android phone for someone else, a
 * person on Android may have been told "add it to your home screen", and a
 * desktop visitor gets neither story. So we ask, in one tap, and then do the
 * thing that answer actually means:
 *
 *   Android → the APK
 *   iPhone  → Share → Add to Home Screen, in Apple's own words
 *   Computer → install it in this browser
 *
 * The device we can detect is only used to put "This phone" on the right card.
 */

import React, { useState } from "react";
import { Apple, Monitor, Smartphone, X } from "lucide-react";
import { IosInstallBody } from "./AddToHomeSheet";
import { apkUrl, installTarget } from "@/lib/download-app";

type Mode = "choose" | "iphone";

export function InstallSheet({
  open,
  onClose,
  onComputer,
}: {
  open: boolean;
  onClose: () => void;
  /** Desktop install lives in the shell (it may use the browser's own prompt). */
  onComputer?: () => void;
}) {
  const [mode, setMode] = useState<Mode>("choose");
  if (!open) return null;

  const device = installTarget();
  const isIOS = device === "ios";

  function close() {
    setMode("choose");
    onClose();
  }

  function chooseAndroid() {
    // A deliberate choice, so /download must not bounce an iPhone back here.
    close();
    window.location.assign(apkUrl());
  }

  function chooseComputer() {
    close();
    onComputer?.();
  }

  return (
    <div
      className="fixed inset-0 z-[95] flex items-end justify-center bg-black/55 px-3 pb-3 backdrop-blur-sm sm:items-center sm:pb-0"
      role="dialog"
      aria-modal="true"
      aria-labelledby="install-title"
      onClick={(event) => {
        if (event.target === event.currentTarget) close();
      }}
    >
      <div className="w-full max-w-sm overflow-hidden rounded-3xl border border-[var(--sf-line)] bg-[var(--sf-panel)] p-5 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          {mode === "choose" ? (
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-[var(--sf-accent-wash)]">
              <Smartphone className="h-5 w-5 text-[var(--sf-accent)]" aria-hidden />
            </span>
          ) : (
            <span className="h-11 w-11 shrink-0" />
          )}
          <button
            type="button"
            onClick={close}
            aria-label="Close"
            className="-mr-1 -mt-1 grid h-8 w-8 place-items-center rounded-full text-[var(--sf-quiet)] hover:text-[var(--sf-ink)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {mode === "iphone" ? (
          <IosInstallBody onDone={close} />
        ) : (
          <>
            <h2 id="install-title" className="mt-3 text-[19px] font-extrabold leading-tight text-[var(--sf-ink)]">
              Which phone is it for?
            </h2>
            <p className="mt-1.5 text-[12.5px] leading-relaxed text-[var(--sf-quiet)]">
              Sportykit installs differently on each one. Pick the phone and we will do the rest.
            </p>

            <div className="mt-4 space-y-2">
              <button
                type="button"
                onClick={() => setMode("iphone")}
                className="flex w-full items-center gap-3 rounded-2xl border border-[var(--sf-line)] bg-[var(--sf-raise)] px-3.5 py-3 text-left transition-colors hover:border-[var(--sf-accent-line)] cursor-pointer"
              >
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[var(--sf-accent-wash)]">
                  <Apple className="h-4 w-4 text-[var(--sf-accent)]" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1.5">
                    <span className="text-[13px] font-bold text-[var(--sf-ink)]">iPhone</span>
                    {isIOS && (
                      <span className="rounded-full bg-[var(--sf-accent-wash)] px-1.5 py-px text-[9.5px] font-bold uppercase tracking-wide text-[var(--sf-accent)]">
                        This phone
                      </span>
                    )}
                  </span>
                  <span className="mt-0.5 block text-[11px] leading-snug text-[var(--sf-quiet)]">
                    Add to Home Screen — the two taps Safari needs
                  </span>
                </span>
              </button>

              <button
                type="button"
                onClick={chooseAndroid}
                className="flex w-full items-center gap-3 rounded-2xl border border-[var(--sf-line)] bg-[var(--sf-raise)] px-3.5 py-3 text-left transition-colors hover:border-[var(--sf-accent-line)] cursor-pointer"
              >
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[var(--sf-accent-wash)] text-[15px] font-bold text-[var(--sf-accent)]">
                  <Smartphone className="h-4 w-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1.5">
                    <span className="text-[13px] font-bold text-[var(--sf-ink)]">Android</span>
                    {device === "android" && (
                      <span className="rounded-full bg-[var(--sf-accent-wash)] px-1.5 py-px text-[9.5px] font-bold uppercase tracking-wide text-[var(--sf-accent)]">
                        This phone
                      </span>
                    )}
                  </span>
                  <span className="mt-0.5 block text-[11px] leading-snug text-[var(--sf-quiet)]">
                    Download the Sportykit APK
                  </span>
                </span>
              </button>

              <button
                type="button"
                onClick={chooseComputer}
                className="flex w-full items-center gap-3 rounded-2xl border border-[var(--sf-line)] bg-[var(--sf-raise)] px-3.5 py-3 text-left transition-colors hover:border-[var(--sf-accent-line)] cursor-pointer"
              >
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[var(--sf-accent-wash)]">
                  <Monitor className="h-4 w-4 text-[var(--sf-accent)]" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="text-[13px] font-bold text-[var(--sf-ink)]">A computer</span>
                  <span className="mt-0.5 block text-[11px] leading-snug text-[var(--sf-quiet)]">
                    Install it in this browser
                  </span>
                </span>
              </button>
            </div>

            {isIOS && (
              <p className="mt-3 rounded-xl border border-[var(--sf-line)] bg-[var(--sf-raise)] px-3 py-2 text-[10.5px] leading-snug text-[var(--sf-quiet)]">
                You are on an iPhone right now, so that APK would not install here — it is for the Android phone
                you are setting up.
              </p>
            )}
          </>
        )}
      </div>
    </div>
  );
}
