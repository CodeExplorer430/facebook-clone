/**
 * Groups Hub (#/groups) + Create New Group modal; delegates #/groups/:groupId to groupDetailView.
 */

import { store } from '../state/store.js';
import { navigateTo } from '../router.js';
import { el } from '../utils/dom.js';
import { pruneUnusedMedia } from '../utils/mediaStore.js';
import { requestViewRender } from '../utils/renderBus.js';
import { iconSvg } from '../utils/icons.js';
import { t } from '../utils/i18n.js';
import { renderPostCard } from '../components/postCard.js';
import { openPostComposerModal } from '../components/postComposer.js';
import { openModal, closeModal, showToast } from '../components/modals.js';
import { createImageUploader } from '../components/imageUploader.js';
import { renderGroupDetailView } from './groupDetailView.js';

let groupsTab = 'feed';
let lastResetGen = -1;

export function openCreateGroupModal() {
    const nameInput = el('input', { type: 'text', className: 'field-input', placeholder: 'Group name', required: true, 'aria-label': 'Group name' });
    const catSel = el('select', { className: 'field-select', 'aria-label': 'Group category' }, ['Photography', 'Fitness', 'Food', 'Tech & Gear', 'Lifestyle', 'Community'].map((c) => el('option', { value: c }, c)));
    const privSel = el('select', { className: 'field-select', 'aria-label': 'Group privacy' }, [el('option', { value: 'Public' }, 'Public group'), el('option', { value: 'Private' }, 'Private group')]);
    const descInput = el('textarea', { className: 'field-textarea', rows: '3', placeholder: 'What is this group about?', 'aria-label': 'Group description' });
    const uploader = createImageUploader({ label: 'Upload Group Cover', subtitle: 'Optional group cover photo', inputId: 'group-cover-upload' });
    const errBox = el('div', { className: 'login-error-box hidden', role: 'alert' });

    const form = el('form', {
        className: 'login-form',
        novalidate: true,
        onSubmit: (event) => {
            event.preventDefault();
            errBox.classList.add('hidden');
            const res = store.createGroup({
                name: nameInput.value,
                category: catSel.value,
                privacy: privSel.value,
                description: descInput.value,
                avatar: uploader.getValue(),
            });
            if (!res.ok) {
                errBox.textContent = res.error;
                errBox.classList.remove('hidden');
                nameInput.focus();
                return;
            }
            closeModal();
            navigateTo('groups', res.groupId);
            showToast(`Group "${nameInput.value.trim()}" created!`);
        },
    }, [
        errBox,
        uploader.node,
        nameInput,
        el('div', { className: 'signup-grid' }, [catSel, privSel]),
        descInput,
        el('button', { type: 'submit', className: 'btn btn-primary btn-block' }, 'Create Group'),
    ]);

    openModal({
        title: 'Create New Group',
        body: form,
        onClose: () => pruneUnusedMedia(store.getState()).catch(() => {}),
    });
}

