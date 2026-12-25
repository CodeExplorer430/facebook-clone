# Ordered Task List — 001: Facebook Web UI Vanilla Simulation

| ID | Task | Requirements | Status |
|---|---|---|---|
| T-001 | Initialize Git, commit untouched baseline (`e290795`), optimize 13 JPEGs in-place (38 MB → 508 KB) | NFR-005 | Done |
| T-002 | Create v4.0 harness (`AGENTS.md`, `PLANS.md`, constitution, `specs/001-*`, repo docs) | Gate A/B0 | Done |
| T-003 | Replace `css/styles.css` with modular theme-aware CSS (`tokens`, `base`, `login`, `shell`, `stories`, `feed`, `views`, `overlays`, `responsive`) | NFR-004, NFR-006, NFR-007 | Done |
| T-004 | Build `js/utils/dom.js`, `js/utils/icons.js`, `js/data/seed*.js`, `js/state/*`, `js/router.js` | FR-002, NFR-001, NFR-003, NFR-008 | Done |
| T-005 | Implement `index.html` + `js/login.js` | FR-001, NFR-002, NFR-003 | Done |
| T-006 | Implement `home.html` + `js/app.js` + shared components (`header`, `headerSearch`, `postCard`, `postComposer`, `stories`, `chatDock`, `modals`) | FR-002..FR-007, FR-015 | Done |
| T-007 | Implement all 8 views (`feed`, `profile`, `friends`, `watch`, `marketplace`, `groups`, `gaming`, `saved`) | FR-008..FR-014 | Done |
| T-008 | Add `package.json`, dev server, static/size checks, unit tests, Playwright E2E suite, and GitHub Actions workflows | NFR-001..NFR-008 | Done |
| T-009 | Execute `npm run verify` on final candidate, inspect rendered screenshots, record `handoff.md` and `walkthrough.md` | Gate B1 | Done |
| T-010 | *(HELD until human go-ahead)* Create public GitHub repo `CodeExplorer430/facebook-clone`, push `main`, enable GitHub Pages, run Gate D smoke test | Gate B2/C/D | Held — Awaiting Human Go-Ahead |
