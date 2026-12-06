# Skills Index (GENERATED — do not hand-edit)

> Regenerate: `python scripts/index_skills.py --render`.
> 4 skill(s) registered.

| Skill | Status | Kind | Summary | Tags |
|---|---|---|---|---|
| [`dispatch-system`](skills/dispatch-system/) | stable | bundle | Portable job-state tracker — folder-is-the-registry, yaml state blocks, validated transitions, one command launcher (pnpm dispatch:*), filters/read/find/claim, generated views, gap detection, warn-only hooks. One-shot idempotent installer. | `dispatch` `job-tracking` `state-machine` `registry` `date-organized` `scaffolder` `hook` `launcher` |
| [`heavy-run-governor`](skills/heavy-run-governor/) | beta | skill+tool | Preflight + governor for heavy ML training and long-running jobs — an 8-gate funnel (contract → pipeline → learnability → pilot → profile → resource/GPU → training → eval) with fail-closed rules and runnable preflight scripts. | `ml` `training` `gpu` `preflight` `resource-governor` `checkpoint` `reproducibility` `long-running-jobs` |
| [`notes-system`](skills/notes-system/) | stable | bundle | Portable shift-log — one note per handoff, generated router, semantic keep/archive, guard hook. | `handoff` `shift-log` `context-management` `scaffolder` `hook` |
| [`spec-authoring`](skills/spec-authoring/) | experimental | skill | Write grounded, appropriately sized specifications and agent assignments with a readiness rubric. | `specifications` `planning` `agent-handoff` `requirements` |

## Install any skill

Each skill directory is self-contained. The usual install is:

```bash
# copy the skill into a target project's Claude-Code skills dir
cp -r skills/<name> <target-project>/.claude/skills/<name>
# then follow that skill's own README / SKILL.md for any tool/hook wiring
```

See each skill's `skill.yaml` `install:` line for its one-step install, and
`CONTRIBUTING.md` to add a new skill.
