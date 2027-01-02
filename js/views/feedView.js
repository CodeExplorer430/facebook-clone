/**
 * Home News Feed View (#/feed): Left Nav, Stories + Composer + Posts (Top / Most Recent) + Undo Hide,
 * Sponsored + Birthdays + Contacts + Group Conversations.
 */

import { store } from '../state/store.js';
import { navigateTo } from '../router.js';
import { el, avatarEl, bindTablistKeyboard } from '../utils/dom.js';
import { requestViewRender } from '../utils/renderBus.js';
import { iconSvg } from '../utils/icons.js';
import { t } from '../utils/i18n.js';
import { extractTrendingTags } from '../utils/richText.js';
import { renderStoriesRail } from '../components/stories.js';
import { renderComposerTrigger } from '../components/postComposer.js';
import { renderPostCard } from '../components/postCard.js';
import { showToast } from '../components/modals.js';

let feedFilter = 'all';
let feedSort = 'recent';
let showMoreSidebar = false;
let contactSearch = '';
let lastResetGen = -1;
const wishedBirthdayIds = new Set();

function syncFeedReset() {
    const gen = store.getResetGeneration();
    if (gen === lastResetGen) return;
    lastResetGen = gen;
    feedFilter = 'all';
    feedSort = 'recent';
    showMoreSidebar = false;
    contactSearch = '';
    wishedBirthdayIds.clear();
}

function reactionTotal(p) {
    return Object.values(p.reactions || {}).reduce((s, n) => s + Number(n || 0), 0);
}

