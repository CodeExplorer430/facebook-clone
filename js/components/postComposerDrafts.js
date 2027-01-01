/**
 * Post Composer constants and per-(user, group) localStorage draft helpers.
 */

import { COMPOSER_DRAFT_KEY } from '../state/store.js';

export const BG_PRESETS = [
    { key: '', label: 'Default' },
    { key: 'bg-preset-blue', label: 'Ocean' },
    { key: 'bg-preset-sunset', label: 'Sunset' },
    { key: 'bg-preset-violet', label: 'Violet' },
    { key: 'bg-preset-emerald', label: 'Emerald' },
    { key: 'bg-preset-midnight', label: 'Midnight' },
    { key: 'bg-preset-gold', label: 'Gold' },
];

export const FEELINGS = ['', 'happy', 'excited', 'grateful', 'motivated', 'relaxed', 'blessed'];

function draftSlotKey(uid, groupId) {
    return `${uid}:${groupId || 'feed'}`;
}

function readDraftMap() {
    try {
        const raw = window.localStorage?.getItem(COMPOSER_DRAFT_KEY);
        if (!raw) return {};
        const parsed = JSON.parse(raw);
        return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    } catch {
        return {};
    }
}

export function readComposerDraft(uid, groupId) {
    const map = readDraftMap();
    const val = map[draftSlotKey(uid, groupId)];
    return typeof val === 'string' ? val : '';
}

export function writeComposerDraft(uid, groupId, text) {
    try {
        const map = readDraftMap();
        const key = draftSlotKey(uid, groupId);
        if (!text.trim()) delete map[key];
        else map[key] = text.slice(0, 500);
        if (Object.keys(map).length === 0) window.localStorage?.removeItem(COMPOSER_DRAFT_KEY);
        else window.localStorage?.setItem(COMPOSER_DRAFT_KEY, JSON.stringify(map));
    } catch {}
}
