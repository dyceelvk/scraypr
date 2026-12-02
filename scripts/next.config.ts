import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /**
   * The club directory's crests and the artwork are read from `public/` at
   * request time by the API routes, not imported by a page. Vercel's file tracing
   * only ships what the server bundles reference, so those files have to be
   * declared explicitly or the directory resolves the path and still 404s.
   */
  outputFileTracingIncludes: {
    "/api/**": [
      "./public/data/**",
      "./public/media/scraypr/crests2/**",
    ],
  },
};

export default nextConfig;
