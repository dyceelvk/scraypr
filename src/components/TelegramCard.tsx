"use client";

/**
 * Telegram call-to-action.
 *
 *   variant="card"    Full card: channel button + the group row (live or "soon").
 *   variant="banner"  One compact line, for the top of a list.
 *
 * Every control here is a real link. While the group does not exist the group row
 * is plain text with a "Soon" tag — never a button that does nothing.
 */

import React from "react";
import { Clock, ExternalLink, Send, Users } from "lucide-react";
import {
  EXTERNAL_LINK_PROPS,
  TELEGRAM_CHANNEL_URL,
  TELEGRAM_GROUP_URL,
} from "@/lib/community";

export function TelegramCard({
  variant = "card",
  className = "",
}: {
  variant?: "card" | "banner";
  className?: string;
}) {
  if (variant === "banner") {
    return (
      <a
        href={TELEGRAM_CHANNEL_URL}
        {...EXTERNAL_LINK_PROPS}
        aria-label="Join the Sportykit Updates channel on Telegram"
        className={`flex items-center gap-3 rounded-2xl border border-sky-400/30 bg-[linear-gradient(110deg,var(--sf-panel)_0%,var(--sf-panel)_60%,var(--sf-panel)_100%)] px-3.5 py-2.5 transition-colors hover:border-sky-300/60 ${className}`}
      >
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-sky-500/20 text-sky-300">
          <Send className="h-4 w-4" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[12.5px] font-extrabold leading-tight text-white">
            Match updates on Telegram
          </span>
          <span className="block text-[11px] leading-snug text-slate-300/85">
            Kick-offs, goals and results, dropped in our channel.
          </span>
        </span>
        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-sky-400 px-3 py-1.5 text-[11.5px] font-extrabold text-[var(--sf-shell)]">
          Join
          <ExternalLink className="h-3 w-3" />
        </span>
      </a>
    );
  }

  return (
    <section
      aria-label="Sportykit on Telegram"
      className={`overflow-hidden rounded-3xl border border-sky-400/30 bg-[linear-gradient(135deg,var(--sf-panel)_0%,var(--sf-panel)_55%,var(--sf-panel)_100%)] ${className}`}
    >
      <div className="flex items-start gap-3.5 p-4">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-sky-500/20 text-sky-300">
          <Send className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="text-[14.5px] font-extrabold leading-tight text-white">
            Sportykit Updates
          </h3>
          <p className="mt-1 text-[12px] leading-snug text-slate-300">
            We drop match updates, kick-off reminders and results in our Telegram
            channel. Join to see them first.
          </p>
          <a
            href={TELEGRAM_CHANNEL_URL}
            {...EXTERNAL_LINK_PROPS}
            className="mt-3 inline-flex h-9 items-center justify-center gap-2 rounded-lg bg-[var(--sf-accent)] px-3.5 text-[12.5px] font-semibold text-[var(--sf-on-accent)] transition-colors hover:bg-[var(--sf-accent-2)]"
          >
            <Send className="h-4 w-4" />
            Join the channel
          </a>
        </div>
      </div>

      <div className="flex items-center gap-3 border-t border-white/10 bg-black/20 px-4 py-3">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/10 text-slate-300">
          <Users className="h-4 w-4" />
        </span>
        {TELEGRAM_GROUP_URL ? (
          <>
            <span className="min-w-0 flex-1 text-[12px] leading-snug text-slate-200">
              Talk matches with other Sportykit predictors.
            </span>
            <a
              href={TELEGRAM_GROUP_URL}
              {...EXTERNAL_LINK_PROPS}
              className="inline-flex h-9 shrink-0 items-center rounded-xl border border-sky-300/50 px-3.5 text-[12px] font-bold text-sky-200 transition-colors hover:bg-sky-400/10"
            >
              Join the group
            </a>
          </>
        ) : (
          <>
            <span className="min-w-0 flex-1 text-[12px] leading-snug text-slate-300">
              <span className="font-bold text-slate-100">Community group</span> — being
              set up, and will be linked to the channel.
            </span>
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-amber-300/40 bg-amber-400/10 px-2.5 py-1 text-[10.5px] font-extrabold uppercase tracking-wide text-amber-200">
              <Clock className="h-3 w-3" />
              Soon
            </span>
          </>
        )}
      </div>
    </section>
  );
}
