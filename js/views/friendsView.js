/**
 * Complete Friends Hub (#/friends): Requests, Suggestions with per-person mutual friends,
 * All Friends with focus-preserving search, and Birthdays tab with inline wish input.
 */

import { store } from '../state/store.js';
import { el, avatarEl } from '../utils/dom.js';
import { requestViewRender } from '../utils/renderBus.js';
import { iconSvg } from '../utils/icons.js';
import { t } from '../utils/i18n.js';
import { confirmDialog, showToast } from '../components/modals.js';

let friendsTab = 'home';
let friendsSearch = '';
let lastResetGen = -1;

function mutualFriendsFor(person, myFriends) {
    const pool = myFriends.filter((f) => f.id !== person.id);
    if (!pool.length) return [];
    const hash = Array.from(person.id).reduce((s, ch) => s + ch.charCodeAt(0), 0);
    const count = Math.min(pool.length, (hash % 3) + 1);
    const start = hash % pool.length;
    const rotated = [...pool.slice(start), ...pool.slice(0, start)];
    return rotated.slice(0, count);
}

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
        el('a', { href: `#/profile/${person.id}` }, [el('img', { src: person.avatar, alt: person.name, className: 'person-card-photo', loading: 'lazy', decoding: 'async' })]),
        el('div', { className: 'person-card-body' }, [
            el('a', { href: `#/profile/${person.id}`, className: 'person-card-name' }, person.name),
            mutuals.length ? el('div', { className: 'mutual-row' }, [
                el('span', { className: 'mutual-avatars' }, mutuals.slice(0, 2).map((m) => el('img', { src: m.avatar, alt: m.name }))),
                el('span', {}, `${mutuals.length} mutual ${mutuals.length === 1 ? 'friend' : 'friends'}`),
            ]) : el('span', { className: 'person-card-sub' }, person.location || 'Suggested for you'),
            el('div', { className: 'person-card-actions' }, actions),
        ]),
    ]);
}

export function renderFriendsView() {
    const gen = store.getResetGeneration();
    if (gen !== lastResetGen) {
        lastResetGen = gen;
        friendsTab = 'home';
        friendsSearch = '';
    }
    const state = store.getState();
    const locale = state.locale || 'en';
    const showActive = state.settings?.showActiveStatus !== false;
    const blocked = new Set(state.blockedUserIds || []);
    const q = friendsSearch.trim().toLowerCase();
    const others = Object.values(state.users).filter((u) => u.id !== state.currentUserId && !blocked.has(u.id));
    const filterBySearch = (list) => (q ? list.filter((u) => u.name.toLowerCase().includes(q)) : list);

    const allIncoming = others.filter((u) => state.friendships[u.id] === 'incoming');
    const allFriends = others.filter((u) => state.friendships[u.id] === 'friends');
    const allSuggestions = others.filter((u) => !state.friendships[u.id] || state.friendships[u.id] === 'none' || state.friendships[u.id] === 'pending_sent');

    const incoming = filterBySearch(allIncoming);
    const friends = filterBySearch(allFriends);
    const suggestions = filterBySearch(allSuggestions);

    const sidebar = el('aside', { className: 'view-sidebar', 'aria-label': 'Friends menu' }, [
        el('h1', { style: 'font-size:24px;margin-bottom:12px;padding:0 8px;' }, t('friendsTitle', {}, locale)),
        el('input', {
            type: 'search',
            className: 'field-input',
            dataset: { focusKey: 'friends-search' },
            style: 'margin-bottom:10px;border-radius:999px;padding:7px 12px;font-size:13.5px;',
            placeholder: 'Search Friends...',
            value: friendsSearch,
            'aria-label': 'Search friends',
            onInput: (e) => { friendsSearch = e.target.value; requestViewRender(); },
        }),
        ...[
            { id: 'home', label: t('navHome', {}, locale) },
            { id: 'requests', label: `${t('friendRequests', {}, locale)} (${allIncoming.length})` },
            { id: 'suggestions', label: `${t('suggestions', {}, locale)} (${allSuggestions.length})` },
            { id: 'all', label: `${t('allFriends', {}, locale)} (${allFriends.length})` },
            { id: 'birthdays', label: t('birthdays', {}, locale) },
        ].map((item) => el('button', {
            type: 'button',
            className: `side-item${friendsTab === item.id ? ' active' : ''}`,
            onClick: () => { friendsTab = item.id; requestViewRender(); },
        }, [
            el('span', { className: 'side-icon-circle' }, iconSvg(item.id === 'birthdays' ? 'gift' : 'friends', { size: 18 })),
            el('span', {}, item.label),
        ])),
    ]);

    const sections = [];
    if (friendsTab === 'birthdays') {
        const bdayUsers = filterBySearch((state.birthdays || [])
            .filter((id) => id !== state.currentUserId && !blocked.has(id))
            .map((id) => state.users[id])
            .filter(Boolean));
        sections.push(el('section', { className: 'card', style: 'padding:20px;max-width:620px;margin:0 auto;display:flex;flex-direction:column;gap:16px;' }, [
            el('h2', { style: 'font-size:20px;' }, 'Today\'s Birthdays'),
            bdayUsers.length ? bdayUsers.map((bdayUser) => {
                const wishInput = el('input', { type: 'text', className: 'field-input', placeholder: `Write a birthday wish to ${bdayUser.name}...`, 'aria-label': `Write birthday wish to ${bdayUser.name}` });
                return el('div', { style: 'display:flex;flex-direction:column;gap:12px;' }, [
                    el('div', { className: 'post-author-row' }, [
                        avatarEl(bdayUser, { size: 'lg', showOnline: showActive && bdayUser.online }),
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
                            const res = store.sendMessage(bdayUser.id, { text: wishInput.value.trim() });
                            if (!res.ok) {
                                if (res.error) showToast(res.error);
                                return;
                            }
                            store.openChat(bdayUser.id);
                            wishInput.value = '';
                            showToast(`Birthday wish sent to ${bdayUser.name}!`);
                        },
                    }, [wishInput, el('button', { type: 'submit', className: 'btn btn-primary' }, 'Send')]),
                ]);
            }) : el('p', {}, q ? 'No matching birthdays found.' : 'No birthdays today.'),
        ]));
    } else {
        if (friendsTab === 'home' || friendsTab === 'requests') {
            sections.push(el('section', { style: 'margin-bottom:28px;' }, [
                el('h2', { style: 'font-size:20px;margin-bottom:12px;' }, `Friend Requests (${incoming.length})`),
                incoming.length
                    ? el('div', { className: 'cards-grid' }, incoming.map((p) => personCard(p, 'incoming', mutualFriendsFor(p, allFriends))))
                    : el('div', { className: 'card empty-state' }, 'No pending friend requests right now.'),
            ]));
        }
        if (friendsTab === 'home' || friendsTab === 'suggestions') {
            sections.push(el('section', { style: 'margin-bottom:28px;' }, [
                el('h2', { style: 'font-size:20px;margin-bottom:12px;' }, 'People You May Know'),
                suggestions.length
                    ? el('div', { className: 'cards-grid' }, suggestions.map((p) => personCard(p, state.friendships[p.id] || 'none', mutualFriendsFor(p, allFriends))))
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
