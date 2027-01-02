/**
 * Messenger thread customization, group management, moderation, and simulated replies
 * (extracted from messengerActions.js to keep every source module strictly < 400 lines).
 */

import { uid } from './socialActions.js';
import { pruneUnusedMedia } from '../utils/mediaStore.js';

export const CHAT_THEMES = [
    { key: 'classic', label: 'Classic Blue', accent: '#0866ff' },
    { key: 'berry', label: 'Berry Sunset', accent: '#d62976' },
    { key: 'emerald', label: 'Emerald Mint', accent: '#0f766e' },
    { key: 'violet', label: 'Midnight Violet', accent: '#7c3aed' },
    { key: 'amber', label: 'Warm Amber', accent: '#b45309' },
];

const AUTO_REPLIES = [
    'Sounds great! Let me check my calendar and get back to you.',
    'Haha totally agree with you on that!',
    'Nice! Are we still on for the weekend catch-up?',
    'Thanks for sending that over — really appreciate it!',
];

export function hasUser(users, id) {
    return Boolean(users && typeof users === 'object' && Object.prototype.hasOwnProperty.call(users, id) && users[id]);
}

export function isThreadParticipant(thread, userId) {
    return Boolean(thread && Array.isArray(thread.participants) && thread.participants.includes(userId));
}

export function getThreadPeerId(thread, currentUserId) {
    if (!thread || thread.isGroup) return null;
    const fromParticipants = (thread.participants || []).find((id) => id !== currentUserId);
    if (fromParticipants) return fromParticipants;
    return thread.userId && thread.userId !== currentUserId ? thread.userId : null;
}

