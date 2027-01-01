# Changelog

All notable changes to the **Facebook Web UI Simulation** are documented in this file.

## [2.8.0] — 2027-01-02

### Added
- **100% Per-Persona State Isolation (`storeNormalize.js`, `communityActions.js`, `platformActions.js`, `socialActions.js`):** Completed per-user isolation across the final three catalog flags — `pages[].followedByUser`, `gamingStreams[].followedByUser`, and `stories[].viewedByUser` (with `appendStorySlides()` clearing `viewedByUser` so all personas see newly appended slides unread), backward-compatible with `SCHEMA_VERSION = 7`.
- **Refreshed `v2.8.0` Showcase Media (`scripts/capture-showcase.mjs`, `docs/media/`):** Regenerated `docs/media/demo.gif` and all 15 showcase screenshots featuring live Marketplace Offer cards in 3-pane Messenger alongside Dark Berry theme, Voice Note, Story Studio, Polls, Watch CC/PiP, and Mobile views; bumped `sw.js` to `fb-clone-v2.8.0` and verified `21/21` unit tests.

## [2.7.1] — 2027-01-01

### Fixed
- **Marketplace Offer Authorization & Import Hardening (`messengerActions.js`, `storeNormalize.js`, `messengerMessages.js`):** Restricted actionable Offer cards to 1-on-1 threads, enforced buyer/seller-only response authorization, blocked responses from blocked peers or on already-sold listings, validated imported `offer.sellerId`/`buyerId`/`proposedBy`/`listingId`, and URI-encoded `listingId` links.
- **Story Append UX & Counter-Offer ARIA (`communityActions.js`, `messengerMessages.js`):** Reset `story.viewed = false` when appending slides to a published story so the Stories rail ring highlights the update, synced `aria-expanded` on the Offer `Counter` toggle button, added `data-focus-key` on the counter input, expanded `v27-features.test.mjs`, and bumped `sw.js` to `fb-clone-v2.7.1`.

## [2.7.0] — 2027-01-01

### Added
- **Persisted Structured Marketplace Offer Cards in Messenger (`messengerActions.js`, `messengerMessages.js`, `marketplaceView.js`, `chatDock.js`, `v21.css`):** Making an offer on a Marketplace listing now sends a rich persisted Offer card into the 1-on-1 Messenger thread with listing thumbnail, asking vs. offered price, live status badge (`Pending`, `Countered`, `Accepted · Sold`, `Declined`), compact Chat Dock & inbox previews, and interactive **Accept / Counter / Decline** controls for the counterparty across two-sided persona switching (automatically marking the listing as Sold when accepted).
- **Per-Persona `savedItems` & `groups[].joined` Isolation (`storeNormalize.js`, `platformActions.js`, `communityActions.js`, `socialActions.js`):** Saved items (`savedByUser`) and group memberships (`groups[].joinedByUser`) are now isolated per active persona with backward-compatible `SCHEMA_VERSION = 7` normalization and cross-persona pruning when posts or listings are deleted.
- **Append Slides to Published Stories (`communityActions.js`, `storyStudio.js`, `stories.js`):** Added an `"Add slide to story"` (`+`) action inside the Story Viewer for own stories with `< 4` slides, launching Story Studio in Append Mode (`store.appendStorySlides()`) while preserving existing slides, views, and reactions up to the 4-slide cap.
- **Tests & Offline Cache:** Added unit & Playwright E2E regression suites covering two-sided Marketplace Offer negotiation, per-persona Saved/Groups isolation, and Story slide appending (`19/19` unit tests); bumped Service Worker cache to `fb-clone-v2.7.0`.

## [2.6.1] — 2027-01-01

