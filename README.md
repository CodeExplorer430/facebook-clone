# Facebook Web UI Simulation (Vanilla HTML, CSS & JS)

A responsive, interactive simulation of Meta's modern Facebook web platform built strictly on a **100% vanilla web stack** (HTML5, modular CSS3, and native ES Module JavaScript) — zero frontend frameworks, zero bundlers, zero runtime npm dependencies, zero external CDN links, and zero backend.

- **Live Demo (GitHub Pages):** [https://codeexplorer430.github.io/facebook-clone/](https://codeexplorer430.github.io/facebook-clone/)
- **Disclaimer:** Educational UI/UX simulation using purely synthetic demo data stored locally in your browser (`localStorage`). Not affiliated with Meta Platforms, Inc.

## Features

- **Login & Account Flows (`index.html`):** Form validation, password visibility toggle, one-click Demo Login, Create New Account modal, and Forgot Password recovery modal.
- **Persistent Facebook App Shell (`home.html`):** Fixed 56px header, global live typeahead search with clearable Recent Searches and Enter-to-Search, 2-column 9-dot Menu (All views + one-click Create shortcuts), Messenger popover with search & "See all in Messenger", Notifications popover (All/Unread, per-item read/delete, Mark All Read), and Account menu with **Settings & Privacy**, **Light & Dark Mode**, and **Reset Demo Data**.
- **Full 3-Pane Facebook Messenger (`#/messages`, `#/messages/:threadId`) & Floating Chat Dock:**
  - 1-on-1 and **Group Chats** (+ Create New Group Chat modal), thread search, and `Inbox / Unread / Groups / Archived` filters.
  - Rich messages: text, inline photos with lightbox, file attachments, and **Voice Notes** (attempts real `MediaRecorder` with automatic simulated fallback).
  - Per-message emoji reactions, Reply/Quote, Forward, Edit, Unsend, Seen receipts, Emoji Picker, and custom Quick Reaction Emoji.
  - Right **Info Drawer**: in-chat search, 5 Chat Themes, custom Quick Emoji, Nickname editor, Shared Media & Files, Mute, Archive, and Delete Chat.
  - **Voice & Video Call Modal:** Attempts real `navigator.mediaDevices.getUserMedia` with automatic simulated fallback, call timer, mic/camera toggles, and clean media track release on close.
- **14 Hash-Routed Interactive Views:**
  - **Home Feed (`#/feed`):** Stories rail (Photo & Text Story creator, 7-reaction Story Viewer), Create/Edit Post composer with native file upload dropzone, Tag Friends, Check-in Location, privacy, feelings, and background themes; 7-reaction hover/keyboard dock, tabbed Reaction Breakdown modal, Share Post modal (quoted Share-to-Feed, Messenger, Copy Link), multi-photo grids, visible threaded comments & replies, Pin/Hide/Undo/Snooze, Sponsored cards, Birthdays, Contacts, and Group Conversations.
  - **Profile (`#/profile`, `#/profile/:userId`):** Full Edit Profile modal (avatar/cover upload, bio, work, education, location, relationship, hobbies), 3×3 Photos & Friends intro grids, Pinned posts, and Posts / About / Friends / Photos / Videos tabs.
  - **Friends (`#/friends`):** Incoming requests, suggestions, searchable All Friends list with mutual friend avatars, and **Birthdays** sub-tab with inline wish form.
  - **Watch & Reels (`#/watch`):** Photo-backed HTML5 Canvas video player (`1x`/`1.5x`/`2x` speed, scrub, mute), persisted video comments, creator follow, and **9:16 Vertical Reels** tab.
  - **Marketplace (`#/marketplace`):** 5 categories (`Electronics`, `Home`, `Hobbies`, `Apparel`, `Vehicles`), max-price & sort filters, Buying/Selling tabs, Mark Sold/Available, Make Offer directly into Messenger, and Create Listing with native photo upload.
  - **Groups & Group Detail (`#/groups`, `#/groups/:groupId`):** Community feed, Discover, Your Groups, Create New Group modal, and dedicated Group Detail pages with cover banner, Discussion / Members / Media / About tabs, inline composer, and group post search.
  - **Gaming (`#/gaming`):** Authentic Facebook Gaming hub with Featured Live Stream, game filter chips, tournaments, clips, and Live Stream Viewer modal with live chat and Send Stars.
  - **Events (`#/events`):** Discover / Going / Interested / Hosting filters, Going & Interested RSVP toggles, and Create Event modal.
  - **Memories (`#/memories`):** "On This Day" throwbacks with one-click Share Memory to Feed.
  - **Pages (`#/pages`):** Discover / Following / Your Pages with Follow toggles and Create a Page modal.
  - **Full Search (`#/search/:query`):** Category-filtered search across Posts, People, Groups, Marketplace, Videos, Events, and Pages.
  - **Saved (`#/saved`):** Filterable bookmarked posts, videos, and marketplace listings.
  - **Settings & Privacy (`#/settings`):** General account settings, default privacy, Active Status, Dark Mode, Compact Mode, Reduced Motion, Activity Log, and Reset Demo Data.
- **Self-Hosted Free-Licensed Media:** 62 verified local assets (`1,309 KB` total) with zero external runtime image requests and full attributions in [images/CREDITS.md](./images/CREDITS.md).
- **Responsive & Accessible:** Verified across Desktop (`1440px`), Tablet (`900px`), and Mobile (`390px`) with mobile bottom navigation, keyboard shortcuts (`Tab`, `Escape`, `/`), ARIA modals, and zero horizontal overflow.

## Quick Start

Requires Node.js (v20+) only for the zero-dependency local HTTP dev server (browsers require HTTP for native ES modules).

```bash
npm run dev
```

Open [http://127.0.0.1:4173/index.html](http://127.0.0.1:4173/index.html) (or jump straight to `home.html#/feed`).

## Verification

Run the full local quality gate (file-size budget, static security/CSP/subpath checks, Node unit tests, and Playwright headless Chrome E2E/responsive/accessibility checks):

```bash
npm run verify
```

## Architecture

- `index.html`, `home.html` — Semantic two-entry HTML shells with strict CSP (`script-src 'self'`, relative paths for GitHub Pages subpath parity).
- `css/` — Modular design tokens (`tokens.css`), base, login, shell, feed, stories, comments, views, gaming, messenger, community, overlays, and responsive stylesheets.
- `js/utils/` — XSS-safe DOM helpers (`dom.js`) and inline SVG icon registry (`icons.js`).
- `js/state/` & `js/data/` — Reactive `localStorage`-persisted store (`store.js`, `socialActions.js`, `platformActions.js`, `messengerActions.js`, `communityActions.js`) and modular synthetic fixtures (`seed*.js`).
- `js/components/` & `js/views/` — Reusable UI components and all 14 hash-routed views.
- `scripts/` & `tests/` — Zero-dependency dev server, deterministic verification gates, unit tests, and Playwright E2E suite.
- `.github/workflows/` — Automated GitHub Actions CI (`ci.yml`) and runtime-only GitHub Pages deployment (`deploy-pages.yml`).
- `specs/001-facebook-ui-simulation/` — AI-Driven Software Engineering v4.0 specification, plan, tasks, and gate handoff report.