export function createMessengerModerationActions(getState, commit, meta, helpers) {
    const { resolveThreadKey, ensureAuthorizedThread } = helpers;

    return {
        createGroupChat({ name, memberIds }) {
            const current = getState();
            const cleanName = String(name || '').trim().slice(0, 60);
            const blocked = new Set(current.blockedUserIds || []);
            const validMembers = Array.from(new Set([
                current.currentUserId,
                ...(memberIds || []).filter((id) => hasUser(current.users, id) && !blocked.has(id)),
            ]));
            if (!cleanName || validMembers.length < 3) {
                return { ok: false, error: 'Enter a group name and select at least 2 friends.' };
            }
            const id = uid('gchat');
            const initialUnread = {};
            for (const pid of validMembers) {
                initialUnread[pid] = pid === current.currentUserId ? 0 : 1;
            }
            commit((s) => {
                s.threads[id] = {
                    id,
                    userId: null,
                    isGroup: true,
                    name: cleanName,
                    participants: validMembers,
                    unread: 0,
                    unreadByUser: initialUnread,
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

        renameGroupChat(threadId, nextName) {
            const clean = String(nextName || '').trim().slice(0, 60);
            if (!clean) return { ok: false };
            const current = getState();
            const target = Object.prototype.hasOwnProperty.call(current.threads, threadId) ? current.threads[threadId] : null;
            if (!target || !target.isGroup || !isThreadParticipant(target, current.currentUserId)) {
                return { ok: false };
            }
            commit((s) => {
                const thread = Object.prototype.hasOwnProperty.call(s.threads, threadId) ? s.threads[threadId] : null;
                if (thread && thread.isGroup && isThreadParticipant(thread, s.currentUserId)) {
                    thread.name = clean;
                }
            });
            return { ok: true };
        },

        leaveGroupChat(threadId) {
            commit((s) => {
                const thread = Object.prototype.hasOwnProperty.call(s.threads, threadId) ? s.threads[threadId] : null;
                if (!thread || !thread.isGroup || !isThreadParticipant(thread, s.currentUserId)) return;
                thread.participants = thread.participants.filter((id) => id !== s.currentUserId);
                if (thread.participants.length < 2) delete s.threads[threadId];
                s.openChats = s.openChats.filter((id) => id !== threadId);
                s.minimizedChats = s.minimizedChats.filter((id) => id !== threadId);
            });
            pruneUnusedMedia(getState()).catch(() => {});
        },

        setChatTheme(threadId, themeKey) {
            if (!CHAT_THEMES.some((t) => t.key === themeKey)) return;
            commit((s) => {
                const thread = ensureAuthorizedThread(s, threadId, { createIfMissing: false });
                if (thread) thread.theme = themeKey;
            });
        },

        setChatQuickEmoji(threadId, emoji) {
            const clean = Array.from(String(emoji || '👍').trim()).slice(0, 4).join('').slice(0, 12);
            commit((s) => {
                const thread = ensureAuthorizedThread(s, threadId, { createIfMissing: false });
                if (thread) thread.quickEmoji = clean || '👍';
            });
        },

        setChatNickname(threadId, userId, nickname) {
            commit((s) => {
                const thread = ensureAuthorizedThread(s, threadId, { createIfMissing: false });
                if (!thread || !isThreadParticipant(thread, userId)) return;
                if (!thread.nicknames || typeof thread.nicknames !== 'object' || Array.isArray(thread.nicknames)) thread.nicknames = {};
                const clean = String(nickname || '').trim().slice(0, 32);
                if (clean) thread.nicknames[userId] = clean;
                else delete thread.nicknames[userId];
            });
        },

        toggleMuteThread(threadId) {
            commit((s) => {
                const thread = ensureAuthorizedThread(s, threadId, { createIfMissing: false });
                if (thread) {
                    thread.muted = !thread.muted;
                    if (!thread.mutedByUser || typeof thread.mutedByUser !== 'object' || Array.isArray(thread.mutedByUser)) thread.mutedByUser = {};
                    thread.mutedByUser[s.currentUserId] = thread.muted;
                }
            });
        },

        toggleArchiveThread(threadId) {
            commit((s) => {
                const thread = ensureAuthorizedThread(s, threadId, { createIfMissing: false });
                if (!thread) return;
                thread.archived = !thread.archived;
                if (!thread.archivedByUser || typeof thread.archivedByUser !== 'object' || Array.isArray(thread.archivedByUser)) thread.archivedByUser = {};
                thread.archivedByUser[s.currentUserId] = thread.archived;
                if (thread.archived) {
                    s.openChats = s.openChats.filter((id) => id !== thread.id);
                    s.minimizedChats = s.minimizedChats.filter((id) => id !== thread.id);
                }
            });
        },

        deleteThread(threadId) {
            commit((s) => {
                const key = resolveThreadKey(s, threadId);
                const thread = key && Object.prototype.hasOwnProperty.call(s.threads, key) ? s.threads[key] : null;
                if (!thread || !isThreadParticipant(thread, s.currentUserId)) return;
                delete s.threads[key];
                s.openChats = s.openChats.filter((id) => id !== key);
                s.minimizedChats = s.minimizedChats.filter((id) => id !== key);
            });
            pruneUnusedMedia(getState()).catch(() => {});
        },

        toggleBlockUser(userId) {
            const current = getState();
            if (!hasUser(current.users, userId) || userId === current.currentUserId) return;
            commit((s) => {
                if (!Array.isArray(s.blockedUserIds)) s.blockedUserIds = [];
                if (s.blockedUserIds.includes(userId)) {
                    s.blockedUserIds = s.blockedUserIds.filter((id) => id !== userId);
                } else {
                    s.blockedUserIds.push(userId);
                    const isBlockedDm = (tid) => {
                        const t = Object.prototype.hasOwnProperty.call(s.threads, tid) ? s.threads[tid] : null;
                        return tid === userId || (t && !t.isGroup && (t.participants || []).includes(userId));
                    };
                    s.openChats = s.openChats.filter((id) => !isBlockedDm(id));
                    s.minimizedChats = s.minimizedChats.filter((id) => !isBlockedDm(id));
                }
                if (!s.blockedByUser) s.blockedByUser = {};
                s.blockedByUser[s.currentUserId] = [...s.blockedUserIds];
            });
        },

        receiveSimulatedReply(threadId, expectedGeneration = null) {
            if (expectedGeneration !== null && meta.getResetGeneration && expectedGeneration !== meta.getResetGeneration()) {
                return;
            }
            const current = getState();
            const key = resolveThreadKey(current, threadId);
            const thread = key && Object.prototype.hasOwnProperty.call(current.threads, key) ? current.threads[key] : null;
            if (!isThreadParticipant(thread, current.currentUserId)) return;
            const blocked = new Set(current.blockedUserIds || []);
            const responderId = thread.isGroup
                ? thread.participants.find((id) => id !== current.currentUserId && !blocked.has(id))
                : getThreadPeerId(thread, current.currentUserId);
            if (!responderId || !hasUser(current.users, responderId) || blocked.has(responderId)) return;

            const index = thread.messages.length % AUTO_REPLIES.length;
            const isViewingNow = current.openChats.includes(key) || meta.getActiveMessengerThreadId?.() === key;
            commit((s) => {
                const t = Object.prototype.hasOwnProperty.call(s.threads, key) ? s.threads[key] : null;
                if (!t) return;
                t.messages.push({
                    id: uid('msg'),
                    from: responderId,
                    text: AUTO_REPLIES[index],
                    reactions: {},
                    createdAt: Date.now(),
                });
                t.archived = false;
                if (!t.unreadByUser || typeof t.unreadByUser !== 'object' || Array.isArray(t.unreadByUser)) t.unreadByUser = {};
                if (!t.archivedByUser || typeof t.archivedByUser !== 'object' || Array.isArray(t.archivedByUser)) t.archivedByUser = {};
                for (const pid of t.participants || []) {
                    if (pid === responderId) continue;
                    t.archivedByUser[pid] = false;
                    if (pid === s.currentUserId) {
                        if (!isViewingNow) {
                            t.unread = (Number(t.unread) || 0) + 1;
                            t.unreadByUser[pid] = t.unread;
                        }
                    } else {
                        t.unreadByUser[pid] = (Number(t.unreadByUser[pid]) || 0) + 1;
                    }
                }
            });
        },
    };
}
