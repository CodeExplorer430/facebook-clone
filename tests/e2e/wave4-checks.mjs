/**
 * Wave 4 & Offline PWA E2E verification helpers:
 * Interactive Feed Polls, #hashtags & @mention autocomplete, Ctrl+K Command Palette,
 * ? Keyboard Shortcuts, j/k feed focus, JSON backup validation, Service Worker & CLS check.
 */

import assert from 'node:assert/strict';

export async function runWave4Checks(page, baseUrl, context = null) {
    await page.goto(`${baseUrl}/home.html#/feed`, { waitUntil: 'networkidle' });
    await page.waitForSelector('.poll-card');

    // 1. Vote & switch vote on seeded Feed Poll
    const pollCard = page.locator('.poll-card').first();
    const firstOpt = pollCard.locator('.poll-option-btn').first();
    await firstOpt.click();
    assert.equal(await firstOpt.getAttribute('aria-pressed'), 'true', 'Poll vote must activate option');
    const secondOpt = pollCard.locator('.poll-option-btn').nth(1);
    await secondOpt.click();
    assert.equal(await secondOpt.getAttribute('aria-pressed'), 'true', 'Switching poll vote must update active choice');

    // 2. Composer @mention autocomplete + Poll creation
    await page.click('#open-composer-trigger');
    await page.waitForSelector('#composer-textarea');
    await page.click('#composer-textarea');
    await page.keyboard.type('Hey @Sar');
    await page.waitForSelector('.mention-dropdown:not(.hidden)');
    await page.keyboard.press('Enter');
    const composerVal = await page.inputValue('#composer-textarea');
    assert.ok(composerVal.includes('@Sarah '), `Expected @Sarah mention insertion, got: ${composerVal}`);

    await page.click('#composer-poll-toggle');
    await page.fill('#composer-poll-question', 'Best post-run drink?');
    await page.fill('input[aria-label="Poll option 1"]', 'Iced Americano');
    await page.fill('input[aria-label="Poll option 2"]', 'Fresh Coconut Water');
    await page.click('.modal-dialog button[type="submit"]');
    assert.ok((await page.locator('.poll-card').first().textContent()).includes('Best post-run drink?'));

    // 3. Clickable #hashtag link routes to Search Results
    await page.locator('.hashtag-link').first().click();
    await page.waitForURL(/#\/search\//);
    await page.locator('#app-main h1', { hasText: 'Search Results' }).waitFor({ state: 'visible' });

    // 4. Ctrl+K Command Palette quick jump to Events
    await page.keyboard.press('Control+k');
    await page.waitForSelector('#command-palette-input');
    await page.fill('#command-palette-input', 'Events');
    await page.keyboard.press('Enter');
    await page.waitForURL(/#\/events/);
    await page.locator('#app-main h1', { hasText: 'Events' }).waitFor({ state: 'visible' });

    // 5. Keyboard Shortcuts modal (?) + j/k Feed post focus
    await page.goto(`${baseUrl}/home.html#/feed`, { waitUntil: 'networkidle' });
    await page.waitForSelector('.poll-card');
    await page.keyboard.press('?');
    await page.waitForSelector('.shortcuts-grid');
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('.shortcuts-grid').count(), 0);

    await page.keyboard.press('j');
    assert.equal(await page.locator('.post-card.post-card-focused').count(), 1, 'j key must focus a feed post');

    // 6. Settings JSON Backup Export button, Invalid Import guard & Valid Round-Trip Import
    await page.goto(`${baseUrl}/home.html#/settings`, { waitUntil: 'networkidle' });
    await page.click('.view-sidebar button:has-text("Display & Accessibility")');
    await page.waitForSelector('#export-backup-btn');
    await page.setInputFiles('#import-backup-input', {
        name: 'corrupt.json',
        mimeType: 'application/json',
        buffer: Buffer.from('{not-valid-json'),
    });
    await page.locator('#app-main .login-error-box', { hasText: 'Invalid JSON' }).waitFor({ state: 'visible' });

    const validJson = await page.evaluate(() => window.localStorage.getItem('fb_clone_state_v1'));
    assert.ok(validJson, 'Expected persisted localStorage state for valid JSON round-trip test');
    await page.setInputFiles('#import-backup-input', {
        name: 'valid-backup.json',
        mimeType: 'application/json',
        buffer: Buffer.from(validJson),
    });
    await page.locator('#toast-root', { hasText: /restored|imported/i }).waitFor({ state: 'visible' });

    // 7. Service Worker registration, Real Offline Reload & real PerformanceObserver CLS verification
    const pwaMetrics = await page.evaluate(async () => {
        let swScope = '';
        if ('serviceWorker' in navigator) {
            const reg = await navigator.serviceWorker.ready;
            swScope = reg.scope || '';
        }
        let cls = 0;
        if (typeof PerformanceObserver !== 'undefined') {
            cls = await new Promise((resolve) => {
                let total = 0;
                const po = new PerformanceObserver((list) => {
                    for (const e of list.getEntries()) {
                        if (!e.hadRecentInput) total += e.value || 0;
                    }
                });
                try {
                    po.observe({ type: 'layout-shift', buffered: true });
                } catch {
                    resolve(0);
                    return;
                }
                setTimeout(() => {
                    for (const e of po.takeRecords()) {
                        if (!e.hadRecentInput) total += e.value || 0;
                    }
                    po.disconnect();
                    resolve(total);
                }, 50);
            });
        }
        return { swScope, cls };
    });
    assert.ok(pwaMetrics.swScope.includes('/facebook-clone/'), `SW must register under /facebook-clone/, got: ${pwaMetrics.swScope}`);
    assert.ok(pwaMetrics.cls <= 0.05, `CLS exceeded 0.05 budget: ${pwaMetrics.cls}`);

    if (context) {
        // Ensure SW controls the page, then test genuine offline reload from precache
        await page.goto(`${baseUrl}/home.html#/feed`, { waitUntil: 'networkidle' });
        await context.setOffline(true);
        try {
            await page.reload({ waitUntil: 'domcontentloaded' });
            await page.waitForSelector('.post-card');
            assert.equal(await page.locator('#offline-banner').isVisible(), true, 'Offline banner must show when offline');
        } finally {
            await context.setOffline(false);
        }
    }
}
