/**
 * Deterministic dev-only Playwright + ffmpeg showcase media generator.
 * Produces compressed v2.8.0 screenshots in docs/media/*.jpg and docs/media/demo.gif.
 */

import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { startServer } from './dev-server.mjs';

const require = createRequire(import.meta.url);
const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MEDIA_DIR = path.join(ROOT_DIR, 'docs/media');

const { chromium } = require('playwright-core');

async function detectChrome() {
    for (const p of ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser']) {
        try { await fs.access(p); return p; } catch {}
    }
    return undefined;
}

const server = await startServer({ port: 0, basePath: '/facebook-clone' });
const base = server.url;
const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'fb-showcase-'));
const gifFrames = [];
let browser = null;

async function snap(page, name, { addToGif = false, quality = 82 } = {}) {
    await page.evaluate(() => {
        const root = document.getElementById('toast-root');
        if (root) root.replaceChildren();
    });
    await page.screenshot({ path: path.join(MEDIA_DIR, `${name}.jpg`), type: 'jpeg', quality });
    if (addToGif) {
        const idx = String(gifFrames.length + 1).padStart(2, '0');
        const pngPath = path.join(tmpDir, `frame-${idx}.png`);
        await page.screenshot({ path: pngPath, type: 'png' });
        gifFrames.push(pngPath);
    }
}

