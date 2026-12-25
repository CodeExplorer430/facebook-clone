/**
 * User Profile View (#/profile and #/profile/:userId).
 * Supports Cover Photo, Bio Inline Editor, Friend/Message Actions, and Posts/About/Friends/Photos tabs.
 */

import { store } from '../state/store.js';
import { el, avatarEl } from '../utils/dom.js';
import { iconSvg } from '../utils/icons.js';
import { renderComposerTrigger } from '../components/postComposer.js';
import { renderPostCard } from '../components/postCard.js';
import { confirmDialog, openLightbox, showToast } from '../components/modals.js';

let activeTab = 'posts';
let editingBio = false;

export function renderProfileView(targetUserId = null) {
    const state = store.getState();
    const userId = targetUserId && state.users[targetUserId] ? targetUserId : state.currentUserId;
    const user = state.users[userId];
    const isSelf = userId === state.currentUserId;
    const relation = state.friendships[userId] || 'none';

    const friendsList = Object.entries(state.friendships)
        .filter(([, status]) => status === 'friends')
        .map(([id]) => state.users[id])
        .filter(Boolean);

    const userPosts = state.posts.filter((p) => p.authorId === userId && !state.hiddenPostIds.includes(p.id));
    const userPhotos = [
        user.avatar,
        user.cover,
        ...userPosts.map((p) => p.image).filter(Boolean),
    ].filter((src, idx, arr) => src && arr.indexOf(src) === idx);

    const actionButtons = [];
    if (isSelf) {
        actionButtons.push(el('button', {
            type: 'button',
            className: 'btn btn-primary',
            onClick: () => {
                editingBio = !editingBio;
                store.setTheme(state.theme);
            },
        }, [iconSvg('edit', { size: 16, color: '#fff' }), editingBio ? 'Cancel Edit' : 'Edit bio']));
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
                    onConfirm: () => {
                        store.unfriend(userId);
                        showToast(`Removed ${user.name} from friends.`);
                    },
                }),
            }, [iconSvg('check', { size: 16 }), 'Friends']));
        } else if (relation === 'incoming') {
            actionButtons.push(el('button', {
                type: 'button',
                className: 'btn btn-primary',
                onClick: () => {
                    store.acceptFriend(userId);
                    showToast(`You and ${user.name} are now friends!`);
                },
            }, 'Confirm Request'));
        } else if (relation === 'pending_sent') {
            actionButtons.push(el('button', {
                type: 'button',
                className: 'btn btn-secondary',
                onClick: () => {
                    store.cancelFriendRequest(userId);
                    showToast('Friend request canceled.');
                },
            }, 'Cancel Request'));
        } else {
            actionButtons.push(el('button', {
                type: 'button',
                className: 'btn btn-primary',
                onClick: () => {
                    store.sendFriendRequest(userId);
                    showToast(`Friend request sent to ${user.name}.`);
                },
            }, [iconSvg('plus', { size: 16, color: '#fff' }), 'Add friend']));
        }
        actionButtons.push(el('button', {
            type: 'button',
            className: 'btn btn-secondary',
            onClick: () => store.openChat(userId),
        }, [iconSvg('messenger', { size: 16 }), 'Message']));
    }

    const headerBand = el('section', { className: 'profile-header-band', 'aria-label': `${user.name} profile header` }, [
        el('div', { className: 'profile-header-inner' }, [
            el('div', { className: 'profile-cover' }, [
                el('img', { src: user.cover || './images/stories/story2.jpg', alt: `${user.name} cover photo` }),
            ]),
            el('div', { className: 'profile-identity-bar' }, [
                el('div', { className: 'profile-identity-left' }, [
                    el('span', { className: 'avatar avatar-xl profile-avatar-frame' }, [
                        el('img', { src: user.avatar, alt: user.name }),
                    ]),
                    el('div', { className: 'profile-name-block' }, [
                        el('h1', {}, user.name),
                        el('div', { className: 'profile-friends-count' }, `${friendsList.length} friends`),
                    ]),
                ]),
                el('div', { className: 'profile-actions' }, actionButtons),
            ]),
            el('nav', { className: 'profile-tabs', role: 'tablist', 'aria-label': 'Profile sections' }, [
                { id: 'posts', label: 'Posts' },
                { id: 'about', label: 'About' },
                { id: 'friends', label: 'Friends' },
                { id: 'photos', label: 'Photos' },
            ].map((tab) => el('button', {
                type: 'button',
                role: 'tab',
                'aria-selected': String(activeTab === tab.id),
                className: `profile-tab-btn${activeTab === tab.id ? ' active' : ''}`,
                onClick: () => {
                    activeTab = tab.id;
                    store.setTheme(state.theme);
                },
            }, tab.label))),
        ]),
    ]);

    const bioInput = el('textarea', {
        className: 'field-textarea',
        rows: '3',
        maxlength: '160',
        value: user.bio || '',
        'aria-label': 'Edit your bio',
    });

    const introCard = el('aside', { className: 'card intro-card' }, [
        el('h2', { style: 'font-size:20px;' }, 'Intro'),
        editingBio && isSelf
            ? el('form', {
                style: 'display:flex;flex-direction:column;gap:8px;',
                onSubmit: (event) => {
                    event.preventDefault();
                    store.updateProfileBio(bioInput.value);
                    editingBio = false;
                    showToast('Bio updated.');
                },
            }, [
                bioInput,
                el('div', { style: 'display:flex;gap:8px;justify-content:flex-end;' }, [
                    el('button', { type: 'button', className: 'btn btn-secondary', onClick: () => { editingBio = false; store.setTheme(state.theme); } }, 'Cancel'),
                    el('button', { type: 'submit', className: 'btn btn-primary' }, 'Save'),
                ]),
            ])
            : el('p', { className: 'intro-bio' }, user.bio || 'No bio yet.'),
        user.work ? el('div', { className: 'intro-detail-row' }, [iconSvg('briefcase', { size: 18 }), el('span', {}, user.work)]) : null,
        user.location ? el('div', { className: 'intro-detail-row' }, [iconSvg('mapPin', { size: 18 }), el('span', {}, `Lives in ${user.location}`)]) : null,
        user.joined ? el('div', { className: 'intro-detail-row' }, [iconSvg('clock', { size: 18 }), el('span', {}, `Joined ${user.joined}`)]) : null,
    ]);

    let bodyNode;
    if (activeTab === 'posts') {
        bodyNode = el('div', { className: 'profile-body' }, [
            introCard,
            el('div', { style: 'display:flex;flex-direction:column;gap:16px;' }, [
                isSelf ? renderComposerTrigger() : null,
                userPosts.length
                    ? userPosts.map((post) => renderPostCard(post))
                    : el('div', { className: 'card empty-state' }, [
                        el('h3', {}, 'No posts yet'),
                        el('p', {}, `${user.name} hasn't shared any posts yet.`),
                    ]),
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
            ]),
        ]);
    } else if (activeTab === 'friends') {
        bodyNode = el('div', { className: 'profile-body single-col' }, [
            el('section', { className: 'card', style: 'padding:18px;' }, [
                el('h2', { style: 'margin-bottom:14px;' }, `Friends (${friendsList.length})`),
                el('div', { className: 'cards-grid' }, friendsList.map((f) => el('div', { className: 'card person-card' }, [
                    el('img', { src: f.avatar, alt: f.name, className: 'person-card-photo', loading: 'lazy' }),
                    el('div', { className: 'person-card-body' }, [
                        el('a', { href: `#/profile/${f.id}`, className: 'person-card-name' }, f.name),
                        el('span', { className: 'person-card-sub' }, f.location || 'Facebook friend'),
                        el('button', { type: 'button', className: 'btn btn-secondary btn-block', onClick: () => store.openChat(f.id) }, 'Message'),
                    ]),
                ]))),
            ]),
        ]);
    } else {
        bodyNode = el('div', { className: 'profile-body single-col' }, [
            el('section', { className: 'card', style: 'padding:18px;' }, [
                el('h2', { style: 'margin-bottom:14px;' }, `Photos (${userPhotos.length})`),
                el('div', { className: 'photos-grid' }, userPhotos.map((src, i) => el('button', {
                    type: 'button',
                    className: 'photo-tile',
                    'aria-label': `Open photo ${i + 1}`,
                    onClick: () => openLightbox(src, `${user.name}'s photo`),
                }, el('img', { src, alt: `${user.name} photo ${i + 1}`, loading: 'lazy' })))),
            ]),
        ]);
    }

    return el('div', {}, [headerBand, bodyNode]);
}
