# Gate B1 Handoff — `v2.7.0` Portfolio Enhancements

**Release:** `v2.7.0` (`fb-clone-v2.7.0`)
**Date:** 2027-01-01
**Scope:** All 3 approved optional portfolio enhancements (Marketplace Offer cards in Messenger, per-persona `savedItems`/`groups[].joined` isolation, and appending slides to published Stories).

## Implemented Capabilities

1. **Structured Marketplace Offer Cards in Messenger (`js/state/messengerActions.js`, `js/components/messengerMessages.js`, `js/views/marketplaceView.js`, `js/components/chatDock.js`, `js/components/headerPopovers.js`, `js/views/messagesView.js`, `js/utils/mediaStore.js`, `css/v21.css`):**
   - Persisted structured `message.offer` payload validated on send, sanitized on import, hydrated/offloaded via IndexedDB `mediaStore.js`, and cleared on unsend.
   - `store.respondToOffer(threadId, messageId, action, counterAmount)` enforces participant & counterparty authorization across `accept`, `decline`, and `counter` responses; accepting automatically marks the seller's listing `sold: true`.
   - Rich `.msg-offer-card` in 3-pane Messenger + compact `.chat-offer-chip` in Floating Chat Dock + inbox/popover previews.
2. **Per-Persona `savedItems` & `groups[].joined` Isolation (`js/state/storeNormalize.js`, `js/state/platformActions.js`, `js/state/communityActions.js`, `js/state/socialActions.js`):**
   - Additive backward-compatible `savedByUser` and `groups[].joinedByUser` maps synced across persona switches, `loadInitial`, and JSON backup imports (`SCHEMA_VERSION = 7` preserved).
   - `deletePost()` and `deleteListing()` prune deleted references across all personas' `savedByUser` lists.
3. **Appending Slides to Published Stories (`js/state/communityActions.js`, `js/components/storyStudio.js`, `js/components/stories.js`):**
   - `store.appendStorySlides(storyId, rawSlides)` validates ownership, sanitizes slides/stickers, and enforces the 4-slide cap.
   - Story Viewer exposes an `"Add slide to story"` (`+`) action on own stories with `< 4` slides, launching Story Studio in Append Mode.

## Gate B1 Local Evidence (`npm run verify`)

- `check:sizes`: **PASS** — `102` source files inspected (vendor exceptions: `1`), `0` failures, `0` warnings.
- `check:static`: **PASS** — syntax, CSP/XSS hygiene, relative paths, `135` local assets, `1,417 KB` image budget verified.
- `test:unit`: **PASS** — `20/20` passed (`367.2ms`), including new `tests/unit/v27-features.test.mjs`.
- `test:e2e`: **PASS** — all 15 routes + `wave4-checks` + `v21-checks` + `v24-checks` (including two-sided Marketplace Offer accept + Story slide append E2E).
- Total duration: `35.84s` (`0` errors, `0` warnings).

---

## `v2.7.1` Hardening Addendum (`fb-clone-v2.7.1`)

- `js/state/messengerActions.js`: Restricted actionable Offer payloads to 1-on-1 threads, enforced `buyerId`/`sellerId` authorization, rejected responses from blocked peers, and rejected accepting already-sold listings.
- `js/state/storeNormalize.js`: Validated imported `offer.sellerId`, `buyerId`, `proposedBy`, and trimmed `listingId` (dropping malformed offers).
- `js/components/messengerMessages.js`: URI-encoded `#/marketplace/${encodeURIComponent(o.listingId)}`, synced `aria-expanded` on the `Counter` toggle button, and added `data-focus-key` on `counterInput`.
- `js/state/communityActions.js`: Reset `story.viewed = false` inside `appendStorySlides()` so the Stories rail highlights updated stories.
- `tests/unit/v27-features.test.mjs`: Added unit assertions for group-chat offer rejection, blocked/already-sold offer rejection, import validation, and `story.viewed` reset.
- Gate B1 (`npm run verify`): **PASS** in `34.97s` (`102` source files, `135` local assets, `20/20` unit tests, Playwright E2E, `0` errors, `0` warnings).
