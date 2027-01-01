/**
 * Defensive state normalization, 12-collection URL/sticker sanitization,
 * and per-persona field synchronization for store.js.
 */

import { createSeedState, SCHEMA_VERSION } from '../data/seed.js';
import { isSafeImageUrl, isSafeAudioUrl } from '../utils/dom.js';
import { isValidLocale } from '../utils/i18n.js';

const ALLOWED_SETTINGS_KEYS = new Set([
    'defaultPrivacy',
    'showActiveStatus',
    'compactMode',
    'reducedMotion',
    'emailNotifications',
]);
const VALID_FRIEND_STATUS = new Set(['friends', 'incoming', 'pending_sent', 'none']);
const VALID_OFFER_STATUS = new Set(['pending', 'accepted', 'declined', 'countered']);

function inverseFriendStatus(status) {
    if (status === 'friends') return 'friends';
    if (status === 'incoming') return 'pending_sent';
    if (status === 'pending_sent') return 'incoming';
    return 'none';
}

function cleanUserIdListMap(raw, validUserIds) {
    if (!isPlainObject(raw)) return null;
    const out = {};
    for (const [uid, list] of Object.entries(raw)) {
        if (uid === '__proto__' || uid === 'constructor' || uid === 'prototype') continue;
        if (validUserIds && !validUserIds.has(uid)) continue;
        if (!Array.isArray(list)) continue;
        out[uid] = list.filter((id) => typeof id === 'string' && id !== uid);
    }
    return out;
}

function cleanFriendshipsMap(raw, selfId) {
    if (!isPlainObject(raw)) return null;
    const out = {};
    for (const [uid, status] of Object.entries(raw)) {
        if (uid === '__proto__' || uid === 'constructor' || uid === 'prototype' || uid === selfId) continue;
        if (VALID_FRIEND_STATUS.has(status)) out[uid] = status;
    }
    return out;
}

function cleanFriendshipsByUser(raw, validUserIds) {
    if (!isPlainObject(raw)) return null;
    const out = {};
    for (const [uid, map] of Object.entries(raw)) {
        if (uid === '__proto__' || uid === 'constructor' || uid === 'prototype') continue;
        if (validUserIds && !validUserIds.has(uid)) continue;
        const cleaned = cleanFriendshipsMap(map, uid);
        if (cleaned) out[uid] = cleaned;
    }
    return out;
}

function cleanSavedByUser(raw, validUserIds) {
    if (!isPlainObject(raw)) return null;
    const out = {};
    for (const [uid, list] of Object.entries(raw)) {
        if (uid === '__proto__' || uid === 'constructor' || uid === 'prototype') continue;
        if (validUserIds && !validUserIds.has(uid)) continue;
        if (!Array.isArray(list)) continue;
        out[uid] = list.filter((it) => isPlainObject(it) && typeof it.type === 'string' && typeof it.refId === 'string');
    }
    return out;
}

function isPlainObject(val) {
    return Boolean(val) && typeof val === 'object' && !Array.isArray(val);
}

function cleanObjectArray(arr, fallback) {
    return Array.isArray(arr) ? arr.filter(isPlainObject) : fallback;
}

function cleanStringArray(arr, fallback) {
    return Array.isArray(arr) ? arr.filter((x) => typeof x === 'string') : fallback;
}

function cleanSettings(raw, defaults) {
    const out = { ...defaults };
    if (!isPlainObject(raw)) return out;
    for (const [k, v] of Object.entries(raw)) {
        if (!ALLOWED_SETTINGS_KEYS.has(k)) continue;
        if (k === 'defaultPrivacy') {
            if (['public', 'friends', 'only_me'].includes(v)) out[k] = v;
        } else {
            out[k] = Boolean(v);
        }
    }
    return out;
}

