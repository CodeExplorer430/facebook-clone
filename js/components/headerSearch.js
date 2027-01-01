/**
 * Global search typeahead dropdown with Recent Searches, ARIA option semantics,
 * and full-page search handoff.
 */

import { store } from '../state/store.js';
import { navigateTo } from '../router.js';
import { el, clear, avatarEl } from '../utils/dom.js';
import { iconSvg } from '../utils/icons.js';

export function renderSearchDropdown(dropdown, searchQuery, onDismiss = null) {
    clear(dropdown);
    const state = store.getState();
    const raw = String(searchQuery || '').trim();
    const q = raw.toLowerCase();
    const showActive = state.settings?.showActiveStatus !== false;

    const close = () => {
        if (onDismiss) onDismiss();
        else {
            dropdown.classList.add('hidden');
            dropdown.closest('.search-shell')?.classList.remove('expanded');
        }
    };

    if (!q) {
        const recent = state.recentSearches || [];
        if (recent.length) {
            dropdown.appendChild(el('div', { className: 'search-section-label' }, 'Recent searches'));
            for (const term of recent) {
                dropdown.appendChild(el('div', { className: 'notif-row-wrap' }, [
                    el('button', {
                        type: 'button',
                        role: 'option',
                        className: 'search-result-item',
                        style: 'flex:1;',
                        onClick: () => {
                            close();
                            navigateTo('search', term);
                        },
                    }, [
                        el('span', { className: 'side-icon-circle' }, iconSvg('clock', { size: 16 })),
                        el('span', {}, term),
                    ]),
                    el('button', {
                        type: 'button',
                        className: 'btn btn-ghost',
                        style: 'padding:4px 8px;',
                        'aria-label': `Remove recent search ${term}`,
                        onClick: (event) => {
                            event.stopPropagation();
                            store.removeRecentSearch(term);
                            const fresh = document.getElementById('global-search-listbox');
                            if (fresh) {
                                fresh.classList.remove('hidden');
                                fresh.closest('.search-shell')?.classList.add('expanded');
                                document.getElementById('app-header')?.classList.add('search-open');
                                const inp = document.getElementById('global-search-input');
                                inp?.setAttribute('aria-expanded', 'true');
                                inp?.removeAttribute('aria-activedescendant');
                                const dismissFresh = () => {
                                    fresh.classList.add('hidden');
                                    fresh.closest('.search-shell')?.classList.remove('expanded');
                                    document.getElementById('app-header')?.classList.remove('search-open');
                                    inp?.setAttribute('aria-expanded', 'false');
                                    inp?.removeAttribute('aria-activedescendant');
                                };
                                renderSearchDropdown(fresh, '', dismissFresh);
                                fresh.querySelectorAll('[role="option"]').forEach((opt, idx) => {
                                    if (!opt.id) opt.id = `global-search-opt-${idx}`;
                                    opt.setAttribute('aria-selected', 'false');
                                });
                                inp?.focus();
                            }
                        },
                    }, iconSvg('close', { size: 14 })),
                ]));
            }
        }

        dropdown.appendChild(el('div', { className: 'search-section-label' }, 'Quick Explore'));
        const quickLinks = [
            { label: 'Messenger Chats', route: 'messages', icon: 'messenger' },
            { label: 'Events Near You', route: 'events', icon: 'calendar' },
            { label: 'Marketplace Deals', route: 'marketplace', icon: 'marketplace' },
            { label: 'Pages & Creators', route: 'pages', icon: 'flag' },
        ];
        for (const item of quickLinks) {
            dropdown.appendChild(el('button', {
                type: 'button',
                role: 'option',
                className: 'search-result-item',
                onClick: () => {
                    close();
                    navigateTo(item.route);
                },
            }, [
                el('span', { className: 'side-icon-circle' }, iconSvg(item.icon, { size: 18 })),
                el('span', {}, item.label),
            ]));
        }
        return;
    }

    const blocked = new Set(state.blockedUserIds || []);
    const people = Object.values(state.users).filter((u) => !blocked.has(u.id) && u.name.toLowerCase().includes(q));
    const groups = state.groups.filter((g) => !blocked.has(g.ownerId) && g.name.toLowerCase().includes(q));
    const listings = state.marketplace.filter((m) => !blocked.has(m.sellerId) && m.title.toLowerCase().includes(q));
    const events = (state.events || []).filter((e) => !blocked.has(e.hostId) && e.title.toLowerCase().includes(q));

    if (people.length) {
        dropdown.appendChild(el('div', { className: 'search-section-label' }, 'People'));
        for (const person of people.slice(0, 3)) {
            dropdown.appendChild(el('button', {
                type: 'button',
                role: 'option',
                className: 'search-result-item',
                onClick: () => {
                    store.addRecentSearch(person.name);
                    close();
                    navigateTo('profile', person.id);
                },
            }, [
                avatarEl(person, { size: 'sm', showOnline: showActive && person.online }),
                el('div', {}, [
                    el('div', { className: 'popover-item-title' }, person.name),
                    el('div', { className: 'search-result-meta' }, person.work || 'Facebook member'),
                ]),
            ]));
        }
    }

    if (groups.length) {
        dropdown.appendChild(el('div', { className: 'search-section-label' }, 'Groups'));
        for (const grp of groups.slice(0, 2)) {
            dropdown.appendChild(el('button', {
                type: 'button',
                role: 'option',
                className: 'search-result-item',
                onClick: () => {
                    store.addRecentSearch(grp.name);
                    close();
                    navigateTo('groups', grp.id);
                },
            }, [
                el('span', { className: 'side-icon-circle' }, iconSvg('groups', { size: 18 })),
                el('div', {}, [
                    el('div', { className: 'popover-item-title' }, grp.name),
                    el('div', { className: 'search-result-meta' }, grp.members),
                ]),
            ]));
        }
    }

    if (listings.length) {
        dropdown.appendChild(el('div', { className: 'search-section-label' }, 'Marketplace'));
        for (const item of listings.slice(0, 2)) {
            dropdown.appendChild(el('button', {
                type: 'button',
                role: 'option',
                className: 'search-result-item',
                onClick: () => {
                    store.addRecentSearch(item.title);
                    close();
                    navigateTo('marketplace', item.id);
                },
            }, [
                el('span', { className: 'side-icon-circle' }, iconSvg('marketplace', { size: 18 })),
                el('div', {}, [
                    el('div', { className: 'popover-item-title' }, item.title),
                    el('div', { className: 'search-result-meta' }, `$${item.price} · ${item.location}`),
                ]),
            ]));
        }
    }

    if (events.length) {
        dropdown.appendChild(el('div', { className: 'search-section-label' }, 'Events'));
        for (const ev of events.slice(0, 2)) {
            dropdown.appendChild(el('button', {
                type: 'button',
                role: 'option',
                className: 'search-result-item',
                onClick: () => {
                    store.addRecentSearch(ev.title);
                    close();
                    navigateTo('events', ev.id);
                },
            }, [
                el('span', { className: 'side-icon-circle' }, iconSvg('calendar', { size: 18 })),
                el('div', {}, [
                    el('div', { className: 'popover-item-title' }, ev.title),
                    el('div', { className: 'search-result-meta' }, ev.dateLabel),
                ]),
            ]));
        }
    }

    dropdown.appendChild(el('button', {
        type: 'button',
        role: 'option',
        className: 'search-result-item',
        style: 'color:var(--fb-blue-text, var(--fb-blue));font-weight:600;',
        onClick: () => {
            store.addRecentSearch(raw);
            close();
            navigateTo('search', raw);
        },
    }, [
        el('span', { className: 'side-icon-circle' }, iconSvg('search', { size: 17, color: 'var(--fb-blue-text, var(--fb-blue))' })),
        el('span', {}, `Search all Facebook for "${raw}"`),
    ]));
}
