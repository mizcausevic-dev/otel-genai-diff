# Security Policy

`otel-genai-diff` is a pure-transform library and CLI: it reads two JSON files and emits structured diff output. No network listener, no remote fetch, no execution of user-supplied code.

The input may include internal model identifiers, provider names, and cost figures that are sensitive in your environment. The diff output includes those values verbatim — be deliberate about where you publish the rendered diff.

## Supported versions

Only the latest tagged release is supported.

## Reporting a vulnerability

Please use GitHub Security Advisories for private disclosure:

- [Open a security advisory](https://github.com/mizcausevic-dev/otel-genai-diff/security/advisories/new)

Do not file public issues for security reports.
