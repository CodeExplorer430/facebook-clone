/**
 * Facebook Pages View (#/pages and #/pages/:pageId):
 * Discover, Following, Your Pages + Create a Page modal.
 */

import { store } from '../state/store.js';
import { navigateTo, parseHash } from '../router.js';
import { el } from '../utils/dom.js';
import { pruneUnusedMedia } from '../utils/mediaStore.js';
import { iconSvg } from '../utils/icons.js';
import { t } from '../utils/i18n.js';
import { requestViewRender } from '../utils/renderBus.js';
import { openModal, closeModal, showToast } from '../components/modals.js';
import { createImageUploader } from '../components/imageUploader.js';

let pagesTab = 'discover';
let lastPageParam = null;
let lastResetGen = -1;

export function openCreatePageModal() {
    const nameInput = el('input', { id: 'page-name-input', type: 'text', className: 'field-input', placeholder: 'Page name (e.g., Studio Sol)', required: true });
    const catSel = el('select', { id: 'page-cat-select', className: 'field-select' }, [
        'Local Business',
        'Brand & Product',
        'Coffee Shop · Local Business',
        'Digital Creator',
        'Community Organization',
    ].map((c) => el('option', { value: c }, c)));
    const bioInput = el('textarea', { id: 'page-bio-input', className: 'field-textarea', rows: '3', placeholder: 'Write a short bio for your Page...' });
    const uploader = createImageUploader({ label: 'Upload Page Photo', subtitle: 'Optional avatar or logo', inputId: 'page-avatar-upload' });
    const errBox = el('div', { className: 'login-error-box hidden', role: 'alert' });

    const form = el('form', {
        className: 'login-form',
        onSubmit: (event) => {
            event.preventDefault();
            const prevTab = pagesTab;
            pagesTab = 'owned';
            const res = store.createPage({
                name: nameInput.value,
                category: catSel.value,
                bio: bioInput.value,
                avatar: uploader.getValue(),
            });
            if (!res.ok) {
                pagesTab = prevTab;
                errBox.textContent = res.error;
                errBox.classList.remove('hidden');
                return;
            }
            closeModal();
            showToast(`Page "${nameInput.value.trim()}" created!`);
        },
    }, [
        errBox,
        uploader.node,
        el('div', {}, [el('label', { for: 'page-name-input', className: 'field-label' }, 'Page name'), nameInput]),
        el('div', {}, [el('label', { for: 'page-cat-select', className: 'field-label' }, 'Category'), catSel]),
        el('div', {}, [el('label', { for: 'page-bio-input', className: 'field-label' }, 'Bio'), bioInput]),
        el('button', { type: 'submit', className: 'btn btn-primary btn-block' }, 'Create Page'),
    ]);

    openModal({
        title: 'Create a Page',
        body: form,
        onClose: () => pruneUnusedMedia(store.getState()).catch(() => {}),
    });
}

export function renderPagesView(pageId = null) {
    const gen = store.getResetGeneration();
    if (gen !== lastResetGen) {
        lastResetGen = gen;
        pagesTab = 'discover';
        lastPageParam = null;
    }
    if (pageId !== lastPageParam) {
        lastPageParam = pageId;
        if (pageId) pagesTab = 'discover';
    }
    const state = store.getState();
    const locale = state.locale || 'en';
    const blocked = new Set(state.blockedUserIds || []);
    const pages = (state.pages || []).filter((p) => !blocked.has(p.ownerId));

    const isOwnedByMe = (p) => (p.ownerId ? p.ownerId === state.currentUserId : Boolean(p.owned));
    let filtered = pages.filter((p) => {
        if (pagesTab === 'following') return p.following;
        if (pagesTab === 'owned') return isOwnedByMe(p);
        return true;
    });

    if (pageId) {
        filtered = [...filtered].sort((a, b) => (a.id === pageId ? -1 : b.id === pageId ? 1 : 0));
    }

    const sidebar = el('aside', { className: 'view-sidebar', 'aria-label': 'Pages navigation' }, [
        el('h1', { style: 'font-size:24px;margin-bottom:12px;padding:0 8px;' }, t('pagesTitle', {}, locale)),
        el('button', {
            type: 'button',
            className: 'btn btn-primary btn-block',
            style: 'margin-bottom:12px;',
            onClick: () => openCreatePageModal(),
        }, t('createPage', {}, locale)),
        ...[
            { id: 'discover', label: t('discoverPages', {}, locale) },
            { id: 'following', label: `${t('following', {}, locale)} (${pages.filter((p) => p.following).length})` },
            { id: 'owned', label: `${t('yourPages', {}, locale)} (${pages.filter(isOwnedByMe).length})` },
        ].map((tab) => el('button', {
            type: 'button',
            className: `side-item${pagesTab === tab.id ? ' active' : ''}`,
            onClick: () => {
                pagesTab = tab.id;
                if (pageId) navigateTo('pages');
                else requestViewRender();
            },
        }, [
            el('span', { className: 'side-icon-circle' }, iconSvg('flag', { size: 18 })),
            el('span', {}, tab.label),
        ])),
    ]);

    const main = el('section', { className: 'view-content', 'aria-label': 'Pages directory' }, [
        el('h2', { className: 'section-heading' }, pagesTab === 'discover' ? 'Suggested Pages' : pagesTab === 'following' ? 'Pages You Follow' : 'Your Pages'),
        filtered.length
            ? el('div', { className: 'cards-grid' }, filtered.map((pg) => el('article', {
                className: `card${pageId === pg.id ? ' highlight-card' : ''}`,
                style: 'padding:16px;display:flex;flex-direction:column;gap:10px;',
            }, [
                el('div', { style: 'display:flex;gap:12px;align-items:center;' }, [
                    el('img', { src: pg.avatar, alt: pg.name, style: 'width:60px;height:60px;border-radius:50%;object-fit:cover;', loading: 'lazy', decoding: 'async' }),
                    el('div', { style: 'min-width:0;' }, [
                        el('h3', { style: 'font-size:16px;' }, pg.name),
                        el('div', { style: 'font-size:12.5px;color:var(--text-secondary);' }, pg.category),
                        el('div', { style: 'font-size:12.5px;color:var(--text-secondary);' }, `${Number(pg.followersCount || 0).toLocaleString()} followers`),
                    ]),
                ]),
                el('p', { style: 'font-size:13.5px;line-height:1.45;color:var(--text-secondary);flex:1;' }, pg.bio),
                el('button', {
                    type: 'button',
                    className: `btn ${pg.following ? 'btn-secondary' : 'btn-primary'} btn-block`,
                    'aria-pressed': String(Boolean(pg.following)),
                    onClick: () => {
                        const wasFollowing = Boolean(pg.following);
                        store.toggleFollowPage(pg.id);
                        showToast(wasFollowing ? `Unfollowed ${pg.name}.` : `Following ${pg.name}!`);
                    },
                }, pg.following ? `${t('following', {}, locale)} ✓` : t('followPage', {}, locale)),
            ])))
            : el('div', { className: 'card empty-state' }, [
                el('h3', {}, 'No Pages here yet'),
                el('p', {}, 'Create a Page for your brand, studio, or community.'),
            ]),
    ]);

    return {
        node: el('div', { className: 'two-col-layout' }, [sidebar, main]),
        cleanup: () => {
            if (typeof window !== 'undefined' && parseHash(window.location.hash).name !== 'pages') {
                lastPageParam = null;
            }
        },
    };
}
