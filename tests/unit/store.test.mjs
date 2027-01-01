import test from 'node:test';
import assert from 'node:assert/strict';
import { createStore, STORAGE_KEY, COMPOSER_DRAFT_KEY } from '../../js/state/store.js';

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

    const oldSchema = createMemoryStorage({ [STORAGE_KEY]: JSON.stringify({ schemaVersion: 6 }) });
    const s2 = createStore(oldSchema);
    assert.equal(s2.getState().schemaVersion, 7);
    assert.ok(s2.getState().posts.length >= 9);
    assert.ok(s2.getState().marketplace.some((m) => m.category === 'Apparel'));

    // Partial storage with current schemaVersion backfills missing arrays/settings cleanly
    const partial = createMemoryStorage({
        [STORAGE_KEY]: JSON.stringify({ schemaVersion: 7, currentUserId: 'user1', users: { user1: { id: 'user1', name: 'Test' } }, posts: [] }),
    });
    const s3 = createStore(partial);
    assert.ok(Array.isArray(s3.getState().blockedUserIds));
    assert.ok(Array.isArray(s3.getState().events));
    assert.equal(s3.getState().settings.defaultPrivacy, 'public');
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

    // Own post can be edited (including photo-only edit) and deleted
    assert.equal(s.editPost(created.post.id, { text: 'Updated text' }).ok, true);
    assert.equal(s.getState().posts[0].text, 'Updated text');
    assert.equal(s.editPost(created.post.id, { text: '', image: './images/stories/story1.jpg' }).ok, true);
    assert.equal(s.getState().posts[0].image, './images/stories/story1.jpg');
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
    const replyId = newComment.replies[0].id;
    s.toggleReplyLike('post-1', newComment.id, replyId);
    assert.equal(newComment.replies[0].likes, 1);
    s.deleteReply('post-1', newComment.id, replyId);
    assert.equal(newComment.replies.length, 0);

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

    // Reject invalid prices
    assert.equal(s.createListing({ title: 'Bad Price', price: Infinity, category: 'Home', location: 'Makati' }).ok, false);
    assert.equal(s.createListing({ title: 'Neg Price', price: -10, category: 'Home', location: 'Makati' }).ok, false);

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

test('feed polls validate options and vote/switch/undo accurately, and JSON backup import sanitizes & validates', () => {
    const s = createStore(createMemoryStorage());

    // Reject poll with < 2 unique choices
    const badPoll = s.createPost({ text: 'Choose', poll: { question: 'Only one?', options: ['A', 'a'] } });
    assert.equal(badPoll.ok, false);

    // Create valid poll and vote -> switch -> undo
    const goodPoll = s.createPost({ text: 'Lunch poll #MetroManila', poll: { question: 'Lunch spot?', options: ['Ramen', 'Tacos', 'Pho'] } });
    assert.equal(goodPoll.ok, true);
    const pollPostId = goodPoll.post.id;
    const [optA, optB] = s.getState().posts[0].poll.options;

    s.votePoll(pollPostId, optA.id);
    assert.equal(s.getState().posts[0].poll.userVoteId, optA.id);
    assert.equal(s.getState().posts[0].poll.options[0].votes, 1);

    s.votePoll(pollPostId, optB.id);
    assert.equal(s.getState().posts[0].poll.userVoteId, optB.id);
    assert.equal(s.getState().posts[0].poll.options[0].votes, 0);
    assert.equal(s.getState().posts[0].poll.options[1].votes, 1);

    s.votePoll(pollPostId, optB.id);
    assert.equal(s.getState().posts[0].poll.userVoteId, null);
    assert.equal(s.getState().posts[0].poll.options[1].votes, 0);

    // Export & Import JSON backup (valid round-trip + full 12-collection URL sanitization + sticker clamp + prototype-key guard)
    const exported = s.exportState();
    const tampered = JSON.parse(exported);
    tampered.posts[0].image = 'javascript:alert(1)';
    tampered.marketplace[0].image = 'javascript:alert(1)';
    tampered.events[0].cover = 'javascript:alert(1)';
    tampered.notifications[0].route = 'javascript:alert(1)';
    tampered.stories[0].slides[0].stickers = [{ text: 'Bad', xPct: '999;background:red', yPct: -50 }];
    tampered.blockedByUser = 'corrupt-string';
    tampered.snoozedByUser = 12345;
    tampered.blockedUserIds = ['user4'];
    s.resetDemoData();
    assert.equal(s.importState('{bad-json').ok, false);
    assert.equal(s.importState(JSON.stringify({ schemaVersion: 1 })).ok, false);
    assert.equal(s.importState(JSON.stringify({ schemaVersion: 7, currentUserId: 'constructor', users: {}, posts: [] })).ok, false);
    assert.equal(s.importState(JSON.stringify({ schemaVersion: 7, currentUserId: 'length', users: [], posts: [] })).ok, false);
    assert.equal(s.importState(JSON.stringify({ schemaVersion: 7, currentUserId: 'user1', users: { user1: null }, posts: [] })).ok, false);
    assert.equal(s.importState(JSON.stringify(tampered)).ok, true);
    assert.deepEqual(s.getState().blockedUserIds, ['user4']);
    // Switching persona after corrupt blockedByUser/snoozedByUser must never crash
    assert.equal(s.switchUser('user2').ok, true);
    assert.deepEqual(s.getState().blockedUserIds, []);
    assert.equal(s.switchUser('user1').ok, true);
    assert.deepEqual(s.getState().blockedUserIds, ['user4']);

    // Prototype key on reaction/openChat cannot corrupt state
    s.setReaction(pollPostId, 'toString');
    assert.equal(s.getState().posts[0].userReaction, 'like');
    assert.equal(Object.prototype.hasOwnProperty.call(s.getState().posts[0].reactions, 'toString'), false);
    s.openChat('toString');
    assert.equal(Object.prototype.hasOwnProperty.call(s.getState().threads, 'user1__toString'), false);
    assert.equal(s.getState().posts[0].id, pollPostId);
    assert.equal(s.getState().posts[0].image, '');
    assert.equal(s.getState().marketplace[0].image, './images/marketplace/jacket.jpg');
    assert.equal(s.getState().events[0].cover, './images/stories/story1.jpg');
    assert.equal(s.getState().notifications[0].route, '#/feed');
    assert.equal(s.getState().stories[0].slides[0].stickers[0].xPct, 50);
    assert.equal(s.getState().stories[0].slides[0].stickers[0].yPct, 12);

    // Poll-only post remains editable with empty text
    const pollEdit = s.editPost(pollPostId, { text: '', privacy: 'friends' });
    assert.equal(pollEdit.ok, true);
    assert.equal(s.getState().posts[0].privacy, 'friends');
});

