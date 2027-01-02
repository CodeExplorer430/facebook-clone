/**
 * Persistent Facebook top header, mobile bottom nav, accessible live search, and 4 header popovers.
 */

import { store } from '../state/store.js';
import { getThreadPeerId } from '../state/messengerActions.js';
import { navigateTo } from '../router.js';
import { el, clear, isSafeImageUrl } from '../utils/dom.js';
import { captureFocusState, restoreFocusState } from '../utils/renderBus.js';
import { iconSvg } from '../utils/icons.js';
import { t } from '../utils/i18n.js';
import { renderSearchDropdown } from './headerSearch.js';
import { renderHeaderPopover } from './headerPopovers.js';

const NAV_TABS = [
    { id: 'feed', labelKey: 'navHome', icon: 'home' },
    { id: 'watch', labelKey: 'navWatch', icon: 'watch' },
    { id: 'marketplace', labelKey: 'navMarketplace', icon: 'marketplace' },
    { id: 'groups', labelKey: 'navGroups', icon: 'groups' },
    { id: 'gaming', labelKey: 'navGaming', icon: 'gaming' },
];

let activePopover = null;
let lastPopoverTriggerKey = null;
let currentRouteName = 'feed';
let searchQuery = '';
let lastResetGen = -1;

export function closePopovers({ restoreFocus = false } = {}) {
    const prevKey = lastPopoverTriggerKey;
    activePopover = null;
    lastPopoverTriggerKey = null;
    const root = document.getElementById('popover-root');
    if (root) clear(root);
    document.querySelectorAll('.header-right .icon-btn').forEach((btn) => {
        btn.classList.remove('active');
        btn.setAttribute('aria-expanded', 'false');
    });
    if (restoreFocus && prevKey) {
        document.querySelector(`[data-focus-key="${prevKey}"]`)?.focus();
    }
}

function showActivePopover() {
    const snap = captureFocusState();
    renderHeaderPopover(activePopover, closePopovers, showActivePopover);
    restoreFocusState(snap);
}

function togglePopover(name) {
    const opening = activePopover !== name;
    activePopover = opening ? name : null;
    lastPopoverTriggerKey = opening ? `hdr-${name}` : null;
    renderHeader(currentRouteName);
    showActivePopover();
    if (opening) {
        const panel = document.querySelector('#popover-root .popover-panel');
        panel?.querySelector('input, button, a[href]')?.focus();
    } else {
        document.querySelector(`[data-focus-key="hdr-${name}"]`)?.focus();
    }
}

