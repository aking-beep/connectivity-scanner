// Shared types for the Connectivity Scanner.

export type CheckStatus = "pass" | "warn" | "fail" | "skip";

export type CheckCategory = "reachability" | "tls" | "performance" | "headers" | "hygiene";

export type Grade = "A+" | "A" | "A-" | "B+" | "B" | "B-" | "C+" | "C" | "C-" | "D" | "F";

export interface CheckResult {
  /** Stable id, e.g. "reachability.dns" */
  id: string;
  category: CheckCategory;
  label: string;
  status: CheckStatus;
  detail: string;
  /** 0..1 weight inside its category. */
  weight: number;
}

export interface CategoryResult {
  category: CheckCategory;
  label: string;
  /** 0..100 */
  score: number;
  checks: CheckResult[];
}

export interface Recommendation {
  checkId: string;
  priority: "high" | "medium" | "low";
  title: string;
  issue: string;
  why: string;
  fix: string;
}

export interface TlsInfo {
  enabled: boolean;
  protocol?: string;
  validFrom?: string;
  validTo?: string;
  daysToExpiry?: number;
  issuer?: string;
  subject?: string;
  hostnameMatch?: boolean;
  error?: string;
}

export interface TimingInfo {
  dnsMs?: number;
  connectMs?: number;
  ttfbMs?: number;
  totalMs?: number;
}

export interface ScanReport {
  id: string;
  target: string;
  host: string;
  finalUrl: string;
  createdAt: string;
  overall: { score: number; grade: Grade };
  categories: CategoryResult[];
  recommendations: Recommendation[];
  http: {
    reachable: boolean;
    status?: number;
    statusText?: string;
    redirectChain: string[];
    server?: string;
    securityHeaders: Record<string, string | null>;
  };
  tls: TlsInfo;
  timing: TimingInfo;
  dns: { resolved: boolean; addresses: string[] };
  nextSteps: string[];
}
