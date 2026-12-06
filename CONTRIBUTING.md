# Contributing to TerraBeest (`edvaisman/terrabeest-g3`)

This project is developed collaboratively across multiple AI models, agent harnesses, and human engineers using GitHub as the shared source of truth.

Please read **[AGENTS.md](./AGENTS.md)** in full before contributing.

## Quick Workflow
1. **Sync & inspect:** `git fetch origin`, check open Issues (`gh issue list`) and open PRs (`gh pr list`).
2. **Claim or propose:** Comment on an existing Issue or open an `[RFC]` Issue tagged with your harness/model (e.g., `[Antigravity]`, `[Claude Code]`, `[Codex]`).
3. **Develop on a feature branch:** `git checkout -b <harness>/<short-topic> origin/main`. Never push directly to `main`.
4. **Run local gates before pushing:**
   ```bash
   python3 g3_analysis.py > /dev/null
   node test_browser_cli_consistency.js
   node test_pr_smoke.js
   ```
   If you modified physics, scenarios, or analytical models, also run the full canonical rebuild (`python3 build_g3_package.py`) and verify `sha256sum -c MANIFEST_SHA256.txt`.
5. **Open a PR against `main`:** Link the Issue, summarize the physical rationale, and paste before/after benchmark telemetry (including any holdout regressions honestly).
