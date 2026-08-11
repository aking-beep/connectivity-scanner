#!/usr/bin/env tsx
import { appendFileSync, writeFileSync } from "node:fs";
import { scanTarget } from "../lib/scan/scan";
import { reportToMarkdown } from "../lib/scan/markdown";
import { gradeRank } from "../lib/scan/grades";

function usage(): never {
  console.error(`Usage:
  npm run scan -- <url-or-host> [options]

Options:
  --json                 Print the full JSON report
  --quiet, -q            Suppress the human summary (still prints errors)
  --min-grade <grade>    Exit 1 if overall grade is below this (A+ … F)
  --report <path>        Write the JSON report to a file
  --github-output        Append grade/score/reachable to $GITHUB_OUTPUT

Examples:
  npm run scan -- https://example.com
  npm run scan -- example.com --json
  npm run scan -- example.com --min-grade=B
  npm run scan -- example.com --report report.json --github-output`);
  process.exit(2);
}

function writeGithubOutput(fields: Record<string, string>) {
  const out = process.env.GITHUB_OUTPUT;
  const body = Object.entries(fields)
    .map(([k, v]) => `${k}=${v}`)
    .join("\n") + "\n";
  if (!out) {
    process.stdout.write(body);
    return;
  }
  appendFileSync(out, body);
}

async function main() {
  const args = process.argv.slice(2);
  if (!args.length || args.includes("-h") || args.includes("--help")) usage();

  let target: string | null = null;
  let asJson = false;
  let quiet = false;
  let minGrade: string | null = null;
  let reportPath: string | null = null;
  let githubOutput = false;

  for (let i = 0; i < args.length; i++) {
    const a = args[i]!;
    if (a === "--json") asJson = true;
    else if (a === "--quiet" || a === "-q") quiet = true;
    else if (a === "--github-output") githubOutput = true;
    else if (a.startsWith("--min-grade=")) minGrade = a.slice("--min-grade=".length) || null;
    else if (a === "--min-grade") minGrade = args[++i] ?? null;
    else if (a.startsWith("--report=")) reportPath = a.slice("--report=".length) || null;
    else if (a === "--report") reportPath = args[++i] ?? null;
    else if (a.startsWith("-")) usage();
    else target = a;
  }
  if (!target) usage();

  if (minGrade && gradeRank(minGrade) < 0) {
    console.error(`Invalid --min-grade "${minGrade}". Expected one of: F D C- C C+ B- B B+ A- A A+`);
    process.exit(2);
  }

  const report = await scanTarget(target);

  if (reportPath) {
    writeFileSync(reportPath, JSON.stringify(report, null, 2));
    if (!quiet && !asJson) console.error(`Wrote report → ${reportPath}`);
  }

  if (githubOutput) {
    writeGithubOutput({
      grade: report.overall.grade,
      score: String(report.overall.score),
      reachable: String(report.http.reachable),
      host: report.host,
    });
  }

  if (!quiet) {
    if (asJson) {
      console.log(JSON.stringify(report, null, 2));
    } else {
      console.log(reportToMarkdown(report));
    }
  }

  if (minGrade) {
    if (gradeRank(report.overall.grade) < gradeRank(minGrade)) {
      console.error(`\nGrade ${report.overall.grade} is below minimum ${minGrade}`);
      process.exit(1);
    }
  }
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
