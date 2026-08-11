import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { gradeRank, scoreToGrade } from "./grades";

describe("scoreToGrade", () => {
  it("maps the shared ARC Labs bands", () => {
    assert.equal(scoreToGrade(100), "A+");
    assert.equal(scoreToGrade(97), "A+");
    assert.equal(scoreToGrade(93), "A");
    assert.equal(scoreToGrade(90), "A-");
    assert.equal(scoreToGrade(83), "B");
    assert.equal(scoreToGrade(70), "C-");
    assert.equal(scoreToGrade(60), "D");
    assert.equal(scoreToGrade(59), "F");
  });
});

describe("gradeRank", () => {
  it("orders grades so --min-grade comparisons work", () => {
    assert.ok(gradeRank("A+") > gradeRank("A"));
    assert.ok(gradeRank("B") > gradeRank("C"));
    assert.ok(gradeRank("F") === 0);
    assert.equal(gradeRank("nope"), -1);
  });
});
