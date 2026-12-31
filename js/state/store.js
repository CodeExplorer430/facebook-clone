/**
 * Centralized reactive store with defensive localStorage persistence, deep schema normalization,
 * rollback-safe commits, quota warning callbacks, and live cross-tab sync.
 * Safe under Node (never triggers Node 26 ExperimentalWarning on globalThis.localStorage).
 */

import { createSeedState, SCHEMA_VERSION } from '../data/seed.js';
import { isSafeImageUrl, isSafeAudioUrl } from '../utils/dom.js';
import { isValidLocale } from '../utils/i18n.js';
import { createSocialActions } from './socialActions.js';
import { createPlatformActions } from './platformActions.js';
import { createMessengerActions } from './messengerActions.js';
import { createCommunityActions } from './communityActions.js';

export const STORAGE_KEY = 'fb_clone_state_v1';

function resolveDefaultStorage() {
    if (typeof window === 'undefined') return null;
    try {
        return window.localStorage || null;
    } catch {
        return null;
    }
}

function normalizeState(candidate) {
    if (!candidate || typeof candidate !== 'object' || candidate.schemaVersion !== SCHEMA_VERSION) {
        return null;
    }
    if (!candidate.users || typeof candidate.users !== 'object'
        || !Object.prototype.hasOwnProperty.call(candidate.users, candidate.currentUserId)) {
        return null;
    }
    if (!Array.isArray(candidate.posts)) return null;

    const defaults = createSeedState();
    return {
        ...defaults,
        ...candidate,
        theme: candidate.theme === 'dark' ? 'dark' : 'light',
        locale: isValidLocale(candidate.locale) ? candidate.locale : 'en',
        hiddenPostIds: Array.isArray(candidate.hiddenPostIds) ? candidate.hiddenPostIds : defaults.hiddenPostIds,
        openChats: Array.isArray(candidate.openChats) ? candidate.openChats : [],
        minimizedChats: Array.isArray(candidate.minimizedChats) ? candidate.minimizedChats : [],
        friendships: candidate.friendships && typeof candidate.friendships === 'object' ? candidate.friendships : defaults.friendships,
        stories: Array.isArray(candidate.stories) ? candidate.stories : defaults.stories,
        savedItems: Array.isArray(candidate.savedItems) ? candidate.savedItems : defaults.savedItems,
        groups: Array.isArray(candidate.groups) ? candidate.groups : defaults.groups,
        videos: Array.isArray(candidate.videos) ? candidate.videos : defaults.videos,
        notifications: Array.isArray(candidate.notifications) ? candidate.notifications : defaults.notifications,
        sponsored: Array.isArray(candidate.sponsored) ? candidate.sponsored : defaults.sponsored,
        birthdays: Array.isArray(candidate.birthdays) ? candidate.birthdays : defaults.birthdays,
        marketplace: Array.isArray(candidate.marketplace) ? candidate.marketplace : defaults.marketplace,
        gamingStreams: Array.isArray(candidate.gamingStreams) ? candidate.gamingStreams : defaults.gamingStreams,
        threads: candidate.threads && typeof candidate.threads === 'object' ? candidate.threads : defaults.threads,
        events: Array.isArray(candidate.events) ? candidate.events : defaults.events,
        memories: Array.isArray(candidate.memories) ? candidate.memories : defaults.memories,
        pages: Array.isArray(candidate.pages) ? candidate.pages : defaults.pages,
        settings: { ...defaults.settings, ...(candidate.settings && typeof candidate.settings === 'object' ? candidate.settings : {}) },
        recentSearches: Array.isArray(candidate.recentSearches) ? candidate.recentSearches : defaults.recentSearches,
        followedCreatorIds: Array.isArray(candidate.followedCreatorIds) ? candidate.followedCreatorIds : defaults.followedCreatorIds,
        snoozedAuthorIds: Array.isArray(candidate.snoozedAuthorIds) ? candidate.snoozedAuthorIds : [],
        blockedUserIds: Array.isArray(candidate.blockedUserIds) ? candidate.blockedUserIds : [],
        activityLog: Array.isArray(candidate.activityLog) ? candidate.activityLog : defaults.activityLog,
    };
}

function clampNum(val, min, max, fallback) {
    const n = Number(val);
    return Number.isFinite(n) ? Math.max(min, Math.min(max, Math.round(n))) : fallback;
}

function sanitizeUrlList(items, field, fallback) {
    for (const item of items || []) {
        if (!item || typeof item !== 'object') continue;
        if (item[field] && !isSafeImageUrl(item[field])) item[field] = fallback;
    }
}

