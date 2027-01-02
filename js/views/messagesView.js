/**
 * Full-Page 3-Pane Facebook Messenger (#/messages and #/messages/:threadId).
 * Returns { node, cleanup } to tear down MediaRecorder, audio playback, and typing timers cleanly.
 */

import { store } from '../state/store.js';
import { getThreadPeerId } from '../state/messengerActions.js';
import { navigateTo, parseHash } from '../router.js';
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
let mobileListOpen = true;
let lastViewportCompact = null;
let activeReplyMsg = null;
let lastThreadId = null;
let lastResetGen = -1;
let lastScrolledThread = null;
let lastScrolledCount = -1;
const scrollPosByThread = new Map();
const typingMessengerThreads = new Set();
const manualUnreadThreads = new Set();
const activeReplyTimers = new Map();

function syncResetGeneration() {
    const gen = store.getResetGeneration();
    if (gen === lastResetGen) return;
    lastResetGen = gen;
    listFilter = 'inbox';
    listSearch = '';
    inChatSearch = '';
    showInfoDrawer = null;
    mobileListOpen = true;
    activeReplyMsg = null;
    lastThreadId = null;
    lastScrolledThread = null;
    lastScrolledCount = -1;
    scrollPosByThread.clear();
    typingMessengerThreads.clear();
    manualUnreadThreads.clear();
    for (const timer of activeReplyTimers.values()) clearTimeout(timer);
    activeReplyTimers.clear();
}

function resolveThreadDisplay(thread, state) {
    if (thread.isGroup) {
        const blocked = new Set(state.blockedUserIds || []);
        const firstOther = thread.participants.find((id) => id !== state.currentUserId && !blocked.has(id));
        const avatar = (firstOther && state.users[firstOther]?.avatar) || state.users[state.currentUserId]?.avatar || './images/avatars/user1.jpg';
        return { id: thread.id, name: thread.name || 'Group Chat', avatar, online: true };
    }
    const otherId = getThreadPeerId(thread, state.currentUserId);
    const u = (otherId && state.users[otherId]) || state.users[state.currentUserId];
    const nick = thread.nicknames?.[u.id];
    return { id: u.id, name: nick || u.name, avatar: u.avatar, online: u.online };
}

