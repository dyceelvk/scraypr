import type { Metadata } from "next";
import Link from "next/link";
import { retentionDays } from "@/lib/analytics";

/**
 * Terms of Service — the long, complete version.
 *
 * This is deliberately *not* the privacy page. Privacy says what we store and
 * how to delete it (/privacy, short and factual). These terms say how Sportykit
 * may be used, what it is and is not, what our measurement of your betting-help
 * activity means, and what we owe each other.
 *
 * If behaviour changes, change this page in the same pull request. The
 * retention figure is read from the same constant the analytics code uses.
 */
export const metadata: Metadata = {
  title: "Terms & Policy · Sportykit",
  description:
    "The full terms of service for Sportykit: what the app is, how booking codes and live watch links work, what we measure, our give-aways, and responsible gambling.",
};

const UPDATED = "1 December 2026";
const VERSION = "1.0";

type Section = { id: string; title: string; body: React.ReactNode };

export default function TermsPage() {
  const days = retentionDays();

  const sections: Section[] = [
    {
      id: "agreement",
      title: "1. This agreement",
      body: (
        <>
          <p>
            These Terms of Service (&ldquo;Terms&rdquo;) are a binding agreement between you and Sportykit
            (&ldquo;Sportykit&rdquo;, &ldquo;we&rdquo;, &ldquo;us&rdquo;) covering your use of the Sportykit web application,
            its mobile view, its APIs and every feature inside it (together, the &ldquo;Service&rdquo;). By creating an
            account, signing in, or simply continuing to use the Service, you accept these Terms in full. If you do not
            accept them, do not use the Service.
          </p>
          <p>
            These Terms are written to be read. Where the plain-language explanation and a legal term disagree, the
            plain-language explanation describes our intent and the legal term describes the obligation; we will not
            hide behind the letter of a clause to do something we told you we would not do.
          </p>
          <p>
            Version {VERSION}, last updated {UPDATED}. The privacy of your personal data is covered separately on the{" "}
            <Link href="/privacy" className="font-semibold text-cyan-300 underline">
              Privacy page
            </Link>
            , which is short on purpose and always kept in step with the code that ships.
          </p>
        </>
      ),
    },
    {
      id: "eligibility",
      title: "2. Who may use Sportykit",
      body: (
        <>
          <p>
            You must be <b className="text-white">18 years or older</b> and legally able to enter into a contract where
            you live. Sportykit is football analysis software with betting-related output; it is not for minors and it is
            not for anyone in a jurisdiction where sports betting or betting-related information services are unlawful.
          </p>
          <p>
            You are responsible for knowing the law where you are. Dealing with a licensed operator such as SportyBet is
            your decision and your legal responsibility. We do not accept wagers, hold stakes, settle bets, or act as a
            bookmaker, agent, or payment intermediary for anyone.
          </p>
        </>
      ),
    },
    {
      id: "what-we-are",
      title: "3. What Sportykit is — and what it is not",
      body: (
        <>
          <p>
            Sportykit reads football fixtures and live odds, runs its own models over them, and shows you what those
            models think: win/draw/away percentages, an estimated scoreline, a confidence figure, value and risk
            readings, and — when you build a slip — a genuine SportyBet booking code so you can carry that slip into
            the SportyBet app yourself.
          </p>
          <p className="font-semibold text-white">Sportykit is not:</p>
          <ul className="list-disc space-y-1.5 pl-5">
            <li>a bookmaker, betting exchange, tipster-for-hire, or financial adviser;</li>
            <li>a guarantee, a fix, or inside information — no such thing exists in football;</li>
            <li>a copy of your SportyBet account, balance, or bet history (we cannot see any of those);</li>
            <li>a broadcaster, and never a re-broadcaster of anyone else&apos;s video.</li>
          </ul>
          <p>
            Every number in the Service is an <b className="text-white">estimate produced from a model</b>. Models are
            frequently wrong. A 73% reading means the model prefers that outcome about three times in four, not that
            the outcome is safe, and certainly not that it is &ldquo;sure&rdquo;. You will not find the words
            &ldquo;guaranteed&rdquo; or &ldquo;sure&rdquo; attached to a prediction anywhere in the Service, because we
            will not sell you that lie.
          </p>
        </>
      ),
    },
    {
      id: "workflow",
      title: "4. The one-browser, one-workflow model",
      body: (
        <>
          <p>
            Sportykit is built to run entirely in <b className="text-white">one browser, in one workflow</b>. Everything
            you see is produced by TypeScript and JavaScript running in the Next.js app (on our servers and in your
            browser), with Python-style modelling ports where the maths needs it, plus the data your own browser already
            receives. There is no desktop agent to install, no extension to grant permissions to, no rooted phone, no
            automated session in your SportyBet account, and no bot placed in your name.
          </p>
          <p>Concretely, the workflow is:</p>
          <ol className="list-decimal space-y-1.5 pl-5">
            <li>we read the public fixtures and odds feeds;</li>
            <li>our models price each selection and read the whole slip;</li>
            <li>you pick a slip you actually want;</li>
            <li>we ask SportyBet&apos;s own booking-code service to create a real code for those exact legs;</li>
            <li>you take that code to SportyBet, in your own app, signed in as yourself, and place or decline the bet.</li>
          </ol>
          <p>
            Step five is entirely yours. Sportykit never places a bet, never logs into your account, never stores your
            SportyBet credentials, and never needs your permission to act on your behalf — because it never acts on your
            behalf.
          </p>
        </>
      ),
    },
    {
      id: "codes",
      title: "5. Booking codes, expiry and re-checks",
      body: (
        <>
          <p>
            A booking code is generated by SportyBet from live market data at the moment you ask for it. Codes expire,
            prices move, and markets close. A code that was priced at 2.46 in Sportykit may be 2.31 when you open it, or
            unavailable because a leg has kicked off.
          </p>
          <p>
            That is why every slip can be <b className="text-white">re-checked</b>: we re-price the same legs and show
            you the change (odds before and after, hit chance before and after, and whether the old code is out of date).
            A re-check never silently rewrites your slip — it reports what changed and lets you decide. Codes remain
            SportyBet&apos;s property and remain subject to SportyBet&apos;s own terms, including any minimum or maximum
            stake or odds rule they apply.
          </p>
          <p>
            We do not guarantee that a code will be accepted, that the odds it carries will still be live, or that a slip
            will win. A code is a convenience, not a commitment by us or by SportyBet.
          </p>
        </>
      ),
    },
    {
      id: "live-watch",
      title: "6. Live watch: links, not restreams",
      body: (
        <>
          <p>
            Sportykit&apos;s live watch feature answers the question &ldquo;where can I legally watch this match right
            now?&rdquo;. When a source we are allowed to read — SportyBet&apos;s own public event data, official
            broadcaster pages, or a stream server that a rights holder has explicitly configured for us — exposes a
            watch link for a live match, Sportykit surfaces that link inside the app so you do not have to hunt for it.
          </p>
          <p>What we do with that link, precisely:</p>
          <ul className="list-disc space-y-1.5 pl-5">
            <li>
              if the link is a stream <em>we are entitled to serve</em> (a configured server, HLS or MP4), we play it in
              a small in-app player, with a manual source picker and automatic fallback if a source dies;
            </li>
            <li>
              if the link belongs to somebody else — SportyBet&apos;s in-app feed, a broadcaster&apos;s player — we show
              you the link and hand you over to them, with their login and their rules;
            </li>
            <li>if there is no legal link, we say so plainly instead of improvising one.</li>
          </ul>
          <p>
            We do not bypass logins, paywalls, geo-blocks or DRM. We do not scrape, re-host, transcode, proxy or
            re-broadcast anybody&apos;s video. We do not embed a stream that the rights holder has not made embeddable. If
            a rights holder asks us to remove a link, we remove it.
          </p>
        </>
      ),
    },
    {
      id: "measurement",
      title: "7. What we measure about betting — in plain words",
      body: (
        <>
          <p>
            We are open about this because it is the honest way to run a product like this: Sportykit measures{" "}
            <b className="text-white">how the app is used</b>, including how often it helps somebody get as far as a
            real, ready-to-place slip. This tells us whether the engine is actually useful or just pretty.
          </p>
          <p>What we record (all of it inside the Service, never inside your SportyBet account):</p>
          <ul className="list-disc space-y-1.5 pl-5">
            <li>that a slip was analysed, and how many legs it had;</li>
            <li>that a booking code was generated — the code itself, its leg count, and the odds at the time;</li>
            <li>that you copied a code, or tapped through to SportyBet with a code;</li>
            <li>that a slip was re-checked, and which way the price moved;</li>
            <li>counts of distinct accounts doing each of the above, per day and over time.</li>
          </ul>
          <p className="font-semibold text-white">What we do not record, and cannot see:</p>
          <ul className="list-disc space-y-1.5 pl-5">
            <li>your SportyBet password, balance, wallet, deposit history or open bets;</li>
            <li>whether you actually staked money on a code — Sportykit is never told;</li>
            <li>whether a bet won or lost, except where the result follows from the public fixtures feed;</li>
            <li>anything at all from inside the SportyBet app on your device.</li>
          </ul>
          <p>
            So when we say &ldquo;a code was generated&rdquo;, that is the end of what we know. We report it as
            &ldquo;bets helped&rdquo;, never as &ldquo;bets placed&rdquo;, because the second number would be a guess
            dressed up as a fact.
          </p>
        </>
      ),
    },
    {
      id: "why-measure",
      title: "8. Why we measure it, and the promise attached",
      body: (
        <>
          <p>
            This measurement exists for <b className="text-white">growth and product decisions</b>: which leagues are
            worth modelling better, whether a re-check actually saves people from stale prices, how many people come back
            the following week, and how large the group is that we can afford to reward. It is not used to judge you,
            price you, restrict you, or sell you.
          </p>
          <p>Our promises about it:</p>
          <ul className="list-disc space-y-1.5 pl-5">
            <li>we never sell your data, and we do not run advertising networks or third-party trackers;</li>
            <li>we never publish a per-person betting record, and we never show one to another user;</li>
            <li>
              the only place per-account activity appears is the admin console, visible to the operator, used to support
              you and to keep the Service safe;
            </li>
            <li>
              aggregate numbers may be published (for example &ldquo;codes generated this week&rdquo;) but never in a
              form that identifies a person;
            </li>
            <li>detailed records are deleted on the retention schedule described on the Privacy page ({days} days).</li>
          </ul>
          <p>
            In short: we count what the app did, so we can improve what the app does. We do not use what we learn against
            the people who use it.
          </p>
        </>
      ),
    },
    {
      id: "rewards",
      title: "9. Give-aways, rewards and incentives",
      body: (
        <>
          <p>
            From time to time Sportykit may give things away: point boosts, bonus credits, code-of-the-day credits, data
            vouchers, airtime, or other rewards funded by us or by a partner. The purpose is simple — to make helping
            people place better-considered slips worth their while.
          </p>
          <p>Rules that always apply:</p>
          <ul className="list-disc space-y-1.5 pl-5">
            <li>rewards are discretionary, have no cash value unless we say so, and cannot be exchanged for cash;</li>
            <li>eligibility is 18+, one account per person, and your account must be in good standing;</li>
            <li>
              where a reward depends on activity (for example &ldquo;five different days of code generation&rdquo;), the
              activity is counted from the events described in section 7 — never from betting;
            </li>
            <li>
              you never have to stake money, or win a bet, to receive a reward. Nothing in Sportykit is a prize competition
              that requires a losing bet;
            </li>
            <li>
              rewards cannot be earned by automated use, multi-accounting, referral farming, or attempts to fake events;
            </li>
            <li>
              we may change, pause or end a reward programme, and we will say why on the page that describes it;
            </li>
            <li>where a reward is funded by a partner, we will say who the partner is, before you accept it.</li>
          </ul>
          <p>
            We will never use a reward to push you towards larger stakes or towards chasing a loss. If a reward could
            responsibly be described as an inducement to gamble more, we will not run it.
          </p>
        </>
      ),
    },
    {
      id: "account",
      title: "10. Your account and your security",
      body: (
        <>
          <p>
            You need an account to save slips, keep predictions and take part in communities. Keep your password to
            yourself; passwords are stored only as a salted scrypt hash and cannot be read back by us. You are
            responsible for activity under your account. Tell us immediately if you think someone else has access.
          </p>
          <p>
            We may suspend or close an account that is used to attack the Service, to scrape it, to abuse other users, or
            to break these Terms. Where a suspension is not an urgent security matter, we will tell you what triggered
            it and give you a route to appeal.
          </p>
        </>
      ),
    },
    {
      id: "acceptable-use",
      title: "11. Acceptable use",
      body: (
        <>
          <p>You agree not to:</p>
          <ul className="list-disc space-y-1.5 pl-5">
            <li>scrape, mirror or resell the Service or its outputs as your own product;</li>
            <li>use the Service to run a paid tipping or &ldquo;sure odds&rdquo; business that misrepresents our estimates;</li>
            <li>attempt to reverse-engineer other users&apos; data, or to access the admin console;</li>
            <li>upload code, links or media that are unlawful, malicious, or that infringe someone&apos;s rights;</li>
            <li>harass other users in chat, or post content promoting self-harm, or targeting minors;</li>
            <li>use automation to generate codes or events at a rate a human could not.</li>
          </ul>
        </>
      ),
    },
    {
      id: "communities",
      title: "12. Communities, chat and shared rooms",
      body: (
        <>
          <p>
            Sportykit includes chat, prediction lounges and, where available, watch-together rooms. What you post is
            yours; you grant us a licence to store and display it inside the Service so that it can function. Do not
            post personal information about anyone else, and do not post &ldquo;guaranteed&rdquo; claims or sell picks
            to other users.
          </p>
          <p>
            We moderate reactively and by report. We may remove content and mute or remove accounts. Watch-together
            rooms carry no rights to any feed: participants bring their own legal stream, and nothing is re-broadcast
            through Sportykit.
          </p>
        </>
      ),
    },
    {
      id: "premium",
      title: "13. Price of the Service, the withdrawn payment pane, and support",
      body: (
        <>
          <p>
            <b className="text-white">The Service is free.</b> No feature of Sportykit is unlocked by a payment, a plan
            or a subscription, and we take no money for access to anything inside the app. Everything described in these
            Terms — the live board, the AI reads, the research pass, every code band, saved slips and the chat — is
            available to any account in good standing.
          </p>
          <p>
            <b className="text-white">The in-app payment pane has been withdrawn.</b> An in-app payment pane was built
            while we prepared to sell access to parts of the Service, and it is no longer part of Sportykit: it has been
            removed from the app, and the features it would have sold are simply free. The reason, recorded here because
            this page is where we account for what we do: taking money means verification, reconciliation, chargebacks
            and support that we cannot yet run to the standard we would want to be held to, and we would rather carry the
            cost of the Service ourselves for now than collect naira through a setup we cannot yet stand behind. When
            this work is done to our own standard, paid access may return; if it does, prices will be shown in full
            before you pay anything, nothing already free will be taken away, and any payment provider's terms will
            apply to that transaction alongside these Terms.
          </p>
          <p>
            Anything paid through the earlier pane that has not been used is refunded on request within 14 days — write
            to us from the email address on the account. We do not refund on the basis of a bet outcome: Sportykit does
            not sell outcomes, and section 19 explains why.
          </p>
          <p>
            <b className="text-white">Support and donations.</b> You can choose to support Sportykit voluntarily. Support
            is a gift towards the running and building of the Service, not a purchase: it buys no feature, no rank, no
            priority queue and no influence over a prediction, it is not refundable once sent, and it creates no
            obligation on us beyond spending it on the Service. Donation details — bank account or crypto address, set by
            us — are shown inside the app and may change without notice; always check them in the app before sending
            anything. Nobody from Sportykit will ever ask you to send money to a different account, in a direct message,
            or in exchange for a &ldquo;sure&rdquo; code. If someone does, they are not us: report it and ignore it.
          </p>
          <p>
            <b className="text-white">Betting money is never ours.</b> Stakes, deposits and winnings move between you and
            whichever licensed operator you bet with. Sportykit never holds, moves, or settles betting funds, and we are
            not a party to your bet.
          </p>
        </>
      ),
    },
    {
      id: "third-parties",
      title: "14. Third-party data and services",
      body: (
        <>
          <p>
            Sportykit depends on services we do not control: SportyBet&apos;s public fixtures, odds and booking-code API;
            football data and news feeds; broadcaster pages linked from live watch; and our hosting and database
            providers. When one of them is slow, wrong or unavailable, parts of Sportykit will be too.
          </p>
          <p>
            Sportykit is not affiliated with, endorsed by, or sponsored by SportyBet or any broadcaster. Their names and
            marks belong to them and are used only to describe what a link or a number refers to. Their terms apply to
            your use of their services.
          </p>
        </>
      ),
    },
    {
      id: "availability",
      title: "15. Availability and changes to the Service",
      body: (
        <>
          <p>
            We aim to keep Sportykit available and accurate, but we do not promise uninterrupted service. Features may be
            added, changed or withdrawn — including the live watch links and the reward programmes, which depend on
            third parties. Where we withdraw something you paid for, section 13 applies.
          </p>
          <p>
            We may update these Terms. Material changes are shown in the Service with the new version number and date,
            and continue to apply from the moment they are published. If you do not accept a change, stop using the
            Service.
          </p>
        </>
      ),
    },
    {
      id: "liability",
      title: "16. Disclaimers and limits of liability",
      body: (
        <>
          <p>
            The Service is provided &ldquo;as is&rdquo;. To the extent the law where you live allows it, we exclude
            implied warranties of accuracy, fitness for a particular purpose and non-infringement, and we are not liable
            for indirect or consequential loss, for lost profits, or for any stake, winnings or expected winnings.
          </p>
          <p>
            Where liability cannot be excluded, our total liability for any claim relating to the Service is limited to
            the greater of (a) the amount you paid us for the Service in the twelve months before the claim — which is
            ordinarily nothing, because the Service is free — or (b) NGN 20,000. Nothing
            in these Terms limits liability for fraud, for death or personal injury caused by negligence, or for anything
            else that cannot lawfully be limited.
          </p>
          <p>
            <b className="text-white">You decide whether to bet.</b> Sportykit provides analysis; the decision, the stake
            and the consequence are yours. Never bet money you cannot afford to lose, and never bet to recover a loss.
          </p>
        </>
      ),
    },
    {
      id: "responsible",
      title: "17. Responsible gambling",
      body: (
        <>
          <p>
            Betting is a form of entertainment with a built-in house edge; over time, most people who bet regularly lose
            money. Sportykit exists to make the analysis better and the slips more considered, not to make betting more
            frequent.
          </p>
          <p>If betting stops being fun, or you notice any of these, take a break now:</p>
          <ul className="list-disc space-y-1.5 pl-5">
            <li>betting more than you planned, or chasing losses;</li>
            <li>borrowing money, or hiding betting from people close to you;</li>
            <li>feeling anxious, low or irritable around betting;</li>
            <li>needing bigger stakes to feel the same interest.</li>
          </ul>
          <p>
            Use the deposit and time limits offered by your operator, and the self-exclusion tools they provide. Support
            is available from the National Lottery Regulatory Commission and the Nigeria Responsible Gambling helplines,
            and — in the UK — from GamCare (0808 8020 133) and BeGambleAware. If you would like us to close your Sportykit
            account so the analysis is not in front of you, ask and we will.
          </p>
        </>
      ),
    },
    {
      id: "ip",
      title: "18. Intellectual property",
      body: (
        <>
          <p>
            The Sportykit name, mark, interface, models and code are ours or licensed to us. You get a personal,
            non-transferable, revocable licence to use the Service for your own non-commercial purposes. Your own
            content — predictions, messages, slips — stays yours.
          </p>
          <p>
            Model outputs (percentages, verdicts, scorelines) may be shared by you with attribution to Sportykit, but they
            must not be presented as certainties or resold as a tipping product.
          </p>
        </>
      ),
    },
    {
      id: "termination",
      title: "19. Termination",
      body: (
        <>
          <p>
            You may stop using Sportykit and ask us to delete your account at any time; the Privacy page explains exactly
            what is deleted and what is kept in aggregate. We may terminate this agreement if you materially breach these
            Terms, if we are required to by law, or if we discontinue the Service, in which case we will give reasonable
            notice and refund any unused paid period, if any exists.
          </p>
        </>
      ),
    },
    {
      id: "law",
      title: "20. Governing law and disputes",
      body: (
        <>
          <p>
            These Terms are governed by the laws of the Federal Republic of Nigeria, and the courts of Rivers State have
            non-exclusive jurisdiction. If you are a consumer resident elsewhere, you keep the protection of the mandatory
            consumer law of your own country.
          </p>
          <p>
            Before going to court, write to us with what went wrong and what you want. We will try to resolve a complaint
            within 30 days.
          </p>
        </>
      ),
    },
    {
      id: "contact",
      title: "21. Contact",
      body: (
        <>
          <p>
            Questions about these Terms, a removal request for a stream link, a data deletion request, or a complaint:
            use the help option in the app or write to the operator address shown in your account settings. We answer
            real questions from real people.
          </p>
          <p className="pt-2 text-[11px] text-slate-500">
            Version {VERSION} · effective {UPDATED} · Sportykit — Predict · Win · Enjoy. 18+ only. Betting involves risk.
          </p>
        </>
      ),
    },
  ];

  return (
    <main className="mx-auto max-w-2xl px-5 py-8 text-slate-200">
      <Link href="/" className="text-[12px] font-semibold text-cyan-300">
        ← Back to Sportykit
      </Link>

      <h1 className="mt-3 text-2xl font-extrabold text-white">Terms &amp; Policy</h1>
      <p className="mt-1 text-[12px] text-slate-400">
        Version {VERSION} · last updated {UPDATED} · 18+ only
      </p>

      <div className="mt-4 rounded-2xl border border-cyan-400/25 bg-cyan-500/[0.07] p-3.5 text-[12.5px] leading-relaxed text-slate-300">
        <p>
          The short version: Sportykit is analysis software, not a bookmaker. Every number is an estimate. Booking codes
          are real and come from SportyBet, but whether to place the bet is yours alone. We count how the app is used —
          including codes generated and opened — to improve it and to fund give-aways, never to use against you. Privacy
          details live on{" "}
          <Link href="/privacy" className="font-semibold text-cyan-300 underline">
            a separate, shorter page
          </Link>
          . The full terms follow.
        </p>
      </div>

      <nav aria-label="Contents" className="mt-4 rounded-2xl border border-white/10 bg-white/[0.03] p-3">
        <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">Contents</p>
        <ol className="mt-1.5 grid grid-cols-1 gap-x-4 gap-y-1 text-[12px] text-cyan-200 sm:grid-cols-2">
          {sections.map((s) => (
            <li key={s.id}>
              <a href={`#${s.id}`} className="hover:underline">
                {s.title}
              </a>
            </li>
          ))}
        </ol>
      </nav>

      <div className="mt-6 space-y-7 text-[13.5px] leading-relaxed">
        {sections.map((s) => (
          <section key={s.id} id={s.id} className="scroll-mt-6 space-y-3">
            <h2 className="text-[15.5px] font-extrabold text-white">{s.title}</h2>
            {s.body}
          </section>
        ))}
      </div>

      <div className="mt-8 flex flex-wrap gap-2 border-t border-white/10 pt-4 text-[12px] font-semibold">
        <Link href="/privacy" className="rounded-full border border-white/15 px-3 py-1.5 text-cyan-200">
          Privacy page →
        </Link>
        <Link href="/" className="rounded-full border border-white/15 px-3 py-1.5 text-slate-300">
          Back to the app
        </Link>
      </div>
    </main>
  );
}
