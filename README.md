# Facebook Web UI Simulation (Vanilla HTML, CSS & JS)

A responsive, interactive clone of Meta's modern Facebook web platform built strictly on a **100% vanilla web stack** (HTML5, modular CSS3, and native ES Module JavaScript) with zero frontend frameworks, zero bundlers, zero external CDN dependencies, and zero backend.

> **Disclaimer:** Educational UI/UX simulation using purely synthetic demo data stored locally in your browser (`localStorage`). Not affiliated with Meta Platforms, Inc.

## Features

- **Login & Account Flows (`index.html`):** Validation feedback, password visibility toggle, one-click Demo Login, Create New Account modal, and Forgot Password recovery modal.
- **Persistent Facebook App Shell (`home.html`):** Fixed 56px navigation bar, global live typeahead search, 9-dot Menu, Messenger inbox popover, Notifications popover (All/Unread + Mark All Read), Account menu with **Light & Dark Mode** toggle and **Reset Demo Data**.
- **8 Interactive Views (Hash-Routed):**
  - **Home Feed (`#/feed`):** Stories rail + interactive Story Viewer & Create Story, Create/Edit Post composer (privacy, feelings, 6 background themes, photo attach), **7-reaction hover/keyboard picker** (Like, Love, Care, Haha, Wow, Sad, Angry), threaded comments & replies, Sponsored cards, Birthdays with quick wish, and searchable Contacts sidebar.
  - **Profile (`#/profile`, `#/profile/:userId`):** Cover photo, inline bio editor, Posts / About / Friends / Photos tabs, photo lightbox.
  - **Friends (`#/friends`):** Incoming requests (Confirm/Delete), suggestions (Add/Cancel), and All Friends list (Message/Unfriend with confirmation).
  - **Watch / Video (`#/watch`):** Category filters and interactive HTML5 Canvas-simulated video cards with play/pause, timeline scrubber, mute, and reactions/comments.
  - **Marketplace (`#/marketplace`):** Category & price search, listing detail modal with "Message Seller" integration into Messenger, and Create New Listing modal.
  - **Groups (`#/groups`):** Your Feed, Discover, Your Groups, join/leave toggles, and group posting.
  - **Gaming (`#/gaming`):** Featured games, live cards, and a playable vanilla JS **Memory Match** mini-game with persisted best score.
  - **Saved (`#/saved`):** Filterable saved posts, videos, and marketplace items.
- **Persistent Floating Messenger Chat Dock:** Open up to 3 simultaneous mini chat windows (1 on mobile), minimize to avatar bubbles, send messages, quick thumbs-up, and receive simulated typing & replies.
- **Responsive & Accessible:** Breakpoints tested across Desktop (`1440px`), Tablet (`900px`), and Mobile (`390px`) with mobile bottom tab bar, keyboard navigation (`Tab`, `Escape`, `/`), ARIA dialogs, and focus management.

## Quick Start

Requires Node.js (v20+) only for the zero-dependency local HTTP dev server (browsers require HTTP for native ES modules).

```bash
npm run dev
```

Open [http://127.0.0.1:4173/index.html](http://127.0.0.1:4173/index.html) (or jump straight to `home.html#/feed`).

## Verification

Run the full local quality gate (file-size budget, static security/hygiene checks, unit tests, and Playwright E2E/responsive/accessibility checks):

```bash
npm run verify
```

## Architecture

- `index.html`, `home.html` — Semantic two-entry HTML shells with strict CSP.
- `css/` — Modular Light/Dark tokens (`tokens.css`), base, login, shell, feed, views, overlays, and responsive stylesheets.
- `js/utils/` — XSS-safe DOM helpers (`dom.js`) and self-contained inline SVG icons (`icons.js`).
- `js/state/store.js` & `js/data/seed.js` — Reactive `localStorage`-persisted store and synthetic fixtures.
- `js/components/` & `js/views/` — Reusable UI components and all 8 hash-routed views.
- `specs/001-facebook-ui-simulation/` — AI-Driven Software Engineering v4.0 specification, plan, tasks, and verification handoff.