### Fixed
- **Blocked-Owner Isolation Parity (`pagesView.js`, `searchView.js`, `groupDetailView.js`):** Filtered user-created Pages owned by blocked users in Pages and Search views, and blocked direct `#/groups/:groupId` visits to groups owned by blocked users.
- **Post-Close Upload Cleanup (`mediaStore.js`, `imageUploader.js`):** Added `deleteMediaRef(ref)` so closing an upload modal mid-compression deletes any newly persisted IndexedDB blob immediately instead of waiting for the next prune cycle.
- **Form A11y, Image Decoding & Doc Alignment (`groupsView.js`, `watchExtras.js`, `docs/ARCHITECTURE.md`, `sw.js`):** Added inline `role="alert"` validation in `openCreateGroupModal()`, added `decoding="async"` on Reels hero images, synchronized `docs/ARCHITECTURE.md` to `v2.6.1`, and bumped `sw.js` to `fb-clone-v2.6.1`.

## [2.6.0] — 2027-01-01

### Fixed
- **P1 Async Races & Messenger Flow Polish:**
  - `headerPopovers.js`: Clicking a 1-on-1 chat in the Messenger header popover while already on `#/messages` now navigates directly to `#/messages/:threadId` instead of calling `store.openChat()` into a hidden `#chat-dock`.
  - `store.js`: `store.importStateAsync()` now awaits `preloadMediaCache(state)` before calling `notify()` so subscribers re-render before the promise resolves; cross-tab `storage` sync now calls `pruneMemoryCache(state)` to revoke stale cached ObjectURLs removed by other tabs.
  - `mediaStore.js`: Added monotonic `clearGen` generation counter in `clearAllMedia()` so in-flight `hydrateMediaRef()` / `storeMediaBlob()` promises cannot re-populate `objectUrlCache` with unrevoked ObjectURLs after a reset.
  - `messagesView.js`: Reset `mobileListOpen` and `showInfoDrawer` in `syncResetGeneration()` across persona switches/resets, and auto-close the mobile Info Drawer when switching threads on compact viewports (`<= 1040px`).
  - `messengerMessages.js`: Added `playbackGen` generation guard around async voice-note `hydrateMediaRef()` playback to prevent overlapping audio or off-route playback after rapid clicks/navigation.
  - `modals.js`: Guarded `openLightbox` `idb://` async slide hydration with `list[idx] === target` to prevent rapid arrow-key navigation from flashing an older slide.
  - `chatDock.js` & `messengerComposer.js`: Preserved typed input and saved drafts when `store.sendMessage()` fails (`!res.ok`) instead of clearing before send verification.
- **P2 Contrast, Accessibility, Defensive Validation & Test Rigor:**
  - `css/tokens.css`: Raised dark-mode `--text-muted` from `#9ca0a5` (`4.27:1`) to `#a4a8ad` (**`4.65:1`** WCAG AA over `--bg-input` `#3a3b3c`).
  - `tests/e2e/v24-checks.mjs`: Replaced tautological `preservedScroll >= 0` check with a real persistent height-capped `preservedScroll > 0` assertion plus an E2E check for Messenger header popover navigation while on `#/messages`.
  - `feedView.js` & `friendsView.js`: Checked `store.sendMessage().ok` before recording birthday wishes and showing success toasts.
  - `platformActions.js` & `store.js`: Routed `logout()` draft cleanup through the store's injected `storage` backend (`clearDraftStorage`).
  - `stories.js`, `watchView.js`, `savedView.js`, `socialActions.js`: Added `aria-pressed` to Story Viewer pause/resume button, live `Playback speed Nx` `aria-label` on Watch speed toggle, `decoding="async"` on Saved thumbnails, and `hasUser()` guard in `acceptFriend()`.
  - `tests/unit/store.test.mjs`: Added unit tests covering `importStateAsync()` notify ordering, `logout()` custom storage draft cleanup, and `acceptFriend()` prototype-key rejection.
  - Bumped Service Worker cache to `fb-clone-v2.6.0` and `package.json` to `2.6.0`.

## [2.5.0] — 2027-01-01

