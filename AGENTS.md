# AGENTS.md — Repository Engineering Contract

This repository implements a strictly vanilla HTML5/CSS3/ES-Module JavaScript simulation of Meta's Facebook web platform, governed by the AI-Driven Software Engineering Framework v4.0.

## Authority and Scope

- **Approved Intent:** Active specifications under `specs/` and `.specify/memory/constitution.md` govern intended behavior. Code and tests show as-built state.
- **Runtime Stack Constraint (P0):** Zero frontend frameworks, zero bundlers, zero runtime npm dependencies, zero external CDN links, and zero backend services. All browser code runs as native HTML5, CSS3, and ES modules (`type="module"`).
- **Subpath Compatibility (P0):** Deployed to GitHub Pages at `/facebook-clone/`. Every HTML link, stylesheet, script, and asset path MUST be strictly relative (`./css/...`, `./js/...`, `./images/...`, `./home.html#/feed`). Never use root-absolute `/...` paths.
- **Security & Privacy (P0):**
  - Zero inline `<script>` blocks and zero inline `on*` event attributes.
  - Render all user-supplied text via `textContent` / safe DOM builders (`js/utils/dom.js`); never interpolate untrusted text into `innerHTML`.
  - Validate user-provided image URLs via `isSafeImageUrl()`.
  - Use synthetic fixtures only (`js/data/seed.js`); zero real PII or secrets.
- **Source File Size Policy (P1):** Handwritten first-party source files (`.html`, `.css`, `.js`, `.mjs`) MUST stay below **500 physical lines** (400-line warning threshold). Documented vendor exception: `css/normalize.css`.
- **Zero-Warning Policy (P1):** Verification commands MUST exit cleanly with zero errors and zero project-controlled warnings.

## Project Layout

- `index.html`, `home.html`, `404.html`, `manifest.webmanifest`, `sw.js` — Two-entry vanilla HTML shells (Login + persistent App Shell), branded 404 fallback, PWA manifest, and offline Service Worker.
- `css/` — Vendor `normalize.css` plus modular design tokens (`tokens.css`), base, login, shell, stories, feed, comments, views, gaming, messenger, community, overlays, polish, wave4, v21, and responsive rules.
- `js/utils/` — Safe DOM helpers (`dom.js`), IndexedDB client media store (`mediaStore.js`), focus-preserving view render bus (`renderBus.js`), XSS-safe `#hashtag`/`@mention` tokenizer (`richText.js`), 4-language i18n (`i18n.js`, `i18nEnFil.js`, `i18nEsFr.js`), Web Audio Watch ambient player (`watchAudio.js`), and self-contained inline SVG icon registry (`icons.js`).
- `js/data/` — Synthetic demo fixtures (`seed.js`, `seedUsers.js`, `seedPosts.js`, `seedMarketGaming.js`, `seedGroupsWatch.js`, `seedMessenger.js`, `seedExtras.js`).
- `js/state/` — Single-source-of-truth reactive store (`store.js`, `storeNormalize.js`) with modular actions (`socialActions.js`, `platformActions.js`, `messengerActions.js`, `messengerModeration.js`, `communityActions.js`), persona switching, locale persistence, `localStorage` + IndexedDB persistence, async JSON export/import backup, cross-tab sync, and reset.
- `js/router.js` — Hash router (`#/feed`, `#/post/:id`, `#/messages/:id`, `#/profile/:id`, `#/friends`, `#/watch/:id`, `#/marketplace/:id`, `#/groups/:id`, `#/gaming`, `#/saved`, `#/events/:id`, `#/memories`, `#/pages/:id`, `#/search/:query`, `#/settings`).
- `js/components/` — Persistent chrome & overlays (`header`, `headerPopovers`, `headerSearch`, `postCard`, `postPoll`, `postComments`, `postComposer`, `postModals`, `mentionMenu`, `commandPalette`, `shortcutsModal`, `imageUploader`, `emojiPicker`, `stories`, `storyStudio`, `watchExtras`, `chatDock`, `messengerComposer`, `messengerInfo`, `messengerMessages`, `callModal`, `profileEditModal`, `modals`).
- `js/views/` — Page views (`feedView`, `postView`, `messagesView`, `profileView`, `friendsView`, `watchView`, `marketplaceView`, `groupsView`, `groupDetailView`, `gamingView`, `savedView`, `eventsView`, `memoriesView`, `pagesView`, `searchView`, `settingsView`).
- `scripts/` — Zero-dependency dev server (`dev-server.mjs`) and deterministic verification gates (`verify.mjs`, `check-file-sizes.mjs`, `check-static.mjs`).
- `tests/` — Node built-in unit tests (`tests/unit/`) and Playwright headless Chrome E2E/responsive/a11y tests (`tests/e2e/`).
- `specs/` — Spec-driven delivery packages and handoff records.

## Authoritative Commands

- `npm run dev` — Serve locally via `node scripts/dev-server.mjs` at `http://127.0.0.1:4173`.
- `npm run verify` — Run all Gate B1 local verification checks (`check:sizes`, `check:static`, `test:unit`, `test:e2e`).
- `npm run check:sizes` — Enforce 500-line physical limit (400-line warning).
- `npm run check:static` — Syntax check, CSP/XSS hygiene, relative path check, asset existence check.
- `npm run test:unit` — Run `node --test tests/unit/*.test.mjs`.
- `npm run test:e2e` — Run Playwright E2E, subpath parity, responsive overflow, and accessibility suite.

## Lifecycle Gates

- **Gate A:** Approved scope, spec, plan, and task list.
- **Gate B1:** Local candidate verified via `npm run verify` with zero warnings, clean diff, and evidence recorded in `specs/<id>/handoff.md`.
- **Gate B2 / C / D:** Remote GitHub publication, hosted CI verification, GitHub Pages deployment, and live smoke check require explicit human authorization. Never self-approve merges or deployments.
