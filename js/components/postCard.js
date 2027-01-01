/**
 * Reusable Facebook Post Card: hover-intent 7-reaction dock, Reaction Breakdown modal,
 * Share-to-Feed modal, multi-photo collage grids + Multi-Photo Lightbox,
 * double-click photo to Like, pinned badge, and delegated threaded comments.
 */

import { store } from '../state/store.js';
import { el, avatarEl, formatRelativeTime, isSafeImageUrl } from '../utils/dom.js';
import { iconSvg, REACTIONS, REACTION_BY_KEY, reactionBadge } from '../utils/icons.js';
import { t } from '../utils/i18n.js';
import { renderRichText } from '../utils/richText.js';
import { confirmDialog, openLightbox, showToast } from './modals.js';
import { openPostComposerModal } from './postComposer.js';
import { openReactionBreakdownModal, openSharePostModal } from './postModals.js';
import { renderPostCommentsSection, expandCommentsForPost, totalCommentsCount } from './postComments.js';
import { renderPostPoll } from './postPoll.js';

let menuDismissBound = false;

function closeAllPostMenus() {
    document.querySelectorAll('.post-menu-dropdown:not(.hidden)').forEach((menu) => menu.classList.add('hidden'));
    document.querySelectorAll('.post-menu-trigger[aria-expanded="true"]').forEach((btn) => btn.setAttribute('aria-expanded', 'false'));
}

function closeAllReactionDocks() {
    document.querySelectorAll('.reaction-dock.open').forEach((dock) => {
        dock.classList.remove('open');
        dock.setAttribute('aria-hidden', 'true');
        dock.querySelectorAll('.reaction-choice').forEach((b) => b.setAttribute('tabindex', '-1'));
    });
}

function ensureGlobalMenuDismiss() {
    if (menuDismissBound || typeof document === 'undefined') return;
    menuDismissBound = true;
    document.addEventListener('click', (event) => {
        if (!event.target?.closest?.('.post-menu-wrap')) closeAllPostMenus();
        if (!event.target?.closest?.('.post-action-item')) closeAllReactionDocks();
    });
    document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape') {
            closeAllPostMenus();
            closeAllReactionDocks();
        }
    });
}

function totalReactions(post) {
    return Object.values(post.reactions || {}).reduce((sum, n) => sum + Number(n || 0), 0);
}

function topReactions(post) {
    return Object.entries(post.reactions || {})
        .filter(([, count]) => count > 0)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3)
        .map(([key]) => key);
}

function privacyIcon(privacy) {
    if (privacy === 'only_me') return iconSvg('lock', { size: 12 });
    if (privacy === 'friends') return iconSvg('friends', { size: 12 });
    return iconSvg('globe', { size: 12 });
}

function renderMediaBlock(post, author, eagerMedia = false) {
    const list = (post.images && post.images.length > 1)
        ? post.images.filter(isSafeImageUrl)
        : (post.image && isSafeImageUrl(post.image) ? [post.image] : []);
    if (!list.length) return null;

    if (list.length === 1) {
        let clickTimer = null;
        const mediaBtn = el('button', {
            type: 'button',
            className: 'post-media-btn',
            'aria-label': 'View post image full screen (double-click to like)',
            onClick: () => {
                if (clickTimer) {
                    clearTimeout(clickTimer);
                    clickTimer = null;
                    if (!post.userReaction) {
                        store.setReaction(post.id, 'like');
                        showToast('Liked photo!');
                    }
                    return;
                }
                clickTimer = setTimeout(() => {
                    clickTimer = null;
                    if (!document.contains(mediaBtn)) return;
                    openLightbox(list, post.text.slice(0, 80), 0);
                }, 220);
            },
        }, el('img', {
            src: list[0],
            alt: `Shared by ${author.name}`,
            className: 'post-media-img',
            loading: eagerMedia ? 'eager' : 'lazy',
            fetchpriority: eagerMedia ? 'high' : null,
            decoding: 'async',
        }));
        return mediaBtn;
    }

    return el('div', { className: `post-media-grid count-${Math.min(4, list.length)}` }, list.slice(0, 4).map((src, i) =>
        el('button', {
            type: 'button',
            className: 'post-media-btn',
            'aria-label': `View photo ${i + 1} of ${list.length}`,
            onClick: () => openLightbox(list, post.text.slice(0, 80), i),
        }, el('img', { src, alt: `Photo ${i + 1} by ${author.name}`, className: 'post-media-img', loading: 'lazy', decoding: 'async' }))
    ));
}

