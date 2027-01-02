/**
 * Centralized reactive store with defensive localStorage persistence, IndexedDB media offload,
 * deep schema normalization, rollback-safe commits, quota retry, and live cross-tab sync.
 * Safe under Node (never triggers Node 26 ExperimentalWarning on globalThis.localStorage).
 */

import { createSeedState, SCHEMA_VERSION } from '../data/seed.js';
import { isValidLocale } from '../utils/i18n.js';
import { clearAllMedia, exportHydrateMedia, importOffloadMedia, preloadMediaCache, pruneMemoryCache, pruneUnusedMedia, releaseProtectedMediaRefs } from '../utils/mediaStore.js';
import { normalizeState, sanitizeImportedUrls, savePersonaSnapshot, syncCurrentPersonaSnapshots, syncPersonaFields } from './storeNormalize.js';
import { createSocialActions } from './socialActions.js';
import { createPlatformActions } from './platformActions.js';
import { createMessengerActions } from './messengerActions.js';
import { createCommunityActions } from './communityActions.js';

export const STORAGE_KEY = 'fb_clone_state_v1';
export const COMPOSER_DRAFT_KEY = 'fb_clone_composer_draft_v1';

function resolveDefaultStorage() {
    if (typeof window === 'undefined') return null;
    try {
        return window.localStorage || null;
    } catch {
        return null;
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
            if (!normalized) return createSeedState();
            const clean = sanitizeImportedUrls(normalized);
            syncPersonaFields(clean);
            return clean;
        } catch {
            return createSeedState();
        }
    }

    function clearDraftStorage() {
        try { backend?.removeItem?.(COMPOSER_DRAFT_KEY); } catch {}
    }

    function persist(serialized = null) {
        const nextJson = serialized ?? JSON.stringify(state);
        if (nextJson === lastSerialized && serialized !== null) return false;
        if (!backend) {
            lastSerialized = nextJson;
            return true;
        }
        try {
            backend.setItem(STORAGE_KEY, nextJson);
            lastSerialized = nextJson;
            quotaNotified = false;
        } catch {
            // Trim activity logs & oversized inline audio payloads and retry once
            if (Array.isArray(state.activityLog) && state.activityLog.length > 10) {
                state.activityLog.length = 10;
            }
            if (state.activityByUser && typeof state.activityByUser === 'object') {
                for (const list of Object.values(state.activityByUser)) {
                    if (Array.isArray(list) && list.length > 10) list.length = 10;
                }
            }
            for (const th of Object.values(state.threads || {})) {
                for (const m of th?.messages || []) {
                    if (m?.voice?.audioUrl && m.voice.audioUrl.startsWith('data:')) {
                        delete m.voice.audioUrl;
                    }
                }
            }
            const trimmedJson = JSON.stringify(state);
            try {
                backend.setItem(STORAGE_KEY, trimmedJson);
                lastSerialized = trimmedJson;
                quotaNotified = false;
            } catch {
                lastSerialized = trimmedJson;
                if (!quotaNotified) {
                    quotaNotified = true;
                    for (const fn of quotaListeners) fn();
                }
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
            syncCurrentPersonaSnapshots(state);
        } catch (err) {
            state = JSON.parse(backup);
            throw err;
        }
        const nextJson = JSON.stringify(state);
        if (nextJson === backup) return;
        persist(nextJson);
        notify();
    }

    let onStorageEvent = null;
    if (typeof window !== 'undefined' && storage === null) {
        onStorageEvent = (event) => {
            if (event.key !== STORAGE_KEY || !event.newValue) return;
            try {
                const next = normalizeState(JSON.parse(event.newValue));
                if (next) {
                    resetGeneration += 1;
                    activeMessengerThreadId = null;
                    state = sanitizeImportedUrls(next);
                    syncPersonaFields(state);
                    lastSerialized = JSON.stringify(state);
                    pruneMemoryCache(state);
                    preloadMediaCache(state).catch(() => {}).then(() => notify());
                }
            } catch {
                // Ignore corrupt external writes.
            }
        };
        window.addEventListener('storage', onStorageEvent);
    }

    const getState = () => state;
    const meta = {
        getActiveMessengerThreadId: () => activeMessengerThreadId,
        getResetGeneration: () => resetGeneration,
    };

    function applyImportedNormalized(normalized, { awaitPreload = false, releaseRefs = null } = {}) {
        delete normalized.exportedAt;
        resetGeneration += 1;
        const appliedGen = resetGeneration;
        activeMessengerThreadId = null;
        clearDraftStorage();
        state = sanitizeImportedUrls(normalized);
        syncPersonaFields(state);
        persist();
        if (releaseRefs) releaseProtectedMediaRefs(releaseRefs);
        pruneMemoryCache(state);
        pruneUnusedMedia(state).catch(() => {});
        const preloadPromise = preloadMediaCache(state);
        if (awaitPreload) {
            return preloadPromise.catch(() => {}).then(() => { if (resetGeneration === appliedGen) notify(); });
        }
        preloadPromise.catch(() => {}).then(() => { if (resetGeneration === appliedGen) notify(); });
        return undefined;
    }

    return {
        getState,
        destroy() {
            if (onStorageEvent && typeof window !== 'undefined') {
                window.removeEventListener('storage', onStorageEvent);
                onStorageEvent = null;
            }
            listeners.clear();
            quotaListeners.clear();
        },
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
            activeMessengerThreadId = null;
            clearDraftStorage();
            clearAllMedia().catch(() => {});
            state = createSeedState();
            persist();
            notify();
        },
        switchUser(userId) {
            if (!Object.prototype.hasOwnProperty.call(state.users, userId) || userId === state.currentUserId) {
                return { ok: false };
            }
            resetGeneration += 1;
            activeMessengerThreadId = null;
            commit((s) => {
                savePersonaSnapshot(s, s.currentUserId);
                s.currentUserId = userId;
                s.openChats = [];
                s.minimizedChats = [];
                syncPersonaFields(s, { switched: true });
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
        async exportStateAsync() {
            const clone = JSON.parse(JSON.stringify(state));
            await exportHydrateMedia(clone);
            clone.exportedAt = new Date().toISOString();
            return JSON.stringify(clone, null, 2);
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
            applyImportedNormalized(normalized);
            return { ok: true };
        },
        async importStateAsync(rawJson) {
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
            const createdRefs = new Set();
            const startGen = resetGeneration;
            try {
                await importOffloadMedia(normalized, createdRefs);
                if (resetGeneration !== startGen) {
                    releaseProtectedMediaRefs(createdRefs);
                    pruneUnusedMedia(state).catch(() => {});
                    return { ok: false, error: 'Import cancelled by a newer state change.' };
                }
                await applyImportedNormalized(normalized, { awaitPreload: true, releaseRefs: createdRefs });
                return { ok: true };
            } finally {
                releaseProtectedMediaRefs(createdRefs);
            }
        },
        ...createSocialActions(getState, commit),
        ...createPlatformActions(getState, commit, { clearDraftStorage }),
        ...createMessengerActions(getState, commit, meta),
        ...createCommunityActions(getState, commit),
    };
}

export const store = createStore();