export function normalizeState(candidate) {
    if (!isPlainObject(candidate) || candidate.schemaVersion !== SCHEMA_VERSION) return null;
    if (!isPlainObject(candidate.users) || typeof candidate.currentUserId !== 'string') return null;
    if (!Object.prototype.hasOwnProperty.call(candidate.users, candidate.currentUserId)) return null;
    const activeUser = candidate.users[candidate.currentUserId];
    if (!isPlainObject(activeUser) || typeof activeUser.name !== 'string' || !activeUser.name.trim()) return null;
    if (!Array.isArray(candidate.posts)) return null;

    const cleanUsers = {};
    for (const [uid, u] of Object.entries(candidate.users)) {
        if (isPlainObject(u) && typeof u.name === 'string') {
            cleanUsers[uid] = { ...u, id: typeof u.id === 'string' ? u.id : uid };
        }
    }
    if (!Object.prototype.hasOwnProperty.call(cleanUsers, candidate.currentUserId)) return null;

    const defaults = createSeedState();
    const cleanThreads = {};
    if (isPlainObject(candidate.threads)) {
        for (const [tid, th] of Object.entries(candidate.threads)) {
            if (!isPlainObject(th)) continue;
            cleanThreads[tid] = {
                ...th,
                id: typeof th.id === 'string' ? th.id : tid,
                participants: Array.isArray(th.participants) ? th.participants.filter((p) => typeof p === 'string') : [],
                messages: Array.isArray(th.messages) ? th.messages.filter(isPlainObject) : [],
                unread: Number.isFinite(Number(th.unread)) ? Math.max(0, Math.floor(Number(th.unread))) : 0,
            };
        }
    }

    const cleanUserIdSet = new Set(Object.keys(cleanUsers));
    const cleanedFriendships = cleanFriendshipsMap(candidate.friendships, candidate.currentUserId);
    const cleanedFriendshipsByUser = cleanFriendshipsByUser(candidate.friendshipsByUser, cleanUserIdSet);
    const cleanedBlockedByUser = cleanUserIdListMap(candidate.blockedByUser, cleanUserIdSet);
    const cleanedSnoozedByUser = cleanUserIdListMap(candidate.snoozedByUser, cleanUserIdSet);
    const cleanedSavedByUser = cleanSavedByUser(candidate.savedByUser, cleanUserIdSet);

    return {
        ...defaults,
        ...candidate,
        users: cleanUsers,
        posts: cleanObjectArray(candidate.posts, defaults.posts),
        theme: candidate.theme === 'dark' ? 'dark' : 'light',
        locale: isValidLocale(candidate.locale) ? candidate.locale : 'en',
        hiddenPostIds: cleanStringArray(candidate.hiddenPostIds, defaults.hiddenPostIds),
        openChats: cleanStringArray(candidate.openChats, []),
        minimizedChats: cleanStringArray(candidate.minimizedChats, []),
        friendships: cleanedFriendships || defaults.friendships,
        ...(cleanedFriendshipsByUser ? { friendshipsByUser: cleanedFriendshipsByUser } : { friendshipsByUser: undefined }),
        stories: cleanObjectArray(candidate.stories, defaults.stories),
        savedItems: cleanObjectArray(candidate.savedItems, defaults.savedItems),
        ...(cleanedSavedByUser ? { savedByUser: cleanedSavedByUser } : { savedByUser: undefined }),
        groups: cleanObjectArray(candidate.groups, defaults.groups),
        videos: cleanObjectArray(candidate.videos, defaults.videos),
        notifications: cleanObjectArray(candidate.notifications, defaults.notifications),
        sponsored: cleanObjectArray(candidate.sponsored, defaults.sponsored),
        birthdays: cleanStringArray(candidate.birthdays, defaults.birthdays),
        marketplace: cleanObjectArray(candidate.marketplace, defaults.marketplace),
        gamingStreams: cleanObjectArray(candidate.gamingStreams, defaults.gamingStreams),
        threads: Object.keys(cleanThreads).length || isPlainObject(candidate.threads) ? cleanThreads : defaults.threads,
        events: cleanObjectArray(candidate.events, defaults.events),
        memories: cleanObjectArray(candidate.memories, defaults.memories),
        pages: cleanObjectArray(candidate.pages, defaults.pages),
        settings: cleanSettings(candidate.settings, defaults.settings),
        recentSearches: cleanStringArray(candidate.recentSearches, defaults.recentSearches),
        followedCreatorIds: cleanStringArray(candidate.followedCreatorIds, defaults.followedCreatorIds),
        snoozedAuthorIds: cleanStringArray(candidate.snoozedAuthorIds, []),
        blockedUserIds: cleanStringArray(candidate.blockedUserIds, []),
        ...(cleanedBlockedByUser ? { blockedByUser: cleanedBlockedByUser } : { blockedByUser: undefined }),
        ...(cleanedSnoozedByUser ? { snoozedByUser: cleanedSnoozedByUser } : { snoozedByUser: undefined }),
        activityLog: cleanObjectArray(candidate.activityLog, defaults.activityLog),
    };
}

