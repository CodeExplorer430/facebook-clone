/**
 * Complete Messenger domain actions: 1-on-1 & Group Chats, message reactions,
 * reply/quote, forward, edit, unsend, photo/file/voice attachments, themes,
 * nicknames, mute, archive, read/unread, delete, block, and simulated replies.
 */

import { isSafeImageUrl } from '../utils/dom.js';
import { uid } from './socialActions.js';

export const CHAT_THEMES = [
    { key: 'classic', label: 'Classic Blue', accent: '#0866ff' },
    { key: 'berry', label: 'Berry Sunset', accent: '#d62976' },
    { key: 'emerald', label: 'Emerald Mint', accent: '#0d9488' },
    { key: 'violet', label: 'Midnight Violet', accent: '#7c3aed' },
    { key: 'amber', label: 'Warm Amber', accent: '#d97706' },
];

const AUTO_REPLIES = [
    'Sounds great! Let me check my calendar and get back to you.',
    'Haha totally agree with you on that!',
    'Nice! Are we still on for the weekend catch-up?',
    'Thanks for sending that over — really appreciate it!',
];

function ensureThread(s, threadId) {
    if (s.threads[threadId]) return s.threads[threadId];
    if (!s.users[threadId]) return null;
    s.threads[threadId] = {
        id: threadId,
        userId: threadId,
        isGroup: false,
        name: null,
        participants: [s.currentUserId, threadId],
        unread: 0,
        muted: false,
        archived: false,
        theme: 'classic',
        quickEmoji: '👍',
        nicknames: {},
        seenBy: [],
        messages: [],
    };
    return s.threads[threadId];
}

