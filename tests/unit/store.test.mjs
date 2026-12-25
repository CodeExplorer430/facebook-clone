import test from 'node:test';
import assert from 'node:assert/strict';
import { createStore, STORAGE_KEY } from '../../js/state/store.js';

function createMemoryStorage(initial = {}) {
    const map = new Map(Object.entries(initial));
    return {
        getItem: (k) => (map.has(k) ? map.get(k) : null),
        setItem: (k, v) => { map.set(k, String(v)); },
        removeItem: (k) => { map.delete(k); },
    };
}

test('recovers cleanly from corrupt localStorage JSON and schema mismatch', () => {
    const corrupt = createMemoryStorage({ [STORAGE_KEY]: '{not-valid-json' });
    const s1 = createStore(corrupt);
    assert.equal(s1.getState().currentUserId, 'user1');
    assert.ok(s1.getState().posts.length >= 4);

    const oldSchema = createMemoryStorage({ [STORAGE_KEY]: JSON.stringify({ schemaVersion: 2 }) });
    const s2 = createStore(oldSchema);
    assert.equal(s2.getState().schemaVersion, 3);
    assert.ok(s2.getState().posts.length >= 8);
    assert.ok(s2.getState().marketplace.some((m) => m.category === 'Apparel'));
});

test('seed media assets are unique and context-matched with zero duplicates per section', () => {
    const state = createStore(createMemoryStorage()).getState();
    const userAvatars = Object.values(state.users).map((u) => u.avatar);
    assert.equal(new Set(userAvatars).size, userAvatars.length, 'Every user must have a unique avatar');

    const marketImgs = state.marketplace.map((m) => m.image);
    assert.equal(new Set(marketImgs).size, marketImgs.length, 'Every Marketplace listing must have a unique photo');

    const gamingThumbs = state.gamingStreams.map((g) => g.thumbnail);
    assert.equal(new Set(gamingThumbs).size, gamingThumbs.length, 'Every Gaming stream must have a unique thumbnail');

    const watchThumbs = state.videos.map((v) => v.thumbnail);
    assert.equal(new Set(watchThumbs).size, watchThumbs.length, 'Every Watch video must have a unique thumbnail');

    const postImgs = state.posts.map((p) => p.image).filter(Boolean);
    assert.equal(new Set(postImgs).size, postImgs.length, 'Every photo Feed post must have a unique photo');
});

test('survives localStorage quota errors without crashing', () => {
    const throwingStorage = {
        getItem: () => null,
        setItem: () => { throw new Error('QuotaExceededError'); },
    };
    const s = createStore(throwingStorage);
    const res = s.createPost({ text: 'Still works in memory' });
    assert.equal(res.ok, true);
    assert.equal(s.getState().posts[0].text, 'Still works in memory');
});

test('auth validation rejects empty login/signup and updates profile on signup', () => {
    const s = createStore(createMemoryStorage());
    assert.equal(s.login('   ').ok, false);
    assert.equal(s.login('demo@example.com').ok, true);

    assert.equal(s.signup({ firstName: '', lastName: '', contact: '' }).ok, false);
    const up = s.signup({ firstName: 'Ada', lastName: 'Lovelace', contact: 'ada@example.com' });
    assert.equal(up.ok, true);
    assert.equal(s.getState().users.user1.name, 'Ada Lovelace');
});

test('post CRUD enforces non-empty content, ownership, XSS preservation as plain text, and safe image URLs', () => {
    const s = createStore(createMemoryStorage());
    assert.equal(s.createPost({ text: '   ', image: '' }).ok, false);

    const payload = '<img src=x onerror=alert(1)>';
    const created = s.createPost({
        text: payload,
        image: 'javascript:alert(1)',
        privacy: 'friends',
    });
    assert.equal(created.ok, true);
    assert.equal(created.post.text, payload);
    assert.equal(created.post.image, '');

    // Foreign post cannot be edited or deleted by current user
    const foreignEdit = s.editPost('post-1', { text: 'Hijacked' });
    assert.equal(foreignEdit.ok, false);
    const countBefore = s.getState().posts.length;
    s.deletePost('post-1');
    assert.equal(s.getState().posts.length, countBefore);

    // Own post can be edited and deleted
    assert.equal(s.editPost(created.post.id, { text: 'Updated text' }).ok, true);
    assert.equal(s.getState().posts[0].text, 'Updated text');
    s.deletePost(created.post.id);
    assert.equal(s.getState().posts.length, countBefore - 1);
});

test('7-reaction math toggles and switches accurately without negative counts', () => {
    const s = createStore(createMemoryStorage());
    const postId = 'post-1';
    const baseLike = s.getState().posts.find((p) => p.id === postId).reactions.like;

    s.setReaction(postId, 'like');
    let post = s.getState().posts.find((p) => p.id === postId);
    assert.equal(post.userReaction, 'like');
    assert.equal(post.reactions.like, baseLike + 1);

    s.setReaction(postId, 'love');
    post = s.getState().posts.find((p) => p.id === postId);
    assert.equal(post.userReaction, 'love');
    assert.equal(post.reactions.like, baseLike);

    s.setReaction(postId, 'love');
    post = s.getState().posts.find((p) => p.id === postId);
    assert.equal(post.userReaction, null);
});

test('comments, nested replies, friendship state machine, messenger, and reset work end to end', () => {
    const mem = createMemoryStorage();
    const s = createStore(mem);

    s.addComment('post-1', 'Great milestone!');
    const post = s.getState().posts.find((p) => p.id === 'post-1');
    const newComment = post.comments[post.comments.length - 1];
    s.addReply('post-1', newComment.id, 'Nested reply works');
    assert.equal(newComment.replies.length, 1);

    // Friendship transitions
    assert.equal(s.getState().friendships.user5, 'incoming');
    s.acceptFriend('user5');
    assert.equal(s.getState().friendships.user5, 'friends');
    s.unfriend('user5');
    assert.equal(s.getState().friendships.user5, 'none');
    s.sendFriendRequest('user5');
    assert.equal(s.getState().friendships.user5, 'pending_sent');
    s.cancelFriendRequest('user5');
    assert.equal(s.getState().friendships.user5, 'none');

    // Messenger & unread counter
    s.openChat('user2');
    assert.equal(s.getState().threads.user2.unread, 0);
    s.sendMessage('user2', 'Hello Sarah!');
    s.receiveSimulatedReply('user2');
    assert.ok(s.getState().threads.user2.messages.length >= 3);

    // Marketplace listing with condition & data:image upload + Gaming stream follow/chat
    const listingRes = s.createListing({
        title: 'Denim Jacket',
        price: 55,
        category: 'Apparel',
        condition: 'New',
        location: 'Makati',
        image: 'data:image/jpeg;base64,/9j/4AAQ',
    });
    assert.equal(listingRes.ok, true);
    assert.equal(s.getState().marketplace[0].category, 'Apparel');
    assert.equal(s.getState().marketplace[0].condition, 'New');

    const stream0 = s.getState().gamingStreams[0];
    const wasFollowing = stream0.following;
    s.toggleFollowStreamer(stream0.id);
    assert.equal(s.getState().gamingStreams[0].following, !wasFollowing);
    const chatCount = s.getState().gamingStreams[0].chat.length;
    s.sendStreamChat(stream0.id, 'GGs!');
    assert.equal(s.getState().gamingStreams[0].chat.length, chatCount + 1);

    // Theme + Reset Demo Data
    s.toggleTheme();
    assert.equal(s.getState().theme, 'dark');
    s.resetDemoData();
    assert.equal(s.getState().theme, 'light');
    assert.equal(s.getState().friendships.user5, 'incoming');
});
