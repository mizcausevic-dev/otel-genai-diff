# Changelog

## v0.1.0 — 2026-05-26

- Initial release: `diffRollups(prev, next, opts?)` → classified diff of two `otel-genai-rollup` outputs.
- 13 change reasons across 4 dimensions (fleet, volume, economics, meta).
- 7 breaking reasons: `model-added`, `model-removed`, `cost-increased`, `input-tokens-jumped`, `output-tokens-jumped`, `spans-jumped`, `currency-changed`.
- Configurable threshold (default 10%) for token / span / cost deltas via `opts.threshold`.
- Formatters: `toMarkdown(diff)` and `toSummary(diff)`.
- CLI: `otel-genai-diff <prev.json> <next.json>` with `--format json|markdown|summary`, `--threshold N`, `--strict`, `--out FILE`.
- 3 fixtures: a baseline + a non-breaking next-day variant + a breaking variant (new model appeared, costs jumped > 70%).
- Makes the diff family a quintet across A2A / MCP / prompts / evidence / otel.
- Node 20/22 CI (lint, typecheck, coverage, build, demo, `npm audit`), AGPL-3.0-or-later, Dependabot.
