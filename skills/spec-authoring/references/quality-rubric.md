# Specification readiness rubric

Judge the artifact against its intended next action. A draft can be ready for a design decision while implementation remains blocked. Apply only the checks that affect the action. Record findings with the location, a plausible failure, and what would resolve it.

| Check | What the reviewer should be able to establish |
|---|---|
| Intent and scope | The reader can restate the result and spot a plausible out-of-scope change. Success measures serve the stated objective. |
| Evidence and authority | Material facts and decisions lead back to accessible sources. Conflicting versions, stale evidence, and unknowns have an explicit effect on the verdict. |
| Requirements and contracts | Independent readers would implement equivalent required behavior. Binding interfaces, invariants, units, defaults, and relevant error behavior are precise. Delegated choices are visible. |
| Verification | Each material obligation has a check that could fail if the obligation were broken. Required evidence is attainable or has a named dependency. Results and planned checks have distinct statuses. |
| Handoff and risk | The reader can start an authorized slice, identify work that must wait, and tell when to stop or recover. Assumptions and open decisions have a resolution path. |

Use the following scale for the **named action**. A finding that affects only a later action belongs with that action.

- **Ready** — the reader can take the named action and judge its result within current authority. Close any advisory findings where useful.
- **Ready for a bounded slice** — state the permitted slice and its proof, then identify the affected follow-on work, blocker, owner, and evidence or decision needed to resume it.
- **Blocked** — a material gap could lead to an unauthorized, wrong, or unverifiable result even in the first proposed slice. Name the prerequisite or decision and identify any useful read-only investigation that has a separate scope.

Use inspection, analysis, demonstration, or a test as appropriate. For a small spec, put the proof next to the requirement. When several tasks, versions, or reviewers reference a contract, use stable IDs or section anchors to connect **need/source → requirement → task if split → check and expected result → evidence when run**. Check in both directions for critical obligations with missing proof and tasks that serve no requirement. One end-to-end check can cover multiple obligations if its assertions show which ones it exercises.

## Adversarial review

- Reconstruct current behavior from its source. Check whether a stronger baseline, newer decision, or missing prerequisite overturns the proposal.
- Write down two plausible interpretations of a material sentence. Find an input, retry, or failure state where they produce different results.
- Look for an implementation that passes the proposed check while violating the requirement. Check the actual side effect and relevant negative cases. A collection-only test checks discovery. An HTTP success response may leave downstream delivery unproven.
- For a consequential boundary, ask what happens on partial failure, who can stop or resume, and how the outcome will be verified. Re-check affected requirements and proof after fixes.

## Examples

**Brief to a spec author.** Draft a short spec in the issue for support staff to retry failed exports safely. Inspect the export handler, existing retry tests, and current retention decision. Include the retry boundary, one failure scenario, proposed acceptance evidence, and any decision the service owner needs to resolve. Hand off the draft for review. Implementation and production access require their own scope and authority.

**Outcome, contract, and proof.** The desired outcome is fewer customer requests for help recovering a failed export. Compare support requests per 100 failed exports before and after rollout, with comparable cohorts. The retry contract requires requests with the same export ID to resolve to one stored file, even if a response was lost. In an integration fixture, commit a file, drop the response, and retry twice. Assert both retries resolve to the original file and storage still contains one file. If only a local fixture is authorized and live storage parity is required for release, mark the local implementation slice ready and state who must verify production parity before release.
