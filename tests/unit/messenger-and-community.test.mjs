import test from 'node:test';
import assert from 'node:assert/strict';
import { createStore } from '../../js/state/store.js';
import { collectMediaRefs } from '../../js/utils/mediaStore.js';

function createMemoryStorage() {
    const map = new Map();
    return {
        getItem: (k) => (map.has(k) ? map.get(k) : null),
        setItem: (k, v) => { map.set(k, String(v)); },
        removeItem: (k) => { map.delete(k); },
    };
}

test('full Messenger actions: rich payloads, react, reply, forward, edit, unsend, group chat & thread controls', () => {
    const s = createStore(createMemoryStorage());
    const tId = 'user2';

    // Send text, photo, file, and voice note
    const txt = s.sendMessage(tId, { text: 'Meet at Salcedo?' });
    assert.equal(txt.ok, true);
    const photo = s.sendMessage(tId, { image: './images/posts/cookies.jpg', text: 'Fresh batch' });
    assert.equal(photo.ok, true);
    const file = s.sendMessage(tId, { file: { name: 'itinerary.pdf', size: '420 KB' } });
    assert.equal(file.ok, true);
    const voice = s.sendMessage(tId, { voice: { durationSec: 7 } });
    assert.equal(voice.ok, true);
    assert.equal(s.sendMessage(tId, { voice: { durationSec: 'abc' } }).ok, false);

    // Switched persona cannot mutate foreign threads and markThreadRead resolves composite thread keys
    s.switchUser('user2');
    assert.equal(s.renameGroupChat('gchat-run', 'Hijacked').ok, false);
    assert.equal(s.forwardMessage('user3', s.getState().threads.user3.messages[0].id, 'user1').ok, false);
    const dmWithMichael = s.sendMessage('user3', { text: 'Hi Michael from Sarah' });
    assert.equal(dmWithMichael.ok, true);
    s.markThreadUnread('user2__user3');
    assert.equal(s.getState().threads.user2__user3.unread, 1);
    s.markThreadRead('user3');
    assert.equal(s.getState().threads.user2__user3.unread, 0);
    s.switchUser('user1');

    // Reject unsafe photo URL with empty text
    const unsafe = s.sendMessage(tId, { image: 'javascript:alert(1)' });
    assert.equal(unsafe.ok, false);

    // React, Reply, Edit, Forward, Unsend
    s.reactToMessage(tId, txt.message.id, '❤️');
    let msg = s.getState().threads[tId].messages.find((m) => m.id === txt.message.id);
    assert.equal(msg.reactions.user1, '❤️');
    s.reactToMessage(tId, txt.message.id, '❤️');
    msg = s.getState().threads[tId].messages.find((m) => m.id === txt.message.id);
    assert.equal(msg.reactions.user1, undefined);

    const reply = s.sendMessage(tId, { text: 'Yes 8am works!', replyToId: txt.message.id });
    assert.equal(reply.message.replyToId, txt.message.id);

    assert.equal(s.editMessage(tId, txt.message.id, 'Meet at Salcedo Park?').ok, true);
    msg = s.getState().threads[tId].messages.find((m) => m.id === txt.message.id);
    assert.equal(msg.text, 'Meet at Salcedo Park?');
    assert.equal(msg.edited, true);

    const fwd = s.forwardMessage(tId, txt.message.id, 'user3');
    assert.equal(fwd.ok, true);
    assert.ok(s.getState().threads.user3.messages.some((m) => m.text.includes('Meet at Salcedo Park?')));

    // Forwarding a voice note preserves voice payload
    const fwdVoice = s.forwardMessage(tId, voice.message.id, 'user3');
    assert.equal(fwdVoice.ok, true);
    assert.ok(s.getState().threads.user3.messages.some((m) => m.voice?.durationSec === 7));

    s.unsendMessage(tId, txt.message.id);
    msg = s.getState().threads[tId].messages.find((m) => m.id === txt.message.id);
    assert.equal(msg.unsent, true);

    // Customization & Archive / Mute / Delete (including multi-codepoint ZWJ emoji preservation)
    s.setChatTheme(tId, 'berry');
    s.setChatQuickEmoji(tId, '👨‍💻');
    assert.equal(s.getState().threads[tId].quickEmoji, '👨‍💻');
    s.setChatQuickEmoji(tId, '🔥');
    s.setChatNickname(tId, 'user2', 'SJ');
    s.toggleMuteThread(tId);
    s.toggleArchiveThread(tId);
    const t = s.getState().threads[tId];
    assert.equal(t.theme, 'berry');
    assert.equal(t.quickEmoji, '🔥');
    assert.equal(t.nicknames.user2, 'SJ');
    assert.equal(t.muted, true);
    assert.equal(t.archived, true);

    // Group chat creation, rename & participant-only leave
    assert.equal(s.createGroupChat({ name: 'Solo', memberIds: ['user2'] }).ok, false);
    const gc = s.createGroupChat({ name: 'Baguio Roadtrip', memberIds: ['user2', 'user3'] });
    assert.equal(gc.ok, true);
    assert.equal(s.getState().threads[gc.threadId].isGroup, true);
    assert.equal(s.renameGroupChat(gc.threadId, 'Sagada Roadtrip').ok, true);
    assert.equal(s.getState().threads[gc.threadId].name, 'Sagada Roadtrip');
    s.leaveGroupChat(gc.threadId);
    assert.ok(s.getState().threads[gc.threadId], 'Group chat should persist for remaining 2 participants');
    assert.equal(s.getState().threads[gc.threadId].participants.includes('user1'), false);
    s.deleteThread(tId);
    assert.equal(s.getState().threads[tId], undefined, 'deleteThread must remove authorized thread');
});

