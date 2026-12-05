/**
 * Outbound mail, sent from the RielOS domain.
 *
 * Sportykit's auth mail is not allowed to come from a generic "no-reply" address
 * nobody reads: a person who cannot sign in should be able to reply and reach a
 * human. Resend owns the `rielincos.com` domain, so this sends as
 * `support@rielincos.com` — the same address the app tells people to write to.
 *
 * The HTML is inline-styled on purpose: mail clients strip <style> blocks, and
 * the app's own design tokens mean nothing in Gmail. Small tattoos of brand:
 * the red pill button, the ink/quiet pairing, one line about why they got the
 * message.
 */

const RESEND_ENDPOINT = "https://api.resend.com/emails";

export const MAIL_FROM = process.env.MAIL_FROM || "Sportykit <support@rielincos.com>";
export const SUPPORT_EMAIL = "support@rielincos.com";
export const INFO_EMAIL = "info@rielincos.com";

export function mailConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY);
}

export interface MailInput {
  to: string;
  subject: string;
  heading: string;
  /** Paragraphs of plain text; each becomes its own <p>. */
  body: string[];
  /** Optional call to action. */
  action?: { label: string; url: string };
  /** The line under the divider — usually "why you got this". */
  footer?: string;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function renderMail(input: MailInput): string {
  const paragraphs = input.body
    .map(
      (text) =>
        `<p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#3f3a45;">${escapeHtml(text)}</p>`
    )
    .join("");

  const action = input.action
    ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:6px 0 18px;"><tr><td style="border-radius:12px;background:#e8352b;">
         <a href="${escapeHtml(input.action.url)}" style="display:inline-block;padding:13px 22px;font-family:Helvetica,Arial,sans-serif;font-size:15px;font-weight:bold;color:#ffffff;text-decoration:none;border-radius:12px;">${escapeHtml(input.action.label)}</a>
       </td></tr></table>
       <p style="margin:0 0 18px;font-size:12px;line-height:1.6;color:#8a8391;word-break:break-all;">If the button does not work, paste this link into your browser:<br />${escapeHtml(input.action.url)}</p>`
    : "";

  return `<!doctype html>
<html><body style="margin:0;padding:0;background:#f4f2f5;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f2f5;padding:28px 12px;">
    <tr><td align="center">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:20px;border:1px solid #e6e2ea;overflow:hidden;">
        <tr><td style="padding:26px 26px 6px;">
          <div style="font-family:Helvetica,Arial,sans-serif;font-size:13px;font-weight:bold;letter-spacing:0.08em;text-transform:uppercase;color:#e8352b;">Sportykit</div>
          <h1 style="margin:10px 0 16px;font-family:Helvetica,Arial,sans-serif;font-size:22px;line-height:1.25;color:#1c1a20;">${escapeHtml(input.heading)}</h1>
          ${paragraphs}
          ${action}
        </td></tr>
        <tr><td style="padding:0 26px 24px;">
          <hr style="border:none;border-top:1px solid #ece8f0;margin:0 0 14px;" />
          <p style="margin:0;font-size:12px;line-height:1.6;color:#8a8391;font-family:Helvetica,Arial,sans-serif;">
            ${escapeHtml(input.footer || "You are getting this because somebody asked for it on your Sportykit account.")}<br />
            Questions? Reply to this mail, or write to ${SUPPORT_EMAIL}.
          </p>
        </td></tr>
      </table>
      <p style="margin:16px 0 0;font-size:11px;color:#a29aa8;font-family:Helvetica,Arial,sans-serif;">
        Sportykit by RielOS · sportykit.vercel.app
      </p>
    </td></tr>
  </table>
</body></html>`;
}

/** Send one mail. Returns Resend's id, or an error string — never throws. */
export async function sendMail(
  input: MailInput
): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  const key = process.env.RESEND_API_KEY;
  if (!key) return { ok: false, error: "Mail is not configured on this deployment." };

  try {
    const res = await fetch(RESEND_ENDPOINT, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: MAIL_FROM,
        to: [input.to],
        subject: input.subject,
        html: renderMail(input),
        text: [input.heading, "", ...input.body, input.action ? `\n${input.action.label}: ${input.action.url}` : ""]
          .join("\n")
          .trim(),
        reply_to: SUPPORT_EMAIL,
      }),
      cache: "no-store",
    });
    const body = (await res.json().catch(() => null)) as { id?: string; message?: string } | null;
    if (!res.ok || !body?.id) {
      return { ok: false, error: body?.message ?? `Resend returned ${res.status}` };
    }
    return { ok: true, id: body.id };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "network error" };
  }
}

/** The first mail a new member gets: their code, and a way to reach a person. */
export function welcomeMail(email: string, fullName: string, userCode: string): MailInput {
  const firstName = fullName.trim().split(/\s+/)[0] || "there";
  return {
    to: email,
    subject: `Welcome to Sportykit, ${firstName}`,
    heading: `Welcome to Sportykit, ${firstName}`,
    body: [
      `Your account is ready. This is your permanent code: ${userCode}. It identifies you in the app and, if you ever support Sportykit with that code in a transfer description, it is how we know who the contribution came from.`,
      "Keep this mail. If you ever cannot get into your account, reply to it and a person — not a robot — will answer.",
    ],
    footer: `You are getting this because an account was created with this address on Sportykit.`,
  };
}

/** The password-recovery mail, in the words a person can act on. */
export function recoveryMail(email: string, link: string): MailInput {
  return {
    to: email,
    subject: "Reset your Sportykit password",
    heading: "Choose a new Sportykit password",
    body: [
      "Somebody asked to reset the password on your Sportykit account. If that was you, the button below takes you to a page where you pick a new one.",
      "The link works once and expires shortly. Until you use it, your current password still works.",
    ],
    action: { label: "Choose a new password", url: link },
    footer: "If you did not ask for this, ignore this mail — nothing has changed on your account.",
  };
}
