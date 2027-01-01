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
