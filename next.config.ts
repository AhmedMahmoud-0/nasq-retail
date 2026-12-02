import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  typedRoutes: true,
  // Playwright uses 127.0.0.1 in some local setups. Next dev blocks
  // cross-origin dev assets unless the alternate hostname is allowed.
  allowedDevOrigins: ["127.0.0.1"],
};

export default nextConfig;
