# PLANS.md — Planning and Completion Contract

Every material change in this repository follows the AI-Driven Software Engineering v4.0 spec-driven lifecycle:

`Discover -> Baseline -> Specify -> Clarify -> Plan -> Analyze -> Authorize -> Implement -> Verify -> Reconcile -> Review -> Integrate -> Release (authorized only)`

## Required Plan Sections

1. **Goal & Context:** Exact baseline state, problem statement, explicit non-goals, and governing constraints.
2. **Confirmed Decisions & Open Risks:** Unresolved ambiguities surfaced before substantial implementation; human authority gates clearly marked.
3. **Architecture & File Boundaries:** Exact modules added, modified, or deleted, keeping handwritten source files under 500 physical lines.
4. **Verification Plan:** Exact native commands (`npm run verify`), unit/negative test coverage, responsive/accessibility checks, and manual checks.
5. **Gate & Rollback Boundaries:** Explicit distinction between local verification (Gate B1), remote integration (Gate B2), and live release (Gate C/D).

## Completion Discipline

- Never claim completion without executing `npm run verify` on the exact final candidate tree.
- Record exact commands, versions, outcomes, and residual risks in `specs/<id>/handoff.md`.
- Preserve untouched baseline history in Git; never rewrite shared history or push without explicit authorization.
