/**
 * Community links — the single place to change them.
 *
 *   CHANNEL  Where Scraypr drops match updates. Live today.
 *   GROUP    The discussion group that will be linked to the channel. It has not
 *            been created yet, so it is `null`; every screen that shows it renders an
 *            honest "coming soon" state instead of a dead button.
 *
 * When the group exists, set NEXT_PUBLIC_TELEGRAM_GROUP_URL (Vercel → Settings →
 * Environment Variables) to its invite link and redeploy — or paste it below.
 * Nothing else in the app needs to change.
 */

/** Accept only real Telegram links, so a typo in an env var can never ship a bad href. */
function telegramUrl(raw: string | undefined | null): string | null {
  const value = (raw ?? "").trim();
  if (!value) return null;
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase();
    const ok = url.protocol === "https:" && (host === "t.me" || host === "telegram.me");
    return ok ? url.toString() : null;
  } catch {
    return null;
  }
}

/** Scraypr Updates — the Telegram channel. */
export const TELEGRAM_CHANNEL_URL: string =
  telegramUrl(process.env.NEXT_PUBLIC_TELEGRAM_CHANNEL_URL) ??
  "https://t.me/+WZSBf7j-1oZlNDc0";

/** The community group, once it exists. `null` = not created yet. */
export const TELEGRAM_GROUP_URL: string | null = telegramUrl(
  process.env.NEXT_PUBLIC_TELEGRAM_GROUP_URL
);

/** Props for an outbound Telegram link: new tab, no opener leak. */
export const EXTERNAL_LINK_PROPS = {
  target: "_blank",
  rel: "noopener noreferrer",
} as const;
