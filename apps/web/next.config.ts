import type { NextConfig } from "next";

/**
 * Security headers apply to every response. Private clinical routes also get
 * `Cache-Control: no-store` so neither the browser nor a CDN keeps a copy.
 * See docs/adr/006-pwa-serwist.md and docs/security.md.
 */
const cspDirectives = [
  "default-src 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "form-action 'self'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "style-src 'self' 'unsafe-inline'",
  "script-src 'self' 'unsafe-inline'",
  "worker-src 'self'",
  "manifest-src 'self'",
  "connect-src 'self' https://*.supabase.co https://*.supabase.in wss://*.supabase.co",
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: cspDirectives },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), browsing-topics=()" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  { key: "X-DNS-Prefetch-Control", value: "off" },
];

const NO_STORE_HEADER = [{ key: "Cache-Control", value: "private, no-store" }];
const NO_STORE_ROUTE_PATTERNS = [
  "/app/:path*",
  "/admin/:path*",
  "/onboarding/:path*",
  "/auth/:path*",
  "/api/:path*",
];

const nextConfig: NextConfig = {
  // Cache Components is off on purpose: almost every /app route is private and
  // per-user. Revisit when public knowledge pages arrive (M2). See ADR-010.
  poweredByHeader: false,
  turbopack: {
    rules: {
      "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" },
    },
  },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      ...NO_STORE_ROUTE_PATTERNS.map((source) => ({
        source,
        headers: NO_STORE_HEADER,
      })),
      {
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
        ],
      },
    ];
  },
};

export default nextConfig;
