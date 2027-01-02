/**
 * Persistent bottom-right Messenger floating chat windows & minimized bubbles.
 * Preserves unsent drafts across re-renders, supports Voice & Video Call, Photo attach,
 * Open in Messenger, theme accent, and custom Quick Emoji.
 */

import { store } from '../state/store.js';
import { getThreadPeerId } from '../state/messengerActions.js';
import { navigateTo, parseHash } from '../router.js';
import { el, clear, avatarEl, debounce, formatDuration, isSafeImageUrl } from '../utils/dom.js';
import { deleteMediaRef } from '../utils/mediaStore.js';
import { captureFocusState, findByFocusKey, restoreFocusState } from '../utils/renderBus.js';
import { iconSvg } from '../utils/icons.js';
import { openCallModal } from './callModal.js';
import { compressImageFile } from './imageUploader.js';
import { openLightbox, showToast } from './modals.js';

const typingThreads = new Set();
const draftByThread = new Map();
const replyTimers = new Map();
let lastResetGen = -1;
let resizeBound = false;

function sendWithReply(threadId, payload) {
    const gen = store.getResetGeneration();
    typingThreads.add(threadId);
    const res = store.sendMessage(threadId, payload);
    if (!res.ok) {
        typingThreads.delete(threadId);
        if (res.error) showToast(res.error);
        return false;
    }
    const prev = replyTimers.get(threadId);
    if (prev) clearTimeout(prev);
    const timer = setTimeout(() => {
        replyTimers.delete(threadId);
        if (gen !== store.getResetGeneration()) return;
        typingThreads.delete(threadId);
        const beforeCount = store.getState().threads[threadId]?.messages?.length ?? -1;
        store.receiveSimulatedReply(threadId, gen);
        const afterCount = store.getState().threads[threadId]?.messages?.length ?? -1;
        if (afterCount === beforeCount && parseHash(window.location.hash).name !== 'messages') {
            const snap = captureFocusState();
            renderChatDock();
            restoreFocusState(snap);
        }
    }, 650);
    replyTimers.set(threadId, timer);
    return true;
}

function peerForThread(threadId, state) {
    const thread = state.threads[threadId];
    if (thread?.isGroup) {
        const blocked = new Set(state.blockedUserIds || []);
        const firstOther = thread.participants.find((id) => id !== state.currentUserId && !blocked.has(id))
            || thread.participants.find((id) => id !== state.currentUserId);
        return {
            id: threadId,
            name: thread.name || 'Group Chat',
            avatar: state.users[firstOther]?.avatar || './images/avatars/user2.jpg',
            online: false,
            isGroup: true,
            memberCount: thread.participants.length,
        };
    }
    const otherId = getThreadPeerId(thread, state.currentUserId) || (threadId !== state.currentUserId ? threadId : null);
    const u = otherId ? state.users[otherId] : null;
    if (!u) return null;
    return { id: u.id, name: thread?.nicknames?.[u.id] || u.name, avatar: u.avatar, online: u.online, isGroup: false };
}

export function saveChatDockDrafts() {
    const dock = document.getElementById('chat-dock');
    if (!dock) return;
    dock.querySelectorAll('.chat-window').forEach((win) => {
        const tid = win.dataset.chatUser;
        const inp = win.querySelector('.chat-input-bar input[type="text"]');
        if (tid && inp) draftByThread.set(tid, inp.value);
    });
}

