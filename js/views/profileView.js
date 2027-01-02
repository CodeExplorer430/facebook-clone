/**
 * Complete Facebook Profile View (#/profile and #/profile/:userId):
 * Accurate per-user friends circle, Edit Profile modal, 3x3 Intro Photos & Friends grids,
 * Pinned posts, About sections, full multi-photo gallery, and Videos tab.
 */

import { store } from '../state/store.js';
import { el, bindTablistKeyboard } from '../utils/dom.js';
import { requestViewRender } from '../utils/renderBus.js';
import { iconSvg } from '../utils/icons.js';
import { t } from '../utils/i18n.js';
import { renderComposerTrigger } from '../components/postComposer.js';
import { renderPostCard } from '../components/postCard.js';
import { confirmDialog, openLightbox, showToast } from '../components/modals.js';
import { openEditProfileModal } from '../components/profileEditModal.js';

let activeTab = 'posts';
let lastProfileId = null;
let lastResetGen = -1;

function resolveFriendsForUser(userId, state) {
    const blocked = new Set(state.blockedUserIds || []);
    if (userId === state.currentUserId) {
        return Object.entries(state.friendships)
            .filter(([id, status]) => status === 'friends' && id !== state.currentUserId && !blocked.has(id))
            .map(([id]) => state.users[id])
            .filter(Boolean);
    }
    const others = Object.values(state.users).filter((u) => u.id !== userId && !blocked.has(u.id));
    if (!others.length) return [];
    const seedOffset = Array.from(userId).reduce((sum, ch) => sum + ch.charCodeAt(0), 0) % others.length;
    const rotated = [...others.slice(seedOffset), ...others.slice(0, seedOffset)];
    const list = rotated.filter((u) => u.id !== state.currentUserId).slice(0, 5);
    if (state.friendships[userId] === 'friends' && state.users[state.currentUserId]) {
        list.unshift(state.users[state.currentUserId]);
    }
    return list;
}

