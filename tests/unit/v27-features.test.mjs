import test from 'node:test';
import assert from 'node:assert/strict';
import { createStore } from '../../js/state/store.js';

function createMemoryStorage() {
    const map = new Map();
    return {
        getItem: (k) => (map.has(k) ? map.get(k) : null),
        setItem: (k, v) => { map.set(k, String(v)); },
        removeItem: (k) => { map.delete(k); },
    };
}

test('v2.7.0 Marketplace Offer cards support two-sided counter/accept, auto-sold, and import sanitization', () => {
    const s = createStore(createMemoryStorage());
    const listing = s.getState().marketplace.find((m) => m.sellerId !== 'user1' && !m.sold);
    assert.ok(listing, 'Seed must contain a listing from another seller');

    const offerRes = s.sendMessage(listing.sellerId, {
        text: 'Would you take a lower price?',
        offer: {
            listingId: listing.id,
            title: listing.title,
            image: listing.image,
            askPrice: listing.price,
            amount: Math.max(1, listing.price - 10),
            sellerId: listing.sellerId,
        },
    });
    assert.equal(offerRes.ok, true);
    assert.equal(offerRes.message.offer.status, 'pending');
    // Buyer cannot accept their own pending offer
    assert.equal(s.respondToOffer(listing.sellerId, offerRes.message.id, 'accept').ok, false);

    // Switch to seller -> counter offer
    assert.equal(s.switchUser(listing.sellerId).ok, true);
    const threadKey = Object.keys(s.getState().threads).find((k) =>
        s.getState().threads[k].messages.some((m) => m.id === offerRes.message.id)
    );
    assert.ok(threadKey);
    const counterAmt = Math.max(2, listing.price - 5);
    assert.equal(s.respondToOffer(threadKey, offerRes.message.id, 'counter', counterAmt).ok, true);
    let updatedMsg = s.getState().threads[threadKey].messages.find((m) => m.id === offerRes.message.id);
    assert.equal(updatedMsg.offer.status, 'countered');
    assert.equal(updatedMsg.offer.amount, counterAmt);

    // Switch back to buyer -> accept counter -> marks listing sold
    assert.equal(s.switchUser('user1').ok, true);
    assert.equal(s.respondToOffer(threadKey, offerRes.message.id, 'accept').ok, true);
    updatedMsg = s.getState().threads[threadKey].messages.find((m) => m.id === offerRes.message.id);
    assert.equal(updatedMsg.offer.status, 'accepted');
    assert.equal(s.getState().marketplace.find((m) => m.id === listing.id).sold, true);

    // Tampered backup with bad offer image/status gets sanitized on import; malformed buyer/seller dropped
    const exported = JSON.parse(s.exportState());
    const expMsg = exported.threads[threadKey].messages.find((m) => m.id === offerRes.message.id);
    expMsg.offer.image = 'javascript:alert(1)';
    expMsg.offer.status = 'hacked';
    expMsg.offer.listingId = '  mkt-clean  ';
    assert.equal(s.importState(JSON.stringify(exported)).ok, true);
    const cleanMsg = s.getState().threads[threadKey].messages.find((m) => m.id === offerRes.message.id);
    assert.equal(cleanMsg.offer.image, './images/marketplace/jacket.jpg');
    assert.equal(cleanMsg.offer.status, 'pending');
    assert.equal(cleanMsg.offer.listingId, 'mkt-clean');

    // Group chats reject structured offer payloads; blocked peer & already-sold listing reject respondToOffer
    const grpRes = s.sendMessage('gchat-crew', {
        text: 'Group message',
        offer: { listingId: listing.id, title: listing.title, askPrice: listing.price, amount: 50, sellerId: listing.sellerId },
    });
    assert.equal(grpRes.ok, true);
    assert.equal(grpRes.message.offer, null, 'Group chats must not accept actionable offer cards');

    // Offer on already-sold listing cannot be accepted
    const offer2 = s.sendMessage(listing.sellerId, {
        offer: { listingId: listing.id, title: listing.title, askPrice: listing.price, amount: 80, sellerId: listing.sellerId },
    });
    assert.equal(offer2.ok, true);
    assert.equal(s.switchUser(listing.sellerId).ok, true);
    assert.equal(s.respondToOffer(threadKey, offer2.message.id, 'accept').ok, false, 'Already-sold listing must reject accept');
    // Blocked peer cannot respond to offer
    s.toggleBlockUser('user1');
    assert.equal(s.respondToOffer(threadKey, offer2.message.id, 'decline').ok, false, 'Blocked peer must reject offer response');
});

