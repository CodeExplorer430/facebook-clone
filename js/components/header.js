/**
 * Persistent Facebook top header, mobile bottom nav, global live search, and 4 header popovers.
 */

import { store } from '../state/store.js';
import { navigateTo } from '../router.js';
import { el, clear } from '../utils/dom.js';
import { iconSvg } from '../utils/icons.js';
import { renderSearchDropdown } from './headerSearch.js';
import { renderHeaderPopover } from './headerPopovers.js';

const NAV_TABS = [
    { id: 'feed', label: 'Home', icon: 'home' },
    { id: 'watch', label: 'Watch', icon: 'watch' },
    { id: 'marketplace', label: 'Marketplace', icon: 'marketplace' },
    { id: 'groups', label: 'Groups', icon: 'groups' },
    { id: 'gaming', label: 'Gaming', icon: 'gaming' },
];

let activePopover = null;
let currentRouteName = 'feed';
let searchQuery = '';

export function closePopovers() {
    activePopover = null;
    const root = document.getElementById('popover-root');
    if (root) clear(root);
    document.querySelectorAll('.header-right .icon-btn').forEach((btn) => btn.classList.remove('active'));
}

function showActivePopover() {
    renderHeaderPopover(activePopover, closePopovers, showActivePopover);
}

function togglePopover(name) {
    activePopover = activePopover === name ? null : name;
    renderHeader(currentRouteName);
    showActivePopover();
}

export function renderHeader(routeName = currentRouteName) {
    currentRouteName = routeName;
    const header = document.getElementById('app-header');
    const mobileNav = document.getElementById('mobile-bottom-nav');
    if (!header) return;

    const state = store.getState();
    const me = state.users[state.currentUserId];
    const unreadNotifs = state.notifications.filter((n) => !n.read).length;
    const unreadMsgs = Object.values(state.threads).reduce((sum, t) => sum + (t.archived ? 0 : (t.unread || 0)), 0);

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
        onKeydown: (event) => {
            if (event.key === 'Enter') {
                const q = searchInput.value.trim();
                if (q) store.addRecentSearch(q);
                searchDropdown.classList.add('hidden');
                searchShell.classList.remove('expanded');
                navigateTo('search', q || null);
            }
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

    if (activePopover) showActivePopover();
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
