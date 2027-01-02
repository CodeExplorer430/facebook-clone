/**
 * Defensive state normalization and 12-collection URL/sticker sanitization for store.js.
 * Persona snapshot & synchronization live in storePersona.js.
 */

import { createSeedState, SCHEMA_VERSION } from '../data/seed.js';
import { isValidLocale } from '../utils/i18n.js';
import { cleanFriendshipsMap, savePersonaSnapshot, syncCurrentPersonaSnapshots, syncPersonaFields } from './storePersona.js';
import { sanitizeImportedUrls } from './storeSanitize.js';

export { savePersonaSnapshot, syncCurrentPersonaSnapshots, syncPersonaFields, sanitizeImportedUrls };

const UNSAFE_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const ALLOWED_SETTINGS_KEYS = new Set([
    'defaultPrivacy',
    'showActiveStatus',
    'compactMode',
    'reducedMotion',
    'emailNotifications',
]);
const HEX_COLOR_RE = /^#[0-9a-f]{3,8}$/i;
const VALID_REACTIONS = new Set(['like', 'love', 'care', 'haha', 'wow', 'sad', 'angry']);
const VALID_RSVP = new Set(['going', 'interested', 'none']);

function cleanPalette(raw) {
    if (!Array.isArray(raw) || raw.length < 3) return undefined;
    const trio = raw.slice(0, 3);
    if (!trio.every((c) => typeof c === 'string' && HEX_COLOR_RE.test(c.trim()))) return undefined;
    return trio.map((c) => c.trim());
}

