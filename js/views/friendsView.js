/**
 * Complete Friends Hub (#/friends): Requests, Suggestions with mutual friends mini-avatars,
 * All Friends with search, and Birthdays tab with inline wish input.
 */

import { store } from '../state/store.js';
import { el, avatarEl } from '../utils/dom.js';
import { iconSvg } from '../utils/icons.js';
import { confirmDialog, showToast } from '../components/modals.js';

let friendsTab = 'home';
let friendsSearch = '';

function personCard(person, status, mutuals) {
    const actions = [];
    if (status === 'incoming') {
        actions.push(el('button', { type: 'button', className: 'btn btn-primary btn-block', onClick: () => { store.acceptFriend(person.id); showToast(`You and ${person.name} are now friends!`); } }, 'Confirm'));
        actions.push(el('button', { type: 'button', className: 'btn btn-secondary btn-block', onClick: () => { store.declineFriend(person.id); showToast('Friend request removed.'); } }, 'Delete'));
    } else if (status === 'friends') {
        actions.push(el('button', { type: 'button', className: 'btn btn-primary btn-block', onClick: () => store.openChat(person.id) }, 'Message'));
        actions.push(el('button', {
            type: 'button',
            className: 'btn btn-secondary btn-block',
            onClick: () => confirmDialog({
                title: `Unfriend ${person.name}?`,
                message: `Remove ${person.name} from your friends list?`,
                confirmLabel: 'Unfriend',
                danger: true,
                onConfirm: () => { store.unfriend(person.id); showToast(`Unfriended ${person.name}.`); },
            }),
        }, 'Unfriend'));
    } else if (status === 'pending_sent') {
        actions.push(el('button', { type: 'button', className: 'btn btn-secondary btn-block', onClick: () => { store.cancelFriendRequest(person.id); showToast('Friend request canceled.'); } }, 'Cancel request'));
    } else {
        actions.push(el('button', { type: 'button', className: 'btn btn-primary btn-block', onClick: () => { store.sendFriendRequest(person.id); showToast(`Friend request sent to ${person.name}.`); } }, 'Add friend'));
    }

    return el('article', { className: 'card person-card' }, [
        el('a', { href: `#/profile/${person.id}` }, [el('img', { src: person.avatar, alt: person.name, className: 'person-card-photo', loading: 'lazy' })]),
        el('div', { className: 'person-card-body' }, [
            el('a', { href: `#/profile/${person.id}`, className: 'person-card-name' }, person.name),
            mutuals.length ? el('div', { className: 'mutual-row' }, [
                el('span', { className: 'mutual-avatars' }, mutuals.slice(0, 2).map((m) => el('img', { src: m.avatar, alt: m.name }))),
                el('span', {}, `${mutuals.length} mutual friends`),
            ]) : el('span', { className: 'person-card-sub' }, person.location || 'Suggested for you'),
            el('div', { className: 'person-card-actions' }, actions),
        ]),
    ]);
}

