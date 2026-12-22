import type { NextConfig } from "next";

// Only directives that can't break the site: no other site may frame ours (clickjacking), no plugins, no
// <base> tag or form posting elsewhere (both are ways injected HTML steals data). Scripts and styles stay
// open because Next's inline scripts and Google Tag Manager's tags need them.
const contentSecurityPolicy = [
  "frame-ancestors 'none'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  ...(process.env.NODE_ENV === "production" ? ["upgrade-insecure-requests"] : []),
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: contentSecurityPolicy },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // The shop page's scan and photo tools use the camera (through a file input); nothing else is needed.
  { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  // Browsers ignore this over plain http (local development); Caddy sends the same in production.
  { key: "Strict-Transport-Security", value: "max-age=31536000" },
];

const nextConfig: NextConfig = {
  // Self-contained server in .next/standalone for the Docker image (Dockerfile).
  output: "standalone",
  // No "X-Powered-By: Next.js": don't tell scanners what to look for.
  poweredByHeader: false,
  experimental: {
    agentFeedback: true,
    agentUpgrade: "security",
  },
  cacheComponents: true,
  // The admin panel lives inside the dashboard now; keep old links working.
  async redirects() {
    return [{ source: "/admin", destination: "/dashboard/admin", permanent: true }]
  },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      // Print agents check this for updates; never serve a stale copy.
      { source: "/downloads/agent.json", headers: [{ key: "Cache-Control", value: "no-cache" }] },
    ]
  },
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
