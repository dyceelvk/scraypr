import Link from "next/link";

export const dynamic = "force-dynamic";

/**
 * Shown only when no release is published yet. It says exactly what is missing
 * and what still works today, rather than looking like a crashed page.
 */
export default function DownloadStatus() {
  return (
    <main className="min-h-[100dvh] bg-[var(--sf-shell)] text-white flex items-center justify-center p-6">
      <div className="w-full max-w-sm rounded-[24px] p-6 border border-white/10 bg-[linear-gradient(150deg,var(--sf-raise),var(--sf-panel))]">
        <h1 className="text-lg font-extrabold">The Android build isn&apos;t published yet</h1>
        <p className="mt-2 text-[13px] leading-snug text-slate-300">
          The app runs in any browser right now — add it to your home screen and it behaves
          like an installed app. The signed APK appears here the moment a release is uploaded.
        </p>
        <ul className="mt-3 space-y-1 text-[11.5px] text-slate-400">
          <li>· Chrome → ⋮ → “Add to Home screen”</li>
          <li>· Works offline for the shell, live for data</li>
          <li>· No APK signing key is configured on this deployment yet</li>
        </ul>
        <Link
          href="/"
          className="mt-5 inline-flex w-full items-center justify-center py-3 rounded-2xl bg-[linear-gradient(135deg,var(--sf-accent),var(--sf-accent))] text-white text-sm font-extrabold"
        >
          Open Sportykit
        </Link>
      </div>
    </main>
  );
}
