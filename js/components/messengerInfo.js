/**
 * Right-pane Messenger Chat Info & Customization Drawer:
 * Search in conversation, Chat Themes, Quick Emoji, Nicknames, Shared Media/Files, Mute/Archive/Delete.
 */

import { store } from '../state/store.js';
import { CHAT_THEMES } from '../state/messengerActions.js';
import { el, avatarEl } from '../utils/dom.js';
import { iconSvg } from '../utils/icons.js';
import { confirmDialog, openLightbox, showToast } from './modals.js';

const QUICK_EMOJIS = ['👍', '❤️', '🔥', '🎉', '☕', '😂', '🚀'];

export function renderMessengerInfoDrawer({ thread, peer, searchTerm, onSearchChange }) {
    const state = store.getState();
    const sharedPhotos = (thread.messages || []).filter((m) => m.image && !m.unsent);
    const sharedFiles = (thread.messages || []).filter((m) => m.file && !m.unsent);

    const searchInput = el('input', {
        type: 'search',
        className: 'field-input',
        style: 'padding:7px 12px;font-size:13px;border-radius:999px;',
        placeholder: 'Search in conversation...',
        value: searchTerm,
        'aria-label': 'Search in conversation',
        onInput: (event) => onSearchChange(event.target.value),
    });

    const nicknameTargetId = thread.isGroup
        ? thread.participants.find((id) => id !== state.currentUserId)
        : thread.userId;
    const nickInput = el('input', {
        type: 'text',
        className: 'field-input',
        style: 'padding:6px 10px;font-size:13px;',
        placeholder: 'Set nickname...',
        value: (thread.nicknames && thread.nicknames[nicknameTargetId]) || '',
        'aria-label': 'Chat nickname',
    });

    return el('aside', { className: 'messenger-pane-right', 'aria-label': 'Chat details and customization' }, [
        el('div', { style: 'display:flex;flex-direction:column;align-items:center;gap:8px;text-align:center;' }, [
            avatarEl(peer, { size: 'lg', showOnline: !thread.isGroup && peer.online }),
            el('h2', { style: 'font-size:17px;' }, thread.isGroup ? thread.name : peer.name),
            el('span', { className: 'search-result-meta' }, thread.isGroup
                ? `${thread.participants.length} members`
                : (peer.online ? 'Active now' : 'Offline')),
            el('div', { style: 'display:flex;gap:8px;margin-top:4px;' }, [
                !thread.isGroup ? el('a', { href: `#/profile/${peer.id}`, className: 'btn btn-secondary', style: 'font-size:13px;min-height:32px;' }, 'Profile') : null,
                el('button', {
                    type: 'button',
                    className: 'btn btn-secondary',
                    style: 'font-size:13px;min-height:32px;',
                    onClick: () => {
                        store.toggleMuteThread(thread.id);
                        showToast(thread.muted ? 'Conversation unmuted.' : 'Conversation muted.');
                    },
                }, [iconSvg('bellOff', { size: 15 }), thread.muted ? 'Unmute' : 'Mute']),
            ]),
        ]),

        el('div', { className: 'info-section' }, [
            el('h3', {}, 'Search in Conversation'),
            searchInput,
        ]),

        el('div', { className: 'info-section' }, [
            el('h3', {}, 'Chat Theme'),
            el('div', { className: 'theme-dots' }, CHAT_THEMES.map((t) => el('button', {
                type: 'button',
                className: `theme-dot${(thread.theme || 'classic') === t.key ? ' active' : ''}`,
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
                ? el('div', { className: 'shared-media-grid' }, sharedPhotos.map((m) =>
                    el('img', {
                        src: m.image,
                        alt: 'Shared chat media',
                        onClick: () => openLightbox(m.image, m.text || 'Shared photo'),
                    })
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
                    store.toggleArchiveThread(thread.id);
                    showToast(thread.archived ? 'Conversation restored to Inbox.' : 'Conversation archived.');
                },
            }, [iconSvg('archive', { size: 15 }), thread.archived ? 'Unarchive chat' : 'Archive chat']),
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
