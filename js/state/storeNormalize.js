/**
 * Defensive state normalization and 12-collection URL/sticker sanitization for store.js.
 * Persona snapshot & synchronization live in storePersona.js.
 */

import { createSeedState, SCHEMA_VERSION } from '../data/seed.js';
import { isSafeImageUrl, isSafeAudioUrl } from '../utils/dom.js';
import { isValidLocale } from '../utils/i18n.js';
import { cleanFriendshipsMap, savePersonaSnapshot, syncCurrentPersonaSnapshots, syncPersonaFields } from './storePersona.js';

export { savePersonaSnapshot, syncCurrentPersonaSnapshots, syncPersonaFields };

const UNSAFE_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const ALLOWED_SETTINGS_KEYS = new Set([
    'defaultPrivacy',
    'showActiveStatus',
    'compactMode',
    'reducedMotion',
    'emailNotifications',
]);
const VALID_OFFER_STATUS = new Set(['pending', 'accepted', 'declined', 'countered']);
const VALID_REACTIONS = new Set(['like', 'love', 'care', 'haha', 'wow', 'sad', 'angry']);
const VALID_RSVP = new Set(['going', 'interested', 'none']);

function isPlainObject(val) {
    return Boolean(val) && typeof val === 'object' && !Array.isArray(val);
}

function cleanObjectArray(arr, fallback) {
    return Array.isArray(arr) ? arr.filter(isPlainObject) : fallback;
}

function cleanStringArray(arr, fallback) {
    return Array.isArray(arr) ? arr.filter((x) => typeof x === 'string') : fallback;
}

function cleanUserIdListMap(raw, validUserIds, excludeSelf = true) {
    if (!isPlainObject(raw)) return null;
    const out = {};
    for (const [uid, list] of Object.entries(raw)) {
        if (UNSAFE_KEYS.has(uid)) continue;
        if (validUserIds && !validUserIds.has(uid)) continue;
        if (!Array.isArray(list)) continue;
        out[uid] = list.filter((id) => typeof id === 'string' && (!excludeSelf || id !== uid));
    }
    return out;
}

function cleanObjArrayByUser(raw, validUserIds, pred) {
    if (!isPlainObject(raw)) return null;
    const out = {};
    for (const [uid, list] of Object.entries(raw)) {
        if (UNSAFE_KEYS.has(uid)) continue;
        if (validUserIds && !validUserIds.has(uid)) continue;
        if (!Array.isArray(list)) continue;
        out[uid] = list.filter((it) => isPlainObject(it) && (!pred || pred(it)));
    }
    return out;
}

function cleanFriendshipsByUser(raw, validUserIds) {
    if (!isPlainObject(raw)) return null;
    const out = {};
    for (const [uid, map] of Object.entries(raw)) {
        if (UNSAFE_KEYS.has(uid)) continue;
        if (validUserIds && !validUserIds.has(uid)) continue;
        const cleaned = cleanFriendshipsMap(map, uid);
        if (cleaned) out[uid] = cleaned;
    }
    return out;
}

