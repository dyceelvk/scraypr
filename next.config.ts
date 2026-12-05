import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /**
   * The club directory's crests and the artwork are read from `public/` at
   * request time by the API routes, not imported by a page. Vercel's file tracing
   * only ships what the server bundles reference, so those files have to be
   * declared explicitly or the directory resolves the path and still 404s.
   */
  /**
   * The floating Next.js dev badge sits on top of the mobile tab bar and eats
   * taps meant for Explore, so it stays off while we QA on a phone viewport.
   */
  devIndicators: false,

  /**
   * QA and the live preview both reach this dev server by a host other than
   * `localhost` (the sandbox proxy, plain `127.0.0.1`). Next blocks its dev
   * bundle and HMR socket for those origins, which strands the client on
   * "Restoring your session…" — so the hosts are allowed explicitly.
   */
  allowedDevOrigins: ["127.0.0.1", "*.e2b.app", "*.arena.ai"],

  outputFileTracingIncludes: {
    "/api/**": [
      "./public/data/**",
      "./public/media/scraypr/crests2/**",
    ],
  },
};

export default nextConfig;