test('v2.7.0 per-persona savedItems & groups.joined isolation plus story slide appending', () => {
    const s = createStore(createMemoryStorage());

    // 1. Per-persona savedItems & groups[].joined isolation
    const postToSave = s.getState().posts[0];
    const grp0 = s.getState().groups[0];
    if (!s.getState().savedItems.some((i) => i.type === 'post' && i.refId === postToSave.id)) {
        s.toggleSave('post', postToSave.id);
    }
    if (!grp0.joined) s.toggleJoinGroup(grp0.id);
    assert.equal(s.getState().groups.find((g) => g.id === grp0.id).joined, true);

    assert.equal(s.switchUser('user2').ok, true);
    assert.equal(s.getState().savedItems.length, 0, 'Persona B starts with isolated savedItems');
    assert.equal(s.getState().groups.find((g) => g.id === grp0.id).joined, false, 'Persona B starts with isolated group membership');
    s.toggleJoinGroup(grp0.id);
    assert.equal(s.getState().groups.find((g) => g.id === grp0.id).joined, true);

    assert.equal(s.switchUser('user1').ok, true);
    assert.ok(s.getState().savedItems.some((i) => i.type === 'post' && i.refId === postToSave.id), 'Persona A savedItems restored');

    // 2. Appending slides to an already-published story (ownership + viewed reset + 4-slide cap)
    s.addStory({ mode: 'text', bgPreset: 'bg-preset-blue', caption: 'Initial slide' });
    const myStory = s.getState().stories[0];
    assert.equal(myStory.slides.length, 1);
    s.markStoryViewed(myStory.id);
    assert.equal(s.getState().stories[0].viewed, true);

    const app1 = s.appendStorySlides(myStory.id, [
        { mode: 'text', bgPreset: 'bg-preset-sunset', caption: 'Slide 2' },
        { mode: 'text', bgPreset: 'bg-preset-emerald', caption: 'Slide 3' },
    ]);
    assert.equal(app1.ok, true);
    assert.equal(app1.totalSlides, 3);
    assert.equal(s.getState().stories[0].viewed, false, 'Appending slides must reset viewed ring to unread');

    // Non-owner cannot append
    assert.equal(s.switchUser('user2').ok, true);
    assert.equal(s.appendStorySlides(myStory.id, [{ mode: 'text', caption: 'Hijack' }]).ok, false);
    assert.equal(s.switchUser('user1').ok, true);

    // Cap at 4 total slides
    const app2 = s.appendStorySlides(myStory.id, [
        { mode: 'text', caption: 'Slide 4' },
        { mode: 'text', caption: 'Overflow 5' },
    ]);
    assert.equal(app2.ok, true);
    assert.equal(app2.totalSlides, 4);
    assert.equal(s.appendStorySlides(myStory.id, [{ mode: 'text', caption: 'Too many' }]).ok, false);
});

test('v2.8.0 complete per-persona isolation: pages.following, gamingStreams.following, and stories.viewed', () => {
    const s = createStore(createMemoryStorage());
    const pg0 = s.getState().pages[0];
    const st0 = s.getState().gamingStreams[0];
    const story0 = s.getState().stories[0];

    if (!pg0.following) s.toggleFollowPage(pg0.id);
    if (!st0.following) s.toggleFollowStreamer(st0.id);
    s.markStoryViewed(story0.id);
    assert.equal(s.getState().pages.find((p) => p.id === pg0.id).following, true);
    assert.equal(s.getState().gamingStreams.find((g) => g.id === st0.id).following, true);
    assert.equal(s.getState().stories.find((st) => st.id === story0.id).viewed, true);

    // Persona B sees independent unfollowed / unviewed state
    assert.equal(s.switchUser('user2').ok, true);
    assert.equal(s.getState().pages.find((p) => p.id === pg0.id).following, false);
    assert.equal(s.getState().gamingStreams.find((g) => g.id === st0.id).following, false);
    assert.equal(s.getState().stories.find((st) => st.id === story0.id).viewed, false);
    s.markStoryViewed(story0.id);
    assert.equal(s.getState().stories.find((st) => st.id === story0.id).viewed, true);

    // Persona A state restored; appending slide clears viewedByUser for all personas
    assert.equal(s.switchUser('user1').ok, true);
    assert.equal(s.getState().pages.find((p) => p.id === pg0.id).following, true);
    assert.equal(s.getState().gamingStreams.find((g) => g.id === st0.id).following, true);
    assert.equal(s.getState().stories.find((st) => st.id === story0.id).viewed, true);

    s.addStory({ mode: 'text', caption: 'Owner slide 1' });
    const ownId = s.getState().stories[0].id;
    assert.equal(s.switchUser('user2').ok, true);
    s.markStoryViewed(ownId);
    assert.equal(s.getState().stories.find((st) => st.id === ownId).viewed, true);
    assert.equal(s.switchUser('user1').ok, true);
    assert.equal(s.appendStorySlides(ownId, [{ mode: 'text', caption: 'Slide 2' }]).ok, true);
    assert.equal(s.switchUser('user2').ok, true);
    assert.equal(s.getState().stories.find((st) => st.id === ownId).viewed, false, 'Appending slide must reset viewed state for other personas');
});