function cleanScalarByUser(raw, validUserIds, coerce) {
    if (!isPlainObject(raw)) return undefined;
    const out = {};
    for (const [uid, val] of Object.entries(raw)) {
        if (UNSAFE_KEYS.has(uid)) continue;
        if (validUserIds && !validUserIds.has(uid)) continue;
        out[uid] = coerce(val);
    }
    return out;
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

function cleanBoolMap(raw) {
    if (!isPlainObject(raw)) return undefined;
    const out = {};
    for (const [k, v] of Object.entries(raw)) {
        if (!UNSAFE_KEYS.has(k) && v) out[k] = true;
    }
    return out;
}

function cleanEnumMap(raw, allowed) {
    if (!isPlainObject(raw)) return undefined;
    const out = {};
    for (const [k, v] of Object.entries(raw)) {
        if (!UNSAFE_KEYS.has(k) && typeof v === 'string' && (!allowed || allowed.has(v))) out[k] = v;
    }
    return out;
}

function cleanPosts(rawPosts, fallback) {
    if (!Array.isArray(rawPosts)) return fallback;
    const out = [];
    for (const p of rawPosts) {
        if (!isPlainObject(p) || typeof p.id !== 'string' || !p.id.trim()) continue;
        const cleanReactions = {};
        if (isPlainObject(p.reactions)) {
            for (const [rk, rv] of Object.entries(p.reactions)) {
                if (UNSAFE_KEYS.has(rk) || !VALID_REACTIONS.has(rk)) continue;
                const n = Number(rv);
                if (Number.isFinite(n) && n > 0) cleanReactions[rk] = Math.floor(n);
            }
        }
        const cleanComments = Array.isArray(p.comments)
            ? p.comments.filter(isPlainObject).map((c) => ({
                ...c,
                likes: Number.isFinite(Number(c.likes)) ? Math.max(0, Math.floor(Number(c.likes))) : 0,
                likedByUsers: cleanBoolMap(c.likedByUsers),
                replies: Array.isArray(c.replies)
                    ? c.replies.filter(isPlainObject).map((r) => ({
                        ...r,
                        likes: Number.isFinite(Number(r.likes)) ? Math.max(0, Math.floor(Number(r.likes))) : 0,
                        likedByUsers: cleanBoolMap(r.likedByUsers),
                    }))
                    : [],
            }))
            : [];
        let cleanPoll;
        if (isPlainObject(p.poll)) {
            const opts = Array.isArray(p.poll.options)
                ? p.poll.options
                    .filter((o) => isPlainObject(o) && typeof o.id === 'string' && o.id.trim() && typeof o.text === 'string' && o.text.trim())
                    .slice(0, 4)
                    .map((o) => ({
                        id: o.id.trim().slice(0, 60),
                        text: o.text.trim().slice(0, 80),
                        votes: Number.isFinite(Number(o.votes)) ? Math.max(0, Math.floor(Number(o.votes))) : 0,
                    }))
                : [];
            const validOptIds = new Set(opts.map((o) => o.id));
            cleanPoll = opts.length >= 2
                ? {
                    question: typeof p.poll.question === 'string' && p.poll.question.trim() ? p.poll.question.trim().slice(0, 120) : 'Quick Poll',
                    options: opts,
                    userVoteId: typeof p.poll.userVoteId === 'string' && validOptIds.has(p.poll.userVoteId) ? p.poll.userVoteId : null,
                    votesByUser: cleanEnumMap(p.poll.votesByUser, validOptIds),
                }
                : null;
        } else if (p.poll === null) {
            cleanPoll = null;
        }
        out.push({
            ...p,
            text: typeof p.text === 'string' ? p.text : '',
            image: typeof p.image === 'string' ? p.image : '',
            images: Array.isArray(p.images) ? p.images.filter((x) => typeof x === 'string') : [],
            taggedUserIds: Array.isArray(p.taggedUserIds) ? p.taggedUserIds.filter((x) => typeof x === 'string') : [],
            reactions: cleanReactions,
            userReaction: typeof p.userReaction === 'string' && VALID_REACTIONS.has(p.userReaction) ? p.userReaction : null,
            userReactions: cleanEnumMap(p.userReactions, VALID_REACTIONS),
            ...(cleanPoll !== undefined ? { poll: cleanPoll } : {}),
            shares: Number.isFinite(Number(p.shares)) ? Math.max(0, Math.floor(Number(p.shares))) : 0,
            comments: cleanComments,
        });
    }
    return out;
}

function cleanGamingStreams(rawStreams, fallback) {
    if (!Array.isArray(rawStreams)) return fallback;
    return rawStreams.filter(isPlainObject).map((s) => ({
        ...s,
        title: typeof s.title === 'string' ? s.title : '', game: typeof s.game === 'string' ? s.game : '', streamer: typeof s.streamer === 'string' ? s.streamer : '',
        followedByUser: cleanBoolMap(s.followedByUser),
        chat: Array.isArray(s.chat) ? s.chat.filter(isPlainObject) : [],
    }));
}

function cleanStories(rawStories, fallback) {
    if (!Array.isArray(rawStories)) return fallback;
    return rawStories.filter(isPlainObject).map((st) => ({
        ...st,
        viewedByUser: cleanBoolMap(st.viewedByUser),
        slides: Array.isArray(st.slides) ? st.slides.filter(isPlainObject) : [],
        reactions: Array.isArray(st.reactions) ? st.reactions.filter(isPlainObject) : [],
    }));
}

export function normalizeState(candidate) {
    if (!isPlainObject(candidate) || candidate.schemaVersion !== SCHEMA_VERSION) return null;
    if (!isPlainObject(candidate.users) || typeof candidate.currentUserId !== 'string') return null;
    if (UNSAFE_KEYS.has(candidate.currentUserId)) return null;
    if (!Object.prototype.hasOwnProperty.call(candidate.users, candidate.currentUserId)) return null;
    const activeUser = candidate.users[candidate.currentUserId];
    if (!isPlainObject(activeUser) || typeof activeUser.name !== 'string' || !activeUser.name.trim()) return null;
    if (!Array.isArray(candidate.posts)) return null;

    const cleanUsers = {};
    for (const [uid, u] of Object.entries(candidate.users)) {
        if (UNSAFE_KEYS.has(uid) || !isPlainObject(u) || typeof u.name !== 'string') continue;
        cleanUsers[uid] = { ...u, id: uid, hobbies: Array.isArray(u.hobbies) ? u.hobbies.filter((h) => typeof h === 'string' && h.trim()).slice(0, 8) : undefined };
    }
    if (!Object.prototype.hasOwnProperty.call(cleanUsers, candidate.currentUserId)) return null;

    const defaults = createSeedState();
    const cleanUserIdSet = new Set(Object.keys(cleanUsers));
    const cleanThreads = {};
    if (isPlainObject(candidate.threads)) {
        for (const [tid, th] of Object.entries(candidate.threads)) {
            if (UNSAFE_KEYS.has(tid) || !isPlainObject(th)) continue;
            const unreadByUser = cleanScalarByUser(th.unreadByUser, cleanUserIdSet, (v) => Math.max(0, Math.floor(Number(v) || 0)));
            const mutedByUser = cleanScalarByUser(th.mutedByUser, cleanUserIdSet, Boolean);
            const archivedByUser = cleanScalarByUser(th.archivedByUser, cleanUserIdSet, Boolean);
            cleanThreads[tid] = {
                ...th,
                id: tid,
                name: typeof th.name === 'string' ? th.name : null,
                participants: Array.isArray(th.participants) ? th.participants.filter((p) => typeof p === 'string' && !UNSAFE_KEYS.has(p) && cleanUserIdSet.has(p)) : [],
                seenBy: Array.isArray(th.seenBy) ? th.seenBy.filter((p) => typeof p === 'string' && !UNSAFE_KEYS.has(p) && cleanUserIdSet.has(p)) : [],
                nicknames: cleanEnumMap(th.nicknames, null) || {},
                messages: Array.isArray(th.messages)
                    ? th.messages.filter(isPlainObject).map((m) => ({ ...m, text: typeof m.text === 'string' ? m.text : '', reactions: cleanEnumMap(m.reactions, null) || {} }))
                    : [],
                unread: Number.isFinite(Number(th.unread)) ? Math.max(0, Math.floor(Number(th.unread))) : 0,
                ...(unreadByUser ? { unreadByUser } : { unreadByUser: undefined }),
                ...(mutedByUser ? { mutedByUser } : { mutedByUser: undefined }),
                ...(archivedByUser ? { archivedByUser } : { archivedByUser: undefined }),
            };
        }
    }

    const cleanedFriendships = cleanFriendshipsMap(candidate.friendships, candidate.currentUserId);
    const cleanedFriendshipsByUser = cleanFriendshipsByUser(candidate.friendshipsByUser, cleanUserIdSet);
    const cleanedBlockedByUser = cleanUserIdListMap(candidate.blockedByUser, cleanUserIdSet, true);
    const cleanedSnoozedByUser = cleanUserIdListMap(candidate.snoozedByUser, cleanUserIdSet, true);
    const cleanedHiddenByUser = cleanUserIdListMap(candidate.hiddenByUser, cleanUserIdSet, false);
    const cleanedFollowedByUser = cleanUserIdListMap(candidate.followedCreatorsByUser, cleanUserIdSet, true);
    const cleanedSearchesByUser = cleanUserIdListMap(candidate.recentSearchesByUser, cleanUserIdSet, false);
    const cleanedSavedByUser = cleanObjArrayByUser(candidate.savedByUser, cleanUserIdSet, (it) => typeof it.type === 'string' && typeof it.refId === 'string');
    const cleanedActivityByUser = cleanObjArrayByUser(candidate.activityByUser, cleanUserIdSet);
    const cleanedNotifsByUser = cleanObjArrayByUser(candidate.notificationsByUser, cleanUserIdSet);

    const uid = candidate.currentUserId;
    const activeThreads = Object.keys(cleanThreads).length || isPlainObject(candidate.threads) ? cleanThreads : defaults.threads;
    const activeBlocked = cleanStringArray(candidate.blockedUserIds, []);
    const hasBlockedMap = cleanedBlockedByUser && Object.prototype.hasOwnProperty.call(cleanedBlockedByUser, uid);
    const blockedSet = new Set(hasBlockedMap ? cleanedBlockedByUser[uid] : activeBlocked);
    const isAllowedDockThread = (tid) => {
        const th = Object.prototype.hasOwnProperty.call(activeThreads, tid) ? activeThreads[tid] : null;
        const archived = th?.archivedByUser && Object.prototype.hasOwnProperty.call(th.archivedByUser, uid) ? th.archivedByUser[uid] : Boolean(th?.archived);
        if (!th || archived || !(th.participants || []).includes(uid)) return false;
        const peer = !th.isGroup ? (th.participants || []).find((p) => p !== uid) : null;
        return !(peer && blockedSet.has(peer));
    };
    const normOpenChats = [...new Set(cleanStringArray(candidate.openChats, []).filter(isAllowedDockThread))].slice(-3);
    const normMinChats = [...new Set(cleanStringArray(candidate.minimizedChats, []).filter((id) => !normOpenChats.includes(id) && isAllowedDockThread(id)))];

    return {
        ...defaults,
        schemaVersion: SCHEMA_VERSION,
        authenticated: typeof candidate.authenticated === 'boolean' ? candidate.authenticated : defaults.authenticated,
        currentUserId: candidate.currentUserId,
        users: cleanUsers,
        posts: cleanPosts(candidate.posts, defaults.posts),
        theme: candidate.theme === 'dark' ? 'dark' : 'light',
        locale: isValidLocale(candidate.locale) ? candidate.locale : 'en',
        hiddenPostIds: cleanStringArray(candidate.hiddenPostIds, defaults.hiddenPostIds),
        openChats: normOpenChats,
        minimizedChats: normMinChats,
        friendships: cleanedFriendships || defaults.friendships,
        ...(cleanedFriendshipsByUser ? { friendshipsByUser: cleanedFriendshipsByUser } : { friendshipsByUser: undefined }),
        stories: cleanStories(candidate.stories, defaults.stories),
        savedItems: cleanObjectArray(candidate.savedItems, defaults.savedItems),
        ...(cleanedSavedByUser ? { savedByUser: cleanedSavedByUser } : { savedByUser: undefined }),
        groups: cleanObjectArray(candidate.groups, defaults.groups).map((g) => ({ ...g, name: typeof g.name === 'string' ? g.name : '', joinedByUser: cleanBoolMap(g.joinedByUser) })),
        videos: cleanObjectArray(candidate.videos, defaults.videos).map((v) => ({ ...v, title: typeof v.title === 'string' ? v.title : '', likes: Math.max(0, Math.floor(Number(v.likes) || 0)), likedByUsers: cleanBoolMap(v.likedByUsers), comments: Array.isArray(v.comments) ? v.comments.filter(isPlainObject) : [], captions: Array.isArray(v.captions) ? v.captions.filter(isPlainObject) : [], palette: Array.isArray(v.palette) && v.palette.length >= 3 ? v.palette.slice(0, 3).map(String) : undefined })),
        notifications: cleanObjectArray(candidate.notifications, defaults.notifications),
        ...(cleanedNotifsByUser ? { notificationsByUser: cleanedNotifsByUser } : { notificationsByUser: undefined }),
        sponsored: cleanObjectArray(candidate.sponsored, defaults.sponsored),
        birthdays: cleanStringArray(candidate.birthdays, defaults.birthdays),
        marketplace: cleanObjectArray(candidate.marketplace, defaults.marketplace).map((m) => ({ ...m, title: typeof m.title === 'string' ? m.title : '' })),
        gamingStreams: cleanGamingStreams(candidate.gamingStreams, defaults.gamingStreams),
        threads: activeThreads,
        events: cleanObjectArray(candidate.events, defaults.events).map((e) => ({ ...e, title: typeof e.title === 'string' ? e.title : '', rsvpsByUser: cleanEnumMap(e.rsvpsByUser, VALID_RSVP) })),
        memories: cleanObjectArray(candidate.memories, defaults.memories),
        pages: cleanObjectArray(candidate.pages, defaults.pages).map((p) => ({ ...p, followedByUser: cleanBoolMap(p.followedByUser) })),
        settings: cleanSettings(candidate.settings, defaults.settings),
        recentSearches: cleanStringArray(candidate.recentSearches, defaults.recentSearches),
        ...(cleanedSearchesByUser ? { recentSearchesByUser: cleanedSearchesByUser } : { recentSearchesByUser: undefined }),
        followedCreatorIds: cleanStringArray(candidate.followedCreatorIds, defaults.followedCreatorIds),
        ...(cleanedFollowedByUser ? { followedCreatorsByUser: cleanedFollowedByUser } : { followedCreatorsByUser: undefined }),
        snoozedAuthorIds: cleanStringArray(candidate.snoozedAuthorIds, []),
        blockedUserIds: activeBlocked,
        ...(cleanedBlockedByUser ? { blockedByUser: cleanedBlockedByUser } : { blockedByUser: undefined }),
        ...(cleanedSnoozedByUser ? { snoozedByUser: cleanedSnoozedByUser } : { snoozedByUser: undefined }),
        ...(cleanedHiddenByUser ? { hiddenByUser: cleanedHiddenByUser } : { hiddenByUser: undefined }),
        activityLog: cleanObjectArray(candidate.activityLog, defaults.activityLog),
        ...(cleanedActivityByUser ? { activityByUser: cleanedActivityByUser } : { activityByUser: undefined }),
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
            if (msg?.offer && !isPlainObject(msg.offer)) {
                msg.offer = null;
            } else if (isPlainObject(msg?.offer)) {
                const o = msg.offer;
                const parts = Array.isArray(thread.participants) ? thread.participants : [];
                const hasSeller = typeof o.sellerId === 'string' && Object.prototype.hasOwnProperty.call(data.users || {}, o.sellerId);
                const hasBuyer = typeof o.buyerId === 'string' && Object.prototype.hasOwnProperty.call(data.users || {}, o.buyerId);
                if (thread.isGroup || !hasSeller || !hasBuyer || o.sellerId === o.buyerId || !parts.includes(o.sellerId) || !parts.includes(o.buyerId)) {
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
            } else if (slide && slide.stickers !== undefined) slide.stickers = [];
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
    if (isPlainObject(data.notificationsByUser)) {
        for (const list of Object.values(data.notificationsByUser)) {
            if (!Array.isArray(list)) continue;
            for (const notif of list) {
                if (!isPlainObject(notif)) continue;
                if (typeof notif.route !== 'string' || !notif.route.startsWith('#/')) notif.route = '#/feed';
            }
        }
    }
    return data;
}
