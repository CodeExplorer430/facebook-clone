# Changelog

All notable changes to the **Facebook Web UI Simulation** are documented in this file.

## [2.4.0] — 2027-01-01

### Added
- **IndexedDB Client Media Store (`js/utils/mediaStore.js`):** Offloads uploaded photos and voice recordings out of `localStorage` (~5 MB cap) into native browser IndexedDB (`fb_clone_media_v1`) using validated `idb://` references, with in-memory ObjectURL caching for synchronous renders, automatic garbage collection on delete/unsend/reset, and portable base64 hydration/offload in `store.exportStateAsync()` / `store.importStateAsync()`.
- **100% Full-Image Offline PWA (`sw.js` `fb-clone-v2.4.0`):** Precaches 100% of JS modules, 100% of CSS stylesheets, and all 49 local images (enforced statically by `scripts/check-static.mjs`), with `200`-only caching, synchronous `event.waitUntil()`, and chained offline navigation fallback.
- **Refreshed `v2.4.0` Showcase Media (`scripts/capture-showcase.mjs`, `docs/media/`):** Regenerated `docs/media/demo.gif` and all 15 showcase screenshots (including new `persona-i18n.jpg` and `story-studio.jpg`) showcasing `v2.1`–`v2.4` features.
- **Modular Splits & Hardened Verification:** Extracted `js/state/storeNormalize.js` and `js/state/messengerModeration.js` (keeping every source file well under the 400-line warning threshold); added `tests/e2e/v24-checks.mjs` covering IndexedDB upload/reload, `#///`, `404.html`, draft isolation, combobox ARIA, reaction dock Escape, Messenger scroll, and Watch PiP handoff.

### Fixed
- **P0 Crashes & Validation:** Fixed `parseHash('#///')` crash in `router.js`; hardened `normalizeState()` against array `users`, null entries, and arbitrary `settings` keys; synced per-user persona fields in `loadInitial()` and `importState()`; added `Object.hasOwn` guards on `REACTION_BY_KEY`, `ICON_PATHS`, and `state.users`.
- **v2.3.0 Regressions & Reliability:** Fixed Post Composer draft isolation across `(uid, groupId)` and cleanup on reset/logout; fixed Reaction Dock `:focus-within` / `aria-hidden` desync on `Escape` and added outside-tap dismissal; fixed Messenger scroll snapping to top on non-count-changing re-renders, `manualUnreadThreads` persistence across routes, empty-filter fallback, and participant authorization on all thread mutations; fixed `chatDock.js` resize handler overlaying `#/messages` and dropping focus; fixed Watch auto-resume on route return, dual `AudioContext` on PiP, and Mini-Player `Open` position sync + Mute toggle; fixed `store.js` quota retry & `lastSerialized` sync; fixed `savedView.js` and `settingsView.js` `getResetGeneration()` resets; fixed deep-link repeat navigation in `watchView`/`eventsView`/`pagesView`; fixed blocked-user filtering across all remaining views + Marketplace offer error check; fixed `imageUploader.js` SVG block, double Tab stop, and parallel-drop race; fixed `messengerComposer.js` mic leak on `MediaRecorder` error, Safari quoted audio codecs, and Cancel recording; fixed `callModal.js` pre-toggled mute/camera race; fixed `login.js` Demo Login switching back to `user1`; fixed Feed `l` shortcut focus loss and `<title>` muted-thread parity.
- **WCAG AA Contrast, Mobile & Combobox A11y:** Added high-contrast `[data-theme="dark"]` `--chat-accent`/`--chat-bubble` tokens for all 5 Messenger themes (`>= 5.5:1`), darkened `.memory-banner` and status preset gradients (`.bg-preset-blue`, `.bg-preset-emerald`), raised `.msg-edited-tag` opacity, relocated `.watch-mini-player` to bottom-left (`bottom: 72px`) clear of Messenger controls/popovers/toasts, fixed `360px` `.search-dropdown` clipping, mobile Watch caption bar & `.group-card` layouts, offline `.messenger-layout` height, header/search/Command Palette/`@mention` combobox ARIA (`aria-activedescendant`, `aria-controls`, focus restoration), Story Viewer focus bounce, `<meta name="referrer" content="no-referrer">`, split `manifest.webmanifest` `"any"`/`"maskable"` icons, removed dead `.story-text-preview`, completed `@media print` rules, and reconciled `handoff.md`, `tasks.md`, `spec.md`, and `docs/ARCHITECTURE.md`.