function sanitizeImportedUrls(data) {
    for (const user of Object.values(data.users || {})) {
        if (!user || typeof user !== 'object') continue;
        if (user.avatar && !isSafeImageUrl(user.avatar)) user.avatar = './images/avatars/user1.jpg';
        if (user.cover && !isSafeImageUrl(user.cover)) user.cover = './images/stories/story2.jpg';
    }
    for (const post of data.posts || []) {
        if (!post || typeof post !== 'object') continue;
        if (post.image && !isSafeImageUrl(post.image)) post.image = '';
        if (Array.isArray(post.images)) post.images = post.images.filter(isSafeImageUrl).slice(0, 4);
    }
    for (const thread of Object.values(data.threads || {})) {
        for (const msg of thread?.messages || []) {
            if (msg?.image && !isSafeImageUrl(msg.image)) msg.image = '';
            if (msg?.voice?.audioUrl && !isSafeAudioUrl(msg.voice.audioUrl)) delete msg.voice.audioUrl;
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
        if (!notif || typeof notif !== 'object') continue;
        if (typeof notif.route !== 'string' || !notif.route.startsWith('#/')) notif.route = '#/feed';
    }
    return data;
}

function syncPersonaFields(s) {
    const uid = s.currentUserId;
    for (const post of s.posts || []) {
        if (post.userReactions && typeof post.userReactions === 'object') {
            post.userReaction = post.userReactions[uid] || null;
        }
        if (post.poll?.votesByUser && typeof post.poll.votesByUser === 'object') {
            post.poll.userVoteId = post.poll.votesByUser[uid] || null;
        }
        for (const c of post.comments || []) {
            if (c.likedByUsers && typeof c.likedByUsers === 'object') c.likedByMe = Boolean(c.likedByUsers[uid]);
            for (const r of c.replies || []) {
                if (r.likedByUsers && typeof r.likedByUsers === 'object') r.likedByMe = Boolean(r.likedByUsers[uid]);
            }
        }
    }
    for (const vid of s.videos || []) {
        if (vid.likedByUsers && typeof vid.likedByUsers === 'object') vid.likedByMe = Boolean(vid.likedByUsers[uid]);
    }
    for (const ev of s.events || []) {
        if (ev.rsvpsByUser && typeof ev.rsvpsByUser === 'object') ev.rsvp = ev.rsvpsByUser[uid] || 'none';
    }
    if (s.blockedByUser && typeof s.blockedByUser === 'object') {
        s.blockedUserIds = Array.isArray(s.blockedByUser[uid]) ? s.blockedByUser[uid].filter((id) => id !== uid) : [];
    } else if (Array.isArray(s.blockedUserIds)) {
        s.blockedUserIds = s.blockedUserIds.filter((id) => id !== uid);
    }
    if (s.snoozedByUser && typeof s.snoozedByUser === 'object') {
        s.snoozedAuthorIds = Array.isArray(s.snoozedByUser[uid]) ? s.snoozedByUser[uid].filter((id) => id !== uid) : [];
    } else if (Array.isArray(s.snoozedAuthorIds)) {
        s.snoozedAuthorIds = s.snoozedAuthorIds.filter((id) => id !== uid);
    }
}

export function createStore(storage = null) {
    const backend = storage !== null ? storage : resolveDefaultStorage();
    let state = loadInitial();
    let lastSerialized = JSON.stringify(state);
    let activeMessengerThreadId = null;
    let resetGeneration = 0;
    let quotaNotified = false;
    const listeners = new Set();
    const quotaListeners = new Set();

    function loadInitial() {
        if (!backend) return createSeedState();
        try {
            const raw = backend.getItem(STORAGE_KEY);
            if (!raw) return createSeedState();
            const parsed = JSON.parse(raw);
            const normalized = normalizeState(parsed);
            return normalized ? sanitizeImportedUrls(normalized) : createSeedState();
        } catch {
            return createSeedState();
        }
    }

    function persist(serialized = null) {
        const nextJson = serialized ?? JSON.stringify(state);
        if (nextJson === lastSerialized && serialized !== null) return false;
        lastSerialized = nextJson;
        if (!backend) return true;
        try {
            backend.setItem(STORAGE_KEY, nextJson);
            quotaNotified = false;
        } catch {
            // Trim large audio payloads or oldest activity logs as graceful quota recovery
            if (Array.isArray(state.activityLog) && state.activityLog.length > 10) {
                state.activityLog.length = 10;
            }
            if (!quotaNotified) {
                quotaNotified = true;
                for (const fn of quotaListeners) fn();
            }
        }
        return true;
    }

    function notify() {
        for (const fn of listeners) fn(state);
    }

    function commit(mutator) {
        const backup = lastSerialized;
        try {
            mutator(state);
        } catch (err) {
            state = JSON.parse(backup);
            throw err;
        }
        const nextJson = JSON.stringify(state);
        if (nextJson === backup) return;
        persist(nextJson);
        notify();
    }

    if (typeof window !== 'undefined' && storage === null) {
        window.addEventListener('storage', (event) => {
            if (event.key !== STORAGE_KEY || !event.newValue) return;
            try {
                const next = normalizeState(JSON.parse(event.newValue));
                if (next) {
                    resetGeneration += 1;
                    state = sanitizeImportedUrls(next);
                    syncPersonaFields(state);
                    lastSerialized = JSON.stringify(state);
                    notify();
                }
            } catch {
                // Ignore corrupt external writes.
            }
        });
    }

    const getState = () => state;
    const meta = {
        getActiveMessengerThreadId: () => activeMessengerThreadId,
        getResetGeneration: () => resetGeneration,
    };

    return {
        getState,
        setActiveMessengerThread(threadId) {
            activeMessengerThreadId = threadId || null;
        },
        getResetGeneration: () => resetGeneration,
        subscribe(listener) {
            listeners.add(listener);
            return () => listeners.delete(listener);
        },
        onQuotaError(listener) {
            quotaListeners.add(listener);
            return () => quotaListeners.delete(listener);
        },
        resetDemoData() {
            resetGeneration += 1;
            state = createSeedState();
            persist();
            notify();
        },
        switchUser(userId) {
            if (!Object.prototype.hasOwnProperty.call(state.users, userId) || userId === state.currentUserId) {
                return { ok: false };
            }
            resetGeneration += 1;
            commit((s) => {
                const prevUid = s.currentUserId;
                if (!s.blockedByUser) s.blockedByUser = {};
                if (!s.snoozedByUser) s.snoozedByUser = {};
                s.blockedByUser[prevUid] = [...(s.blockedUserIds || [])];
                s.snoozedByUser[prevUid] = [...(s.snoozedAuthorIds || [])];
                for (const post of s.posts || []) {
                    if (!post.userReactions) post.userReactions = {};
                    if (post.userReaction) post.userReactions[prevUid] = post.userReaction;
                    else delete post.userReactions[prevUid];
                    if (post.poll) {
                        if (!post.poll.votesByUser) post.poll.votesByUser = {};
                        if (post.poll.userVoteId) post.poll.votesByUser[prevUid] = post.poll.userVoteId;
                        else delete post.poll.votesByUser[prevUid];
                    }
                    for (const c of post.comments || []) {
                        if (!c.likedByUsers) c.likedByUsers = {};
                        if (c.likedByMe) c.likedByUsers[prevUid] = true;
                        else delete c.likedByUsers[prevUid];
                        for (const r of c.replies || []) {
                            if (!r.likedByUsers) r.likedByUsers = {};
                            if (r.likedByMe) r.likedByUsers[prevUid] = true;
                            else delete r.likedByUsers[prevUid];
                        }
                    }
                }
                for (const vid of s.videos || []) {
                    if (!vid.likedByUsers) vid.likedByUsers = {};
                    if (vid.likedByMe) vid.likedByUsers[prevUid] = true;
                    else delete vid.likedByUsers[prevUid];
                }
                for (const ev of s.events || []) {
                    if (!ev.rsvpsByUser) ev.rsvpsByUser = {};
                    if (ev.rsvp && ev.rsvp !== 'none') ev.rsvpsByUser[prevUid] = ev.rsvp;
                    else delete ev.rsvpsByUser[prevUid];
                }
                s.currentUserId = userId;
                s.openChats = [];
                s.minimizedChats = [];
                syncPersonaFields(s);
            });
            return { ok: true, user: state.users[userId] };
        },
        setLocale(locale) {
            if (!isValidLocale(locale) || state.locale === locale) return { ok: false };
            commit((s) => {
                s.locale = locale;
            });
            return { ok: true, locale };
        },
        exportState() {
            return JSON.stringify({ ...state, exportedAt: new Date().toISOString() }, null, 2);
        },
        importState(rawJson) {
            if (typeof rawJson !== 'string' || !rawJson.trim()) {
                return { ok: false, error: 'Backup file is empty.' };
            }
            let parsed;
            try {
                parsed = JSON.parse(rawJson);
            } catch {
                return { ok: false, error: 'Invalid JSON file. Choose a valid backup exported from this app.' };
            }
            const normalized = normalizeState(parsed);
            if (!normalized) {
                return { ok: false, error: `Incompatible or corrupt backup (expected schema v${SCHEMA_VERSION}).` };
            }
            delete normalized.exportedAt;
            resetGeneration += 1;
            state = sanitizeImportedUrls(normalized);
            persist();
            notify();
            return { ok: true };
        },
        ...createSocialActions(getState, commit),
        ...createPlatformActions(getState, commit),
        ...createMessengerActions(getState, commit, meta),
        ...createCommunityActions(getState, commit),
    };
}

export const store = createStore();