export function createMessengerActions(getState, commit) {
    return {
        openChat(threadId) {
            const current = getState();
            if (threadId === current.currentUserId) return;
            if (!current.threads[threadId] && !current.users[threadId]) return;
            commit((s) => {
                const thread = ensureThread(s, threadId);
                if (!thread) return;
                thread.unread = 0;
                thread.archived = false;
                s.minimizedChats = s.minimizedChats.filter((id) => id !== threadId);
                if (!s.openChats.includes(threadId)) {
                    s.openChats.push(threadId);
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
            commit((s) => {
                const thread = ensureThread(s, threadId);
                if (thread) thread.unread = 0;
            });
        },

        markThreadUnread(threadId) {
            commit((s) => {
                const thread = s.threads[threadId];
                if (thread) thread.unread = Math.max(1, thread.unread);
            });
        },

        sendMessage(threadId, payload) {
            const current = getState();
            if (!current.threads[threadId] && !current.users[threadId]) return { ok: false };
            const normalized = typeof payload === 'string' ? { text: payload } : (payload || {});
            const text = String(normalized.text || '').trim().slice(0, 600);
            const image = isSafeImageUrl(normalized.image) ? normalized.image.trim() : '';
            const file = normalized.file && normalized.file.name
                ? { name: String(normalized.file.name).slice(0, 80), size: String(normalized.file.size || '12 KB') }
                : null;
            const voice = normalized.voice && normalized.voice.durationSec
                ? { durationSec: Math.max(1, Number(normalized.voice.durationSec)), audioUrl: normalized.voice.audioUrl || '' }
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
                const thread = ensureThread(s, threadId);
                if (!thread) return;
                thread.archived = false;
                thread.messages.push(msg);
                thread.seenBy = thread.participants.filter((id) => id !== s.currentUserId);
            });
            return { ok: true, message: msg };
        },

        reactToMessage(threadId, messageId, emoji) {
            commit((s) => {
                const msg = s.threads[threadId]?.messages.find((m) => m.id === messageId);
                if (!msg || msg.unsent) return;
                if (!msg.reactions) msg.reactions = {};
                if (msg.reactions[s.currentUserId] === emoji) {
                    delete msg.reactions[s.currentUserId];
                } else {
                    msg.reactions[s.currentUserId] = emoji;
                }
            });
        },

        editMessage(threadId, messageId, nextText) {
            const trimmed = String(nextText || '').trim().slice(0, 600);
            if (!trimmed) return { ok: false };
            let updated = false;
            commit((s) => {
                const msg = s.threads[threadId]?.messages.find(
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
                const msg = s.threads[threadId]?.messages.find(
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
        },

        forwardMessage(fromThreadId, messageId, targetThreadId) {
            const src = getState().threads[fromThreadId]?.messages.find((m) => m.id === messageId);
            if (!src || src.unsent) return { ok: false };
            return this.sendMessage(targetThreadId, {
                text: src.text ? `Forwarded: ${src.text}` : '',
                image: src.image || '',
                file: src.file || null,
            });
        },

        createGroupChat({ name, memberIds }) {
            const current = getState();
            const cleanName = String(name || '').trim().slice(0, 60);
            const validMembers = Array.from(new Set([
                current.currentUserId,
                ...(memberIds || []).filter((id) => current.users[id]),
            ]));
            if (!cleanName || validMembers.length < 3) {
                return { ok: false, error: 'Enter a group name and select at least 2 friends.' };
            }
            const id = uid('gchat');
            commit((s) => {
                s.threads[id] = {
                    id,
                    userId: null,
                    isGroup: true,
                    name: cleanName,
                    participants: validMembers,
                    unread: 0,
                    muted: false,
                    archived: false,
                    theme: 'classic',
                    quickEmoji: '🎉',
                    nicknames: {},
                    seenBy: [],
                    messages: [
                        {
                            id: uid('msg'),
                            from: s.currentUserId,
                            text: `Created group "${cleanName}".`,
                            reactions: {},
                            createdAt: Date.now(),
                        },
                    ],
                };
            });
            return { ok: true, threadId: id };
        },

        setChatTheme(threadId, themeKey) {
            if (!CHAT_THEMES.some((t) => t.key === themeKey)) return;
            commit((s) => {
                const thread = ensureThread(s, threadId);
                if (thread) thread.theme = themeKey;
            });
        },

        setChatQuickEmoji(threadId, emoji) {
            const clean = String(emoji || '👍').trim().slice(0, 4);
            commit((s) => {
                const thread = ensureThread(s, threadId);
                if (thread) thread.quickEmoji = clean || '👍';
            });
        },

        setChatNickname(threadId, userId, nickname) {
            commit((s) => {
                const thread = ensureThread(s, threadId);
                if (!thread) return;
                if (!thread.nicknames) thread.nicknames = {};
                const clean = String(nickname || '').trim().slice(0, 32);
                if (clean) thread.nicknames[userId] = clean;
                else delete thread.nicknames[userId];
            });
        },

        toggleMuteThread(threadId) {
            commit((s) => {
                const thread = ensureThread(s, threadId);
                if (thread) thread.muted = !thread.muted;
            });
        },

        toggleArchiveThread(threadId) {
            commit((s) => {
                const thread = ensureThread(s, threadId);
                if (!thread) return;
                thread.archived = !thread.archived;
                if (thread.archived) {
                    s.openChats = s.openChats.filter((id) => id !== threadId);
                }
            });
        },

        deleteThread(threadId) {
            commit((s) => {
                delete s.threads[threadId];
                s.openChats = s.openChats.filter((id) => id !== threadId);
                s.minimizedChats = s.minimizedChats.filter((id) => id !== threadId);
            });
        },

        toggleBlockUser(userId) {
            commit((s) => {
                if (!Array.isArray(s.blockedUserIds)) s.blockedUserIds = [];
                if (s.blockedUserIds.includes(userId)) {
                    s.blockedUserIds = s.blockedUserIds.filter((id) => id !== userId);
                } else {
                    s.blockedUserIds.push(userId);
                }
            });
        },

        receiveSimulatedReply(threadId) {
            const current = getState();
            const thread = current.threads[threadId];
            if (!thread) return;
            const responderId = thread.isGroup
                ? thread.participants.find((id) => id !== current.currentUserId)
                : thread.userId;
            if (!responderId || !current.users[responderId]) return;
            if ((current.blockedUserIds || []).includes(responderId)) return;

            const index = thread.messages.length % AUTO_REPLIES.length;
            commit((s) => {
                const t = s.threads[threadId];
                if (!t) return;
                t.messages.push({
                    id: uid('msg'),
                    from: responderId,
                    text: AUTO_REPLIES[index],
                    reactions: {},
                    createdAt: Date.now(),
                });
                if (!s.openChats.includes(threadId)) t.unread += 1;
            });
        },
    };
}