test('v2.9.0 hardening: __proto__ guard, non-owner delete isolation, deep import normalization, full persona scoping & offer sellerId check', () => {
    const s = createStore(createMemoryStorage());

    // 1. __proto__ keys in imported users/threads must not alter prototype chain
    const rawBackup = JSON.parse(s.exportState());
    const protoJson = JSON.stringify(rawBackup)
        .replace('"users":{', '"users":{"__proto__":{"name":"Bad","pollutedUser":true},')
        .replace('"threads":{', '"threads":{"__proto__":{"participants":["evil"]},');
    assert.equal(s.importState(protoJson).ok, true);
    assert.equal(s.getState().users.pollutedUser, undefined);
    assert.equal(s.getState().threads.participants, undefined);

    // 2. Non-owner deletePost & deleteListing must not wipe other users' savedItems or hiddenPostIds
    const ownPost = s.createPost({ text: 'Owned by user1', bgPreset: 'bg-preset-blue' });
    assert.equal(ownPost.ok, true);
    // editPost adding an image clears bgPreset even when bgPreset is omitted
    assert.equal(s.editPost(ownPost.post.id, { image: './images/posts/cookies.jpg' }).ok, true);
    assert.equal(s.getState().posts.find((p) => p.id === ownPost.post.id).bgPreset, '');
    s.toggleSave('post', ownPost.post.id);
    const listing = s.getState().marketplace.find((m) => m.sellerId === 'user2');
    s.toggleSave('marketplace', listing.id);
    s.switchUser('user3');
    s.deletePost(ownPost.post.id);
    s.deleteListing(listing.id);
    s.switchUser('user1');
    assert.ok(s.getState().savedItems.some((i) => i.type === 'post' && i.refId === ownPost.post.id));
    assert.ok(s.getState().savedItems.some((i) => i.type === 'marketplace' && i.refId === listing.id));

    // 3. Complete persona isolation: hiddenPostIds, followedCreatorIds, recentSearches, activityLog, notifications, thread flags
    s.hidePost('post-1');
    s.addRecentSearch('Makati Coffee');
    s.toggleMuteThread('user2');
    s.switchUser('user2');
    assert.equal(s.getState().hiddenPostIds.includes('post-1'), false);
    assert.equal(s.getState().followedCreatorIds.includes('user2'), false);
    assert.equal(s.getState().recentSearches.includes('Makati Coffee'), false);
    assert.equal(s.getState().threads.user2.muted, false);
    s.switchUser('user1');
    assert.equal(s.getState().hiddenPostIds.includes('post-1'), true);
    assert.equal(s.getState().threads.user2.muted, true);

    // 4. Offer sellerId must match DM peer (reject third-party or self offer) and import drops invalid buyer/seller
    const badSeller = s.sendMessage('user2', { text: 'Offer text', offer: { amount: 50, sellerId: 'user3', title: 'Mismatch' } });
    assert.equal(badSeller.ok, true);
    assert.equal(badSeller.message.offer, null);
    const selfOffer = s.sendMessage('user2', { text: 'Self', offer: { amount: 50, sellerId: 'user1', title: 'Self' } });
    assert.equal(selfOffer.message.offer, null);

    const malformedOfferBackup = JSON.parse(s.exportState());
    malformedOfferBackup.threads.user2.messages.push({
        id: 'msg-bad-offer',
        from: 'user1',
        text: 'Bad',
        offer: { amount: 40, sellerId: 'ghost', buyerId: 'user1', title: 'Ghost' },
        createdAt: Date.now(),
    });
    assert.equal(s.importState(JSON.stringify(malformedOfferBackup)).ok, true);
    assert.equal(s.getState().threads.user2.messages.find((m) => m.id === 'msg-bad-offer').offer, null);

    // 5. Shallow imported posts/gamingStreams normalize safely without TypeError
    const shallow = JSON.parse(s.exportState());
    shallow.posts = [{ id: 'p-min', authorId: 'user1', text: 'Minimal' }];
    shallow.gamingStreams = [{ id: 'g-min', title: 'Minimal Stream' }];
    assert.equal(s.importState(JSON.stringify(shallow)).ok, true);
    s.setReaction('p-min', 'like');
    assert.equal(s.addComment('p-min', 'Works!').ok, true);
    s.sendStreamChat('g-min', 'GG!');
    assert.equal(s.getState().gamingStreams[0].chat.length, 1);
});

