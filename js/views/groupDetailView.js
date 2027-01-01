/**
 * Dedicated Group Detail View (#/groups/:groupId):
 * Cover photo, Join/Leave, Discussion / Members / Media / About tabs, inline Group Composer & search.
 */

import { store } from '../state/store.js';
import { el, bindTablistKeyboard } from '../utils/dom.js';
import { requestViewRender } from '../utils/renderBus.js';
import { iconSvg } from '../utils/icons.js';
import { t } from '../utils/i18n.js';
import { renderComposerTrigger } from '../components/postComposer.js';
import { renderPostCard } from '../components/postCard.js';
import { openLightbox, showToast } from '../components/modals.js';

let detailTab = 'discussion';
let groupQuery = '';
let lastGroupId = null;
let lastResetGen = -1;

export function renderGroupDetailView(groupId) {
    const gen = store.getResetGeneration();
    if (gen !== lastResetGen || groupId !== lastGroupId) {
        lastResetGen = gen;
        lastGroupId = groupId;
        detailTab = 'discussion';
        groupQuery = '';
    }

    const state = store.getState();
    const locale = state.locale || 'en';
    const blocked = new Set(state.blockedUserIds || []);
    const snoozed = new Set(state.snoozedAuthorIds || []);
    const rawGrp = state.groups.find((g) => g.id === groupId);
    const grp = rawGrp && !blocked.has(rawGrp.ownerId) ? rawGrp : null;
    if (!grp) {
        return el('div', { className: 'view-content' }, el('div', { className: 'card empty-state' }, [
            el('h2', {}, 'Group not found'),
            el('a', { href: '#/groups', className: 'btn btn-primary' }, t('groupsTitle', {}, locale)),
        ]));
    }

    const allGroupPosts = state.posts.filter((p) => (
        p.groupId === grp.id
        && !state.hiddenPostIds.includes(p.id)
        && !blocked.has(p.authorId)
        && !snoozed.has(p.authorId)
    ));
    const q = groupQuery.trim().toLowerCase();
    const posts = allGroupPosts.filter((p) => !q || p.text.toLowerCase().includes(q));
    const members = grp.ownerId && grp.members === '1 member'
        ? (!blocked.has(grp.ownerId) && state.users[grp.ownerId] ? [state.users[grp.ownerId]] : [])
        : Object.values(state.users).filter((u) => !blocked.has(u.id)).slice(0, 7);
    const postImages = allGroupPosts.flatMap((p) => (p.images?.length ? p.images : (p.image ? [p.image] : [])));
    const media = [grp.avatar, ...postImages].filter((src, idx, arr) => src && arr.indexOf(src) === idx);

    const headerBand = el('section', { className: 'profile-header-band' }, [
        el('div', { className: 'profile-header-inner' }, [
            el('div', { className: 'group-hero-cover' }, el('img', { src: grp.avatar, alt: grp.name, decoding: 'async' })),
            el('div', { style: 'padding:18px 28px 12px;display:flex;justify-content:space-between;align-items:center;gap:14px;flex-wrap:wrap;' }, [
                el('div', {}, [
                    el('h1', { style: 'font-size:26px;' }, grp.name),
                    el('div', { className: 'search-result-meta', style: 'font-size:14px;margin-top:4px;' }, `${grp.privacy || 'Public'} group · ${grp.members} · ${grp.category}`),
                ]),
                el('div', { style: 'display:flex;gap:8px;flex-wrap:wrap;' }, [
                    el('button', {
                        type: 'button',
                        className: `btn ${grp.joined ? 'btn-secondary' : 'btn-primary'}`,
                        onClick: () => {
                            const wasJoined = Boolean(grp.joined);
                            store.toggleJoinGroup(grp.id);
                            showToast(wasJoined ? `Left ${grp.name}.` : `Joined ${grp.name}!`);
                        },
                    }, grp.joined ? t('joined', {}, locale) : t('joinGroup', {}, locale)),
                    el('button', {
                        type: 'button',
                        className: 'btn btn-secondary',
                        onClick: () => showToast(`Invite link copied for ${grp.name}.`),
                    }, [iconSvg('plus', { size: 15 }), t('invite', {}, locale)]),
                    el('a', { href: '#/groups', className: 'btn btn-ghost' }, t('groupsTitle', {}, locale)),
                ]),
            ]),
            bindTablistKeyboard(el('nav', { className: 'profile-tabs', role: 'tablist', 'aria-label': 'Group sections' }, [
                { id: 'discussion', label: t('discussion', {}, locale) },
                { id: 'members', label: `${t('membersLabel', {}, locale)} (${members.length})` },
                { id: 'media', label: `${t('mediaLabel', {}, locale)} (${media.length})` },
                { id: 'about', label: t('about', {}, locale) },
            ].map((tab) => el('button', {
                type: 'button',
                role: 'tab',
                'aria-selected': String(detailTab === tab.id),
                className: `profile-tab-btn${detailTab === tab.id ? ' active' : ''}`,
                onClick: () => { detailTab = tab.id; requestViewRender(); },
            }, tab.label))), 'group-section'),
        ]),
    ]);

    let bodyNode;
    if (detailTab === 'discussion') {
        bodyNode = el('div', { className: 'profile-body' }, [
            el('aside', { className: 'card intro-card' }, [
                el('h2', { style: 'font-size:18px;' }, 'About this group'),
                el('p', { style: 'font-size:14px;color:var(--text-secondary);' }, grp.description),
                el('input', {
                    type: 'search',
                    className: 'field-input',
                    dataset: { focusKey: 'group-post-search' },
                    style: 'padding:7px 12px;border-radius:999px;font-size:13.5px;',
                    placeholder: 'Search group posts...',
                    value: groupQuery,
                    'aria-label': 'Search posts in this group',
                    onInput: (e) => { groupQuery = e.target.value; requestViewRender(); },
                }),
            ]),
            el('div', { style: 'display:flex;flex-direction:column;gap:16px;' }, [
                grp.joined ? renderComposerTrigger(grp.id) : null,
                posts.length ? posts.map((p) => renderPostCard(p)) : el('div', { className: 'card empty-state' }, 'No posts yet in this group — start the discussion!'),
            ]),
        ]);
    } else if (detailTab === 'members') {
        bodyNode = el('div', { className: 'profile-body single-col' }, [
            el('section', { className: 'card', style: 'padding:18px;' }, [
                el('h2', { style: 'margin-bottom:14px;' }, `Members (${grp.members})`),
                el('div', { className: 'cards-grid' }, members.map((m) => el('div', { className: 'card person-card' }, [
                    el('img', { src: m.avatar, alt: m.name, className: 'person-card-photo', loading: 'lazy', decoding: 'async' }),
                    el('div', { className: 'person-card-body' }, [
                        el('a', { href: `#/profile/${m.id}`, className: 'person-card-name' }, m.name),
                        el('span', { className: 'person-card-sub' }, m.location || 'Member'),
                        m.id !== state.currentUserId
                            ? el('button', { type: 'button', className: 'btn btn-secondary btn-block', onClick: () => store.openChat(m.id) }, 'Message')
                            : el('a', { href: '#/profile', className: 'btn btn-secondary btn-block' }, 'Your Profile'),
                    ]),
                ]))),
            ]),
        ]);
    } else if (detailTab === 'media') {
        bodyNode = el('div', { className: 'profile-body single-col' }, [
            el('section', { className: 'card', style: 'padding:18px;' }, [
                el('h2', { style: 'margin-bottom:14px;' }, 'Shared Group Media'),
                el('div', { className: 'photos-grid' }, media.map((src, i) => el('button', {
                    type: 'button',
                    className: 'photo-tile',
                    'aria-label': `View group media ${i + 1}`,
                    onClick: () => openLightbox(media, grp.name, i),
                }, el('img', { src, alt: `${grp.name} photo ${i + 1}`, loading: 'lazy', decoding: 'async' })))),
            ]),
        ]);
    } else {
        const isPrivate = grp.privacy === 'Private';
        bodyNode = el('div', { className: 'profile-body single-col' }, [
            el('section', { className: 'card intro-card' }, [
                el('h2', {}, `${t('about', {}, locale)} ${grp.name}`),
                el('p', {}, grp.description),
                el('div', { className: 'divider' }),
                el('div', { className: 'intro-detail-row' }, [
                    iconSvg(isPrivate ? 'lock' : 'globe', { size: 17 }),
                    el('span', {}, isPrivate
                        ? "Private — Only members can see who's in the group and what they post."
                        : "Public — Anyone can see who's in the group and what they post."),
                ]),
                el('div', { className: 'intro-detail-row' }, [iconSvg('groups', { size: 17 }), el('span', {}, `${grp.members} · ${grp.postsPerDay}`)]),
            ]),
        ]);
    }

    return el('div', {}, [headerBand, bodyNode]);
}
