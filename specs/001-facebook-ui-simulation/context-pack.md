# Context Pack — Spec 001: Facebook Web UI Simulation

- **Spec ID:** `001-facebook-ui-simulation`
- **Status:** `APPROVED` (Gate A authorized 2026-12-26)
- **Baseline Commit:** `e290795` (`chore: record untouched brownfield baseline`)
- **Governance:** `AGENTS.md`, `PLANS.md`, `.specify/memory/constitution.md`, AI-Driven SE Instructions v4.0
- **Data Classification:** Synthetic demo data only (zero real PII, zero backend, zero credentials).

## Brownfield Defects Identified at Baseline

1. `home.html` (599 lines) and `css/styles.css` (1,236 lines) exceeded the 500-line modularity limit.
2. Seven inline `<script>` blocks and inline `on*` handlers violated CSP/security hygiene.
3. Broken runtime logic: `notificationCounter` evaluated to `NaN`; `toggleDropdown` unwired; duplicate `oninput` attributes on `post-input`; truncated HTML string in unused `createPost()`; `toggleLike` only bound to post #1; `showStory()` relied on `alert()`.
4. Visual/asset defects: leftover debug `outline: 1px solid red` on `.sponsored-content`; Font Awesome 5 vs 6 mismatch; conflicting responsive media queries; external Font Awesome CDN dependency; ~38 MB of unoptimized local JPEG assets.

## Non-Goals

- No backend server, real authentication, OAuth, database, or real-time network messaging.
- No frontend frameworks (React/Vue/etc.), CSS preprocessors, or JS bundlers.
- No third-party hosting config outside GitHub Pages.
