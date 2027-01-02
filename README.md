<div align="center">

# Facebook Web UI Simulation

**A responsive, offline-capable, interactive simulation of Meta's modern Facebook web platform built strictly on a 100% vanilla web stack** — HTML5, modular CSS3, and native ES Module JavaScript (zero frameworks, zero bundlers, zero runtime npm dependencies, zero external CDNs, zero backend).

[![CI Verification](https://github.com/CodeExplorer430/facebook-clone/actions/workflows/ci.yml/badge.svg)](https://github.com/CodeExplorer430/facebook-clone/actions/workflows/ci.yml)
[![Deploy GitHub Pages](https://github.com/CodeExplorer430/facebook-clone/actions/workflows/deploy-pages.yml/badge.svg)](https://github.com/CodeExplorer430/facebook-clone/actions/workflows/deploy-pages.yml)
![Vanilla Stack](https://img.shields.io/badge/Stack-HTML5%20%C2%B7%20CSS3%20%C2%B7%20ES%20Modules-0866ff)
![Runtime Dependencies](https://img.shields.io/badge/Runtime%20Deps-0-267d19)
![Offline PWA](https://img.shields.io/badge/PWA-Offline%20Ready-6d28d9)

### [Launch Live Demo on GitHub Pages &rarr;](https://codeexplorer430.github.io/facebook-clone/)
<sub>[Read the Technical Architecture Guide &rarr;](./docs/ARCHITECTURE.md) &nbsp;&middot;&nbsp; [View Changelog](./CHANGELOG.md)</sub>

</div>

> **Disclaimer & Safe Sandbox Notice:** Educational UI/UX simulation by Miguel Harvey N. Velasco (`CodeExplorer430`) using purely synthetic demo data stored locally in your browser (`localStorage` + IndexedDB media store). Not affiliated with Meta Platforms, Inc. **Zero backend or credential collection:** all inputs use `autocomplete="off"`, passwords are never stored or transmitted, and `noindex, nofollow` + `robots.txt` are enabled.

---

## Interactive Demo

End-to-end walkthrough: Login &rarr; Home News Feed &amp; Polls &rarr; Persona Switcher &rarr; Multi-Slide Story Studio with Stickers &rarr; Watch Closed Captions &amp; PiP Mini-Player &rarr; Marketplace &amp; Offer Cards &rarr; Events &rarr; 3-Pane Messenger (Light Offer Card &amp; Dark Berry Theme + Voice Note) &rarr; Video Call Modal.

<div align="center">
  <a href="https://codeexplorer430.github.io/facebook-clone/">
    <img src="./docs/media/demo.gif" alt="Interactive walkthrough of Facebook Web UI Simulation showing Login, Feed, Polls, Persona Switcher, Story Studio, Watch CC & PiP, Marketplace, Events, Dark Mode 3-Pane Messenger, and Video Call modal" width="900">
  </a>
</div>

---

## Screenshots

### Core Experience — Login, News Feed, Polls & Trending Topics

<table>
  <tr>
    <td align="center" width="50%">
      <img src="./docs/media/login.jpg" alt="Facebook UI Simulation login page in Light Mode with inline demo note and author footer">
      <br><sub><b>Login &amp; Account Flows</b> — Classic layout with <code>autocomplete="off"</code>, one-click Demo Login, Sign Up modal &amp; inline demo note</sub>
    </td>
    <td align="center" width="50%">
      <img src="./docs/media/feed-light.jpg" alt="Home News Feed in Light Mode with Stories, Composer, Trending Topics, Posts, Birthdays, and Contacts">
      <br><sub><b>Home News Feed (Light Mode)</b> — Stories, Multi-Photo Composer, 7-Reaction dock, Trending <code>#hashtags</code> &amp; Contacts</sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <img src="./docs/media/persona-i18n.jpg" alt="Account menu displaying the Multi-User Persona Switcher and display preferences">
      <br><sub><b>Multi-User Persona Switcher &amp; 4-Language i18n</b> — Switch active accounts live with per-user reaction/poll/RSVP/block scoping</sub>
    </td>
    <td align="center" width="50%">
      <img src="./docs/media/story-studio.jpg" alt="Multi-Slide Story Studio modal with draggable emoji and text stickers on a 9:16 preview stage">
      <br><sub><b>Multi-Slide Story Studio</b> — 1–4 Photo/Text slides with pointer-draggable &amp; Arrow-key-nudgeable stickers</sub>
    </td>
  </tr>
  <tr>
    <td align="center" colspan="2">
      <img src="./docs/media/feed-poll.jpg" alt="Interactive Feed Poll card with live percentage bars and clickable #35mmFilm hashtag in comments" width="680">
      <br><sub><b>Interactive Feed Polls &amp; Rich <code>#hashtags</code> / <code>@mentions</code></b> — Live vote percentages, switch/undo votes &amp; autocomplete mentions</sub>
    </td>
  </tr>
</table>

### Full 3-Pane Messenger & Voice / Video Calls

<table>
  <tr>
    <td align="center" width="50%">
      <img src="./docs/media/messenger-light.jpg" alt="Full 3-Pane Facebook Messenger in Light Mode with date dividers and message timestamps">
      <br><sub><b>3-Pane Messenger (Light)</b> — 1-on-1 &amp; Group Chats, date dividers, timestamps, inline photos &amp; Info Drawer</sub>
    </td>
    <td align="center" width="50%">
      <img src="./docs/media/messenger-dark.jpg" alt="Full 3-Pane Facebook Messenger in Dark Mode with Berry Sunset theme and voice note">
      <br><sub><b>3-Pane Messenger (Dark + Berry Theme)</b> — Persistent voice notes, 5 chat themes, nicknames, group rename/leave &amp; block controls</sub>
    </td>
  </tr>
  <tr>
    <td align="center" colspan="2">
      <img src="./docs/media/messenger-call.jpg" alt="Messenger Video Call modal with camera and microphone controls" width="680">
      <br><sub><b>Voice &amp; Video Call Modal</b> — Real <code>getUserMedia</code> with automatic simulated fallback and clean track teardown</sub>
    </td>
  </tr>
</table>

### Marketplace, Watch, Gaming, Groups & Events

<table>
  <tr>
    <td align="center" width="50%">
      <img src="./docs/media/marketplace.jpg" alt="Facebook Marketplace Today's Picks with 5 categories, Min/Max price, Condition, and Sort filters">
      <br><sub><b>Marketplace</b> — 5 categories, Min/Max price, Condition &amp; sort filters, Selling tab, Make Offer &amp; native uploads</sub>
    </td>
    <td align="center" width="50%">
      <img src="./docs/media/watch-feed.jpg" alt="Facebook Watch video feed with Closed Captions, HTML5 Canvas player, and floating PiP Mini-Player">
      <br><sub><b>Watch &amp; 9:16 Reels</b> — Photo-backed Canvas player, Closed Captions (<code>CC</code>), Web Audio, floating <code>PiP</code> Mini-Player &amp; vertical Reels</sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <img src="./docs/media/gaming-stream.jpg" alt="Facebook Gaming live stream viewer modal with live chat and Send Stars">
      <br><sub><b>Facebook Gaming</b> — Live streams, tournaments, clips, Send Stars &amp; interactive Live Chat</sub>
    </td>
    <td align="center" width="50%">
      <img src="./docs/media/group-detail.jpg" alt="Group Detail page with cover photo, Discussion, Members, Media, and About tabs">
      <br><sub><b>Group Detail Page</b> — Cover banner, Discussion / Members / Media / About tabs &amp; group search</sub>
    </td>
  </tr>
  <tr>
    <td align="center" colspan="2">
      <img src="./docs/media/events.jpg" alt="Facebook Events view with Going and Interested RSVP buttons" width="680">
      <br><sub><b>Events &amp; RSVPs</b> — Discover / Going / Interested / Hosting filters, date-time picker &amp; accurate RSVP counts</sub>
    </td>
  </tr>
</table>

### Responsive Mobile (`390px`)

<table>
  <tr>
    <td align="center" width="50%">
      <img src="./docs/media/mobile-feed.jpg" alt="Mobile Home News Feed at 390px width with bottom navigation bar" width="290">
      <br><sub><b>Mobile News Feed (Light)</b> — Bottom tab navigation &amp; zero horizontal overflow down to 360px</sub>
    </td>
    <td align="center" width="50%">
      <img src="./docs/media/mobile-messenger.jpg" alt="Mobile Messenger chat view at 390px width in Dark Mode" width="290">
      <br><sub><b>Mobile Messenger (Dark)</b> — Responsive stacked conversation + slide-over Info Drawer</sub>
    </td>
  </tr>
</table>

---

## Key Features

- **Persistent Facebook App Shell (`home.html`):** Fixed 56px header, dynamic `<title>` unread badge + dark-mode `theme-color` sync, focus-preserving live search (`renderBus.js`) with Recent Searches, 2-column 9-dot Menu, Messenger &amp; Notifications popovers, and Account Menu with **Settings &amp; Privacy**, **Quick Jump (`Ctrl+K`)**, **Keyboard Shortcuts (`?`)**, **Light/Dark Mode**, **Compact Mode**, and **Reset Demo Data**.
- **Power-User Productivity &amp; Rich Interactions:**
  - **Multi-User Persona Switcher & 4-Language i18n:** Switch active persona live (`John Doe`, `Sarah Johnson`, `Michael Chen`, `Bianca Reyes`) with 100% per-user state scoping (reactions, polls, RSVPs, blocks, saved items, groups, pages, gaming follows, story viewed rings, and two-sided Messenger chats with interactive Marketplace Offer cards); translate navigation, headings, and primary controls live across **English (US)**, **Filipino**, **Español**, and **Français**.
  - **Multi-Slide Story Studio & Watch Upgrades:** Build 1–4 mixed photo/text slides (and append additional slides to already-published stories directly from the Story Viewer) with pointer-draggable and Arrow-key-nudgeable stickers, plus Watch Closed Captions (`CC`), Web Audio ambient sound, playback persistence across store mutations, and live Picture-in-Picture Mini-Player (`PiP`).
  - **Interactive Feed Polls &amp; Draft Auto-Save:** Create 2–4 choice polls right inside the composer, vote/switch/undo with live percentage bars, and auto-save/restore unfinished composer drafts in `localStorage`.
  - **Touch &amp; Keyboard 7-Reaction Picker + Multi-Photo Lightbox:** Hover, long-press (touch), or press `ArrowUp` on `Like` to choose any of 7 reactions; upload up to 4 photos per post (PNG/WebP alpha &amp; GIF preservation) and browse full-screen with `Prev`/`Next` &amp; arrow keys.
  - **Rich `#hashtags` &amp; `@mentions`:** XSS-safe clickable `#hashtag` links (Unicode &amp; alphanumeric, ignoring URL fragments), Trending Topics sidebar, and keyboard-navigable `@mention` autocomplete in composer &amp; comments.
  - **`Ctrl+K` Quick-Jump Command Palette &amp; `?` Keyboard Shortcuts:** Instant navigation (`j`/`k`/`l`/`c`/`n`/`d`/`/`/`g f`/`g m`/`g p`/`g w`/`g k`/`g e`/`g s`).
  - **IndexedDB Media Store &amp; JSON Session Export/Import:** Uploaded photos and voice recordings are offloaded to native browser IndexedDB (`js/utils/mediaStore.js`) via `idb://` refs to bypass the ~5 MB `localStorage` cap, with portable base64 hydration on async JSON export/import, garbage collection on delete/reset, and real-time cross-tab sync.
- **Full 3-Pane Messenger (`#/messages/:threadId`) &amp; Floating Chat Dock:** 1-on-1 &amp; Group Chats (create, rename, member list, participant-only leave, participant authorization), photo/file/IndexedDB voice notes, inline reactions, Reply/Quote, Forward, Edit, Unsend, date dividers, timestamps, Seen receipts, Emoji Picker, 5 WCAG AA Light &amp; Dark Chat Themes, nicknames, Mute/Archive/Mark Unread/Block, scroll preservation across re-renders, responsive slide-over Info Drawer, and Voice/Video Call modal (`getUserMedia` + simulated fallback).
- **15 Hash-Routed Views &amp; Deep Links (16 View Modules):**
  - `Feed` (`#/feed`) · `Post Permalink` (`#/post/:id`) · `Messenger` (`#/messages/:id`) · `Profile` (`#/profile/:id`) · `Friends` (`#/friends`) · `Watch & Reels` (`#/watch/:id`) · `Marketplace` (`#/marketplace/:id`) · `Groups & Detail` (`#/groups/:id`) · `Gaming` (`#/gaming`) · `Events` (`#/events/:id`) · `Memories` (`#/memories`) · `Pages` (`#/pages/:id`) · `Full Search` (`#/search/:query`) · `Saved` (`#/saved`) · `Settings & Privacy` (`#/settings`).
- **100% Offline-Capable Vanilla PWA &amp; Branded `404.html`:** Subpath-safe `manifest.webmanifest` (SVG + separate `any`/`maskable` `192px`/`512px` PNG icons), zero-dependency `sw.js` precaching 100% of JS modules, CSS stylesheets, and all in-app local images (`fb-clone-v2.9.9`, verified live offline reload), live online/offline banner, and self-contained `404.html`.
- **Self-Hosted Free-Licensed Media:** 135 verified local runtime assets (`1,417 KB` image footprint including `192px`/`512px` PWA icons and `1200x630` Open Graph preview card) with zero external runtime image requests and full attributions in [images/CREDITS.md](./images/CREDITS.md).

## Keyboard Shortcuts

| Shortcut | Action |
|---|---|
| `Ctrl+K` / `Cmd+K` | Open Quick-Jump Command Palette |
| `?` | Open Keyboard Shortcuts Cheat Sheet |
| `/` | Focus Global Search |
| `d` | Toggle Light / Dark Mode |
| `n` | Open Create Post / Poll Composer |
| `j` / `k` | Focus Next / Previous Post on Feed |
| `l` / `c` | Like / Comment on Focused Post |
| `g` then `f`/`m`/`p`/`w`/`k`/`e`/`s` | Jump to Feed, Messenger, Profile, Watch, Marketplace, Events, Settings |

## Quick Start

Requires Node.js (v20+) only for the zero-dependency local HTTP dev server (browsers require HTTP for native ES modules and Service Workers).

```bash
npm run dev
```

Open [http://127.0.0.1:4173/index.html](http://127.0.0.1:4173/index.html) (or jump straight to `home.html#/feed`).

## Verification

Run the full local quality gate (file-size budget, static security/CSP/subpath checks, Node unit tests, and Playwright headless Chrome E2E, Wave 4, PWA Service Worker, CLS, responsive &amp; accessibility checks):

```bash
npm run verify
```

## Architecture

- `index.html`, `home.html`, `404.html`, `manifest.webmanifest`, `sw.js` — Semantic two-entry HTML shells, branded 404 fallback, PWA manifest (`192px`/`512px` PNG + SVG icons), and subpath-safe offline Service Worker precaching 100% of JS modules, CSS, and local images with strict CSP (`script-src 'self'`, `worker-src 'self'`, `no-referrer`, strictly relative paths).
- `css/` — Modular design tokens (`tokens.css`), `normalize.css`, base, login, shell, feed, stories, comments, views, gaming, messenger, community, overlays, polish, wave4, v21, and responsive stylesheets.
- `js/utils/` — XSS-safe DOM helpers (`dom.js`), IndexedDB client media store (`mediaStore.js`), focus-preserving render bus (`renderBus.js`), `#hashtag`/`@mention` tokenizer (`richText.js`), 4-language i18n (`i18n.js`, `i18nEnFil.js`, `i18nEsFr.js`), Web Audio ambient player (`watchAudio.js`), and inline SVG icon registry (`icons.js`).
- `js/state/` &amp; `js/data/` — Reactive `localStorage` + IndexedDB store (`store.js`, `storeNormalize.js`, `socialActions.js`, `platformActions.js`, `messengerActions.js`, `messengerModeration.js`, `communityActions.js`) with per-user persona scoping, portable async JSON Export/Import + cross-tab sync, and synthetic fixtures (`seed*.js`).
- `js/components/` &amp; `js/views/` — Reusable UI components (`postCard`, `postPoll`, `postComments`, `postComposer`, `mentionMenu`, `commandPalette`, `shortcutsModal`, `storyStudio`, `watchExtras`, `emojiPicker`, `messengerMessages`, etc.) and 16 view modules serving all 15 hash routes.
- `docs/` — Technical architecture guide ([docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md)), README demo animation (`demo.gif`), and optimized showcase screenshots (excluded from runtime GitHub Pages `_site/` staging).
- `scripts/` &amp; `tests/` — Zero-dependency dev server, deterministic verification gates, Node unit tests, and Playwright E2E + Wave 4/PWA suite.
- `.github/workflows/` — Automated GitHub Actions CI (`ci.yml`) and runtime-only GitHub Pages deployment (`deploy-pages.yml`).
- `specs/001-facebook-ui-simulation/` &amp; `CHANGELOG.md` — AI-Driven Software Engineering v4.0 specification, plan, tasks, release handoff report, and version history.
