"use client";

/**
 * The support card.
 *
 * Shown once, right after someone creates an account: Sportykit is free, so the
 * only thing we ever ask for is a voluntary contribution. Bank / crypto details
 * are whatever the admin console has saved — the card shows nothing it cannot
 * actually fulfil, and a "Skip" leaves the account untouched.
 */

import React, { useCallback, useEffect, useState } from "react";
import { Check, Copy, CreditCard, Landmark, Loader2, Wallet, X } from "lucide-react";

type SupportField = { label: string; value: string };
type SupportChannel = {
  key: string;
  kind: "bank" | "crypto" | "link";
  title: string;
  note: string;
  fields: SupportField[];
  url: string;
};
type SupportPayload = {
  heading: string;
  message: string;
  thanks: string;
  companyName: string;
  companyUrl: string;
  channels: SupportChannel[];
  ready: boolean;
};

const CHANNEL_ICON = {
  bank: Landmark,
  crypto: Wallet,
  link: CreditCard,
} as const;

function CopyRow({ label, value }: SupportField) {
  const [copied, setCopied] = useState(false);
  const copy = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      /* Clipboard blocked — the value is on screen and selectable anyway. */
    }
  }, [value]);

  return (
    <div className="flex items-center gap-2 py-1.5">
      <div className="min-w-0 flex-1">
        <div className="text-[10px] font-bold uppercase tracking-wide text-[var(--sf-quiet)]">{label}</div>
        <div className="truncate font-mono text-[12.5px] font-semibold text-[var(--sf-ink)]">{value}</div>
      </div>
      <button
        type="button"
        onClick={() => void copy()}
        aria-label={`Copy ${label}`}
        className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-[var(--sf-line)] bg-[var(--sf-raise)] text-[var(--sf-quiet)] cursor-pointer hover:text-[var(--sf-ink)]"
      >
        {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
      </button>
    </div>
  );
}