## [2.3.0] — 2026-12-31

### Added
- **Branded `404.html` Fallback & Full PWA Installability:** Added relative-path `404.html` for GitHub Pages subpath 404s, generated `192x192` and `512x512` raster PNG PWA icons (`images/icons/icon-192.png`, `icon-512.png`) with `apple-touch-icon` links, and added `<link rel="modulepreload">` hints + OpenGraph/Twitter tags on `home.html`.
- **Classic Facebook Shell & UX Polish:** Dynamic `<title>` showing active route and live unread badge count (e.g., `(3) Messenger · Facebook UI Clone`), live `<meta name="theme-color">` sync on dark/light toggle, Post Composer draft auto-save/restore with discard control, touch long-press and `ArrowUp` keyboard trigger for the 7-reaction dock, and Arrow-key keyboard nudge for Story Studio stickers.
- **Hardened Verification Gates & Tests:** Expanded `scripts/check-static.mjs` to enforce 100% JS module precaching in `sw.js` plus protocol-relative URL and `insertAdjacentHTML`/`outerHTML` checks; auto-discovered unit tests in `scripts/verify.mjs`; added E2E gate to `deploy-pages.yml`; added real `context.setOffline(true)` reload, child-bounds overflow, valid JSON backup import round-trip, Persona two-sided Messenger, Watch deep-link category switching, and Marketplace `Max = 0` tests.

### Fixed
- **Persona Switcher & Messenger Integrity:** Resolved 1-on-1 Messenger peers dynamically via `getThreadPeerId()` across `messengerActions.js`, `messengerInfo.js`, `messagesView.js`, `chatDock.js`, and `headerPopovers.js` (fixing self-reply, self-block, and silent send drops on seeded threads when switched to `user2`/`user3`/`user8`); scoped reactions, poll votes, comment/video likes, RSVPs, blocks, and snoozes per persona; made `leaveGroupChat()` remove only the current user; fixed `"Mark as unread"` auto-clearing in 0ms; eliminated `replyTimers` leaks and double DOM rebuilds; preserved Messenger, Chat Dock, comment, reply, and Reels drafts across re-renders; guarded `#/messages/:id` and Forward modal by participant membership; excluded self from Profile Friends list; and enforced `isOwn` on inline comment editing.
- **Real Cold-Offline PWA (`sw.js`):** Registered `./sw.js` from `index.html` too, precached all 62 ES modules + CSS/HTML/icons in `CORE_ASSETS` (`fb-clone-v2.3.0`), added a `503` offline fallback `Response`, and wrapped background revalidation in `event.waitUntil()`.
- **Security, Validation & Persistence:** Allowed `;codecs=...` in `isSafeAudioUrl()` for real `MediaRecorder` voice notes; extended `sanitizeImportedUrls()` to all 12 collections plus numeric Story sticker clamping and `Object.hasOwn` prototype guards across `importState()`, `loadInitial()`, and cross-tab `storage` sync; eliminated duplicate `JSON.stringify` per store commit; stripped control characters in `UNSAFE_NAV_PROTO_RE`; fixed `richText.js` trailing punctuation, URL `#fragment` exclusion, and Unicode hashtags; fixed `watchAudio.js` `resume()`/gain ramp; and blocked `.git`/`scripts`/`tests` and fixed `HEAD` responses in `dev-server.mjs`.
- **WCAG AA Contrast, Layout & View Fixes:** Split `--fb-blue-text` (`#0052d4` light / `#6ab0ff` dark) and `--fb-red-text` (`#c41635` light / `#ff7a8f` dark) while darkening dark-mode `--fb-red` (`#c91d3b`) and light-mode `--text-muted` (`#595b5f`) for full WCAG AA contrast; fixed Post Composer `@mention` dropdown clipping; fixed Watch `#/watch/:id` category lock, playback persistence across mutations, mobile `.video-controls` wrapping, and live Mini-Player timer/audio + non-overlapping placement; fixed Marketplace `Max = 0` and Buying/Selling tab filtering; fixed `notif-1`/`notif-2` deep links (`#/post/post-3`); fixed poll-only `editPost`; fixed Events/Pages deep-link tab leaks, Private Group About copy, blocked/snoozed filtering across all views/search/palette, Search single-category full results, `@media print` 1-col light reset, Caps Lock/popover keyboard shortcut guards, toast cap/dedup, modal focus restoration, and `360px` header avatar/search fit.
- **i18n Wiring & Honesty:** Wired all 6 previously unused catalog keys (`inbox`, `unread`, `archived`, `joinGroup`, `joined`, `watchLive`), added `groupDetailView.js` and Profile route announcer translations, and documented exact i18n scope transparently (core navigation, headings, and primary controls across all 15 routes).

