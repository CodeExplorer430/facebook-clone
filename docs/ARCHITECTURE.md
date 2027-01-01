# Architecture & Engineering Design — Facebook Web UI Simulation

This document describes the architecture, state model, security posture, offline PWA lifecycle, and verification gates of the **Facebook Web UI Simulation** (`v2.7.0`), built strictly on **vanilla HTML5, modular CSS3, and native ES Modules** (zero frontend frameworks, zero bundlers, zero runtime npm dependencies, zero external CDNs).

---

## 1. High-Level System Architecture

```mermaid
flowchart TB
    subgraph Entry["HTML5 Shells & Fallback"]
        IDX["index.html<br/>Login + OG Meta + SW + i18n"]
        HOME["home.html<br/>Persistent App Shell + PWA + Route Announcer"]
        ERR["404.html<br/>Branded Relative Fallback"]
    end

    subgraph Runtime["Vanilla ES-Module Runtime"]
        APP["js/app.js<br/>Router · Title Badge · Shortcuts · SW · Offline Banner"]
        ROUTER["js/router.js<br/>15 Hash Routes + Deep-Link Params"]
        BUS["js/utils/renderBus.js<br/>Focus-Preserving View Re-Render"]
        STORE["js/state/store.js<br/>Reactive Store · Persona Scoping · Rollback Commit"]
        I18N["js/utils/i18n.js + i18nEnFil/i18nEsFr<br/>EN · FIL · ES · FR (100% Key Parity)"]
    end

    subgraph UI["Modular UI Layer"]
        COMP["js/components/*<br/>Header · PostCard · Poll · StoryStudio · Messenger · Palette"]
        VIEWS["js/views/*<br/>16 View Modules Serving 15 Routes"]
    end

    subgraph Storage["Browser Primitives"]
        LS["localStorage<br/>Schema v7 Lightweight JSON"]
        IDB["IndexedDB (mediaStore.js)<br/>Uploaded Photo & Voice Blobs (idb://)"]
        SW["sw.js<br/>100% JS + CSS + Image Precache (fb-clone-v2.7.0)"]
    end

    IDX --> STORE
    HOME --> APP
    APP --> ROUTER
    APP --> BUS
    APP --> STORE
    APP --> SW
    STORE <--> LS
    VIEWS --> COMP
    VIEWS --> STORE
    VIEWS --> I18N
    COMP --> BUS
```

---

## 2. Reactive Store & Persistence Model

- **Single Source of Truth (`js/state/store.js`, `storeNormalize.js`):** All domain mutations run through `commit(mutator)` using a cached serialization baseline (single `JSON.stringify` per commit, no-op short-circuit, atomic rollback on error, and trimmed retry on `QuotaExceededError`).
- **Modular Domain Actions:** Actions are split cleanly across `socialActions.js` (posts, polls, reactions, threaded comments/replies, multi-slide stories, friendships), `platformActions.js` (auth, theme, saves, groups, watch, marketplace, gaming), `messengerActions.js` + `messengerModeration.js` (participant-authorized two-sided 1-on-1 & group threads, voice notes, themes, moderation), and `communityActions.js` (share-to-feed, pin, snooze, events, pages, settings, activity log).
- **IndexedDB Media Store (`js/utils/mediaStore.js`):** Uploaded images and voice recordings are stored as binary Blobs in IndexedDB (`fb_clone_media_v1`) behind validated `idb://` refs, hydrated into an in-memory ObjectURL cache on boot for synchronous DOM rendering, garbage-collected on deletion/reset, and transparently inlined/offloaded on `exportStateAsync()` / `importStateAsync()`.
- **Schema Normalization & Defensive Recovery:** `normalizeState()` validates `SCHEMA_VERSION` (`7`), enforces plain objects and valid user entries, whitelists `settings` keys, sanitizes all 12 media/route collections + Story sticker coordinates, and runs `syncPersonaFields()` across `loadInitial()`, `importState()`, `switchUser()`, and cross-tab `storage` sync.

---

## 3. Focus-Preserving `renderBus.js` (Without a Virtual DOM)

Full-view vanilla DOM re-renders normally destroy keyboard focus and caret position on every keystroke inside search/filter inputs. `js/utils/renderBus.js` eliminates this without introducing a Virtual DOM:

1. Interactive inputs declare stable `data-focus-key` attributes (e.g., `feed-contact-search`, `msg-list-search`, `mkt-search`).
2. Before any view or store-triggered re-render, `captureFocusState()` records `focusKey`, `selectionStart`, and `selectionEnd`.
3. Filter-only updates invoke `requestViewRender()` (re-rendering only `#app-main`, avoiding unnecessary header/chat-dock rebuilds and zero `localStorage` writes).
4. Immediately after DOM replacement, `restoreFocusState()` restores focus and caret offset transparently.

