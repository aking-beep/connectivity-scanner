// Core connectivity scan: DNS → TCP/TLS → HTTP → header + hygiene analysis.
// Runs in the Node runtime. No third-party network libraries.

import net from "node:net";
import tls from "node:tls";
import { randomBytes } from "node:crypto";
import type {
  CategoryResult,
  CheckCategory,
  CheckResult,
  Recommendation,
  ScanReport,
  TlsInfo,
} from "./types";
import { assertPublicHost, normalizeTarget } from "./ssrf";
import { overallScore, scoreCategory } from "./scoring";
import { scoreToGrade } from "./grades";

const SECURITY_HEADERS = [
  "strict-transport-security",
  "content-security-policy",
  "x-content-type-options",
  "x-frame-options",
  "referrer-policy",
  "permissions-policy",
];

function isModernTls(protocol?: string): boolean {
  return protocol === "TLSv1.2" || protocol === "TLSv1.3";
}

function parseHstsMaxAge(value: string | null): number | null {
  if (!value) return null;
  const m = value.match(/max-age\s*=\s*(\d+)/i);
  return m ? Number(m[1]) : null;
}

function tcpConnect(host: string, port: number, timeoutMs = 6000): Promise<number> {
  return new Promise((resolve, reject) => {
    const start = Date.now();
    const socket = net.connect({ host, port });
    const timer = setTimeout(() => {
      socket.destroy();
      reject(new Error(`TCP connect to ${host}:${port} timed out`));
    }, timeoutMs);
    socket.once("connect", () => {
      clearTimeout(timer);
      const ms = Date.now() - start;
      socket.destroy();
      resolve(ms);
    });
    socket.once("error", (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });
}

function inspectTls(host: string, port: number, timeoutMs = 8000): Promise<TlsInfo> {
  return new Promise((resolve) => {
    const socket = tls.connect(
      { host, port, servername: host, rejectUnauthorized: false, ALPNProtocols: ["h2", "http/1.1"] },
      () => {
        const cert = socket.getPeerCertificate();
        const protocol = socket.getProtocol() || undefined;
        const authorized = socket.authorized;
        const authError = socket.authorizationError ? String(socket.authorizationError) : undefined;
        let daysToExpiry: number | undefined;
        if (cert?.valid_to) {
          const exp = new Date(cert.valid_to).getTime();
          daysToExpiry = Math.round((exp - Date.now()) / (24 * 60 * 60 * 1000));
        }
        const info: TlsInfo = {
          enabled: true,
          protocol,
          validFrom: cert?.valid_from,
          validTo: cert?.valid_to,
          daysToExpiry,
          issuer: cert?.issuer?.O || cert?.issuer?.CN,
          subject: cert?.subject?.CN,
          hostnameMatch: authorized || !authError?.includes("HOSTNAME"),
          error: authorized ? undefined : authError,
        };
        socket.end();
        resolve(info);
      },
    );
    socket.setTimeout(timeoutMs, () => {
      socket.destroy();
      resolve({ enabled: false, error: "TLS handshake timed out" });
    });
    socket.once("error", (err) => {
      resolve({ enabled: false, error: String((err as Error).message || err) });
    });
  });
}

async function probeHttp(url: URL): Promise<{
  reachable: boolean;
  status?: number;
  statusText?: string;
  redirectChain: string[];
  server?: string;
  headers: Headers | null;
  ttfbMs?: number;
  totalMs?: number;
  error?: string;
}> {
  const redirectChain: string[] = [];
  let current = url.toString();
  const start = Date.now();
  let ttfbMs: number | undefined;
  try {
    for (let hop = 0; hop < 6; hop++) {
      let hopUrl: URL;
      try {
        hopUrl = new URL(current);
      } catch {
        return {
          reachable: false,
          redirectChain,
          headers: null,
          error: `Invalid URL in redirect chain: ${current}`,
          totalMs: Date.now() - start,
        };
      }
      if (hopUrl.protocol !== "https:" && hopUrl.protocol !== "http:") {
        return {
          reachable: false,
          redirectChain,
          headers: null,
          error: `Redirect to unsupported scheme ${hopUrl.protocol}`,
          totalMs: Date.now() - start,
        };
      }
      const hopGuard = await assertPublicHost(hopUrl.hostname);
      if (!hopGuard.ok) {
        return {
          reachable: false,
          redirectChain,
          headers: null,
          error: `Blocked redirect: ${hopGuard.error}`,
          totalMs: Date.now() - start,
        };
      }
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 12000);
      const t0 = Date.now();
      const res = await fetch(hopUrl.toString(), {
        method: "GET",
        redirect: "manual",
        signal: controller.signal,
        headers: { "user-agent": "ARC-Labs-Connectivity-Scanner/0.1 (+https://arctransformationgroup.com)" },
      });
      clearTimeout(timer);
      if (ttfbMs === undefined) ttfbMs = Date.now() - t0;
      redirectChain.push(hopUrl.toString());
      const loc = res.headers.get("location");
      if (res.status >= 300 && res.status < 400 && loc) {
        current = new URL(loc, hopUrl).toString();
        continue;
      }
      return {
        reachable: true,
        status: res.status,
        statusText: res.statusText,
        redirectChain,
        server: res.headers.get("server") || undefined,
        headers: res.headers,
        ttfbMs,
        totalMs: Date.now() - start,
      };
    }
    return { reachable: true, status: 310, statusText: "Too many redirects", redirectChain, headers: null };
  } catch (err) {
    return {
      reachable: false,
      redirectChain,
      headers: null,
      error: String((err as Error).message || err),
      totalMs: Date.now() - start,
    };
  }
}

function push(list: CheckResult[], c: CheckResult) {
  list.push(c);
}

export async function scanTarget(rawTarget: string): Promise<ScanReport> {
  const norm = normalizeTarget(rawTarget);
  if (!norm.ok || !norm.url || !norm.host) {
    throw new Error(norm.error || "Invalid target.");
  }
  const url = norm.url;
  const host = norm.host;
  const isHttps = url.protocol === "https:";
  const port = url.port ? Number(url.port) : isHttps ? 443 : 80;

  const dnsStart = Date.now();
  const guard = await assertPublicHost(host);
  const dnsMs = Date.now() - dnsStart;
  if (!guard.ok) throw new Error(guard.error);
  const addresses = guard.addresses;

  // Probe TCP, TLS, HTTP.
  let connectMs: number | undefined;
  let tcpError: string | undefined;
  try {
    connectMs = await tcpConnect(addresses[0], port);
  } catch (e) {
    tcpError = String((e as Error).message || e);
  }
  const tlsInfo: TlsInfo = isHttps ? await inspectTls(host, port) : { enabled: false };
  const httpUrl = new URL(url.toString());
  if (!httpUrl.pathname) httpUrl.pathname = "/";
  const http = await probeHttp(httpUrl);

  const reachability: CheckResult[] = [];
  const tlsChecks: CheckResult[] = [];
  const performance: CheckResult[] = [];
  const headers: CheckResult[] = [];
  const hygiene: CheckResult[] = [];

  // ---------- Reachability ----------
  push(reachability, {
    id: "reachability.dns",
    category: "reachability",
    label: "DNS resolves",
    status: addresses.length ? "pass" : "fail",
    detail: addresses.length ? `Resolved to ${addresses.slice(0, 3).join(", ")}` : "No DNS records.",
    weight: 1,
  });
  push(reachability, {
    id: "reachability.tcp",
    category: "reachability",
    label: `TCP connect (:${port})`,
    status: connectMs !== undefined ? "pass" : "fail",
    detail: connectMs !== undefined ? `Connected in ${connectMs} ms` : tcpError || "Could not open a TCP connection.",
    weight: 1,
  });
  push(reachability, {
    id: "reachability.http",
    category: "reachability",
    label: "HTTP responds",
    status: http.reachable ? (http.status && http.status < 500 ? "pass" : "warn") : "fail",
    detail: http.reachable
      ? `HTTP ${http.status} ${http.statusText ?? ""}`.trim()
      : http.error || "No HTTP response.",
    weight: 1.2,
  });
  push(reachability, {
    id: "reachability.final",
    category: "reachability",
    label: "Resolves to a success status",
    status: http.status && http.status >= 200 && http.status < 300 ? "pass" : http.reachable ? "warn" : "fail",
    detail:
      http.redirectChain.length > 1
        ? `${http.redirectChain.length - 1} redirect(s) → final HTTP ${http.status}`
        : `Final HTTP ${http.status ?? "—"}`,
    weight: 0.8,
  });

  // ---------- TLS ----------
  if (isHttps) {
    push(tlsChecks, {
      id: "tls.handshake",
      category: "tls",
      label: "TLS handshake succeeds",
      status: tlsInfo.enabled ? "pass" : "fail",
      detail: tlsInfo.enabled ? `Negotiated ${tlsInfo.protocol ?? "TLS"}` : tlsInfo.error || "Handshake failed.",
      weight: 1.2,
    });
    push(tlsChecks, {
      id: "tls.version",
      category: "tls",
      label: "Modern TLS version",
      status: tlsInfo.protocol ? (isModernTls(tlsInfo.protocol) ? "pass" : "fail") : "skip",
      detail: tlsInfo.protocol
        ? isModernTls(tlsInfo.protocol)
          ? `Server negotiated ${tlsInfo.protocol}`
          : `${tlsInfo.protocol} is deprecated — require TLS 1.2+.`
        : "No protocol reported.",
      weight: 1,
    });
    push(tlsChecks, {
      id: "tls.hostname",
      category: "tls",
      label: "Certificate matches hostname",
      status: tlsInfo.enabled ? (tlsInfo.hostnameMatch ? "pass" : "fail") : "skip",
      detail: tlsInfo.hostnameMatch ? `CN ${tlsInfo.subject ?? host}` : tlsInfo.error || "Hostname mismatch.",
      weight: 1,
    });
    const days = tlsInfo.daysToExpiry;
    push(tlsChecks, {
      id: "tls.expiry",
      category: "tls",
      label: "Certificate not near expiry",
      status: days === undefined ? "skip" : days < 0 ? "fail" : days < 15 ? "fail" : days < 30 ? "warn" : "pass",
      detail:
        days === undefined
          ? "No expiry data."
          : days < 0
            ? `Expired ${Math.abs(days)} day(s) ago.`
            : `Expires in ${days} day(s) (${tlsInfo.validTo ?? "?"}).`,
      weight: 0.9,
    });
  } else {
    push(tlsChecks, {
      id: "tls.none",
      category: "tls",
      label: "HTTPS available",
      status: "fail",
      detail: "Target was scanned over plain HTTP. Serve HTTPS with a valid certificate.",
      weight: 1,
    });
  }

  // ---------- Performance ----------
  if (connectMs !== undefined) {
    push(performance, {
      id: "performance.connect",
      category: "performance",
      label: "Connect latency",
      status: connectMs < 300 ? "pass" : connectMs < 800 ? "warn" : "fail",
      detail: `TCP connect took ${connectMs} ms`,
      weight: 0.8,
    });
  }
  if (http.ttfbMs !== undefined) {
    push(performance, {
      id: "performance.ttfb",
      category: "performance",
      label: "Time to first byte",
      status: http.ttfbMs < 600 ? "pass" : http.ttfbMs < 1500 ? "warn" : "fail",
      detail: `First byte in ${http.ttfbMs} ms`,
      weight: 1,
    });
  }
  if (http.totalMs !== undefined) {
    push(performance, {
      id: "performance.total",
      category: "performance",
      label: "Total response time",
      status: http.totalMs < 1500 ? "pass" : http.totalMs < 4000 ? "warn" : "fail",
      detail: `Full request/redirect chain took ${http.totalMs} ms`,
      weight: 0.7,
    });
  }

  // ---------- Security headers ----------
  const secHeaders: Record<string, string | null> = {};
  const h = http.headers;
  for (const name of SECURITY_HEADERS) {
    secHeaders[name] = h ? h.get(name) : null;
  }
  if (h) {
    const hsts = secHeaders["strict-transport-security"];
    const hstsAge = parseHstsMaxAge(hsts);
    push(headers, {
      id: "headers.hsts",
      category: "headers",
      label: "Strict-Transport-Security",
      status: !isHttps ? "skip" : !hsts ? "fail" : hstsAge !== null && hstsAge < 15_552_000 ? "warn" : "pass",
      detail: hsts
        ? hstsAge !== null && hstsAge < 15_552_000
          ? `HSTS max-age is ${hstsAge}s — use at least 15552000 (180 days).`
          : hsts
        : "HSTS header not set.",
      weight: 1.1,
    });
    const csp = secHeaders["content-security-policy"];
    const cspUnsafe = !!csp && /script-src[^;]*'unsafe-inline'/i.test(csp);
    push(headers, {
      id: "headers.csp",
      category: "headers",
      label: "Content-Security-Policy",
      status: !csp ? "warn" : cspUnsafe ? "warn" : "pass",
      detail: !csp
        ? "No CSP header — XSS surface is wider."
        : cspUnsafe
          ? "CSP present but script-src allows 'unsafe-inline'."
          : "CSP present.",
      weight: 1,
    });
    push(headers, {
      id: "headers.nosniff",
      category: "headers",
      label: "X-Content-Type-Options",
      status: (secHeaders["x-content-type-options"] || "").toLowerCase().includes("nosniff") ? "pass" : "warn",
      detail: secHeaders["x-content-type-options"] || "Set to `nosniff` to stop MIME sniffing.",
      weight: 0.7,
    });
    push(headers, {
      id: "headers.frame",
      category: "headers",
      label: "X-Frame-Options / frame-ancestors",
      status:
        secHeaders["x-frame-options"] ||
        (secHeaders["content-security-policy"] || "").includes("frame-ancestors")
          ? "pass"
          : "warn",
      detail: secHeaders["x-frame-options"] || "No clickjacking protection detected.",
      weight: 0.8,
    });
    push(headers, {
      id: "headers.referrer",
      category: "headers",
      label: "Referrer-Policy",
      status: secHeaders["referrer-policy"] ? "pass" : "warn",
      detail: secHeaders["referrer-policy"] || "No Referrer-Policy — referrers may leak.",
      weight: 0.6,
    });
    push(headers, {
      id: "headers.permissions",
      category: "headers",
      label: "Permissions-Policy",
      status: secHeaders["permissions-policy"] ? "pass" : "warn",
      detail: secHeaders["permissions-policy"]
        ? "Permissions-Policy present."
        : "No Permissions-Policy — browser features are unrestricted.",
      weight: 0.5,
    });
  }

  // ---------- Hygiene ----------
  if (h) {
    const startedHttp = http.redirectChain[0]?.startsWith("http://");
    const endedHttps = http.redirectChain[http.redirectChain.length - 1]?.startsWith("https://");
    push(hygiene, {
      id: "hygiene.https-redirect",
      category: "hygiene",
      label: "HTTP upgrades to HTTPS",
      status: isHttps ? "pass" : startedHttp && endedHttps ? "pass" : "warn",
      detail: isHttps ? "Scanned over HTTPS." : startedHttp && endedHttps ? "HTTP redirected to HTTPS." : "No HTTP→HTTPS upgrade seen.",
      weight: 0.8,
    });
    const server = http.server || "";
    const leaksVersion = /\d+\.\d+/.test(server);
    push(hygiene, {
      id: "hygiene.server-banner",
      category: "hygiene",
      label: "No version banner leak",
      status: !server ? "pass" : leaksVersion ? "warn" : "pass",
      detail: server ? `Server: ${server}` : "No Server header exposed.",
      weight: 0.5,
    });
    const acao = h.get("access-control-allow-origin");
    const acac = h.get("access-control-allow-credentials");
    push(hygiene, {
      id: "hygiene.cors",
      category: "hygiene",
      label: "CORS not wildcard-with-credentials",
      status: acao === "*" && (acac || "").toLowerCase() === "true" ? "fail" : "pass",
      detail:
        acao === "*" && (acac || "").toLowerCase() === "true"
          ? "Wildcard origin with credentials — unsafe."
          : acao
            ? `Access-Control-Allow-Origin: ${acao}`
            : "No permissive CORS detected.",
      weight: 0.7,
    });
  }

  const categoryInputs: Array<[CheckCategory, CheckResult[]]> = [
    ["reachability", reachability],
    ["tls", tlsChecks],
    ["performance", performance],
    ["headers", headers],
    ["hygiene", hygiene],
  ];
  const categories: CategoryResult[] = categoryInputs.map(([cat, checks]) => scoreCategory(cat, checks));
  const score = overallScore(categories);
  const grade = scoreToGrade(score);

  const recommendations = buildRecommendations(categories);
  const nextSteps = buildNextSteps(categories, isHttps);

  return {
    id: "scan_" + randomBytes(8).toString("hex"),
    target: rawTarget.trim(),
    host,
    finalUrl: http.redirectChain[http.redirectChain.length - 1] || url.toString(),
    createdAt: new Date().toISOString().slice(0, 19).replace("T", " ") + " UTC",
    overall: { score, grade },
    categories,
    recommendations,
    http: {
      reachable: http.reachable,
      status: http.status,
      statusText: http.statusText,
      redirectChain: http.redirectChain,
      server: http.server,
      securityHeaders: secHeaders,
    },
    tls: tlsInfo,
    timing: { connectMs, ttfbMs: http.ttfbMs, totalMs: http.totalMs, dnsMs },
    dns: { resolved: addresses.length > 0, addresses },
    nextSteps,
  };
}

function buildRecommendations(categories: CategoryResult[]): Recommendation[] {
  const recs: Recommendation[] = [];
  const fixes: Record<string, Omit<Recommendation, "checkId" | "issue">> = {
    "tls.none": {
      priority: "high",
      title: "Serve the site over HTTPS",
      why: "Plain HTTP exposes traffic to interception and tampering.",
      fix: "Provision a TLS certificate (e.g. Let's Encrypt / your CDN) and redirect all HTTP traffic to HTTPS.",
    },
    "tls.handshake": {
      priority: "high",
      title: "Fix the TLS handshake",
      why: "Clients cannot establish a secure session with this endpoint.",
      fix: "Confirm the certificate chain, SNI, and that port 443 is open on the origin and any load balancer.",
    },
    "tls.hostname": {
      priority: "high",
      title: "Use a certificate that matches the hostname",
      why: "Browsers and APIs reject certificates that do not cover the name they connected to.",
      fix: "Issue a cert whose SAN list includes this hostname (and www/apex if you serve both).",
    },
    "tls.expiry": {
      priority: "high",
      title: "Renew the TLS certificate",
      why: "An expired or soon-to-expire certificate breaks trust and blocks clients.",
      fix: "Enable automated renewal (ACME) so certificates rotate well before expiry.",
    },
    "tls.version": {
      priority: "high",
      title: "Disable legacy TLS",
      why: "TLS < 1.2 is deprecated and vulnerable.",
      fix: "Configure the server/CDN to require TLS 1.2+ (prefer TLS 1.3).",
    },
    "headers.hsts": {
      priority: "medium",
      title: "Add Strict-Transport-Security",
      why: "HSTS forces HTTPS and prevents SSL-strip downgrade attacks.",
      fix: "Add `Strict-Transport-Security: max-age=63072000; includeSubDomains; preload`.",
    },
    "headers.csp": {
      priority: "medium",
      title: "Tighten Content-Security-Policy",
      why: "CSP is the strongest mitigation against injected scripts / XSS.",
      fix: "Start with a report-only policy, remove `'unsafe-inline'` from `script-src` (use nonces or hashes), then enforce.",
    },
    "headers.nosniff": {
      priority: "low",
      title: "Set X-Content-Type-Options",
      why: "Without nosniff, browsers may MIME-sniff responses and execute unexpected content.",
      fix: "Add `X-Content-Type-Options: nosniff`.",
    },
    "headers.frame": {
      priority: "medium",
      title: "Add clickjacking protection",
      why: "A page that can be framed is easier to overlay with a UI-redress attack.",
      fix: "Set `Content-Security-Policy: frame-ancestors 'self'` (preferred) or `X-Frame-Options: DENY`.",
    },
    "headers.referrer": {
      priority: "low",
      title: "Set Referrer-Policy",
      why: "Default referrer behavior can leak path and query data to third parties.",
      fix: "Add `Referrer-Policy: strict-origin-when-cross-origin` (or `no-referrer`).",
    },
    "headers.permissions": {
      priority: "low",
      title: "Set Permissions-Policy",
      why: "Without it, the page can use camera, geolocation, and other powerful APIs by default.",
      fix: "Add `Permissions-Policy: camera=(), microphone=(), geolocation=()` and open features you actually need.",
    },
    "hygiene.cors": {
      priority: "high",
      title: "Fix permissive CORS",
      why: "Wildcard origin combined with credentials lets any site read authenticated responses.",
      fix: "Reflect an explicit allow-list of origins; never combine `*` with `Allow-Credentials: true`.",
    },
    "hygiene.https-redirect": {
      priority: "medium",
      title: "Redirect HTTP to HTTPS",
      why: "Users and bots that hit the http:// origin should be upgraded automatically.",
      fix: "301 (or 308) every HTTP request to the HTTPS equivalent at the edge or origin.",
    },
    "hygiene.server-banner": {
      priority: "low",
      title: "Stop leaking a versioned Server banner",
      why: "Version strings help attackers pick known CVEs against your stack.",
      fix: "Configure the origin/CDN to omit version tokens from the `Server` header.",
    },
    "reachability.http": {
      priority: "high",
      title: "Restore HTTP availability",
      why: "The endpoint did not return a usable HTTP response.",
      fix: "Check the origin is up, the DNS record points to the right host, and firewalls allow inbound traffic.",
    },
    "reachability.tcp": {
      priority: "high",
      title: "Open the TCP port",
      why: "Without a TCP handshake nothing else in the scan can succeed.",
      fix: "Confirm the listener is bound, security groups / firewalls allow the port, and the resolved IP is correct.",
    },
    "reachability.final": {
      priority: "medium",
      title: "Return a success status on the canonical URL",
      why: "4xx/5xx or a long redirect chain usually means the published URL is not the one clients should hit.",
      fix: "Point DNS / redirects at a URL that returns 2xx, and keep the redirect chain to one hop when possible.",
    },
    "performance.ttfb": {
      priority: "medium",
      title: "Bring time-to-first-byte down",
      why: "Slow TTFB is what users feel as a blank page and what crawlers treat as an unhealthy origin.",
      fix: "Cache at the edge, keep origin compute warm, and check for lock contention or cold starts.",
    },
    "performance.connect": {
      priority: "low",
      title: "Reduce connect latency",
      why: "High TCP connect time usually means a distant origin or a saturated path.",
      fix: "Terminate TLS at a nearby CDN PoP and keep origin connections pooled.",
    },
  };

  for (const cat of categories) {
    for (const c of cat.checks) {
      if (c.status === "fail" || c.status === "warn") {
        const preset = fixes[c.id];
        if (preset) {
          recs.push({ checkId: c.id, issue: c.detail, ...preset });
        }
      }
    }
  }
  const rank = { high: 0, medium: 1, low: 2 };
  return recs.sort((a, b) => rank[a.priority] - rank[b.priority]).slice(0, 10);
}

function buildNextSteps(categories: CategoryResult[], isHttps: boolean): string[] {
  const steps: string[] = [];
  const failing = categories.flatMap((c) => c.checks).filter((c) => c.status === "fail");
  if (!isHttps) steps.push("Move the endpoint to HTTPS and redirect HTTP → HTTPS.");
  if (failing.length === 0) steps.push("Connectivity looks healthy — re-scan on deploys to catch regressions.");
  steps.push("Wire the CLI into CI with `--min-grade=B` to fail builds on regressions.");
  steps.push("Re-run after DNS / certificate / header changes to confirm the fix.");
  return steps.slice(0, 5);
}
