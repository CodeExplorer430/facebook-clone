/**
 * Full-Page 3-Pane Facebook Messenger (#/messages and #/messages/:threadId).
 * Returns { node, cleanup } to tear down MediaRecorder, audio playback, and typing timers cleanly.
 */

import { store } from '../state/store.js';
import { navigateTo } from '../router.js';
import { el, avatarEl, formatRelativeTime } from '../utils/dom.js';
import { requestViewRender } from '../utils/renderBus.js';
import { iconSvg } from '../utils/icons.js';
import { t } from '../utils/i18n.js';
import { openModal, closeModal, showToast } from '../components/modals.js';
import { openCallModal } from '../components/callModal.js';
import { createMessengerComposer } from '../components/messengerComposer.js';
import { renderMessengerInfoDrawer } from '../components/messengerInfo.js';
import { renderMessageList, stopActiveVoicePlayback } from '../components/messengerMessages.js';

let listFilter = 'inbox';
let listSearch = '';
let inChatSearch = '';
let showInfoDrawer = null;
let lastViewportCompact = null;
let activeReplyMsg = null;
let lastThreadId = null;
const typingMessengerThreads = new Set();

function resolveThreadDisplay(thread, state) {
    if (thread.isGroup) {
        const firstOther = thread.participants.find((id) => id !== state.currentUserId);
        const avatar = state.users[firstOther]?.avatar || './images/avatars/user2.jpg';
        return { id: thread.id, name: thread.name || 'Group Chat', avatar, online: true };
    }
    const otherId = (thread.participants || []).find((id) => id !== state.currentUserId) || thread.userId;
    const u = state.users[otherId] || state.users[state.currentUserId];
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

export function renderMessagesView(threadParam = null) {
    const state = store.getState();
    const locale = state.locale || 'en';
    const showActive = state.settings?.showActiveStatus !== false;
    const allThreads = Object.values(state.threads)
        .filter((t) => (t.participants || [t.userId]).includes(state.currentUserId))
        .sort((a, b) => {
            const aTs = a.messages[a.messages.length - 1]?.createdAt || 0;
            const bTs = b.messages[b.messages.length - 1]?.createdAt || 0;
            return bTs - aTs;
        });

    const filteredThreads = allThreads.filter((t) => {
        if (listFilter === 'archived') return Boolean(t.archived);
        if (t.archived) return false;
        if (listFilter === 'unread') return t.unread > 0;
        if (listFilter === 'groups') return Boolean(t.isGroup);
        return true;
    }).filter((t) => {
        const q = listSearch.trim().toLowerCase();
        if (!q) return true;
        const peer = resolveThreadDisplay(t, state);
        return peer.name.toLowerCase().includes(q) || t.messages.some((m) => (m.text || '').toLowerCase().includes(q));
    });

    const activeThread = (threadParam && state.threads[threadParam]) || filteredThreads[0] || allThreads[0] || null;
    const activeId = activeThread?.id || null;
    if (activeId !== lastThreadId) {
        lastThreadId = activeId;
        activeReplyMsg = null;
        inChatSearch = '';
    }
    store.setActiveMessengerThread(activeId);

    if (activeThread && activeThread.unread > 0) {
        setTimeout(() => store.markThreadRead(activeThread.id), 0);
    }

    const leftPane = el('aside', { className: 'messenger-pane-left', 'aria-label': 'Conversations list' }, [
        el('div', { className: 'messenger-left-top' }, [
            el('div', { style: 'display:flex;align-items:center;justify-content:space-between;' }, [
                el('h1', { style: 'font-size:22px;' }, t('chatsTitle', {}, locale)),
                el('button', {
                    type: 'button',
                    id: 'new-group-chat-btn',
                    className: 'icon-btn icon-btn-sm',
                    'aria-label': 'Create new group chat',
                    title: 'New Group Chat',
                    onClick: openCreateGroupChatModal,
                }, iconSvg('plus', { size: 17 })),
            ]),
            el('input', {
                type: 'search',
                className: 'field-input',
                dataset: { focusKey: 'msg-list-search' },
                style: 'border-radius:999px;padding:8px 12px;font-size:13.5px;',
                placeholder: t('searchMessenger', {}, locale),
                value: listSearch,
                'aria-label': 'Search Messenger conversations',
                onInput: (e) => { listSearch = e.target.value; requestViewRender(); },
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
                onClick: () => { listFilter = tab.id; requestViewRender(); },
            }, tab.label))),
        ]),
        el('div', { className: 'messenger-thread-list' }, filteredThreads.length
            ? filteredThreads.map((t) => {
                const peer = resolveThreadDisplay(t, state);
                const last = t.messages[t.messages.length - 1];
                const preview = !last ? 'No messages yet'
                    : last.unsent ? 'Message unsent'
                        : last.image ? 'Sent a photo'
                            : last.voice ? 'Sent a voice note'
                                : last.file ? `Sent ${last.file.name}` : last.text;
                return el('button', {
                    type: 'button',
                    className: `thread-row${activeThread?.id === t.id ? ' active' : ''}${t.unread ? ' unread' : ''}`,
                    onClick: () => {
                        activeReplyMsg = null;
                        navigateTo('messages', t.id);
                    },
                }, [
                    avatarEl(peer, { size: 'md', showOnline: showActive && !t.isGroup && peer.online }),
                    el('div', { className: 'thread-row-body' }, [
                        el('div', { className: 'thread-row-title' }, [
                            el('span', { style: 'overflow:hidden;text-overflow:ellipsis;white-space:nowrap;' }, peer.name),
                            last ? el('span', { style: 'font-size:11.5px;color:var(--text-secondary);font-weight:400;' }, formatRelativeTime(last.createdAt)) : null,
                        ]),
                        el('div', { className: 'thread-row-preview' }, preview),
                    ]),
                    t.unread ? el('span', { className: 'unread-dot', 'aria-label': 'Unread' }) : null,
                ]);
            })
            : el('p', { className: 'empty-state', style: 'padding:20px;' }, 'No conversations match this filter.')
        ),
    ]);

    if (!activeThread) {
        return {
            node: el('div', { className: 'messenger-layout info-closed' }, [
                leftPane,
                el('section', { className: 'messenger-pane-center empty-state' }, 'Select a conversation or create a group chat.'),
            ]),
            cleanup: () => { store.setActiveMessengerThread(null); stopActiveVoicePlayback(); },
        };
    }

    const peer = resolveThreadDisplay(activeThread, state);
    const searchQ = inChatSearch.trim().toLowerCase();
    const isBlocked = !activeThread.isGroup && (state.blockedUserIds || []).includes(activeThread.userId);
    const msgNodes = renderMessageList({
        thread: activeThread,
        peer,
        state,
        searchQ,
        onReply: (msg) => { activeReplyMsg = msg; requestViewRender(); },
        resolveThreadDisplay,
    });

    const msgScroll = el('div', { className: 'messenger-messages-scroll' }, [
        ...msgNodes,
        typingMessengerThreads.has(activeThread.id) ? el('div', { className: 'chat-typing' }, `${peer.name.split(' ')[0]} is typing...`) : null,
        activeThread.seenBy?.length ? el('div', { className: 'msg-seen-row' }, `Seen by ${activeThread.seenBy.map((id) => state.users[id]?.name?.split(' ')[0]).filter(Boolean).join(', ')}`) : null,
    ]);

    const replyTimers = [];
    const composer = isBlocked
        ? {
            node: el('div', { className: 'messenger-reply-banner', style: 'justify-content:center;padding:12px;' }, `You blocked ${peer.name}. Unblock in Chat Info to message again.`),
            cleanup: () => {},
        }
        : createMessengerComposer({
            thread: activeThread,
            replyTarget: activeReplyMsg,
            onClearReply: () => { activeReplyMsg = null; requestViewRender(); },
            onSend: (payload) => {
                const gen = store.getResetGeneration();
                const res = store.sendMessage(activeThread.id, payload);
                if (!res.ok) { if (res.error) showToast(res.error); return; }
                activeReplyMsg = null;
                typingMessengerThreads.add(activeThread.id);
                requestViewRender();
                const t = setTimeout(() => {
                    typingMessengerThreads.delete(activeThread.id);
                    store.receiveSimulatedReply(activeThread.id, gen);
                }, 700);
                replyTimers.push(t);
            },
        });

    const isCompactViewport = typeof window !== 'undefined' && window.innerWidth <= 1040;
    if (showInfoDrawer === null || lastViewportCompact !== isCompactViewport) {
        showInfoDrawer = !isCompactViewport;
        lastViewportCompact = isCompactViewport;
    }

    const centerPane = el('section', {
        className: `messenger-pane-center chat-theme-${activeThread.theme || 'classic'}`,
        'aria-label': `Conversation with ${peer.name}`,
    }, [
        el('div', { className: 'messenger-conv-header' }, [
            el('div', { className: 'post-author-row' }, [
                avatarEl(peer, { size: 'md', showOnline: showActive && !activeThread.isGroup && peer.online }),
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
                    'aria-pressed': String(showInfoDrawer),
                    onClick: () => { showInfoDrawer = !showInfoDrawer; requestViewRender(); },
                }, iconSvg('info', { size: 18, color: 'var(--chat-accent)' })),
            ]),
        ]),
        msgScroll,
        composer.node,
    ]);

    setTimeout(() => { msgScroll.scrollTop = msgScroll.scrollHeight; }, 0);

    return {
        node: el('div', { className: `messenger-layout${showInfoDrawer ? '' : ' info-closed'}` }, [
            leftPane,
            centerPane,
            showInfoDrawer ? renderMessengerInfoDrawer({
                thread: activeThread,
                peer,
                searchTerm: inChatSearch,
                isOpenMobile: showInfoDrawer,
                onCloseDrawer: () => { showInfoDrawer = false; requestViewRender(); },
                onSearchChange: (val) => { inChatSearch = val; requestViewRender(); },
            }) : null,
        ]),
        cleanup: () => {
            composer.cleanup();
            stopActiveVoicePlayback();
            for (const t of replyTimers) clearTimeout(t);
        },
    };
}
