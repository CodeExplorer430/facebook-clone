/**
 * Full-Page 3-Pane Facebook Messenger (#/messages and #/messages/:threadId).
 */

import { store } from '../state/store.js';
import { navigateTo } from '../router.js';
import { el, avatarEl, formatRelativeTime } from '../utils/dom.js';
import { iconSvg } from '../utils/icons.js';
import { openModal, closeModal, openLightbox, showToast } from '../components/modals.js';
import { openCallModal } from '../components/callModal.js';
import { createMessengerComposer } from '../components/messengerComposer.js';
import { renderMessengerInfoDrawer } from '../components/messengerInfo.js';

let listFilter = 'inbox';
let listSearch = '';
let inChatSearch = '';
let showInfoDrawer = true;
let activeReplyMsg = null;

function resolveThreadDisplay(thread, state) {
    if (thread.isGroup) {
        const firstOther = thread.participants.find((id) => id !== state.currentUserId);
        const avatar = state.users[firstOther]?.avatar || './images/avatars/group1.jpg';
        return { id: thread.id, name: thread.name || 'Group Chat', avatar, online: true };
    }
    const u = state.users[thread.userId] || state.users[state.currentUserId];
    const nick = thread.nicknames?.[u.id];
    return { id: u.id, name: nick || u.name, avatar: u.avatar, online: u.online };
}

function openCreateGroupChatModal() {
    const state = store.getState();
    const friends = Object.values(state.users).filter((u) => u.id !== state.currentUserId);
    const selected = new Set();
    const nameInput = el('input', { type: 'text', className: 'field-input', placeholder: 'Group name (e.g., Weekend Trip)', 'aria-label': 'Group chat name' });
    const errBox = el('div', { className: 'login-error-box hidden', role: 'alert' });

    const form = el('form', {
        className: 'login-form',
        onSubmit: (event) => {
            event.preventDefault();
            const res = store.createGroupChat({ name: nameInput.value, memberIds: Array.from(selected) });
            if (!res.ok) {
                errBox.textContent = res.error;
                errBox.classList.remove('hidden');
                return;
            }
            closeModal();
            navigateTo('messages', res.threadId);
            showToast(`Group chat "${nameInput.value.trim()}" created.`);
        },
    }, [
        errBox,
        nameInput,
        el('div', { className: 'field-label' }, 'Select at least 2 friends'),
        el('div', { style: 'max-height:200px;overflow-y:auto;display:flex;flex-direction:column;gap:6px;' }, friends.map((f) =>
            el('label', { className: 'side-item', style: 'cursor:pointer;' }, [
                el('input', {
                    type: 'checkbox',
                    onChange: (e) => {
                        if (e.target.checked) selected.add(f.id);
                        else selected.delete(f.id);
                    },
                }),
                avatarEl(f, { size: 'sm' }),
                el('span', {}, f.name),
            ])
        )),
        el('button', { type: 'submit', className: 'btn btn-primary btn-block' }, 'Create Group Chat'),
    ]);

    openModal({ title: 'New Group Chat', body: form });
}

function openForwardModal(fromThreadId, messageId) {
    const state = store.getState();
    const threads = Object.values(state.threads).filter((t) => t.id !== fromThreadId);
    const body = el('div', { style: 'display:flex;flex-direction:column;gap:8px;' }, threads.map((t) => {
        const peer = resolveThreadDisplay(t, state);
        return el('button', {
            type: 'button',
            className: 'popover-item',
            onClick: () => {
                store.forwardMessage(fromThreadId, messageId, t.id);
                closeModal();
                showToast(`Forwarded to ${peer.name}.`);
            },
        }, [avatarEl(peer, { size: 'sm' }), el('span', { style: 'font-weight:600;' }, peer.name)]);
    }));
    openModal({ title: 'Forward Message', body });
}