export function renderFriendsView() {
    const state = store.getState();
    const q = friendsSearch.trim().toLowerCase();
    const others = Object.values(state.users).filter((u) => u.id !== state.currentUserId);
    const filterBySearch = (list) => (q ? list.filter((u) => u.name.toLowerCase().includes(q)) : list);

    const incoming = filterBySearch(others.filter((u) => state.friendships[u.id] === 'incoming'));
    const friends = filterBySearch(others.filter((u) => state.friendships[u.id] === 'friends'));
    const suggestions = filterBySearch(others.filter((u) => !state.friendships[u.id] || state.friendships[u.id] === 'none' || state.friendships[u.id] === 'pending_sent'));
    const mutualSample = others.filter((u) => state.friendships[u.id] === 'friends').slice(0, 3);

    const sidebar = el('aside', { className: 'view-sidebar', 'aria-label': 'Friends menu' }, [
        el('h1', { style: 'font-size:24px;margin-bottom:12px;padding:0 8px;' }, 'Friends'),
        el('input', {
            type: 'search',
            className: 'field-input',
            style: 'margin-bottom:10px;border-radius:999px;padding:7px 12px;font-size:13.5px;',
            placeholder: 'Search Friends...',
            value: friendsSearch,
            'aria-label': 'Search friends',
            onInput: (e) => { friendsSearch = e.target.value; store.setTheme(state.theme); },
        }),
        ...[
            { id: 'home', label: 'Home' },
            { id: 'requests', label: `Friend Requests (${incoming.length})` },
            { id: 'suggestions', label: `Suggestions (${suggestions.length})` },
            { id: 'all', label: `All Friends (${friends.length})` },
            { id: 'birthdays', label: 'Birthdays' },
        ].map((item) => el('button', {
            type: 'button',
            className: `side-item${friendsTab === item.id ? ' active' : ''}`,
            onClick: () => { friendsTab = item.id; store.setTheme(state.theme); },
        }, [
            el('span', { className: 'side-icon-circle' }, iconSvg(item.id === 'birthdays' ? 'gift' : 'friends', { size: 18 })),
            el('span', {}, item.label),
        ])),
    ]);

    const sections = [];
    if (friendsTab === 'birthdays') {
        const bdayUser = state.users[state.birthdays[0]];
        const wishInput = el('input', { type: 'text', className: 'field-input', placeholder: `Write a birthday wish to ${bdayUser?.name || 'your friend'}...`, 'aria-label': 'Write birthday wish' });
        sections.push(el('section', { className: 'card', style: 'padding:20px;max-width:620px;margin:0 auto;' }, [
            el('h2', { style: 'font-size:20px;margin-bottom:14px;' }, 'Today\'s Birthdays'),
            bdayUser ? el('div', { style: 'display:flex;flex-direction:column;gap:12px;' }, [
                el('div', { className: 'post-author-row' }, [
                    avatarEl(bdayUser, { size: 'lg', showOnline: true }),
                    el('div', {}, [
                        el('a', { href: `#/profile/${bdayUser.id}`, className: 'post-author-name', style: 'font-size:16px;' }, bdayUser.name),
                        el('div', { className: 'search-result-meta' }, 'Celebrating a birthday today 🎉'),
                    ]),
                ]),
                el('form', {
                    style: 'display:flex;gap:8px;',
                    onSubmit: (e) => {
                        e.preventDefault();
                        if (!wishInput.value.trim()) return;
                        store.sendMessage(bdayUser.id, { text: wishInput.value.trim() });
                        store.openChat(bdayUser.id);
                        wishInput.value = '';
                        showToast(`Birthday wish sent to ${bdayUser.name}!`);
                    },
                }, [wishInput, el('button', { type: 'submit', className: 'btn btn-primary' }, 'Send')]),
            ]) : el('p', {}, 'No birthdays today.'),
        ]));
    } else {
        if (friendsTab === 'home' || friendsTab === 'requests') {
            sections.push(el('section', { style: 'margin-bottom:28px;' }, [
                el('h2', { style: 'font-size:20px;margin-bottom:12px;' }, `Friend Requests (${incoming.length})`),
                incoming.length
                    ? el('div', { className: 'cards-grid' }, incoming.map((p) => personCard(p, 'incoming', mutualSample)))
                    : el('div', { className: 'card empty-state' }, 'No pending friend requests right now.'),
            ]));
        }
        if (friendsTab === 'home' || friendsTab === 'suggestions') {
            sections.push(el('section', { style: 'margin-bottom:28px;' }, [
                el('h2', { style: 'font-size:20px;margin-bottom:12px;' }, 'People You May Know'),
                suggestions.length
                    ? el('div', { className: 'cards-grid' }, suggestions.map((p) => personCard(p, state.friendships[p.id] || 'none', mutualSample)))
                    : el('div', { className: 'card empty-state' }, 'No more suggestions available.'),
            ]));
        }
        if (friendsTab === 'all') {
            sections.push(el('section', {}, [
                el('h2', { style: 'font-size:20px;margin-bottom:12px;' }, `All Friends (${friends.length})`),
                friends.length
                    ? el('div', { className: 'cards-grid' }, friends.map((p) => personCard(p, 'friends', [])))
                    : el('div', { className: 'card empty-state' }, 'No matching friends found.'),
            ]));
        }
    }

    return el('div', { className: 'two-col-layout' }, [
        sidebar,
        el('div', { className: 'view-content' }, sections),
    ]);
}
