<div align="center">

# Facebook Web UI Simulation

**A responsive, interactive simulation of Meta's modern Facebook web platform built strictly on a 100% vanilla web stack** — HTML5, modular CSS3, and native ES Module JavaScript (zero frameworks, zero bundlers, zero runtime npm dependencies, zero external CDNs, zero backend).

[![CI Verification](https://github.com/CodeExplorer430/facebook-clone/actions/workflows/ci.yml/badge.svg)](https://github.com/CodeExplorer430/facebook-clone/actions/workflows/ci.yml)
[![Deploy GitHub Pages](https://github.com/CodeExplorer430/facebook-clone/actions/workflows/deploy-pages.yml/badge.svg)](https://github.com/CodeExplorer430/facebook-clone/actions/workflows/deploy-pages.yml)
![Vanilla Stack](https://img.shields.io/badge/Stack-HTML5%20%C2%B7%20CSS3%20%C2%B7%20ES%20Modules-0866ff)
![Runtime Dependencies](https://img.shields.io/badge/Runtime%20Deps-0-267d19)

### [Launch Live Demo on GitHub Pages &rarr;](https://codeexplorer430.github.io/facebook-clone/)

</div>

> **Disclaimer & Safe Sandbox Notice:** Educational UI/UX simulation using purely synthetic demo data stored locally in your browser (`localStorage`). Not affiliated with Meta Platforms, Inc. **Zero real login or credential collection:** all password/email credential inputs are intentionally omitted on `index.html`, `noindex, nofollow` and `robots.txt` are enabled, and zero data is ever transmitted to any server.

---

## Interactive Demo

End-to-end walkthrough: Login &rarr; Home News Feed &rarr; 7-Reaction Hover Picker &rarr; Dark Mode &rarr; Full 3-Pane Messenger &rarr; Chat Themes &rarr; Video Call Modal &rarr; Marketplace &rarr; Events.

<div align="center">
  <a href="https://codeexplorer430.github.io/facebook-clone/">
    <img src="./docs/media/demo.gif" alt="Interactive walkthrough of Facebook Web UI Simulation showing Login, Feed, 7-Reaction picker, Dark Mode, 3-Pane Messenger, Video Call modal, Marketplace, and Events" width="900">
  </a>
</div>

---

## Screenshots

### Core Experience — Login & Home News Feed

<table>
  <tr>
    <td align="center" width="50%">
      <img src="./docs/media/login.jpg" alt="Facebook UI Demo sandbox entry page in Light Mode with educational disclosure banner and one-click persona launcher">
      <br><sub><b>Demo Sandbox Entry</b> — Above-the-fold disclaimer, zero password inputs, one-click personas &amp; Create Demo Profile</sub>
    </td>
    <td align="center" width="50%">
      <img src="./docs/media/feed-light.jpg" alt="Home News Feed in Light Mode with Stories, Composer, Posts, Sponsored, Birthdays, and Contacts">
      <br><sub><b>Home News Feed (Light Mode)</b> — Stories, Composer, 7-Reaction dock, visible comments &amp; Contacts</sub>
    </td>
  </tr>
</table>

### Full 3-Pane Messenger & Voice / Video Calls

<table>
  <tr>
    <td align="center" width="50%">
      <img src="./docs/media/messenger-light.jpg" alt="Full 3-Pane Facebook Messenger in Light Mode">
      <br><sub><b>3-Pane Messenger (Light)</b> — 1-on-1 &amp; Group Chats, inline photos, search &amp; Info Drawer</sub>
    </td>
    <td align="center" width="50%">
      <img src="./docs/media/messenger-dark.jpg" alt="Full 3-Pane Facebook Messenger in Dark Mode with Berry Sunset theme and voice note">
      <br><sub><b>3-Pane Messenger (Dark + Berry Theme)</b> — Voice notes, chat themes, nicknames &amp; shared media</sub>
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
      <img src="./docs/media/marketplace.jpg" alt="Facebook Marketplace Today's Picks with 5 categories and price filters">
      <br><sub><b>Marketplace</b> — 5 categories, max-price &amp; sort filters, Selling tab, Make Offer &amp; native uploads</sub>
    </td>
    <td align="center" width="50%">
      <img src="./docs/media/watch-feed.jpg" alt="Facebook Watch video feed with HTML5 Canvas players">
      <br><sub><b>Watch &amp; 9:16 Reels</b> — Photo-backed Canvas player, speed controls, comments &amp; vertical Reels</sub>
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
      <br><sub><b>Events &amp; RSVPs</b> — Discover / Going / Interested / Hosting filters &amp; Create Event modal</sub>
    </td>
  </tr>
</table>

### Responsive Mobile (`390px`)

<table>
  <tr>
    <td align="center" width="50%">
      <img src="./docs/media/mobile-feed.jpg" alt="Mobile Home News Feed at 390px width with bottom navigation bar" width="290">
      <br><sub><b>Mobile News Feed (Light)</b> — Bottom tab navigation &amp; zero horizontal overflow</sub>
    </td>
    <td align="center" width="50%">
      <img src="./docs/media/mobile-messenger.jpg" alt="Mobile Messenger chat view at 390px width in Dark Mode" width="290">
      <br><sub><b>Mobile Messenger (Dark)</b> — Responsive thread switcher &amp; rich message bubbles</sub>
    </td>
  </tr>
</table>

---

## Key Features

- **Persistent Facebook App Shell (`home.html`):** Fixed 56px header, global live typeahead search with clearable Recent Searches and Enter-to-Search, 2-column 9-dot Menu (All views + one-click Create shortcuts), Messenger popover with search &amp; "See all in Messenger", Notifications popover (All/Unread, per-item read/delete, Mark All Read), and Account menu with **Settings &amp; Privacy**, **Light &amp; Dark Mode**, and **Reset Demo Data**.
- **Full 3-Pane Messenger (`#/messages`, `#/messages/:threadId`) &amp; Floating Chat Dock:** 1-on-1 &amp; Group Chats, photo/file/voice note attachments (real `MediaRecorder` + fallback), per-message reactions, Reply/Quote, Forward, Edit, Unsend, Seen receipts, Emoji Picker, 5 Chat Themes, nicknames, Mute/Archive/Delete, and Voice/Video Call modal (`getUserMedia` + fallback).
- **14 Hash-Routed Views:**
  - `Feed` (`#/feed`) · `Messenger` (`#/messages`) · `Profile` (`#/profile`) · `Friends` (`#/friends`) · `Watch & Reels` (`#/watch`) · `Marketplace` (`#/marketplace`) · `Groups & Detail` (`#/groups`, `#/groups/:id`) · `Gaming` (`#/gaming`) · `Events` (`#/events`) · `Memories` (`#/memories`) · `Pages` (`#/pages`) · `Full Search` (`#/search/:query`) · `Saved` (`#/saved`) · `Settings & Privacy` (`#/settings`).
- **Self-Hosted Free-Licensed Media:** 62 verified runtime assets (`1,309 KB` total) with zero external runtime image requests and full attributions in [images/CREDITS.md](./images/CREDITS.md).
- **Accessible & Tested:** Keyboard navigation (`Tab`, `Escape`, `/`), ARIA modals, strict CSP (`script-src 'self'`), XSS-safe DOM builders (zero `innerHTML`), and automated verification across Desktop (`1440px`), Tablet (`900px`), and Mobile (`390px`).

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

- `index.html`, `home.html` — Semantic two-entry HTML shells with strict CSP (`script-src 'self'`, strictly relative paths for GitHub Pages subpath parity).
- `css/` — Modular design tokens (`tokens.css`), base, login, shell, feed, stories, comments, views, gaming, messenger, community, overlays, and responsive stylesheets.
- `js/utils/` — XSS-safe DOM helpers (`dom.js`) and inline SVG icon registry (`icons.js`).
- `js/state/` &amp; `js/data/` — Reactive `localStorage`-persisted store (`store.js`, `socialActions.js`, `platformActions.js`, `messengerActions.js`, `communityActions.js`) and synthetic fixtures (`seed*.js`).
- `js/components/` &amp; `js/views/` — Reusable UI components and all 14 hash-routed views.
- `docs/media/` — README demo animation (`demo.gif`) and optimized showcase screenshots (excluded from runtime GitHub Pages `_site/` staging).
- `scripts/` &amp; `tests/` — Zero-dependency dev server, deterministic verification gates, unit tests, and Playwright E2E suite.
- `.github/workflows/` — Automated GitHub Actions CI (`ci.yml`) and runtime-only GitHub Pages deployment (`deploy-pages.yml`).
- `specs/001-facebook-ui-simulation/` — AI-Driven Software Engineering v4.0 specification, plan, tasks, and release handoff report.