test('community completeness: share post, pin, snooze/unhide, edit comment, story react/delete, profile, watch, market, groups, events, pages, settings', () => {
    const s = createStore(createMemoryStorage());

    // Share post to feed & Pin
    const shared = s.sharePostToFeed('post-1', 'Check this out!', 'friends');
    assert.equal(shared.ok, true);
    assert.equal(shared.post.sharedPostId, 'post-1');
    s.togglePinPost(shared.post.id);
    assert.equal(s.getState().posts.find((p) => p.id === shared.post.id).pinned, true);

    // Hide + Unhide, Snooze + Unsnooze
    s.hidePost('post-1');
    assert.ok(s.getState().hiddenPostIds.includes('post-1'));
    s.unhidePost('post-1');
    assert.ok(!s.getState().hiddenPostIds.includes('post-1'));
    s.snoozeAuthor('user2');
    assert.ok(s.getState().snoozedAuthorIds.includes('user2'));
    s.unsnoozeAuthor('user2');
    assert.ok(!s.getState().snoozedAuthorIds.includes('user2'));

    // Edit own comment
    s.addComment('post-1', 'Original comment');
    const c = s.getState().posts.find((p) => p.id === 'post-1').comments.at(-1);
    assert.equal(s.editComment('post-1', c.id, 'Edited comment').ok, true);
    assert.equal(s.getState().posts.find((p) => p.id === 'post-1').comments.at(-1).edited, true);

    // Story react & delete own story
    s.addStory({ mode: 'text', caption: 'Hello world', bgPreset: 'bg-preset-blue' });
    const storyId = s.getState().stories[0].id;
    s.reactToStory(storyId, '🔥');
    assert.equal(s.getState().stories[0].reactions.length, 1);
    s.deleteStory(storyId);
    assert.ok(!s.getState().stories.some((item) => item.id === storyId));

    // Full Profile Update
    s.updateFullProfile({ name: 'John D.', bio: 'Building web apps', location: 'Cebu', hobbies: ['Coffee', 'Film'] });
    assert.equal(s.getState().users.user1.location, 'Cebu');
    assert.equal(s.getState().users.user1.hobbies.length, 2);

    // Watch comment preserves and increments commentsCount & follow creator
    const prevCommentsCount = s.getState().videos.find((v) => v.id === 'vid-1').commentsCount;
    assert.equal(s.addVideoComment('vid-1', 'Awesome cinematography!').ok, true);
    const updatedVid = s.getState().videos.find((v) => v.id === 'vid-1');
    assert.equal(updatedVid.commentsCount, prevCommentsCount + 1);
    assert.ok(updatedVid.comments.some((vc) => vc.text === 'Awesome cinematography!'));
    s.toggleFollowCreator('user3');
    assert.ok(s.getState().followedCreatorIds.includes('user3'));

    // Marketplace selling: sold + delete
    s.createListing({ title: 'Desk Lamp', price: 25, category: 'Home', location: 'Makati' });
    const listingId = s.getState().marketplace[0].id;
    s.toggleListingSold(listingId);
    assert.equal(s.getState().marketplace[0].sold, true);
    s.deleteListing(listingId);
    assert.ok(!s.getState().marketplace.some((m) => m.id === listingId));

    // Groups, Events, Pages, Settings, Recent Searches, Notification toggle/delete
    const grp = s.createGroup({ name: 'Manila Film Shooters', category: 'Photography' });
    assert.equal(grp.ok, true);

    assert.equal(s.createEvent({ title: 'Night Photo Walk', dateLabel: 'Fri 8PM', location: 'BGC' }).ok, true);
    const evId = s.getState().events[0].id;
    assert.equal(s.getState().events[0].goingCount, 1);
    s.rsvpEvent(evId, 'interested');
    assert.equal(s.getState().events[0].rsvp, 'interested');
    assert.equal(s.getState().events[0].goingCount, 0);
    assert.equal(s.getState().events[0].interestedCount, 1);
    s.rsvpEvent(evId, 'interested');
    assert.equal(s.getState().events[0].rsvp, 'none');
    assert.equal(s.getState().events[0].interestedCount, 0);

    assert.equal(s.createPage({ name: 'Studio Sol', category: 'Local Business' }).ok, true);
    const pgId = s.getState().pages[0].id;
    assert.equal(s.getState().pages[0].ownerId, 'user1');
    s.toggleFollowPage(pgId);
    assert.equal(s.getState().pages[0].following, false);
    // Self-follow creator must be blocked
    s.toggleFollowCreator('user1');
    assert.equal(s.getState().followedCreatorIds.includes('user1'), false);

    s.updateSettings({ compactMode: true, reducedMotion: true });
    assert.equal(s.getState().settings.compactMode, true);

    s.addRecentSearch('Camera');
    assert.equal(s.getState().recentSearches[0], 'Camera');
    s.removeRecentSearch('Camera');
    assert.ok(!s.getState().recentSearches.includes('Camera'));

    const n0 = s.getState().notifications[0];
    const wasRead = n0.read;
    s.toggleNotificationRead(n0.id);
    assert.equal(s.getState().notifications[0].read, !wasRead);
    s.deleteNotification(n0.id);
    assert.ok(!s.getState().notifications.some((n) => n.id === n0.id));
});

