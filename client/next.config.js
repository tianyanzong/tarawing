// Browsers ignore the transport header on plain HTTP, so it is safe everywhere.
// The content policy stops framing, plugins and injected <base> or form targets;
// restricting scripts as well would need a nonce on every page.
const SECURITY_HEADERS = [
  { key: 'Content-Security-Policy', value: "frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action 'self'" },
  { key: 'Permissions-Policy', value: 'camera=(), geolocation=(), microphone=()' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Strict-Transport-Security', value: 'max-age=15552000' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'DENY' },
];

/** @type {import('next').NextConfig} */
const nextConfig = {
  // Next would otherwise write its own instructions for coding agents into
  // this folder; the project keeps its own in ../AGENTS.md.
  agentRules: false,
  reactStrictMode: true,
  poweredByHeader: false,
  async headers() {
    // API answers come from the Express server with their own headers.
    return [{ source: '/((?!api/).*)', headers: SECURITY_HEADERS }];
  },
  // `next dev` would otherwise write client/AGENTS.md; the project's own is at the root.
  agentRules: false,
  images: {
    qualities: [75, 85, 90],
    // AVIF is much smaller; browsers that cannot show it are sent WebP.
    formats: ['image/avif', 'image/webp'],
  },
  async rewrites() {
    // In dev, proxy /api/* to the Express server so the client can call
    // relative paths without CORS friction. In production, set
    // NEXT_PUBLIC_API_BASE to your deployed API origin instead and this
    // rewrite is skipped (falsy destination is fine since fetch calls
    // build absolute URLs from NEXT_PUBLIC_API_BASE when it's set).
    const apiBase = process.env.API_PROXY_TARGET || 'http://localhost:3301';
    return [{ source: '/api/:path*', destination: `${apiBase}/api/:path*` }];
  },
};
module.exports = nextConfig;
