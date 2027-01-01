/**
 * Core Messenger domain actions: 1-on-1 & Group Chats, message reactions,
 * reply/quote, forward, edit, unsend, and photo/file/voice attachments.
 * Moderation, customization, and simulated replies live in messengerModeration.js.
 */

import { isSafeImageUrl, isSafeAudioUrl } from '../utils/dom.js';
import { pruneUnusedMedia } from '../utils/mediaStore.js';
import { uid } from './socialActions.js';
import {
    CHAT_THEMES,
    getThreadPeerId,
    hasUser,
    isThreadParticipant,
    createMessengerModerationActions,
} from './messengerModeration.js';

export { CHAT_THEMES, getThreadPeerId };

function resolveThreadKey(s, threadIdOrUserId) {
    if (typeof threadIdOrUserId !== 'string' || !threadIdOrUserId) return '';
    const existing = Object.prototype.hasOwnProperty.call(s.threads, threadIdOrUserId)
        ? s.threads[threadIdOrUserId]
        : null;
    if (existing && isThreadParticipant(existing, s.currentUserId)) {
        return threadIdOrUserId;
    }
    if (hasUser(s.users, threadIdOrUserId) && threadIdOrUserId !== s.currentUserId) {
        for (const [key, t] of Object.entries(s.threads)) {
            if (!t.isGroup && isThreadParticipant(t, s.currentUserId) && isThreadParticipant(t, threadIdOrUserId)) {
                return key;
            }
        }
        return `${s.currentUserId}__${threadIdOrUserId}`;
    }
    return '';
}

function ensureAuthorizedThread(s, threadIdOrUserId, { createIfMissing = true } = {}) {
    const key = resolveThreadKey(s, threadIdOrUserId);
    if (!key) return null;
    if (Object.prototype.hasOwnProperty.call(s.threads, key)) {
        const existing = s.threads[key];
        return isThreadParticipant(existing, s.currentUserId) ? existing : null;
    }
    if (!createIfMissing) return null;
    if (!hasUser(s.users, threadIdOrUserId) || threadIdOrUserId === s.currentUserId) return null;
    s.threads[key] = {
        id: key,
        userId: threadIdOrUserId,
        isGroup: false,
        name: null,
        participants: [s.currentUserId, threadIdOrUserId],
        unread: 0,
        muted: false,
        archived: false,
        theme: 'classic',
        quickEmoji: '👍',
        nicknames: {},
        seenBy: [],
        messages: [],
    };
    return s.threads[key];
}

