import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "@fontsource-variable/inter";
import "@fontsource-variable/sora";
import "@fontsource-variable/jetbrains-mono";
import "./globals.css";
import "./kwov.css";

export const metadata: Metadata = {
  title: "Scraypr — Predict • Win • Enjoy",
  description:
    "Scraypr is your ultimate sports prediction companion. Explore match probabilities, AI insights, fixtures, leagues, and live predictor chat.",
  manifest: "/manifest.webmanifest",
  applicationName: "Scraypr",
  appleWebApp: { capable: true, statusBarStyle: "black-translucent", title: "Scraypr" },
  icons: {
    icon: "/scraypr-logo.svg",
    shortcut: "/scraypr-logo.svg",
    apple: "/scraypr-logo.svg",
  },
};

export const viewport: Viewport = {
  themeColor: "var(--sf-shell)",
  width: "device-width",
  initialScale: 1,
  // Let the on-screen keyboard resize the layout viewport instead of sliding a
  // panel over the composer — this is what stops the chat input being buried.
  interactiveWidget: "resizes-content",
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className="dark" data-theme="dark" suppressHydrationWarning>
      <head>
        {/* The theme is applied before the first paint, so a device set to light
            never sees a flash of the dark shell — or the other way round. */}
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var s=localStorage.getItem("scraypr.theme.v1");var t=(s==="light"||s==="dark")?s:(matchMedia("(prefers-color-scheme: light)").matches?"light":"dark");document.documentElement.dataset.theme=t;document.documentElement.classList.toggle("dark",t==="dark");}catch(e){}})();`,
          }}
        />
      </head>
      <body className="min-h-screen bg-[var(--sf-shell)] text-[var(--sf-ink)] antialiased">
        {children}
      </body>
    </html>
  );
}