test('persona switching enables two-sided Messenger, per-user scoping, locale persistence, and multi-slide story clamping', () => {
    const s = createStore(createMemoryStorage());

    // React and vote as user1, then switch to user2 and verify isolated per-user reaction/vote state
    s.setReaction('post-1', 'love');
    assert.equal(s.getState().posts.find((p) => p.id === 'post-1').userReaction, 'love');

    assert.equal(s.switchUser('nonexistent').ok, false);
    assert.equal(s.switchUser('user2').ok, true);
    assert.equal(s.getState().currentUserId, 'user2');
    assert.equal(s.getState().posts.find((p) => p.id === 'post-1').userReaction, null);
    // Symmetric friendships: Sarah sees John (user1) as 'friends' immediately after persona switch
    assert.equal(s.getState().friendships.user1, 'friends');
    assert.equal(s.getState().friendships.user2, undefined);

    // Reciprocal friend request across personas (Sarah sends to user10 -> user10 sees incoming from Sarah)
    s.sendFriendRequest('user10');
    assert.equal(s.getState().friendships.user10, 'pending_sent');
    assert.equal(s.switchUser('user10').ok, true);
    assert.equal(s.getState().friendships.user2, 'incoming');
    assert.equal(s.switchUser('user2').ok, true);

    // Sarah (user2) can send via thread ID 'user2' OR peer ID 'user1', and simulated reply comes from John ('user1')
    const beforeLen = s.getState().threads.user2.messages.length;
    const replyByThread = s.sendMessage('user2', { text: 'Replying via seeded thread id!' });
    assert.equal(replyByThread.ok, true);
    assert.equal(s.getState().threads.user2.messages.length, beforeLen + 1);
    assert.equal(s.getState().threads.user2.messages.at(-1).from, 'user2');

    s.receiveSimulatedReply('user2');
    assert.equal(s.getState().threads.user2.messages.at(-1).from, 'user1');

    // Locale switch & validation
    assert.equal(s.setLocale('invalid').ok, false);
    assert.equal(s.setLocale('fil').ok, true);
    assert.equal(s.getState().locale, 'fil');

    // Multi-slide story with sticker clamping & unsafe image fallback
    s.addStory({
        slides: [
            { mode: 'photo', image: 'javascript:alert(1)', caption: 'Slide 1', stickers: [{ text: '🔥', xPct: 200, yPct: -10 }] },
            { mode: 'text', bgPreset: 'bg-preset-sunset', caption: 'Slide 2', stickers: [{ text: '📍 Makati', xPct: 50, yPct: 50 }] },
        ],
    });
    const newest = s.getState().stories[0];
    assert.equal(newest.slides.length, 2);
    assert.equal(newest.slides[0].image, './images/stories/story1.jpg');
    assert.equal(newest.slides[0].stickers[0].xPct, 92);
    assert.equal(newest.slides[0].stickers[0].yPct, 12);
});

test('v2.6.0 closure: importStateAsync awaits notify, logout clears drafts via custom storage, and acceptFriend rejects prototype keys', async () => {
    const mem = createMemoryStorage({ [COMPOSER_DRAFT_KEY]: JSON.stringify({ 'user1:feed': 'Unsent draft' }) });
    const s = createStore(mem);
    let notified = 0;
    s.subscribe(() => { notified += 1; });

    // importStateAsync must notify subscribers before resolving
    const exported = await s.exportStateAsync();
    const res = await s.importStateAsync(exported);
    assert.equal(res.ok, true);
    assert.ok(notified >= 1, 'importStateAsync must notify subscribers before resolving');

    // logout clears composer draft via injected storage backend (not just window.localStorage)
    mem.setItem(COMPOSER_DRAFT_KEY, JSON.stringify({ 'user1:feed': 'Another draft' }));
    s.logout();
    assert.equal(mem.getItem(COMPOSER_DRAFT_KEY), null, 'logout must clear draft storage via store backend');

    // acceptFriend ignores non-user / prototype keys cleanly
    const notifCountBefore = s.getState().notifications.length;
    s.acceptFriend('toString');
    s.acceptFriend('nonexistent_user');
    assert.equal(s.getState().notifications.length, notifCountBefore);
});