try {
    await fs.mkdir(MEDIA_DIR, { recursive: true });
    browser = await chromium.launch({ headless: true, executablePath: await detectChrome() });
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
    const page = await context.newPage();

    // 1. Login Page
    await page.goto(`${base}/index.html`, { waitUntil: 'networkidle' });
    await snap(page, 'login', { addToGif: true });

    // 2. Demo Login -> Feed Light
    await page.click('#demo-login-btn');
    await page.waitForURL(/home\.html#\/feed/);
    await page.waitForSelector('.post-card');
    await snap(page, 'feed-light', { addToGif: true });

    // 3. Interactive Feed Poll (voted)
    const pollCard = page.locator('.poll-card').first();
    await pollCard.scrollIntoViewIfNeeded();
    await pollCard.locator('.poll-option-btn').first().click();
    await snap(page, 'feed-poll', { addToGif: true });

    // 4. Persona Switcher + Account Menu
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.click('#account-menu-btn');
    await page.waitForSelector('.persona-switcher-box');
    await snap(page, 'persona-i18n', { addToGif: true });
    await page.keyboard.press('Escape');

    // 5. Multi-Slide Story Studio with Stickers
    await page.click('.create-story-tile');
    await page.waitForSelector('.story-studio-layout');
    await page.click('.story-studio-layout button:has-text("🔥")');
    await page.click('.story-studio-layout button:has-text("☕ Coffee")');
    await page.fill('input[aria-label="Story slide caption"]', 'Weekend coffee walk in Makati!');
    await snap(page, 'story-studio', { addToGif: true });
    await page.keyboard.press('Escape');

    // 6. Watch Feed with Closed Captions (CC) & PiP Mini-Player
    await page.goto(`${base}/home.html#/watch`, { waitUntil: 'networkidle' });
    await page.waitForSelector('button[aria-label="Toggle closed captions"]');
    await page.locator('button[aria-label="Toggle closed captions"]').first().click();
    await page.locator('button[aria-label="Open floating mini-player"]').first().click();
    await page.waitForSelector('#watch-mini-player');
    await snap(page, 'watch-feed', { addToGif: true });
    await page.click('#watch-mini-player button[aria-label="Close mini-player"]');

    // 7. Marketplace + send structured Marketplace Offer on mkt-2 (owned by Sarah = user2)
    await page.goto(`${base}/home.html#/marketplace`, { waitUntil: 'networkidle' });
    await page.waitForSelector('.listing-card');
    await snap(page, 'marketplace', { addToGif: true });
    await page.goto(`${base}/home.html#/marketplace/mkt-2`, { waitUntil: 'networkidle' });
    await page.waitForSelector('.modal-dialog button:has-text("Make Offer")');
    await page.click('.modal-dialog button:has-text("Make Offer")');
    await page.waitForSelector('.chat-offer-chip');
    const closeChat = page.locator('.chat-window button[aria-label^="Close chat"]');
    if (await closeChat.count()) await closeChat.first().click();

    // 8. Gaming Stream Modal
    await page.goto(`${base}/home.html#/gaming`, { waitUntil: 'networkidle' });
    await page.click('#watch-featured-stream-btn');
    await page.waitForSelector('.stream-chat-panel');
    await snap(page, 'gaming-stream');
    await page.keyboard.press('Escape');

    // 9. Group Detail & Events
    await page.goto(`${base}/home.html#/groups/grp-1`, { waitUntil: 'networkidle' });
    await page.waitForSelector('.group-hero-cover');
    await snap(page, 'group-detail');

    await page.goto(`${base}/home.html#/events`, { waitUntil: 'networkidle' });
    await page.waitForSelector('.event-card');
    await snap(page, 'events', { addToGif: true });

    // 10. 3-Pane Messenger (Light -> Dark + Berry + Voice Note -> Call Modal)
    await page.goto(`${base}/home.html#/messages/user2`, { waitUntil: 'networkidle' });
    await page.waitForSelector('.messenger-layout');
    await snap(page, 'messenger-light', { addToGif: true });

    await page.click('#account-menu-btn');
    await page.click('#theme-toggle-btn');
    await page.keyboard.press('Escape');
    await page.click('.theme-dots button[aria-label*="Berry"]');
    await page.click('.messenger-composer-bar button[aria-label="Record voice note"]');
    await page.waitForSelector('.messenger-composer-bar button[aria-label="Stop and send voice note"]');
    await page.click('.messenger-composer-bar button[aria-label="Stop and send voice note"]');
    await page.waitForSelector('.msg-voice-pill');
    await snap(page, 'messenger-dark', { addToGif: true });

    await page.click('#messenger-video-call-btn');
    await page.waitForSelector('.call-stage');
    await snap(page, 'messenger-call', { addToGif: true });
    await page.click('#end-call-btn');

    // 11. Mobile 390px (Messenger Dark + Feed Light)
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${base}/home.html#/messages/user2`, { waitUntil: 'networkidle' });
    await page.waitForSelector('.messenger-layout');
    await snap(page, 'mobile-messenger');

    await page.click('#account-menu-btn');
    await page.click('#theme-toggle-btn');
    await page.keyboard.press('Escape');
    await page.goto(`${base}/home.html#/feed`, { waitUntil: 'networkidle' });
    await page.waitForSelector('.post-card');
    await snap(page, 'mobile-feed');

    // 12. Build compact optimized demo.gif via ffmpeg palettegen + paletteuse
    const palettePath = path.join(tmpDir, 'palette.png');
    const gifOut = path.join(MEDIA_DIR, 'demo.gif');
    execFileSync('ffmpeg', [
        '-y', '-framerate', '0.65', '-i', path.join(tmpDir, 'frame-%02d.png'),
        '-vf', 'scale=900:-1:flags=lanczos,palettegen=max_colors=128:stats_mode=diff',
        palettePath,
    ], { stdio: 'pipe' });
    execFileSync('ffmpeg', [
        '-y', '-framerate', '0.65', '-i', path.join(tmpDir, 'frame-%02d.png'),
        '-i', palettePath,
        '-lavfi', 'scale=900:-1:flags=lanczos[x];[x][1:v]paletteuse=dither=bayer:bayer_scale=3',
        '-loop', '0',
        gifOut,
    ], { stdio: 'pipe' });

    const stat = await fs.stat(gifOut);
    console.log(`[capture-showcase] Captured ${gifFrames.length} GIF frames + 15 JPGs. demo.gif = ${(stat.size / 1024).toFixed(0)} KB`);
} finally {
    if (browser) await browser.close();
    await server.close();
    await fs.rm(tmpDir, { recursive: true, force: true });
}
