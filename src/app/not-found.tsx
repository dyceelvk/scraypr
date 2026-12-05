import Link from "next/link";

/**
 * The 404 used to be Next's default: black text on a black shell in dark mode,
 * i.e. an invisible page. It now speaks the app's language and works in both
 * themes.
 */
export default function NotFound() {
  return (
    <main className="flex min-h-[70vh] flex-col items-center justify-center gap-3 px-6 text-center">
      <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-[var(--sf-quiet)]">Error 404</p>
      <h1 className="text-[22px] font-semibold tracking-[-0.02em] text-[var(--sf-ink)]">This page is not on the board</h1>
      <p className="max-w-[34ch] text-[12.5px] leading-relaxed text-[var(--sf-muted)]">
        The address you followed does not exist in Sportykit. The fixtures are still where you left them.
      </p>
      <Link
        href="/"
        className="mt-2 inline-flex h-9 items-center rounded-lg bg-[var(--sf-accent)] px-3.5 text-[12.5px] font-semibold text-[var(--sf-on-accent)]"
      >
        Back to fixtures
      </Link>
    </main>
  );
}