export function createMessengerActions(getState, commit, meta = {}) {
    function sendMessageInternal(threadId, payload) {
        const current = getState();
        const resolvedKey = resolveThreadKey(current, threadId);
        if (!resolvedKey) return { ok: false };
        const existingThread = current.threads[resolvedKey];
        const canAccessExisting = isThreadParticipant(existingThread, current.currentUserId);
        if (!canAccessExisting) {
            if (threadId === current.currentUserId || !hasUser(current.users, threadId)) return { ok: false };
        }
        const peerId = existingThread && !existingThread.isGroup
            ? getThreadPeerId(existingThread, current.currentUserId)
            : threadId;
        if ((!existingThread || !existingThread.isGroup) && (current.blockedUserIds || []).includes(peerId)) {
            return { ok: false, error: 'Unblock this person to send messages.' };
        }
        const normalized = typeof payload === 'string' ? { text: payload } : (payload || {});
        const text = String(normalized.text || '').trim().slice(0, 600);
        const image = isSafeImageUrl(normalized.image) ? normalized.image.trim() : '';
        const file = normalized.file && normalized.file.name
            ? { name: String(normalized.file.name).slice(0, 80), size: String(normalized.file.size || '12 KB') }
            : null;
        const rawAudio = normalized.voice?.audioUrl || '';
        const rawDur = Number(normalized.voice?.durationSec);
        const voice = normalized.voice && Number.isFinite(rawDur) && rawDur > 0
            ? {
                durationSec: Math.max(1, Math.min(600, Math.round(rawDur))),
                audioUrl: isSafeAudioUrl(rawAudio) ? rawAudio.trim() : '',
            }
            : null;
        if (!text && !image && !file && !voice) return { ok: false };

        const msg = {
            id: uid('msg'),
            from: current.currentUserId,
            text,
            image,
            file,
            voice,
            replyToId: normalized.replyToId || null,
            reactions: {},
            edited: false,
            unsent: false,
            createdAt: Date.now(),
        };

        commit((s) => {
            const thread = ensureAuthorizedThread(s, threadId);
            if (!thread) return;
            thread.archived = false;
            thread.messages.push(msg);
            thread.seenBy = thread.participants.filter((id) => id !== s.currentUserId);
        });
        return { ok: true, message: msg };
    }

    return {
        openChat(threadId) {
            const current = getState();
            const resolvedKey = resolveThreadKey(current, threadId);
            if (!resolvedKey) return;
            commit((s) => {
                const thread = ensureAuthorizedThread(s, threadId);
                if (!thread) return;
                const tid = thread.id;
                thread.unread = 0;
                thread.archived = false;
                s.minimizedChats = s.minimizedChats.filter((id) => id !== tid);
                if (!s.openChats.includes(tid)) {
                    s.openChats.push(tid);
                    if (s.openChats.length > 3) s.openChats.shift();
                }
            });
        },

        closeChat(threadId) {
            commit((s) => {
                s.openChats = s.openChats.filter((id) => id !== threadId);
                s.minimizedChats = s.minimizedChats.filter((id) => id !== threadId);
            });
        },

        minimizeChat(threadId) {
            commit((s) => {
                s.openChats = s.openChats.filter((id) => id !== threadId);
                if (!s.minimizedChats.includes(threadId)) s.minimizedChats.push(threadId);
            });
        },

        markThreadRead(threadId) {
            const current = getState();
            const key = resolveThreadKey(current, threadId);
            const target = key ? current.threads[key] : null;
            if (!target || !isThreadParticipant(target, current.currentUserId) || Number(target.unread || 0) === 0) return;
            commit((s) => {
                const thread = ensureAuthorizedThread(s, key, { createIfMissing: false });
                if (thread) thread.unread = 0;
            });
        },

        markThreadUnread(threadId) {
            commit((s) => {
                const thread = ensureAuthorizedThread(s, threadId, { createIfMissing: false });
                if (thread) thread.unread = Math.max(1, Number(thread.unread) || 0);
            });
        },

        sendMessage: sendMessageInternal,

        reactToMessage(threadId, messageId, emoji) {
            const cleanEmoji = Array.from(String(emoji || '').trim()).slice(0, 4).join('').slice(0, 12);
            if (!cleanEmoji) return;
            commit((s) => {
                const thread = ensureAuthorizedThread(s, threadId, { createIfMissing: false });
                const msg = thread?.messages.find((m) => m.id === messageId);
                if (!msg || msg.unsent) return;
                if (!msg.reactions) msg.reactions = {};
                if (msg.reactions[s.currentUserId] === cleanEmoji) {
                    delete msg.reactions[s.currentUserId];
                } else {
                    msg.reactions[s.currentUserId] = cleanEmoji;
                }
            });
        },

        editMessage(threadId, messageId, nextText) {
            const trimmed = String(nextText || '').trim().slice(0, 600);
            if (!trimmed) return { ok: false, error: 'Message text cannot be empty.' };
            let updated = false;
            commit((s) => {
                const thread = ensureAuthorizedThread(s, threadId, { createIfMissing: false });
                const msg = thread?.messages.find(
                    (m) => m.id === messageId && m.from === s.currentUserId && !m.unsent
                );
                if (!msg) return;
                msg.text = trimmed;
                msg.edited = true;
                updated = true;
            });
            return { ok: updated };
        },

        unsendMessage(threadId, messageId) {
            commit((s) => {
                const thread = ensureAuthorizedThread(s, threadId, { createIfMissing: false });
                const msg = thread?.messages.find(
                    (m) => m.id === messageId && m.from === s.currentUserId
                );
                if (!msg) return;
                msg.unsent = true;
                msg.text = '';
                msg.image = '';
                msg.file = null;
                msg.voice = null;
                msg.reactions = {};
            });
            pruneUnusedMedia(getState()).catch(() => {});
        },

        forwardMessage(fromThreadId, messageId, targetThreadId) {
            const current = getState();
            const fromKey = resolveThreadKey(current, fromThreadId);
            const fromThread = fromKey ? current.threads[fromKey] : null;
            if (!isThreadParticipant(fromThread, current.currentUserId)) return { ok: false };
            const src = fromThread.messages.find((m) => m.id === messageId);
            if (!src || src.unsent) return { ok: false };
            return sendMessageInternal(targetThreadId, {
                text: src.text ? `Forwarded: ${src.text}` : '',
                image: src.image || '',
                file: src.file || null,
                voice: src.voice ? { ...src.voice } : null,
            });
        },

        ...createMessengerModerationActions(getState, commit, meta, {
            resolveThreadKey,
            ensureAuthorizedThread,
        }),
    };
}