export function SupportPopup({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
  showToast?: (message: string) => void;
}) {
  const [data, setData] = useState<SupportPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [showDetails, setShowDetails] = useState(false);

  useEffect(() => {
    if (!open) return;
    setLoading(true);
    setShowDetails(false);
    fetch("/api/support", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        if (d?.status === "ok" && d.support) setData(d.support as SupportPayload);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const channels = data?.channels ?? [];
  const ready = Boolean(data?.ready);
  const company = data?.companyName ?? "RielOS";
  const companyUrl = data?.companyUrl ?? "https://rielincos.com";

  return (
    <div className="fixed inset-0 z-[90] flex items-end justify-center bg-black/55 px-3 pb-3 backdrop-blur-sm sm:items-center sm:pb-0">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="support-title"
        className="w-full max-w-md overflow-hidden rounded-3xl border border-[var(--sf-line)] bg-[var(--sf-panel)] shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3 px-5 pt-4">
          <span className="mt-0.5 grid h-9 w-9 place-items-center rounded-xl bg-[var(--sf-accent-wash)]">
            <img src="/sportykit-logo.svg" alt="" width={22} height={22} className="h-[22px] w-[22px]" />
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-[var(--sf-quiet)] cursor-pointer hover:text-[var(--sf-ink)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[68vh] overflow-y-auto px-5 pb-1">
          <h2 id="support-title" className="mt-2 text-[19px] font-extrabold leading-tight text-[var(--sf-ink)]">
            {data?.heading ?? "Help us build Sportykit"}
          </h2>

          <div className="mt-2 space-y-2 text-[12.5px] leading-relaxed text-[var(--sf-quiet)]">
            {(data?.message ?? DEFAULT_MESSAGE).split("\n").filter(Boolean).map((line, i) => (
              <p key={i}>{line}</p>
            ))}
          </div>

          {showDetails && (
            <div className="mt-3 space-y-2.5">
              {loading && !data && (
                <div className="flex items-center gap-2 rounded-2xl border border-[var(--sf-line)] bg-[var(--sf-raise)] px-3 py-3 text-[12px] text-[var(--sf-quiet)]">
                  <Loader2 className="h-4 w-4 animate-spin" /> Loading payment details…
                </div>
              )}

              {channels.map((channel) => {
                const Icon = CHANNEL_ICON[channel.kind] ?? Landmark;
                return (
                  <div
                    key={channel.key}
                    className="rounded-2xl border border-[var(--sf-line)] bg-[var(--sf-raise)] px-3.5 py-3"
                  >
                    <div className="flex items-center gap-2">
                      <Icon className="h-4 w-4 shrink-0 text-[var(--sf-accent)]" />
                      <span className="text-[12.5px] font-bold text-[var(--sf-ink)]">{channel.title}</span>
                    </div>
                    {channel.note && <p className="mt-0.5 pl-6 text-[10.5px] text-[var(--sf-quiet)]">{channel.note}</p>}

                    {channel.kind === "link" && channel.url ? (
                      <a
                        href={channel.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="scraypr-btn-gradient mt-2 grid h-10 place-items-center rounded-xl text-[12.5px] font-bold"
                      >
                        Open payment page
                      </a>
                    ) : (
                      <div className="mt-1 divide-y divide-[var(--sf-line)]">
                        {channel.fields
                          .filter((f) => f.value.trim())
                          .map((f) => (
                            <CopyRow key={f.label} label={f.label} value={f.value} />
                          ))}
                      </div>
                    )}
                  </div>
                );
              })}

              {!loading && !ready && (
                <div className="rounded-2xl border border-[var(--sf-line)] bg-[var(--sf-raise)] px-3.5 py-3 text-[12px] leading-relaxed text-[var(--sf-quiet)]">
                  Payment details are being set up. In the meantime, reach {company} through{" "}
                  <a href={companyUrl} target="_blank" rel="noopener noreferrer" className="font-bold text-[var(--sf-accent)] underline">
                    {companyUrl.replace(/^https?:\/\//, "")}
                  </a>
                  .
                </div>
              )}
            </div>
          )}

          <p className="mt-3 text-[11.5px] font-semibold text-[var(--sf-ink)]">
            {data?.thanks ?? "Thank you for supporting the process."}
          </p>
        </div>

        <div className="space-y-2 px-5 pb-5 pt-3">
          {!showDetails ? (
            <>
              {ready ? (
                <button
                  type="button"
                  onClick={() => setShowDetails(true)}
                  className="scraypr-btn-gradient grid h-11 w-full place-items-center rounded-xl text-[13px] font-bold cursor-pointer"
                >
                  Donate
                </button>
              ) : (
                // Nothing to pay into yet: send people to RielOS instead of a
                // Donate button that opens an apology.
                <a
                  href={companyUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="scraypr-btn-gradient grid h-11 w-full place-items-center rounded-xl text-[13px] font-bold"
                >
                  Donate through {company}
                </a>
              )}
              <button
                type="button"
                onClick={onClose}
                className="grid h-11 w-full place-items-center rounded-xl border border-[var(--sf-line)] bg-[var(--sf-raise)] text-[13px] font-bold text-[var(--sf-ink)] cursor-pointer"
              >
                Skip
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="grid h-11 w-full place-items-center rounded-xl border border-[var(--sf-line)] bg-[var(--sf-raise)] text-[13px] font-bold text-[var(--sf-ink)] cursor-pointer"
            >
              Close
            </button>
          )}

          <a
            href={companyUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="block text-center text-[11.5px] font-semibold text-[var(--sf-quiet)] underline"
          >
            Visit {company} · {companyUrl.replace(/^https?:\/\//, "")}
          </a>
        </div>
      </div>
    </div>
  );
}

/** Rendered for the half-second before /api/support answers. */
const DEFAULT_MESSAGE =
  "We are still building this — a clearer, better way to research matches and back your read.\n" +
  "We are RielOS (rielincos.com), the founder and head company behind Sportykit and more, and we fund this work ourselves. Every donation, however small, goes straight back into the data, research and engineering that keep it moving.";
