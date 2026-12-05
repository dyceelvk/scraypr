import { sql } from "drizzle-orm";
import { db } from "@/db";

/**
 * Support (donation) details.
 *
 * Sportykit is free to use, so the only money path in the product is a
 * voluntary one: the support card a new account sees once. What it shows —
 * a Nigerian bank account, a crypto address, or a hosted payment link — is set
 * from the admin console, never hard-coded here. One JSON row holds it all, so
 * adding a channel later needs no migration.
 */

export type SupportChannelKind = "bank" | "crypto" | "link";

export interface SupportField {
  label: string;
  value: string;
}

export interface SupportChannel {
  /** Stable key — `bank`, `crypto`, `link`, or a custom slug. */
  key: string;
  kind: SupportChannelKind;
  title: string;
  /** One line under the title, e.g. "Naira · any Nigerian bank". */
  note: string;
  enabled: boolean;
  /** Bank / crypto rows the user copies from. Ignored for `link`. */
  fields: SupportField[];
  /** For `kind: "link"` — where the button points. */
  url: string;
}

export interface SupportSettings {
  /** Card heading. */
  heading: string;
  /** Body copy. Plain text; line breaks are honoured. */
  message: string;
  /** Small thank-you line under the buttons. */
  thanks: string;
  /** The company behind Sportykit. */
  companyName: string;
  companyUrl: string;
  channels: SupportChannel[];
}

export const SUPPORT_ROW_KEY = "support";

export const DEFAULT_SUPPORT: SupportSettings = {
  heading: "Help us build Sportykit",
  message:
    "We are still building this — a clearer, better way to research matches and back your read.\n" +
    "We are RielOS (rielincos.com), the founder and head company behind Sportykit and more, and we fund this work ourselves. Every donation, however small, goes straight back into the data, research and engineering that keep it moving.",
  thanks: "Thank you for supporting the process.",
  companyName: "RielOS",
  companyUrl: "https://rielincos.com",
  channels: [
    {
      key: "bank",
      kind: "bank",
      title: "Bank transfer",
      note: "Naira · any Nigerian bank",
      enabled: true,
      fields: [
        { label: "Bank", value: "" },
        { label: "Account name", value: "" },
        { label: "Account number", value: "" },
      ],
      url: "",
    },
    {
      key: "crypto",
      kind: "crypto",
      title: "Crypto",
      note: "USDT · TRC-20",
      enabled: true,
      fields: [
        { label: "Network", value: "TRC-20" },
        { label: "Address", value: "" },
      ],
      url: "",
    },
    {
      key: "link",
      kind: "link",
      title: "Donate online",
      note: "Card or transfer, in your browser",
      enabled: false,
      fields: [],
      url: "",
    },
  ],
};

let tableReady = false;

export async function ensureSupportSchema(): Promise<void> {
  if (tableReady) return;
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS scraypr_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  tableReady = true;
}

const str = (v: unknown, fallback: string, max = 2000): string => {
  const s = typeof v === "string" ? v.trim() : "";
  return (s || fallback).slice(0, max);
};

/** Merge whatever is stored over the defaults, channel by channel. */
function normalise(raw: unknown): SupportSettings {
  const input = (raw && typeof raw === "object" ? raw : {}) as Partial<SupportSettings>;
  const base = DEFAULT_SUPPORT;

  const byKey = new Map<string, SupportChannel>();
  for (const channel of base.channels) byKey.set(channel.key, { ...channel, fields: channel.fields.map((f) => ({ ...f })) });

  for (const incoming of Array.isArray(input.channels) ? input.channels : []) {
    if (!incoming || typeof incoming !== "object") continue;
    const key = String(incoming.key ?? "").trim().slice(0, 40) || `channel-${byKey.size + 1}`;
    const existing = byKey.get(key);
    const kind: SupportChannelKind =
      incoming.kind === "crypto" || incoming.kind === "link" ? incoming.kind : "bank";
    byKey.set(key, {
      key,
      kind,
      title: str(incoming.title, existing?.title ?? "Donate", 80),
      note: str(incoming.note, existing?.note ?? "", 120),
      enabled: Boolean(incoming.enabled),
      url: typeof incoming.url === "string" ? incoming.url.trim().slice(0, 500) : "",
      fields: (Array.isArray(incoming.fields) ? incoming.fields : existing?.fields ?? [])
        .slice(0, 8)
        .map((f) => ({
          label: str((f as SupportField)?.label, "", 60),
          value: typeof (f as SupportField)?.value === "string" ? String((f as SupportField).value).slice(0, 300) : "",
        })),
    });
  }

  return {
    heading: str(input.heading, base.heading, 120),
    message: str(input.message, base.message, 1200),
    thanks: str(input.thanks, base.thanks, 200),
    companyName: str(input.companyName, base.companyName, 60),
    companyUrl: str(input.companyUrl, base.companyUrl, 200),
    channels: [...byKey.values()],
  };
}

export async function getSupportSettings(): Promise<SupportSettings> {
  try {
    await ensureSupportSchema();
    const res = await db.execute<{ value: string }>(sql`
      SELECT value FROM scraypr_settings WHERE key = ${SUPPORT_ROW_KEY} LIMIT 1
    `);
    const raw = res.rows[0]?.value;
    return normalise(raw ? JSON.parse(raw) : null);
  } catch (error) {
    console.error("support settings read failed:", error instanceof Error ? error.message : error);
    return normalise(null);
  }
}

export async function saveSupportSettings(input: unknown): Promise<SupportSettings> {
  await ensureSupportSchema();
  const settings = normalise(input);
  await db.execute(sql`
    INSERT INTO scraypr_settings (key, value, updated_at)
    VALUES (${SUPPORT_ROW_KEY}, ${JSON.stringify(settings)}, NOW())
    ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()
  `);
  return settings;
}

/**
 * What the app is allowed to show: only enabled channels that actually carry
 * details. An empty bank account is not a donation option, it is a dead end.
 */
export function publicSupport(settings: SupportSettings) {
  const channels = settings.channels.filter((c) => {
    if (!c.enabled) return false;
    if (c.kind === "link") return Boolean(c.url);
    // Two rows, not one: an account number with no account name, or a network
    // with no address, is not something anyone can pay into.
    return c.fields.filter((f) => f.value.trim()).length >= 2;
  });
  return {
    heading: settings.heading,
    message: settings.message,
    thanks: settings.thanks,
    companyName: settings.companyName,
    companyUrl: settings.companyUrl,
    channels,
    ready: channels.length > 0,
  };
}

export type PublicSupport = ReturnType<typeof publicSupport>;