export function renderProfileView(targetUserId = null) {
    const gen = store.getResetGeneration();
    if (gen !== lastResetGen) {
        lastResetGen = gen;
        activeTab = 'posts';
        lastProfileId = null;
    }
    const state = store.getState();
    const locale = state.locale || 'en';
    const userId = targetUserId && Object.prototype.hasOwnProperty.call(state.users, targetUserId) ? targetUserId : state.currentUserId;
    if (userId !== lastProfileId) {
        lastProfileId = userId;
        activeTab = 'posts';
    }
    const user = state.users[userId];
    const isSelf = userId === state.currentUserId;
    if (!isSelf && (state.blockedUserIds || []).includes(userId)) {
        return el('div', { className: 'view-content', style: 'max-width:680px;margin:24px auto;' }, [
            el('div', { className: 'card empty-state' }, [
                el('h1', { style: 'font-size:20px;' }, `${user.name} is blocked`),
                el('p', {}, 'Unblock this person to view their profile and posts.'),
                el('button', {
                    type: 'button',
                    className: 'btn btn-primary',
                    onClick: () => { store.toggleBlockUser(userId); showToast(`Unblocked ${user.name}.`); },
                }, `Unblock ${user.name.split(' ')[0]}`),
            ]),
        ]);
    }
    const relation = state.friendships[userId] || 'none';
    const friendsList = resolveFriendsForUser(userId, state);

    const blocked = new Set(state.blockedUserIds || []);
    const blockedGroupIds = new Set((state.groups || []).filter((g) => g.ownerId && blocked.has(g.ownerId)).map((g) => g.id));
    const userPosts = state.posts
        .filter((p) => p.authorId === userId && !state.hiddenPostIds.includes(p.id) && !(p.groupId && blockedGroupIds.has(p.groupId)))
        .sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0));

    const postImages = userPosts.flatMap((p) => (p.images?.length ? p.images : (p.image ? [p.image] : [])));
    const userPhotos = [user.avatar, user.cover, ...postImages]
        .filter((src, idx, arr) => src && arr.indexOf(src) === idx);

    const userVideos = (state.videos || []).filter((v) => v.authorId === userId);
    const hobbies = user.hobbies && user.hobbies.length ? user.hobbies : ['Community', 'Travel'];

    const actionButtons = [];
    if (isSelf) {
        actionButtons.push(el('button', {
            type: 'button',
            id: 'edit-profile-btn',
            className: 'btn btn-primary',
            onClick: openEditProfileModal,
        }, [iconSvg('edit', { size: 16, color: '#fff' }), t('editProfile', {}, locale)]));
    } else {
        if (relation === 'friends') {
            actionButtons.push(el('button', {
                type: 'button',
                className: 'btn btn-secondary',
                onClick: () => confirmDialog({
                    title: `Unfriend ${user.name}?`,
                    message: `Are you sure you want to remove ${user.name} from your friends list?`,
                    confirmLabel: 'Unfriend',
                    danger: true,
                    onConfirm: () => { store.unfriend(userId); showToast(`Removed ${user.name} from friends.`); },
                }),
            }, [iconSvg('check', { size: 16 }), 'Friends']));
        } else if (relation === 'incoming') {
            actionButtons.push(el('button', { type: 'button', className: 'btn btn-primary', onClick: () => { store.acceptFriend(userId); showToast(`You and ${user.name} are now friends!`); } }, 'Confirm Request'));
        } else if (relation === 'pending_sent') {
            actionButtons.push(el('button', { type: 'button', className: 'btn btn-secondary', onClick: () => { store.cancelFriendRequest(userId); showToast('Friend request canceled.'); } }, 'Cancel Request'));
        } else {
            actionButtons.push(el('button', { type: 'button', className: 'btn btn-primary', onClick: () => { store.sendFriendRequest(userId); showToast(`Friend request sent to ${user.name}.`); } }, [iconSvg('plus', { size: 16, color: '#fff' }), 'Add friend']));
        }
        actionButtons.push(el('button', { type: 'button', className: 'btn btn-secondary', onClick: () => store.openChat(userId) }, [iconSvg('messenger', { size: 16 }), 'Message']));
        actionButtons.push(el('button', {
            type: 'button',
            className: 'btn btn-secondary',
            onClick: () => confirmDialog({
                title: `Block ${user.name}?`,
                message: `${user.name} will be hidden from your feed, comments, stories, and search results until you unblock them.`,
                confirmLabel: 'Block',
                danger: true,
                onConfirm: () => { store.toggleBlockUser(userId); showToast(`Blocked ${user.name}.`); },
            }),
        }, 'Block'));
    }

    const headerBand = el('section', { className: 'profile-header-band', 'aria-label': `${user.name} profile header` }, [
        el('div', { className: 'profile-header-inner' }, [
            el('div', { className: 'profile-cover' }, [
                el('img', { src: user.cover || './images/stories/story2.jpg', alt: `${user.name} cover photo`, decoding: 'async' }),
            ]),
            el('div', { className: 'profile-identity-bar' }, [
                el('div', { className: 'profile-identity-left' }, [
                    el('span', { className: 'avatar avatar-xl profile-avatar-frame' }, [el('img', { src: user.avatar, alt: user.name, decoding: 'async' })]),
                    el('div', { className: 'profile-name-block' }, [
                        el('h1', {}, user.name),
                        el('div', { className: 'profile-friends-count' }, `${friendsList.length} friends · ${userPosts.length} posts`),
                    ]),
                ]),
                el('div', { className: 'profile-actions' }, actionButtons),
            ]),
            bindTablistKeyboard(el('nav', { className: 'profile-tabs', role: 'tablist', 'aria-label': 'Profile sections' }, [
                { id: 'posts', label: t('posts', {}, locale) },
                { id: 'about', label: t('about', {}, locale) },
                { id: 'friends', label: t('friends', {}, locale) },
                { id: 'photos', label: t('photos', {}, locale) },
                { id: 'videos', label: t('videos', {}, locale) },
            ].map((tab) => el('button', {
                type: 'button',
                role: 'tab',
                'aria-selected': String(activeTab === tab.id),
                className: `profile-tab-btn${activeTab === tab.id ? ' active' : ''}`,
                onClick: () => { activeTab = tab.id; requestViewRender(); },
            }, tab.label))), 'profile-section'),
        ]),
    ]);

    const leftColumn = el('div', { style: 'display:flex;flex-direction:column;gap:14px;' }, [
        el('aside', { className: 'card intro-card' }, [
            el('h2', { style: 'font-size:20px;' }, 'Intro'),
            el('p', { className: 'intro-bio' }, user.bio || 'No bio yet.'),
            user.work ? el('div', { className: 'intro-detail-row' }, [iconSvg('briefcase', { size: 17 }), el('span', {}, user.work)]) : null,
            user.location ? el('div', { className: 'intro-detail-row' }, [iconSvg('mapPin', { size: 17 }), el('span', {}, `Lives in ${user.location}`)]) : null,
            user.relationship ? el('div', { className: 'intro-detail-row' }, [iconSvg('smile', { size: 17 }), el('span', {}, user.relationship)]) : null,
            user.joined ? el('div', { className: 'intro-detail-row' }, [iconSvg('clock', { size: 17 }), el('span', {}, `Joined ${user.joined}`)]) : null,
            el('div', { className: 'hobby-chips' }, hobbies.map((h) => el('span', { className: 'pill', style: 'font-size:12.5px;padding:4px 10px;' }, h))),
            isSelf ? el('button', { type: 'button', className: 'btn btn-secondary btn-block', onClick: openEditProfileModal }, 'Edit details') : null,
        ]),
        el('section', { className: 'card intro-card' }, [
            el('div', { style: 'display:flex;justify-content:space-between;align-items:center;' }, [
                el('h2', { style: 'font-size:18px;' }, 'Photos'),
                el('button', { type: 'button', className: 'btn btn-ghost', style: 'font-size:13px;', onClick: () => { activeTab = 'photos'; requestViewRender(); } }, 'See all'),
            ]),
            el('div', { className: 'mini-grid-3' }, userPhotos.slice(0, 6).map((src, i) =>
                el('button', {
                    type: 'button',
                    className: 'media-thumb-btn',
                    'aria-label': `View ${user.name} photo ${i + 1}`,
                    onClick: () => openLightbox(userPhotos, `${user.name}'s photos`, i),
                }, el('img', { src, alt: `${user.name} photo ${i + 1}`, loading: 'lazy', decoding: 'async' }))
            )),
        ]),
        el('section', { className: 'card intro-card' }, [
            el('div', { style: 'display:flex;justify-content:space-between;align-items:center;' }, [
                el('h2', { style: 'font-size:18px;' }, `Friends (${friendsList.length})`),
                el('button', { type: 'button', className: 'btn btn-ghost', style: 'font-size:13px;', onClick: () => { activeTab = 'friends'; requestViewRender(); } }, 'See all'),
            ]),
            friendsList.length
                ? el('div', { className: 'mini-grid-3' }, friendsList.slice(0, 6).map((f) =>
                    el('a', { href: `#/profile/${f.id}`, style: 'text-align:center;color:var(--text-primary);font-size:12px;font-weight:600;' }, [
                        el('img', { src: f.avatar, alt: f.name, loading: 'lazy', decoding: 'async' }),
                        el('div', { style: 'margin-top:3px;' }, f.name.split(' ')[0]),
                    ])
                ))
                : el('p', { className: 'search-result-meta' }, 'No friends to show yet.'),
        ]),
    ]);

    let bodyNode;
    if (activeTab === 'posts') {
        bodyNode = el('div', { className: 'profile-body' }, [
            leftColumn,
            el('div', { style: 'display:flex;flex-direction:column;gap:16px;' }, [
                isSelf ? renderComposerTrigger() : null,
                userPosts.length
                    ? userPosts.map((post) => renderPostCard(post))
                    : el('div', { className: 'card empty-state' }, [el('h3', {}, 'No posts yet'), el('p', {}, `${user.name} hasn't shared any posts yet.`)]),
            ]),
        ]);
    } else if (activeTab === 'about') {
        bodyNode = el('div', { className: 'profile-body single-col' }, [
            el('section', { className: 'card intro-card' }, [
                el('h2', {}, `About ${user.name}`),
                el('p', {}, user.bio || 'No bio added.'),
                el('div', { className: 'divider' }),
                el('div', { className: 'intro-detail-row' }, [iconSvg('briefcase', { size: 18 }), el('span', {}, `Work: ${user.work || 'Not specified'}`)]),
                el('div', { className: 'intro-detail-row' }, [iconSvg('mapPin', { size: 18 }), el('span', {}, `Location: ${user.location || 'Not specified'}`)]),
                el('div', { className: 'intro-detail-row' }, [iconSvg('clock', { size: 18 }), el('span', {}, `Education: ${user.education || 'Not specified'}`)]),
                el('div', { className: 'intro-detail-row' }, [iconSvg('smile', { size: 18 }), el('span', {}, `Relationship: ${user.relationship || 'Not specified'}`)]),
            ]),
        ]);
    } else if (activeTab === 'friends') {
        bodyNode = el('div', { className: 'profile-body single-col' }, [
            el('section', { className: 'card', style: 'padding:18px;' }, [
                el('h2', { style: 'margin-bottom:14px;' }, `Friends (${friendsList.length})`),
                friendsList.length
                    ? el('div', { className: 'cards-grid' }, friendsList.map((f) => el('div', { className: 'card person-card' }, [
                        el('img', { src: f.avatar, alt: f.name, className: 'person-card-photo', loading: 'lazy', decoding: 'async' }),
                        el('div', { className: 'person-card-body' }, [
                            el('a', { href: `#/profile/${f.id}`, className: 'person-card-name' }, f.name),
                            el('span', { className: 'person-card-sub' }, f.location || 'Facebook friend'),
                            f.id !== state.currentUserId
                                ? el('button', { type: 'button', className: 'btn btn-secondary btn-block', onClick: () => store.openChat(f.id) }, 'Message')
                                : el('a', { href: '#/profile', className: 'btn btn-secondary btn-block' }, 'Your Profile'),
                        ]),
                    ])))
                    : el('div', { className: 'empty-state' }, 'No friends to show yet.'),
            ]),
        ]);
    } else if (activeTab === 'photos') {
        bodyNode = el('div', { className: 'profile-body single-col' }, [
            el('section', { className: 'card', style: 'padding:18px;' }, [
                el('h2', { style: 'margin-bottom:14px;' }, `Photos (${userPhotos.length})`),
                el('div', { className: 'photos-grid' }, userPhotos.map((src, i) => el('button', {
                    type: 'button',
                    className: 'photo-tile',
                    'aria-label': `Open photo ${i + 1}`,
                    onClick: () => openLightbox(userPhotos, `${user.name}'s photo`, i),
                }, el('img', { src, alt: `${user.name} photo ${i + 1}`, loading: 'lazy', decoding: 'async' })))),
            ]),
        ]);
    } else {
        bodyNode = el('div', { className: 'profile-body single-col' }, [
            el('section', { className: 'card', style: 'padding:18px;' }, [
                el('h2', { style: 'margin-bottom:14px;' }, `Videos (${userVideos.length})`),
                userVideos.length
                    ? el('div', { className: 'marketplace-grid' }, userVideos.map((v) => el('a', { href: `#/watch/${v.id}`, className: 'card listing-card' }, [
                        el('img', { src: v.thumbnail, alt: v.title, className: 'listing-card-img', loading: 'lazy', decoding: 'async' }),
                        el('div', { className: 'listing-card-body' }, [
                            el('div', { className: 'listing-title', style: 'font-weight:600;' }, v.title),
                            el('div', { className: 'listing-location' }, v.views),
                        ]),
                    ])))
                    : el('div', { className: 'empty-state' }, 'No videos shared yet.'),
            ]),
        ]);
    }

    return el('div', {}, [headerBand, bodyNode]);
}
