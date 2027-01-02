/**
 * Post Modals: Tabbed Reaction Breakdown Modal (exact non-duplicated counts)
 * and Share Post Modal (Feed quote / Messenger / Permalink Copy Link).
 */

import { store } from '../state/store.js';
import { el, clear, avatarEl, bindTablistKeyboard } from '../utils/dom.js';
import { REACTIONS, REACTION_BY_KEY, iconSvg } from '../utils/icons.js';
import { openModal, closeModal, showToast } from './modals.js';

export function openReactionBreakdownModal(post) {
    const state = store.getState();
    const me = state.users[state.currentUserId];
    const entries = Object.entries(post.reactions || {}).filter(([, count]) => count > 0);
    const blocked = new Set(state.blockedUserIds || []);
    const otherUsers = Object.values(state.users).filter((u) => u.id !== state.currentUserId && !blocked.has(u.id));
    let activeTab = 'all';

    const listWrap = el('div', { style: 'display:flex;flex-direction:column;gap:8px;max-height:300px;overflow-y:auto;' });
    const tabsWrap = bindTablistKeyboard(el('div', { className: 'feed-filter-pills', role: 'tablist', 'aria-label': 'Filter reactions', style: 'margin-bottom:12px;' }));

    function render(focusTab = null) {
        clear(tabsWrap);
        clear(listWrap);
        const total = entries.reduce((sum, [, n]) => sum + n, 0);
        const allBtn = el('button', {
            type: 'button',
            role: 'tab',
            'aria-selected': String(activeTab === 'all'),
            className: `pill${activeTab === 'all' ? ' active' : ''}`,
            onClick: () => { activeTab = 'all'; render('all'); },
        }, `All (${total})`);
        tabsWrap.appendChild(allBtn);

        const tabButtons = { all: allBtn };
        for (const [key, count] of entries) {
            const meta = REACTION_BY_KEY[key];
            if (!meta) continue;
            const btn = el('button', {
                type: 'button',
                role: 'tab',
                'aria-selected': String(activeTab === key),
                className: `pill${activeTab === key ? ' active' : ''}`,
                onClick: () => { activeTab = key; render(key); },
            }, `${meta.emoji} ${count}`);
            tabsWrap.appendChild(btn);
            tabButtons[key] = btn;
        }
        if (focusTab && tabButtons[focusTab]) tabButtons[focusTab].focus();

        const shownKeys = activeTab === 'all' ? entries.map(([k]) => k) : [activeTab];
        const seenIds = new Set();
        let cursor = 0;

        for (const key of shownKeys) {
            const meta = REACTION_BY_KEY[key] || REACTIONS[0];
            const count = Number(post.reactions?.[key] || 0);
            const rows = [];
            if (post.userReaction === key && !seenIds.has(me.id)) {
                rows.push(me);
                seenIds.add(me.id);
            }
            const remaining = Math.min(count - rows.length, 4);
            for (let i = 0; i < remaining && cursor < otherUsers.length; i += 1) {
                const candidate = otherUsers[cursor++];
                if (!seenIds.has(candidate.id)) {
                    rows.push(candidate);
                    seenIds.add(candidate.id);
                }
            }
            for (const person of rows) {
                listWrap.appendChild(el('div', { className: 'popover-item' }, [
                    avatarEl(person, { size: 'sm' }),
                    el('div', { className: 'popover-item-body' }, [
                        el('a', { href: `#/profile/${person.id}`, className: 'popover-item-title', onClick: closeModal }, person.name),
                        el('div', { className: 'search-result-meta' }, `${meta.emoji} Reacted ${meta.label}`),
                    ]),
                ]));
            }
            const hiddenOthers = count - rows.length;
            if (hiddenOthers > 0) {
                listWrap.appendChild(el('div', { className: 'search-result-meta', style: 'padding:2px 10px;' }, `+ ${hiddenOthers} more ${meta.label} reactions`));
            }
        }
    }

    render();
    openModal({
        title: 'Reactions',
        body: el('div', {}, [tabsWrap, listWrap]),
    });
}

export function openSharePostModal(post) {
    const state = store.getState();
    const me = state.users[state.currentUserId];
    const author = state.users[post.authorId] || me;
    const blocked = new Set(state.blockedUserIds || []);

    const captionInput = el('textarea', {
        className: 'field-textarea',
        rows: '3',
        placeholder: 'Say something about this...',
        'aria-label': 'Share caption',
    });

    const privacySel = el('select', { className: 'field-select', style: 'width:auto;padding:4px 8px;font-size:13px;', 'aria-label': 'Share audience' }, [
        el('option', { value: 'public' }, 'Public'),
        el('option', { value: 'friends' }, 'Friends'),
        el('option', { value: 'only_me' }, 'Only me'),
    ]);
    privacySel.value = state.settings?.defaultPrivacy || 'public';

    const friends = Object.values(state.users)
        .filter((u) => u.id !== state.currentUserId && !blocked.has(u.id) && state.friendships[u.id] === 'friends')
        .slice(0, 4);

    const body = el('div', { style: 'display:flex;flex-direction:column;gap:12px;' }, [
        el('div', { className: 'post-author-row' }, [
            avatarEl(me, { size: 'md' }),
            el('div', {}, [
                el('div', { className: 'post-author-name' }, me.name),
                privacySel,
            ]),
        ]),
        captionInput,
        el('div', { style: 'padding:10px;border-radius:8px;background:var(--bg-input);font-size:13px;color:var(--text-secondary);' },
            `Sharing ${author.name}'s post: "${(post.text || 'Photo post').slice(0, 90)}"`),
        el('button', {
            type: 'button',
            id: 'confirm-share-feed-btn',
            className: 'btn btn-primary btn-block',
            onClick: () => {
                store.sharePostToFeed(post.id, captionInput.value, privacySel.value);
                closeModal();
                showToast('Shared to your News Feed!');
            },
        }, 'Share Now to Feed'),
        el('div', { className: 'divider' }),
        el('div', { className: 'field-label' }, 'Send in Messenger'),
        el('div', { className: 'feed-filter-pills' }, friends.map((f) => el('button', {
            type: 'button',
            className: 'pill',
            onClick: () => {
                const res = store.sendMessage(f.id, { text: `Check out ${author.name}'s post: "${(post.text || 'Photo').slice(0, 80)}"` });
                if (!res.ok) { showToast(res.error || 'Could not send message.'); return; }
                store.openChat(f.id);
                closeModal();
                showToast(`Sent to ${f.name} in Messenger.`);
            },
        }, [avatarEl(f, { size: 'xs' }), f.name.split(' ')[0]]))),
        el('button', {
            type: 'button',
            className: 'btn btn-secondary btn-block',
            onClick: async () => {
                const permalink = `${window.location.origin}${window.location.pathname}#/post/${post.id}`;
                try {
                    if (navigator.clipboard?.writeText) {
                        await navigator.clipboard.writeText(permalink);
                        closeModal();
                        showToast('Post link copied!');
                    } else {
                        closeModal();
                        showToast(`Permalink: #/post/${post.id}`);
                    }
                } catch {
                    closeModal();
                    showToast(`Permalink: #/post/${post.id}`);
                }
            },
        }, [iconSvg('share', { size: 15 }), 'Copy Link']),
    ]);

    openModal({ title: 'Share Post', body });
}
