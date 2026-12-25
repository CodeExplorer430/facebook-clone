# Technical Plan — 001: Facebook Web UI Vanilla Simulation

- **Spec Reference:** `specs/001-facebook-ui-simulation/spec.md`
- **Approved Plan:** See Gate A approved implementation plan.

## Architectural Decisions (ADRs)

- **ADR-001 (Two-Entry Shell + Hash Routing):** `index.html` handles Login/Sign-Up; `home.html` hosts persistent Facebook chrome (header, popovers, floating Messenger dock) and swaps `#app-main` via hash routes (`#/feed`, `#/profile`, `#/friends`, `#/watch`, `#/marketplace`, `#/groups`, `#/gaming`, `#/saved`) so chat windows and chrome never tear down on navigation and subpath hosting on GitHub Pages requires zero server rewrite rules.
- **ADR-002 (Native ES Modules + Zero-Dep Local HTTP Server):** Native ES modules avoid bundlers while keeping modules small (<400 lines) and directly testable under `node --test`. `scripts/dev-server.mjs` provides zero-dependency local HTTP serving with strict CSP headers and optional `/facebook-clone/` base-path simulation.
- **ADR-003 (Self-Contained Inline SVG Icon Registry):** Replacing Font Awesome 6 CDN with `js/utils/icons.js` eliminates external network/CDN failures, guarantees offline/CSP compliance, and fixes FA5/FA6 icon mismatches.
- **ADR-004 (Centralized Reactive Store with Defensive `localStorage`):** `js/state/store.js` isolates all state mutations behind pure domain actions, enabling comprehensive Node unit testing with mock storage and automatic fallback on corrupt/oversized storage.
- **ADR-005 (GitHub Pages Runtime-Only Staging):** `.github/workflows/deploy-pages.yml` runs verification first and stages only `index.html`, `home.html`, `css/`, `js/`, `images/`, and `.nojekyll` into `_site/`.