export function renderChatDock() {
    const dock = document.getElementById('chat-dock');
    if (!dock) return;

    const gen = store.getResetGeneration();
    const didReset = gen !== lastResetGen;
    if (didReset) {
        lastResetGen = gen;
        draftByThread.clear();
        typingThreads.clear();
        for (const t of replyTimers.values()) clearTimeout(t);
        replyTimers.clear();
    }

    if (!resizeBound && typeof window !== 'undefined') {
        resizeBound = true;
        window.addEventListener('resize', debounce(() => {
            if (parseHash(window.location.hash).name === 'messages') return;
            if (store.getState().openChats.length > 0) {
                const snap = captureFocusState();
                renderChatDock();
                restoreFocusState(snap);
            }
        }, 180));
    }

    // Save any active draft values before rebuilding (skip on reset/persona-switch so stale DOM isn't re-saved)
    if (!didReset) saveChatDockDrafts();

    clear(dock);

    const state = store.getState();
    const blocked = new Set(state.blockedUserIds || []);
    const showActive = state.settings?.showActiveStatus !== false;
    const width = typeof window !== 'undefined' ? window.innerWidth : 1440;
    const maxWins = width <= 700 ? 1 : width <= 1120 ? 2 : 3;
    const openIds = state.openChats.slice(-maxWins);

    for (const threadId of openIds) {
        const thread = state.threads[threadId];
        if (thread && !(thread.participants || [thread.userId]).includes(state.currentUserId)) continue;
        const contact = peerForThread(threadId, state);
        if (!contact || (!contact.isGroup && blocked.has(contact.id))) continue;
        const safeThread = thread || { messages: [], theme: 'classic', quickEmoji: '👍' };

        const msgList = el('div', { className: 'chat-messages' }, safeThread.messages.map((msg) => {
            const isOut = msg.from === state.currentUserId;
            if (msg.unsent) {
                return el('div', { className: `chat-msg ${isOut ? 'outgoing' : 'incoming'}`, style: 'font-style:italic;opacity:0.75;' }, 'Unsent message');
            }
            return el('div', {
                className: `chat-msg ${isOut ? 'outgoing' : 'incoming'}`,
            }, [
                msg.image && isSafeImageUrl(msg.image) ? el('button', {
                    type: 'button',
                    className: 'media-thumb-btn',
                    'aria-label': 'View chat photo',
                    onClick: () => openLightbox(msg.image, msg.text || ''),
                }, el('img', {
                    src: msg.image,
                    alt: 'Shared chat photo',
                    loading: 'lazy',
                    decoding: 'async',
                    style: 'max-width:170px;border-radius:10px;margin-bottom:4px;',
                })) : null,
                msg.voice ? `🎤 Voice note (${formatDuration(msg.voice.durationSec)})` : null,
                msg.file ? `📎 ${msg.file.name}` : null,
                msg.offer ? el('button', {
                    type: 'button',
                    className: 'chat-offer-chip',
                    onClick: () => { store.closeChat(threadId); navigateTo('messages', threadId); },
                }, `🏷️ Offer $${msg.offer.amount} · ${msg.offer.title} (${msg.offer.status})`) : null,
                msg.text || '',
            ]);
        }));

        const input = el('input', {
            type: 'text',
            dataset: { focusKey: `dock-input-${threadId}` },
            value: draftByThread.get(threadId) || '',
            placeholder: 'Aa',
            'aria-label': `Message ${contact.name}`,
            onInput: (e) => draftByThread.set(threadId, e.target.value),
        });

        const photoInput = el('input', {
            type: 'file',
            tabindex: '-1',
            accept: 'image/jpeg,image/png,image/webp,image/gif',
            className: 'sr-only',
            'aria-label': `Send photo to ${contact.name}`,
            onChange: async (event) => {
                const file = event.target.files?.[0];
                event.target.value = '';
                if (!file) return;
                const genAtStart = store.getResetGeneration();
                try {
                    const mediaRef = await compressImageFile(file);
                    if (genAtStart !== store.getResetGeneration()) {
                        deleteMediaRef(mediaRef).catch(() => {});
                        return;
                    }
                    if (!sendWithReply(threadId, { image: mediaRef })) {
                        deleteMediaRef(mediaRef).catch(() => {});
                    }
                } catch (err) {
                    showToast(err.message || 'Could not send photo.');
                }
            },
        });

        const win = el('section', {
            className: `chat-window chat-theme-${safeThread.theme || 'classic'}`,
            'aria-label': `Chat with ${contact.name}`,
            dataset: { chatUser: threadId },
        }, [
            el('div', { className: 'chat-header' }, [
                el('button', {
                    type: 'button',
                    className: 'post-author-row',
                    style: 'color:var(--text-primary);text-align:left;',
                    onClick: () => navigateTo('messages', threadId),
                }, [
                    avatarEl(contact, { size: 'sm', showOnline: showActive && !contact.isGroup && contact.online }),
                    el('div', {}, [
                        el('div', { style: 'font-weight:700;font-size:13.5px;' }, contact.name),
                        el('div', { className: 'search-result-meta' }, contact.isGroup
                            ? `${contact.memberCount} participants`
                            : (showActive && contact.online ? 'Active now' : 'Offline')),
                    ]),
                ]),
                el('div', { style: 'display:flex;gap:2px;' }, [
                    el('button', {
                        type: 'button',
                        className: 'icon-btn icon-btn-sm btn-ghost',
                        'aria-label': `Voice call ${contact.name}`,
                        onClick: () => openCallModal({ peerName: contact.name, peerAvatar: contact.avatar, video: false }),
                    }, iconSvg('phone', { size: 15, color: 'var(--chat-accent)' })),
                    el('button', {
                        type: 'button',
                        className: 'icon-btn icon-btn-sm btn-ghost',
                        'aria-label': `Video call ${contact.name}`,
                        onClick: () => openCallModal({ peerName: contact.name, peerAvatar: contact.avatar, video: true }),
                    }, iconSvg('videoCall', { size: 15, color: 'var(--chat-accent)' })),
                    el('button', {
                        type: 'button',
                        className: 'icon-btn icon-btn-sm btn-ghost',
                        'aria-label': `Open ${contact.name} in Messenger`,
                        onClick: () => { store.closeChat(threadId); navigateTo('messages', threadId); },
                    }, iconSvg('maximize', { size: 14, color: 'var(--chat-accent)' })),
                    el('button', {
                        type: 'button',
                        className: 'icon-btn icon-btn-sm btn-ghost',
                        'aria-label': `Minimize chat with ${contact.name}`,
                        onClick: () => store.minimizeChat(threadId),
                    }, iconSvg('minus', { size: 15 })),
                    el('button', {
                        type: 'button',
                        className: 'icon-btn icon-btn-sm btn-ghost',
                        'aria-label': `Close chat with ${contact.name}`,
                        onClick: () => {
                            input.value = '';
                            store.closeChat(threadId);
                            draftByThread.delete(threadId);
                        },
                    }, iconSvg('close', { size: 15 })),
                ]),
            ]),
            msgList,
            typingThreads.has(threadId) ? el('div', { className: 'chat-typing' }, `${contact.name.split(' ')[0]} is typing...`) : null,
            el('form', {
                className: 'chat-input-bar',
                onSubmit: (event) => {
                    event.preventDefault();
                    if (!input.value.trim()) return;
                    const text = input.value;
                    draftByThread.set(threadId, '');
                    input.value = '';
                    if (!sendWithReply(threadId, { text })) {
                        draftByThread.set(threadId, text);
                        const liveInput = findByFocusKey(`dock-input-${threadId}`);
                        if (liveInput) liveInput.value = text;
                    }
                },
            }, [
                photoInput,
                el('button', {
                    type: 'button',
                    className: 'icon-btn icon-btn-sm btn-ghost',
                    'aria-label': `Attach photo for ${contact.name}`,
                    onClick: () => photoInput.click(),
                }, iconSvg('photo', { size: 15, color: 'var(--chat-accent)' })),
                input,
                el('button', {
                    type: 'button',
                    className: 'icon-btn icon-btn-sm btn-ghost',
                    'aria-label': `Send ${safeThread.quickEmoji || '👍'}`,
                    onClick: () => sendWithReply(threadId, { text: safeThread.quickEmoji || '👍' }),
                }, safeThread.quickEmoji || '👍'),
                el('button', {
                    type: 'submit',
                    className: 'icon-btn icon-btn-sm btn-ghost',
                    'aria-label': 'Send message',
                }, iconSvg('send', { size: 16, color: 'var(--chat-accent, var(--fb-blue))' })),
            ]),
        ]);

        dock.appendChild(win);
        msgList.scrollTop = msgList.scrollHeight;
    }

    if (state.minimizedChats.length > 0) {
        const stack = el('div', { className: 'chat-minimized-stack' }, state.minimizedChats.map((threadId) => {
            const th = state.threads[threadId];
            if (th && !(th.participants || [th.userId]).includes(state.currentUserId)) return null;
            const contact = peerForThread(threadId, state);
            if (!contact || (!contact.isGroup && blocked.has(contact.id))) return null;
            const unread = state.threads[threadId]?.unread || 0;
            return el('button', {
                type: 'button',
                className: 'chat-bubble-min',
                'aria-label': `Reopen chat with ${contact.name}`,
                onClick: () => store.openChat(threadId),
            }, [
                avatarEl(contact, { size: 'md', showOnline: showActive && !contact.isGroup && contact.online }),
                unread > 0 ? el('span', { className: 'badge-count' }, String(unread)) : null,
            ]);
        }));
        dock.appendChild(stack);
    }
}
