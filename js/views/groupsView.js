/**
 * Groups View (#/groups): Your Feed, Discover, Your Groups, Join/Leave, and Group Posting.
 */

import { store } from '../state/store.js';
import { el } from '../utils/dom.js';
import { iconSvg } from '../utils/icons.js';
import { renderPostCard } from '../components/postCard.js';
import { openPostComposerModal } from '../components/postComposer.js';
import { showToast } from '../components/modals.js';

let groupsTab = 'feed';

export function renderGroupsView() {
    const state = store.getState();
    const joinedGroups = state.groups.filter((g) => g.joined);
    const joinedIds = new Set(joinedGroups.map((g) => g.id));
    const groupPosts = state.posts.filter((p) => p.groupId && joinedIds.has(p.groupId) && !state.hiddenPostIds.includes(p.id));

    const sidebar = el('aside', { className: 'view-sidebar', 'aria-label': 'Groups navigation' }, [
        el('h1', { style: 'font-size:24px;margin-bottom:12px;padding:0 8px;' }, 'Groups'),
        ...[
            { id: 'feed', label: 'Your feed' },
            { id: 'discover', label: 'Discover' },
            { id: 'yours', label: `Your groups (${joinedGroups.length})` },
        ].map((tab) => el('button', {
            type: 'button',
            className: `side-item${groupsTab === tab.id ? ' active' : ''}`,
            onClick: () => {
                groupsTab = tab.id;
                store.setTheme(state.theme);
            },
        }, [
            el('span', { className: 'side-icon-circle' }, iconSvg('groups', { size: 18 })),
            el('span', {}, tab.label),
        ])),
        el('div', { className: 'divider' }),
        el('div', { className: 'side-heading' }, 'Groups you\'ve joined'),
        ...joinedGroups.map((grp) => el('button', {
            type: 'button',
            className: 'side-item',
            onClick: () => openPostComposerModal({ groupId: grp.id }),
        }, [
            el('img', { src: grp.avatar, alt: grp.name, style: 'width:36px;height:36px;border-radius:8px;object-fit:cover;' }),
            el('div', { style: 'min-width:0;' }, [
                el('div', { style: 'font-size:14px;font-weight:600;' }, grp.name),
                el('div', { className: 'search-result-meta' }, 'Click to post'),
            ]),
        ])),
    ]);

    let content;
    if (groupsTab === 'feed') {
        content = el('div', { className: 'feed-column' }, [
            el('div', { style: 'display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;' }, [
                el('h2', { style: 'font-size:20px;' }, 'Recent Activity in Your Groups'),
                joinedGroups[0] ? el('button', {
                    type: 'button',
                    className: 'btn btn-primary',
                    onClick: () => openPostComposerModal({ groupId: joinedGroups[0].id }),
                }, [iconSvg('plus', { size: 16, color: '#fff' }), 'Post in Group']) : null,
            ]),
            groupPosts.length
                ? groupPosts.map((p) => renderPostCard(p))
                : el('div', { className: 'card empty-state' }, 'Join a group or publish a post to see group activity.'),
        ]);
    } else {
        const list = groupsTab === 'yours' ? joinedGroups : state.groups;
        content = el('div', { style: 'max-width:920px;margin:0 auto;display:flex;flex-direction:column;gap:14px;' }, [
            el('h2', { style: 'font-size:20px;' }, groupsTab === 'yours' ? 'Your Groups' : 'Discover Communities'),
            ...list.map((grp) => el('article', { className: 'card group-card' }, [
                el('img', { src: grp.avatar, alt: grp.name, className: 'group-cover-thumb', loading: 'lazy' }),
                el('div', { style: 'flex:1;min-width:0;' }, [
                    el('h3', { style: 'font-size:16px;' }, grp.name),
                    el('p', { className: 'search-result-meta' }, `${grp.category} · ${grp.members} · ${grp.postsPerDay}`),
                    el('p', { style: 'font-size:14px;margin-top:4px;color:var(--text-secondary);' }, grp.description),
                ]),
                el('div', { style: 'display:flex;gap:8px;flex-wrap:wrap;' }, [
                    grp.joined ? el('button', {
                        type: 'button',
                        className: 'btn btn-secondary',
                        onClick: () => openPostComposerModal({ groupId: grp.id }),
                    }, 'Post') : null,
                    el('button', {
                        type: 'button',
                        className: `btn ${grp.joined ? 'btn-secondary' : 'btn-primary'}`,
                        onClick: () => {
                            store.toggleJoinGroup(grp.id);
                            showToast(grp.joined ? `Left ${grp.name}.` : `Joined ${grp.name}!`);
                        },
                    }, grp.joined ? 'Joined' : 'Join group'),
                ]),
            ])),
        ]);
    }

    return el('div', { className: 'two-col-layout' }, [
        sidebar,
        el('div', { className: 'view-content' }, content),
    ]);
}
