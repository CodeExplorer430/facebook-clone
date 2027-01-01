# Specification — 001: Facebook Web UI Vanilla Simulation

- **Spec ID:** `001-facebook-ui-simulation`
- **Status:** `VERIFIED (Gates A → D Complete — v2.5.0)`
- **Owner:** `CodeExplorer430`

## Actors

1. **Visitor (Unauthenticated Demo User):** Lands on `index.html`, signs in, registers a local demo profile, or uses Demo Account quick-login.
2. **Active User (Default: John Doe; Switchable Personas):** Browses `home.html` across all 15 hash routes (16 view modules), switches personas, interacts with posts/polls/stories/friends/marketplace/groups/watch/gaming/events/memories/pages/search/saved/settings/Messenger, toggles theme & language, and exports/imports or resets demo data.

## Functional Requirements

- **FR-001 (Login & Sign-Up):** `index.html` validates non-empty credentials with inline errors, supports password show/hide, `autocomplete="off"`, Demo Account quick-login, Forgot Password modal, and Create New Account modal persisting a new active profile into `store` before navigating to `./home.html#/feed`.
- **FR-002 (Persistent Shell & Hash Router):** `home.html` renders a fixed 56px header, dynamic `<title>` unread badge, responsive mobile bottom nav, persistent floating Messenger dock, and 15 hash routes (`#/feed`, `#/post/:id`, `#/messages/:id`, `#/profile/:id`, `#/friends`, `#/watch/:id`, `#/marketplace/:id`, `#/groups/:id`, `#/gaming`, `#/events/:id`, `#/memories`, `#/pages/:id`, `#/search/:query`, `#/saved`, `#/settings`) with safe fallback to `#/feed` and branded `404.html` for subpath misses.
- **FR-003 (Global Search):** Search bar expands and shows live typeahead across people, posts, groups, and marketplace listings; selecting a result navigates to the target view/profile.
- **FR-004 (Header Popovers & Theme):** 9-dot Menu, Messenger inbox (with unread count), Notifications (with numeric unread badge, All/Unread filter, Mark All Read), and Account menu (Profile shortcut, Light/Dark Mode toggle persisted to `localStorage`, Reset Demo Data with confirmation, Log Out).
- **FR-005 (Stories Rail & Viewer):** Interactive Stories rail + Create Story modal + full-screen Story Viewer with segmented progress bar, prev/next, pause/resume, keyboard arrows/Escape, quick emoji react, and Messenger reply.
- **FR-006 (Posts CRUD & Composer):** Create/Edit Post modal supporting text (500-char counter), privacy (`public`/`friends`/`only_me`), feeling/activity, 6 colored background themes, and validated image attachment/preset. Own posts support Edit and Delete (with confirmation); any post supports Save/Unsave and Hide.
- **FR-007 (7-Reaction Picker & Threaded Comments):** Posts support hover/keyboard 7-reaction dock (`like`, `love`, `care`, `haha`, `wow`, `sad`, `angry`) with accurate toggle/switch counts, expandable comment threads, nested replies, comment likes, and delete own comment.
- **FR-008 (Profile View):** Cover photo, avatar, Full Edit Profile modal (self) or Friend/Message controls (others), and 5 tabs: Posts, About, Friends, Photos (with lightbox), and Videos.
- **FR-009 (Friends Hub):** Filterable Home / Friend Requests / Suggestions / All Friends / Birthdays views with deterministic state machine (`none -> pending_sent`, `incoming -> friends | declined`, `friends -> none` with confirmation).
- **FR-010 (Watch / Video):** Category filters, interactive photo-backed Canvas video players with play/pause, scrubber, Closed Captions (`CC`), Web Audio ambient player, floating Mini-Player (`PiP`), vertical 9:16 Reels, and react/comment/save/share.
- **FR-011 (Marketplace):** Category/search/min-max price/condition/sort filters, listing detail modal, "Message Seller" & "Make Offer" wired to Messenger, Save listing, Selling management, and Create Listing modal.
- **FR-012 (Groups & Group Detail):** Your Feed, Discover, Your Groups tabs, dedicated Group Detail view (`#/groups/:id` with Discussion, Members, Media, About tabs), Join/Leave toggles, Create Group, and compose post into a joined group.
- **FR-013 (Gaming):** Featured live banner, game/category/search filters, live channels, tournaments, clips, Following tab, and interactive live stream viewer modal with Send Stars and live chat.
- **FR-014 (Saved):** Aggregated saved posts, videos, and marketplace listings with category filter and Unsave action.
- **FR-015 (Floating Messenger Chat Dock):** Persistent bottom-right chat windows (up to 3 desktop / 1 mobile), minimize to avatar bubble, send text or thumbs-up, typing indicator, and contextual simulated friend reply.

## Non-Functional Requirements

- **NFR-001 (Zero Runtime Dependencies):** Strictly vanilla HTML5, CSS3, ES modules; zero external CDN requests.
- **NFR-002 (GitHub Pages Subpath Safety):** Strictly relative paths (`./...`) verified statically and under `/facebook-clone/` subpath in E2E.
- **NFR-003 (Security & XSS):** Strict CSP (`script-src 'self'`), zero inline scripts/`on*` handlers, text rendered via `textContent`, strict image URL scheme allowlist.
- **NFR-004 (Modularity):** All handwritten first-party source files strictly `< 500` physical lines (warn `> 400`).
- **NFR-005 (Performance):** Optimized local JPEGs (`< 2 MB` total), `loading="lazy"` + `decoding="async"` on below-the-fold media.
- **NFR-006 (Accessibility — WCAG 2.2 AA Target):** Keyboard focusable controls, visible focus rings, `role="dialog"` + `aria-modal="true"` + focus trap + `Escape` close, alt text on all images, accessible names on all icon buttons.
- **NFR-007 (Responsiveness):** Zero horizontal overflow (root scroll width & child bounding boxes) at `1440×900`, `900×900`, `390×844`, and `360×740`.
- **NFR-008 (Resilience & Persistence):** Corrupt `localStorage` JSON, malformed arrays/prototype keys, or mismatched schema versions cleanly recover to seed data; uploaded photos and voice notes offload to native IndexedDB (`idb://`) with portable async JSON backup export/import.
