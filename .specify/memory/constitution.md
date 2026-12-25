# Project Constitution & Six-Level Control Profile

- **Project:** `facebook-clone` (Meta Facebook Web UI Vanilla Simulation)
- **Framework Baseline:** AI-Driven Software Engineering Instructions v4.0
- **Status:** Adopted for Spec 001 (Gate A approved 2026-12-26)
- **Owner:** Project Owner (`CodeExplorer430`)

## Architectural Invariants

1. **Strict Vanilla Web Runtime:** HTML5, CSS3, and native ES Modules (`type="module"`). No React/Vue/Angular/Tailwind/bundlers/runtime npm packages/external CDN links.
2. **Client-Only Simulation:** No backend server or real authentication; state persists in browser `localStorage` under versioned key `fb_clone_state_v1` with explicit Reset Demo Data recovery.
3. **Static Subpath Portability:** Every asset and navigation reference is strictly relative so the app runs identically at `/` locally and at `/facebook-clone/` on GitHub Pages.
4. **Modularity:** Handwritten first-party source files stay below 500 physical lines (400-line warning). Vendor exception: `css/normalize.css`.

## Six-Level Control Profile

| Level | Control | Priority | Status / Target | Verification Method |
|---|---|---|---|---|
| 1. Business | Approved UI simulation scope, public MIT portfolio repo, synthetic data only (zero real PII) | P0 | Required at Gate A | Spec review (`specs/001-facebook-ui-simulation/spec.md`) |
| 2. Product | Login/Sign-Up + 8 Facebook views + Messenger dock + Notifications + Search + Stories + state invariants | P0 | Required at Gate B1 | Unit tests (`tests/unit/`) + E2E (`tests/e2e/`) |
| 3. Experience | WCAG 2.2 Level AA target: keyboard access, ARIA dialogs/focus trap, Light/Dark contrast, responsive 390px–1440px, empty/error/confirm states | P1 | Required at Gate B1 | Playwright E2E responsive & a11y checks + manual review |
| 4. Quality | ISO/IEC 25010: optimized web images (<2 MB total), zero console/page/network errors, corrupt-storage recovery | P1 | Required at Gate B1 | Asset size audit + unit & E2E tests |
| 5. Code | <500 physical lines/file, zero inline scripts/`on*`, strict CSP, XSS-safe DOM rendering, zero warnings | P0/P1 | Required at Gate B1 | `scripts/check-file-sizes.mjs`, `scripts/check-static.mjs` |
| 6. Ops | Reproducible GitHub Actions CI + runtime-only GitHub Pages artifact staging + post-deploy smoke test | P1 | Required at Gate B2/C/D | `.github/workflows/ci.yml`, `deploy-pages.yml` |
| N/A Controls | Server-side DB migrations, production secrets, backend auth/RBAC, multi-region HA | N/A | Client-only static UI simulation with synthetic `localStorage` data | Documented rationale here |
