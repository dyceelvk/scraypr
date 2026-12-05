import type { Metadata } from "next";
import Link from "next/link";
import { retentionDays } from "@/lib/analytics";

/**
 * The public privacy page. It has to describe what the app really does — the
 * analytics in src/lib/analytics.ts, what retention deletes and when, and how to
 * ask for deletion. Keep the two in step: if you collect something new, add it here.
 */
export const metadata: Metadata = {
  title: "Privacy · Sportykit",
  description: "What Sportykit collects, why, how long it is kept, and how to ask for deletion.",
};

const UPDATED = "4 December 2026";

export default function PrivacyPage() {
  const days = retentionDays();
  return (
    <main className="mx-auto max-w-2xl px-5 py-8 text-slate-200">
      <Link href="/" className="text-[12px] font-semibold text-cyan-300">
        ← Back to Sportykit
      </Link>
      <h1 className="mt-4 text-2xl font-extrabold text-white">Privacy</h1>
      <p className="mt-1 text-[12px] text-slate-400">Last updated {UPDATED}</p>

      <section className="mt-6 space-y-3 text-[13.5px] leading-relaxed">
        <p>
          Sportykit is a football analysis app for adults (18+). This page says exactly what we collect, why we
          collect it, how long we keep it and how to have it deleted. It is written to be read, not to hide
          things in.
        </p>

        <h2 className="pt-2 text-[15px] font-extrabold text-white">What we collect</h2>
        <ul className="list-disc space-y-2 pl-5">
          <li>
            <b className="text-white">Your account</b> — the name, email and password you sign up with. The password
            is stored only as a salted scrypt hash.
          </li>
          <li>
            <b className="text-white">Your activity in the app</b> — which screens you open, and actions such as
            generating a booking code, saving a slip or locking a prediction.
          </li>
          <li>
            <b className="text-white">Where you connect from</b> — your IP address and the country, region and city
            our hosting provider (Vercel) derives from it. We never ask your browser for GPS location, and IP
            geolocation does not reveal a street address.
          </li>
          <li>
            <b className="text-white">Your device</b> — a coarse type (mobile / tablet / desktop) and operating
            system, so we can fix what breaks on phones.
          </li>
          <li>
            <b className="text-white">A device id for visitors</b> — a random id stored in your browser so a visitor
            who has not signed in still counts once per day rather than on every page.
          </li>
        </ul>

        <h2 className="pt-2 text-[15px] font-extrabold text-white">Why we collect it</h2>
        <ul className="list-disc space-y-2 pl-5">
          <li>To run the app: signing you in, keeping your slips, predictions and points.</li>
          <li>To see how many people are using Sportykit and from which countries, so we know what to build next.</li>
          <li>To keep the service safe — spotting abuse, fraud and automated attacks.</li>
        </ul>

        <h2 className="pt-2 text-[15px] font-extrabold text-white">How long we keep it</h2>
        <p>
          IP addresses and referring pages are <b className="text-white">deleted {days} days</b> after your last visit.
          Country, city and a salted, non-reversible hash of the IP stay for aggregate reporting. Your account and
          its content stay until you ask us to delete them.
        </p>

        <h2 className="pt-2 text-[15px] font-extrabold text-white">Who sees it</h2>
        <p>
          Only Sportykit operators, inside the admin board. We do not sell your data and we do not share it with
          advertisers. Our infrastructure providers store it on our behalf: Vercel (hosting), Supabase (database),
          Cloudflare (media) and SportyBet (only the fixtures/prices you ask for — no information about you is sent).
        </p>

        <h2 className="pt-2 text-[15px] font-extrabold text-white">Your choices</h2>
        <ul className="list-disc space-y-2 pl-5">
          <li>
            If your browser sends <b className="text-white">Do Not Track</b> or Global Privacy Control, we count your
            visit in aggregate only — no row, no IP, no location.
          </li>
          <li>
            You can ask us to delete your account and everything attached to it, or to show you what we hold, by
            messaging the Sportykit updates channel on Telegram.
          </li>
          <li>Clearing your browser storage removes the visitor id we use for signed-out visits.</li>
        </ul>

        <h2 className="pt-2 text-[15px] font-extrabold text-white">Children</h2>
        <p>Sportykit is for adults. It deals with betting markets and is not for anyone under 18.</p>

        <h2 className="pt-2 text-[15px] font-extrabold text-white">Your rights</h2>
        <p>
          Under Nigeria&apos;s Data Protection Act and, if you are in Europe, the GDPR, you can ask for a copy of
          your data, correction, deletion, or restriction of processing. Ask through the Telegram channel and we
          will act on it.
        </p>
      </section>

      <p className="mt-8 text-[11px] text-slate-500">
        Sportykit shows estimated probabilities from bookmaker prices. No outcome is guaranteed. 18+ — please play
        responsibly.
      </p>
      <p className="mt-6 border-t border-white/10 pt-4 text-[12px] text-slate-400">
        How Sportykit may be used, what it measures about booking codes, give-aways and responsible gambling are covered in
        the{" "}
        <Link href="/terms" className="font-semibold text-cyan-300 underline">
          Terms &amp; Policy
        </Link>
        . This page covers only personal data.
      </p>
    </main>
  );
}
