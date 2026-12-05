"use client";

import React from "react";
import { Bot, ChevronRight, MessageSquare, Search, Users, X } from "lucide-react";
import type { ChatConversation, ChatMessage } from "./ChatView";
import { TelegramCard } from "./TelegramCard";

/**
 * The inbox.
 *
 * Entering Chat lands here — never inside somebody else's conversation. The
 * order is fixed and predictable:
 *
 *   1. search, with the way out on the right of it,
 *   2. Sportykit AI, pinned above everything and always in the same place,
 *   3. communities, running left to right from the most recent,
 *   4. people you have actually talked to, newest first.
 *
 * The search box and the AI row stick to the top; only the lists scroll.
 */

export function ChatInbox({
  conversations,
  messages,
  search,
  onSearch,
  onOpenConversation,
  onOpenAI,
  onExit,
  unreadTotal,
}: {
  conversations: ChatConversation[];
  messages: ChatMessage[];
  search: string;
  onSearch: (value: string) => void;
  onOpenConversation: (id: string) => void;
  onOpenAI: () => void;
  onExit: () => void;
  unreadTotal: number;
}) {
  const isCommunity = (c: ChatConversation) =>
    c.avatarInitials === "S" || /room|channel|lounge|community|official/i.test(c.roleTag);

  const query = search.trim().toLowerCase();
  const matches = (c: ChatConversation) =>
    !query ||
    c.name.toLowerCase().includes(query) ||
    c.handle.toLowerCase().includes(query) ||
    c.roleTag.toLowerCase().includes(query);

  const lastOf = (id: string) => {
    const rows = messages.filter((m) => m.conversationId === id);
    return rows[rows.length - 1];
  };

  /** Most recent first — communities are ordered by their last message like any messenger. */
  const recency = (c: ChatConversation) => {
    const last = lastOf(c.id);
    return last?.id ?? c.unreadCount * -1;
  };

  const communes = conversations.filter((c) => isCommunity(c) && matches(c));
  const people = conversations
    .filter((c) => !isCommunity(c) && matches(c))
    .sort((a, b) => (b.unreadCount - a.unreadCount) || (recency(b) - recency(a)));

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* -------------------------- Pinned: search + AI -------------------------- */}
      <div className="sticky top-0 z-20 shrink-0 border-b border-white/6 bg-[var(--sf-shell)]/95 px-3 pb-2 pt-2 backdrop-blur-xl">
        <div className="flex items-center gap-2">
          <label className="flex flex-1 items-center gap-2 rounded-xl border border-white/10 bg-[var(--sf-panel)] px-3 py-2">
            <Search className="h-4 w-4 shrink-0 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => onSearch(e.target.value)}
              placeholder="Search people and communities"
              aria-label="Search people and communities"
              className="w-full bg-transparent text-[12px] text-white placeholder:text-slate-500 focus:outline-none"
            />
          </label>
          <button
            type="button"
            onClick={onExit}
            aria-label="Leave chat and go back to Sportykit"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/12 bg-[var(--sf-panel)] text-slate-300 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Sportykit AI — fixed, never buried under the lists. */}
        <button
          type="button"
          onClick={onOpenAI}
          className="mt-2 flex w-full items-center gap-2.5 rounded-xl border border-cyan-400/30 bg-gradient-to-r from-cyan-500/12 via-blue-600/10 to-indigo-600/12 px-3 py-2 text-left cursor-pointer"
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-cyan-400 via-blue-500 to-indigo-600 text-white">
            <Bot className="h-4 w-4" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-1.5 text-[12.5px] font-extrabold text-white">
              Sportykit AI
              <span className="rounded-full bg-emerald-500/15 px-1.5 py-0.5 text-[8.5px] font-bold text-emerald-300">
                always on
              </span>
            </span>
            <span className="block truncate text-[10px] text-slate-400">
              Ask about today&apos;s board, or ask for a code
            </span>
          </span>
          <ChevronRight className="h-4 w-4 shrink-0 text-cyan-300" />
        </button>
      </div>

      {/* -------------------------------- Scrolling ------------------------------- */}
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-4">
        {/* Communities — recent on the left, older as you scroll right. */}
        <section className="px-3 pt-3">
          <div className="mb-1.5 flex items-center gap-1.5">
            <h2 className="font-mono text-[9.5px] uppercase tracking-[0.14em] text-[var(--sf-quiet)]">Communities</h2>
            <span className="font-mono text-[9.5px] text-[var(--sf-quiet)]">{communes.length}</span>
          </div>

          {communes.length === 0 ? (
            <p className="rounded-xl border border-white/10 bg-[var(--sf-panel)] px-3 py-2.5 text-[11px] text-slate-500">
              No community matches “{search}”.
            </p>
          ) : (
            <div className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {communes.map((c) => {
                const last = lastOf(c.id);
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => onOpenConversation(c.id)}
                    className="flex w-[150px] shrink-0 flex-col gap-1 rounded-lg border border-[var(--sf-line)] p-2.5 text-left transition-colors hover:border-[var(--sf-line2)] cursor-pointer"
                  >
                    <span className="flex items-center gap-1.5">
                      <span
                        className="flex h-6 w-6 items-center justify-center rounded-full border border-[var(--sf-line)] bg-[var(--sf-field)] text-[9px] font-semibold text-[var(--sf-body)]"
                      >
                        {c.avatarInitials}
                      </span>
                      {c.unreadCount > 0 && (
                        <span className="rounded-full bg-[var(--sf-accent)] px-1.5 font-mono text-[8.5px] font-semibold text-[var(--sf-on-accent)]">
                          {c.unreadCount} new
                        </span>
                      )}
                    </span>
                    <span className="line-clamp-2 text-[11.5px] font-medium leading-snug text-[var(--sf-ink)]">
                      {c.name}
                    </span>
                    <span className="truncate text-[9.5px] text-[var(--sf-quiet)]">
                      {last ? last.content : c.roleTag}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* The people you have actually talked to. */}
        <section className="px-3 pt-4">
          <div className="mb-1.5 flex items-center gap-1.5">
            <h2 className="font-mono text-[9.5px] uppercase tracking-[0.14em] text-[var(--sf-quiet)]">People</h2>
            {unreadTotal > 0 && (
              <span className="rounded-full bg-[var(--sf-accent)] px-1.5 font-mono text-[8.5px] font-semibold text-[var(--sf-on-accent)]">
                {unreadTotal}
              </span>
            )}
          </div>

          <div className="divide-y divide-[var(--sf-line)] border-y border-[var(--sf-line)]">
            {people.length === 0 && (
              <p className="rounded-xl border border-white/10 bg-[var(--sf-panel)] px-3 py-2.5 text-[11px] text-slate-500">
                No conversations yet. People you chat with appear here, newest first.
              </p>
            )}
            {people.map((c) => {
              const last = lastOf(c.id);
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => onOpenConversation(c.id)}
                  className="flex w-full items-center gap-3 px-1 py-2.5 text-left transition-colors hover:bg-[var(--sf-raise)] cursor-pointer"
                >
                  <span className="relative shrink-0">
                    <span
                      className="flex h-9 w-9 items-center justify-center rounded-full border border-[var(--sf-line)] bg-[var(--sf-field)] text-[10.5px] font-semibold text-[var(--sf-body)]"
                    >
                      {c.avatarInitials}
                    </span>
                    <span
                      className={`absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-[var(--sf-shell)] ${
                        c.isOnline ? "bg-[var(--sf-ok)]" : "bg-[var(--sf-line2)]"
                      }`}
                    />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline gap-1.5">
                      <span className="truncate text-[12.5px] font-semibold text-[var(--sf-ink)]">{c.name}</span>
                      <span className="shrink-0 text-[9.5px] text-[var(--sf-quiet)]">{c.handle}</span>
                    </span>
                    <span className="mt-0.5 block truncate text-[10.5px] text-[var(--sf-muted)]">
                      {last ? `${last.senderType === "user" ? "You: " : ""}${last.content}` : c.roleTag}
                    </span>
                  </span>
                  <span className="flex shrink-0 flex-col items-end gap-1">
                    <span className="font-mono text-[9px] text-[var(--sf-quiet)]">{last?.timestampLabel ?? ""}</span>
                    {c.unreadCount > 0 ? (
                      <span className="rounded-full bg-[var(--sf-accent)] px-1.5 font-mono text-[9px] font-semibold text-[var(--sf-on-accent)]">
                        {c.unreadCount}
                      </span>
                    ) : (
                      <ChevronRight className="h-3.5 w-3.5 text-[var(--sf-quiet)]" />
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* One line, at the bottom, for the channel. */}
        <div className="px-3 pt-3">
          <TelegramCard />
        </div>
      </div>
    </div>
  );
}
