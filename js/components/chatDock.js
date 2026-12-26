/**
 * Persistent bottom-right Messenger floating chat windows & minimized bubbles.
 * Supports thread theme accent, Open in Messenger, Voice/Video Call, Photo attach, and custom Quick Emoji.
 */

import { store } from '../state/store.js';
import { navigateTo } from '../router.js';
import { el, clear, avatarEl } from '../utils/dom.js';
import { iconSvg } from '../utils/icons.js';
import { openCallModal } from './callModal.js';
import { openLightbox } from './modals.js';

const typingThreads = new Set();

function sendWithReply(threadId, payload) {
    const res = store.sendMessage(threadId, payload);
    if (!res.ok) return;
    typingThreads.add(threadId);
    renderChatDock();
    setTimeout(() => {
        typingThreads.delete(threadId);
        store.receiveSimulatedReply(threadId);
    }, 650);
}

function peerForThread(threadId, state) {
    const thread = state.threads[threadId];
    if (thread?.isGroup) {
        const firstOther = thread.participants.find((id) => id !== state.currentUserId);
        return { id: threadId, name: thread.name || 'Group Chat', avatar: state.users[firstOther]?.avatar || './images/avatars/group1.jpg', online: true };
    }
    const u = state.users[thread?.userId || threadId];
    if (!u) return null;
    return { id: u.id, name: thread?.nicknames?.[u.id] || u.name, avatar: u.avatar, online: u.online };
}

export function renderChatDock() {
    const dock = document.getElementById('chat-dock');
    if (!dock) return;
    clear(dock);

    const state = store.getState();
    const isMobile = typeof window !== 'undefined' && window.innerWidth <= 700;
    const openIds = isMobile ? state.openChats.slice(-1) : state.openChats;

    for (const threadId of openIds) {
        const contact = peerForThread(threadId, state);
        if (!contact) continue;
        const thread = state.threads[threadId] || { messages: [], theme: 'classic', quickEmoji: '👍' };

        const msgList = el('div', { className: 'chat-messages' }, thread.messages.map((msg) => {
            if (msg.unsent) return el('div', { className: 'chat-msg incoming', style: 'font-style:italic;opacity:0.7;' }, 'Unsent message');
            return el('div', {
                className: `chat-msg ${msg.from === state.currentUserId ? 'outgoing' : 'incoming'}`,
                style: msg.from === state.currentUserId ? 'background:var(--chat-accent, var(--fb-blue));' : '',
            }, [
                msg.image ? el('img', {
                    src: msg.image,
                    alt: 'Shared chat photo',
                    style: 'max-width:170px;border-radius:10px;margin-bottom:4px;cursor:pointer;',
                    onClick: () => openLightbox(msg.image, msg.text || ''),
                }) : null,
                msg.voice ? `🎤 Voice note (0:${String(msg.voice.durationSec).padStart(2, '0')})` : null,
                msg.file ? `📎 ${msg.file.name}` : null,
                msg.text || '',
            ]);
        }));

        const input = el('input', {
            type: 'text',
            placeholder: 'Aa',
            'aria-label': `Message ${contact.name}`,
        });

        const win = el('section', {
            className: `chat-window chat-theme-${thread.theme || 'classic'}`,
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
                    avatarEl(contact, { size: 'sm', showOnline: contact.online }),
                    el('div', {}, [
                        el('div', { style: 'font-weight:700;font-size:13.5px;' }, contact.name),
                        el('div', { className: 'search-result-meta' }, contact.online ? 'Active now' : 'Offline'),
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
                        onClick: () => store.closeChat(threadId),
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
                    input.value = '';
                    sendWithReply(threadId, { text });
                },
            }, [
                input,
                el('button', {
                    type: 'button',
                    className: 'icon-btn icon-btn-sm btn-ghost',
                    'aria-label': `Send ${thread.quickEmoji || '👍'}`,
                    onClick: () => sendWithReply(threadId, { text: thread.quickEmoji || '👍' }),
                }, thread.quickEmoji || '👍'),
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
            const contact = peerForThread(threadId, state);
            if (!contact) return null;
            const unread = state.threads[threadId]?.unread || 0;
            return el('button', {
                type: 'button',
                className: 'chat-bubble-min',
                'aria-label': `Reopen chat with ${contact.name}`,
                onClick: () => store.openChat(threadId),
            }, [
                avatarEl(contact, { size: 'md', showOnline: contact.online }),
                unread > 0 ? el('span', { className: 'badge-count' }, String(unread)) : null,
            ]);
        }));
        dock.appendChild(stack);
    }
}
