/**
 * Saved Items View (#/saved): Filterable bookmarked posts, videos, and marketplace listings.
 */

import { store } from '../state/store.js';
import { navigateTo } from '../router.js';
import { el, formatRelativeTime } from '../utils/dom.js';
import { iconSvg } from '../utils/icons.js';
import { t } from '../utils/i18n.js';
import { requestViewRender } from '../utils/renderBus.js';
import { showToast } from '../components/modals.js';

let savedFilter = 'all';
let lastResetGen = -1;

function resolveSaved(item, state) {
    const blocked = new Set(state.blockedUserIds || []);
    const snoozed = new Set(state.snoozedAuthorIds || []);
    const blockedGroupIds = new Set((state.groups || []).filter((g) => g.ownerId && blocked.has(g.ownerId)).map((g) => g.id));
    if (item.type === 'post') {
        const post = state.posts.find((p) => p.id === item.refId);
        if (!post || state.hiddenPostIds.includes(post.id) || blocked.has(post.authorId) || snoozed.has(post.authorId) || (post.groupId && blockedGroupIds.has(post.groupId))) return null;
        const author = state.users[post.authorId];
        return {
            title: post.text.slice(0, 90) || 'Saved Post',
            sub: `Post by ${author?.name || 'Facebook User'} · Saved ${formatRelativeTime(item.savedAt)}`,
            image: post.image || post.images?.[0] || author?.avatar || './images/avatars/user1.jpg',
            route: 'post',
            param: post.id,
        };
    }
    if (item.type === 'video') {
        const vid = state.videos.find((v) => v.id === item.refId);
        if (!vid || blocked.has(vid.authorId) || snoozed.has(vid.authorId)) return null;
        return {
            title: vid.title,
            sub: `Video · ${vid.views} · Saved ${formatRelativeTime(item.savedAt)}`,
            image: vid.thumbnail || './images/watch/ramen.jpg',
            route: 'watch',
            param: vid.id,
        };
    }
    if (item.type === 'marketplace') {
        const mkt = state.marketplace.find((m) => m.id === item.refId);
        if (!mkt || blocked.has(mkt.sellerId)) return null;
        return {
            title: `${mkt.title} ($${mkt.price})`,
            sub: `Marketplace · ${mkt.location}`,
            image: mkt.image,
            route: 'marketplace',
            param: mkt.id,
        };
    }
    return null;
}

export function renderSavedView() {
    const gen = store.getResetGeneration();
    if (gen !== lastResetGen) {
        lastResetGen = gen;
        savedFilter = 'all';
    }
    const state = store.getState();
    const locale = state.locale || 'en';
    const resolved = state.savedItems
        .filter((i) => savedFilter === 'all' || i.type === savedFilter)
        .map((raw) => ({ raw, data: resolveSaved(raw, state) }))
        .filter((entry) => entry.data);

    const sidebar = el('aside', { className: 'view-sidebar', 'aria-label': 'Saved collections' }, [
        el('h1', { style: 'font-size:24px;margin-bottom:12px;padding:0 8px;' }, t('savedTitle', {}, locale)),
        ...[
            { id: 'all', label: t('allSaved', {}, locale) },
            { id: 'post', label: t('posts', {}, locale) },
            { id: 'video', label: t('videos', {}, locale) },
            { id: 'marketplace', label: t('marketplace', {}, locale) },
        ].map((tab) => el('button', {
            type: 'button',
            className: `side-item${savedFilter === tab.id ? ' active' : ''}`,
            onClick: () => {
                savedFilter = tab.id;
                requestViewRender();
            },
        }, [
            el('span', { className: 'side-icon-circle' }, iconSvg('saved', { size: 18 })),
            el('span', {}, tab.label),
        ])),
    ]);

    const list = resolved.length
        ? resolved.map(({ raw, data }) => el('article', { className: 'card saved-item-card' }, [
            el('img', { src: data.image, alt: data.title, className: 'saved-thumb', loading: 'lazy', decoding: 'async' }),
            el('div', { style: 'flex:1;min-width:0;' }, [
                el('h3', { style: 'font-size:16px;margin-bottom:4px;' }, data.title),
                el('p', { className: 'search-result-meta' }, data.sub),
                el('div', { style: 'display:flex;gap:8px;margin-top:10px;flex-wrap:wrap;' }, [
                    el('button', {
                        type: 'button',
                        className: 'btn btn-primary',
                        onClick: () => navigateTo(data.route, data.param),
                    }, t('open', {}, locale)),
                    el('button', {
                        type: 'button',
                        className: 'btn btn-secondary',
                        onClick: () => {
                            store.toggleSave(raw.type, raw.refId);
                            showToast('Removed from Saved.');
                        },
                    }, t('unsave', {}, locale)),
                ]),
            ]),
        ]))
        : el('div', { className: 'card empty-state' }, [
            el('h3', {}, 'No saved items'),
            el('p', {}, 'Save posts, videos, or Marketplace listings to revisit them here.'),
            el('button', { type: 'button', className: 'btn btn-primary', onClick: () => navigateTo('feed') }, 'Browse Feed'),
        ]);

    return el('div', { className: 'two-col-layout' }, [
        sidebar,
        el('div', { className: 'view-content' }, [
            el('div', { style: 'max-width:780px;margin:0 auto;' }, [
                el('h2', { style: 'font-size:20px;margin-bottom:14px;' }, t('savedItems', {}, locale)),
                ...(Array.isArray(list) ? list : [list]),
            ]),
        ]),
    ]);
}
