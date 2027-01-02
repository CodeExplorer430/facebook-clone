/**
 * Header Popovers: 2-Column 9-Dot Menu, Messenger Chats (with See All in Messenger),
 * Notifications (per-item read/delete), and Account (with Settings & Privacy).
 */

import { store } from '../state/store.js';
import { getThreadPeerId } from '../state/messengerActions.js';
import { navigateTo, parseHash } from '../router.js';
import { el, clear, avatarEl, formatRelativeTime } from '../utils/dom.js';
import { iconSvg } from '../utils/icons.js';
import { t } from '../utils/i18n.js';
import { confirmDialog, showToast } from './modals.js';
import { openPostComposerModal } from './postComposer.js';
import { openCreateStoryModal } from './stories.js';
import { openShortcutsModal } from './shortcutsModal.js';
import { openCommandPalette } from './commandPalette.js';
import { openCreateGroupModal } from '../views/groupsView.js';
import { openCreateEventModal } from '../views/eventsView.js';
import { openCreatePageModal } from '../views/pagesView.js';
import { openCreateListingModal } from '../views/marketplaceView.js';

let notifFilter = 'all';
let msgFilter = 'inbox';
let msgSearch = '';
let lastResetGen = -1;

function syncPopoverState() {
    const gen = store.getResetGeneration();
    if (gen === lastResetGen) return;
    lastResetGen = gen;
    notifFilter = 'all';
    msgFilter = 'inbox';
    msgSearch = '';
}

function threadPreview(thread) {
    const last = thread.messages[thread.messages.length - 1];
    if (!last) return 'Start a conversation';
    if (last.unsent) return 'Message unsent';
    if (last.image) return '📷 Photo';
    if (last.voice) return '🎤 Voice message';
    if (last.offer) return `🏷️ Offer: $${last.offer.amount} (${last.offer.status})`;
    if (last.file) return `📎 ${last.file.name || 'Attachment'}`;
    return last.text || 'Message';
}