## [2.2.0] — 2026-12-30

### Added
- **Expanded 4-Language i18n (`js/utils/i18n.js`, `i18nEnFil.js`, `i18nEsFr.js`):** Extended English, Filipino, Español, and Français navigation, headings, and primary controls across all 15 routes, backed by an automated 100% key & placeholder parity unit test.
- **Technical Architecture Case Study (`docs/ARCHITECTURE.md`):** Portfolio-ready architecture guide with Mermaid diagrams detailing the vanilla ES-Module graph, rollback-safe reactive store, focus-preserving `renderBus.js`, CSP/XSS defense, and offline PWA lifecycle.
- **Engineering & Accessibility Safeguards:** Added automated `sw.js` `CORE_ASSETS` file-existence validation in `scripts/check-static.mjs`, SPA screen-reader route announcer (`#route-announcer`), and clean `@media print` styles in `css/polish.css`.

### Changed
- **Zero-Warning Node 24 GitHub Actions:** Upgraded `actions/checkout@v7`, `actions/setup-node@v7`, `actions/configure-pages@v6`, `actions/upload-pages-artifact@v5`, and `actions/deploy-pages@v5` across `ci.yml` and `deploy-pages.yml` (superseding Dependabot PRs #1–#5 and clearing all upstream Node 20 deprecation notices).
- **Modular Watch Refactor (`js/components/watchExtras.js`):** Extracted Reels and Picture-in-Picture Mini-Player out of `js/views/watchView.js` (bringing `watchView.js` from 397 lines down to ~260 lines).
- Bumped Service Worker cache to `fb-clone-v2.2.0` and `package.json` to `2.2.0`.

## [2.1.0] — 2026-12-30

### Added
- **Multi-User Persona Switcher & Two-Sided Messenger:** Switch active account live between seeded personas (`John Doe`, `Sarah Johnson`, `Michael Chen`, `Bianca Reyes`) via Account Menu, Settings → General, or `Ctrl+K` Command Palette (`store.switchUser()`), with dynamic two-sided 1-on-1 Messenger threads.
- **4-Language Localization (`js/utils/i18n.js`):** Live UI translation across **English (US)**, **Filipino**, **Español**, and **Français** synced from the login footer through the persistent app shell and Settings (`store.setLocale()` + dynamic `<html lang>`).
- **Interactive Multi-Slide Story Studio (`js/components/storyStudio.js`):** Build 1–4 mixed Photo/Text slides with live 9:16 preview and pointer-draggable emoji/text sticker overlays rendered in the Story Viewer.
- **Watch Upgrades (`js/views/watchView.js`, `js/utils/watchAudio.js`):** Synchronized Closed Captions (`CC` toggle), optional zero-dependency Web Audio API ambient soundscape, and a floating Picture-in-Picture Mini-Player (`PiP`).
- **Repository Hardening & Social Sharing:** Added `1200x630` Open Graph preview card (`images/og-preview.jpg`) + OG/Twitter meta tags, `.github/dependabot.yml`, `main` branch protection requiring CI `verify`, and updated offline Service Worker cache (`fb-clone-v2.1.0`).

## [2.0.0] — 2026-12-30

### Added
- **Interactive Feed Polls (`js/components/postPoll.js`):** Create 2–4 choice polls in the Post Composer, vote, switch votes, or undo with animated live percentage bars.
- **Rich `#hashtags` & `@mentions` (`js/utils/richText.js`, `js/components/mentionMenu.js`):** XSS-safe clickable `#hashtag` links (including alphanumeric tags like `#35mmFilm`), dynamic **Trending Topics** sidebar on Feed, and keyboard-navigable `@mention` autocomplete in Post Composer and comment inputs.
- **Quick-Jump Command Palette (`Ctrl+K` / `Cmd+K`) & Keyboard Shortcuts (`?`):** Instant fuzzy jump across all 15 routes, friends, groups, and actions (`js/components/commandPalette.js`, `js/components/shortcutsModal.js`), plus `j`/`k`/`l`/`c`/`n`/`d` and `g` chord shortcuts.
- **Offline-Capable Vanilla PWA (`sw.js`, `manifest.webmanifest`):** Zero-dependency Service Worker with strictly relative `./` scope for GitHub Pages subpath parity, network-first HTML navigations, stale-while-revalidate asset caching, and live online/offline banner.
- **JSON Session Export & Import Backup:** Export timestamped `.json` backups and restore validated/sanitized snapshots directly in **Settings & Privacy → Display & Accessibility**.
- **Multi-Photo Post Composer & Multi-Photo Lightbox:** Upload up to 4 photos per post (preserving PNG/WebP alpha & animated GIFs) and step through images with `Prev`/`Next` and arrow keys.
- **Permalink & Deep-Link Routes (15 Total):** Added `#/post/:id` permalink view plus parameter deep linking on `#/marketplace/:id`, `#/watch/:id`, `#/events/:id`, and `#/pages/:id`.
- **Messenger Parity Upgrades:** Group chat rename, member list & leave group, Mark Unread, Block/Unblock, date dividers, per-message clock timestamps, persistent base64 voice notes, responsive slide-over Info Drawer on `<= 1040px`, and Chat Dock draft preservation + photo attach + video call.
- **Comment & Moderation Upgrades:** Inline **Edit Comment**, **Reply Like & Delete**, **Blocked Users & Snoozed Accounts** management in Settings → Privacy, Marketplace **Min/Max Price & Condition** filters, genuine **Compact Mode** density overrides, and cross-tab `localStorage` sync.

### Fixed
- Eliminated keystroke focus loss across 9 search/filter inputs via focus-preserving `js/utils/renderBus.js`.
- Fixed header popover self-dismissal via `composedPath()`, camera/mic/interval leaks in Call/Story/Messenger/Watch modals, Watch `toggleWatchLike` crash & comment count preservation, Search Results video fields & undefined classes, Events RSVP double-counting, Profile friends list, and all 7 inverted toast messages.
- Improved WCAG AA contrast across dark-mode primary buttons, light/dark reaction labels, chat themes, and fixed z-index layering + `360px`/`390px` mobile layouts.
- Resolved Google Safe Browsing false positive with `robots.txt`, `noindex, nofollow`, `autocomplete="off"`, Google Search Console verification, and clear educational attribution.
- Upgraded GitHub Actions workflows to `actions/checkout@v5`, `actions/setup-node@v5`, and `actions/upload-pages-artifact@v4`.

## [1.0.0] — 2026-12-26

### Added
- Initial 100% vanilla HTML5, modular CSS3, and ES-Module JavaScript Facebook platform simulation (`index.html`, `home.html`, 14 initial views, 3-pane Messenger, 7-reaction hover dock, native image uploader, self-hosted attributed local photography, GitHub Actions CI, and GitHub Pages deployment).
