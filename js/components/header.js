/**
 * Persistent Facebook top header, mobile bottom nav, global live search, and 4 header popovers.
 */

import { store } from '../state/store.js';
import { navigateTo } from '../router.js';
import { el, clear, avatarEl, formatRelativeTime } from '../utils/dom.js';
import { iconSvg } from '../utils/icons.js';
import { confirmDialog, showToast } from './modals.js';
import { renderSearchDropdown } from './headerSearch.js';

const NAV_TABS = [
    { id: 'feed', label: 'Home', icon: 'home' },
    { id: 'watch', label: 'Watch', icon: 'watch' },
    { id: 'marketplace', label: 'Marketplace', icon: 'marketplace' },
    { id: 'groups', label: 'Groups', icon: 'groups' },
    { id: 'gaming', label: 'Gaming', icon: 'gaming' },
];

let activePopover = null;
let notifFilter = 'all';
let currentRouteName = 'feed';
let searchQuery = '';

export function closePopovers() {
    activePopover = null;
    const root = document.getElementById('popover-root');
    if (root) clear(root);
    document.querySelectorAll('.header-right .icon-btn').forEach((btn) => btn.classList.remove('active'));
}

function renderPopover() {
    const root = document.getElementById('popover-root');
    if (!root) return;
    clear(root);
    if (!activePopover) return;

    const state = store.getState();
    const me = state.users[state.currentUserId];
    const panel = el('section', {
        className: 'popover-panel',
        role: 'region',
        'aria-label': `${activePopover} panel`,
    });

    if (activePopover === 'menu') {
        panel.appendChild(el('div', { className: 'popover-header' }, el('h2', {}, 'Menu')));
        const entries = [
            { label: 'Home Feed', sub: 'Latest updates from friends', route: 'feed', icon: 'home' },
            { label: 'Friends', sub: 'Requests & suggestions', route: 'friends', icon: 'friends' },
            { label: 'Watch', sub: 'Videos and live creators', route: 'watch', icon: 'watch' },
            { label: 'Marketplace', sub: 'Buy and sell locally', route: 'marketplace', icon: 'marketplace' },
            { label: 'Groups', sub: 'Connect with communities', route: 'groups', icon: 'groups' },
            { label: 'Gaming', sub: 'Play instant games', route: 'gaming', icon: 'gaming' },
            { label: 'Saved', sub: 'Your bookmarked items', route: 'saved', icon: 'saved' },
        ];
        for (const entry of entries) {
            panel.appendChild(el('button', {
                type: 'button',
                className: 'popover-item',
                onClick: () => {
                    closePopovers();
                    navigateTo(entry.route);
                },
            }, [
                el('span', { className: 'side-icon-circle' }, iconSvg(entry.icon, { size: 19 })),
                el('div', { className: 'popover-item-body' }, [
                    el('div', { className: 'popover-item-title' }, entry.label),
                    el('div', { className: 'popover-item-sub' }, entry.sub),
                ]),
            ]));
        }
    } else if (activePopover === 'messenger') {
        panel.appendChild(el('div', { className: 'popover-header' }, el('h2', {}, 'Chats')));
        const contacts = Object.values(state.users).filter((u) => u.id !== state.currentUserId);
        for (const contact of contacts) {
            const thread = state.threads[contact.id];
            const lastMsg = thread?.messages[thread.messages.length - 1];
            panel.appendChild(el('button', {
                type: 'button',
                className: `popover-item${thread?.unread ? ' unread' : ''}`,
                onClick: () => {
                    closePopovers();
                    store.openChat(contact.id);
                },
            }, [
                avatarEl(contact, { size: 'md', showOnline: true }),
                el('div', { className: 'popover-item-body' }, [
                    el('div', { className: 'popover-item-title' }, contact.name),
                    el('div', { className: 'popover-item-sub' }, lastMsg ? lastMsg.text : 'Start a conversation'),
                ]),
                thread?.unread ? el('span', { className: 'unread-dot', 'aria-label': 'Unread message' }) : null,
            ]));
        }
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
            el('button', {
                type: 'button',
                className: `pill${notifFilter === 'all' ? ' active' : ''}`,
                onClick: () => { notifFilter = 'all'; renderPopover(); },
            }, 'All'),
            el('button', {
                type: 'button',
                className: `pill${notifFilter === 'unread' ? ' active' : ''}`,
                onClick: () => { notifFilter = 'unread'; renderPopover(); },
            }, 'Unread'),
        ]));

        const list = state.notifications.filter((n) => notifFilter === 'all' || !n.read);
        if (!list.length) {
            panel.appendChild(el('div', { className: 'empty-state', style: 'padding:20px;' }, 'You are all caught up!'));
        }
        for (const item of list) {
            const actor = state.users[item.actorId] || me;
            panel.appendChild(el('button', {
                type: 'button',
                className: `popover-item${item.read ? '' : ' unread'}`,
                onClick: () => {
                    store.markNotificationRead(item.id);
                    closePopovers();
                    window.location.hash = item.route || '#/feed';
                },
            }, [
                avatarEl(actor, { size: 'md' }),
                el('div', { className: 'popover-item-body' }, [
                    el('div', { className: 'popover-item-title' }, item.text),
                    el('div', { className: 'popover-item-sub' }, formatRelativeTime(item.createdAt)),
                ]),
                !item.read ? el('span', { className: 'unread-dot' }) : null,
            ]));
        }
    } else if (activePopover === 'account') {
        const isDark = state.theme === 'dark';
        panel.appendChild(el('button', {
            type: 'button',
            className: 'popover-item',
            onClick: () => {
                closePopovers();
                navigateTo('profile');
            },
        }, [
            avatarEl(me, { size: 'md' }),
            el('div', { className: 'popover-item-body' }, [
                el('div', { className: 'popover-item-title' }, me.name),
                el('div', { className: 'popover-item-sub' }, 'See your profile'),
            ]),
        ]));
        panel.appendChild(el('div', { className: 'divider' }));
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
            id: 'reset-demo-btn',
            className: 'popover-item',
            onClick: () => {
                closePopovers();
                confirmDialog({
                    title: 'Reset Demo Data?',
                    message: 'This clears your local posts, reactions, comments, chats, and restores the initial synthetic dataset.',
                    confirmLabel: 'Reset Demo Data',
                    danger: true,
                    onConfirm: () => {
                        store.resetDemoData();
                        showToast('Demo data restored.');
                    },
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
            onClick: () => {
                store.logout();
                window.location.href = './index.html';
            },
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

function togglePopover(name) {
    activePopover = activePopover === name ? null : name;
    renderHeader(currentRouteName);
    renderPopover();
}

export function renderHeader(routeName = currentRouteName) {
    currentRouteName = routeName;
    const header = document.getElementById('app-header');
    const mobileNav = document.getElementById('mobile-bottom-nav');
    if (!header) return;

    const state = store.getState();
    const me = state.users[state.currentUserId];
    const unreadNotifs = state.notifications.filter((n) => !n.read).length;
    const unreadMsgs = Object.values(state.threads).reduce((sum, t) => sum + (t.unread || 0), 0);

    clear(header);

    const searchDropdown = el('div', { className: 'search-dropdown hidden', role: 'listbox', 'aria-label': 'Search suggestions' });
    const searchShell = el('div', { className: 'search-shell' });
    const searchInput = el('input', {
        id: 'global-search-input',
        type: 'search',
        placeholder: 'Search Facebook',
        value: searchQuery,
        'aria-label': 'Search Facebook',
        onFocus: () => {
            searchShell.classList.add('expanded');
            renderSearchDropdown(searchDropdown, searchQuery);
            searchDropdown.classList.remove('hidden');
        },
        onInput: (event) => {
            searchQuery = event.target.value;
            renderSearchDropdown(searchDropdown, searchQuery);
            searchDropdown.classList.remove('hidden');
        },
    });
    searchShell.appendChild(el('div', { className: 'search-input-wrap' }, [iconSvg('search', { size: 17 }), searchInput]));
    searchShell.appendChild(searchDropdown);

    const left = el('div', { className: 'header-left' }, [
        el('a', { href: '#/feed', className: 'brand-link', 'aria-label': 'Facebook Home' }, [
            el('img', { src: './images/icons/logo.svg', alt: 'Facebook', className: 'brand-logo' }),
        ]),
        searchShell,
    ]);

    const nav = el('nav', { className: 'primary-nav', 'aria-label': 'Main sections' }, [
        el('div', { className: 'nav-list' }, NAV_TABS.map((tab) =>
            el('a', {
                href: `#/${tab.id}`,
                className: `nav-tab${routeName === tab.id ? ' active' : ''}`,
                'aria-label': tab.label,
                'aria-current': routeName === tab.id ? 'page' : null,
                title: tab.label,
            }, iconSvg(tab.icon, { size: 24, filled: routeName === tab.id }))
        )),
    ]);

    const right = el('div', { className: 'header-right' }, [
        el('button', {
            type: 'button',
            className: `icon-btn${activePopover === 'menu' ? ' active' : ''}`,
            'aria-label': 'Menu',
            'aria-expanded': String(activePopover === 'menu'),
            onClick: () => togglePopover('menu'),
        }, iconSvg('menuGrid', { size: 19 })),
        el('button', {
            type: 'button',
            className: `icon-btn${activePopover === 'messenger' ? ' active' : ''}`,
            'aria-label': unreadMsgs ? `Messenger, ${unreadMsgs} unread` : 'Messenger',
            'aria-expanded': String(activePopover === 'messenger'),
            onClick: () => togglePopover('messenger'),
        }, [
            iconSvg('messenger', { size: 19 }),
            unreadMsgs > 0 ? el('span', { className: 'badge-count' }, String(unreadMsgs)) : null,
        ]),
        el('button', {
            type: 'button',
            className: `icon-btn${activePopover === 'notifications' ? ' active' : ''}`,
            'aria-label': unreadNotifs ? `Notifications, ${unreadNotifs} unread` : 'Notifications',
            'aria-expanded': String(activePopover === 'notifications'),
            onClick: () => togglePopover('notifications'),
        }, [
            iconSvg('bell', { size: 19 }),
            unreadNotifs > 0 ? el('span', { className: 'badge-count', id: 'notification-badge' }, String(unreadNotifs)) : null,
        ]),
        el('button', {
            type: 'button',
            id: 'account-menu-btn',
            className: `icon-btn account-avatar-btn${activePopover === 'account' ? ' active' : ''}`,
            'aria-label': 'Account controls and settings',
            'aria-expanded': String(activePopover === 'account'),
            onClick: () => togglePopover('account'),
        }, [
            el('img', { src: me.avatar, alt: `${me.name} account menu` }),
        ]),
    ]);

    header.append(left, nav, right);

    if (mobileNav) {
        clear(mobileNav);
        for (const tab of NAV_TABS) {
            mobileNav.appendChild(el('a', {
                href: `#/${tab.id}`,
                className: `nav-tab${routeName === tab.id ? ' active' : ''}`,
                'aria-label': tab.label,
                'aria-current': routeName === tab.id ? 'page' : null,
            }, iconSvg(tab.icon, { size: 22, filled: routeName === tab.id })));
        }
    }

    if (activePopover) renderPopover();
}

export function bindHeaderGlobalDismiss() {
    document.addEventListener('click', (event) => {
        const target = event.target;
        if (activePopover && !target.closest('#popover-root') && !target.closest('.header-right')) {
            closePopovers();
        }
        const dropdown = document.querySelector('.search-dropdown');
        const shell = document.querySelector('.search-shell');
        if (dropdown && shell && !shell.contains(target)) {
            dropdown.classList.add('hidden');
            shell.classList.remove('expanded');
        }
    });
}
