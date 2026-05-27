import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import { diffRollups } from "../src/diff.js";
import { toMarkdown, toSummary } from "../src/format.js";
import type { RollupReport } from "../src/types.js";

const here = fileURLToPath(new URL(".", import.meta.url));

function load(name: string): RollupReport {
  return JSON.parse(readFileSync(`${here}/../fixtures/${name}`, "utf8")) as RollupReport;
}

describe("diffRollups", () => {
  it("reports no changes when comparing a rollup to itself", () => {
    const prev = load("previous.json");
    const diff = diffRollups(prev, prev);
    expect(diff.changes).toHaveLength(0);
    expect(diff.breaking).toBe(false);
    expect(toMarkdown(diff)).toContain("No changes");
    expect(toSummary(diff)).toBe("no changes");
  });

  it("flags small day-to-day deltas as window-shift only (under 10% threshold)", () => {
    const diff = diffRollups(load("previous.json"), load("next-non-breaking.json"));
    const reasons = diff.changes.map((c) => c.reason);
    // Different date keys means rows don't match → no per-row deltas, only window shift
    expect(reasons).toContain("window-shifted");
    // No tokens/cost jumps since the keys don't overlap (different date)
    expect(reasons).not.toContain("input-tokens-jumped");
  });

  it("flags model-added (breaking) when a new model appears", () => {
    const diff = diffRollups(load("previous.json"), load("next-cost-jump.json"));
    expect(diff.added.models).toContain("claude-opus-4.5");
    expect(diff.changes.some((c) => c.reason === "model-added" && c.subject === "claude-opus-4.5")).toBe(true);
    expect(diff.breaking).toBe(true);
  });

  it("flags cost-increased (breaking) when per-row cost jumps > threshold", () => {
    const diff = diffRollups(load("previous.json"), load("next-cost-jump.json"));
    expect(diff.changes.some((c) => c.reason === "cost-increased")).toBe(true);
    expect(diff.breaking).toBe(true);
  });

  it("flags spans-jumped on per-row span growth > threshold", () => {
    const diff = diffRollups(load("previous.json"), load("next-cost-jump.json"));
    const jumps = diff.changes.filter((c) => c.reason === "spans-jumped");
    expect(jumps.length).toBeGreaterThan(0);
    expect(jumps[0].ratio).toBeGreaterThan(0.1);
  });

  it("respects --threshold option", () => {
    const high = diffRollups(load("previous.json"), load("next-cost-jump.json"), { threshold: 0.5 });
    // With 50% threshold, fewer findings should fire — but model-added still fires (independent of threshold)
    expect(high.changes.some((c) => c.reason === "model-added")).toBe(true);
    const low = diffRollups(load("previous.json"), load("next-cost-jump.json"), { threshold: 0.01 });
    // With 1% threshold, more findings should fire than at 10%.
    expect(low.changes.length).toBeGreaterThan(high.changes.length);
  });

  it("flags input-tokens-jumped and output-tokens-jumped when rows match and tokens grow", () => {
    const prev: RollupReport = {
      spans: 100,
      rows: [{ date: "2026-05-25", provider: "anthropic", model: "claude-sonnet-4", spans: 100, inputTokens: 10000, outputTokens: 5000, costUSD: 0.5 }],
      totals: { spans: 100, inputTokens: 10000, outputTokens: 5000, costUSD: 0.5 }
    };
    const next: RollupReport = {
      spans: 100,
      rows: [{ date: "2026-05-25", provider: "anthropic", model: "claude-sonnet-4", spans: 100, inputTokens: 50000, outputTokens: 25000, costUSD: 2.5 }],
      totals: { spans: 100, inputTokens: 50000, outputTokens: 25000, costUSD: 2.5 }
    };
    const diff = diffRollups(prev, next);
    const reasons = diff.changes.map((c) => c.reason);
    expect(reasons).toContain("input-tokens-jumped");
    expect(reasons).toContain("output-tokens-jumped");
    expect(reasons).toContain("cost-increased");
  });

  it("flags currency-changed", () => {
    const prev: RollupReport = {
      spans: 1,
      rows: [{ date: "2026-05-25", provider: "anthropic", model: "x", spans: 1, inputTokens: 100, outputTokens: 50, costUSD: 0.1, currency: "USD" }],
      totals: { spans: 1, inputTokens: 100, outputTokens: 50, costUSD: 0.1 }
    };
    const next: RollupReport = {
      spans: 1,
      rows: [{ date: "2026-05-25", provider: "anthropic", model: "x", spans: 1, inputTokens: 100, outputTokens: 50, costUSD: 0.1, currency: "EUR" }],
      totals: { spans: 1, inputTokens: 100, outputTokens: 50, costUSD: 0.1 }
    };
    const diff = diffRollups(prev, next);
    expect(diff.changes.some((c) => c.reason === "currency-changed")).toBe(true);
    expect(diff.breaking).toBe(true);
  });

  it("flags pricing-status-changed when allUnpriced flips", () => {
    const prev: RollupReport = {
      spans: 1,
      rows: [{ date: "2026-05-25", provider: "anthropic", model: "x", spans: 1, inputTokens: 100, outputTokens: 50, costUSD: 0, allUnpriced: true }],
      totals: { spans: 1, inputTokens: 100, outputTokens: 50, costUSD: 0 }
    };
    const next: RollupReport = {
      spans: 1,
      rows: [{ date: "2026-05-25", provider: "anthropic", model: "x", spans: 1, inputTokens: 100, outputTokens: 50, costUSD: 0.1, allUnpriced: false }],
      totals: { spans: 1, inputTokens: 100, outputTokens: 50, costUSD: 0.1 }
    };
    const diff = diffRollups(prev, next);
    expect(diff.changes.some((c) => c.reason === "pricing-status-changed")).toBe(true);
  });

  it("flags provider-added and provider-removed", () => {
    const prev: RollupReport = {
      spans: 1,
      rows: [{ date: "2026-05-25", provider: "anthropic", model: "x", spans: 1, inputTokens: 1, outputTokens: 1, costUSD: 0.01 }],
      totals: { spans: 1, inputTokens: 1, outputTokens: 1, costUSD: 0.01 }
    };
    const next: RollupReport = {
      spans: 1,
      rows: [{ date: "2026-05-25", provider: "openai", model: "y", spans: 1, inputTokens: 1, outputTokens: 1, costUSD: 0.01 }],
      totals: { spans: 1, inputTokens: 1, outputTokens: 1, costUSD: 0.01 }
    };
    const diff = diffRollups(prev, next);
    expect(diff.added.providers).toEqual(["openai"]);
    expect(diff.removed.providers).toEqual(["anthropic"]);
  });

  it("flags model-removed (breaking)", () => {
    const prev: RollupReport = {
      spans: 1,
      rows: [{ date: "2026-05-25", provider: "anthropic", model: "deprecated-model", spans: 1, inputTokens: 1, outputTokens: 1, costUSD: 0.01 }],
      totals: { spans: 1, inputTokens: 1, outputTokens: 1, costUSD: 0.01 }
    };
    const next: RollupReport = {
      spans: 0,
      rows: [],
      totals: { spans: 0, inputTokens: 0, outputTokens: 0, costUSD: 0 }
    };
    const diff = diffRollups(prev, next);
    expect(diff.removed.models).toContain("deprecated-model");
    expect(diff.breaking).toBe(true);
  });

  it("throws on malformed input", () => {
    expect(() => diffRollups(null as unknown as RollupReport, load("previous.json"))).toThrow();
    expect(() => diffRollups(load("previous.json"), {} as RollupReport)).toThrow();
    expect(() => diffRollups({ rows: "not-array" } as unknown as RollupReport, load("previous.json"))).toThrow();
  });

  it("renders Markdown with reason labels", () => {
    const diff = diffRollups(load("previous.json"), load("next-cost-jump.json"));
    const md = toMarkdown(diff);
    expect(md).toContain("**BREAKING**");
    expect(md).toContain("| change | subject | delta | detail |");
    expect(md).toContain("Model added");
    expect(md).toContain("Cost increased");
  });

  it("toSummary uses singular vs plural and BREAKING prefix", () => {
    const trivial = diffRollups(load("previous.json"), load("next-non-breaking.json"));
    expect(toSummary(trivial)).toMatch(/^\d+ changes?$/);

    const breaking = diffRollups(load("previous.json"), load("next-cost-jump.json"));
    expect(toSummary(breaking)).toMatch(/^BREAKING /);
  });
});
