/**
 * Centralized reactive store with defensive browser localStorage persistence.
 * Safe under Node (never triggers Node 26 ExperimentalWarning on globalThis.localStorage).
 */

import { createSeedState, SCHEMA_VERSION } from '../data/seed.js';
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

function isValidState(candidate) {
    return Boolean(
        candidate &&
        typeof candidate === 'object' &&
        candidate.schemaVersion === SCHEMA_VERSION &&
        candidate.users &&
        typeof candidate.users === 'object' &&
        Array.isArray(candidate.posts) &&
        candidate.users[candidate.currentUserId]
    );
}

export function createStore(storage = null) {
    const backend = storage !== null ? storage : resolveDefaultStorage();
    let state = loadInitial();
    const listeners = new Set();

    function loadInitial() {
        if (!backend) return createSeedState();
        try {
            const raw = backend.getItem(STORAGE_KEY);
            if (!raw) return createSeedState();
            const parsed = JSON.parse(raw);
            return isValidState(parsed) ? parsed : createSeedState();
        } catch {
            return createSeedState();
        }
    }

    function persist() {
        if (!backend) return;
        try {
            backend.setItem(STORAGE_KEY, JSON.stringify(state));
        } catch {
            // Quota exceeded or restricted storage: continue in memory safely.
        }
    }

    function commit(mutator) {
        mutator(state);
        persist();
        for (const fn of listeners) fn(state);
    }

    const getState = () => state;

    return {
        getState,
        subscribe(listener) {
            listeners.add(listener);
            return () => listeners.delete(listener);
        },
        resetDemoData() {
            state = createSeedState();
            persist();
            for (const fn of listeners) fn(state);
        },
        ...createSocialActions(getState, commit),
        ...createPlatformActions(getState, commit),
        ...createMessengerActions(getState, commit),
        ...createCommunityActions(getState, commit),
    };
}

export const store = createStore();
