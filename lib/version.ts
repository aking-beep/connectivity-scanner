export const SCANNER_VERSION = "0.1.0";
export const SCANNER_VERSION_LABEL = `ARC Labs ${SCANNER_VERSION}`;
export const SCANNER_UPDATED = "2026-08-11";

export const GITHUB_REPO = "https://github.com/aking-beep/connectivity-scanner";
export const GITHUB_ISSUES = `${GITHUB_REPO}/issues`;
export const GITHUB_NEW_BUG = `${GITHUB_ISSUES}/new?labels=bug`;
export const LIVE_URL = "https://connectivity-scanner.vercel.app";
export const SITE_LAB = "https://arc-website-pi-five.vercel.app/labs/connectivity-scanner";

export const CURRENT_CHECKS = [
  "DNS resolution & TCP reachability",
  "TLS handshake, protocol version & hostname match",
  "Certificate expiry window",
  "HTTP status & redirect-chain resolution (SSRF-guarded)",
  "Connect latency & time-to-first-byte",
  "HSTS / CSP / nosniff / frame / referrer / Permissions-Policy",
  "HTTP → HTTPS upgrade",
  "Server version-banner leakage",
  "Unsafe wildcard CORS detection",
  "Prioritized, copy-pasteable fixes + CLI / GitHub Action",
];