test('v2.9.1 closure: reload keeps post-switch searches/activity/notifications, notificationsByUser sanitized, array thread maps cleaned, and prototype/enum maps validated', () => {
    const mem = createMemoryStorage();
    const s1 = createStore(mem);

    // Trigger persona snapshot maps, then mutate back on user1 and reload
    s1.switchUser('user2');
    s1.switchUser('user1');
    s1.addRecentSearch('BGC Coffee');
    s1.createEvent({ title: 'Reload Event' });
    const firstNotifId = s1.getState().notifications[0].id;
    s1.deleteNotification(firstNotifId);
    s1.acceptFriend('user5');
    s1.toggleArchiveThread('user3');
    s1.markThreadUnread('user2');

    // Verify full persona isolation on activityLog, notifications, archived, and unread
    s1.switchUser('user2');
    assert.equal(s1.getState().activityLog.length, 0);
    assert.equal(s1.getState().notifications.length, 0);
    assert.equal(s1.getState().threads.user2.unread, 0);
    s1.switchUser('user1');
    assert.equal(s1.getState().threads.user3.archived, true);
    assert.equal(s1.getState().threads.user2.unread, 1);

    // Simulate page reload against same storage backend
    const s2 = createStore(mem);
    assert.equal(s2.getState().recentSearches[0], 'BGC Coffee');
    assert.ok(s2.getState().activityLog[0].text.includes('Reload Event'));
    assert.equal(s2.getState().notifications.some((n) => n.id === firstNotifId), false);
    assert.ok(s2.getState().notifications.some((n) => n.text.includes('now friends')));

    // notificationsByUser route sanitization, corrupt array thread maps, and invalid userReactions/rsvpsByUser
    const backup = JSON.parse(s2.exportState());
    backup.notificationsByUser = { user1: [{ id: 'n-evil', actorId: 'user2', text: 'x', route: 'javascript:alert(1)', createdAt: Date.now(), read: false }] };
    backup.threads.user2.unreadByUser = [];
    backup.posts[0].userReactions = { user1: { evil: 1 } };
    backup.events[0].rsvpsByUser = { user1: 'hacked_rsvp' };
    backup.users.toString = { id: 'toString', name: 'Proto User' };
    assert.equal(s2.importState(JSON.stringify(backup)).ok, true);
    assert.equal(s2.getState().notifications[0].route, '#/feed');
    assert.equal(s2.getState().posts[0].userReaction, null);
    assert.equal(s2.getState().events[0].rsvp, 'none');
    s2.sendMessage('user2', { text: 'Ping after array cleanup' });
    const s3 = createStore(mem);
    s3.switchUser('user2');
    assert.ok(s3.getState().threads.user2.unread >= 1);
    s3.switchUser('toString');
    assert.equal(s3.getState().posts[0].userReaction, null);
    assert.equal(s3.getState().groups[0].joined, false);
});

