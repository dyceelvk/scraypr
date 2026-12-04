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

  outputFileTracingIncludes: {
    "/api/**": [
      "./public/data/**",
      "./public/media/scraypr/crests2/**",
    ],
  },
};

export default nextConfig;