function clampNum(val, min, max, fallback) {
    const n = Number(val);
    return Number.isFinite(n) ? Math.max(min, Math.min(max, Math.round(n))) : fallback;
}

function sanitizeUrlList(items, field, fallback) {
    for (const item of items || []) {
        if (!isPlainObject(item)) continue;
        if (item[field] && !isSafeImageUrl(item[field])) item[field] = fallback;
    }
}

export function sanitizeImportedUrls(data) {
    for (const user of Object.values(data.users || {})) {
        if (!isPlainObject(user)) continue;
        if (user.avatar && !isSafeImageUrl(user.avatar)) user.avatar = './images/avatars/user1.jpg';
        if (user.cover && !isSafeImageUrl(user.cover)) user.cover = './images/stories/story2.jpg';
    }
    for (const post of data.posts || []) {
        if (!isPlainObject(post)) continue;
        if (post.image && !isSafeImageUrl(post.image)) post.image = '';
        if (Array.isArray(post.images)) post.images = post.images.filter(isSafeImageUrl).slice(0, 4);
    }
    for (const thread of Object.values(data.threads || {})) {
        for (const msg of thread?.messages || []) {
            if (msg?.image && !isSafeImageUrl(msg.image)) msg.image = '';
            if (msg?.voice?.audioUrl && !isSafeAudioUrl(msg.voice.audioUrl)) delete msg.voice.audioUrl;
            if (isPlainObject(msg?.offer)) {
                const o = msg.offer;
                const hasSeller = typeof o.sellerId === 'string' && Object.prototype.hasOwnProperty.call(data.users || {}, o.sellerId);
                const hasBuyer = typeof o.buyerId === 'string' && Object.prototype.hasOwnProperty.call(data.users || {}, o.buyerId);
                if (!hasSeller || !hasBuyer) {
                    msg.offer = null;
                } else {
                    o.listingId = typeof o.listingId === 'string' ? o.listingId.trim().slice(0, 60) : '';
                    if (o.image && !isSafeImageUrl(o.image)) o.image = './images/marketplace/jacket.jpg';
                    o.title = String(o.title || 'Marketplace Item').trim().slice(0, 80);
                    o.askPrice = clampNum(o.askPrice, 0, 999999, 0);
                    o.amount = clampNum(o.amount, 1, 999999, Math.max(1, o.askPrice));
                    if (!VALID_OFFER_STATUS.has(o.status)) o.status = 'pending';
                    if (o.proposedBy !== o.buyerId && o.proposedBy !== o.sellerId) o.proposedBy = o.buyerId;
                }
            }
        }
    }
    for (const story of data.stories || []) {
        for (const slide of story?.slides || []) {
            if (slide?.image && !isSafeImageUrl(slide.image)) slide.image = './images/stories/story1.jpg';
            if (Array.isArray(slide?.stickers)) {
                slide.stickers = slide.stickers.slice(0, 6).map((st) => ({
                    text: String(st?.text || '').trim().slice(0, 32),
                    xPct: clampNum(st?.xPct, 8, 92, 50),
                    yPct: clampNum(st?.yPct, 12, 86, 45),
                })).filter((st) => st.text);
            }
        }
    }
    sanitizeUrlList(data.marketplace, 'image', './images/marketplace/jacket.jpg');
    sanitizeUrlList(data.groups, 'avatar', './images/posts/golden-wall.jpg');
    sanitizeUrlList(data.videos, 'thumbnail', './images/watch/ramen.jpg');
    sanitizeUrlList(data.gamingStreams, 'thumbnail', './images/gaming/esports-arena.jpg');
    sanitizeUrlList(data.events, 'cover', './images/stories/story1.jpg');
    sanitizeUrlList(data.memories, 'image', './images/stories/story2.jpg');
    sanitizeUrlList(data.pages, 'avatar', './images/sponsored/coffee-beans.jpg');
    sanitizeUrlList(data.sponsored, 'image', './images/sponsored/coffee-beans.jpg');
    for (const notif of data.notifications || []) {
        if (!isPlainObject(notif)) continue;
        if (typeof notif.route !== 'string' || !notif.route.startsWith('#/')) notif.route = '#/feed';
    }
    return data;
}

