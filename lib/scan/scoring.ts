import type { CategoryResult, CheckCategory, CheckResult } from "./types";

const CATEGORY_LABELS: Record<CheckCategory, string> = {
  reachability: "Reachability",
  tls: "TLS / Certificate",
  performance: "Performance",
  headers: "Security headers",
  hygiene: "Hygiene",
};

// Overall weighting across categories (must sum to 1).
const CATEGORY_WEIGHTS: Record<CheckCategory, number> = {
  reachability: 0.3,
  tls: 0.26,
  headers: 0.22,
  performance: 0.12,
  hygiene: 0.1,
};

function statusScore(status: CheckResult["status"]): number | null {
  switch (status) {
    case "pass":
      return 1;
    case "warn":
      return 0.5;
    case "fail":
      return 0;
    default:
      return null; // skip → excluded
  }
}

export function scoreCategory(category: CheckCategory, checks: CheckResult[]): CategoryResult {
  const scored = checks
    .map((c) => ({ w: c.weight, s: statusScore(c.status) }))
    .filter((x) => x.s !== null) as { w: number; s: number }[];

  const totalWeight = scored.reduce((a, x) => a + x.w, 0);
  const score = totalWeight === 0 ? 100 : Math.round((scored.reduce((a, x) => a + x.w * x.s, 0) / totalWeight) * 100);

  return { category, label: CATEGORY_LABELS[category], score, checks };
}

export function overallScore(categories: CategoryResult[]): number {
  const present = categories.filter((c) => c.checks.some((k) => k.status !== "skip"));
  if (!present.length) return 0;
  const totalWeight = present.reduce((a, c) => a + CATEGORY_WEIGHTS[c.category], 0);
  const weighted = present.reduce((a, c) => a + CATEGORY_WEIGHTS[c.category] * c.score, 0);
  return Math.round(weighted / totalWeight);
}
