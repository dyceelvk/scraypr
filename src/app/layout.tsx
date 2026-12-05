import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "@fontsource-variable/inter";
import "@fontsource-variable/sora";
import "@fontsource-variable/jetbrains-mono";
import "./globals.css";
import "./kwov.css";

export const metadata: Metadata = {
  /* The canonical origin. Share cards, OG images and any absolute link resolve
     against this, so the new domain is the one the world sees. */
  metadataBase: new URL("https://sportykit.vercel.app"),
  title: "Sportykit — Predict • Win • Enjoy",
  description:
    "Sportykit is your ultimate sports prediction companion. Explore match probabilities, AI insights, fixtures, leagues, and live predictor chat.",
  manifest: "/manifest.webmanifest",
  applicationName: "Sportykit",
  appleWebApp: { capable: true, statusBarStyle: "black-translucent", title: "Sportykit" },
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/sportykit-logo.svg", type: "image/svg+xml" },
    ],
    shortcut: "/icons/icon-192.png",
    /* iOS takes the home-screen icon from this tag and ignores SVG, so it has to
       be the 180px PNG or the phone invents its own square. */
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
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
