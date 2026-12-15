import type { NextConfig } from 'next';

// Basic security headers for every route, /api included. HSTS is already set
// by Vercel. A full Content-Security-Policy is left out on purpose: Next.js and
// Vercel Analytics inline scripts would need nonces or hashes. No CORS headers
// either: the API contract does not include them.
const SECURITY_HEADERS = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // By default `next dev` appends managed blocks (agent rules and upgrade
  // reminders) to AGENTS.md, leaving it modified in git. AGENTS.md is written by
  // hand and already points agents at node_modules/next/dist/docs/, so both are
  // turned off. With them off, `next dev` also removes any block it wrote before.
  agentRules: false,
  experimental: {
    agentUpgrade: false,
  },
  async headers() {
    return [{ source: '/:path*', headers: SECURITY_HEADERS }];
  },
};

export default nextConfig;
