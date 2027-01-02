/**
 * v2.1.0 E2E checks: Live i18n language switching (Login -> App Shell),
 * Multi-User Persona Switcher with two-sided Messenger, Multi-Slide Story Studio + Stickers,
 * and Watch Closed Captions (CC) + Floating Mini-Player (PiP).
 */

import assert from 'node:assert/strict';

export async function runV21Checks(page, baseUrl) {
    // 1. Live i18n switch on Login page -> persists into App Shell
    await page.goto(`${baseUrl}/index.html`, { waitUntil: 'networkidle' });
    await page.click('#language-list a[data-lang="Filipino"]');
    assert.equal((await page.textContent('.btn-login-submit')).trim(), 'Mag-log In');
    assert.equal(await page.evaluate(() => document.documentElement.lang), 'fil');
    await page.click('#demo-login-btn');
    await page.waitForURL(/home\.html#\/feed/);
    await page.waitForSelector('#open-composer-trigger');
    assert.ok((await page.textContent('#open-composer-trigger')).includes('Ano ang nasa isip mo'));

    // Secondary views render localized Filipino headings & route announcer updates
    await page.goto(`${baseUrl}/home.html#/events`, { waitUntil: 'networkidle' });
    await page.locator('#app-main h1', { hasText: 'Mga Event' }).waitFor({ state: 'visible' });
    assert.ok((await page.textContent('#route-announcer')).includes('Mga Event'));

    await page.goto(`${baseUrl}/home.html#/messages`, { waitUntil: 'networkidle' });
    await page.locator('#app-main h1', { hasText: 'Mga Chat' }).waitFor({ state: 'visible' });

    // Switch language back to English (US) via Settings
    await page.goto(`${baseUrl}/home.html#/settings`, { waitUntil: 'networkidle' });
    await page.click('.view-sidebar button:has-text("Pangkalahatan")');
    await page.waitForSelector('#settings-locale-select');
    await page.selectOption('#settings-locale-select', 'en');
    assert.equal(await page.evaluate(() => document.documentElement.lang), 'en');

    // 2. Switch active persona to Sarah Johnson & verify two-sided Messenger
    await page.goto(`${baseUrl}/home.html#/feed`, { waitUntil: 'networkidle' });
    await page.waitForSelector('#open-composer-trigger');
    await page.click('#account-menu-btn');
    await page.click('.persona-chip[data-persona-id="user2"]');
    assert.ok((await page.textContent('#open-composer-trigger')).includes('Sarah'));

    await page.goto(`${baseUrl}/home.html#/messages`, { waitUntil: 'networkidle' });
    await page.waitForSelector('.messenger-layout');
    assert.ok((await page.locator('.messenger-pane-left').textContent()).includes('John Doe'), 'Sarah must see John Doe in two-sided Messenger');
    // Sarah sends a real message to John on seeded thread 'user2' and verifies Profile excludes self from Friends
    const sarahInput = page.locator('.messenger-composer-bar input[type="text"]');
    await sarahInput.fill('Hey John from Sarah!');
    await sarahInput.press('Enter');
    await page.locator('.messenger-messages-scroll', { hasText: 'Hey John from Sarah!' }).waitFor({ state: 'visible' });

    await page.goto(`${baseUrl}/home.html#/profile`, { waitUntil: 'networkidle' });
    await page.click('.profile-tabs button[role="tab"]:has-text("Friends")');
    assert.ok(!(await page.locator('.profile-body').textContent()).includes('Sarah Johnson'), 'Profile Friends tab must never list self');

    // Switch back to John Doe
    await page.click('#account-menu-btn');
    await page.click('.persona-chip[data-persona-id="user1"]');

    // 3. Multi-Slide Story Studio with Sticker overlay
    await page.goto(`${baseUrl}/home.html#/feed`, { waitUntil: 'networkidle' });
    await page.waitForSelector('.create-story-tile');
    await page.click('.create-story-tile');
    await page.waitForSelector('#story-add-slide-btn');
    await page.click('.story-studio-layout button:has-text("🔥")');
    await page.click('#story-add-slide-btn');
    await page.fill('input[aria-label="Story slide caption"]', 'Second slide sunset');
    await page.click('.modal-dialog button[type="submit"]');
    await page.locator('.story-tile[aria-label*="John Doe"]').first().click();
    await page.waitForSelector('.story-viewer-stage .story-sticker-badge');
    await page.keyboard.press('Escape');

    // 4. Watch Deep-Link Category Switching + Closed Captions (CC) + Live Mini-Player (PiP)
    await page.goto(`${baseUrl}/home.html#/watch/vid-1`, { waitUntil: 'networkidle' });
    await page.waitForSelector('button[aria-label="Toggle closed captions"]');
    await page.locator('button[aria-label="Toggle closed captions"]').first().click();
    assert.equal(await page.locator('.video-caption-bar').first().isVisible(), true, 'CC toggle must reveal caption bar');
    await page.locator('button[aria-label="Open floating mini-player"]').first().click();
    await page.waitForSelector('#watch-mini-player');
    await page.click('#watch-mini-player button[aria-label="Close mini-player"]');
    assert.equal(await page.locator('#watch-mini-player').count(), 0);
    await page.click('.view-sidebar button:has-text("Reels")');
    await page.waitForSelector('.reel-card');

    // 5. Marketplace Max ($) = 0 free-item filter + Dynamic <title>
    await page.goto(`${baseUrl}/home.html#/marketplace`, { waitUntil: 'networkidle' });
    assert.ok((await page.title()).includes('Marketplace'), 'Document title must reflect active route');
    await page.fill('[data-focus-key="mkt-max-price"]', '0');
    assert.equal(await page.locator('.listing-card').count(), 0, 'Max=0 must exclude paid listings');
    await page.fill('[data-focus-key="mkt-max-price"]', '');

    // 6. Global Search ArrowUp from initial state wraps cleanly to last option
    await page.click('#global-search-input');
    await page.fill('#global-search-input', 'a');
    await page.waitForSelector('#global-search-listbox [role="option"]');
    await page.keyboard.press('ArrowUp');
    const lastSelected = await page.evaluate(() => {
        const opts = Array.from(document.querySelectorAll('#global-search-listbox [role="option"]'));
        return opts.length > 0 && opts[opts.length - 1].getAttribute('aria-selected') === 'true';
    });
    assert.equal(lastSelected, true, 'ArrowUp from initial search state must wrap to last option');
    await page.fill('#global-search-input', '');
    await page.keyboard.press('Escape');
}
