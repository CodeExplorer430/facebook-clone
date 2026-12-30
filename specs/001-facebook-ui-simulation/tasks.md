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
| T-010 | Create public GitHub repo `CodeExplorer430/facebook-clone`, push `main`, enable GitHub Pages, run Gate D smoke test | Gate B2/C/D | Done |
| T-011 | Waves 1–3 audit remediation, multi-photo composer/lightbox, deep-link permalinks, Messenger parity, contrast/a11y/CI Node 24 polish | Gate B1..D | Done |
| T-012 | Wave 4 power features (Polls, `#hashtags`/`@mentions`, JSON backup, `Ctrl+K` palette, `?` shortcuts), Offline PWA `sw.js`, CWV audit, README/media refresh & `v2.0.0` GitHub Release | Gate B1..D | Done |
| T-013 | v2.1.0 Multi-User Persona Switcher, 4-language i18n, Multi-Slide Story Studio + draggable stickers, Watch CC/Audio/Mini-Player, OG preview card, Dependabot, `main` branch protection & `v2.1.0` Release | Gate B1..D | Done |
| T-014 | v2.2.0 Zero-warning Node 24 GitHub Actions (closing PRs #1–#5), `watchExtras.js` refactor, 100% 4-lang i18n across all 15 views, `docs/ARCHITECTURE.md`, SW precache gate, `#route-announcer`, print CSS & `v2.2.0` Release | Gate B1..D | Done |
