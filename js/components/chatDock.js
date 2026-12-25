/**
 * Persistent bottom-right Messenger floating chat windows & minimized bubbles.
 */

import { store } from '../state/store.js';
import { el, clear, avatarEl } from '../utils/dom.js';
import { iconSvg } from '../utils/icons.js';

const typingUsers = new Set();

function sendWithReply(userId, text) {
    const res = store.sendMessage(userId, text);
    if (!res.ok) return;
    typingUsers.add(userId);
    renderChatDock();
    setTimeout(() => {
        typingUsers.delete(userId);
        store.receiveSimulatedReply(userId);
    }, 650);
}

export function renderChatDock() {
    const dock = document.getElementById('chat-dock');
    if (!dock) return;
    clear(dock);

    const state = store.getState();
    const isMobile = typeof window !== 'undefined' && window.innerWidth <= 700;
    const openIds = isMobile ? state.openChats.slice(-1) : state.openChats;

    for (const userId of openIds) {
        const contact = state.users[userId];
        if (!contact) continue;
        const thread = state.threads[userId] || { messages: [] };

        const msgList = el('div', { className: 'chat-messages' }, thread.messages.map((msg) =>
            el('div', {
                className: `chat-msg ${msg.from === state.currentUserId ? 'outgoing' : 'incoming'}`,
            }, msg.text)
        ));

        const input = el('input', {
            type: 'text',
            placeholder: 'Aa',
            'aria-label': `Message ${contact.name}`,
        });

        const win = el('section', {
            className: 'chat-window',
            'aria-label': `Chat with ${contact.name}`,
            dataset: { chatUser: userId },
        }, [
            el('div', { className: 'chat-header' }, [
                el('a', {
                    href: `#/profile/${contact.id}`,
                    className: 'post-author-row',
                    style: 'color:var(--text-primary);',
                }, [
                    avatarEl(contact, { size: 'sm', showOnline: true }),
                    el('div', {}, [
                        el('div', { style: 'font-weight:700;font-size:14px;' }, contact.name),
                        el('div', { className: 'search-result-meta' }, contact.online ? 'Active now' : 'Offline'),
                    ]),
                ]),
                el('div', { style: 'display:flex;gap:4px;' }, [
                    el('button', {
                        type: 'button',
                        className: 'icon-btn icon-btn-sm btn-ghost',
                        'aria-label': `Minimize chat with ${contact.name}`,
                        onClick: () => store.minimizeChat(userId),
                    }, iconSvg('minus', { size: 16 })),
                    el('button', {
                        type: 'button',
                        className: 'icon-btn icon-btn-sm btn-ghost',
                        'aria-label': `Close chat with ${contact.name}`,
                        onClick: () => store.closeChat(userId),
                    }, iconSvg('close', { size: 16 })),
                ]),
            ]),
            msgList,
            typingUsers.has(userId) ? el('div', { className: 'chat-typing' }, `${contact.name.split(' ')[0]} is typing...`) : null,
            el('form', {
                className: 'chat-input-bar',
                onSubmit: (event) => {
                    event.preventDefault();
                    if (!input.value.trim()) return;
                    const text = input.value;
                    input.value = '';
                    sendWithReply(userId, text);
                },
            }, [
                input,
                el('button', {
                    type: 'button',
                    className: 'icon-btn icon-btn-sm btn-ghost',
                    'aria-label': 'Send thumbs up',
                    onClick: () => sendWithReply(userId, '👍'),
                }, '👍'),
                el('button', {
                    type: 'submit',
                    className: 'icon-btn icon-btn-sm btn-ghost',
                    'aria-label': 'Send message',
                }, iconSvg('send', { size: 16, color: 'var(--fb-blue)' })),
            ]),
        ]);

        dock.appendChild(win);
        msgList.scrollTop = msgList.scrollHeight;
    }

    if (state.minimizedChats.length > 0) {
        const stack = el('div', { className: 'chat-minimized-stack' }, state.minimizedChats.map((userId) => {
            const contact = state.users[userId];
            if (!contact) return null;
            const unread = state.threads[userId]?.unread || 0;
            return el('button', {
                type: 'button',
                className: 'chat-bubble-min',
                'aria-label': `Reopen chat with ${contact.name}`,
                onClick: () => store.openChat(userId),
            }, [
                avatarEl(contact, { size: 'md', showOnline: true }),
                unread > 0 ? el('span', { className: 'badge-count' }, String(unread)) : null,
            ]);
        }));
        dock.appendChild(stack);
    }
}
