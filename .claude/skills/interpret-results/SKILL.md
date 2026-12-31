---
name: interpret-results
description: "Review existing V1 findings and write interpreted reports. For V2 analysis use /analyze-genome-v2."
user-invocable: true
argument-hint: "name"
---

# Re-interpret V1 Findings

Read `profiles/<name>/v1/findings.json` and write interpreted reports to `profiles/<name>/v1/`.

For full V2 analysis with research agents, use `/analyze-genome-v2` instead.

**Arguments:**
- `$ARGUMENTS[0]` — Profile name

## Steps

1. Read `profiles/<name>/v1/findings.json`
2. Read `profiles/<name>/intake.json` if it exists
3. Write interpreted reports to `profiles/<name>/v1/`:
   - `interpreted-genetic-report.md`
   - `interpreted-disease-risk.md`
   - `interpreted-health-protocol.md`
4. Cross-reference findings, flag interactions, provide actionable takeaways
