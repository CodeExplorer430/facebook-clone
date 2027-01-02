/**
 * v2.4.0 E2E regression & feature checks:
 * - Router #/// crash safety & branded 404.html parity
 * - IndexedDB media upload -> reload -> portable JSON export/import round-trip
 * - Post Composer draft isolation across personas
 * - Reaction Dock ArrowUp / Escape ARIA sync (no :focus-within leak)
 * - Messenger scroll position preservation across non-count-changing re-renders
 * - Watch PiP single-audio handoff & Mini-Player Mute/Open return
 * - Header Search & Command Palette aria-activedescendant combobox feedback
 */

import assert from 'node:assert/strict';

export async function runV24Checks(page, baseUrl, sampleUploadFile) {
    // 1. Multi-slash hash #/// must never crash
    await page.goto(`${baseUrl}/home.html#///`, { waitUntil: 'networkidle' });
    await page.waitForSelector('.post-card');

    // 2. Branded 404.html renders cleanly on unknown subpath
    const resp404 = await page.request.get(`${baseUrl}/nonexistent-route-v24`);
    assert.equal(resp404.status(), 404);
    assert.ok((await resp404.text()).includes("This page isn't available"));

    // 3. Reaction Dock ArrowUp -> ArrowRight -> Escape closes dock visually & syncs aria-hidden
    const firstLike = page.locator('.post-card').first().locator('.post-action-item').first().locator('.post-action-btn');
    await firstLike.focus();
    await page.keyboard.press('ArrowUp');
    const firstDock = page.locator('.post-card').first().locator('.reaction-dock');
    assert.equal(await firstDock.getAttribute('aria-hidden'), 'false', 'ArrowUp must expose reaction dock');
    await page.keyboard.press('ArrowRight');
    const focusedLabel = await page.evaluate(() => document.activeElement?.getAttribute('aria-label') || '');
    assert.equal(focusedLabel, 'React Love', 'ArrowRight in reaction dock must move focus to next reaction');
    await page.keyboard.press('Escape');
    assert.equal(await firstDock.getAttribute('aria-hidden'), 'true', 'Escape must hide reaction dock');
    await page.waitForFunction(() => {
        const dock = document.querySelector('.post-card .reaction-dock');
        return dock && Number(getComputedStyle(dock).opacity) === 0;
    }, { timeout: 2000 });

    // 3b. WAI-ARIA tablist ArrowRight keyboard navigation on Feed filter tabs
    const allTab = page.locator('.feed-filter-pills[role="tablist"] [role="tab"]').first();
    await allTab.focus();
    await page.keyboard.press('ArrowRight');
    assert.equal(await page.locator('.feed-filter-pills[role="tablist"] [role="tab"]').nth(1).getAttribute('aria-selected'), 'true', 'ArrowRight must switch tablist selection');
    await page.keyboard.press('ArrowLeft');
    assert.equal(await page.locator('.feed-filter-pills[role="tablist"] [role="tab"]').first().getAttribute('aria-selected'), 'true');

    // 4. Header Search & Command Palette combobox aria-activedescendant
    await page.click('#global-search-input');
    await page.keyboard.press('ArrowDown');
    const activeDesc = await page.locator('#global-search-input').getAttribute('aria-activedescendant');
    assert.ok(activeDesc && activeDesc.startsWith('global-search-opt-'), `Expected aria-activedescendant, got: ${activeDesc}`);
    await page.keyboard.press('Escape');

    await page.keyboard.press('Control+k');
    await page.waitForSelector('#command-palette-input');
    const cmdDesc = await page.locator('#command-palette-input').getAttribute('aria-activedescendant');
    assert.ok(cmdDesc && cmdDesc.startsWith('cmd-opt-'), `Expected cmd aria-activedescendant, got: ${cmdDesc}`);
    await page.keyboard.press('Escape');

    // 5. Post Composer draft isolation across personas
    await page.click('#open-composer-trigger');
    await page.waitForSelector('#composer-textarea');
    await page.fill('#composer-textarea', 'John draft v24');
    await page.keyboard.press('Escape');

    await page.click('#account-menu-btn');
    await page.click('.persona-chip[data-persona-id="user2"]');
    await page.click('#open-composer-trigger');
    await page.waitForSelector('#composer-textarea');
    assert.equal(await page.inputValue('#composer-textarea'), '', 'Persona B must not see Persona A draft');
    await page.keyboard.press('Escape');

    await page.click('#account-menu-btn');
    await page.click('.persona-chip[data-persona-id="user1"]');
    await page.click('#open-composer-trigger');
    await page.waitForSelector('#composer-textarea');
    assert.equal(await page.inputValue('#composer-textarea'), 'John draft v24', 'Persona A draft must survive Persona B opening composer');
    await page.click('.modal-dialog button:has-text("Discard")');
    await page.keyboard.press('Escape');

    // 6. IndexedDB image upload -> idb:// ref in state -> reload renders image -> async JSON export hydrates data:image
    await page.click('.composer-action-btn:has-text("Photo/video")');
    await page.waitForSelector('#post-photo-file-input', { state: 'attached' });
    await page.setInputFiles('#post-photo-file-input', sampleUploadFile);
    await page.waitForSelector('.upload-preview-img');
    await page.fill('#composer-textarea', 'IndexedDB photo verification');
    await page.click('.modal-dialog button[type="submit"]');
    await page.locator('.post-card .post-body', { hasText: 'IndexedDB photo verification' }).waitFor({ state: 'visible' });

    const storedImgRef = await page.evaluate(() => {
        const raw = JSON.parse(localStorage.getItem('fb_clone_state_v1') || '{}');
        const p = (raw.posts || []).find((x) => x.text === 'IndexedDB photo verification');
        return p?.image || '';
    });
    assert.ok(storedImgRef.startsWith('idb://'), `Expected idb:// media ref in localStorage, got: ${storedImgRef.slice(0, 40)}`);

    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForSelector('.post-card .post-media-img');
    await page.waitForFunction(() => {
        const img = document.querySelector('.post-card .post-media-img');
        return Boolean(img && img.complete && img.naturalWidth > 0 && img.src.startsWith('blob:'));
    }, { timeout: 10000 });

    // 6b. Async JSON export hydrates idb:// -> data:image and re-import offloads back to idb://
    const exportedRoundTrip = await page.evaluate(async () => {
        const mod = await import('./js/state/store.js');
        const json = await mod.store.exportStateAsync();
        const parsed = JSON.parse(json);
        const post = parsed.posts.find((p) => p.text === 'IndexedDB photo verification');
        const hasDataUrl = Boolean(post?.image?.startsWith('data:image/'));
        const imp = await mod.store.importStateAsync(json);
        const after = mod.store.getState().posts.find((p) => p.text === 'IndexedDB photo verification');
        return { hasDataUrl, impOk: imp.ok, afterIsIdb: Boolean(after?.image?.startsWith('idb://')) };
    });
    assert.equal(exportedRoundTrip.hasDataUrl, true, 'exportStateAsync must hydrate idb:// to portable data:image');
    assert.equal(exportedRoundTrip.impOk, true, 'importStateAsync must succeed on exported backup');
    assert.equal(exportedRoundTrip.afterIsIdb, true, 'importStateAsync must offload data:image back to idb://');

    // 7. Messenger scroll preservation across non-count-changing re-render + clickable @mention + popover nav on #/messages
    await page.goto(`${baseUrl}/home.html#/messages/gchat-crew`, { waitUntil: 'networkidle' });
    await page.waitForSelector('.messenger-messages-scroll .mention-link');

    // Clicking a 1-on-1 chat inside the Messenger header popover while on #/messages navigates directly to that thread
    await page.click('[data-focus-key="hdr-messenger"]');
    await page.locator('#popover-root .popover-item', { hasText: 'Sarah Johnson' }).first().click();
    await page.waitForFunction(() => window.location.hash === '#/messages/user2');
    await page.waitForSelector('.messenger-messages-scroll');

    // Inject persistent style height cap so scrollHeight > clientHeight survives full view re-render
    await page.addStyleTag({ content: '#e2e-cap{} .messenger-messages-scroll{max-height:110px!important;flex:none!important;}' });
    await page.locator('.messenger-messages-scroll').evaluate((el) => {
        el.scrollTop = 40;
        el.dispatchEvent(new Event('scroll'));
    });
    await page.click('button[aria-label="Toggle conversation info"]');
    await page.waitForSelector('.messenger-layout.info-closed');
    await page.waitForFunction(() => (document.querySelector('.messenger-messages-scroll')?.scrollTop || 0) >= 35);
    const preservedScroll = await page.locator('.messenger-messages-scroll').evaluate((el) => el.scrollTop);
    assert.ok(preservedScroll >= 35, `Scroll position must remain >= 35 after drawer toggle, got ${preservedScroll}`);
    await page.evaluate(() => {
        for (const st of document.querySelectorAll('style')) {
            if (st.textContent?.includes('#e2e-cap{}')) st.remove();
        }
    });
    await page.click('button[aria-label="Toggle conversation info"]');

    // 7b. Dark-mode Chat Dock outgoing bubble uses WCAG AA --chat-bubble (not bright pastel --chat-accent)
    await page.goto(`${baseUrl}/home.html#/feed`, { waitUntil: 'networkidle' });
    await page.evaluate(async () => {
        const mod = await import('./js/state/store.js');
        mod.store.setTheme('dark');
        mod.store.setChatTheme('user3', 'emerald');
        mod.store.openChat('user3');
    });
    await page.waitForSelector('.chat-window.chat-theme-emerald .chat-msg.outgoing');
    const dockBg = await page.locator('.chat-window.chat-theme-emerald .chat-msg.outgoing').first().evaluate(
        (el) => getComputedStyle(el).backgroundColor
    );
    assert.equal(dockBg, 'rgb(15, 118, 110)', `Dark-mode emerald Chat Dock bubble must use #0f766e, got ${dockBg}`);
    await page.click('.chat-window button[aria-label^="Close chat"]');

    // 7c. Profile Block button hides user from Stories & Comments, then Unblock restores cleanly
    await page.goto(`${baseUrl}/home.html#/profile/user2`, { waitUntil: 'networkidle' });
    await page.click('.profile-actions button:has-text("Block")');
    await page.waitForSelector('.modal-dialog .btn-danger');
    await page.click('.modal-dialog .btn-danger');
    await page.goto(`${baseUrl}/home.html#/feed`, { waitUntil: 'networkidle' });
    assert.equal(await page.locator('.story-tile[aria-label*="Sarah Johnson"]').count(), 0, 'Blocked user must be hidden from Stories rail');
    await page.goto(`${baseUrl}/home.html#/profile/user2`, { waitUntil: 'networkidle' });
    await page.click('#app-main button:has-text("Unblock")');
    await page.goto(`${baseUrl}/home.html#/feed`, { waitUntil: 'networkidle' });
    assert.ok(await page.locator('.story-tile[aria-label*="Sarah Johnson"]').count() >= 1, 'Unblocked user must return to Stories rail');

    // 8. Watch inline Play -> PiP pauses inline video -> Mini-Player Mute & Open return
    await page.goto(`${baseUrl}/home.html#/watch/vid-1`, { waitUntil: 'networkidle' });
    const firstPlay = page.locator('.video-controls button[aria-label^="Play "]').first();
    await firstPlay.click();
    await page.locator('button[aria-label="Open floating mini-player"]').first().click();
    await page.waitForSelector('#watch-mini-player');
    assert.equal(await page.locator('.video-controls button[aria-label^="Play "]').first().getAttribute('aria-pressed'), 'false', 'PiP must pause inline Watch player');
    await page.click('#watch-mini-player button[aria-label="Mute mini-player"]');
    await page.click('#watch-mini-player button:has-text("Open")');
    assert.equal(await page.locator('#watch-mini-player').count(), 0);

    // 9. v2.7.0 Structured Marketplace Offer card -> seller persona Accept -> status Accepted · Sold
    await page.goto(`${baseUrl}/home.html#/marketplace/mkt-2`, { waitUntil: 'networkidle' });
    await page.waitForSelector('.modal-dialog button:has-text("Make Offer")');
    await page.click('.modal-dialog button:has-text("Make Offer")');
    await page.waitForSelector('.chat-offer-chip');

    // Switch persona to seller (Sarah Johnson = user2 owns mkt-2) and accept offer in Messenger
    await page.click('#account-menu-btn');
    await page.click('.persona-chip[data-persona-id="user2"]');
    await page.goto(`${baseUrl}/home.html#/messages/user2`, { waitUntil: 'networkidle' });
    await page.waitForSelector('.msg-offer-card button:has-text("Accept")');
    await page.click('.msg-offer-card button:has-text("Accept")');
    await page.locator('.msg-offer-status.status-accepted', { hasText: 'Accepted' }).waitFor({ state: 'visible' });

    // Switch back to John Doe (user1) and append a slide to own published story
    await page.click('#account-menu-btn');
    await page.click('.persona-chip[data-persona-id="user1"]');
    await page.goto(`${baseUrl}/home.html#/feed`, { waitUntil: 'networkidle' });
    await page.locator('.story-tile.create-story-tile').click();
    await page.waitForSelector('.modal-dialog button:has-text("Text Slide")');
    await page.click('.modal-dialog button:has-text("Text Slide")');
    await page.fill('input[aria-label="Story slide caption"]', 'First slide v27');
    await page.click('.modal-dialog button:has-text("Share to Story")');
    await page.locator('.story-tile[aria-label="View John Doe\'s story"]').first().click();
    await page.waitForSelector('button[aria-label="Add slide to story"]');
    await page.click('button[aria-label="Add slide to story"]');
    await page.waitForSelector('.modal-dialog button:has-text("Add to Story")');
    await page.fill('input[aria-label="Story slide caption"]', 'Appended slide 2');
    await page.click('.modal-dialog button:has-text("Add to Story")');
    await page.locator('.story-tile[aria-label="View John Doe\'s story"]').first().click();
    await page.waitForSelector('.story-progress-track');
    assert.equal(await page.locator('.story-progress-track').count(), 2, 'Appended story must display 2 progress tracks');
    // 10. v2.9.x regressions: Story slide 2 retains wrap-around focus trap, repeat Marketplace deep-link, Chat Dock & Messenger input clearing, Comment edit close
    await page.keyboard.press('ArrowRight');
    for (let i = 0; i < 8; i += 1) await page.keyboard.press('Tab');
    let focusInsideStage = await page.evaluate(() => Boolean(document.querySelector('.story-viewer-stage')?.contains(document.activeElement)));
    assert.equal(focusInsideStage, true, 'Story Viewer forward Tab wrap-around must stay inside stage after slide 1');
    for (let i = 0; i < 8; i += 1) await page.keyboard.press('Shift+Tab');
    focusInsideStage = await page.evaluate(() => Boolean(document.querySelector('.story-viewer-stage')?.contains(document.activeElement)));
    assert.equal(focusInsideStage, true, 'Story Viewer Shift+Tab wrap-around must stay inside stage after slide 1');
    await page.keyboard.press('Escape');

    // Repeat Marketplace deep-link after leaving route re-opens modal
    await page.goto(`${baseUrl}/home.html#/marketplace/mkt-2`, { waitUntil: 'networkidle' });
    await page.waitForSelector('.modal-dialog');
    await page.goto(`${baseUrl}/home.html#/saved`, { waitUntil: 'networkidle' });
    await page.goto(`${baseUrl}/home.html#/marketplace/mkt-2`, { waitUntil: 'networkidle' });
    await page.waitForSelector('.modal-dialog');
    await page.keyboard.press('Escape');

    // Messenger composer clears input after Enter submit
    await page.goto(`${baseUrl}/home.html#/messages/user2`, { waitUntil: 'networkidle' });
    const composerInp = page.locator('.messenger-composer-bar input[type="text"]');
    await composerInp.fill('v29 input clear check');
    await composerInp.press('Enter');
    assert.equal(await page.locator('.messenger-composer-bar input[type="text"]').inputValue(), '', 'Messenger composer must clear after submit');

    // Chat dock clears input after submit & Comment edit closes form after save
    await page.goto(`${baseUrl}/home.html#/feed`, { waitUntil: 'networkidle' });
    await page.locator('.feed-sidebar-right button:has-text("Sarah Johnson")').click();
    await page.waitForSelector('.chat-window .chat-input-bar input[type="text"]');
    await page.fill('.chat-window .chat-input-bar input[type="text"]', 'Dock clear test');
    await page.click('.chat-window button[aria-label="Send message"]');
    assert.equal(await page.locator('.chat-window .chat-input-bar input[type="text"]').inputValue(), '', 'Chat dock input must clear after send');
    await page.click('.chat-window button[aria-label^="Close chat"]');

    await page.locator('.post-card').first().locator('.comment-input-box input').fill('Editable comment v29');
    await page.locator('.post-card').first().locator('button[aria-label="Submit comment"]').click();
    await page.locator('.post-card').first().locator('.comment-meta button:has-text("Edit")').last().click();
    const editInp = page.locator('.post-card').first().locator('input[aria-label="Edit comment text"]');
    await editInp.fill('Edited comment v29');
    await editInp.press('Enter');
    assert.equal(await page.locator('input[aria-label="Edit comment text"]').count(), 0, 'Comment edit form must close after saving');
    // Re-opening and saving unchanged already-edited comment must also close form
    await page.locator('.post-card').first().locator('.comment-meta button:has-text("Edit")').last().click();
    await page.locator('.post-card').first().locator('input[aria-label="Edit comment text"]').press('Enter');
    assert.equal(await page.locator('input[aria-label="Edit comment text"]').count(), 0, 'Unchanged comment edit save must still close form');

    // Global search Enter closes dropdown cleanly (does not reopen over #/search/...)
    await page.click('#global-search-input');
    await page.fill('#global-search-input', 'coffee');
    await page.keyboard.press('Enter');
    await page.waitForURL(/#\/search\/coffee/);
    assert.equal(await page.locator('#global-search-listbox').isVisible(), false, 'Global search Enter must keep dropdown closed');

    // Closing a chat dock window discards its unsent draft
    await page.goto(`${baseUrl}/home.html#/feed`, { waitUntil: 'networkidle' });
    await page.locator('.feed-sidebar-right button:has-text("Sarah Johnson")').click();
    await page.waitForSelector('.chat-window .chat-input-bar input[type="text"]');
    await page.fill('.chat-window .chat-input-bar input[type="text"]', 'Discarded draft v292');
    await page.click('.chat-window button[aria-label^="Close chat"]');
    await page.locator('.feed-sidebar-right button:has-text("Sarah Johnson")').click();
    assert.equal(await page.locator('.chat-window .chat-input-bar input[type="text"]').inputValue(), '', 'Closed chat dock must discard unsent draft');
    await page.click('.chat-window button[aria-label^="Close chat"]');

    // v2.9.3: Captionless shared post Edit modal enables Save Changes; 360px header search never overlaps .header-right
    await page.evaluate(async () => {
        const mod = await import('./js/state/store.js');
        mod.store.sharePostToFeed('post-1', '', 'public');
    });
    await page.locator('.post-card').first().locator('button[aria-label="More post options"]').click();
    await page.locator('.post-card').first().locator('button:has-text("Edit post")').click();
    await page.waitForSelector('.modal-dialog button[type="submit"]');
    assert.equal(await page.locator('.modal-dialog button[type="submit"]').isDisabled(), false, 'Captionless shared post Save Changes must be enabled');
    await page.click('.modal-dialog button[type="submit"]');
    assert.equal(await page.locator('[role="dialog"]').count(), 0);

    await page.setViewportSize({ width: 360, height: 740 });
    await page.click('#global-search-input');
    const hdrFit = await page.evaluate(() => {
        const s = document.querySelector('.search-shell')?.getBoundingClientRect();
        const r = document.querySelector('.header-right')?.getBoundingClientRect();
        return Boolean(s && r && s.right <= r.left + 1);
    });
    assert.equal(hdrFit, true, 'Expanded 360px .search-shell must not overlap .header-right');
    await page.keyboard.press('Escape');
    await page.setViewportSize({ width: 1440, height: 900 });

    // v2.9.4: Search Escape preserves value sync, Events create switches tab, Groups empty state & Watch mini-player bounds
    await page.click('#global-search-input');
    await page.fill('#global-search-input', 'coffee');
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('#global-search-input').inputValue(), 'coffee', 'Escape must not desync search input value');

    await page.goto(`${baseUrl}/home.html#/events`, { waitUntil: 'networkidle' });
    await page.locator('.view-sidebar button:has-text("Interested")').click();
    await page.locator('button:has-text("Create New Event")').click();
    await page.fill('#event-title-input', 'Roof Deck Acoustic Night');
    await page.click('.modal-dialog button[type="submit"]');
    await page.waitForSelector('text=Roof Deck Acoustic Night');

    await page.goto(`${baseUrl}/home.html#/watch`, { waitUntil: 'networkidle' });
    await page.locator('button[aria-label="Open floating mini-player"]').first().click();
    await page.waitForSelector('#watch-mini-player');
    const miniFits = await page.evaluate(() => {
        const card = document.querySelector('#watch-mini-player')?.getBoundingClientRect();
        const closeBtn = document.querySelector('#watch-mini-player button[aria-label="Close mini-player"]')?.getBoundingClientRect();
        return Boolean(card && closeBtn && closeBtn.right <= card.right + 1);
    });
    assert.equal(miniFits, true, 'Watch mini-player controls must fit inside card');
    await page.click('#watch-mini-player button[aria-label="Close mini-player"]');

    await page.evaluate(async () => {
        const mod = await import('./js/state/store.js');
        mod.store.switchUser('user2');
    });
    await page.goto(`${baseUrl}/home.html#/groups`, { waitUntil: 'networkidle' });
    await page.locator('.view-sidebar button:has-text("Your Groups")').click();
    await page.waitForSelector('.empty-state:has-text("haven\'t joined any groups yet")');
    await page.evaluate(async () => {
        const mod = await import('./js/state/store.js');
        mod.store.switchUser('user1');
    });

    // v2.9.5: Skip link preserves non-feed route; Messenger Unread tab does not cascade-mark read; Hidden post hidden on permalink
    await page.goto(`${baseUrl}/home.html#/settings`, { waitUntil: 'networkidle' });
    await page.locator('.skip-link').focus();
    await page.keyboard.press('Enter');
    assert.ok(page.url().includes('#/settings'), 'Skip link must not navigate away from #/settings');
    assert.equal(await page.evaluate(() => document.activeElement?.id), 'app-main', 'Skip link must focus #app-main');

    await page.evaluate(async () => {
        const mod = await import('./js/state/store.js');
        mod.store.markThreadUnread('user2');
        mod.store.markThreadUnread('user3');
    });
    await page.goto(`${baseUrl}/home.html#/messages`, { waitUntil: 'networkidle' });
    await page.locator('.messenger-left-top .feed-filter-pills button:has-text("Unread")').click();
    await page.waitForTimeout(150);
    const unreadRows = await page.locator('.messenger-thread-list button').count();
    assert.ok(unreadRows >= 1, 'Messenger Unread tab must not cascade-clear all unread threads');
    await page.locator('.messenger-left-top .feed-filter-pills button:has-text("Inbox")').click();

    await page.evaluate(async () => {
        const mod = await import('./js/state/store.js');
        mod.store.hidePost('post-1');
    });
    await page.goto(`${baseUrl}/home.html#/post/post-1`, { waitUntil: 'networkidle' });
    assert.ok((await page.locator('#app-main').textContent()).includes('Post not found'), 'Hidden post permalink must render Post not found');
    await page.evaluate(async () => {
        const mod = await import('./js/state/store.js');
        mod.store.unhidePost('post-1');
    });

    // v2.9.6: Friends Birthdays tab obeys Search Friends filter & Reaction Dock Escape restores focus cleanly
    await page.goto(`${baseUrl}/home.html#/friends`, { waitUntil: 'networkidle' });
    await page.locator('.view-sidebar button:has-text("Birthdays")').click();
    await page.fill('input[aria-label="Search friends"]', 'zzzz-no-match');
    await page.waitForSelector('text=No matching birthdays found.');
    await page.fill('input[aria-label="Search friends"]', '');

    await page.goto(`${baseUrl}/home.html#/feed`, { waitUntil: 'networkidle' });
    const likeBtn = page.locator('.post-card').first().locator('.post-action-btn').first();
    await likeBtn.focus();
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('.post-card').first().locator('.reaction-dock').getAttribute('aria-hidden'), 'true');
    const focusRestored = await page.evaluate(() => document.activeElement === document.querySelector('.post-card .post-action-btn'));
    assert.equal(focusRestored, true, 'Reaction dock Escape must restore focus to Like trigger');

    // v2.9.7: Persona switch clears chat dock drafts without re-saving stale DOM
    await page.locator('.feed-sidebar-right button:has-text("Sarah Johnson")').click();
    await page.fill('.chat-window .chat-input-bar input[type="text"]', 'Secret user1 draft');
    await page.evaluate(async () => { const { store } = await import('./js/state/store.js'); store.switchUser('user2'); store.openChat('user1'); });
    assert.equal(await page.locator('.chat-window .chat-input-bar input[type="text"]').inputValue(), '', 'Persona switch must not leak chat dock draft');
    await page.evaluate(async () => { const { store } = await import('./js/state/store.js'); store.switchUser('user1'); });

    // v2.9.8: Post menu -> Edit post -> Escape restores focus to trigger (never document.body)
    await page.locator('.post-card').first().locator('button[aria-label="More post options"]').click();
    await page.locator('.post-card').first().locator('button:has-text("Edit post")').click();
    await page.waitForSelector('.modal-dialog');
    await page.keyboard.press('Escape');
    assert.equal(await page.evaluate(() => document.activeElement?.classList.contains('post-menu-trigger')), true, 'Edit modal Escape must restore focus to post menu trigger');
}