function safeUserId(id, userIdSet, fallback) {
    return typeof id === 'string' && userIdSet.has(id) ? id : fallback;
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

function cleanPosts(rawPosts, fallback, userIdSet, fallbackUid) {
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
                authorId: safeUserId(c.authorId, userIdSet, fallbackUid),
                likes: Number.isFinite(Number(c.likes)) ? Math.max(0, Math.floor(Number(c.likes))) : 0,
                likedByUsers: cleanBoolMap(c.likedByUsers),
                replies: Array.isArray(c.replies)
                    ? c.replies.filter(isPlainObject).map((r) => ({
                        ...r,
                        authorId: safeUserId(r.authorId, userIdSet, fallbackUid),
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
            authorId: safeUserId(p.authorId, userIdSet, fallbackUid),
            text: typeof p.text === 'string' ? p.text : '',
            image: typeof p.image === 'string' ? p.image : '',
            images: Array.isArray(p.images) ? p.images.filter((x) => typeof x === 'string') : [],
            taggedUserIds: Array.isArray(p.taggedUserIds) ? p.taggedUserIds.filter((x) => typeof x === 'string' && userIdSet.has(x)) : [],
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

function cleanGamingStreams(rawStreams, fallback, userIdSet) {
    if (!Array.isArray(rawStreams)) return fallback;
    return rawStreams.filter(isPlainObject).map((s) => ({
        ...s,
        hostUserId: s.hostUserId !== undefined ? safeUserId(s.hostUserId, userIdSet, undefined) : undefined,
        title: typeof s.title === 'string' ? s.title : '', game: typeof s.game === 'string' ? s.game : '', streamer: typeof s.streamer === 'string' ? s.streamer : '',
        palette: cleanPalette(s.palette),
        followedByUser: cleanBoolMap(s.followedByUser),
        chat: Array.isArray(s.chat) ? s.chat.filter(isPlainObject) : [],
    }));
}

function cleanStories(rawStories, fallback, userIdSet, fallbackUid) {
    if (!Array.isArray(rawStories)) return fallback;
    return rawStories.filter(isPlainObject).map((st) => ({
        ...st,
        authorId: safeUserId(st.authorId, userIdSet, fallbackUid),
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

    const cleanUsers = Object.create(null);
    for (const [uid, u] of Object.entries(candidate.users)) {
        if (UNSAFE_KEYS.has(uid) || !isPlainObject(u) || typeof u.name !== 'string') continue;
        cleanUsers[uid] = { ...u, id: uid, hobbies: Array.isArray(u.hobbies) ? u.hobbies.filter((h) => typeof h === 'string' && h.trim()).slice(0, 8) : undefined };
    }
    if (!Object.prototype.hasOwnProperty.call(cleanUsers, candidate.currentUserId)) return null;

    const defaults = createSeedState();
    const cleanUserIdSet = new Set(Object.keys(cleanUsers));
    const uid = candidate.currentUserId;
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
                    ? th.messages.filter(isPlainObject).map((m) => ({ ...m, from: safeUserId(m.from, cleanUserIdSet, uid), text: typeof m.text === 'string' ? m.text : '', reactions: cleanEnumMap(m.reactions, null) || {} }))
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
        posts: cleanPosts(candidate.posts, defaults.posts, cleanUserIdSet, uid),
        theme: candidate.theme === 'dark' ? 'dark' : 'light',
        locale: isValidLocale(candidate.locale) ? candidate.locale : 'en',
        hiddenPostIds: cleanStringArray(candidate.hiddenPostIds, defaults.hiddenPostIds),
        openChats: normOpenChats,
        minimizedChats: normMinChats,
        friendships: cleanedFriendships || defaults.friendships,
        ...(cleanedFriendshipsByUser ? { friendshipsByUser: cleanedFriendshipsByUser } : { friendshipsByUser: undefined }),
        stories: cleanStories(candidate.stories, defaults.stories, cleanUserIdSet, uid),
        savedItems: cleanObjectArray(candidate.savedItems, defaults.savedItems),
        ...(cleanedSavedByUser ? { savedByUser: cleanedSavedByUser } : { savedByUser: undefined }),
        groups: cleanObjectArray(candidate.groups, defaults.groups).map((g) => ({ ...g, name: typeof g.name === 'string' ? g.name : '', ownerId: g.ownerId !== undefined ? safeUserId(g.ownerId, cleanUserIdSet, undefined) : undefined, joinedByUser: cleanBoolMap(g.joinedByUser) })),
        videos: cleanObjectArray(candidate.videos, defaults.videos).map((v) => ({ ...v, authorId: safeUserId(v.authorId, cleanUserIdSet, uid), title: typeof v.title === 'string' ? v.title : '', likes: Math.max(0, Math.floor(Number(v.likes) || 0)), likedByUsers: cleanBoolMap(v.likedByUsers), comments: Array.isArray(v.comments) ? v.comments.filter(isPlainObject) : [], captions: Array.isArray(v.captions) ? v.captions.filter(isPlainObject) : [], palette: cleanPalette(v.palette) })),
        notifications: cleanObjectArray(candidate.notifications, defaults.notifications).map((n) => ({ ...n, actorId: n.actorId !== undefined ? safeUserId(n.actorId, cleanUserIdSet, uid) : undefined })),
        ...(cleanedNotifsByUser ? { notificationsByUser: cleanedNotifsByUser } : { notificationsByUser: undefined }),
        sponsored: cleanObjectArray(candidate.sponsored, defaults.sponsored),
        birthdays: cleanStringArray(candidate.birthdays, defaults.birthdays).filter((id) => cleanUserIdSet.has(id)),
        marketplace: cleanObjectArray(candidate.marketplace, defaults.marketplace).map((m) => ({ ...m, sellerId: safeUserId(m.sellerId, cleanUserIdSet, uid), title: typeof m.title === 'string' ? m.title : '' })),
        gamingStreams: cleanGamingStreams(candidate.gamingStreams, defaults.gamingStreams, cleanUserIdSet),
        threads: activeThreads,
        events: cleanObjectArray(candidate.events, defaults.events).map((e) => ({ ...e, hostId: e.hostId !== undefined ? safeUserId(e.hostId, cleanUserIdSet, uid) : undefined, title: typeof e.title === 'string' ? e.title : '', rsvpsByUser: cleanEnumMap(e.rsvpsByUser, VALID_RSVP) })),
        memories: cleanObjectArray(candidate.memories, defaults.memories),
        pages: cleanObjectArray(candidate.pages, defaults.pages).map((p) => ({ ...p, ownerId: p.ownerId !== undefined ? safeUserId(p.ownerId, cleanUserIdSet, undefined) : undefined, followedByUser: cleanBoolMap(p.followedByUser) })),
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
