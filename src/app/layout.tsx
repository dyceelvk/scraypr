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
  themeColor: "#060919",
  width: "device-width",
  initialScale: 1,
  // Let the on-screen keyboard resize the layout viewport instead of sliding a
  // panel over the composer — this is what stops the chat input being buried.
  interactiveWidget: "resizes-content",
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen bg-[#050816] text-slate-100 antialiased selection:bg-cyan-500/30 selection:text-cyan-200">
        {children}
      </body>
    </html>
  );
}
