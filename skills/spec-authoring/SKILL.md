---
name: spec-authoring
description: Draft, revise, or review software specifications and the assignments agents use to author or implement them. Use for feature specs, technical contracts, acceptance criteria, spec readiness reviews, or an agent handoff that needs a clear scope and proof of completion.
---

# Spec Authoring

Write for the next reader's decision or authorized action. Use the project's terms, artifact locations, and binding conventions. Scale depth with uncertainty, blast radius, reversibility, and how independently the reader must work.

- For a small, reversible change, a brief can carry the result, relevant boundary, and completion check.
- For feature work or a handoff, specify the behavior, decisions, dependencies, and evidence the next reader needs.
- For consequential work, add measurable entry and stop conditions, approval ownership where required, and recovery or containment. For a vision or research proposal, identify what can be investigated now and what evidence or decision would make later work executable.

## Assign an agent to author the spec

Give the author the outcome and audience, artifact and destination, starting sources, scope and authority, decisions they may make, and the handoff point. If the literal request and inferred objective diverge, surface the consequential difference. Ask for a draft grounded in those sources, a proposed way to verify each material requirement, and a short list of unresolved decisions and their effects. State whether the assignment ends at the draft, includes review, or also authorizes implementation. Keep the brief as short as the existing context permits.

## Draft or revise the spec

1. **Establish authority and current state.** Check document status, revision, supersession, and local instructions. Check material current-state claims against accessible code, results, or records. Cite a path and symbol or section, adding a revision when drift matters. Identify unavailable or conflicting evidence and say what it prevents you from concluding.
2. **Resolve what changes the work.** State settled decisions and their authority. For a reversible assumption, give its basis, impact if wrong, and how to confirm it. For a reserved or consequential decision, record the owner or who must identify one, the decision needed, affected work, and trigger for resuming. Ask when an answer is needed and continue independent work within scope.
3. **Specify the outcome and obligations.** State who benefits, the intended result, and material scope boundaries. Distinguish outcome criteria, required behavior and technical contracts, and delegated design choices. For each material requirement, state the condition and expected observable result. Define interface or data semantics, compatibility, and relevant failure or recovery behavior where these affect correctness.
4. **Map obligations to proof.** Pair each material requirement or invariant with a discriminating check and expected result. Identify the fixture, baseline, environment, tolerance, or threshold when needed. Ground thresholds in a real constraint or decision. Mark proposed, observed, and pending checks clearly. Name the owner or prerequisite for evidence that needs unavailable data, approval, money, or live access.
5. **Hand off executable work.** Name the first bounded action and the result it produces. Split by meaningful dependencies, ownership, or independently checkable outcomes. For each slice, identify prerequisites, the completion check, and any step that must wait. A spec records permissions and approvals from their actual sources.

## Review and hand off

For an authoring assignment, check whether a fresh reader can find the sources, identify decisions they own, and tell what a satisfactory draft must contain. For an implementation spec, try to make a wrong implementation pass the proposed checks. Look for two plausible readings, an untested failure mode, or a stale source that changes the plan. Fix what the evidence supports. For consequential work, seek fresh review when available and record its findings and disposition.

Use the [readiness rubric and examples](references/quality-rubric.md) for a fuller review or a concrete handoff pattern. The [research and project comparison](references/research-notes.md) documents how the guidance was selected.
