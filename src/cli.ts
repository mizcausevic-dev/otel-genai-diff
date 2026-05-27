#!/usr/bin/env node
import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

import { diffRollups } from "./diff.js";
import { toMarkdown, toSummary } from "./format.js";
import type { RollupReport } from "./types.js";

type Format = "json" | "markdown" | "summary";

interface Args {
  previous?: string;
  next?: string;
  format: Format;
  threshold?: number;
  strict: boolean;
  out?: string;
  help: boolean;
}

const FORMATS: Format[] = ["json", "markdown", "summary"];

function parseArgs(argv: string[]): Args {
  const args: Args = { format: "json", strict: false, help: false };
  const positional: string[] = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "-h" || a === "--help") args.help = true;
    else if (a === "--format") {
      const v = argv[++i] as Format;
      if (!FORMATS.includes(v)) throw new Error(`--format must be one of: ${FORMATS.join(", ")}`);
      args.format = v;
    } else if (a === "--threshold") {
      const v = Number(argv[++i]);
      if (!Number.isFinite(v) || v < 0 || v > 1) throw new Error(`--threshold must be a number in [0, 1]`);
      args.threshold = v;
    } else if (a === "--strict") args.strict = true;
    else if (a === "--out") args.out = argv[++i];
    else if (!a.startsWith("-")) positional.push(a);
    else throw new Error(`Unknown option: ${a}`);
  }
  if (positional[0]) args.previous = positional[0];
  if (positional[1]) args.next = positional[1];
  return args;
}

const HELP = `otel-genai-diff — diff two otel-genai-rollup outputs

Usage:
  otel-genai-diff <previous-rollup.json> <next-rollup.json>
      [--format json|markdown|summary]
      [--threshold 0.10]
      [--strict] [--out FILE]

Threshold (default 0.10) — minimum relative delta to flag a token / span /
cost change. Pass --threshold 0.25 to flag only > 25% jumps.

Exit code:
  0 — no changes (or only non-breaking)
  1 — breaking diff (or --strict and any change)
  2 — usage / I/O error`;

export function run(argv: string[]): number {
  let args: Args;
  try {
    args = parseArgs(argv);
  } catch (e) {
    process.stderr.write(`${(e as Error).message}\n`);
    return 2;
  }
  if (args.help || !args.previous || !args.next) {
    process.stdout.write(`${HELP}\n`);
    return args.help ? 0 : 2;
  }

  let prev: RollupReport;
  let next: RollupReport;
  try {
    prev = JSON.parse(readFileSync(args.previous, "utf8")) as RollupReport;
    next = JSON.parse(readFileSync(args.next, "utf8")) as RollupReport;
  } catch (e) {
    process.stderr.write(`error reading input: ${(e as Error).message}\n`);
    return 2;
  }

  let diff;
  try {
    diff = diffRollups(prev, next, { threshold: args.threshold, strict: args.strict });
  } catch (e) {
    process.stderr.write(`${(e as Error).message}\n`);
    return 2;
  }

  let out: string;
  if (args.format === "json") out = JSON.stringify(diff, null, 2);
  else if (args.format === "markdown") out = toMarkdown(diff);
  else out = toSummary(diff);

  if (args.out) writeFileSync(args.out, `${out}\n`, "utf8");
  else process.stdout.write(`${out}\n`);

  if (diff.breaking) return 1;
  if (args.strict && diff.changes.length > 0) return 1;
  return 0;
}

const invokedDirectly =
  process.argv[1] !== undefined &&
  import.meta.url === pathToFileURL(process.argv[1]).href;

if (invokedDirectly) {
  try {
    process.exit(run(process.argv.slice(2)));
  } catch (e) {
    process.stderr.write(`fatal: ${(e as Error).message}\n`);
    process.exit(2);
  }
}
