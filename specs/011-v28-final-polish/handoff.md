# Gate B1 Handoff — `v2.8.0` Complete Persona Isolation & Refreshed Showcase Media

**Release:** `v2.8.0` (`fb-clone-v2.8.0`)
**Date:** 2027-01-02
**Scope:** Final two cosmetic nice-to-haves — 100% per-persona isolation (`pages[].followedByUser`, `gamingStreams[].followedByUser`, `stories[].viewedByUser`) and regenerated `docs/media/demo.gif` + 15 showcase JPGs featuring live Marketplace Offer cards in Messenger.

## Changes Verified

- **100% Per-Persona State Isolation (`js/state/storeNormalize.js`, `js/state/communityActions.js`, `js/state/platformActions.js`, `js/state/socialActions.js`):**
  - Added compact `saveUserFlag()` / `syncUserFlag()` helpers in `storeNormalize.js` syncing `groups.joined`, `pages.following`, `gamingStreams.following`, and `stories.viewed` per persona (`SCHEMA_VERSION = 7` preserved).
  - Updated `toggleFollowPage()`, `createPage()`, `toggleFollowStreamer()`, `markStoryViewed()`, and `appendStorySlides()` (resetting `story.viewedByUser = {}` on slide append so all personas see newly appended slides unread).
- **Refreshed Showcase Media (`scripts/capture-showcase.mjs`, `docs/media/`):**
  - Updated `scripts/capture-showcase.mjs` to trigger a live Marketplace Offer on `mkt-2` before capturing `messenger-light.jpg`, `messenger-dark.jpg`, and `demo.gif` (`1,195 KB`, `11` frames + `15` JPGs).
- **Test Rigor (`tests/unit/v27-features.test.mjs`, `tests/e2e/run-e2e.mjs`):**
  - Added unit test verifying per-persona `pages.following`, `gamingStreams.following`, and `stories.viewed` + cross-persona `appendStorySlides()` unread reset (`21/21` unit tests pass).
  - Hardened `tests/e2e/run-e2e.mjs` reaction-dock hover glide to wait for post-reload IndexedDB image decode and reaction-dock opacity settle before clicking.

## Gate B1 Local Evidence (`npm run verify`)

- `check:sizes`: **PASS** — `102` source files (vendor exceptions: `1`), `0` failures, `0` warnings.
- `check:static`: **PASS** — syntax, CSP/XSS hygiene, relative paths, `135` local assets, `1,417 KB` image budget verified.
- `test:unit`: **PASS** — `21/21` passed (`540.7ms`).
- `test:e2e`: **PASS** — all 15 routes + `wave4-checks` + `v21-checks` + `v24-checks`, `0` errors.
- Total duration: `37.08s` (`0` errors, `0` warnings).