test('v2.9.4 closure: dock persona-sync dedup/cap, minimizeChat auth, deleted-listing offer reject & trimmed IDB refs', () => {
    const s = createStore(createMemoryStorage());
    s.openChat('user4');
    const b = JSON.parse(s.exportState());
    b.blockedUserIds = [];
    b.blockedByUser = { user1: ['user2'] };
    b.threads.user3.archived = false;
    b.threads.user3.archivedByUser = { user1: true };
    b.openChats = ['user2', 'user3', 'user8', 'user8', 'gchat-crew', 'gchat-run', 'user1__user4'];
    b.minimizedChats = ['gchat-crew', 'user8', 'user8', 'user3'];
    assert.equal(s.importState(JSON.stringify(b)).ok, true);
    const st = s.getState();
    assert.deepEqual(st.openChats, ['gchat-crew', 'gchat-run', 'user1__user4']);
    assert.deepEqual(st.minimizedChats, ['user8']);

    // minimizeChat rejects nonexistent/archived/blocked threads and resolves valid peer IDs
    s.minimizeChat('nonexistent-id');
    s.minimizeChat('user2');
    s.minimizeChat('user3');
    assert.deepEqual(s.getState().minimizedChats, ['user8']);
    s.minimizeChat('user4');
    assert.deepEqual(s.getState().minimizedChats, ['user8', 'user1__user4']);

    // Deleted listing rejects offer accept
    const listing = s.createListing({ title: 'Vintage Lens', price: 120, category: 'Electronics', location: 'Manila' });
    assert.equal(listing.ok, true);
    const listId = s.getState().marketplace[0].id;
    s.switchUser('user4');
    const sent = s.sendMessage('user1', { offer: { listingId: listId, title: 'Vintage Lens', askPrice: 120, amount: 100, sellerId: 'user1' } });
    assert.equal(sent.ok, true);
    s.switchUser('user1');
    s.deleteListing(listId);
    const acc = s.respondToOffer('user1__user4', sent.message.id, 'accept');
    assert.equal(acc.ok, false);

    // collectMediaRefs normalizes whitespace-padded idb:// refs
    const refs = collectMediaRefs({ posts: [{ image: '  idb://img-12345678  ' }] });
    assert.equal(refs.has('idb://img-12345678'), true);
});

