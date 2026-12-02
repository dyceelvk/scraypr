"use client";

import React, { useRef, useState } from "react";
import { Camera, Check, Copy, Loader2, ShieldCheck } from "lucide-react";
import { ScrayprLogo } from "./ScrayprGraphics";

/**
 * Profile hero with the permanent user code and an avatar uploader.
 *
 * The picture goes straight to R2 through the presigned upload route, then the
 * app-route URL is saved against the account, so it survives reinstalls and
 * shows up in other people's chat lists.
 */
export function ProfileHero({
  username,
  email,
  membershipTier,
  userCode,
  avatarUrl,
  fullName,
  onAvatarChanged,
}: {
  username: string;
  email: string;
  membershipTier: string;
  userCode?: string | null;
  avatarUrl?: string | null;
  fullName?: string;
  onAvatarChanged?: (url: string) => void;
}) {
  const [url, setUrl] = useState<string | null>(avatarUrl ?? null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  async function upload(file: File) {
    if (!file.type.startsWith("image/")) return;
    setBusy(true);
    setError(null);
    try {
      const prep = await fetch("/api/files", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          filename: file.name,
          contentType: file.type,
          purpose: "avatar",
        }),
      });
      const data = await prep.json();
      if (data.status !== "ok") {
        setError("That picture couldn't be uploaded.");
        return;
      }
      const put = await fetch(data.uploadUrl, {
        method: "PUT",
        headers: { "Content-Type": file.type },
        body: file,
      });
      if (!put.ok) {
        setError("Upload failed — try a smaller picture.");
        return;
      }
      const save = await fetch("/api/scraypr", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "set_avatar", avatarUrl: data.url }),
      });
      const saved = await save.json();
      if (saved.status === "ok") {
        setUrl(data.url as string);
        onAvatarChanged?.(data.url as string);
      } else {
        setError(saved.message ?? "Couldn't save that picture.");
      }
    } catch {
      setError("Upload failed — check your connection.");
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  async function copyCode() {
    if (!userCode) return;
    try {
      await navigator.clipboard.writeText(userCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setError("Copy failed — long-press the code to copy it.");
    }
  }

  return (
    <div className="flex flex-col items-center text-center py-2">
      <div className="relative">
        <div className="w-20 h-20 rounded-full bg-gradient-to-br from-cyan-400 via-blue-600 to-purple-600 p-0.5 shadow-[0_0_28px_rgba(99,102,241,0.55)]">
          <div className="w-full h-full rounded-full bg-[#0D1430] flex items-center justify-center overflow-hidden">
            {url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={url} alt="Your profile picture" className="w-full h-full object-cover" />
            ) : (
              <ScrayprLogo size={48} />
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={busy}
          className="absolute -bottom-1 -right-1 w-7 h-7 rounded-full bg-cyan-500 text-[#04121F] flex items-center justify-center border-2 border-[#0A1026] cursor-pointer disabled:opacity-60"
          aria-label="Change profile picture"
          title="Change profile picture"
        >
          {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Camera className="w-3.5 h-3.5" />}
        </button>
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void upload(f);
          }}
        />
      </div>

      <h2 className="mt-3 text-lg font-extrabold text-white">{username || "ScrayprUser"}</h2>
      {fullName && <p className="text-[11px] text-slate-400">{fullName}</p>}
      <p className="text-xs text-slate-400">{email}</p>

      <div className="mt-1.5 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/15 border border-amber-400/30 text-amber-300 text-xs font-bold">
        <ShieldCheck className="w-3.5 h-3.5 text-amber-400" />
        <span>{membershipTier || "Premium Member"}</span>
      </div>

      {userCode && (
        <button
          type="button"
          onClick={() => void copyCode()}
          className="mt-2.5 inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#111938] border border-cyan-400/30 cursor-pointer"
          title="Copy your user code"
        >
          <span className="text-[9px] font-bold uppercase tracking-wider text-slate-500">
            Your code
          </span>
          <span className="text-[12px] font-extrabold text-cyan-300 tracking-wider">{userCode}</span>
          {copied ? (
            <Check className="w-3.5 h-3.5 text-emerald-400" />
          ) : (
            <Copy className="w-3.5 h-3.5 text-slate-400" />
          )}
        </button>
      )}

      {error && <p className="mt-1.5 text-[10px] text-amber-300 max-w-xs">{error}</p>}
      <p className="mt-1 text-[9px] text-slate-500 max-w-[240px] leading-snug">
        This code is permanent. Share it so people can find you and start a chat.
      </p>
    </div>
  );
}