export function renderHeaderPopover(activePopover, closePopovers, rerender) {
    syncPopoverState();
    const root = document.getElementById('popover-root');
    if (!root) return;
    clear(root);
    if (!activePopover) return;

    const state = store.getState();
    const locale = state.locale || 'en';
    const me = state.users[state.currentUserId];
    const showActive = state.settings?.showActiveStatus !== false;
    const panel = el('section', {
        className: `popover-panel${activePopover === 'menu' ? ' menu-popover-wide' : ''}`,
        role: 'region',
        'aria-label': `${activePopover} panel`,
        onClick: (event) => event.stopPropagation(),
    });

    if (activePopover === 'menu') {
        panel.appendChild(el('div', { className: 'popover-header' }, el('h2', {}, 'Menu')));
        const socialEntries = [
            { label: 'Feed', sub: 'Latest updates from friends', route: 'feed', icon: 'home' },
            { label: 'Messenger', sub: 'Full 3-pane chats & calls', route: 'messages', icon: 'messenger' },
            { label: 'Friends', sub: 'Requests, birthdays & suggestions', route: 'friends', icon: 'friends' },
            { label: 'Groups', sub: 'Communities & discussions', route: 'groups', icon: 'groups' },
            { label: 'Marketplace', sub: 'Buy and sell locally', route: 'marketplace', icon: 'marketplace' },
            { label: 'Watch & Reels', sub: 'Videos, live & vertical reels', route: 'watch', icon: 'watch' },
            { label: 'Gaming', sub: 'Live streams & creators', route: 'gaming', icon: 'gaming' },
            { label: 'Events', sub: 'Local meetups & RSVPs', route: 'events', icon: 'calendar' },
            { label: 'Memories', sub: 'On This Day throwbacks', route: 'memories', icon: 'clock' },
            { label: 'Pages', sub: 'Brands, cafes & studios', route: 'pages', icon: 'flag' },
            { label: 'Saved', sub: 'Your bookmarked items', route: 'saved', icon: 'saved' },
        ];
        const createActions = [
            { label: 'Post', icon: 'edit', run: () => openPostComposerModal() },
            { label: 'Story', icon: 'photo', run: () => openCreateStoryModal() },
            { label: 'Group', icon: 'groups', run: () => openCreateGroupModal() },
            { label: 'Event', icon: 'calendar', run: () => openCreateEventModal() },
            { label: 'Page', icon: 'flag', run: () => openCreatePageModal() },
            { label: 'Marketplace Listing', icon: 'marketplace', run: () => openCreateListingModal() },
        ];

        panel.appendChild(el('div', { className: 'menu-two-col' }, [
            el('div', {}, socialEntries.map((entry) => el('button', {
                type: 'button',
                className: 'popover-item',
                onClick: () => {
                    closePopovers();
                    navigateTo(entry.route);
                },
            }, [
                el('span', { className: 'side-icon-circle' }, iconSvg(entry.icon, { size: 18 })),
                el('div', { className: 'popover-item-body' }, [
                    el('div', { className: 'popover-item-title' }, entry.label),
                    el('div', { className: 'popover-item-sub' }, entry.sub),
                ]),
            ]))),
            el('div', { className: 'menu-create-col' }, [
                el('div', { className: 'side-heading', style: 'padding-top:2px;' }, 'Create'),
                ...createActions.map((act) => el('button', {
                    type: 'button',
                    className: 'popover-item',
                    onClick: () => {
                        closePopovers();
                        act.run();
                    },
                }, [
                    el('span', { className: 'side-icon-circle' }, iconSvg(act.icon, { size: 17 })),
                    el('div', { className: 'popover-item-body' }, el('div', { className: 'popover-item-title' }, act.label)),
                ])),
            ]),
        ]));
    } else if (activePopover === 'messenger') {
        panel.appendChild(el('div', { className: 'popover-header' }, [
            el('h2', {}, t('chatsTitle', {}, locale)),
            el('button', {
                type: 'button',
                className: 'btn btn-ghost',
                onClick: () => {
                    closePopovers();
                    navigateTo('messages');
                },
            }, [iconSvg('maximize', { size: 16 }), el('span', {}, 'Full View')]),
        ]));
        panel.appendChild(el('input', {
            type: 'search',
            className: 'field-input',
            dataset: { focusKey: 'popover-msg-search' },
            style: 'margin-bottom:8px;border-radius:999px;padding:7px 12px;font-size:13.5px;',
            placeholder: t('searchMessenger', {}, locale),
            value: msgSearch,
            'aria-label': 'Search Messenger popover',
            onInput: (e) => { msgSearch = e.target.value; rerender(); },
        }));
        panel.appendChild(el('div', { className: 'feed-filter-pills', style: 'margin-bottom:8px;' }, [
            el('button', { type: 'button', className: `pill${msgFilter === 'inbox' ? ' active' : ''}`, 'aria-pressed': String(msgFilter === 'inbox'), onClick: () => { msgFilter = 'inbox'; rerender(); } }, t('inbox', {}, locale)),
            el('button', { type: 'button', className: `pill${msgFilter === 'unread' ? ' active' : ''}`, 'aria-pressed': String(msgFilter === 'unread'), onClick: () => { msgFilter = 'unread'; rerender(); } }, t('unread', {}, locale)),
        ]));

        const q = msgSearch.trim().toLowerCase();
        const blocked = new Set(state.blockedUserIds || []);
        const threads = Object.values(state.threads)
            .filter((th) => !th.archived && (th.participants || [th.userId]).includes(state.currentUserId))
            .filter((th) => th.isGroup || !blocked.has(getThreadPeerId(th, state.currentUserId)))
            .filter((th) => msgFilter === 'inbox' || th.unread > 0)
            .filter((th) => {
                const otherId = getThreadPeerId(th, state.currentUserId);
                const label = th.isGroup ? String(th.name || 'Group Chat') : (state.users[otherId]?.name || '');
                return !q || label.toLowerCase().includes(q);
            })
            .sort((a, b) => (b.messages[b.messages.length - 1]?.createdAt || 0) - (a.messages[a.messages.length - 1]?.createdAt || 0));

        if (!threads.length) {
            panel.appendChild(el('div', { className: 'empty-state', style: 'padding:18px;' }, 'No matching chats.'));
        }
        for (const thread of threads) {
            const otherId = thread.isGroup
                ? (thread.participants.find((id) => id !== state.currentUserId && !blocked.has(id))
                    || thread.participants.find((id) => id !== state.currentUserId))
                : getThreadPeerId(thread, state.currentUserId);
            const peer = thread.isGroup
                ? { name: String(thread.name || 'Group Chat'), avatar: state.users[otherId]?.avatar || './images/avatars/user2.jpg', online: false }
                : (state.users[otherId] || me);
            panel.appendChild(el('button', {
                type: 'button',
                className: `popover-item${thread.unread ? ' unread' : ''}`,
                onClick: () => {
                    closePopovers();
                    if (thread.isGroup || parseHash(window.location.hash).name === 'messages') {
                        navigateTo('messages', thread.id);
                    } else {
                        store.openChat(thread.id);
                    }
                },
            }, [
                avatarEl(peer, { size: 'md', showOnline: showActive && !thread.isGroup && peer.online }),
                el('div', { className: 'popover-item-body' }, [
                    el('div', { className: 'popover-item-title' }, thread.isGroup ? `${peer.name} · Group` : peer.name),
                    el('div', { className: 'popover-item-sub' }, threadPreview(thread)),
                ]),
                thread.unread ? el('span', { className: 'unread-dot', 'aria-label': 'Unread message' }) : null,
            ]));
        }
        panel.appendChild(el('div', { className: 'divider' }));
        panel.appendChild(el('button', {
            type: 'button',
            className: 'btn btn-ghost btn-block',
            style: 'color:var(--fb-blue-text, var(--fb-blue));',
            onClick: () => {
                closePopovers();
                navigateTo('messages');
            },
        }, 'See all in Messenger'));
    } else if (activePopover === 'notifications') {
        panel.appendChild(el('div', { className: 'popover-header' }, [
            el('h2', {}, 'Notifications'),
            el('button', {
                type: 'button',
                className: 'btn btn-ghost',
                onClick: () => {
                    store.markAllNotificationsRead();
                    showToast('All notifications marked as read.');
                },
            }, 'Mark all read'),
        ]));
        panel.appendChild(el('div', { className: 'feed-filter-pills', style: 'margin-bottom:8px;' }, [
            el('button', { type: 'button', className: `pill${notifFilter === 'all' ? ' active' : ''}`, 'aria-pressed': String(notifFilter === 'all'), onClick: () => { notifFilter = 'all'; rerender(); } }, 'All'),
            el('button', { type: 'button', className: `pill${notifFilter === 'unread' ? ' active' : ''}`, 'aria-pressed': String(notifFilter === 'unread'), onClick: () => { notifFilter = 'unread'; rerender(); } }, 'Unread'),
        ]));

        const blocked = new Set(state.blockedUserIds || []);
        const list = state.notifications.filter((n) => !blocked.has(n.actorId) && (notifFilter === 'all' || !n.read));
        if (!list.length) {
            panel.appendChild(el('div', { className: 'empty-state', style: 'padding:20px;' }, 'You are all caught up!'));
        }
        for (const item of list) {
            const actor = state.users[item.actorId] || me;
            panel.appendChild(el('div', { className: 'notif-row-wrap' }, [
                el('button', {
                    type: 'button',
                    className: `popover-item${item.read ? '' : ' unread'}`,
                    onClick: () => {
                        store.markNotificationRead(item.id);
                        closePopovers();
                        const parsed = parseHash(item.route || '#/feed');
                        navigateTo(parsed.name, parsed.param);
                    },
                }, [
                    avatarEl(actor, { size: 'md' }),
                    el('div', { className: 'popover-item-body' }, [
                        el('div', { className: 'popover-item-title' }, item.text),
                        el('div', { className: 'popover-item-sub' }, formatRelativeTime(item.createdAt)),
                    ]),
                    !item.read ? el('span', { className: 'unread-dot' }) : null,
                ]),
                el('button', {
                    type: 'button',
                    className: 'btn btn-ghost',
                    style: 'padding:4px 6px;',
                    title: item.read ? 'Mark as unread' : 'Mark as read',
                    'aria-label': item.read ? 'Mark notification unread' : 'Mark notification read',
                    onClick: () => store.toggleNotificationRead(item.id),
                }, iconSvg('check', { size: 14 })),
                el('button', {
                    type: 'button',
                    className: 'btn btn-ghost',
                    style: 'padding:4px 6px;',
                    title: 'Remove notification',
                    'aria-label': 'Remove notification',
                    onClick: () => store.deleteNotification(item.id),
                }, iconSvg('close', { size: 14 })),
            ]));
        }
    } else if (activePopover === 'account') {
        const isDark = state.theme === 'dark';
        const personas = ['user1', 'user2', 'user3', 'user8'].map((id) => state.users[id]).filter(Boolean);
        panel.appendChild(el('button', {
            type: 'button',
            className: 'popover-item',
            onClick: () => { closePopovers(); navigateTo('profile'); },
        }, [
            avatarEl(me, { size: 'md' }),
            el('div', { className: 'popover-item-body' }, [
                el('div', { className: 'popover-item-title' }, me.name),
                el('div', { className: 'popover-item-sub' }, 'See your profile'),
            ]),
        ]));
        panel.appendChild(el('div', { className: 'persona-switcher-box' }, [
            el('div', { className: 'side-heading', style: 'padding:2px 4px 6px;font-size:12px;' }, t('switchAccount', {}, locale)),
            el('div', { className: 'persona-chips' }, personas.map((p) => el('button', {
                type: 'button',
                className: `persona-chip${p.id === state.currentUserId ? ' active' : ''}`,
                'aria-pressed': String(p.id === state.currentUserId),
                dataset: { personaId: p.id },
                onClick: () => {
                    if (p.id === state.currentUserId) return;
                    store.switchUser(p.id);
                    closePopovers();
                    showToast(t('switchedPersona', { name: p.name }, store.getState().locale));
                },
            }, [
                avatarEl(p, { size: 'xs' }),
                el('span', {}, p.name.split(' ')[0]),
            ]))),
        ]));
        panel.appendChild(el('div', { className: 'divider' }));
        panel.appendChild(el('button', {
            type: 'button',
            className: 'popover-item',
            onClick: () => { closePopovers(); navigateTo('settings'); },
        }, [
            el('span', { className: 'side-icon-circle' }, iconSvg('settings', { size: 19 })),
            el('div', { className: 'popover-item-body' }, [
                el('div', { className: 'popover-item-title' }, 'Settings & Privacy'),
                el('div', { className: 'popover-item-sub' }, 'Account, privacy & activity log'),
            ]),
        ]));
        panel.appendChild(el('button', {
            type: 'button',
            id: 'theme-toggle-btn',
            className: 'popover-item',
            onClick: () => {
                const next = store.toggleTheme();
                showToast(`Switched to ${next === 'dark' ? 'Dark' : 'Light'} Mode.`);
            },
        }, [
            el('span', { className: 'side-icon-circle' }, iconSvg(isDark ? 'sun' : 'moon', { size: 19 })),
            el('div', { className: 'popover-item-body' }, [
                el('div', { className: 'popover-item-title' }, isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'),
                el('div', { className: 'popover-item-sub' }, 'Display & accessibility'),
            ]),
        ]));
        panel.appendChild(el('button', {
            type: 'button',
            className: 'popover-item',
            onClick: () => { closePopovers(); openCommandPalette(); },
        }, [
            el('span', { className: 'side-icon-circle' }, iconSvg('search', { size: 19 })),
            el('div', { className: 'popover-item-body' }, [
                el('div', { className: 'popover-item-title' }, 'Quick Jump (Ctrl+K)'),
                el('div', { className: 'popover-item-sub' }, 'Jump to views, people & actions'),
            ]),
        ]));
        panel.appendChild(el('button', {
            type: 'button',
            className: 'popover-item',
            onClick: () => { closePopovers(); openShortcutsModal(); },
        }, [
            el('span', { className: 'side-icon-circle' }, iconSvg('info', { size: 19 })),
            el('div', { className: 'popover-item-body' }, [
                el('div', { className: 'popover-item-title' }, 'Keyboard Shortcuts (?)'),
                el('div', { className: 'popover-item-sub' }, 'Feed & view navigation keys'),
            ]),
        ]));
        panel.appendChild(el('button', {
            type: 'button',
            id: 'reset-demo-btn',
            className: 'popover-item',
            onClick: () => {
                closePopovers();
                confirmDialog({
                    title: 'Reset Demo Data?',
                    message: 'This clears your local posts, reactions, comments, chats, and restores the initial synthetic dataset.',
                    confirmLabel: 'Reset Demo Data',
                    danger: true,
                    onConfirm: () => { store.resetDemoData(); showToast('Demo data restored.'); },
                });
            },
        }, [
            el('span', { className: 'side-icon-circle' }, iconSvg('refresh', { size: 19 })),
            el('div', { className: 'popover-item-body' }, [
                el('div', { className: 'popover-item-title' }, 'Reset Demo Data'),
                el('div', { className: 'popover-item-sub' }, 'Restore default synthetic state'),
            ]),
        ]));
        panel.appendChild(el('button', {
            type: 'button',
            className: 'popover-item',
            onClick: () => { store.logout(); window.location.href = './index.html'; },
        }, [
            el('span', { className: 'side-icon-circle' }, iconSvg('logout', { size: 19 })),
            el('div', { className: 'popover-item-body' }, [
                el('div', { className: 'popover-item-title' }, 'Log Out'),
                el('div', { className: 'popover-item-sub' }, 'Return to login page'),
            ]),
        ]));
    }

    root.appendChild(panel);
}
