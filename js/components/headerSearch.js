/**
 * Global search typeahead dropdown for header navigation.
 */

import { store } from '../state/store.js';
import { navigateTo } from '../router.js';
import { el, clear, avatarEl } from '../utils/dom.js';
import { iconSvg } from '../utils/icons.js';

export function renderSearchDropdown(dropdown, searchQuery) {
    clear(dropdown);
    const state = store.getState();
    const q = String(searchQuery || '').trim().toLowerCase();

    if (!q) {
        dropdown.appendChild(el('div', { className: 'search-section-label' }, 'Quick Explore'));
        const quickLinks = [
            { label: 'Friends & Requests', route: 'friends', icon: 'friends' },
            { label: 'Marketplace Deals', route: 'marketplace', icon: 'marketplace' },
            { label: 'Street & Film Photography Club', route: 'groups', icon: 'groups' },
            { label: 'Saved Items', route: 'saved', icon: 'saved' },
        ];
        for (const item of quickLinks) {
            dropdown.appendChild(el('button', {
                type: 'button',
                className: 'search-result-item',
                onClick: () => {
                    dropdown.classList.add('hidden');
                    navigateTo(item.route);
                },
            }, [
                el('span', { className: 'side-icon-circle' }, iconSvg(item.icon, { size: 18 })),
                el('span', {}, item.label),
            ]));
        }
        return;
    }

    const people = Object.values(state.users).filter((u) => u.name.toLowerCase().includes(q));
    const groups = state.groups.filter((g) => g.name.toLowerCase().includes(q));
    const listings = state.marketplace.filter((m) => m.title.toLowerCase().includes(q));
    const posts = state.posts.filter((p) => p.text.toLowerCase().includes(q)).slice(0, 3);

    if (!people.length && !groups.length && !listings.length && !posts.length) {
        dropdown.appendChild(el('p', { className: 'empty-state', style: 'padding:16px;' }, `No results for "${searchQuery.trim()}"`));
        return;
    }

    if (people.length) {
        dropdown.appendChild(el('div', { className: 'search-section-label' }, 'People'));
        for (const person of people.slice(0, 4)) {
            dropdown.appendChild(el('button', {
                type: 'button',
                className: 'search-result-item',
                onClick: () => {
                    dropdown.classList.add('hidden');
                    navigateTo('profile', person.id);
                },
            }, [
                avatarEl(person, { size: 'sm', showOnline: true }),
                el('div', {}, [
                    el('div', { className: 'popover-item-title' }, person.name),
                    el('div', { className: 'search-result-meta' }, person.work || 'Facebook member'),
                ]),
            ]));
        }
    }

    if (groups.length) {
        dropdown.appendChild(el('div', { className: 'search-section-label' }, 'Groups'));
        for (const grp of groups.slice(0, 3)) {
            dropdown.appendChild(el('button', {
                type: 'button',
                className: 'search-result-item',
                onClick: () => {
                    dropdown.classList.add('hidden');
                    navigateTo('groups');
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
        for (const item of listings.slice(0, 3)) {
            dropdown.appendChild(el('button', {
                type: 'button',
                className: 'search-result-item',
                onClick: () => {
                    dropdown.classList.add('hidden');
                    navigateTo('marketplace');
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
}