function openCreateGroupChatModal() {
    const state = store.getState();
    const blocked = new Set(state.blockedUserIds || []);
    const friends = Object.values(state.users).filter((u) => u.id !== state.currentUserId && !blocked.has(u.id));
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
    syncResetGeneration();
    const state = store.getState();
    const locale = state.locale || 'en';
    const showActive = state.settings?.showActiveStatus !== false;
    const allThreads = Object.values(state.threads)
        .filter((th) => (th.participants || [th.userId]).includes(state.currentUserId))
        .sort((a, b) => {
            const aTs = a.messages[a.messages.length - 1]?.createdAt || 0;
            const bTs = b.messages[b.messages.length - 1]?.createdAt || 0;
            return bTs - aTs;
        });

    const filteredThreads = allThreads.filter((th) => {
        if (listFilter === 'archived') return Boolean(th.archived);
        if (th.archived) return false;
        if (listFilter === 'unread') return th.unread > 0;
        if (listFilter === 'groups') return Boolean(th.isGroup);
        return true;
    }).filter((th) => {
        const q = listSearch.trim().toLowerCase();
        if (!q) return true;
        const peer = resolveThreadDisplay(th, state);
        return peer.name.toLowerCase().includes(q) || th.messages.some((m) => (m.text || '').toLowerCase().includes(q));
    });

    const requestedThread = threadParam && allThreads.find((th) => th.id === threadParam);
    const activeThread = requestedThread || (listFilter === 'unread' ? null : filteredThreads[0]) || null;
    const activeId = activeThread?.id || null;
    if (activeId !== lastThreadId) {
        if (lastThreadId) manualUnreadThreads.delete(lastThreadId);
        lastThreadId = activeId;
        activeReplyMsg = null;
        inChatSearch = '';
    }
    store.setActiveMessengerThread(activeId);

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
                { id: 'inbox', label: t('inbox', {}, locale) },
                { id: 'unread', label: t('unread', {}, locale) },
                { id: 'groups', label: t('groups', {}, locale) },
                { id: 'archived', label: t('archived', {}, locale) },
            ].map((tab) => el('button', {
                type: 'button',
                className: `pill${listFilter === tab.id ? ' active' : ''}`,
                'aria-pressed': String(listFilter === tab.id),
                style: 'padding:4px 10px;font-size:12.5px;',
                onClick: () => {
                    listFilter = tab.id;
                    if (threadParam) navigateTo('messages');
                    else requestViewRender();
                },
            }, tab.label))),
        ]),
        el('div', { className: 'messenger-thread-list' }, filteredThreads.length
            ? filteredThreads.map((th) => {
                const peer = resolveThreadDisplay(th, state);
                const last = th.messages[th.messages.length - 1];
                const preview = !last ? 'No messages yet'
                    : last.unsent ? 'Message unsent'
                        : last.image ? 'Sent a photo'
                            : last.voice ? 'Sent a voice note'
                                : last.offer ? `Offer $${last.offer.amount} (${last.offer.status})`
                                    : last.file ? `Sent ${last.file.name}` : last.text;
                return el('button', {
                    type: 'button',
                    className: `thread-row${activeThread?.id === th.id ? ' active' : ''}${th.unread ? ' unread' : ''}`,
                    onClick: () => {
                        activeReplyMsg = null;
                        manualUnreadThreads.delete(th.id);
                        mobileListOpen = false;
                        if (typeof window !== 'undefined' && window.innerWidth <= 1040) showInfoDrawer = false;
                        navigateTo('messages', th.id);
                    },
                }, [
                    avatarEl(peer, { size: 'md', showOnline: showActive && !th.isGroup && !(state.blockedUserIds || []).includes(getThreadPeerId(th, state.currentUserId)) && peer.online }),
                    el('div', { className: 'thread-row-body' }, [
                        el('div', { className: 'thread-row-title' }, [
                            el('span', { style: 'overflow:hidden;text-overflow:ellipsis;white-space:nowrap;' }, peer.name),
                            last ? el('span', { style: 'font-size:11.5px;color:var(--text-secondary);font-weight:400;' }, formatRelativeTime(last.createdAt)) : null,
                        ]),
                        el('div', { className: 'thread-row-preview' }, preview),
                    ]),
                    th.unread ? el('span', { className: 'unread-dot', 'aria-label': 'Unread' }) : null,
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
    const peerId = getThreadPeerId(activeThread, state.currentUserId);
    const searchQ = inChatSearch.trim().toLowerCase();
    const isBlocked = !activeThread.isGroup && Boolean(peerId) && (state.blockedUserIds || []).includes(peerId);
    if (isBlocked) typingMessengerThreads.delete(activeThread.id);
    const msgNodes = renderMessageList({
        thread: activeThread,
        peer,
        state,
        searchQ,
        onReply: (msg) => { activeReplyMsg = msg; requestViewRender(); },
        resolveThreadDisplay,
    });

    const seenOthers = (activeThread.seenBy || [])
        .filter((id) => id !== state.currentUserId && !(state.blockedUserIds || []).includes(id))
        .map((id) => state.users[id]?.name?.split(' ')[0])
        .filter(Boolean);

    const msgScroll = el('div', {
        className: 'messenger-messages-scroll',
        onScroll: () => scrollPosByThread.set(activeThread.id, msgScroll.scrollTop),
    }, [
        ...msgNodes,
        !isBlocked && typingMessengerThreads.has(activeThread.id) ? el('div', { className: 'chat-typing' }, `${peer.name.split(' ')[0]} is typing...`) : null,
        seenOthers.length ? el('div', { className: 'msg-seen-row' }, `Seen by ${seenOthers.join(', ')}`) : null,
    ]);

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
                manualUnreadThreads.delete(activeThread.id);
                activeReplyMsg = null;
                typingMessengerThreads.add(activeThread.id);
                const res = store.sendMessage(activeThread.id, payload);
                if (!res.ok) {
                    typingMessengerThreads.delete(activeThread.id);
                    if (res.error) showToast(res.error);
                    return false;
                }
                const prevTimer = activeReplyTimers.get(activeThread.id);
                if (prevTimer) clearTimeout(prevTimer);
                const timer = setTimeout(() => {
                    activeReplyTimers.delete(activeThread.id);
                    typingMessengerThreads.delete(activeThread.id);
                    const prevLen = store.getState().threads[activeThread.id]?.messages?.length ?? -1;
                    store.receiveSimulatedReply(activeThread.id, gen);
                    const onMessages = typeof window !== 'undefined' && parseHash(window.location.hash).name === 'messages';
                    if (gen === store.getResetGeneration() && onMessages && (store.getState().threads[activeThread.id]?.messages?.length ?? -1) === prevLen) {
                        requestViewRender();
                    }
                }, 700);
                activeReplyTimers.set(activeThread.id, timer);
                return true;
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
                el('button', {
                    type: 'button',
                    className: 'icon-btn icon-btn-sm btn-ghost mobile-chats-toggle',
                    'aria-label': mobileListOpen ? 'Hide chats list' : 'Show chats list',
                    'aria-pressed': String(mobileListOpen),
                    onClick: () => { mobileListOpen = !mobileListOpen; requestViewRender(); },
                }, iconSvg(mobileListOpen ? 'chevronLeft' : 'messenger', { size: 17, color: 'var(--chat-accent)' })),
                avatarEl(peer, { size: 'md', showOnline: showActive && !activeThread.isGroup && !isBlocked && peer.online }),
                el('div', {}, [
                    el('div', { style: 'font-weight:700;font-size:15px;' }, peer.name),
                    el('div', { className: 'search-result-meta' }, activeThread.isGroup
                        ? `${activeThread.participants.length} participants`
                        : (showActive && !isBlocked && peer.online ? 'Active now' : 'Offline')),
                ]),
            ]),
            el('div', { style: 'display:flex;gap:6px;' }, [
                el('button', {
                    type: 'button',
                    id: 'messenger-voice-call-btn',
                    className: 'icon-btn icon-btn-sm btn-ghost',
                    disabled: isBlocked || null,
                    'aria-label': `Start voice call with ${peer.name}`,
                    onClick: () => { if (!isBlocked) openCallModal({ peerName: peer.name, peerAvatar: peer.avatar, video: false }); },
                }, iconSvg('phone', { size: 18, color: 'var(--chat-accent)' })),
                el('button', {
                    type: 'button',
                    id: 'messenger-video-call-btn',
                    className: 'icon-btn icon-btn-sm btn-ghost',
                    disabled: isBlocked || null,
                    'aria-label': `Start video call with ${peer.name}`,
                    onClick: () => { if (!isBlocked) openCallModal({ peerName: peer.name, peerAvatar: peer.avatar, video: true }); },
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

    const msgCount = activeThread.messages.length;
    const shouldStickBottom = lastScrolledThread !== activeThread.id || lastScrolledCount !== msgCount;
    const needsMarkRead = activeThread.unread > 0 && !manualUnreadThreads.has(activeThread.id);
    const savedTop = scrollPosByThread.get(activeThread.id);
    const scrollTimer = setTimeout(() => {
        if (!msgScroll.isConnected) return;
        if (shouldStickBottom) {
            lastScrolledThread = activeThread.id;
            lastScrolledCount = msgCount;
            msgScroll.scrollTop = msgScroll.scrollHeight;
            scrollPosByThread.set(activeThread.id, msgScroll.scrollTop);
        } else if (savedTop !== undefined) {
            msgScroll.scrollTop = savedTop;
        }
        if (needsMarkRead) store.markThreadRead(activeThread.id);
    }, 0);

    return {
        node: el('div', { className: `messenger-layout${showInfoDrawer ? '' : ' info-closed'}${mobileListOpen ? '' : ' mobile-list-collapsed'}` }, [
            leftPane,
            centerPane,
            showInfoDrawer ? renderMessengerInfoDrawer({
                thread: activeThread,
                peer,
                searchTerm: inChatSearch,
                isOpenMobile: showInfoDrawer,
                onCloseDrawer: () => { showInfoDrawer = false; requestViewRender(); },
                onSearchChange: (val) => { inChatSearch = val; requestViewRender(); },
                onMarkUnread: () => { manualUnreadThreads.add(activeThread.id); },
            }) : null,
        ]),
        cleanup: () => {
            clearTimeout(scrollTimer);
            composer.cleanup();
            stopActiveVoicePlayback();
            if (typeof window !== 'undefined' && parseHash(window.location.hash).name !== 'messages') {
                manualUnreadThreads.clear();
            }
        },
    };
}