### Added
- **Profile Block/Unblock & Symmetric Per-Persona Friendships:** Added a confirmation-guarded `Block` action directly on other users' Profile pages (`js/views/profileView.js`) and symmetric per-persona `friendshipsByUser` synchronization (`storeNormalize.js`, `socialActions.js`) so switching personas preserves reciprocal friend and friend-request states across every account.
- **Rich Messenger `@mentions` / `#hashtags` & Mobile Chat-List Toggle:** Rendered XSS-safe clickable `@mentions` and `#hashtags` inside Messenger conversation bubbles (`messengerMessages.js`), and added a responsive mobile chat-list collapse/expand toggle (`<= 700px`) so mobile users can focus full-height on active chats.
- **Full WAI-ARIA Tablist & Reaction Toolbar Keyboard Navigation:** Added `bindTablistKeyboard()` (`ArrowLeft`/`ArrowRight`/`Home`/`End`) across `feedView`, `profileView`, `groupDetailView`, and `postModals`, plus `ArrowLeft`/`ArrowRight` reaction cycling in the extracted `js/components/postReactionDock.js`.
- **Modular Headroom & Hardened Gates:** Extracted `js/components/postReactionDock.js` and `js/components/postComposerDrafts.js` (giving every handwritten source file generous `< 390`-line headroom); expanded `scripts/check-static.mjs` to enforce zero CSS external `@import`/`url()`, `sw.js` sink hygiene, and `manifest.webmanifest` `start_url`/`scope` relativity; added npm caching in CI/Pages workflows and excluded `images/CREDITS.md` from `_site/images/`; added `11` baseline local image attribution rows to `images/CREDITS.md`; deepened unit & Playwright E2E regression tests (IndexedDB async export/import round-trip, dark-mode Chat Dock contrast, Profile Block/Unblock isolation, ZWJ emoji safety, and `storeNormalize` corruption hardening).

### Fixed
- **P0 Dark-Mode Contrast & State Normalization:** Fixed dark-mode floating Chat Dock outgoing bubbles using pastel `--chat-accent` (`1.42:1`–`1.67:1`) instead of WCAG AA `--chat-bubble` (`css/overlays.css`, `js/components/chatDock.js`); hardened `normalizeState()`, `savePersonaSnapshot()`, and `syncPersonaFields()` against corrupt `blockedByUser`/`snoozedByUser`/`friendships` fields without wiping active persona blocks.
- **P1 IndexedDB Leaks, Blocked-User Isolation & UI Bugs:** Deduplicated concurrent `hydrateMediaRef()` calls, made `openDb()` retryable after transient failure, extended `mediaStore.js` to all 12 state collections, and triggered `pruneUnusedMedia()` on `editPost`, `updateFullProfile`, `importState*`, and canceled upload modals; closed blocked-user leaks across Stories (plus `sendMessage().ok` guard), Post Comments/Replies, `@mention` autocomplete, Shared Post embeds, Reels comments, Header Search, Notifications & Messenger popovers/unread counts, Marketplace deep-links & Saved counts, Feed Friend Request badge, Groups, Forward modal, and Reaction Breakdown; fixed `>= 60s` voice note duration formatting (`formatDuration`), ZWJ quick-emoji UTF-16 splitting, mobile offline Messenger height (`css/v21.css`), invisible Global Search `.search-result-item.active` highlight, Messenger filter-switch param retention, live Story Viewer reaction button state, Post Composer background swatch active state, Watch self-follow & `idb://` canvas thumbs, per-persona `createPage` ownership & `createEvent` `rsvpsByUser`, `sw.js` `event.waitUntil()` on navigation caching + `ignoreSearch` + omitting `og-preview.jpg` from runtime precache (`fb-clone-v2.5.0`), and inline SVG logo on `404.html`.
- **P2/P3 Accessibility, Contrast & Mobile Polish:** Raised dark-mode `--text-muted` to `#9ca0a5` (`5.65:1` on `#242526`), eliminated phantom `.sr-only` file-input Tab stops and converted `Import JSON` to a keyboard-accessible `<button>`, synced `aria-pressed`/`aria-expanded`/`aria-activedescendant`, exposed `.msg-hover-actions` on touch devices (`hover: none`), wrapped `.saved-item-card` on `<= 480px`, removed dead `.composer-textarea` CSS, cleared Marketplace deep-link param on category click, fixed `feedView` Birthday fallback, `messagesView` case-insensitive cleanup, Watch real clipboard copy, `login.js` & `gamingView.js` `reducedMotion` parity, Messenger popover recency sorting, `decoding="async"` consistency, and seeded reply defaults.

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