export function renderMessagesView(paramThreadId = null) {
    const state = store.getState();
    const allThreads = Object.values(state.threads);
    const activeId = (paramThreadId && state.threads[paramThreadId])
        ? paramThreadId
        : (allThreads.find((t) => !t.archived)?.id || allThreads[0]?.id);
    const activeThread = activeId ? state.threads[activeId] : null;
    if (activeThread && activeThread.unread > 0) {
        setTimeout(() => store.markThreadRead(activeThread.id), 0);
    }

    const filteredThreads = allThreads.filter((t) => {
        if (listFilter === 'archived') return Boolean(t.archived);
        if (t.archived) return false;
        if (listFilter === 'unread') return t.unread > 0;
        if (listFilter === 'groups') return Boolean(t.isGroup);
        return true;
    }).filter((t) => {
        if (!listSearch.trim()) return true;
        return resolveThreadDisplay(t, state).name.toLowerCase().includes(listSearch.trim().toLowerCase());
    });

    const leftPane = el('aside', { className: 'messenger-pane-left', 'aria-label': 'Conversations' }, [
        el('div', { className: 'messenger-left-top' }, [
            el('div', { style: 'display:flex;align-items:center;justify-content:space-between;' }, [
                el('h1', { style: 'font-size:22px;' }, 'Chats'),
                el('button', {
                    type: 'button',
                    id: 'new-group-chat-btn',
                    className: 'icon-btn icon-btn-sm',
                    title: 'New group chat',
                    'aria-label': 'Create new group chat',
                    onClick: openCreateGroupChatModal,
                }, iconSvg('plus', { size: 17 })),
            ]),
            el('input', {
                type: 'search',
                className: 'field-input',
                style: 'padding:7px 12px;font-size:13.5px;border-radius:999px;',
                placeholder: 'Search Messenger',
                value: listSearch,
                'aria-label': 'Search Messenger conversations',
                onInput: (e) => { listSearch = e.target.value; store.setTheme(state.theme); },
            }),
            el('div', { className: 'feed-filter-pills' }, [
                { id: 'inbox', label: 'Inbox' },
                { id: 'unread', label: 'Unread' },
                { id: 'groups', label: 'Groups' },
                { id: 'archived', label: 'Archived' },
            ].map((tab) => el('button', {
                type: 'button',
                className: `pill${listFilter === tab.id ? ' active' : ''}`,
                style: 'padding:4px 10px;font-size:12.5px;',
                onClick: () => { listFilter = tab.id; store.setTheme(state.theme); },
            }, tab.label))),
        ]),
        el('div', { className: 'messenger-thread-list' }, filteredThreads.length
            ? filteredThreads.map((t) => {
                const peer = resolveThreadDisplay(t, state);
                const last = t.messages[t.messages.length - 1];
                const preview = last
                    ? (last.unsent ? 'Message unsent' : (last.text || (last.image ? 'Sent a photo' : last.voice ? 'Sent a voice note' : 'Sent a file')))
                    : 'Start chatting';
                return el('button', {
                    type: 'button',
                    className: `thread-row${t.id === activeId ? ' active' : ''}${t.unread ? ' unread' : ''}`,
                    onClick: () => { activeReplyMsg = null; navigateTo('messages', t.id); },
                }, [
                    avatarEl(peer, { size: 'md', showOnline: !t.isGroup && peer.online }),
                    el('div', { className: 'thread-row-body' }, [
                        el('div', { className: 'thread-row-title' }, [
                            el('span', {}, peer.name),
                            last ? el('span', { className: 'search-result-meta' }, formatRelativeTime(last.createdAt)) : null,
                        ]),
                        el('div', { className: 'thread-row-preview' }, preview),
                    ]),
                    t.unread > 0 ? el('span', { className: 'unread-dot' }) : null,
                ]);
            })
            : el('div', { className: 'empty-state', style: 'padding:24px;' }, 'No conversations here.')),
    ]);

    if (!activeThread) {
        return el('div', { className: 'messenger-layout info-closed' }, [
            leftPane,
            el('section', { className: 'messenger-pane-center empty-state' }, 'Select a conversation or create a group chat.'),
        ]);
    }

    const peer = resolveThreadDisplay(activeThread, state);
    const searchQ = inChatSearch.trim().toLowerCase();

    const msgNodes = activeThread.messages.map((msg) => {
        const isOut = msg.from === state.currentUserId;
        const sender = state.users[msg.from] || peer;
        const quoted = msg.replyToId ? activeThread.messages.find((m) => m.id === msg.replyToId) : null;
        const matchesSearch = Boolean(searchQ && msg.text && msg.text.toLowerCase().includes(searchQ));
        const reactList = Object.values(msg.reactions || {});

        const contentNodes = [];
        if (quoted && !msg.unsent) {
            contentNodes.push(el('div', { className: 'msg-quote-ref' }, `↩ ${quoted.text || 'Attachment'}`));
        }
        if (msg.unsent) {
            contentNodes.push(el('div', { className: 'msg-bubble unsent' }, 'You unsent a message'));
        } else {
            if (msg.image) {
                contentNodes.push(el('img', {
                    src: msg.image,
                    alt: 'Chat attachment',
                    className: 'msg-photo-img',
                    onClick: () => openLightbox(msg.image, msg.text || 'Chat photo'),
                }));
            }
            if (msg.file) {
                contentNodes.push(el('div', { className: 'msg-file-card' }, [
                    iconSvg('paperclip', { size: 15 }),
                    el('span', {}, `${msg.file.name} (${msg.file.size})`),
                ]));
            }
            if (msg.voice) {
                contentNodes.push(el('button', {
                    type: 'button',
                    className: 'msg-voice-pill',
                    onClick: () => {
                        if (msg.voice.audioUrl) {
                            const audio = new Audio(msg.voice.audioUrl);
                            audio.play().catch(() => showToast('Playing voice note...'));
                        } else {
                            showToast(`Playing voice note (0:${String(msg.voice.durationSec).padStart(2, '0')}).`);
                        }
                    },
                }, [iconSvg('play', { size: 14, color: '#fff' }), `Voice note · 0:${String(msg.voice.durationSec).padStart(2, '0')}`]));
            }
            if (msg.text) {
                contentNodes.push(el('div', { className: `msg-bubble${matchesSearch ? ' highlight-match' : ''}` }, [
                    msg.text,
                    msg.edited ? el('span', { className: 'msg-edited-tag' }, '(edited)') : null,
                ]));
            }
        }
        if (reactList.length && !msg.unsent) {
            contentNodes.push(el('span', { className: 'msg-reactions-strip' }, reactList.join(' ')));
        }

        const hoverActions = !msg.unsent ? el('div', { className: 'msg-hover-actions' }, [
            el('button', {
                type: 'button',
                className: 'icon-btn icon-btn-sm btn-ghost',
                'aria-label': 'React heart to message',
                onClick: () => store.reactToMessage(activeThread.id, msg.id, '❤️'),
            }, '❤️'),
            el('button', {
                type: 'button',
                className: 'icon-btn icon-btn-sm btn-ghost',
                'aria-label': 'Reply to message',
                onClick: () => { activeReplyMsg = msg; store.setTheme(state.theme); },
            }, iconSvg('reply', { size: 14 })),
            el('button', {
                type: 'button',
                className: 'icon-btn icon-btn-sm btn-ghost',
                'aria-label': 'Forward message',
                onClick: () => openForwardModal(activeThread.id, msg.id),
            }, iconSvg('forward', { size: 14 })),
            isOut && msg.text ? el('button', {
                type: 'button',
                className: 'icon-btn icon-btn-sm btn-ghost',
                'aria-label': 'Edit message',
                onClick: () => {
                    const editInput = el('input', { type: 'text', className: 'field-input', value: msg.text, 'aria-label': 'Edit message text' });
                    openModal({
                        title: 'Edit Message',
                        body: el('form', {
                            className: 'login-form',
                            onSubmit: (e) => {
                                e.preventDefault();
                                store.editMessage(activeThread.id, msg.id, editInput.value);
                                closeModal();
                            },
                        }, [editInput, el('button', { type: 'submit', className: 'btn btn-primary btn-block' }, 'Save')]),
                    });
                },
            }, iconSvg('edit', { size: 14 })) : null,
            isOut ? el('button', {
                type: 'button',
                className: 'icon-btn icon-btn-sm btn-ghost',
                'aria-label': 'Unsend message',
                onClick: () => store.unsendMessage(activeThread.id, msg.id),
            }, iconSvg('trash', { size: 14 })) : null,
        ]) : null;

        return el('div', { className: `msg-row${isOut ? ' outgoing' : ''}`, dataset: { msgId: msg.id } }, [
            !isOut ? avatarEl(sender, { size: 'xs' }) : null,
            el('div', { className: 'msg-col' }, [
                activeThread.isGroup && !isOut ? el('span', { className: 'msg-sender-label' }, sender.name) : null,
                ...contentNodes,
            ]),
            hoverActions,
        ]);
    });

    const msgScroll = el('div', { className: 'messenger-messages-scroll' }, [
        ...msgNodes,
        activeThread.seenBy?.length ? el('div', { className: 'msg-seen-row' }, `Seen by ${activeThread.seenBy.map((id) => state.users[id]?.name?.split(' ')[0]).filter(Boolean).join(', ')}`) : null,
    ]);

    const centerPane = el('section', {
        className: `messenger-pane-center chat-theme-${activeThread.theme || 'classic'}`,
        'aria-label': `Conversation with ${peer.name}`,
    }, [
        el('div', { className: 'messenger-conv-header' }, [
            el('div', { className: 'post-author-row' }, [
                avatarEl(peer, { size: 'md', showOnline: !activeThread.isGroup && peer.online }),
                el('div', {}, [
                    el('div', { style: 'font-weight:700;font-size:15px;' }, peer.name),
                    el('div', { className: 'search-result-meta' }, activeThread.isGroup
                        ? `${activeThread.participants.length} participants`
                        : (peer.online ? 'Active now' : 'Offline')),
                ]),
            ]),
            el('div', { style: 'display:flex;gap:6px;' }, [
                el('button', {
                    type: 'button',
                    id: 'messenger-voice-call-btn',
                    className: 'icon-btn icon-btn-sm btn-ghost',
                    'aria-label': `Start voice call with ${peer.name}`,
                    onClick: () => openCallModal({ peerName: peer.name, peerAvatar: peer.avatar, video: false }),
                }, iconSvg('phone', { size: 18, color: 'var(--chat-accent)' })),
                el('button', {
                    type: 'button',
                    id: 'messenger-video-call-btn',
                    className: 'icon-btn icon-btn-sm btn-ghost',
                    'aria-label': `Start video call with ${peer.name}`,
                    onClick: () => openCallModal({ peerName: peer.name, peerAvatar: peer.avatar, video: true }),
                }, iconSvg('videoCall', { size: 18, color: 'var(--chat-accent)' })),
                el('button', {
                    type: 'button',
                    className: `icon-btn icon-btn-sm btn-ghost${showInfoDrawer ? ' active' : ''}`,
                    'aria-label': 'Toggle conversation info',
                    onClick: () => { showInfoDrawer = !showInfoDrawer; store.setTheme(state.theme); },
                }, iconSvg('info', { size: 18, color: 'var(--chat-accent)' })),
            ]),
        ]),
        msgScroll,
        createMessengerComposer({
            thread: activeThread,
            replyTarget: activeReplyMsg,
            onClearReply: () => { activeReplyMsg = null; store.setTheme(state.theme); },
            onSend: (payload) => {
                store.sendMessage(activeThread.id, payload);
                activeReplyMsg = null;
                setTimeout(() => store.receiveSimulatedReply(activeThread.id), 700);
            },
        }),
    ]);

    setTimeout(() => { msgScroll.scrollTop = msgScroll.scrollHeight; }, 0);

    return el('div', { className: `messenger-layout${showInfoDrawer ? '' : ' info-closed'}` }, [
        leftPane,
        centerPane,
        showInfoDrawer ? renderMessengerInfoDrawer({
            thread: activeThread,
            peer,
            searchTerm: inChatSearch,
            onSearchChange: (val) => { inChatSearch = val; store.setTheme(state.theme); },
        }) : null,
    ]);
}
