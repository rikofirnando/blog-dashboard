import type { NextConfig } from "next";

const siteHeaders = [
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  ...(process.env.NODE_ENV === "production"
    ? [{ key: "Strict-Transport-Security", value: "max-age=31536000" }] : []),
];
const adminHeaders = [
  { key: "Cache-Control", value: "private, no-store" },
  { key: "Referrer-Policy", value: "no-referrer" },
  { key: "Content-Security-Policy", value: "form-action 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'" },
];
const reportOnlyCsp = {
  key: "Content-Security-Policy-Report-Only",
  value: "script-src 'self' https://challenges.cloudflare.com https://cdn.gtranslate.net; frame-src 'self' https://challenges.cloudflare.com https://www.youtube-nocookie.com https://player.vimeo.com; object-src 'none'; base-uri 'none'",
};
const noIndex = { key: "X-Robots-Tag", value: "noindex, nofollow" };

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
  productionBrowserSourceMaps: false,
  serverExternalPackages: ["@node-rs/argon2", "pdfkit"],
  async redirects() {
    return [
      { source: "/portfolio", destination: "/about", permanent: true },
      { source: "/portofolio", destination: "/about", permanent: true },
    ];
  },
  async rewrites() {
    return [
      { source: "/dashboard/notifikasi", destination: "/admin/notifications" },
      { source: "/:permalink([a-z0-9-]+).html", destination: "/p/:permalink" },
    ];
  },
  async headers() {
    return [
      { source: "/:path*", headers: siteHeaders },
      {
        source: "/uploads/:path+/:file([a-f0-9-]{36}\\.pdf)",
        has: [{ type: "query", key: "preview", value: "1" }],
        missing: [{ type: "query", key: "download", value: "1" }],
        headers: [{ key: "X-Frame-Options", value: "SAMEORIGIN" }],
      },
      ...["/login", "/register", "/admin/:path*", "/dashboard/notifikasi", "/api/admin/:path*", "/api/auth/:path*"].map((source) => ({
        source, headers: [...adminHeaders, noIndex, ...(process.env.NODE_ENV === "production" ? [reportOnlyCsp] : [])],
      })),
      ...["/latihan/:path*", "/api/internal/:path*"].map((source) => ({
        source, headers: [noIndex, { key: "Cache-Control", value: "private, no-store" }],
      })),
      ...["/unduh", "/interview", "/privacy", "/latihan/:path*"].map((source) => ({ source, headers: [
        { key: "Content-Security-Policy", value: "form-action 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'" },
        ...(process.env.NODE_ENV === "production" ? [reportOnlyCsp] : []),
      ] })),
      { source: "/preview/:path*", headers: [
        { key: "Cache-Control", value: "private, no-store" },
        { key: "Referrer-Policy", value: "no-referrer" },
        { key: "X-Frame-Options", value: "SAMEORIGIN" },
        noIndex,
        ...(process.env.NODE_ENV === "production" ? [reportOnlyCsp] : []),
        { key: "Content-Security-Policy", value: "object-src 'none'; base-uri 'none'; frame-ancestors 'self'" },
      ] },
    ];
  },
};
export default config;