function saveUserFlag(list, flagKey, mapKey, uid) {
    for (const item of list || []) {
        if (!isPlainObject(item)) continue;
        if (!isPlainObject(item[mapKey])) item[mapKey] = {};
        if (item[flagKey]) item[mapKey][uid] = true;
        else delete item[mapKey][uid];
    }
}

function syncUserFlag(list, flagKey, mapKey, uid, switched) {
    for (const item of list || []) {
        if (!isPlainObject(item)) continue;
        if (isPlainObject(item[mapKey])) item[flagKey] = Boolean(item[mapKey][uid]);
        else if (switched) item[flagKey] = false;
    }
}

export function savePersonaSnapshot(s, uid) {
    if (!isPlainObject(s.blockedByUser)) s.blockedByUser = {};
    if (!isPlainObject(s.snoozedByUser)) s.snoozedByUser = {};
    if (!isPlainObject(s.friendshipsByUser)) s.friendshipsByUser = {};
    if (!isPlainObject(s.savedByUser)) s.savedByUser = {};
    s.blockedByUser[uid] = [...(s.blockedUserIds || [])].filter((id) => id !== uid);
    s.snoozedByUser[uid] = [...(s.snoozedAuthorIds || [])].filter((id) => id !== uid);
    s.savedByUser[uid] = [...(s.savedItems || [])];
    saveUserFlag(s.groups, 'joined', 'joinedByUser', uid);
    saveUserFlag(s.pages, 'following', 'followedByUser', uid);
    saveUserFlag(s.gamingStreams, 'following', 'followedByUser', uid);
    saveUserFlag(s.stories, 'viewed', 'viewedByUser', uid);
    const mine = cleanFriendshipsMap(s.friendships, uid) || {};
    s.friendshipsByUser[uid] = mine;
    for (const [otherId, status] of Object.entries(mine)) {
        if (!isPlainObject(s.friendshipsByUser[otherId])) s.friendshipsByUser[otherId] = {};
        s.friendshipsByUser[otherId][uid] = inverseFriendStatus(status);
    }
    for (const post of s.posts || []) {
        if (!isPlainObject(post)) continue;
        if (!post.userReactions) post.userReactions = {};
        if (post.userReaction) post.userReactions[uid] = post.userReaction;
        else delete post.userReactions[uid];
        if (post.poll) {
            if (!post.poll.votesByUser) post.poll.votesByUser = {};
            if (post.poll.userVoteId) post.poll.votesByUser[uid] = post.poll.userVoteId;
            else delete post.poll.votesByUser[uid];
        }
        for (const c of post.comments || []) {
            if (!isPlainObject(c)) continue;
            if (!c.likedByUsers) c.likedByUsers = {};
            if (c.likedByMe) c.likedByUsers[uid] = true;
            else delete c.likedByUsers[uid];
            for (const r of c.replies || []) {
                if (!isPlainObject(r)) continue;
                if (!r.likedByUsers) r.likedByUsers = {};
                if (r.likedByMe) r.likedByUsers[uid] = true;
                else delete r.likedByUsers[uid];
            }
        }
    }
    for (const vid of s.videos || []) {
        if (!isPlainObject(vid)) continue;
        if (!vid.likedByUsers) vid.likedByUsers = {};
        if (vid.likedByMe) vid.likedByUsers[uid] = true;
        else delete vid.likedByUsers[uid];
    }
    for (const ev of s.events || []) {
        if (!isPlainObject(ev)) continue;
        if (!ev.rsvpsByUser) ev.rsvpsByUser = {};
        if (ev.rsvp && ev.rsvp !== 'none') ev.rsvpsByUser[uid] = ev.rsvp;
        else delete ev.rsvpsByUser[uid];
    }
}

