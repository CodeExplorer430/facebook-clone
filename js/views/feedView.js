/**
 * Home News Feed View (#/feed): Left Nav, Stories + Composer + Posts + Undo Hide,
 * Sponsored + Birthdays + Contacts + Group Conversations.
 */

import { store } from '../state/store.js';
import { navigateTo } from '../router.js';
import { el, avatarEl } from '../utils/dom.js';
import { iconSvg } from '../utils/icons.js';
import { renderStoriesRail } from '../components/stories.js';
import { renderComposerTrigger } from '../components/postComposer.js';
import { renderPostCard } from '../components/postCard.js';
import { showToast } from '../components/modals.js';

let feedFilter = 'all';
let showMoreSidebar = false;
let contactSearch = '';

export function renderFeedView() {
    const state = store.getState();
    const me = state.users[state.currentUserId];
    const pendingRequests = Object.values(state.friendships).filter((s) => s === 'incoming').length;

    const primaryLinks = [
        { label: 'Friends', icon: 'friends', route: 'friends', badge: pendingRequests },
        { label: 'Messenger', icon: 'messenger', route: 'messages' },
        { label: 'Groups', icon: 'groups', route: 'groups' },
        { label: 'Marketplace', icon: 'marketplace', route: 'marketplace' },
        { label: 'Watch', icon: 'watch', route: 'watch' },
        { label: 'Saved', icon: 'saved', route: 'saved' },
        { label: 'Memories', icon: 'clock', route: 'memories' },
    ];

    const extraLinks = [
        { label: 'Events', icon: 'calendar', route: 'events' },
        { label: 'Pages', icon: 'flag', route: 'pages' },
        { label: 'Gaming', icon: 'gaming', route: 'gaming' },
        { label: 'Settings & Privacy', icon: 'settings', route: 'settings' },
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
                store.setTheme(state.theme);
            },
        }, [
            el('span', { className: 'side-icon-circle' }, iconSvg('caretDown', { size: 18 })),
            el('span', {}, showMoreSidebar ? 'See less' : 'See more'),
        ]),
        el('div', { className: 'divider' }),
        el('div', { className: 'side-heading' }, 'Your shortcuts'),
        ...state.groups.filter((g) => g.joined).map((grp) => el('a', {
            href: `#/groups/${grp.id}`,
            className: 'side-item',
        }, [
            el('img', {
                src: grp.avatar,
                alt: grp.name,
                style: 'width:36px;height:36px;border-radius:8px;object-fit:cover;',
                loading: 'lazy',
            }),
            el('span', {}, grp.name),
        ])),
        el('div', { className: 'sidebar-footer' }, 'Privacy · Terms · Advertising · Ad Choices · Cookies · Meta © 2026'),
    ]);

    const snoozed = new Set(state.snoozedAuthorIds || []);
    const visiblePosts = state.posts.filter((p) => {
        if (state.hiddenPostIds.includes(p.id)) return false;
        if (snoozed.has(p.authorId)) return false;
        if (feedFilter === 'photos') return Boolean(p.image || p.images?.length);
        if (feedFilter === 'groups') return Boolean(p.groupId);
        return true;
    });

    const lastHiddenId = state.hiddenPostIds[state.hiddenPostIds.length - 1];
    const centerFeed = el('section', { className: 'feed-column', 'aria-label': 'News Feed' }, [
        renderStoriesRail(),
        renderComposerTrigger(),
        el('div', { className: 'feed-filter-bar' }, [
            el('div', { className: 'feed-filter-pills', role: 'tablist', 'aria-label': 'Filter feed posts' }, [
                { id: 'all', label: 'All posts' },
                { id: 'photos', label: 'Photos' },
                { id: 'groups', label: 'Groups' },
            ].map((pill) => el('button', {
                type: 'button',
                role: 'tab',
                'aria-selected': String(feedFilter === pill.id),
                className: `pill${feedFilter === pill.id ? ' active' : ''}`,
                onClick: () => {
                    feedFilter = pill.id;
                    store.setTheme(state.theme);
                },
            }, pill.label))),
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
            ? el('div', { style: 'display:flex;flex-direction:column;gap:16px;' }, visiblePosts.map((post) => renderPostCard(post)))
            : el('div', { className: 'card empty-state' }, [
                el('h3', {}, 'No matching posts'),
                el('p', {}, 'Try switching your filter or share something new above.'),
                el('button', {
                    type: 'button',
                    className: 'btn btn-primary',
                    onClick: () => {
                        feedFilter = 'all';
                        store.setTheme(state.theme);
                    },
                }, 'Show all posts'),
            ]),
    ]);

    const contacts = Object.values(state.users)
        .filter((u) => u.id !== state.currentUserId)
        .filter((u) => u.name.toLowerCase().includes(contactSearch.trim().toLowerCase()));

    const groupChats = Object.values(state.threads).filter((t) => t.isGroup && !t.archived);

    const contactSearchInput = el('input', {
        type: 'search',
        className: 'field-input',
        style: 'padding:6px 10px;font-size:13px;margin:4px 8px 8px;width:calc(100% - 16px);border-radius:999px;',
        placeholder: 'Filter contacts...',
        value: contactSearch,
        'aria-label': 'Filter contacts',
        onInput: (event) => {
            contactSearch = event.target.value;
            store.setTheme(state.theme);
        },
    });

    const birthdayUser = state.users[state.birthdays[0]];

    const rightSidebar = el('aside', { className: 'sidebar-sticky feed-sidebar-right', 'aria-label': 'Sponsored, Birthdays and Contacts' }, [
        el('div', { className: 'side-heading' }, 'Sponsored'),
        ...state.sponsored.map((ad) => el('a', {
            href: '#/marketplace',
            className: 'sponsored-card',
            onClick: (event) => {
                event.preventDefault();
                navigateTo('marketplace');
            },
        }, [
            el('img', { src: ad.image, alt: ad.title, loading: 'lazy', decoding: 'async' }),
            el('div', {}, [
                el('h3', {}, ad.title),
                el('p', {}, ad.domain),
            ]),
        ])),
        el('div', { className: 'divider' }),
        birthdayUser ? el('div', {}, [
            el('div', { className: 'side-heading' }, 'Birthdays'),
            el('button', {
                type: 'button',
                className: 'side-item',
                onClick: () => {
                    store.sendMessage(birthdayUser.id, `Happy Birthday, ${birthdayUser.name.split(' ')[0]}! 🎉`);
                    store.openChat(birthdayUser.id);
                    showToast(`Sent birthday wish to ${birthdayUser.name}!`);
                },
            }, [
                el('span', { className: 'side-icon-circle' }, iconSvg('gift', { size: 18, color: '#e41e3f' })),
                el('span', { style: 'font-size:14px;' }, `${birthdayUser.name} has a birthday today. Click to send a wish!`),
            ]),
            el('div', { className: 'divider' }),
        ]) : null,
        el('div', { className: 'side-heading' }, 'Contacts'),
        contactSearchInput,
        ...contacts.map((contact) => el('button', {
            type: 'button',
            className: 'side-item',
            onClick: () => store.openChat(contact.id),
        }, [
            avatarEl(contact, { size: 'sm', showOnline: state.settings?.showActiveStatus !== false && contact.online }),
            el('span', {}, contact.name),
        ])),
        groupChats.length ? el('div', {}, [
            el('div', { className: 'divider' }),
            el('div', { className: 'side-heading' }, 'Group conversations'),
            ...groupChats.map((gc) => {
                const firstOther = state.users[gc.participants.find((id) => id !== state.currentUserId)];
                return el('button', {
                    type: 'button',
                    className: 'side-item',
                    onClick: () => navigateTo('messages', gc.id),
                }, [
                    avatarEl(firstOther || me, { size: 'sm', showOnline: true }),
                    el('span', {}, gc.name),
                ]);
            }),
        ]) : null,
    ]);

    return el('div', { className: 'three-col-layout' }, [leftSidebar, centerFeed, rightSidebar]);
}
