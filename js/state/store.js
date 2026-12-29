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
    if (!candidate.users || typeof candidate.users !== 'object' || !candidate.users[candidate.currentUserId]) {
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
    return data;
}

export function createStore(storage = null) {
    const backend = storage !== null ? storage : resolveDefaultStorage();
    let state = loadInitial();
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
            return normalizeState(parsed) || createSeedState();
        } catch {
            return createSeedState();
        }
    }

    function persist() {
        if (!backend) return;
        try {
            backend.setItem(STORAGE_KEY, JSON.stringify(state));
            quotaNotified = false;
        } catch {
            if (!quotaNotified) {
                quotaNotified = true;
                for (const fn of quotaListeners) fn();
            }
        }
    }

    function notify() {
        for (const fn of listeners) fn(state);
    }

    function commit(mutator) {
        const backup = JSON.stringify(state);
        try {
            mutator(state);
        } catch (err) {
            state = JSON.parse(backup);
            throw err;
        }
        persist();
        notify();
    }

    if (typeof window !== 'undefined' && storage === null) {
        window.addEventListener('storage', (event) => {
            if (event.key !== STORAGE_KEY || !event.newValue) return;
            try {
                const next = normalizeState(JSON.parse(event.newValue));
                if (next) {
                    state = next;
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
            if (!state.users[userId] || userId === state.currentUserId) return { ok: false };
            resetGeneration += 1;
            commit((s) => {
                s.currentUserId = userId;
                s.openChats = [];
                s.minimizedChats = [];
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
