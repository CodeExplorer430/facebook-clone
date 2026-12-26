/**
 * Full Facebook Search Results Page (#/search and #/search/:query):
 * Category filter sidebar (All, Posts, People, Groups, Marketplace, Videos, Events, Pages).
 */

import { store } from '../state/store.js';
import { navigateTo } from '../router.js';
import { el, avatarEl } from '../utils/dom.js';
import { iconSvg } from '../utils/icons.js';
import { renderPostCard } from '../components/postCard.js';

let searchCategory = 'all';

const SEARCH_CATS = [
    { id: 'all', label: 'All', icon: 'search' },
    { id: 'posts', label: 'Posts', icon: 'home' },
    { id: 'people', label: 'People', icon: 'friends' },
    { id: 'groups', label: 'Groups', icon: 'groups' },
    { id: 'marketplace', label: 'Marketplace', icon: 'marketplace' },
    { id: 'videos', label: 'Videos', icon: 'watch' },
    { id: 'events', label: 'Events', icon: 'calendar' },
    { id: 'pages', label: 'Pages', icon: 'flag' },
];

export function renderSearchView(queryParam = '') {
    const state = store.getState();
    const rawQuery = String(queryParam || '').trim();
    const q = rawQuery.toLowerCase();

    const matches = (str) => !q || String(str || '').toLowerCase().includes(q);
    const people = Object.values(state.users).filter((u) => matches(u.name) || matches(u.work) || matches(u.location));
    const posts = state.posts.filter((p) => !state.hiddenPostIds.includes(p.id) && (matches(p.text) || matches(state.users[p.authorId]?.name)));
    const groups = state.groups.filter((g) => matches(g.name) || matches(g.description) || matches(g.category));
    const listings = state.marketplace.filter((m) => matches(m.title) || matches(m.description) || matches(m.category));
    const videos = state.videos.filter((v) => matches(v.title) || matches(v.description) || matches(v.category));
    const events = (state.events || []).filter((e) => matches(e.title) || matches(e.location) || matches(e.description));
    const pages = (state.pages || []).filter((p) => matches(p.name) || matches(p.bio) || matches(p.category));

    const queryInput = el('input', {
        type: 'search',
        className: 'field-input',
        value: rawQuery,
        placeholder: 'Search posts, people, groups, items...',
        'aria-label': 'Refine search query',
        onKeydown: (event) => {
            if (event.key === 'Enter') {
                const next = queryInput.value.trim();
                if (next) store.addRecentSearch(next);
                navigateTo('search', next || null);
            }
        },
    });

    const sidebar = el('aside', { className: 'view-sidebar', 'aria-label': 'Search filters' }, [
        el('h1', { style: 'font-size:22px;margin-bottom:10px;padding:0 8px;' }, 'Search Results'),
        el('div', { style: 'margin-bottom:12px;' }, queryInput),
        ...SEARCH_CATS.map((cat) => el('button', {
            type: 'button',
            className: `side-item${searchCategory === cat.id ? ' active' : ''}`,
            onClick: () => {
                searchCategory = cat.id;
                store.setTheme(state.theme);
            },
        }, [
            el('span', { className: 'side-icon-circle' }, iconSvg(cat.icon, { size: 17 })),
            el('span', {}, cat.label),
        ])),
    ]);

    const show = (cat) => searchCategory === 'all' || searchCategory === cat;
    const sections = [];

    if (show('people') && people.length) {
        sections.push(el('div', { className: 'card', style: 'padding:16px;margin-bottom:16px;' }, [
            el('h2', { style: 'font-size:18px;margin-bottom:12px;' }, `People (${people.length})`),
            ...people.slice(0, 6).map((person) => el('div', { className: 'group-row', style: 'margin-bottom:8px;' }, [
                avatarEl(person, { size: 'md', showOnline: true }),
                el('div', { style: 'flex:1;' }, [
                    el('div', { style: 'font-weight:700;' }, person.name),
                    el('div', { style: 'font-size:13px;color:var(--text-secondary);' }, `${person.work || 'Facebook member'} · ${person.location || ''}`),
                ]),
                el('button', { type: 'button', className: 'btn btn-secondary', onClick: () => navigateTo('profile', person.id) }, 'View Profile'),
            ])),
        ]));
    }

    if (show('groups') && groups.length) {
        sections.push(el('div', { className: 'card', style: 'padding:16px;margin-bottom:16px;' }, [
            el('h2', { style: 'font-size:18px;margin-bottom:12px;' }, `Groups (${groups.length})`),
            ...groups.slice(0, 4).map((grp) => el('div', { className: 'group-row', style: 'margin-bottom:8px;' }, [
                el('img', { src: grp.avatar, alt: grp.name, style: 'width:52px;height:52px;border-radius:10px;object-fit:cover;' }),
                el('div', { style: 'flex:1;' }, [
                    el('div', { style: 'font-weight:700;' }, grp.name),
                    el('div', { style: 'font-size:13px;color:var(--text-secondary);' }, `${grp.members} · ${grp.category}`),
                ]),
                el('button', { type: 'button', className: 'btn btn-secondary', onClick: () => navigateTo('groups', grp.id) }, 'Visit Group'),
            ])),
        ]));
    }

    if (show('marketplace') && listings.length) {
        sections.push(el('div', { className: 'card', style: 'padding:16px;margin-bottom:16px;' }, [
            el('h2', { style: 'font-size:18px;margin-bottom:12px;' }, `Marketplace (${listings.length})`),
            el('div', { className: 'cards-grid' }, listings.slice(0, 4).map((item) => el('button', {
                type: 'button',
                className: 'card listing-card',
                style: 'text-align:left;',
                onClick: () => navigateTo('marketplace'),
            }, [
                el('img', { src: item.image, alt: item.title, className: 'listing-img', loading: 'lazy' }),
                el('div', { className: 'listing-body' }, [
                    el('div', { className: 'listing-price' }, `$${item.price}`),
                    el('div', { className: 'listing-title' }, item.title),
                ]),
            ]))),
        ]));
    }

    if (show('events') && events.length) {
        sections.push(el('div', { className: 'card', style: 'padding:16px;margin-bottom:16px;' }, [
            el('h2', { style: 'font-size:18px;margin-bottom:12px;' }, `Events (${events.length})`),
            ...events.slice(0, 4).map((ev) => el('div', { className: 'group-row', style: 'margin-bottom:8px;' }, [
                el('img', { src: ev.cover, alt: ev.title, style: 'width:56px;height:56px;border-radius:10px;object-fit:cover;' }),
                el('div', { style: 'flex:1;' }, [
                    el('div', { className: 'event-date-tag' }, ev.dateLabel),
                    el('div', { style: 'font-weight:700;' }, ev.title),
                ]),
                el('button', { type: 'button', className: 'btn btn-secondary', onClick: () => navigateTo('events') }, 'View'),
            ])),
        ]));
    }

    if (show('pages') && pages.length) {
        sections.push(el('div', { className: 'card', style: 'padding:16px;margin-bottom:16px;' }, [
            el('h2', { style: 'font-size:18px;margin-bottom:12px;' }, `Pages (${pages.length})`),
            ...pages.slice(0, 4).map((pg) => el('div', { className: 'group-row', style: 'margin-bottom:8px;' }, [
                el('img', { src: pg.avatar, alt: pg.name, style: 'width:48px;height:48px;border-radius:50%;object-fit:cover;' }),
                el('div', { style: 'flex:1;' }, [
                    el('div', { style: 'font-weight:700;' }, pg.name),
                    el('div', { style: 'font-size:13px;color:var(--text-secondary);' }, pg.category),
                ]),
                el('button', { type: 'button', className: 'btn btn-secondary', onClick: () => navigateTo('pages') }, 'Open Pages'),
            ])),
        ]));
    }

    if (show('videos') && videos.length) {
        sections.push(el('div', { className: 'card', style: 'padding:16px;margin-bottom:16px;' }, [
            el('h2', { style: 'font-size:18px;margin-bottom:12px;' }, `Videos (${videos.length})`),
            ...videos.slice(0, 4).map((v) => el('div', { className: 'group-row', style: 'margin-bottom:8px;' }, [
                el('img', { src: v.poster, alt: v.title, style: 'width:72px;height:48px;border-radius:8px;object-fit:cover;' }),
                el('div', { style: 'flex:1;' }, [
                    el('div', { style: 'font-weight:700;' }, v.title),
                    el('div', { style: 'font-size:13px;color:var(--text-secondary);' }, `${v.views} views · ${v.duration}`),
                ]),
                el('button', { type: 'button', className: 'btn btn-secondary', onClick: () => navigateTo('watch') }, 'Watch'),
            ])),
        ]));
    }

    if (show('posts') && posts.length) {
        sections.push(el('div', { style: 'display:flex;flex-direction:column;gap:14px;' }, [
            el('h2', { className: 'section-heading', style: 'margin-bottom:0;' }, `Posts (${posts.length})`),
            ...posts.slice(0, 8).map((p) => renderPostCard(p)),
        ]));
    }

    const main = el('section', { className: 'view-content', 'aria-label': 'Search results list' }, [
        el('div', { style: 'max-width:720px;margin:0 auto;' }, [
            el('h2', { className: 'section-heading' }, rawQuery ? `Results for "${rawQuery}"` : 'Explore All Facebook Content'),
            sections.length
                ? el('div', {}, sections)
                : el('div', { className: 'card empty-state' }, [
                    el('h3', {}, `No matches for "${rawQuery}"`),
                    el('p', {}, 'Try a different keyword or switch back to All categories.'),
                ]),
        ]),
    ]);

    return el('div', { className: 'two-col-layout' }, [sidebar, main]);
}
