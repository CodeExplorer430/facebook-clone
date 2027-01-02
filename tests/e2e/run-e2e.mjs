/**
 * Playwright headless Chrome E2E, GitHub Pages subpath parity, real-mouse reaction dock,
 * native file upload, Marketplace Apparel creation, Gaming live stream, responsive & a11y suite.
 */

import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { startServer } from '../../scripts/dev-server.mjs';
import { runWave4Checks } from './wave4-checks.mjs';
import { runV21Checks } from './v21-checks.mjs';
import { runV24Checks } from './v24-checks.mjs';

const require = createRequire(import.meta.url);
const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

function loadPlaywright() {
    for (const target of ['playwright-core', 'playwright', '/usr/share/nodejs/playwright']) {
        try {
            return require(target);
        } catch {
            // Try next candidate
        }
    }
    throw new Error('Playwright module not found. Run npm install.');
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
const sampleUploadFile = path.join(ROOT_DIR, 'images/stories/story2.jpg');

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
    const metrics = await page.evaluate(() => {
        const vw = window.innerWidth;
        const culprits = [];
        for (const el of document.querySelectorAll('#app-header > *, #app-main .card, #app-main .post-card, .messenger-layout')) {
            const st = window.getComputedStyle(el);
            if (st.display === 'none' || st.visibility === 'hidden') continue;
            const r = el.getBoundingClientRect();
            if (r.width > 0 && r.right > vw + 3) {
                culprits.push(`${el.className || el.tagName}(${Math.round(r.right)}>${vw})`);
            }
        }
        return {
            scrollWidth: document.documentElement.scrollWidth,
            clientWidth: document.documentElement.clientWidth,
            culprits,
        };
    });
    assert.ok(
        metrics.scrollWidth <= metrics.clientWidth + 1 && metrics.culprits.length === 0,
        `${label}: horizontal overflow (scroll=${metrics.scrollWidth}/${metrics.clientWidth}, clipped=${metrics.culprits.join(', ')})`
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

    // 1. Login Page (Classic UI + autocomplete="off" + inline demo note + author footer)
    await page.goto(`${baseUrl}/index.html`, { waitUntil: 'networkidle' });
    await assertNoOverflow(page, 'Login Desktop');
    await assertAccessibilityBasics(page, 'Login Desktop');
    assert.equal(await page.locator('#login-password').getAttribute('autocomplete'), 'off', 'Demo password field must disable credential autofill');
    assert.equal(await page.locator('.login-demo-note').isVisible(), true, 'Inline demo note must be visible');
    assert.ok((await page.textContent('.login-copyright')).includes('Miguel Harvey N. Velasco'));
    await capture(page, '01-login-desktop');

    await page.click('.btn-login-submit');
    assert.ok((await page.textContent('#login-error')).includes('cannot be empty'));

    await page.click('#open-signup-btn');
    await page.waitForSelector('[role="dialog"][aria-modal="true"]');
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('[role="dialog"]').count(), 0);

    await page.click('#demo-login-btn');
    await page.waitForURL(/\/facebook-clone\/home\.html#\/feed/);
    await page.waitForSelector('.post-card');
    await assertNoOverflow(page, 'Feed Desktop');
    await assertAccessibilityBasics(page, 'Feed Desktop');
    const avatarBox = await page.locator('.composer-card .avatar-md').boundingBox();
    assert.ok(avatarBox && avatarBox.width <= 44 && avatarBox.height <= 44, 'Avatar size regression');

    // Comments are visibly rendered on feed right away
    assert.ok(await page.locator('.post-card .comment-bubble').first().isVisible(), 'Comments must be clearly visible');
    assert.ok(await page.locator('.post-card .comment-input-box input').first().isVisible(), 'Comment composer must be visible');
    await capture(page, '02-feed-light-desktop');

    // 2. Notifications numeric badge, Unread filter stays open, & Mark all read
    const notifBadge = await page.textContent('#notification-badge');
    assert.match(notifBadge.trim(), /^\d+$/);
    await page.click('button[aria-label^="Notifications"]');
    await page.click('.popover-panel button:has-text("Unread")');
    assert.equal(await page.locator('.popover-panel').isVisible(), true, 'Notifications popover must stay open when toggling Unread filter');
    await page.click('text=Mark all read');
    assert.equal(await page.locator('#notification-badge').count(), 0);

    // 2b. Focus preservation across keystrokes in Feed Contacts search
    const contactSearch = page.locator('[data-focus-key="feed-contact-search"]');
    await contactSearch.click();
    await page.keyboard.type('Sarah');
    assert.equal(await page.locator('[data-focus-key="feed-contact-search"]').inputValue(), 'Sarah', 'Contact search must retain focus across keystrokes');
    await page.locator('[data-focus-key="feed-contact-search"]').fill('');

    // 3. Create Post with XSS text + NATIVE FILE UPLOAD via setInputFiles
    const xssPayload = '<img src=x onerror=alert(1)> Weekend coffee walk!';
    await page.click('.composer-action-btn:has-text("Photo/video")');
    await page.waitForSelector('#post-photo-file-input', { state: 'attached' });
    await page.setInputFiles('#post-photo-file-input', sampleUploadFile);
    await page.waitForSelector('.upload-preview-img');
    await page.fill('#composer-textarea', xssPayload);
    await page.click('.modal-dialog button[type="submit"]');

    await page.waitForSelector('.post-card');
    const firstPost = page.locator('.post-card').first();
    assert.equal(await firstPost.locator('.post-body').textContent(), xssPayload);
    assert.ok(await firstPost.locator('.post-media-img').isVisible(), 'Uploaded image must render in new post');

    await page.reload({ waitUntil: 'networkidle' });
    assert.equal(await page.locator('.post-card .post-body').first().textContent(), xssPayload);
    await page.waitForFunction(() => {
        const img = document.querySelector('.post-card .post-media-img');
        return img && img.complete && img.naturalWidth > 0;
    });

    // 4. REAL LINEAR MOUSE GLIDE into 7-Reaction Dock (no force: true!)
    const likeBtn = page.locator('.post-card').first().locator('.post-action-item').first().locator('.post-action-btn');
    await likeBtn.evaluate((el) => el.scrollIntoView({ block: 'center' }));
    const likeBox = await likeBtn.boundingBox();
    await page.mouse.move(likeBox.x + likeBox.width / 2, likeBox.y + likeBox.height / 2);
    await page.locator('.post-card').first().locator('.reaction-dock.open').waitFor({ state: 'visible' });
    await page.waitForFunction(() => {
        const dock = document.querySelector('.post-card .reaction-dock.open');
        return dock && Number(getComputedStyle(dock).opacity) === 1;
    });
    const loveChoice = page.locator('.post-card').first().locator('button[aria-label="React Love"]');
    const loveBox = await loveChoice.boundingBox();
    await page.mouse.move(loveBox.x + loveBox.width / 2, loveBox.y + loveBox.height / 2, { steps: 12 });
    await loveChoice.click();
    assert.equal(await page.locator('.post-card').first().locator('.reaction-count').textContent(), '1');

    // Add comment via visible comment bar
    await page.locator('.post-card').first().locator('.comment-input-box input').fill('Love that photo!');
    await page.locator('.post-card').first().locator('button[aria-label="Submit comment"]').click();
    assert.ok((await page.locator('.post-card').first().textContent()).includes('Love that photo!'));

    // 5. Story Viewer + Escape
    await page.click('.story-tile[aria-label*="Sarah Johnson"]');
    await page.waitForSelector('.story-viewer-stage[aria-modal="true"]');
    await capture(page, '03-story-viewer');
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('.story-viewer-stage').count(), 0);

    // 6. Messenger Chat + Dark Mode persistence
    await page.locator('.feed-sidebar-right button:has-text("Sarah Johnson")').click();
    await page.waitForSelector('.chat-window');
    await page.fill('.chat-window .chat-input-bar input[type="text"]', 'See you at the coffee walk!');
    await page.click('.chat-window button[aria-label="Send message"]');
    await page.waitForFunction(() => document.querySelectorAll('.chat-window .chat-msg').length >= 3);

    await page.click('#account-menu-btn');
    await page.click('#theme-toggle-btn');
    assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'dark');
    await capture(page, '04-feed-dark-chat');

    // 7. Marketplace All ("Today's Picks") + Apparel creation with native upload
    await page.goto(`${baseUrl}/home.html#/marketplace`, { waitUntil: 'networkidle' });
    await assertNoOverflow(page, 'Marketplace All');
    await capture(page, '05a-marketplace-all');
    await page.click('.view-sidebar button:has-text("Apparel")');
    assert.ok(await page.locator('.listing-card').count() >= 2, 'Apparel category must have realistic seeded listings');
    await page.click('#open-create-listing-btn');
    await page.waitForSelector('#listing-category-select');
    assert.equal(await page.inputValue('#listing-category-select'), 'Apparel', 'Category must default to active Apparel filter');
    await page.setInputFiles('#listing-photo-file-input', sampleUploadFile);
    await page.waitForSelector('.upload-preview-img');
    await page.fill('#listing-title-input', 'Oversized Flannel Shirt (L)');
    await page.fill('#listing-price-input', '35');
    await page.click('.modal-dialog button[type="submit"]');
    assert.ok((await page.locator('#app-main').textContent()).includes('Oversized Flannel Shirt (L)'));
    await capture(page, '05-marketplace-apparel');

    // 8. Authentic Gaming Hub (zero Memory Match slop) + Live Stream Modal + Live Chat
    await page.goto(`${baseUrl}/home.html#/gaming`, { waitUntil: 'networkidle' });
    const gamingText = await page.locator('#app-main').textContent();
    assert.ok(!gamingText.includes('Memory Match'), 'AI-slop Memory Match Studio must be removed');
    await capture(page, '06a-gaming-hub');
    await page.click('#watch-featured-stream-btn');
    await page.waitForSelector('.stream-chat-panel');
    await page.fill('.stream-chat-panel input', 'What a clutch play!');
    await page.click('.stream-chat-panel button[aria-label="Send chat message"]');
    assert.ok((await page.locator('.stream-chat-messages').textContent()).includes('What a clutch play!'));
    await capture(page, '06-gaming-stream');
    await page.keyboard.press('Escape');

    // 9. Watch Video Feed + Like toggle + Video Comment + Reels
    await page.goto(`${baseUrl}/home.html#/watch`, { waitUntil: 'networkidle' });
    await page.waitForSelector('.post-card .post-action-btn');
    const watchLikeBtn = page.locator('.post-card .post-action-btn').first();
    const wasPressed = await watchLikeBtn.getAttribute('aria-pressed');
    await watchLikeBtn.click();
    assert.notEqual(await page.locator('.post-card .post-action-btn').first().getAttribute('aria-pressed'), wasPressed, 'Watch Like must toggle aria-pressed');
    await page.locator('.post-card .comment-input-box input').first().fill('Great video cinematography!');
    await page.locator('.post-card button[aria-label="Post video comment"]').first().click();
    assert.ok((await page.locator('.post-card').first().textContent()).includes('Great video cinematography!'));
    await capture(page, '06b-watch-feed');
    await page.click('.view-sidebar button:has-text("Reels")');
    await page.waitForSelector('.reel-card');

    // 10. Full 3-Pane Messenger (#/messages): Search focus, Send, Theme, Voice, Call Modal
    await page.goto(`${baseUrl}/home.html#/messages`, { waitUntil: 'networkidle' });
    await page.waitForSelector('.messenger-layout');
    await assertNoOverflow(page, 'Messenger Desktop');
    await assertAccessibilityBasics(page, 'Messenger Desktop');
    const msgSearch = page.locator('[data-focus-key="msg-list-search"]');
    await msgSearch.click();
    await page.keyboard.type('Sarah');
    assert.equal(await page.locator('[data-focus-key="msg-list-search"]').inputValue(), 'Sarah', 'Messenger search must retain focus');
    await page.locator('[data-focus-key="msg-list-search"]').fill('');
    const prevRows = await page.locator('.messenger-messages-scroll .msg-row').count();
    const msgInput = page.locator('.messenger-composer-bar input[type="text"]');
    await msgInput.fill('Ready for the weekend shoot!');
    await msgInput.press('Enter');
    await page.locator('.messenger-messages-scroll', { hasText: 'Ready for the weekend shoot!' }).waitFor({ state: 'visible' });
    await page.waitForFunction((n) => document.querySelectorAll('.messenger-messages-scroll .msg-row').length >= n, prevRows + 2);
    // Switch chat theme & record simulated voice note
    await page.click('.theme-dots button[aria-label*="Berry"]');
    await page.click('.messenger-composer-bar button[aria-label="Record voice note"]');
    await page.waitForSelector('.messenger-composer-bar button[aria-label="Stop and send voice note"]');
    await page.waitForTimeout(200);
    await page.click('.messenger-composer-bar button[aria-label="Stop and send voice note"]');
    assert.ok(await page.locator('.msg-voice-pill').count() >= 1);
    await capture(page, '08-messenger-desktop');
    // Open & close Voice/Video Call modal cleanly (graceful fallback, 0 errors)
    await page.click('#messenger-video-call-btn');
    await page.waitForSelector('.call-stage');
    await capture(page, '09-messenger-call');
    await page.click('#end-call-btn');
    assert.equal(await page.locator('.call-stage').count(), 0);

    // 11. Feed Share-to-Feed Modal + Reaction Breakdown Modal
    await page.goto(`${baseUrl}/home.html#/feed`, { waitUntil: 'networkidle' });
    await page.locator('.post-card').first().locator('.reaction-count').click();
    await page.waitForSelector('[role="dialog"][aria-modal="true"]');
    await page.keyboard.press('Escape');
    const postsBeforeShare = await page.locator('.post-card').count();
    await page.locator('.post-card').first().locator('button:has-text("Share")').click();
    await page.waitForSelector('[role="dialog"][aria-modal="true"]');
    await page.click('#confirm-share-feed-btn');
    assert.equal(await page.locator('[role="dialog"]').count(), 0);
    assert.equal(await page.locator('.post-card').count(), postsBeforeShare + 1);

    // 12. Group Detail, Events, Memories, Pages, Search, Settings, Profile, Friends, Saved
    const dockClose = page.locator('.chat-window button[aria-label^="Close chat"]');
    if (await dockClose.count()) await dockClose.first().click();

    await page.goto(`${baseUrl}/home.html#/groups/grp-1`, { waitUntil: 'networkidle' });
    await assertNoOverflow(page, 'Group Detail');
    await assertAccessibilityBasics(page, 'Group Detail');
    await capture(page, '10-group-detail');

    await page.goto(`${baseUrl}/home.html#/events`, { waitUntil: 'networkidle' });
    await assertNoOverflow(page, 'Events');
    await assertAccessibilityBasics(page, 'Events');
    await capture(page, '11-events');

    await page.goto(`${baseUrl}/home.html#/settings`, { waitUntil: 'networkidle' });
    await assertNoOverflow(page, 'Settings');
    await assertAccessibilityBasics(page, 'Settings');
    await page.click('.view-sidebar button:has-text("Privacy")');
    assert.ok((await page.locator('#app-main').textContent()).includes('Blocked Users'));
    await capture(page, '12-settings');

    // Permalink #/post/post-1 & Search Results #/search/ramen (valid video thumb, no "undefined" / "views views")
    await page.goto(`${baseUrl}/home.html#/post/post-1`, { waitUntil: 'networkidle' });
    await page.waitForSelector('.post-card');
    await assertNoOverflow(page, 'Post Permalink');

    await page.goto(`${baseUrl}/home.html#/search/ramen`, { waitUntil: 'networkidle' });
    const searchBody = await page.locator('#app-main').textContent();
    assert.ok(!searchBody.includes('undefined') && !searchBody.includes('views views'), 'Search video results must render cleanly');
    const searchVideoThumbOk = await page.evaluate(() => {
        const imgs = Array.from(document.querySelectorAll('#app-main img'));
        return imgs.length > 0 && imgs.every((img) => img.complete && img.naturalWidth > 0);
    });
    assert.equal(searchVideoThumbOk, true, 'Search result thumbnails must load cleanly');

    for (const [route, heading] of [
        ['#/profile', 'John Doe'],
        ['#/friends', 'Friends'],
        ['#/groups', 'Groups'],
        ['#/memories', 'Memories'],
        ['#/pages', 'Pages'],
        ['#/search/coffee', 'Search Results'],
        ['#/saved', 'Saved'],
    ]) {
        await page.goto(`${baseUrl}/home.html${route}`, { waitUntil: 'networkidle' });
        await assertNoOverflow(page, `Route ${route}`);
        await assertAccessibilityBasics(page, `Route ${route}`);
        assert.ok((await page.locator('#app-main').textContent()).includes(heading));
    }

    // 12b. Wave 4 features (Polls, #hashtags, @mentions, Ctrl+K, ?, JSON backup) + Service Worker + Real Offline Reload + CLS
    await runWave4Checks(page, baseUrl, context);

    // 12c. v2.1–v2.3 features (i18n, Persona Switcher + Messenger, Story Studio, Watch CC/PiP/Categories, Marketplace Max=0)
    await runV21Checks(page, baseUrl);

    // 12d. v2.4.0 features (IndexedDB media store, #///, 404.html, draft isolation, combobox ARIA, PiP handoff)
    await runV24Checks(page, baseUrl, sampleUploadFile);

    // 13. Responsive Tablet & Mobile (360px & 390px, including Mobile Messenger)
    await page.setViewportSize({ width: 900, height: 900 });
    await page.goto(`${baseUrl}/home.html#/feed`, { waitUntil: 'networkidle' });
    await assertNoOverflow(page, 'Feed Tablet 900px');

    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto(`${baseUrl}/home.html#/feed`, { waitUntil: 'networkidle' });
    await assertNoOverflow(page, 'Feed Mobile 360px');

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${baseUrl}/home.html#/feed`, { waitUntil: 'networkidle' });
    await assertNoOverflow(page, 'Feed Mobile 390px');
    assert.equal(await page.locator('#mobile-bottom-nav').isVisible(), true);
    const closeChatBtn = page.locator('.chat-window button[aria-label^="Close chat"]');
    if (await closeChatBtn.count()) await closeChatBtn.first().click();
    await capture(page, '07-feed-mobile');

    await page.goto(`${baseUrl}/home.html#/messages`, { waitUntil: 'networkidle' });
    await assertNoOverflow(page, 'Messenger Mobile 390px');
    await page.waitForFunction(() => Math.round(document.getElementById('new-group-chat-btn')?.getBoundingClientRect().width || 0) === 32);
    await capture(page, '13-messenger-mobile');

    assert.deepEqual(consoleErrors, [], `Console errors: ${consoleErrors.join('; ')}`);
    assert.deepEqual(pageErrors, [], `Page errors: ${pageErrors.join('; ')}`);
    assert.deepEqual(failedRequests, [], `Failed requests: ${failedRequests.join('; ')}`);

    console.log('[test:e2e] PASS — Real-mouse reactions, native upload, Marketplace, Gaming live stream, visible comments, subpath, responsive & a11y verified.');
} finally {
    if (browser) await browser.close();
    await serverInstance.close();
}
