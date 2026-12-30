# Changelog

All notable changes to the **Facebook Web UI Simulation** are documented in this file.

## [2.2.0] — 2026-12-30

### Added
- **100% 4-Language i18n Across All 15 Views (`js/utils/i18n.js`, `i18nEnFil.js`, `i18nEsFr.js`):** Extended English, Filipino, Español, and Français translations to Messenger, Marketplace, Watch/Reels, Groups, Gaming, Events, Memories, Pages, Saved, Friends, Profile, Search, Settings, and Post Permalink, backed by an automated 100% key & placeholder parity unit test.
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
