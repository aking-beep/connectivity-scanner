// SSRF guard: normalize the target and block private / internal destinations.

import { lookup } from "node:dns/promises";

export interface NormalizedTarget {
  ok: boolean;
  error?: string;
  url?: URL;
  host?: string;
}

const BLOCKED_HOSTNAMES = new Set([
  "localhost",
  "localhost.localdomain",
  "metadata.google.internal",
  "instance-data",
  "ip6-localhost",
  "ip6-loopback",
]);

/** Accepts "example.com", "example.com:8443", or a full URL and returns a normalized https/http URL. */
export function normalizeTarget(raw: string): NormalizedTarget {
  const trimmed = (raw || "").trim();
  if (!trimmed) return { ok: false, error: "Enter a URL or hostname to scan." };
  if (trimmed.length > 2048) return { ok: false, error: "Target is too long." };

  if (/^[a-z][a-z0-9+.-]*:/i.test(trimmed) && !/^https?:\/\//i.test(trimmed)) {
    return { ok: false, error: "Only http and https targets are supported." };
  }

  let candidate = trimmed;
  if (!/^https?:\/\//i.test(candidate)) candidate = `https://${candidate}`;

  let url: URL;
  try {
    url = new URL(candidate);
  } catch {
    return { ok: false, error: "That doesn't look like a valid URL or hostname." };
  }

  if (url.protocol !== "https:" && url.protocol !== "http:") {
    return { ok: false, error: "Only http and https targets are supported." };
  }

  // Drop embedded credentials — they are never needed for a public scan.
  url.username = "";
  url.password = "";

  const host = url.hostname.toLowerCase();
  if (!host) return { ok: false, error: "That doesn't look like a valid URL or hostname." };
  if (BLOCKED_HOSTNAMES.has(host)) {
    return { ok: false, error: "Refusing to scan a local/internal hostname." };
  }
  if (host.endsWith(".local") || host.endsWith(".internal") || host.endsWith(".localhost")) {
    return { ok: false, error: "Refusing to scan a local/internal hostname." };
  }
  if (isPrivateAddress(host)) {
    return { ok: false, error: "Refusing to scan a private/internal address." };
  }

  return { ok: true, url, host };
}

function ipToParts(ip: string): number[] | null {
  const m = ip.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!m) return null;
  const parts = m.slice(1).map(Number);
  if (parts.some((p) => p > 255)) return null;
  return parts;
}

/** True when an IPv4/IPv6 address is private, loopback, link-local, or otherwise internal. */
export function isPrivateAddress(ip: string): boolean {
  const v4 = ipToParts(ip);
  if (v4) {
    const [a, b] = v4;
    if (a === 10) return true;
    if (a === 127) return true;
    if (a === 0) return true;
    if (a === 169 && b === 254) return true; // link-local + cloud metadata 169.254.169.254
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
    if (a >= 224) return true; // multicast / reserved
    return false;
  }
  const lower = ip.toLowerCase().replace(/^\[|\]$/g, "");
  if (lower === "::1" || lower === "::") return true;
  if (lower.startsWith("fe80:")) return true;
  // Unique local fc00::/7 (fc00::–fdff::)
  if (lower.includes(":") && (lower.startsWith("fc") || lower.startsWith("fd"))) return true;
  if (lower.startsWith("::ffff:")) {
    const mapped = lower.split(":").pop() || "";
    if (mapped.includes(".")) return isPrivateAddress(mapped);
  }
  return false;
}

/** Resolve the host and reject if any address is internal. Returns resolved addresses on success. */
export async function assertPublicHost(
  host: string,
): Promise<{ ok: true; addresses: string[] } | { ok: false; error: string }> {
  if (isPrivateAddress(host)) {
    return { ok: false, error: "Target is a private/internal address — refusing to scan." };
  }
  let records: { address: string }[];
  try {
    records = await lookup(host, { all: true });
  } catch {
    return { ok: false, error: `DNS lookup failed for ${host}.` };
  }
  if (!records.length) return { ok: false, error: `No DNS records for ${host}.` };
  const addresses = records.map((r) => r.address);
  if (addresses.some((a) => isPrivateAddress(a))) {
    return { ok: false, error: "Target resolves to a private/internal address — refusing to scan." };
  }
  return { ok: true, addresses };
}