test('v2.9.5 closure: map-key id enforcement, participants/video/story cleanup, closeChat key resolve & moderation no-create', () => {
    const s = createStore(createMemoryStorage());
    const b = JSON.parse(s.exportState());
    b.users.user2.id = 'wrong-uid';
    b.threads.user2.id = 'wrong-tid';
    b.threads.user2.participants = ['user1', 'user2', 'constructor', 'ghost-user'];
    b.videos[0].likes = 'NaN';
    b.videos[0].title = 12345;
    b.stories[0].reactions = [null, { userId: 'user2', emoji: '👍' }];
    assert.equal(s.importState(JSON.stringify(b)).ok, true);
    const st = s.getState();
    assert.equal(st.users.user2.id, 'user2');
    assert.equal(st.threads.user2.id, 'user2');
    assert.deepEqual(st.threads.user2.participants, ['user1', 'user2']);
    assert.equal(st.videos[0].likes, 0);
    assert.equal(st.videos[0].title, '');
    assert.equal(st.stories[0].reactions.length, 1);
    s.toggleWatchLike(st.videos[0].id);
    assert.equal(Number.isFinite(s.getState().videos[0].likes), true);

    // Non-user1 closeChat resolves user2__user3 thread key; moderation never creates empty DM threads
    s.switchUser('user2');
    s.openChat('user3');
    assert.deepEqual(s.getState().openChats, ['user2__user3']);
    s.closeChat('user3');
    assert.deepEqual(s.getState().openChats, []);
    const beforeCount = Object.keys(s.getState().threads).length;
    s.setChatTheme('user6', 'berry');
    s.setChatQuickEmoji('user6', '🔥');
    s.setChatNickname('user6', 'user6', 'Ghost');
    s.toggleMuteThread('user6');
    s.toggleArchiveThread('user6');
    assert.equal(Object.keys(s.getState().threads).length, beforeCount);
});

test('v2.9.6 closure: thread seenBy/name/text & searchable collection string normalization on import', () => {
    const s = createStore(createMemoryStorage());
    const b = JSON.parse(s.exportState());
    b.threads.user2.seenBy = 'not-an-array';
    b.threads.user2.name = 999;
    b.threads.user2.messages[0].text = { bad: true };
    b.groups[0].name = null;
    b.marketplace[0].title = 42;
    b.gamingStreams[0].title = null;
    b.gamingStreams[0].game = 123;
    b.gamingStreams[0].streamer = false;
    b.events[0].title = undefined;
    assert.equal(s.importState(JSON.stringify(b)).ok, true);
    const st = s.getState();
    assert.deepEqual(st.threads.user2.seenBy, []);
    assert.equal(st.threads.user2.name, null);
    assert.equal(st.threads.user2.messages[0].text, '');
    assert.equal(st.groups[0].name, '');
    assert.equal(st.marketplace[0].title, '');
    assert.equal(st.gamingStreams[0].title, '');
    assert.equal(st.gamingStreams[0].game, '');
    assert.equal(st.gamingStreams[0].streamer, '');
    assert.equal(st.events[0].title, '');
});

