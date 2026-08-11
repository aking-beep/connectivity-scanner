import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { CheckResult } from "./types";
import { overallScore, scoreCategory } from "./scoring";

function check(partial: Partial<CheckResult> & Pick<CheckResult, "id" | "status">): CheckResult {
  return {
    category: "reachability",
    label: partial.id,
    detail: "",
    weight: 1,
    ...partial,
  };
}

describe("scoreCategory", () => {
  it("scores pass=1, warn=0.5, fail=0 and ignores skip", () => {
    const result = scoreCategory("reachability", [
      check({ id: "a", status: "pass" }),
      check({ id: "b", status: "fail" }),
      check({ id: "c", status: "skip" }),
    ]);
    assert.equal(result.score, 50);
    assert.equal(result.label, "Reachability");
  });

  it("weights checks inside the category", () => {
    const result = scoreCategory("headers", [
      check({ id: "a", status: "pass", weight: 3, category: "headers" }),
      check({ id: "b", status: "fail", weight: 1, category: "headers" }),
    ]);
    assert.equal(result.score, 75);
  });

  it("returns 100 when every check is skipped", () => {
    const result = scoreCategory("performance", [check({ id: "a", status: "skip", category: "performance" })]);
    assert.equal(result.score, 100);
  });
});

describe("overallScore", () => {
  it("weights categories and ignores all-skip categories", () => {
    const reach = scoreCategory("reachability", [check({ id: "a", status: "pass" })]);
    const tls = scoreCategory("tls", [check({ id: "b", status: "fail", category: "tls" })]);
    const headers = scoreCategory("headers", [check({ id: "c", status: "skip", category: "headers" })]);
    // present: reachability 0.3 * 100 + tls 0.26 * 0  / 0.56 ≈ 54
    assert.equal(overallScore([reach, tls, headers]), Math.round(30 / 0.56));
  });
});