export function renderHeader(routeName = currentRouteName) {
    const gen = store.getResetGeneration();
    if (gen !== lastResetGen) {
        lastResetGen = gen;
        searchQuery = '';
    }
    currentRouteName = routeName;
    const header = document.getElementById('app-header');
    const mobileNav = document.getElementById('mobile-bottom-nav');
    if (!header) return;

    const state = store.getState();
    const locale = state.locale || 'en';
    const me = state.users[state.currentUserId];
    const blocked = new Set(state.blockedUserIds || []);
    const unreadNotifs = state.notifications.filter((n) => !n.read && !blocked.has(n.actorId)).length;
    const unreadMsgs = Object.values(state.threads)
        .filter((th) => {
            if (!(th.participants || [th.userId]).includes(state.currentUserId)) return false;
            if (!th.isGroup && blocked.has(getThreadPeerId(th, state.currentUserId))) return false;
            return true;
        })
        .reduce((sum, th) => sum + (th.archived || th.muted ? 0 : (th.unread || 0)), 0);

    clear(header);
    header.classList.remove('search-open');

    const searchDropdown = el('div', {
        id: 'global-search-listbox',
        className: 'search-dropdown hidden',
        role: 'listbox',
        'aria-label': 'Search suggestions',
    });
    const searchShell = el('div', { className: 'search-shell' });
    let activeOptionIdx = -1;

    function closeSearchDropdown() {
        searchDropdown.classList.add('hidden');
        searchShell.classList.remove('expanded');
        header.classList.remove('search-open');
        searchInput.setAttribute('aria-expanded', 'false');
        searchInput.removeAttribute('aria-activedescendant');
        activeOptionIdx = -1;
    }

    function syncActiveOption(options) {
        options.forEach((opt, i) => {
            if (!opt.id) opt.id = `global-search-opt-${i}`;
            const isActive = i === activeOptionIdx;
            opt.classList.toggle('active', isActive);
            opt.setAttribute('aria-selected', String(isActive));
        });
        if (activeOptionIdx >= 0 && options[activeOptionIdx]) {
            searchInput.setAttribute('aria-activedescendant', options[activeOptionIdx].id);
            options[activeOptionIdx].scrollIntoView?.({ block: 'nearest' });
        } else {
            searchInput.removeAttribute('aria-activedescendant');
        }
    }

    function openSearchDropdown() {
        searchShell.classList.add('expanded');
        header.classList.add('search-open');
        renderSearchDropdown(searchDropdown, searchQuery, closeSearchDropdown);
        searchDropdown.classList.remove('hidden');
        searchInput.setAttribute('aria-expanded', 'true');
        activeOptionIdx = -1;
        syncActiveOption(Array.from(searchDropdown.querySelectorAll('[role="option"]')));
    }

    const searchInput = el('input', {
        id: 'global-search-input',
        type: 'search',
        role: 'combobox',
        'aria-autocomplete': 'list',
        'aria-expanded': 'false',
        'aria-controls': 'global-search-listbox',
        placeholder: t('searchPlaceholder', {}, locale),
        value: searchQuery,
        'aria-label': t('searchPlaceholder', {}, locale),
        onFocus: () => openSearchDropdown(),
        onInput: (event) => {
            searchQuery = event.target.value;
            openSearchDropdown();
        },
        onKeydown: (event) => {
            const options = Array.from(searchDropdown.querySelectorAll('[role="option"]'));
            if (event.key === 'Escape') {
                event.preventDefault();
                closeSearchDropdown();
                searchInput.blur();
                return;
            }
            if (event.key === 'ArrowDown' && options.length) {
                event.preventDefault();
                activeOptionIdx = (activeOptionIdx + 1) % options.length;
                syncActiveOption(options);
                return;
            }
            if (event.key === 'ArrowUp' && options.length) {
                event.preventDefault();
                activeOptionIdx = activeOptionIdx <= 0 ? options.length - 1 : activeOptionIdx - 1;
                syncActiveOption(options);
                return;
            }
            if (event.key === 'Enter') {
                if (activeOptionIdx >= 0 && options[activeOptionIdx]) {
                    event.preventDefault();
                    const chosen = options[activeOptionIdx];
                    closeSearchDropdown();
                    searchInput.blur();
                    chosen.click();
                    return;
                }
                const q = searchInput.value.trim();
                closeSearchDropdown();
                searchInput.blur();
                if (q) store.addRecentSearch(q);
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
        el('div', { className: 'nav-list' }, NAV_TABS.map((tab) => {
            const label = t(tab.labelKey, {}, locale);
            return el('a', {
                href: `#/${tab.id}`,
                className: `nav-tab${routeName === tab.id ? ' active' : ''}`,
                'aria-label': label,
                'aria-current': routeName === tab.id ? 'page' : null,
                title: label,
            }, iconSvg(tab.icon, { size: 24, filled: routeName === tab.id }));
        })),
    ]);

    const right = el('div', { className: 'header-right' }, [
        el('button', {
            type: 'button',
            dataset: { focusKey: 'hdr-menu' },
            className: `icon-btn${activePopover === 'menu' ? ' active' : ''}`,
            'aria-label': 'Menu',
            'aria-controls': 'popover-root',
            'aria-expanded': String(activePopover === 'menu'),
            onClick: (e) => { e.stopPropagation(); togglePopover('menu'); },
        }, iconSvg('menuGrid', { size: 19 })),
        el('button', {
            type: 'button',
            dataset: { focusKey: 'hdr-messenger' },
            className: `icon-btn${activePopover === 'messenger' ? ' active' : ''}`,
            'aria-label': unreadMsgs ? `Messenger, ${unreadMsgs} unread` : 'Messenger',
            'aria-controls': 'popover-root',
            'aria-expanded': String(activePopover === 'messenger'),
            onClick: (e) => { e.stopPropagation(); togglePopover('messenger'); },
        }, [
            iconSvg('messenger', { size: 19 }),
            unreadMsgs > 0 ? el('span', { className: 'badge-count' }, String(unreadMsgs)) : null,
        ]),
        el('button', {
            type: 'button',
            dataset: { focusKey: 'hdr-notifications' },
            className: `icon-btn${activePopover === 'notifications' ? ' active' : ''}`,
            'aria-label': unreadNotifs ? `Notifications, ${unreadNotifs} unread` : 'Notifications',
            'aria-controls': 'popover-root',
            'aria-expanded': String(activePopover === 'notifications'),
            onClick: (e) => { e.stopPropagation(); togglePopover('notifications'); },
        }, [
            iconSvg('bell', { size: 19 }),
            unreadNotifs > 0 ? el('span', { className: 'badge-count', id: 'notification-badge' }, String(unreadNotifs)) : null,
        ]),
        el('button', {
            type: 'button',
            id: 'account-menu-btn',
            dataset: { focusKey: 'hdr-account' },
            className: `icon-btn account-avatar-btn${activePopover === 'account' ? ' active' : ''}`,
            'aria-label': 'Account controls and settings',
            'aria-controls': 'popover-root',
            'aria-expanded': String(activePopover === 'account'),
            onClick: (e) => { e.stopPropagation(); togglePopover('account'); },
        }, [
            el('img', { src: isSafeImageUrl(me.avatar) ? me.avatar : './images/avatars/user1.jpg', alt: `${me.name} account menu` }),
        ]),
    ]);

    header.append(left, nav, right);

    if (mobileNav) {
        clear(mobileNav);
        for (const tab of NAV_TABS) {
            mobileNav.appendChild(el('a', {
                href: `#/${tab.id}`,
                className: `nav-tab${routeName === tab.id ? ' active' : ''}`,
                'aria-label': t(tab.labelKey, {}, locale),
                'aria-current': routeName === tab.id ? 'page' : null,
            }, iconSvg(tab.icon, { size: 22, filled: routeName === tab.id })));
        }
    }

    if (activePopover) showActivePopover();
}

export function bindHeaderGlobalDismiss() {
    document.addEventListener('click', (event) => {
        const path = typeof event.composedPath === 'function' ? event.composedPath() : [];
        const inPopover = path.some((n) => n?.id === 'popover-root' || n?.classList?.contains?.('header-right'));
        if (activePopover && !inPopover) {
            closePopovers();
        }
        const dropdown = document.querySelector('.search-dropdown');
        const shell = document.querySelector('.search-shell');
        const inSearch = shell && (path.includes(shell) || shell.contains(event.target));
        if (dropdown && shell && !inSearch) {
            dropdown.classList.add('hidden');
            shell.classList.remove('expanded');
            document.getElementById('app-header')?.classList.remove('search-open');
            const inp = document.getElementById('global-search-input');
            inp?.setAttribute('aria-expanded', 'false');
            inp?.removeAttribute('aria-activedescendant');
        }
    }, true);
}
