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

function isPlainMap(v) {
    return Boolean(v) && typeof v === 'object' && !Array.isArray(v);
}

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
        const rawOffer = (!existingThread || !existingThread.isGroup) && normalized.offer && typeof normalized.offer === 'object' ? normalized.offer : null;
        let offer = null;
        if (rawOffer) {
            const amt = Number(rawOffer.amount);
            const ask = Number(rawOffer.askPrice);
            const sellerMatchesPeer = !rawOffer.sellerId || rawOffer.sellerId === peerId;
            if (sellerMatchesPeer && peerId !== current.currentUserId && hasUser(current.users, peerId) && Number.isFinite(amt) && amt >= 1 && amt <= 999999) {
                offer = {
                    listingId: String(rawOffer.listingId || '').slice(0, 60),
                    title: String(rawOffer.title || 'Marketplace Listing').trim().slice(0, 80),
                    image: isSafeImageUrl(rawOffer.image) ? rawOffer.image.trim() : './images/marketplace/jacket.jpg',
                    askPrice: Number.isFinite(ask) && ask >= 0 ? Math.min(999999, Math.round(ask)) : Math.round(amt),
                    amount: Math.round(amt),
                    sellerId: peerId,
                    buyerId: current.currentUserId,
                    proposedBy: current.currentUserId,
                    status: 'pending',
                };
            }
        }
        if (!text && !image && !file && !voice && !offer) return { ok: false };

        const msg = {
            id: uid('msg'),
            from: current.currentUserId,
            text,
            image,
            file,
            voice,
            offer,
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
            if (!isPlainMap(thread.archivedByUser)) thread.archivedByUser = {};
            thread.archivedByUser[s.currentUserId] = false;
            if (!isPlainMap(thread.unreadByUser)) thread.unreadByUser = {};
            for (const pid of thread.participants || []) {
                if (pid !== s.currentUserId) {
                    thread.unreadByUser[pid] = (Number(thread.unreadByUser[pid]) || 0) + 1;
                    thread.archivedByUser[pid] = false;
                }
            }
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
            const existing = Object.prototype.hasOwnProperty.call(current.threads, resolvedKey) ? current.threads[resolvedKey] : null;
            const peerId = existing && !existing.isGroup ? getThreadPeerId(existing, current.currentUserId) : (!existing ? threadId : null);
            if (peerId && (current.blockedUserIds || []).includes(peerId)) return;
            commit((s) => {
                const thread = ensureAuthorizedThread(s, threadId);
                if (!thread) return;
                const tid = thread.id;
                thread.unread = 0;
                thread.archived = false;
                if (!isPlainMap(thread.unreadByUser)) thread.unreadByUser = {};
                if (!isPlainMap(thread.archivedByUser)) thread.archivedByUser = {};
                thread.unreadByUser[s.currentUserId] = 0;
                thread.archivedByUser[s.currentUserId] = false;
                s.minimizedChats = s.minimizedChats.filter((id) => id !== tid);
                if (!s.openChats.includes(tid)) {
                    s.openChats.push(tid);
                    if (s.openChats.length > 3) s.openChats.shift();
                }
            });
        },

        closeChat(threadId) {
            commit((s) => {
                const key = resolveThreadKey(s, threadId);
                s.openChats = s.openChats.filter((id) => id !== threadId && id !== key);
                s.minimizedChats = s.minimizedChats.filter((id) => id !== threadId && id !== key);
            });
        },

        minimizeChat(threadId) {
            commit((s) => {
                const key = resolveThreadKey(s, threadId);
                s.openChats = s.openChats.filter((id) => id !== threadId && id !== key);
                if (!key) return;
                const thread = ensureAuthorizedThread(s, key, { createIfMissing: false });
                if (!thread || thread.archived) return;
                const peerId = !thread.isGroup ? getThreadPeerId(thread, s.currentUserId) : null;
                if (peerId && (s.blockedUserIds || []).includes(peerId)) return;
                if (!s.minimizedChats.includes(thread.id)) s.minimizedChats.push(thread.id);
            });
        },

        markThreadRead(threadId) {
            const current = getState();
            const key = resolveThreadKey(current, threadId);
            const target = key ? current.threads[key] : null;
            if (!target || !isThreadParticipant(target, current.currentUserId) || Number(target.unread || 0) === 0) return;
            commit((s) => {
                const thread = ensureAuthorizedThread(s, key, { createIfMissing: false });
                if (thread) {
                    thread.unread = 0;
                    if (!isPlainMap(thread.unreadByUser)) thread.unreadByUser = {};
                    thread.unreadByUser[s.currentUserId] = 0;
                }
            });
        },

        markThreadUnread(threadId) {
            commit((s) => {
                const thread = ensureAuthorizedThread(s, threadId, { createIfMissing: false });
                if (thread) {
                    thread.unread = Math.max(1, Number(thread.unread) || 0);
                    if (!isPlainMap(thread.unreadByUser)) thread.unreadByUser = {};
                    thread.unreadByUser[s.currentUserId] = thread.unread;
                }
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
                if (!isPlainMap(msg.reactions)) msg.reactions = {};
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
                msg.offer = null;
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
            const offerSummary = src.offer ? `Marketplace Offer ($${src.offer.amount} for "${src.offer.title}")` : '';
            return sendMessageInternal(targetThreadId, {
                text: src.text ? `Forwarded: ${src.text}` : (offerSummary ? `Forwarded: ${offerSummary}` : ''),
                image: src.image || src.offer?.image || '',
                file: src.file || null,
                voice: src.voice ? { ...src.voice } : null,
            });
        },

        respondToOffer(threadId, messageId, action, counterAmount = null) {
            if (!['accept', 'decline', 'counter'].includes(action)) {
                return { ok: false, error: 'Invalid offer response.' };
            }
            const current = getState();
            const key = resolveThreadKey(current, threadId);
            const thread = key ? current.threads[key] : null;
            if (!isThreadParticipant(thread, current.currentUserId) || thread.isGroup) {
                return { ok: false, error: 'Not authorized for this conversation.' };
            }
            const peerId = getThreadPeerId(thread, current.currentUserId);
            if (peerId && (current.blockedUserIds || []).includes(peerId)) {
                return { ok: false, error: 'Unblock this person to respond to offers.' };
            }
            const targetMsg = thread.messages.find((m) => m.id === messageId && !m.unsent && m.offer);
            if (!targetMsg) return { ok: false, error: 'Offer not found.' };
            const offer = targetMsg.offer;
            const validParties = (offer.buyerId === current.currentUserId && offer.sellerId === peerId)
                || (offer.sellerId === current.currentUserId && offer.buyerId === peerId);
            if (!validParties) {
                return { ok: false, error: 'Only the buyer or seller can respond to this offer.' };
            }
            if (!['pending', 'countered'].includes(offer.status)) {
                return { ok: false, error: 'This offer has already been finalized.' };
            }
            if (offer.proposedBy === current.currentUserId) {
                return { ok: false, error: 'Waiting for the other person to respond.' };
            }
            if (action === 'accept' || action === 'counter') {
                const curListing = (current.marketplace || []).find((item) => item.id === offer.listingId);
                if (offer.listingId && !curListing) return { ok: false, error: 'This listing is no longer available.' };
                if (curListing?.sold) return { ok: false, error: 'This listing has already been marked as sold.' };
            }
            let cleanCounter = null;
            if (action === 'counter') {
                const parsed = Number(counterAmount);
                if (!Number.isFinite(parsed) || parsed < 1 || parsed > 999999) {
                    return { ok: false, error: 'Enter a valid counter amount greater than $0.' };
                }
                cleanCounter = Math.round(parsed);
            }
            commit((s) => {
                const t = ensureAuthorizedThread(s, key, { createIfMissing: false });
                const m = t?.messages.find((x) => x.id === messageId && x.offer);
                if (!m || !m.offer) return;
                if (action === 'accept') {
                    m.offer.status = 'accepted';
                    m.offer.finalAmount = m.offer.amount;
                    const listing = (s.marketplace || []).find((item) => item.id === m.offer.listingId);
                    if (listing && listing.sellerId === m.offer.sellerId) {
                        listing.sold = true;
                    }
                } else if (action === 'decline') {
                    m.offer.status = 'declined';
                } else {
                    m.offer.status = 'countered';
                    m.offer.amount = cleanCounter;
                    m.offer.proposedBy = s.currentUserId;
                }
            });
            return { ok: true };
        },

        ...createMessengerModerationActions(getState, commit, meta, {
            resolveThreadKey,
            ensureAuthorizedThread,
        }),
    };
}