test('v2.9.2 closure: reaction prototype guard, nested primitive map normalization, captionless shared post edit, quota retry trim & blocked group reply fallback', () => {
    const mem = createMemoryStorage();
    const s = createStore(mem);

    // 1. Imported prototype/invalid userReaction & primitive nested maps + non-plain offer
    const tampered = JSON.parse(s.exportState());
    tampered.posts[0].userReaction = 'constructor';
    tampered.posts[0].userReactions = { user1: 'toString' };
    tampered.posts[0].comments[0].likedByUsers = 123;
    tampered.videos[0].likedByUsers = 123;
    tampered.events[0].rsvpsByUser = 123;
    tampered.threads.user2.nicknames = 123;
    tampered.threads.user2.messages[0].reactions = 123;
    tampered.threads.user2.messages[0].offer = 'corrupt-offer';
    assert.equal(s.importState(JSON.stringify(tampered)).ok, true);
    s.setReaction(tampered.posts[0].id, 'like');
    assert.equal(Object.prototype.hasOwnProperty.call(s.getState().posts[0].reactions, 'constructor'), false);
    assert.equal(Object.prototype.hasOwnProperty.call(s.getState().posts[0].reactions, 'toString'), false);
    s.toggleCommentLike(tampered.posts[0].id, tampered.posts[0].comments[0].id);
    s.toggleWatchLike(tampered.videos[0].id);
    s.rsvpEvent(tampered.events[0].id, 'going');
    s.setChatNickname('user2', 'user2', 'SJ');
    s.reactToMessage('user2', tampered.threads.user2.messages[0].id, '❤️');
    assert.equal(s.getState().threads.user2.messages[0].offer, null);

    // 2. Captionless shared post remains editable
    const shared = s.sharePostToFeed('post-1', '', 'public');
    assert.equal(shared.ok, true);
    assert.equal(s.editPost(shared.post.id, { text: '', privacy: 'only_me' }).ok, true);
    assert.equal(s.getState().posts.find((p) => p.id === shared.post.id).privacy, 'only_me');

    // 3. Group simulated reply skips blocked first participant and uses next unblocked member
    s.toggleBlockUser('user2');
    const beforeGcLen = s.getState().threads['gchat-crew'].messages.length;
    s.receiveSimulatedReply('gchat-crew');
    assert.equal(s.getState().threads['gchat-crew'].messages.length, beforeGcLen + 1);
    assert.notEqual(s.getState().threads['gchat-crew'].messages.at(-1).from, 'user2');

    // 4. Quota retry trims activityByUser alongside activityLog
    let failOnce = false;
    const quotaMap = new Map();
    const quotaStore = createStore({
        getItem: (k) => (quotaMap.has(k) ? quotaMap.get(k) : null),
        setItem: (k, v) => {
            if (failOnce) { failOnce = false; throw new Error('QuotaExceededError'); }
            quotaMap.set(k, String(v));
        },
        removeItem: (k) => quotaMap.delete(k),
    });
    quotaStore.switchUser('user2');
    quotaStore.switchUser('user1');
    for (let i = 0; i < 15; i += 1) quotaStore.createEvent({ title: `Ev ${i}` });
    failOnce = true;
    quotaStore.createEvent({ title: 'Trigger Quota Trim' });
    assert.equal(quotaStore.getState().activityLog.length, 10);
    assert.equal(quotaStore.getState().activityByUser.user1.length, 10);
});

test('v2.9.3 closure: boolean maps, poll options, openChats auth, top-level key strip, story emoji clamp & group unread/unarchive', () => {
    const s = createStore(createMemoryStorage());
    const b = JSON.parse(s.exportState());
    b.injectedEvilKey = 'nope';
    b.groups[0].joinedByUser = ['bad'];
    b.pages[0].followedByUser = ['bad'];
    b.gamingStreams[0].followedByUser = ['bad'];
    b.stories[0].viewedByUser = ['bad'];
    b.stories[0].slides = [null, { image: './images/stories/story1.jpg', caption: 'Ok' }];
    b.posts[0].poll = { question: 'Bad', options: [null, { id: 'o1', text: 'Only1', votes: 'NaN' }] };
    b.threads.user2__user3 = { id: 'user2__user3', isGroup: false, participants: ['user2', 'user3'], messages: [{ id: 'm1', from: 'user2', text: 'Secret', createdAt: 1 }], unread: 0 };
    b.openChats = ['user2__user3', 'user2'];
    assert.equal(s.importState(JSON.stringify(b)).ok, true);
    const st = s.getState();
    assert.equal('injectedEvilKey' in st, false);
    assert.equal(st.posts[0].poll, null);
    assert.deepEqual(st.openChats, ['user2']);
    assert.equal(st.stories[0].slides.length, 1);
    s.toggleFollowPage(st.pages[0].id);
    s.toggleFollowStreamer(st.gamingStreams[0].id);
    s.markStoryViewed(st.stories[0].id);
    assert.equal(Array.isArray(s.getState().pages[0].followedByUser), false);
    s.reactToStory(st.stories[0].id, '🔥'.repeat(500));
    assert.ok(s.getState().stories[0].reactions.at(-1).emoji.length <= 12);

    // Group chat initializes recipient unreadByUser & incoming DM unarchives recipient
    const gc = s.createGroupChat({ name: 'Crew v293', memberIds: ['user2', 'user3'] });
    assert.equal(gc.ok, true);
    s.switchUser('user2');
    assert.equal(s.getState().threads[gc.threadId].unread, 1);
    s.toggleArchiveThread('user2');
    assert.equal(s.getState().threads.user2.archived, true);
    s.switchUser('user1');
    s.sendMessage('user2', { text: 'Wake archived thread' });
    s.switchUser('user2');
    assert.equal(s.getState().threads.user2.archived, false);
});
