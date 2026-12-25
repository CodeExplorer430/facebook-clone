/**
 * Friends Hub View (#/friends): Requests, Suggestions, and All Friends management.
 */

import { store } from '../state/store.js';
import { el } from '../utils/dom.js';
import { iconSvg } from '../utils/icons.js';
import { confirmDialog, showToast } from '../components/modals.js';

let friendsTab = 'home';

function personCard(person, status) {
    const actions = [];
    if (status === 'incoming') {
        actions.push(el('button', {
            type: 'button',
            className: 'btn btn-primary btn-block',
            onClick: () => {
                store.acceptFriend(person.id);
                showToast(`You and ${person.name} are now friends!`);
            },
        }, 'Confirm'));
        actions.push(el('button', {
            type: 'button',
            className: 'btn btn-secondary btn-block',
            onClick: () => {
                store.declineFriend(person.id);
                showToast('Friend request removed.');
            },
        }, 'Delete'));
    } else if (status === 'friends') {
        actions.push(el('button', {
            type: 'button',
            className: 'btn btn-primary btn-block',
            onClick: () => store.openChat(person.id),
        }, 'Message'));
        actions.push(el('button', {
            type: 'button',
            className: 'btn btn-secondary btn-block',
            onClick: () => confirmDialog({
                title: `Unfriend ${person.name}?`,
                message: `Remove ${person.name} from your friends list?`,
                confirmLabel: 'Unfriend',
                danger: true,
                onConfirm: () => {
                    store.unfriend(person.id);
                    showToast(`Unfriended ${person.name}.`);
                },
            }),
        }, 'Unfriend'));
    } else if (status === 'pending_sent') {
        actions.push(el('button', {
            type: 'button',
            className: 'btn btn-secondary btn-block',
            onClick: () => {
                store.cancelFriendRequest(person.id);
                showToast('Friend request canceled.');
            },
        }, 'Cancel request'));
    } else {
        actions.push(el('button', {
            type: 'button',
            className: 'btn btn-primary btn-block',
            onClick: () => {
                store.sendFriendRequest(person.id);
                showToast(`Friend request sent to ${person.name}.`);
            },
        }, 'Add friend'));
    }

    return el('article', { className: 'card person-card' }, [
        el('a', { href: `#/profile/${person.id}` }, [
            el('img', { src: person.avatar, alt: person.name, className: 'person-card-photo', loading: 'lazy' }),
        ]),
        el('div', { className: 'person-card-body' }, [
            el('a', { href: `#/profile/${person.id}`, className: 'person-card-name' }, person.name),
            el('span', { className: 'person-card-sub' }, person.location || 'Suggested for you'),
            el('div', { className: 'person-card-actions' }, actions),
        ]),
    ]);
}

export function renderFriendsView() {
    const state = store.getState();
    const others = Object.values(state.users).filter((u) => u.id !== state.currentUserId);
    const incoming = others.filter((u) => state.friendships[u.id] === 'incoming');
    const friends = others.filter((u) => state.friendships[u.id] === 'friends');
    const suggestions = others.filter((u) => !state.friendships[u.id] || state.friendships[u.id] === 'none' || state.friendships[u.id] === 'pending_sent');

    const sidebar = el('aside', { className: 'view-sidebar', 'aria-label': 'Friends menu' }, [
        el('h1', { style: 'font-size:24px;margin-bottom:12px;padding:0 8px;' }, 'Friends'),
        ...[
            { id: 'home', label: 'Home' },
            { id: 'requests', label: `Friend Requests (${incoming.length})` },
            { id: 'suggestions', label: `Suggestions (${suggestions.length})` },
            { id: 'all', label: `All Friends (${friends.length})` },
        ].map((item) => el('button', {
            type: 'button',
            className: `side-item${friendsTab === item.id ? ' active' : ''}`,
            onClick: () => {
                friendsTab = item.id;
                store.setTheme(state.theme);
            },
        }, [
            el('span', { className: 'side-icon-circle' }, iconSvg('friends', { size: 18 })),
            el('span', {}, item.label),
        ])),
    ]);

    const sections = [];
    if (friendsTab === 'home' || friendsTab === 'requests') {
        sections.push(el('section', { style: 'margin-bottom:28px;' }, [
            el('h2', { style: 'font-size:20px;margin-bottom:12px;' }, `Friend Requests (${incoming.length})`),
            incoming.length
                ? el('div', { className: 'cards-grid' }, incoming.map((p) => personCard(p, 'incoming')))
                : el('div', { className: 'card empty-state' }, 'No pending friend requests right now.'),
        ]));
    }
    if (friendsTab === 'home' || friendsTab === 'suggestions') {
        sections.push(el('section', { style: 'margin-bottom:28px;' }, [
            el('h2', { style: 'font-size:20px;margin-bottom:12px;' }, 'People You May Know'),
            suggestions.length
                ? el('div', { className: 'cards-grid' }, suggestions.map((p) => personCard(p, state.friendships[p.id] || 'none')))
                : el('div', { className: 'card empty-state' }, 'No more suggestions available.'),
        ]));
    }
    if (friendsTab === 'all') {
        sections.push(el('section', {}, [
            el('h2', { style: 'font-size:20px;margin-bottom:12px;' }, `All Friends (${friends.length})`),
            friends.length
                ? el('div', { className: 'cards-grid' }, friends.map((p) => personCard(p, 'friends')))
                : el('div', { className: 'card empty-state' }, 'You have not added any friends yet.'),
        ]));
    }

    return el('div', { className: 'two-col-layout' }, [
        sidebar,
        el('div', { className: 'view-content' }, sections),
    ]);
}
