# Technical Plan — 001: Facebook Web UI Vanilla Simulation

- **Spec Reference:** `specs/001-facebook-ui-simulation/spec.md`
- **Approved Plan:** See Gate A approved implementation plan.

## Architectural Decisions (ADRs)

- **ADR-001 (Two-Entry Shell + Hash Routing + 404 Fallback):** `index.html` handles Login/Sign-Up; `home.html` hosts persistent Facebook chrome (header, popovers, floating Messenger dock) and swaps `#app-main` across all 15 hash routes (`#/feed`, `#/post/:id`, `#/messages/:id`, `#/profile/:id`, `#/friends`, `#/watch/:id`, `#/marketplace/:id`, `#/groups/:id`, `#/gaming`, `#/events/:id`, `#/memories`, `#/pages/:id`, `#/search/:query`, `#/saved`, `#/settings`) so chat windows and chrome never tear down on navigation and subpath hosting on GitHub Pages requires zero server rewrite rules; `404.html` provides a branded relative fallback for invalid subpaths.
- **ADR-002 (Native ES Modules + Zero-Dep Local HTTP Server):** Native ES modules avoid bundlers while keeping modules small (<400 lines) and directly testable under `node --test`. `scripts/dev-server.mjs` provides zero-dependency local HTTP serving with strict CSP headers, dotfile/dev-dir isolation, `HEAD` support, and optional `/facebook-clone/` base-path simulation.
- **ADR-003 (Self-Contained Inline SVG Icon Registry):** Replacing Font Awesome 6 CDN with `js/utils/icons.js` eliminates external network/CDN failures, guarantees offline/CSP compliance, and fixes FA5/FA6 icon mismatches.
- **ADR-004 (Centralized Reactive Store with Defensive `localStorage`):** `js/state/store.js` isolates all state mutations behind pure domain actions with per-user persona scoping, 12-collection URL sanitization, numeric sticker clamping, and automatic fallback on corrupt/oversized storage.
- **ADR-005 (GitHub Pages E2E-Gated Runtime-Only Staging):** `.github/workflows/deploy-pages.yml` runs full size, static, unit, and Playwright E2E verification first and stages only `index.html`, `home.html`, `404.html`, `sw.js`, `robots.txt`, `googlef2e437fd00f3b0ef.html`, `manifest.webmanifest`, `.nojekyll`, `css/`, `js/`, and `images/` into `_site/`.