export function syncPersonaFields(s, { switched = false } = {}) {
    const uid = s.currentUserId;
    for (const post of s.posts || []) {
        if (!isPlainObject(post)) continue;
        if (isPlainObject(post.userReactions)) {
            post.userReaction = post.userReactions[uid] || null;
        }
        if (isPlainObject(post.poll?.votesByUser)) {
            post.poll.userVoteId = post.poll.votesByUser[uid] || null;
        }
        for (const c of post.comments || []) {
            if (!isPlainObject(c)) continue;
            if (isPlainObject(c.likedByUsers)) c.likedByMe = Boolean(c.likedByUsers[uid]);
            for (const r of c.replies || []) {
                if (!isPlainObject(r)) continue;
                if (isPlainObject(r.likedByUsers)) r.likedByMe = Boolean(r.likedByUsers[uid]);
            }
        }
    }
    for (const vid of s.videos || []) {
        if (!isPlainObject(vid)) continue;
        if (isPlainObject(vid.likedByUsers)) vid.likedByMe = Boolean(vid.likedByUsers[uid]);
    }
    for (const ev of s.events || []) {
        if (!isPlainObject(ev)) continue;
        if (isPlainObject(ev.rsvpsByUser)) ev.rsvp = ev.rsvpsByUser[uid] || 'none';
    }
    if (isPlainObject(s.blockedByUser) && Object.prototype.hasOwnProperty.call(s.blockedByUser, uid)) {
        s.blockedUserIds = Array.isArray(s.blockedByUser[uid]) ? s.blockedByUser[uid].filter((id) => id !== uid) : [];
    } else if (switched) {
        s.blockedUserIds = [];
    } else if (Array.isArray(s.blockedUserIds)) {
        s.blockedUserIds = s.blockedUserIds.filter((id) => id !== uid);
    }
    if (isPlainObject(s.snoozedByUser) && Object.prototype.hasOwnProperty.call(s.snoozedByUser, uid)) {
        s.snoozedAuthorIds = Array.isArray(s.snoozedByUser[uid]) ? s.snoozedByUser[uid].filter((id) => id !== uid) : [];
    } else if (switched) {
        s.snoozedAuthorIds = [];
    } else if (Array.isArray(s.snoozedAuthorIds)) {
        s.snoozedAuthorIds = s.snoozedAuthorIds.filter((id) => id !== uid);
    }
    if (isPlainObject(s.friendshipsByUser) && Object.prototype.hasOwnProperty.call(s.friendshipsByUser, uid)) {
        s.friendships = cleanFriendshipsMap(s.friendshipsByUser[uid], uid) || {};
    } else if (switched) {
        s.friendships = {};
    } else if (isPlainObject(s.friendships)) {
        s.friendships = cleanFriendshipsMap(s.friendships, uid) || {};
    }
    if (isPlainObject(s.savedByUser) && Object.prototype.hasOwnProperty.call(s.savedByUser, uid)) {
        s.savedItems = Array.isArray(s.savedByUser[uid]) ? s.savedByUser[uid].filter(isPlainObject) : [];
    } else if (switched) {
        s.savedItems = [];
    }
    syncUserFlag(s.groups, 'joined', 'joinedByUser', uid, switched);
    syncUserFlag(s.pages, 'following', 'followedByUser', uid, switched);
    syncUserFlag(s.gamingStreams, 'following', 'followedByUser', uid, switched);
    syncUserFlag(s.stories, 'viewed', 'viewedByUser', uid, switched);
}