test('v2.9.7 closure: offer participant/group/counter checks, cleanReactions enum filter & simulated reply unarchive/group unread', () => {
    const s = createStore(createMemoryStorage());
    const b = JSON.parse(s.exportState());
    b.posts[0].reactions = { like: 2, bogus: 99 };
    b.threads.user2.messages.push({
        id: 'bad-offer-dm', from: 'user2', text: 'Spoof', createdAt: Date.now(), reactions: {},
        offer: { listingId: 'mkt-1', title: 'X', askPrice: 50, amount: 40, buyerId: 'user1', sellerId: 'user3', proposedBy: 'user3', status: 'pending' },
    });
    b.threads['gchat-crew'].messages.push({
        id: 'bad-offer-grp', from: 'user2', text: 'Group offer', createdAt: Date.now(), reactions: {},
        offer: { listingId: 'mkt-1', title: 'X', askPrice: 50, amount: 40, buyerId: 'user1', sellerId: 'user2', proposedBy: 'user2', status: 'pending' },
    });
    assert.equal(s.importState(JSON.stringify(b)).ok, true);
    const st = s.getState();
    assert.equal('bogus' in st.posts[0].reactions, false);
    assert.equal(st.threads.user2.messages.find((m) => m.id === 'bad-offer-dm').offer, null);
    assert.equal(st.threads['gchat-crew'].messages.find((m) => m.id === 'bad-offer-grp').offer, null);

    // Counter on deleted listing rejected
    const created = s.createListing({ title: 'Tripod', price: 80, category: 'Electronics', location: 'Manila' });
    assert.equal(created.ok, true);
    const lid = s.getState().marketplace[0].id;
    s.switchUser('user2');
    const offerMsg = s.sendMessage('user1', { offer: { listingId: lid, title: 'Tripod', askPrice: 80, amount: 60, sellerId: 'user1' } });
    assert.equal(offerMsg.ok, true);
    s.switchUser('user1');
    s.deleteListing(lid);
    assert.equal(s.respondToOffer('user2', offerMsg.message.id, 'counter', 70).ok, false);

    // Simulated reply unarchives thread and increments group unread for other members
    s.toggleArchiveThread('gchat-crew');
    assert.equal(s.getState().threads['gchat-crew'].archived, true);
    s.receiveSimulatedReply('gchat-crew');
    assert.equal(s.getState().threads['gchat-crew'].archived, false);
    const otherMember = s.getState().threads['gchat-crew'].participants.find((id) => id !== 'user1' && id !== s.getState().threads['gchat-crew'].messages.at(-1).from);
    if (otherMember) assert.ok((s.getState().threads['gchat-crew'].unreadByUser[otherMember] || 0) >= 1);
});

test('v2.9.8 closure: nested array normalization (hobbies/videos/stickers) & poll vote option validation', () => {
    const s = createStore(createMemoryStorage());
    const b = JSON.parse(s.exportState());
    b.users.user1.hobbies = 'not-an-array';
    b.videos[0].comments = 'bad';
    b.videos[0].captions = 42;
    b.videos[0].palette = 'bad';
    b.stories[0].slides[0].stickers = { bad: true };
    b.posts[0].poll = {
        question: 'Pick one',
        options: [{ id: 'a', text: 'A', votes: 1 }, { id: 'b', text: 'B', votes: 0 }],
        userVoteId: 'nonexistent-opt',
        votesByUser: { user1: 'nonexistent-opt', user2: 'a' },
    };
    assert.equal(s.importState(JSON.stringify(b)).ok, true);
    const st = s.getState();
    assert.equal(st.users.user1.hobbies, undefined);
    assert.deepEqual(st.videos[0].comments, []);
    assert.deepEqual(st.videos[0].captions, []);
    assert.equal(st.videos[0].palette, undefined);
    assert.deepEqual(st.stories[0].slides[0].stickers, []);
    assert.equal(st.posts[0].poll.userVoteId, null);
    assert.deepEqual(st.posts[0].poll.votesByUser, { user2: 'a' });
});

test('v2.9.9 closure: null-proto users, prototype user-ref sanitization & strict hex palette validation', () => {
    const s = createStore(createMemoryStorage());
    const b = JSON.parse(s.exportState());
    b.posts[0].authorId = '__proto__';
    b.posts[0].taggedUserIds = ['user2', 'toString', 'ghost'];
    b.stories[0].authorId = 'constructor';
    b.threads.user2.messages[0].from = '__proto__';
    b.birthdays = ['user2', '__proto__', 'valueOf'];
    b.marketplace[0].sellerId = 'toString';
    b.videos[0].palette = ['not-a-color', '#fff', '#000'];
    b.gamingStreams[0].palette = { bad: true };
    assert.equal(s.importState(JSON.stringify(b)).ok, true);
    const st = s.getState();
    assert.equal(Object.getPrototypeOf(st.users), null);
    assert.equal(st.users['__proto__'], undefined);
    assert.equal(st.posts[0].authorId, 'user1');
    assert.deepEqual(st.posts[0].taggedUserIds, ['user2']);
    assert.equal(st.stories[0].authorId, 'user1');
    assert.equal(st.threads.user2.messages[0].from, 'user1');
    assert.deepEqual(st.birthdays, ['user2']);
    assert.equal(st.marketplace[0].sellerId, 'user1');
    assert.equal(st.videos[0].palette, undefined);
    assert.equal(st.gamingStreams[0].palette, undefined);
});
