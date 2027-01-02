/**
 * Full Facebook Search Results Page (#/search and #/search/:query):
 * Category filter sidebar (All, Posts, People, Groups, Marketplace, Videos, Events, Pages).
 */

import { store } from '../state/store.js';
import { navigateTo, parseHash } from '../router.js';
import { el, avatarEl, formatDuration } from '../utils/dom.js';
import { iconSvg } from '../utils/icons.js';
import { t } from '../utils/i18n.js';
import { requestViewRender } from '../utils/renderBus.js';
import { renderPostCard } from '../components/postCard.js';

let searchCategory = 'all';
let lastQueryParam = null;
let lastResetGen = -1;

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
    const gen = store.getResetGeneration();
    if (gen !== lastResetGen) {
        lastResetGen = gen;
        searchCategory = 'all';
        lastQueryParam = null;
    }
    const state = store.getState();
    const locale = state.locale || 'en';
    const showActive = state.settings?.showActiveStatus !== false;
    const blocked = new Set(state.blockedUserIds || []);
    const snoozed = new Set(state.snoozedAuthorIds || []);
    const rawQuery = String(queryParam || '').trim();
    if (rawQuery !== lastQueryParam) {
        lastQueryParam = rawQuery;
        searchCategory = 'all';
    }
    const q = rawQuery.toLowerCase();

    const matches = (str) => !q || String(str || '').toLowerCase().includes(q);
    const people = Object.values(state.users).filter((u) => !blocked.has(u.id) && (matches(u.name) || matches(u.work) || matches(u.location)));
    const blockedGroupIds = new Set((state.groups || []).filter((g) => g.ownerId && blocked.has(g.ownerId)).map((g) => g.id));
    const posts = state.posts.filter((p) => (
        !state.hiddenPostIds.includes(p.id)
        && !blocked.has(p.authorId)
        && !snoozed.has(p.authorId)
        && !(p.groupId && blockedGroupIds.has(p.groupId))
        && (matches(p.text) || matches(state.users[p.authorId]?.name))
    ));
    const groups = state.groups.filter((g) => !blocked.has(g.ownerId) && (matches(g.name) || matches(g.description) || matches(g.category)));
    const listings = state.marketplace.filter((m) => !blocked.has(m.sellerId) && (matches(m.title) || matches(m.description) || matches(m.category)));
    const videos = state.videos.filter((v) => !blocked.has(v.authorId) && !snoozed.has(v.authorId) && (matches(v.title) || matches(v.category) || matches(state.users[v.authorId]?.name)));
    const events = (state.events || []).filter((e) => !blocked.has(e.hostId) && (matches(e.title) || matches(e.location) || matches(e.description)));
    const pages = (state.pages || []).filter((p) => !blocked.has(p.ownerId) && (matches(p.name) || matches(p.bio) || matches(p.category)));

    const queryInput = el('input', {
        type: 'search',
        className: 'field-input',
        dataset: { focusKey: 'search-page-input' },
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
        el('h1', { style: 'font-size:22px;margin-bottom:10px;padding:0 8px;' }, t('searchResults', {}, locale)),
        el('div', { style: 'margin-bottom:12px;' }, queryInput),
        ...SEARCH_CATS.map((cat) => el('button', {
            type: 'button',
            className: `side-item${searchCategory === cat.id ? ' active' : ''}`,
            onClick: () => {
                searchCategory = cat.id;
                requestViewRender();
            },
        }, [
            el('span', { className: 'side-icon-circle' }, iconSvg(cat.icon, { size: 17 })),
            el('span', {}, cat.label),
        ])),
    ]);

    const show = (cat) => searchCategory === 'all' || searchCategory === cat;
    const sliceFor = (arr, cap) => (searchCategory === 'all' ? arr.slice(0, cap) : arr);
    const sections = [];

    if (show('people') && people.length) {
        sections.push(el('div', { className: 'card', style: 'padding:16px;margin-bottom:16px;' }, [
            el('h2', { style: 'font-size:18px;margin-bottom:12px;' }, `People (${people.length})`),
            ...sliceFor(people, 6).map((person) => el('div', { className: 'search-entity-row' }, [
                avatarEl(person, { size: 'md', showOnline: showActive }),
                el('div', { style: 'flex:1;min-width:0;' }, [
                    el('div', { style: 'font-weight:700;' }, person.name),
                    el('div', { style: 'font-size:13px;color:var(--text-secondary);' }, `${person.work || 'Facebook member'}${person.location ? ` · ${person.location}` : ''}`),
                ]),
                el('button', { type: 'button', className: 'btn btn-secondary', onClick: () => navigateTo('profile', person.id) }, 'View Profile'),
            ])),
        ]));
    }

    if (show('groups') && groups.length) {
        sections.push(el('div', { className: 'card', style: 'padding:16px;margin-bottom:16px;' }, [
            el('h2', { style: 'font-size:18px;margin-bottom:12px;' }, `Groups (${groups.length})`),
            ...sliceFor(groups, 4).map((grp) => el('div', { className: 'search-entity-row' }, [
                el('img', { src: grp.avatar, alt: grp.name, loading: 'lazy', decoding: 'async', style: 'width:52px;height:52px;border-radius:10px;object-fit:cover;flex-shrink:0;' }),
                el('div', { style: 'flex:1;min-width:0;' }, [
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
            el('div', { className: 'cards-grid' }, sliceFor(listings, 4).map((item) => el('button', {
                type: 'button',
                className: 'card listing-card',
                style: 'text-align:left;',
                onClick: () => navigateTo('marketplace', item.id),
            }, [
                el('img', { src: item.image, alt: item.title, className: 'listing-card-img', loading: 'lazy', decoding: 'async' }),
                el('div', { className: 'listing-card-body' }, [
                    el('div', { className: 'listing-price' }, `$${item.price}`),
                    el('div', { className: 'listing-title' }, item.title),
                ]),
            ]))),
        ]));
    }

    if (show('events') && events.length) {
        sections.push(el('div', { className: 'card', style: 'padding:16px;margin-bottom:16px;' }, [
            el('h2', { style: 'font-size:18px;margin-bottom:12px;' }, `Events (${events.length})`),
            ...sliceFor(events, 4).map((ev) => el('div', { className: 'search-entity-row' }, [
                el('img', { src: ev.cover, alt: ev.title, loading: 'lazy', decoding: 'async', style: 'width:56px;height:56px;border-radius:10px;object-fit:cover;flex-shrink:0;' }),
                el('div', { style: 'flex:1;min-width:0;' }, [
                    el('div', { className: 'event-date-tag' }, ev.dateLabel),
                    el('div', { style: 'font-weight:700;' }, ev.title),
                ]),
                el('button', { type: 'button', className: 'btn btn-secondary', onClick: () => navigateTo('events', ev.id) }, 'View'),
            ])),
        ]));
    }

    if (show('pages') && pages.length) {
        sections.push(el('div', { className: 'card', style: 'padding:16px;margin-bottom:16px;' }, [
            el('h2', { style: 'font-size:18px;margin-bottom:12px;' }, `Pages (${pages.length})`),
            ...sliceFor(pages, 4).map((pg) => el('div', { className: 'search-entity-row' }, [
                el('img', { src: pg.avatar, alt: pg.name, loading: 'lazy', decoding: 'async', style: 'width:48px;height:48px;border-radius:50%;object-fit:cover;flex-shrink:0;' }),
                el('div', { style: 'flex:1;min-width:0;' }, [
                    el('div', { style: 'font-weight:700;' }, pg.name),
                    el('div', { style: 'font-size:13px;color:var(--text-secondary);' }, pg.category),
                ]),
                el('button', { type: 'button', className: 'btn btn-secondary', onClick: () => navigateTo('pages', pg.id) }, 'Open Page'),
            ])),
        ]));
    }

    if (show('videos') && videos.length) {
        sections.push(el('div', { className: 'card', style: 'padding:16px;margin-bottom:16px;' }, [
            el('h2', { style: 'font-size:18px;margin-bottom:12px;' }, `Videos (${videos.length})`),
            ...sliceFor(videos, 4).map((v) => el('div', { className: 'search-entity-row' }, [
                el('img', { src: v.thumbnail, alt: v.title, loading: 'lazy', decoding: 'async', style: 'width:76px;height:48px;border-radius:8px;object-fit:cover;flex-shrink:0;' }),
                el('div', { style: 'flex:1;min-width:0;' }, [
                    el('div', { style: 'font-weight:700;' }, v.title),
                    el('div', { style: 'font-size:13px;color:var(--text-secondary);' }, `${v.views} · ${formatDuration(v.durationSec)}`),
                ]),
                el('button', { type: 'button', className: 'btn btn-secondary', onClick: () => navigateTo('watch', v.id) }, 'Watch'),
            ])),
        ]));
    }

    if (show('posts') && posts.length) {
        sections.push(el('div', { style: 'display:flex;flex-direction:column;gap:14px;' }, [
            el('h2', { className: 'section-heading', style: 'margin-bottom:0;' }, `Posts (${posts.length})`),
            ...sliceFor(posts, 8).map((p) => renderPostCard(p)),
        ]));
    }

    const main = el('section', { className: 'view-content', 'aria-label': 'Search results list' }, [
        el('div', { style: 'max-width:720px;margin:0 auto;' }, [
            el('h2', { className: 'section-heading' }, rawQuery ? `"${rawQuery}"` : t('exploreAll', {}, locale)),
            sections.length
                ? el('div', {}, sections)
                : el('div', { className: 'card empty-state' }, [
                    el('h3', {}, `No matches for "${rawQuery}"`),
                    el('p', {}, 'Try a different keyword or switch back to All categories.'),
                ]),
        ]),
    ]);

    return {
        node: el('div', { className: 'two-col-layout' }, [sidebar, main]),
        cleanup: () => {
            if (typeof window !== 'undefined' && parseHash(window.location.hash).name !== 'search') {
                lastQueryParam = null;
            }
        },
    };
}
