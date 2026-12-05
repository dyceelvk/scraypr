"use client";

/**
 * Support (donation) settings — the operator side.
 *
 * Everything the support card shows is typed here and saved to the database, so
 * bank details can change without a deploy. A channel that is switched off, or
 * left without a value, never reaches the app.
 */

import React, { useCallback, useEffect, useState } from "react";
import { Check, CreditCard, Landmark, Loader2, Plus, RefreshCw, Trash2, Wallet } from "lucide-react";

type Kind = "bank" | "crypto" | "link";
type Field = { label: string; value: string };
type Channel = {
  key: string;
  kind: Kind;
  title: string;
  note: string;
  enabled: boolean;
  fields: Field[];
  url: string;
};
type Settings = {
  heading: string;
  message: string;
  thanks: string;
  companyName: string;
  companyUrl: string;
  channels: Channel[];
};

const ICON: Record<Kind, React.ComponentType<{ className?: string }>> = {
  bank: Landmark,
  crypto: Wallet,
  link: CreditCard,
};

const input =
  "w-full rounded-xl border border-white/10 bg-white/[0.05] px-3 py-2 text-[12.5px] text-white placeholder:text-slate-500 focus:border-cyan-400/50 focus:outline-none";

export function SupportSettingsPanel() {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/support", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok || json.status !== "ok") throw new Error(json.message ?? "Could not load the details.");
      setSettings(json.support as Settings);
      setNotice(null);
    } catch (e) {
      setNotice({ ok: false, text: e instanceof Error ? e.message : "Could not load the details." });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => void load(), 0);
    return () => clearTimeout(t);
  }, [load]);

  const patch = (part: Partial<Settings>) => setSettings((s) => (s ? { ...s, ...part } : s));

  const patchChannel = (key: string, part: Partial<Channel>) =>
    setSettings((s) =>
      s ? { ...s, channels: s.channels.map((c) => (c.key === key ? { ...c, ...part } : c)) } : s
    );

  const patchField = (key: string, index: number, part: Partial<Field>) =>
    setSettings((s) =>
      s
        ? {
            ...s,
            channels: s.channels.map((c) =>
              c.key === key ? { ...c, fields: c.fields.map((f, i) => (i === index ? { ...f, ...part } : f)) } : c
            ),
          }
        : s
    );

  const addField = (key: string) =>
    setSettings((s) =>
      s ? { ...s, channels: s.channels.map((c) => (c.key === key ? { ...c, fields: [...c.fields, { label: "", value: "" }] } : c)) } : s
    );

  const removeField = (key: string, index: number) =>
    setSettings((s) =>
      s
        ? { ...s, channels: s.channels.map((c) => (c.key === key ? { ...c, fields: c.fields.filter((_, i) => i !== index) } : c)) }
        : s
    );

  async function save() {
    if (!settings) return;
    setSaving(true);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/support", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ support: settings }),
      });
      const json = await res.json();
      if (!res.ok || json.status !== "ok") throw new Error(json.message ?? "Could not save.");
      setSettings(json.support as Settings);
      setNotice({ ok: true, text: "Saved. The support card now shows these details." });
    } catch (e) {
      setNotice({ ok: false, text: e instanceof Error ? e.message : "Could not save." });
    } finally {
      setSaving(false);
    }
  }

  if (loading && !settings) {
    return (
      <div className="flex items-center gap-2 rounded-2xl border border-white/10 bg-[var(--sf-panel)]/90 p-6 text-[13px] text-slate-300">
        <Loader2 className="h-4 w-4 animate-spin" /> Loading support details…
      </div>
    );
  }

  if (!settings) {
    return (
      <div className="rounded-2xl border border-red-400/30 bg-red-500/10 p-4 text-[12.5px] text-red-200">
        {notice?.text ?? "Could not load the support details."}{" "}
        <button type="button" onClick={() => void load()} className="font-bold underline">
          retry
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="rounded-2xl border border-white/10 bg-[var(--sf-panel)]/90 p-4">
        <h2 className="text-[13.5px] font-extrabold text-white">Support card copy</h2>
        <p className="mt-0.5 text-[11.5px] leading-relaxed text-slate-400">
          Shown once, right after someone creates an account. One paragraph per line.
        </p>
        <div className="mt-3 space-y-2.5">
          <label className="block">
            <span className="mb-1 block text-[10.5px] font-bold uppercase tracking-wide text-slate-400">Heading</span>
            <input className={input} value={settings.heading} onChange={(e) => patch({ heading: e.target.value })} />
          </label>
          <label className="block">
            <span className="mb-1 block text-[10.5px] font-bold uppercase tracking-wide text-slate-400">Message</span>
            <textarea
              rows={6}
              className={input}
              value={settings.message}
              onChange={(e) => patch({ message: e.target.value })}
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-[10.5px] font-bold uppercase tracking-wide text-slate-400">Closing line</span>
            <input className={input} value={settings.thanks} onChange={(e) => patch({ thanks: e.target.value })} />
          </label>
          <div className="grid gap-2.5 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1 block text-[10.5px] font-bold uppercase tracking-wide text-slate-400">Company</span>
              <input className={input} value={settings.companyName} onChange={(e) => patch({ companyName: e.target.value })} />
            </label>
            <label className="block">
              <span className="mb-1 block text-[10.5px] font-bold uppercase tracking-wide text-slate-400">Company link</span>
              <input className={input} value={settings.companyUrl} onChange={(e) => patch({ companyUrl: e.target.value })} />
            </label>
          </div>
        </div>
      </div>

      {settings.channels.map((channel) => {
        const Icon = ICON[channel.kind] ?? Landmark;
        return (
          <div key={channel.key} className="rounded-2xl border border-white/10 bg-[var(--sf-panel)]/90 p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="flex min-w-0 items-center gap-2 text-[13px] font-extrabold text-white">
                <Icon className="h-4 w-4 shrink-0 text-cyan-300" />
                <span className="truncate">{channel.title || channel.key}</span>
              </span>
              <button
                type="button"
                onClick={() => patchChannel(channel.key, { enabled: !channel.enabled })}
                aria-pressed={channel.enabled}
                className={`h-8 shrink-0 rounded-xl px-3 text-[11.5px] font-bold cursor-pointer ${
                  channel.enabled ? "bg-emerald-500/15 text-emerald-200" : "bg-white/[0.06] text-slate-400"
                }`}
              >
                {channel.enabled ? "Live" : "Off"}
              </button>
            </div>

            <div className="mt-2.5 grid gap-2.5 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1 block text-[10.5px] font-bold uppercase tracking-wide text-slate-400">Title</span>
                <input className={input} value={channel.title} onChange={(e) => patchChannel(channel.key, { title: e.target.value })} />
              </label>
              <label className="block">
                <span className="mb-1 block text-[10.5px] font-bold uppercase tracking-wide text-slate-400">Note</span>
                <input className={input} value={channel.note} onChange={(e) => patchChannel(channel.key, { note: e.target.value })} />
              </label>
            </div>

            {channel.kind === "link" ? (
              <label className="mt-2.5 block">
                <span className="mb-1 block text-[10.5px] font-bold uppercase tracking-wide text-slate-400">
                  Payment page URL
                </span>
                <input
                  className={input}
                  placeholder="https://…"
                  value={channel.url}
                  onChange={(e) => patchChannel(channel.key, { url: e.target.value })}
                />
              </label>
            ) : (
              <div className="mt-2.5 space-y-2">
                {channel.fields.map((field, i) => (
                  <div key={i} className="flex items-end gap-2">
                    <label className="w-[38%] shrink-0">
                      <span className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-slate-500">Label</span>
                      <input
                        className={input}
                        value={field.label}
                        onChange={(e) => patchField(channel.key, i, { label: e.target.value })}
                      />
                    </label>
                    <label className="min-w-0 flex-1">
                      <span className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-slate-500">Value</span>
                      <input
                        className={`${input} font-mono`}
                        value={field.value}
                        onChange={(e) => patchField(channel.key, i, { value: e.target.value })}
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => removeField(channel.key, i)}
                      aria-label="Remove row"
                      className="mb-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-white/10 bg-white/[0.05] text-slate-400 cursor-pointer hover:text-red-300"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
                <button
                  type="button"
                  onClick={() => addField(channel.key)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.05] px-3 text-[12px] font-bold text-slate-200 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" /> Add row
                </button>
              </div>
            )}
          </div>
        );
      })}

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => void save()}
          disabled={saving}
          className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[var(--sf-accent)] px-4 text-[12.5px] font-bold text-white cursor-pointer disabled:opacity-60"
        >
          {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />} Save support details
        </button>
        <button
          type="button"
          onClick={() => void load()}
          disabled={loading}
          className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.05] px-3 text-[12px] font-bold text-slate-300 cursor-pointer disabled:opacity-60"
        >
          <RefreshCw className="h-3.5 w-3.5" /> Reload
        </button>
      </div>

      {notice && (
        <p className={`text-[11.5px] ${notice.ok ? "text-emerald-300" : "text-red-300"}`}>{notice.text}</p>
      )}
    </div>
  );
}
