/**
 * Right-pane Messenger Chat Info & Customization Drawer:
 * Search in conversation, Chat Themes, Quick Emoji, Group Rename & Members,
 * Nicknames, Shared Media/Files, Mark Unread, Mute, Archive, Block, Leave/Delete.
 */

import { store } from '../state/store.js';
import { CHAT_THEMES, getThreadPeerId } from '../state/messengerActions.js';
import { el, avatarEl, isSafeImageUrl } from '../utils/dom.js';
import { iconSvg } from '../utils/icons.js';
import { confirmDialog, openLightbox, showToast } from './modals.js';

const QUICK_EMOJIS = ['👍', '❤️', '🔥', '🎉', '☕', '😂', '🚀'];
const renameDrafts = new Map();
const nickDrafts = new Map();
let lastResetGen = -1;

export function renderMessengerInfoDrawer({ thread, peer, searchTerm, onSearchChange, isOpenMobile = false, onCloseDrawer = null, onMarkUnread = null }) {
    const gen = store.getResetGeneration();
    if (gen !== lastResetGen) {
        lastResetGen = gen;
        renameDrafts.clear();
        nickDrafts.clear();
    }
    const state = store.getState();
    const sharedPhotos = (thread.messages || []).filter((m) => m.image && !m.unsent && isSafeImageUrl(m.image));
    const sharedFiles = (thread.messages || []).filter((m) => m.file && !m.unsent);
    const peerId = thread.isGroup ? null : getThreadPeerId(thread, state.currentUserId);
    const isBlocked = Boolean(peerId) && (state.blockedUserIds || []).includes(peerId);
    const showActive = state.settings?.showActiveStatus !== false;

    const searchInput = el('input', {
        type: 'search',
        className: 'field-input',
        dataset: { focusKey: 'msg-inchat-search' },
        style: 'padding:7px 12px;font-size:13px;border-radius:999px;',
        placeholder: 'Search in conversation...',
        value: searchTerm,
        'aria-label': 'Search in conversation',
        onInput: (event) => onSearchChange(event.target.value),
    });

    const renameInput = thread.isGroup ? el('input', {
        type: 'text',
        className: 'field-input',
        dataset: { focusKey: `msg-rename-${thread.id}` },
        style: 'padding:6px 10px;font-size:13px;',
        value: renameDrafts.has(thread.id) ? renameDrafts.get(thread.id) : (thread.name || ''),
        placeholder: 'Group name...',
        'aria-label': 'Rename group chat',
        onInput: (e) => renameDrafts.set(thread.id, e.target.value),
    }) : null;

    const nicknameTargetId = thread.isGroup ? null : peerId;
    const nickKey = `${thread.id}:${nicknameTargetId}`;
    const nickInput = nicknameTargetId ? el('input', {
        type: 'text',
        className: 'field-input',
        dataset: { focusKey: `msg-nick-${thread.id}` },
        style: 'padding:6px 10px;font-size:13px;',
        placeholder: 'Set nickname...',
        value: nickDrafts.has(nickKey) ? nickDrafts.get(nickKey) : ((thread.nicknames && thread.nicknames[nicknameTargetId]) || ''),
        'aria-label': 'Chat nickname',
        onInput: (e) => nickDrafts.set(nickKey, e.target.value),
    }) : null;

    return el('aside', {
        className: `messenger-pane-right${isOpenMobile ? ' drawer-open' : ''}`,
        'aria-label': 'Chat details and customization',
    }, [
        onCloseDrawer ? el('div', { className: 'drawer-mobile-close' }, [
            el('button', { type: 'button', className: 'icon-btn icon-btn-sm btn-ghost', 'aria-label': 'Close info panel', onClick: onCloseDrawer }, iconSvg('close', { size: 16 })),
        ]) : null,
        el('div', { style: 'display:flex;flex-direction:column;align-items:center;gap:8px;text-align:center;' }, [
            avatarEl(peer, { size: 'lg', showOnline: showActive && !thread.isGroup && !isBlocked && peer.online }),
            el('h2', { style: 'font-size:17px;' }, thread.isGroup ? (thread.name || 'Group Chat') : peer.name),
            el('span', { className: 'search-result-meta' }, thread.isGroup
                ? `${thread.participants.length} members`
                : (showActive && !isBlocked && peer.online ? 'Active now' : 'Offline')),
            el('div', { style: 'display:flex;gap:8px;margin-top:4px;flex-wrap:wrap;justify-content:center;' }, [
                !thread.isGroup ? el('a', { href: `#/profile/${peer.id}`, className: 'btn btn-secondary', style: 'font-size:13px;min-height:32px;' }, 'Profile') : null,
                el('button', {
                    type: 'button',
                    className: 'btn btn-secondary',
                    style: 'font-size:13px;min-height:32px;',
                    onClick: () => {
                        const wasMuted = Boolean(thread.muted);
                        store.toggleMuteThread(thread.id);
                        showToast(wasMuted ? 'Conversation unmuted.' : 'Conversation muted.');
                    },
                }, [iconSvg('bellOff', { size: 15 }), thread.muted ? 'Unmute' : 'Mute']),
            ]),
        ]),

        el('div', { className: 'info-section' }, [
            el('h3', {}, 'Search in Conversation'),
            searchInput,
        ]),

        thread.isGroup ? el('div', { className: 'info-section' }, [
            el('h3', {}, 'Group Name'),
            el('form', {
                style: 'display:flex;gap:6px;',
                onSubmit: (event) => {
                    event.preventDefault();
                    if (!renameInput.value.trim()) return;
                    renameDrafts.delete(thread.id);
                    store.renameGroupChat(thread.id, renameInput.value);
                    showToast('Group name updated.');
                },
            }, [
                renameInput,
                el('button', { type: 'submit', className: 'btn btn-secondary', style: 'min-height:32px;font-size:13px;' }, 'Save'),
            ]),
        ]) : null,

        thread.isGroup ? el('div', { className: 'info-section' }, [
            el('h3', {}, `Members (${thread.participants.length})`),
            el('div', { style: 'display:flex;flex-direction:column;gap:6px;' }, thread.participants.map((uid) => {
                const u = state.users[uid];
                if (!u) return null;
                const memberBlocked = (state.blockedUserIds || []).includes(u.id);
                return el('a', { href: `#/profile/${u.id}`, className: 'side-item', style: 'padding:4px 6px;' }, [
                    avatarEl(u, { size: 'xs', showOnline: showActive && !memberBlocked && u.online }),
                    el('span', { style: 'font-size:13.5px;' }, u.name),
                ]);
            })),
        ]) : null,

        el('div', { className: 'info-section' }, [
            el('h3', {}, 'Chat Theme'),
            el('div', { className: 'theme-dots' }, CHAT_THEMES.map((t) => el('button', {
                type: 'button',
                className: `theme-dot${(thread.theme || 'classic') === t.key ? ' active' : ''}`,
                'aria-pressed': String((thread.theme || 'classic') === t.key),
                style: `background:${t.accent};`,
                title: t.label,
                'aria-label': `Set theme ${t.label}`,
                onClick: () => store.setChatTheme(thread.id, t.key),
            }))),
        ]),

        el('div', { className: 'info-section' }, [
            el('h3', {}, 'Quick Reaction Emoji'),
            el('div', { style: 'display:flex;gap:6px;flex-wrap:wrap;' }, QUICK_EMOJIS.map((em) => el('button', {
                type: 'button',
                className: `pill${(thread.quickEmoji || '👍') === em ? ' active' : ''}`,
                'aria-pressed': String((thread.quickEmoji || '👍') === em),
                style: 'padding:4px 10px;',
                'aria-label': `Set quick emoji ${em}`,
                onClick: () => store.setChatQuickEmoji(thread.id, em),
            }, em))),
        ]),

        nicknameTargetId ? el('div', { className: 'info-section' }, [
            el('h3', {}, 'Nickname'),
            el('form', {
                style: 'display:flex;gap:6px;',
                onSubmit: (event) => {
                    event.preventDefault();
                    nickDrafts.delete(nickKey);
                    store.setChatNickname(thread.id, nicknameTargetId, nickInput.value);
                    showToast('Nickname updated.');
                },
            }, [
                nickInput,
                el('button', { type: 'submit', className: 'btn btn-secondary', style: 'min-height:32px;font-size:13px;' }, 'Save'),
            ]),
        ]) : null,

        el('div', { className: 'info-section' }, [
            el('h3', {}, `Shared Media (${sharedPhotos.length})`),
            sharedPhotos.length
                ? el('div', { className: 'shared-media-grid' }, sharedPhotos.map((m, idx) =>
                    el('button', {
                        type: 'button',
                        className: 'media-thumb-btn',
                        'aria-label': `Open shared photo ${idx + 1}`,
                        onClick: () => openLightbox(sharedPhotos.map((p) => p.image), m.text || 'Shared photo', idx),
                    }, el('img', { src: m.image, alt: 'Shared chat media', loading: 'lazy', decoding: 'async' }))
                ))
                : el('p', { className: 'search-result-meta' }, 'No shared photos yet.'),
        ]),

        sharedFiles.length ? el('div', { className: 'info-section' }, [
            el('h3', {}, `Shared Files (${sharedFiles.length})`),
            ...sharedFiles.map((m) => el('div', { className: 'msg-file-card', style: 'margin-bottom:6px;' }, [
                iconSvg('paperclip', { size: 15 }),
                el('span', {}, `${m.file.name} (${m.file.size})`),
            ])),
        ]) : null,

        el('div', { className: 'info-section', style: 'display:flex;flex-direction:column;gap:6px;' }, [
            el('h3', {}, 'Privacy & Support'),
            el('button', {
                type: 'button',
                className: 'btn btn-secondary btn-block',
                onClick: () => {
                    onMarkUnread?.();
                    store.markThreadUnread(thread.id);
                    showToast('Marked conversation as unread.');
                },
            }, 'Mark as unread'),
            el('button', {
                type: 'button',
                className: 'btn btn-secondary btn-block',
                onClick: () => {
                    const wasArchived = Boolean(thread.archived);
                    store.toggleArchiveThread(thread.id);
                    showToast(wasArchived ? 'Conversation restored to Inbox.' : 'Conversation archived.');
                },
            }, [iconSvg('archive', { size: 15 }), thread.archived ? 'Unarchive chat' : 'Archive chat']),
            !thread.isGroup && peerId ? el('button', {
                type: 'button',
                className: 'btn btn-secondary btn-block',
                onClick: () => {
                    store.toggleBlockUser(peerId);
                    showToast(isBlocked ? `Unblocked ${peer.name}.` : `Blocked ${peer.name}.`);
                },
            }, isBlocked ? `Unblock ${peer.name.split(' ')[0]}` : `Block ${peer.name.split(' ')[0]}`) : null,
            thread.isGroup ? el('button', {
                type: 'button',
                className: 'btn btn-secondary btn-block',
                onClick: () => confirmDialog({
                    title: 'Leave Group Chat?',
                    message: `Leave "${thread.name || 'Group Chat'}" and remove it from your inbox?`,
                    confirmLabel: 'Leave Group',
                    danger: true,
                    onConfirm: () => { store.leaveGroupChat(thread.id); showToast(`Left "${thread.name || 'Group Chat'}".`); },
                }),
            }, 'Leave group') : null,
            el('button', {
                type: 'button',
                className: 'btn btn-danger btn-block',
                onClick: () => confirmDialog({
                    title: 'Delete Conversation?',
                    message: 'Permanently delete this conversation history from your device?',
                    confirmLabel: 'Delete Chat',
                    danger: true,
                    onConfirm: () => {
                        store.deleteThread(thread.id);
                        showToast('Conversation deleted.');
                    },
                }),
            }, [iconSvg('trash', { size: 15, color: '#fff' }), 'Delete chat']),
        ]),
    ]);
}
