# Gate B1 Handoff — `v2.6.0` Final Closure Polish

**Release:** `v2.6.0` (`fb-clone-v2.6.0`)
**Date:** 2027-01-01
**Scope:** 16 verified forensic audit findings (`0 P0`, `7 P1`, `6 P2`, `3 P3`) with zero scope expansion.

## Changes Verified

- **P1 Async Races & Messenger Flow (`7`):**
  1. `js/components/headerPopovers.js`: Route 1-on-1 Messenger popover clicks via `navigateTo('messages', thread.id)` when already on `#/messages` (instead of opening into hidden `#chat-dock`).
  2. `js/state/store.js`: `importStateAsync()` awaits `preloadMediaCache(state)` before calling `notify()`; cross-tab `storage` listener calls `pruneMemoryCache(state)` to revoke stale cached ObjectURLs.
  3. `js/utils/mediaStore.js`: Added monotonic `clearGen` generation counter in `clearAllMedia()` + `pruneMemoryCache(state)` so in-flight hydrations/writes cannot leak stale ObjectURLs after reset.
  4. `js/views/messagesView.js`: Reset `mobileListOpen` and `showInfoDrawer` in `syncResetGeneration()`; auto-close mobile Info Drawer on thread switch (`<= 1040px`).
  5. `js/components/messengerMessages.js`: Added `playbackGen` guard around async voice-note `hydrateMediaRef()` playback.
  6. `js/components/modals.js`: Guarded `openLightbox` rapid-next `idb://` hydration with `list[idx] === target`.
  7. `js/components/chatDock.js` & `js/components/messengerComposer.js`: Preserve typed input & saved drafts when `store.sendMessage()` returns `!res.ok`.
- **P2 Contrast, Accessibility, Defensive Validation & Test Rigor (`6`):**
  8. `css/tokens.css`: Raised dark `--text-muted` from `#9ca0a5` (`4.27:1`) to `#a4a8ad` (`4.65:1` WCAG AA over `--bg-input` `#3a3b3c`).
  9. `tests/e2e/v24-checks.mjs`: Replaced tautological `preservedScroll >= 0` with persistent style-capped `preservedScroll > 0` assertion and added Messenger popover navigation check on `#/messages`.
  10. `js/views/feedView.js` & `js/views/friendsView.js`: Checked `store.sendMessage().ok` before recording birthday wishes or showing success toast.
  11. `js/state/platformActions.js` & `js/state/store.js`: Routed `logout()` draft cleanup through the injected `storage` backend (`clearDraftStorage`).
  12. `js/components/stories.js` & `js/views/watchView.js`: Synced `aria-pressed` on Story Viewer pause/resume button and live `Playback speed Nx` `aria-label` on Watch speed toggle.
  13. `js/views/savedView.js` & `js/state/socialActions.js`: Added `decoding="async"` on Saved thumbnails and `hasUser()` guard in `acceptFriend()`.
- **P3 Release Hygiene & Tests (`3`):**
  14. Added 3 unit regression assertions in `tests/unit/store.test.mjs` (`18/18` pass).
  15. Bumped `package.json` (`2.6.0`), `sw.js` (`fb-clone-v2.6.0`), `README.md`, and `CHANGELOG.md`.
  16. Confirmed all `101` first-party source files stay strictly `< 400` lines (`0` warnings).

## Gate B1 Local Evidence (`npm run verify`)

- `check:sizes`: **PASS** — `101` source files inspected (vendor exceptions: `1`), `0` failures, `0` warnings.
- `check:static`: **PASS** — syntax, CSP/XSS hygiene, relative paths, `135` local assets, `1417 KB` image budget verified.
- `test:unit`: **PASS** — `18/18` passed (`365.9ms`).
- `test:e2e`: **PASS** — real-mouse reactions, native upload, IndexedDB round-trip, Messenger popover on `#/messages`, `scrollTop > 0` preservation, Marketplace, Gaming, subpath, responsive & a11y verified.
- Total duration: `41.69s` (`0` errors, `0` warnings).

---

## `v2.6.1` Micro-Polish Addendum (`fb-clone-v2.6.1`)

- `js/views/pagesView.js`, `js/views/searchView.js`, `js/views/groupDetailView.js`: Filtered blocked-owner Pages and blocked direct `#/groups/:groupId` deep-links.
- `js/utils/mediaStore.js`, `js/components/imageUploader.js`: Added `deleteMediaRef(ref)` to immediately purge blobs persisted after mid-compression modal close (`!container.isConnected`).
- `js/views/groupsView.js`, `js/components/watchExtras.js`: Added inline `role="alert"` validation to Create Group modal and `decoding="async"` on Reels hero images.
- `docs/ARCHITECTURE.md`, `package.json`, `sw.js`, `README.md`, `CHANGELOG.md`: Synchronized to `v2.6.1` (`fb-clone-v2.6.1`).
- Gate B1 (`npm run verify`): **PASS** in `33.40s` (`101` source files, `135` local assets, `18/18` unit tests, Playwright E2E, `0` errors, `0` warnings).
