/**
 * Playwright headless Chrome E2E, GitHub Pages subpath parity, responsive overflow,
 * and WCAG accessibility verification suite.
 * Guarantees browser and HTTP server cleanup in finally.
 */

import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startServer } from '../../scripts/dev-server.mjs';

const require = createRequire(import.meta.url);

function loadPlaywright() {
    const candidates = ['playwright-core', 'playwright', '/usr/share/nodejs/playwright'];
    for (const target of candidates) {
        try {
            return require(target);
        } catch {
            // Try next candidate
        }
    }
    throw new Error('Playwright module not found. Run npm install to install devDependency playwright-core.');
}

async function detectExecutablePath() {
    for (const candidate of ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser']) {
        try {
            await fs.access(candidate);
            return candidate;
        } catch {
            // Continue searching
        }
    }
    return undefined;
}

const { chromium } = loadPlaywright();
const executablePath = await detectExecutablePath();
const screenshotDir = process.env.CAPTURE_SCREENSHOTS_DIR || '';

const serverInstance = await startServer({ port: 0, basePath: '/facebook-clone' });
const baseUrl = serverInstance.url;
let browser = null;

const consoleErrors = [];
const pageErrors = [];
const failedRequests = [];

async function capture(page, name) {
    if (!screenshotDir) return;
    await fs.mkdir(screenshotDir, { recursive: true });
    await page.screenshot({ path: path.join(screenshotDir, `${name}.png`), fullPage: false });
}

async function assertNoOverflow(page, label) {
    const metrics = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
    }));
    assert.ok(
        metrics.scrollWidth <= metrics.clientWidth + 1,
        `${label}: horizontal overflow detected (${metrics.scrollWidth} > ${metrics.clientWidth})`
    );
}

async function assertAccessibilityBasics(page, label) {
    const audit = await page.evaluate(() => {
        const missingAlt = Array.from(document.querySelectorAll('img')).filter((img) => !img.getAttribute('alt')?.trim()).length;
        const unnamedBtns = Array.from(document.querySelectorAll('button')).filter((btn) => {
            const style = window.getComputedStyle(btn);
            if (style.display === 'none' || style.visibility === 'hidden') return false;
            return !(btn.textContent?.trim() || btn.getAttribute('aria-label')?.trim() || btn.getAttribute('title')?.trim());
        }).length;
        return { missingAlt, unnamedBtns };
    });
    assert.equal(audit.missingAlt, 0, `${label}: images missing alt text`);
    assert.equal(audit.unnamedBtns, 0, `${label}: buttons missing accessible names`);
}

