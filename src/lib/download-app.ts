"use client";

/**
 * "Download Sportykit" — honest install flow.
 *
 * WHAT THIS DELIBERATELY IS NOT
 * There is no APK sitting on a server. Sportykit is a web app, and shipping a
 * hand-rolled APK that isn't signed and reviewed by Google is exactly how
 * betting apps get flagged, pulled, and blocked by Play Protect. So we do what
 * actually works on each platform:
 *   • Android / desktop Chrome / Edge → real PWA install prompt (the app then
 *     lives on the home screen and opens full-screen, like an installed app).
 *   • iOS Safari → the documented Share → "Add to Home Screen" route, because
 *     iOS has no programmatic install.
 *   • Anything else → a clear instruction, never a fake download button.
 */

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

let deferredPrompt: BeforeInstallPromptEvent | null = null;
let listening = false;

/** Called once from the app shell so we can capture the install prompt early. */
export function armInstallPrompt() {
  if (typeof window === "undefined" || listening) return;
  listening = true;
  window.addEventListener("beforeinstallprompt", (event) => {
    // Keep the event so a button press can trigger the prompt later.
    event.preventDefault();
    deferredPrompt = event as BeforeInstallPromptEvent;
  });
  window.addEventListener("appinstalled", () => {
    deferredPrompt = null;
  });
}

export type InstallOutcome = {
  kind: "prompted" | "ios" | "apk" | "already" | "manual" | "unsupported";
  message: string;
  /** Where to send the browser for a real install (APK). */
  url?: string;
};

/**
 * Are we already inside an installed shell (the Android app, or a home-screen
 * install)? A WebView does not report `display-mode: standalone`, so the shell
 * appends `SportykitApp/<version>` to its user agent — that is the tell.
 */
export function isInstalledApp(): boolean {
  if (typeof window === "undefined") return false;
  if (/ SportykitApp\//.test(window.navigator.userAgent)) return true;
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    // iOS Safari exposes this non-standard flag.
    (window.navigator as unknown as { standalone?: boolean }).standalone === true
  );
}

/** Kept for the install flow: "already installed" means the same thing. */
function isStandalone(): boolean {
  return isInstalledApp();
}

export function isIOS(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent;
  return /iPad|iPhone|iPod/.test(ua) || (ua.includes("Mac") && "ontouchend" in document);
}

/**
 * What "get the app" means on this device.
 *
 * The word "download" was doing damage here: an iPhone has nowhere to put an
 * APK, so offering one is a dead end dressed up as a button. iPhone installs by
 * Add to Home Screen, and that is what the app should say out loud.
 */
export type InstallTarget = "installed" | "ios" | "android" | "desktop";

export function installTarget(): InstallTarget {
  if (typeof window === "undefined") return "desktop";
  if (isInstalledApp()) return "installed";
  if (isIOS()) return "ios";
  if (/Android/i.test(navigator.userAgent)) return "android";
  return "desktop";
}

/** Which iOS browser this is — only Safari can add a real web app to the screen. */
export function iosBrowser(): "safari" | "chrome" | "firefox" | "edge" | "other" {
  if (typeof navigator === "undefined") return "other";
  const ua = navigator.userAgent;
  if (/CriOS/i.test(ua)) return "chrome";
  if (/FxiOS/i.test(ua)) return "firefox";
  if (/EdgiOS/i.test(ua)) return "edge";
  if (/Safari/i.test(ua) && !/Chrome|Chromium|Android/i.test(ua)) return "safari";
  return "other";
}

export function iosSafari(): boolean {
  return iosBrowser() === "safari";
}

/** The address we tell people to type — never whatever host they happen to be on. */
export const CANONICAL_HOST = "sportykit.vercel.app";

/** The three steps from a phone's own words, so nobody has to translate. */
export const IOS_STEPS = [
  "Open sportykit.vercel.app in Safari.",
  "Tap the Share button at the bottom of the screen.",
  'Choose "Add to Home Screen", then tap "Add".',
] as const;

/**
 * Label and badge for the Profile row and the banner.
 *
 * The wording is deliberately neutral ("Get the app") because the app now asks
 * which phone it is before doing anything: Android gets the APK, iPhone gets the
 * home-screen steps. The badge still says which device we think this is, so the
 * row is informative without presuming the answer.
 */
export function installCopy(): { label: string; badge: string | null; cta: string; headline: string } {
  switch (installTarget()) {
    case "ios":
      return {
        label: "Get the app",
        badge: "iPhone",
        cta: "Get app",
        headline: "Sportykit on your Home Screen",
      };
    case "android":
      return {
        label: "Get the app",
        badge: "Android",
        cta: "Get app",
        headline: "Sportykit on your phone",
      };
    case "installed":
      return { label: "App installed", badge: "Installed", cta: "Installed", headline: "Sportykit is installed" };
    default:
      return {
        label: "Get the app",
        badge: "Install",
        cta: "Get app",
        headline: "Sportykit on your desktop",
      };
  }
}

/** What each answer to "which phone?" does. */
export type PhoneChoice = "android" | "iphone" | "computer";

/** Where the Android APK lives. `device=android` tells /download to serve the file
 *  even when the browser is an iPhone — the person chose Android on purpose. */
export function apkUrl(): string {
  return "/download?device=android";
}

/** Trigger the real install flow for the current platform. */
export async function downloadApp(): Promise<InstallOutcome> {
  if (typeof window === "undefined") {
    return { kind: "unsupported", message: "Open Sportykit in a browser to install it." };
  }

  if (isStandalone()) {
    return { kind: "already", message: "Sportykit is already installed — you're using the app." };
  }

  // iOS first: it never fires `beforeinstallprompt`, so waiting for one only
  // delays the one instruction the person actually needs.
  if (isIOS()) {
    return {
      kind: "ios",
      message: iosSafari()
        ? 'Tap Share, then "Add to Home Screen". Sportykit then opens full-screen, like any other app.'
        : "iPhone installs from Safari only. Open sportykit.vercel.app in Safari, then Share → Add to Home Screen.",
    };
  }

  armInstallPrompt();
  // Give a just-armed listener a tick to receive a queued event.
  if (!deferredPrompt) await new Promise((r) => setTimeout(r, 150));

  if (deferredPrompt) {
    try {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      deferredPrompt = null;
      return choice.outcome === "accepted"
        ? { kind: "prompted", message: "Installing Sportykit… it'll appear on your home screen." }
        : { kind: "manual", message: "No problem — you can install it any time from the menu." };
    } catch {
      deferredPrompt = null;
    }
  }

  // Android (and everything that cannot use the PWA prompt) gets the real APK
  // from /download, which redirects to the current release in the R2 bucket.
  if (isAndroid()) {
    return {
      kind: "apk",
      message: "Downloading the Sportykit APK…",
      url: "/download",
    };
  }

  return {
    kind: "manual",
    message:
      'Open your browser menu (⋮ or ⋯) and choose "Install app" / "Add to Home screen" to install Sportykit.',
  };
}

function isAndroid(): boolean {
  return /Android/i.test(typeof navigator === "undefined" ? "" : navigator.userAgent);
}