export function renderPostCard(post, { expandAllComments = false, eagerMedia = false } = {}) {
    ensureGlobalMenuDismiss();
    const state = store.getState();
    const author = state.users[post.authorId] || state.users[state.currentUserId];
    const me = state.users[state.currentUserId];
    const showActive = state.settings?.showActiveStatus !== false;
    const group = post.groupId ? state.groups.find((g) => g.id === post.groupId) : null;
    const isOwn = post.authorId === state.currentUserId;
    const isSaved = state.savedItems.some((i) => i.type === 'post' && i.refId === post.id);
    const totalReacts = totalReactions(post);
    const commentCount = totalCommentsCount(post);
    const activeReaction = post.userReaction ? REACTION_BY_KEY[post.userReaction] : null;
    const taggedNames = (post.taggedUserIds || []).map((id) => state.users[id]?.name).filter(Boolean);

    const menuDropdown = el('div', { className: 'post-menu-dropdown hidden', role: 'menu' }, [
        el('button', {
            type: 'button',
            className: 'popover-item',
            role: 'menuitem',
            onClick: () => {
                closeAllPostMenus();
                const nowSaved = store.toggleSave('post', post.id);
                showToast(nowSaved ? 'Saved to your Saved items.' : 'Removed from Saved items.');
            },
        }, [iconSvg('saved', { size: 17, filled: isSaved }), el('span', {}, isSaved ? 'Unsave post' : 'Save post')]),
        isOwn ? el('button', {
            type: 'button',
            className: 'popover-item',
            role: 'menuitem',
            onClick: () => {
                const wasPinned = Boolean(post.pinned);
                closeAllPostMenus();
                store.togglePinPost(post.id);
                showToast(wasPinned ? 'Unpinned post.' : 'Pinned to top of your profile.');
            },
        }, [iconSvg('pin', { size: 17 }), el('span', {}, post.pinned ? 'Unpin post' : 'Pin post')]) : null,
        isOwn ? el('button', {
            type: 'button',
            className: 'popover-item',
            role: 'menuitem',
            onClick: () => { closeAllPostMenus(); openPostComposerModal({ editPost: post }); },
        }, [iconSvg('edit', { size: 17 }), el('span', {}, 'Edit post')]) : null,
        isOwn ? el('button', {
            type: 'button',
            className: 'popover-item',
            role: 'menuitem',
            onClick: () => {
                closeAllPostMenus();
                confirmDialog({
                    title: 'Delete Post?',
                    message: 'Are you sure you want to permanently remove this post from your timeline?',
                    confirmLabel: 'Delete',
                    danger: true,
                    onConfirm: () => { store.deletePost(post.id); showToast('Post deleted.'); },
                });
            },
        }, [iconSvg('trash', { size: 17 }), el('span', {}, 'Delete post')]) : null,
        !isOwn ? el('button', {
            type: 'button',
            className: 'popover-item',
            role: 'menuitem',
            onClick: () => { closeAllPostMenus(); store.hidePost(post.id); showToast('Post hidden from your feed.'); },
        }, [iconSvg('eyeOff', { size: 17 }), el('span', {}, 'Hide post')]) : null,
        !isOwn ? el('button', {
            type: 'button',
            className: 'popover-item',
            role: 'menuitem',
            onClick: () => { closeAllPostMenus(); store.snoozeAuthor(post.authorId); showToast(`Snoozed ${author.name} for 30 days.`); },
        }, [iconSvg('clock', { size: 17 }), el('span', {}, `Snooze ${author.name.split(' ')[0]}`)]) : null,
    ]);

    menuDropdown.addEventListener('keydown', (event) => {
        const items = Array.from(menuDropdown.querySelectorAll('[role="menuitem"]'));
        const idx = items.indexOf(document.activeElement);
        if (event.key === 'ArrowDown' && items.length) {
            event.preventDefault();
            items[(idx + 1) % items.length]?.focus();
        } else if (event.key === 'ArrowUp' && items.length) {
            event.preventDefault();
            items[(idx - 1 + items.length) % items.length]?.focus();
        } else if (event.key === 'Escape') {
            event.stopPropagation();
            closeAllPostMenus();
            menuTrigger.focus();
        }
    });

    const menuTrigger = el('button', {
        type: 'button',
        className: 'icon-btn icon-btn-sm btn-ghost post-menu-trigger',
        'aria-label': 'More post options',
        'aria-haspopup': 'menu',
        'aria-expanded': 'false',
        onClick: (event) => {
            event.stopPropagation();
            const opening = menuDropdown.classList.contains('hidden');
            closeAllPostMenus();
            if (opening) {
                menuDropdown.classList.remove('hidden');
                menuTrigger.setAttribute('aria-expanded', 'true');
                menuDropdown.querySelector('[role="menuitem"]')?.focus();
            }
        },
    }, iconSvg('moreHoriz', { size: 18 }));

    const header = el('div', { className: 'post-header' }, [
        el('div', { className: 'post-author-row' }, [
            el('a', { href: `#/profile/${author.id}` }, avatarEl(author, { size: 'md', showOnline: showActive && author.online })),
            el('div', {}, [
                el('div', {}, [
                    el('a', { href: `#/profile/${author.id}`, className: 'post-author-name' }, author.name),
                    post.feeling ? el('span', { className: 'post-feeling' }, ` is feeling ${post.feeling}`) : null,
                    taggedNames.length ? el('span', { className: 'post-feeling' }, ` with ${taggedNames.join(', ')}`) : null,
                    post.location ? el('span', { className: 'post-feeling' }, ` at ${post.location}`) : null,
                    group ? el('span', { className: 'post-feeling' }, [' in ', el('a', { href: `#/groups/${group.id}`, className: 'post-author-name' }, group.name)]) : null,
                ]),
                el('div', { className: 'post-meta-row' }, [
                    el('a', { href: `#/post/${post.id}`, style: 'color:inherit;' }, formatRelativeTime(post.createdAt)),
                    el('span', { 'aria-hidden': 'true' }, '·'),
                    privacyIcon(post.privacy),
                ]),
            ]),
        ]),
        el('div', { className: 'post-menu-wrap' }, [menuTrigger, menuDropdown]),
    ]);

    let sharedEmbed = null;
    if (post.sharedPostId) {
        const sharedOrig = state.posts.find((p) => p.id === post.sharedPostId);
        if (sharedOrig) {
            const sharedOrigAuthor = state.users[sharedOrig.authorId] || me;
            const sharedImg = sharedOrig.images?.[0] || sharedOrig.image;
            sharedEmbed = el('div', { className: 'shared-post-embed' }, [
                sharedImg && isSafeImageUrl(sharedImg)
                    ? el('img', { src: sharedImg, alt: `Original post by ${sharedOrigAuthor.name}`, loading: 'lazy', decoding: 'async', style: 'width:100%;max-height:240px;object-fit:cover;' })
                    : null,
                el('div', { style: 'padding:10px 12px;' }, [
                    el('div', { className: 'post-author-row', style: 'margin-bottom:6px;' }, [
                        avatarEl(sharedOrigAuthor, { size: 'xs' }),
                        el('a', { href: `#/profile/${sharedOrigAuthor.id}`, className: 'post-author-name', style: 'font-size:13.5px;' }, sharedOrigAuthor.name),
                    ]),
                    el('p', { style: 'font-size:14px;' }, sharedOrig.text),
                ]),
            ]);
        } else {
            sharedEmbed = el('div', { className: 'shared-post-embed', style: 'padding:12px;color:var(--text-secondary);font-size:13.5px;' }, 'This original post is no longer available.');
        }
    }

    const commentInput = el('input', {
        type: 'text',
        dataset: { focusKey: `comment-${post.id}` },
        placeholder: `Write a comment as ${me.name.split(' ')[0]}...`,
        'aria-label': `Write a comment on ${author.name}'s post`,
    });

    const stats = el('div', { className: 'post-stats' }, [
        totalReacts > 0
            ? el('button', { type: 'button', className: 'reaction-summary', onClick: () => openReactionBreakdownModal(post) }, [
                el('span', { className: 'reaction-stack' }, topReactions(post).map((k) => reactionBadge(k))),
                el('span', { className: 'reaction-count' }, String(totalReacts)),
            ])
            : el('span', {}, 'Be the first to react'),
        el('div', { className: 'post-counts-right' }, [
            el('button', {
                type: 'button',
                onClick: () => {
                    expandCommentsForPost(post.id);
                    document.querySelector(`[data-focus-key="comment-${post.id}"]`)?.focus();
                },
            }, `${commentCount} ${commentCount === 1 ? 'comment' : 'comments'}`),
            el('span', {}, `${post.shares} ${post.shares === 1 ? 'share' : 'shares'}`),
        ]),
    ]);

    let openTimer = null;
    let closeTimer = null;
    let pressTimer = null;
    let longPressed = false;
    const choiceBtns = REACTIONS.map((r) => el('button', {
        type: 'button',
        className: 'reaction-choice',
        tabindex: '-1',
        dataset: { label: r.label },
        title: r.label,
        'aria-label': `React ${r.label}`,
        onClick: (event) => {
            event.stopPropagation();
            clearTimeout(openTimer);
            clearTimeout(closeTimer);
            setDockOpen(false);
            store.setReaction(post.id, r.key);
        },
    }, r.emoji));

    const reactionDock = el('div', {
        className: 'reaction-dock',
        role: 'toolbar',
        'aria-label': 'Choose a reaction',
        'aria-hidden': 'true',
    }, choiceBtns);

    function setDockOpen(open) {
        reactionDock.classList.toggle('open', open);
        reactionDock.setAttribute('aria-hidden', String(!open));
        choiceBtns.forEach((btn) => btn.setAttribute('tabindex', open ? '0' : '-1'));
    }

    const openDockSoon = () => { clearTimeout(closeTimer); clearTimeout(openTimer); openTimer = setTimeout(() => setDockOpen(true), 150); };
    const closeDockSoon = () => { clearTimeout(openTimer); clearTimeout(closeTimer); closeTimer = setTimeout(() => setDockOpen(false), 360); };
    reactionDock.addEventListener('mouseenter', () => { clearTimeout(closeTimer); setDockOpen(true); });
    reactionDock.addEventListener('mouseleave', closeDockSoon);
    reactionDock.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') { e.stopPropagation(); setDockOpen(false); likeBtn.focus(); }
    });

    const likeBtn = el('button', {
        type: 'button',
        className: `post-action-btn${activeReaction ? ` reacted-${activeReaction.key}` : ''}`,
        'aria-pressed': String(Boolean(activeReaction)),
        'aria-haspopup': 'true',
        onKeydown: (e) => {
            if (e.key === 'ArrowUp' || e.key === 'ContextMenu') {
                e.preventDefault();
                setDockOpen(true);
                choiceBtns[0]?.focus();
            }
        },
        onPointerdown: (e) => {
            if (e.pointerType !== 'touch') return;
            longPressed = false;
            pressTimer = setTimeout(() => {
                longPressed = true;
                setDockOpen(true);
            }, 380);
        },
        onPointerup: () => clearTimeout(pressTimer),
        onPointercancel: () => clearTimeout(pressTimer),
        onClick: () => {
            if (longPressed) { longPressed = false; return; }
            clearTimeout(openTimer);
            clearTimeout(closeTimer);
            setDockOpen(false);
            store.setReaction(post.id, activeReaction ? activeReaction.key : 'like');
        },
    }, [
        activeReaction ? el('span', { 'aria-hidden': 'true' }, activeReaction.emoji) : iconSvg('thumbsUp', { size: 18 }),
        el('span', {}, activeReaction ? activeReaction.label : t('like', {}, state.locale)),
    ]);

    const reactActionItem = el('div', { className: 'post-action-item' }, [likeBtn, reactionDock]);
    reactActionItem.addEventListener('mouseenter', openDockSoon);
    reactActionItem.addEventListener('mouseleave', closeDockSoon);

    const actions = el('div', { className: 'post-action-bar' }, [
        reactActionItem,
        el('div', { className: 'post-action-item' }, [
            el('button', { type: 'button', className: 'post-action-btn', onClick: () => { commentInput.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); commentInput.focus(); } }, [
                iconSvg('comment', { size: 18 }), el('span', {}, t('comment', {}, state.locale)),
            ]),
        ]),
        el('div', { className: 'post-action-item' }, [
            el('button', { type: 'button', className: 'post-action-btn', onClick: () => openSharePostModal(post) }, [
                iconSvg('share', { size: 18 }), el('span', {}, t('share', {}, state.locale)),
            ]),
        ]),
    ]);

    return el('article', { className: 'card post-card', dataset: { postId: post.id } }, [
        post.pinned ? el('div', { className: 'pinned-banner' }, [iconSvg('pin', { size: 13 }), 'Pinned post']) : null,
        header,
        post.text ? el('div', { className: post.bgPreset ? `post-body-colored ${post.bgPreset}` : 'post-body' }, renderRichText(post.text, state.users, { onColoredBg: Boolean(post.bgPreset) })) : null,
        renderPostPoll(post),
        renderMediaBlock(post, author, eagerMedia),
        sharedEmbed,
        stats,
        actions,
        renderPostCommentsSection(post, state, commentInput, { expandAll: expandAllComments }),
    ]);
}