try {
    browser = await chromium.launch({
        headless: true,
        ...(executablePath ? { executablePath } : {}),
    });

    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();

    page.on('console', (msg) => {
        if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('response', (res) => {
        if (res.status() >= 400) failedRequests.push(`${res.status()} ${res.url()}`);
    });

    // 1. Login Page — negative validation + Demo login under GitHub Pages subpath
    await page.goto(`${baseUrl}/index.html`, { waitUntil: 'networkidle' });
    await assertNoOverflow(page, 'Login Desktop');
    await assertAccessibilityBasics(page, 'Login Desktop');
    await capture(page, '01-login-desktop');

    await page.click('.btn-login-submit');
    const loginErr = await page.textContent('#login-error');
    assert.ok(loginErr.includes('cannot be empty'), 'Expected empty login validation error');

    await page.click('#open-signup-btn');
    await page.waitForSelector('[role="dialog"][aria-modal="true"]');
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('[role="dialog"]').count(), 0, 'Escape should close signup modal');

    await page.click('#demo-login-btn');
    await page.waitForURL(/\/facebook-clone\/home\.html#\/feed/);
    await page.waitForSelector('.post-card');
    await assertNoOverflow(page, 'Feed Desktop');
    await assertAccessibilityBasics(page, 'Feed Desktop');
    const avatarBox = await page.locator('.composer-card .avatar-md').boundingBox();
    assert.ok(avatarBox && avatarBox.width <= 44 && avatarBox.height <= 44, `Avatar size regression: ${JSON.stringify(avatarBox)}`);
    await capture(page, '02-feed-light-desktop');

    // 2. Notification counter is numeric (fixes legacy NaN bug) + Mark all read
    const notifBadge = await page.textContent('#notification-badge');
    assert.match(notifBadge.trim(), /^\d+$/, 'Notification badge must be numeric');
    await page.click('button[aria-label^="Notifications"]');
    await page.click('text=Mark all read');
    assert.equal(await page.locator('#notification-badge').count(), 0, 'Badge should disappear after Mark all read');

    // 3. Create Post with XSS payload -> renders safely as text & persists on reload
    const xssPayload = '<img src=x onerror=alert(1)> Verified E2E Post';
    await page.click('.composer-trigger');
    await page.waitForSelector('#composer-textarea');
    await page.fill('#composer-textarea', xssPayload);
    await page.click('.modal-dialog button[type="submit"]');
    await page.waitForSelector('.post-card');
    const firstPostText = await page.locator('.post-card .post-body').first().textContent();
    assert.equal(firstPostText, xssPayload);

    await page.reload({ waitUntil: 'networkidle' });
    const persistedText = await page.locator('.post-card .post-body').first().textContent();
    assert.equal(persistedText, xssPayload, 'Created post must persist across reload');

    // 4. 7-Reaction picker + Comment
    const firstPost = page.locator('.post-card').first();
    await firstPost.locator('.post-action-item').first().hover();
    await firstPost.locator('button[aria-label="React Love"]').click();
    assert.equal(await firstPost.locator('.reaction-count').textContent(), '1', 'Love reaction must increment count to 1');
    await firstPost.locator('.post-action-btn:has-text("Comment")').click();
    await firstPost.locator('.comment-input-box input').fill('Awesome vanilla JS!');
    await firstPost.locator('button[aria-label="Submit comment"]').click();
    assert.ok((await firstPost.textContent()).includes('Awesome vanilla JS!'));

    // 5. Story Viewer modal + Escape dismissal
    await page.click('.story-tile[aria-label*="Sarah Johnson"]');
    await page.waitForSelector('.story-viewer-stage[aria-modal="true"]');
    await capture(page, '03-story-viewer');
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('.story-viewer-stage').count(), 0);

    // 6. Messenger Chat Dock + simulated reply
    await page.locator('.feed-sidebar-right button:has-text("Sarah Johnson")').click();
    await page.waitForSelector('.chat-window');
    await page.fill('.chat-window .chat-input-bar input', 'Hey Sarah from E2E!');
    await page.click('.chat-window button[aria-label="Send message"]');
    await page.waitForFunction(() => document.querySelectorAll('.chat-window .chat-msg').length >= 3);

    // 7. Dark Mode toggle + reload persistence
    await page.click('#account-menu-btn');
    await page.click('#theme-toggle-btn');
    assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'dark');
    await capture(page, '04-feed-dark-chat');
    await page.reload({ waitUntil: 'networkidle' });
    assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'dark');

    // 8. Navigate all remaining views + interactive checks
    for (const [route, heading] of [
        ['#/profile', 'John Doe'],
        ['#/friends', 'Friends'],
        ['#/watch', 'Video'],
        ['#/marketplace', 'Marketplace'],
        ['#/groups', 'Groups'],
        ['#/gaming', 'Gaming'],
        ['#/saved', 'Saved'],
    ]) {
        await page.goto(`${baseUrl}/home.html${route}`, { waitUntil: 'networkidle' });
        await assertNoOverflow(page, `Route ${route}`);
        await assertAccessibilityBasics(page, `Route ${route}`);
        const text = await page.locator('#app-main').textContent();
        assert.ok(text.includes(heading), `Expected "${heading}" on ${route}`);
    }

    await page.goto(`${baseUrl}/home.html#/profile`, { waitUntil: 'networkidle' });
    await capture(page, '05-profile-dark');

    await page.goto(`${baseUrl}/home.html#/gaming`, { waitUntil: 'networkidle' });
    await page.click('#launch-memory-game-btn');
    await page.waitForSelector('.memory-board');
    await page.keyboard.press('Escape');

    // 9. Unknown hash falls back cleanly to feed
    await page.goto(`${baseUrl}/home.html#/does-not-exist`, { waitUntil: 'networkidle' });
    await page.waitForSelector('.stories-rail');

    // 10. Responsive checks: Tablet (900x900) and Mobile (390x844)
    await page.setViewportSize({ width: 900, height: 900 });
    await page.goto(`${baseUrl}/home.html#/feed`, { waitUntil: 'networkidle' });
    await assertNoOverflow(page, 'Feed Tablet 900px');

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${baseUrl}/home.html#/feed`, { waitUntil: 'networkidle' });
    await assertNoOverflow(page, 'Feed Mobile 390px');
    const mobileNavVisible = await page.locator('#mobile-bottom-nav').isVisible();
    assert.equal(mobileNavVisible, true, 'Mobile bottom nav should be visible at 390px');
    const closeChatBtn = page.locator('.chat-window button[aria-label^="Close chat"]');
    if (await closeChatBtn.count()) await closeChatBtn.first().click();
    await capture(page, '06-feed-mobile');

    assert.deepEqual(consoleErrors, [], `Console errors: ${consoleErrors.join('; ')}`);
    assert.deepEqual(pageErrors, [], `Page errors: ${pageErrors.join('; ')}`);
    assert.deepEqual(failedRequests, [], `Failed requests: ${failedRequests.join('; ')}`);

    console.log('[test:e2e] PASS — All E2E, subpath (/facebook-clone/), responsive, and a11y checks passed with 0 errors.');
} finally {
    if (browser) await browser.close();
    await serverInstance.close();
}