export function renderFeedView() {
    syncFeedReset();
    const state = store.getState();
    const locale = state.locale || 'en';
    const me = state.users[state.currentUserId];
    const showActive = state.settings?.showActiveStatus !== false;
    const blocked = new Set(state.blockedUserIds || []);
    const pendingRequests = Object.entries(state.friendships)
        .filter(([id, s]) => s === 'incoming' && id !== state.currentUserId && !blocked.has(id)).length;

    const primaryLinks = [
        { label: t('friends', {}, locale), icon: 'friends', route: 'friends', badge: pendingRequests },
        { label: t('messenger', {}, locale), icon: 'messenger', route: 'messages' },
        { label: t('groups', {}, locale), icon: 'groups', route: 'groups' },
        { label: t('marketplace', {}, locale), icon: 'marketplace', route: 'marketplace' },
        { label: t('watch', {}, locale), icon: 'watch', route: 'watch' },
        { label: t('saved', {}, locale), icon: 'saved', route: 'saved' },
        { label: t('memories', {}, locale), icon: 'clock', route: 'memories' },
    ];

    const extraLinks = [
        { label: t('events', {}, locale), icon: 'calendar', route: 'events' },
        { label: t('pages', {}, locale), icon: 'flag', route: 'pages' },
        { label: t('gaming', {}, locale), icon: 'gaming', route: 'gaming' },
        { label: t('settingsPrivacy', {}, locale), icon: 'settings', route: 'settings' },
    ];

    const leftSidebar = el('aside', { className: 'sidebar-sticky feed-sidebar-left', 'aria-label': 'Shortcuts and navigation' }, [
        el('a', { href: '#/profile', className: 'side-item' }, [
            avatarEl(me, { size: 'sm' }),
            el('span', {}, me.name),
        ]),
        ...primaryLinks.map((item) => el('a', { href: `#/${item.route}`, className: 'side-item' }, [
            el('span', { className: 'side-icon-circle' }, iconSvg(item.icon, { size: 18 })),
            el('span', { style: 'flex:1;' }, item.label),
            item.badge ? el('span', { className: 'pill', style: 'padding:2px 8px;font-size:12px;' }, String(item.badge)) : null,
        ])),
        ...(showMoreSidebar ? extraLinks.map((item) => el('a', { href: `#/${item.route}`, className: 'side-item' }, [
            el('span', { className: 'side-icon-circle' }, iconSvg(item.icon, { size: 18 })),
            el('span', {}, item.label),
        ])) : []),
        el('button', {
            type: 'button',
            className: 'side-item',
            onClick: () => {
                showMoreSidebar = !showMoreSidebar;
                requestViewRender();
            },
        }, [
            el('span', { className: 'side-icon-circle', style: showMoreSidebar ? 'transform:rotate(180deg);' : '' }, iconSvg('caretDown', { size: 18 })),
            el('span', {}, showMoreSidebar ? t('seeLess', {}, locale) : t('seeMore', {}, locale)),
        ]),
        el('div', { className: 'divider' }),
        el('div', { className: 'side-heading' }, 'Your shortcuts'),
        ...state.groups.filter((g) => g.joined && !blocked.has(g.ownerId)).map((grp) => el('a', {
            href: `#/groups/${grp.id}`,
            className: 'side-item',
        }, [
            el('img', {
                src: grp.avatar,
                alt: grp.name,
                style: 'width:36px;height:36px;border-radius:8px;object-fit:cover;',
                loading: 'lazy',
                decoding: 'async',
            }),
            el('span', {}, grp.name),
        ])),
        el('div', { className: 'sidebar-footer' }, 'Privacy · Terms · Advertising · Ad Choices · Cookies · Meta © 2026'),
    ]);

    const snoozed = new Set(state.snoozedAuthorIds || []);
    const blockedGroupIds = new Set((state.groups || []).filter((g) => g.ownerId && blocked.has(g.ownerId)).map((g) => g.id));
    const visiblePosts = state.posts.filter((p) => {
        if (state.hiddenPostIds.includes(p.id)) return false;
        if (snoozed.has(p.authorId) || blocked.has(p.authorId)) return false;
        if (p.groupId && blockedGroupIds.has(p.groupId)) return false;
        if (feedFilter === 'photos') return Boolean(p.image || p.images?.length);
        if (feedFilter === 'groups') return Boolean(p.groupId);
        return true;
    });
    if (feedSort === 'top') {
        visiblePosts.sort((a, b) => (reactionTotal(b) + (b.comments?.length || 0) * 2) - (reactionTotal(a) + (a.comments?.length || 0) * 2));
    }

    const lastHiddenId = state.hiddenPostIds[state.hiddenPostIds.length - 1];
    const centerFeed = el('section', { className: 'feed-column', 'aria-label': 'News Feed' }, [
        renderStoriesRail(),
        renderComposerTrigger(),
        el('div', { className: 'feed-filter-bar' }, [
            bindTablistKeyboard(el('div', { className: 'feed-filter-pills', role: 'tablist', 'aria-label': 'Filter feed posts' }, [
                { id: 'all', label: t('allPosts', {}, locale) },
                { id: 'photos', label: t('photos', {}, locale) },
                { id: 'groups', label: t('groups', {}, locale) },
            ].map((pill) => el('button', {
                type: 'button',
                role: 'tab',
                'aria-selected': String(feedFilter === pill.id),
                className: `pill${feedFilter === pill.id ? ' active' : ''}`,
                onClick: () => {
                    feedFilter = pill.id;
                    requestViewRender();
                },
            }, pill.label))), 'feed-filter'),
            el('div', { className: 'feed-filter-pills', 'aria-label': 'Sort feed posts' }, [
                { id: 'recent', label: t('mostRecent', {}, locale) },
                { id: 'top', label: t('top', {}, locale) },
            ].map((opt) => el('button', {
                type: 'button',
                className: `pill${feedSort === opt.id ? ' active' : ''}`,
                'aria-pressed': String(feedSort === opt.id),
                style: 'font-size:12.5px;padding:4px 10px;',
                onClick: () => { feedSort = opt.id; requestViewRender(); },
            }, opt.label))),
        ]),
        lastHiddenId ? el('div', { className: 'card hidden-post-undo' }, [
            el('span', {}, `Post hidden (${state.hiddenPostIds.length} hidden in feed).`),
            el('button', {
                type: 'button',
                className: 'btn btn-secondary',
                onClick: () => {
                    store.unhidePost(lastHiddenId);
                    showToast('Post restored to your feed.');
                },
            }, 'Undo'),
        ]) : null,
        visiblePosts.length
            ? el('div', { style: 'display:flex;flex-direction:column;gap:16px;' }, visiblePosts.map((post, idx) => renderPostCard(post, { eagerMedia: idx === 0 })))
            : el('div', { className: 'card empty-state' }, [
                el('h3', {}, 'No matching posts'),
                el('p', {}, 'Try switching your filter or share something new above.'),
                el('button', {
                    type: 'button',
                    className: 'btn btn-primary',
                    onClick: () => {
                        feedFilter = 'all';
                        requestViewRender();
                    },
                }, 'Show all posts'),
            ]),
    ]);

    const contacts = Object.values(state.users)
        .filter((u) => u.id !== state.currentUserId && !blocked.has(u.id))
        .filter((u) => u.name.toLowerCase().includes(contactSearch.trim().toLowerCase()));

    const groupChats = Object.values(state.threads).filter((th) =>
        th.isGroup && !th.archived && (th.participants || []).includes(state.currentUserId)
    );

    const contactSearchInput = el('input', {
        type: 'search',
        className: 'field-input',
        dataset: { focusKey: 'feed-contact-search' },
        style: 'padding:6px 10px;font-size:13px;margin:4px 8px 8px;width:calc(100% - 16px);border-radius:999px;',
        placeholder: 'Filter contacts...',
        value: contactSearch,
        'aria-label': 'Filter contacts',
        onInput: (event) => {
            contactSearch = event.target.value;
            requestViewRender();
        },
    });

    const bdayId = (state.birthdays || []).find((id) => id !== state.currentUserId && !blocked.has(id) && state.users[id]);
    const birthdayUser = bdayId ? state.users[bdayId] : null;
    const alreadyWished = birthdayUser && wishedBirthdayIds.has(birthdayUser.id);
    const trendingTags = extractTrendingTags(visiblePosts, 6);

    const rightSidebar = el('aside', { className: 'sidebar-sticky feed-sidebar-right', 'aria-label': 'Sponsored, Trending, Birthdays and Contacts' }, [
        el('div', { className: 'side-heading' }, 'Sponsored'),
        ...state.sponsored.map((ad) => el('a', {
            href: '#/pages',
            className: 'sponsored-card',
            onClick: (event) => {
                event.preventDefault();
                navigateTo('pages');
            },
        }, [
            el('img', { src: ad.image, alt: ad.title, loading: 'lazy', decoding: 'async' }),
            el('div', {}, [
                el('h3', {}, ad.title),
                el('p', {}, ad.domain),
            ]),
        ])),
        trendingTags.length ? el('div', {}, [
            el('div', { className: 'divider' }),
            el('div', { className: 'side-heading' }, t('trendingTopics', {}, locale)),
            el('div', { className: 'trending-tags-list' }, trendingTags.map(({ tag, count }) => el('a', {
                href: `#/search/${encodeURIComponent(tag)}`,
                className: 'pill',
                style: 'font-size:12.5px;padding:4px 10px;',
            }, `#${tag} · ${count}`))),
        ]) : null,
        el('div', { className: 'divider' }),
        birthdayUser ? el('div', {}, [
            el('div', { className: 'side-heading' }, 'Birthdays'),
            el('button', {
                type: 'button',
                className: 'side-item',
                onClick: () => {
                    if (alreadyWished) {
                        store.openChat(birthdayUser.id);
                        return;
                    }
                    const res = store.sendMessage(birthdayUser.id, `Happy Birthday, ${birthdayUser.name.split(' ')[0]}! 🎉`);
                    if (!res.ok) {
                        if (res.error) showToast(res.error);
                        return;
                    }
                    wishedBirthdayIds.add(birthdayUser.id);
                    store.openChat(birthdayUser.id);
                    showToast(`Sent birthday wish to ${birthdayUser.name}!`);
                },
            }, [
                el('span', { className: 'side-icon-circle' }, iconSvg('gift', { size: 18, color: '#e41e3f' })),
                el('span', { style: 'font-size:14px;' }, alreadyWished
                    ? `You wished ${birthdayUser.name} a Happy Birthday! Open chat`
                    : `${birthdayUser.name} has a birthday today. Click to send a wish!`),
            ]),
            el('div', { className: 'divider' }),
        ]) : null,
        el('div', { className: 'side-heading' }, t('contacts', {}, locale)),
        contactSearchInput,
        ...contacts.map((contact) => el('button', {
            type: 'button',
            className: 'side-item',
            onClick: () => store.openChat(contact.id),
        }, [
            avatarEl(contact, { size: 'sm', showOnline: showActive && contact.online }),
            el('span', {}, contact.name),
        ])),
        groupChats.length ? el('div', {}, [
            el('div', { className: 'divider' }),
            el('div', { className: 'side-heading' }, 'Group conversations'),
            ...groupChats.map((gc) => {
                const firstOtherId = gc.participants.find((id) => id !== state.currentUserId && !blocked.has(id))
                    || gc.participants.find((id) => id !== state.currentUserId);
                const firstOther = state.users[firstOtherId];
                return el('button', {
                    type: 'button',
                    className: 'side-item',
                    onClick: () => navigateTo('messages', gc.id),
                }, [
                    avatarEl(firstOther || me, { size: 'sm', showOnline: false }),
                    el('span', {}, gc.name),
                ]);
            }),
        ]) : null,
    ]);

    return el('div', { className: 'three-col-layout' }, [leftSidebar, centerFeed, rightSidebar]);
}