---

## 4. Security, CSP & Safe Browsing Architecture

- **Strict Content Security Policy:** `default-src 'self'; img-src 'self' data: blob: https:; media-src 'self' blob: data:; style-src 'self' 'unsafe-inline'; script-src 'self'; worker-src 'self'; font-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self';` plus `<meta name="referrer" content="no-referrer">`.
- **Zero Unsafe Sinks:** Every DOM node is built via `js/utils/dom.js` (`el()`). Inline `<script>` blocks, `on*` string attributes, `innerHTML`, `document.write`, `eval`, and `new Function` are prohibited and statically blocked by `scripts/check-static.mjs`.
- **XSS-Safe Rich Text (`js/utils/richText.js`):** Tokenizes `#hashtags` and `@mentions` into `TextNode` + `<a>` DOM fragments with zero HTML string interpolation.
- **URL Validation:** `isSafeImageUrl()` permits only validated `idb://` media refs, relative `./images/...`, `https://`, and bounded `data:image/*;base64,...` URIs (blocking `javascript:`, `http:`, `..`, and `%2e` path traversal). `isSafeAudioUrl()` enforces validated `idb://` refs, same-origin `blob:`, and bounded `data:audio/*;base64,...` URIs.
- **Safe Demo Sandbox:** Login inputs enforce `autocomplete="off"`, passwords are never persisted or transmitted, `robots.txt` + `<meta name="robots" content="noindex, nofollow">` prevent search-index phishing confusion, and Google Search Console ownership verification is preserved.

---

## 5. Offline PWA Lifecycle (`sw.js`) & Subpath Parity

```mermaid
sequenceDiagram
    participant B as Browser (/facebook-clone/)
    participant SW as sw.js (fb-clone-v2.7.0)
    participant Net as GitHub Pages CDN
    participant Cache as Cache Storage

    B->>SW: Navigate (home.html#/feed)
    SW->>Net: Network-First Fetch
    alt Online
        Net-->>SW: 200 OK
        SW->>Cache: Update Cached HTML
        SW-->>B: Fresh HTML
    else Offline
        Net--xSW: Network Error
        SW->>Cache: Fallback Cached Shell
        SW-->>B: Cached HTML + #offline-banner
    end

    B->>SW: Static Asset (CSS / JS / Image)
    SW->>Cache: Match Cache (Stale-While-Revalidate)
    Cache-->>B: Instant Cached Response
    SW->>Net: Background Revalidate & Refresh Cache
```

Every HTML link, ES import, CSS asset, manifest URL, and Service Worker path is strictly relative (`./...`), ensuring 100% parity between `http://127.0.0.1:4173/` and `https://codeexplorer430.github.io/facebook-clone/`.

---

## 6. Deterministic Verification Gates (A → D)

| Gate | Command / Pipeline | Enforced Invariants |
|---|---|---|
| **Size Budget** | `npm run check:sizes` | Every handwritten `.html`/`.css`/`.js`/`.mjs` file `< 400` lines (zero warnings; hard cap 500; vendor exception: `css/normalize.css`). |
| **Static Hygiene** | `npm run check:static` | JS syntax (`node --check`), CSP/XSS sinks (`innerHTML`/`outerHTML`/`insertAdjacentHTML`), protocol-relative URLs, relative paths, 100% JS + CSS + local image precache coverage in `sw.js`, `manifest.webmanifest` JSON/icon checks, `< 2.5 MB` image budget. |
| **Unit Tests** | `npm run test:unit` | Store recovery, CRUD, per-user persona scoping, reactions, polls, 12-collection JSON backup sanitization, two-sided Messenger, codec-aware audio validation, 100% 4-language `i18n` key & placeholder parity. |
| **Browser E2E** | `npm run test:e2e` | Headless Chromium under `/facebook-clone/` subpath across `1440px`/`900px`/`390px`/`360px`: real-mouse reactions, native upload, Messenger, Wave 4, real offline reload (`setOffline(true)`), child-bounds overflow check, i18n, Persona Switcher, Story Studio, Watch CC/PiP/categories, Marketplace `Max = 0`, SW scope, `CLS <= 0.05`, a11y, `0` errors. |
| **CI & Live Smoke** | GitHub Actions + Gate D | Hosted `CI Verification` (`verify` required on protected `main`), E2E-gated runtime-only `Deploy GitHub Pages`, and live HTTP/Playwright/404/Offline smoke check. |
