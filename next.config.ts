import type { NextConfig } from "next";

const siteHeaders = [
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  ...(process.env.NODE_ENV === "production"
    ? [{ key: "Strict-Transport-Security", value: "max-age=31536000" }] : []),
];
const adminHeaders = [
  { key: "Cache-Control", value: "private, no-store" },
  { key: "Referrer-Policy", value: "no-referrer" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Content-Security-Policy", value: "form-action 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'" },
];

const config: NextConfig = {
  output: "standalone",
  trailingSlash: false,
  experimental: {
    isrFlushToDisk: false,
    // Work around the Turbopack reload loop after a warm dev restart (Next.js #100251).
    turbopackFileSystemCacheForDev: false,
  },
  turbopack: { root: process.cwd() },
  poweredByHeader: false,
  serverExternalPackages: ["@node-rs/argon2", "pdfkit"],
  async redirects() {
    return [
      { source: "/portfolio", destination: "/about", permanent: true },
      { source: "/portofolio", destination: "/about", permanent: true },
    ];
  },
  async rewrites() {
    return [{ source: "/:permalink([a-z0-9-]+).html", destination: "/p/:permalink" }];
  },
  async headers() {
    return [
      { source: "/:path*", headers: siteHeaders },
      ...["/login", "/register", "/admin/:path*", "/api/admin/:path*", "/api/auth/:path*"].map((source) => ({ source, headers: adminHeaders })),
      { source: "/preview/:path*", headers: [
        { key: "Cache-Control", value: "private, no-store" },
        { key: "Referrer-Policy", value: "no-referrer" },
        { key: "X-Robots-Tag", value: "noindex, nofollow" },
        { key: "Content-Security-Policy", value: "object-src 'none'; base-uri 'none'; frame-ancestors 'self'" },
      ] },
    ];
  },
};
export default config;