export function renderGroupsView(groupId = null) {
    if (groupId) return renderGroupDetailView(groupId);

    const gen = store.getResetGeneration();
    if (gen !== lastResetGen) {
        lastResetGen = gen;
        groupsTab = 'feed';
    }

    const state = store.getState();
    const locale = state.locale || 'en';
    const blocked = new Set(state.blockedUserIds || []);
    const snoozed = new Set(state.snoozedAuthorIds || []);
    const visibleGroups = state.groups.filter((g) => !blocked.has(g.ownerId));
    const joinedGroups = visibleGroups.filter((g) => g.joined);
    const joinedIds = new Set(joinedGroups.map((g) => g.id));
    const groupPosts = state.posts.filter((p) => (
        p.groupId
        && joinedIds.has(p.groupId)
        && !state.hiddenPostIds.includes(p.id)
        && !blocked.has(p.authorId)
        && !snoozed.has(p.authorId)
    ));

    const sidebar = el('aside', { className: 'view-sidebar', 'aria-label': 'Groups navigation' }, [
        el('h1', { style: 'font-size:24px;margin-bottom:12px;padding:0 8px;' }, t('groupsTitle', {}, locale)),
        el('button', {
            type: 'button',
            id: 'open-create-group-btn',
            className: 'btn btn-primary btn-block',
            style: 'margin-bottom:12px;',
            onClick: openCreateGroupModal,
        }, `+ ${t('createGroup', {}, locale)}`),
        ...[
            { id: 'feed', label: t('navHome', {}, locale) },
            { id: 'discover', label: t('discoverGroups', {}, locale) },
            { id: 'yours', label: `${t('yourGroups', {}, locale)} (${joinedGroups.length})` },
        ].map((tab) => el('button', {
            type: 'button',
            className: `side-item${groupsTab === tab.id ? ' active' : ''}`,
            onClick: () => { groupsTab = tab.id; requestViewRender(); },
        }, [el('span', { className: 'side-icon-circle' }, iconSvg('groups', { size: 18 })), el('span', {}, tab.label)])),
        el('div', { className: 'divider' }),
        el('div', { className: 'side-heading' }, 'Groups you\'ve joined'),
        ...joinedGroups.map((grp) => el('a', { href: `#/groups/${grp.id}`, className: 'side-item' }, [
            el('img', { src: grp.avatar, alt: grp.name, loading: 'lazy', decoding: 'async', style: 'width:36px;height:36px;border-radius:8px;object-fit:cover;' }),
            el('div', { style: 'min-width:0;' }, [
                el('div', { style: 'font-size:14px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;' }, grp.name),
                el('div', { className: 'search-result-meta' }, grp.members),
            ]),
        ])),
    ]);

    let content;
    if (groupsTab === 'feed') {
        content = el('div', { style: 'max-width:680px;margin:0 auto;display:flex;flex-direction:column;gap:16px;' }, [
            el('div', { style: 'display:flex;justify-content:space-between;align-items:center;' }, [
                el('h2', { style: 'font-size:20px;' }, 'Recent Activity from Your Groups'),
                joinedGroups[0] ? el('button', { type: 'button', className: 'btn btn-primary', onClick: () => openPostComposerModal({ groupId: joinedGroups[0].id }) }, 'Create Group Post') : null,
            ]),
            groupPosts.length ? groupPosts.map((p) => renderPostCard(p)) : el('div', { className: 'card empty-state' }, 'Join a group or publish a post to see group activity.'),
        ]);
    } else {
        const list = groupsTab === 'yours' ? joinedGroups : visibleGroups;
        content = el('div', { style: 'max-width:920px;margin:0 auto;display:flex;flex-direction:column;gap:14px;' }, [
            el('h2', { style: 'font-size:20px;' }, groupsTab === 'yours' ? 'Your Groups' : 'Discover Communities'),
            list.length ? list.map((grp) => el('article', { className: 'card group-card' }, [
                el('a', { href: `#/groups/${grp.id}` }, el('img', { src: grp.avatar, alt: grp.name, className: 'group-cover-thumb', loading: 'lazy', decoding: 'async' })),
                el('div', { style: 'flex:1;min-width:0;' }, [
                    el('a', { href: `#/groups/${grp.id}`, style: 'font-size:16px;font-weight:700;color:var(--text-primary);' }, grp.name),
                    el('p', { className: 'search-result-meta' }, `${grp.category} · ${grp.members} · ${grp.postsPerDay}`),
                    el('p', { style: 'font-size:14px;margin-top:4px;color:var(--text-secondary);' }, grp.description),
                ]),
                el('div', { style: 'display:flex;gap:8px;flex-wrap:wrap;' }, [
                    el('a', { href: `#/groups/${grp.id}`, className: 'btn btn-secondary' }, 'View'),
                    el('button', {
                        type: 'button',
                        className: `btn ${grp.joined ? 'btn-secondary' : 'btn-primary'}`,
                        onClick: () => {
                            const wasJoined = Boolean(grp.joined);
                            store.toggleJoinGroup(grp.id);
                            showToast(wasJoined ? `Left ${grp.name}.` : `Joined ${grp.name}!`);
                        },
                    }, grp.joined ? t('joined', {}, locale) : t('joinGroup', {}, locale)),
                ]),
            ])) : el('div', { className: 'card empty-state' }, [
                el('p', {}, groupsTab === 'yours' ? "You haven't joined any groups yet." : 'No communities available to discover right now.'),
                groupsTab === 'yours'
                    ? el('button', { type: 'button', className: 'btn btn-primary', style: 'margin-top:10px;', onClick: () => { groupsTab = 'discover'; requestViewRender(); } }, 'Discover Groups')
                    : null,
            ]),
        ]);
    }

    return el('div', { className: 'two-col-layout' }, [sidebar, el('div', { className: 'view-content' }, content)]);
}
