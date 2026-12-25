/**
 * Reusable Facebook Post Card with reliable hover-intent 7-reaction dock,
 * always-visible threaded comments + replies, save/edit/delete/hide menu, and lightbox.
 */

import { store } from '../state/store.js';
import { el, avatarEl, formatRelativeTime, isSafeImageUrl } from '../utils/dom.js';
import { iconSvg, REACTIONS, REACTION_BY_KEY, reactionBadge } from '../utils/icons.js';
import { confirmDialog, openLightbox, showToast } from './modals.js';
import { openPostComposerModal } from './postComposer.js';

const showAllCommentsPosts = new Set();
const activeReplyBoxes = new Set();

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

function totalComments(post) {
    return (post.comments || []).reduce((acc, c) => acc + 1 + (c.replies?.length || 0), 0);
}

function privacyIcon(privacy) {
    if (privacy === 'only_me') return iconSvg('lock', { size: 12 });
    if (privacy === 'friends') return iconSvg('friends', { size: 12 });
    return iconSvg('globe', { size: 12 });
}

function buildCommentNode(post, comment, state) {
    const author = state.users[comment.authorId] || state.users[state.currentUserId];
    const isOwn = comment.authorId === state.currentUserId;
    const replyKey = `${post.id}:${comment.id}`;

    const repliesNode = el('div', { className: 'comment-replies' }, [
        ...(comment.replies || []).map((reply) => {
            const replyAuthor = state.users[reply.authorId] || author;
            return el('div', { className: 'comment-row' }, [
                el('a', { href: `#/profile/${replyAuthor.id}` }, avatarEl(replyAuthor, { size: 'xs' })),
                el('div', { className: 'comment-bubble-wrap' }, [
                    el('div', { className: 'comment-bubble' }, [
                        el('a', { href: `#/profile/${replyAuthor.id}`, className: 'comment-author' }, replyAuthor.name),
                        el('span', { className: 'comment-text' }, reply.text),
                    ]),
                    el('div', { className: 'comment-meta' }, [
                        el('span', {}, formatRelativeTime(reply.createdAt)),
                    ]),
                ]),
            ]);
        }),
    ]);

    if (activeReplyBoxes.has(replyKey)) {
        const replyInput = el('input', {
            type: 'text',
            placeholder: `Reply to ${author.name}...`,
            'aria-label': `Reply to ${author.name}`,
        });
        repliesNode.appendChild(el('form', {
            className: 'comment-form',
            onSubmit: (event) => {
                event.preventDefault();
                if (!replyInput.value.trim()) return;
                store.addReply(post.id, comment.id, replyInput.value);
                activeReplyBoxes.delete(replyKey);
            },
        }, [
            el('div', { className: 'comment-input-box' }, [
                replyInput,
                el('button', { type: 'submit', className: 'btn btn-ghost', 'aria-label': 'Send reply' }, iconSvg('send', { size: 15 })),
            ]),
        ]));
    }

    return el('div', { className: 'comment-row' }, [
        el('a', { href: `#/profile/${author.id}` }, avatarEl(author, { size: 'sm' })),
        el('div', { className: 'comment-bubble-wrap' }, [
            el('div', { className: 'comment-bubble' }, [
                el('a', { href: `#/profile/${author.id}`, className: 'comment-author' }, author.name),
                el('span', { className: 'comment-text' }, comment.text),
            ]),
            el('div', { className: 'comment-meta' }, [
                el('button', {
                    type: 'button',
                    className: comment.likedByMe ? 'liked' : '',
                    onClick: () => store.toggleCommentLike(post.id, comment.id),
                }, 'Like'),
                el('button', {
                    type: 'button',
                    onClick: () => {
                        if (activeReplyBoxes.has(replyKey)) activeReplyBoxes.delete(replyKey);
                        else activeReplyBoxes.add(replyKey);
                        store.setTheme(state.theme);
                    },
                }, 'Reply'),
                isOwn ? el('button', {
                    type: 'button',
                    onClick: () => store.deleteComment(post.id, comment.id),
                }, 'Delete') : null,
                el('span', {}, formatRelativeTime(comment.createdAt)),
                comment.likes > 0 ? el('span', { className: 'comment-like-pill' }, `👍 ${comment.likes}`) : null,
            ]),
            (comment.replies?.length || activeReplyBoxes.has(replyKey)) ? repliesNode : null,
        ]),
    ]);
}

export function renderPostCard(post) {
    const state = store.getState();
    const author = state.users[post.authorId] || state.users[state.currentUserId];
    const me = state.users[state.currentUserId];
    const group = post.groupId ? state.groups.find((g) => g.id === post.groupId) : null;
    const isOwn = post.authorId === state.currentUserId;
    const isSaved = state.savedItems.some((i) => i.type === 'post' && i.refId === post.id);
    const totalReacts = totalReactions(post);
    const commentCount = totalComments(post);
    const activeReaction = post.userReaction ? REACTION_BY_KEY[post.userReaction] : null;

    const menuDropdown = el('div', { className: 'post-menu-dropdown hidden', role: 'menu' }, [
        el('button', {
            type: 'button',
            className: 'popover-item',
            role: 'menuitem',
            onClick: () => {
                const nowSaved = store.toggleSave('post', post.id);
                showToast(nowSaved ? 'Saved to your Saved items.' : 'Removed from Saved items.');
            },
        }, [iconSvg('saved', { size: 17, filled: isSaved }), el('span', {}, isSaved ? 'Unsave post' : 'Save post')]),
        isOwn ? el('button', {
            type: 'button',
            className: 'popover-item',
            role: 'menuitem',
            onClick: () => openPostComposerModal({ editPost: post }),
        }, [iconSvg('edit', { size: 17 }), el('span', {}, 'Edit post')]) : null,
        isOwn ? el('button', {
            type: 'button',
            className: 'popover-item',
            role: 'menuitem',
            onClick: () => confirmDialog({
                title: 'Delete Post?',
                message: 'Are you sure you want to permanently remove this post from your timeline?',
                confirmLabel: 'Delete',
                danger: true,
                onConfirm: () => {
                    store.deletePost(post.id);
                    showToast('Post deleted.');
                },
            }),
        }, [iconSvg('trash', { size: 17 }), el('span', {}, 'Delete post')]) : null,
        !isOwn ? el('button', {
            type: 'button',
            className: 'popover-item',
            role: 'menuitem',
            onClick: () => {
                store.hidePost(post.id);
                showToast('Post hidden from your feed.');
            },
        }, [iconSvg('eyeOff', { size: 17 }), el('span', {}, 'Hide post')]) : null,
    ]);

    const menuWrap = el('div', { className: 'post-menu-wrap' }, [
        el('button', {
            type: 'button',
            className: 'icon-btn icon-btn-sm btn-ghost',
            'aria-label': 'More post options',
            'aria-haspopup': 'menu',
            onClick: (event) => {
                event.stopPropagation();
                menuDropdown.classList.toggle('hidden');
            },
        }, iconSvg('moreHoriz', { size: 18 })),
        menuDropdown,
    ]);

    const header = el('div', { className: 'post-header' }, [
        el('div', { className: 'post-author-row' }, [
            el('a', { href: `#/profile/${author.id}` }, avatarEl(author, { size: 'md', showOnline: true })),
            el('div', {}, [
                el('div', {}, [
                    el('a', { href: `#/profile/${author.id}`, className: 'post-author-name' }, author.name),
                    post.feeling ? el('span', { className: 'post-feeling' }, ` is feeling ${post.feeling}`) : null,
                    group ? el('span', { className: 'post-feeling' }, [
                        ' in ',
                        el('a', { href: '#/groups', className: 'post-author-name' }, group.name),
                    ]) : null,
                ]),
                el('div', { className: 'post-meta-row' }, [
                    el('span', {}, formatRelativeTime(post.createdAt)),
                    el('span', { 'aria-hidden': 'true' }, '·'),
                    privacyIcon(post.privacy),
                ]),
            ]),
        ]),
        menuWrap,
    ]);

    const bodyNodes = [];
    if (post.text) {
        bodyNodes.push(el('div', {
            className: post.bgPreset ? `post-body-colored ${post.bgPreset}` : 'post-body',
        }, post.text));
    }
    if (post.image && isSafeImageUrl(post.image)) {
        bodyNodes.push(el('button', {
            type: 'button',
            className: 'post-media-btn',
            'aria-label': 'View post image full screen',
            onClick: () => openLightbox(post.image, post.text.slice(0, 80)),
        }, el('img', {
            src: post.image,
            alt: `Shared by ${author.name}`,
            className: 'post-media-img',
            loading: 'lazy',
            decoding: 'async',
        })));
    }

    const commentInput = el('input', {
        type: 'text',
        placeholder: `Write a comment as ${me.name.split(' ')[0]}...`,
        'aria-label': `Write a comment on ${author.name}'s post`,
    });

    const stats = el('div', { className: 'post-stats' }, [
        el('div', { className: 'reaction-summary' }, totalReacts > 0 ? [
            el('span', { className: 'reaction-stack' }, topReactions(post).map((k) => reactionBadge(k))),
            el('span', { className: 'reaction-count' }, String(totalReacts)),
        ] : [el('span', {}, 'Be the first to react')]),
        el('div', { className: 'post-counts-right' }, [
            el('button', {
                type: 'button',
                onClick: () => {
                    showAllCommentsPosts.add(post.id);
                    commentInput.focus();
                },
            }, `${commentCount} ${commentCount === 1 ? 'comment' : 'comments'}`),
            el('span', {}, `${post.shares} ${post.shares === 1 ? 'share' : 'shares'}`),
        ]),
    ]);

    // Hover-intent reaction picker (eliminates 4px dead-gap vanish bug)
    let openTimer = null;
    let closeTimer = null;

    const reactionDock = el('div', { className: 'reaction-dock', role: 'toolbar', 'aria-label': 'Choose a reaction' },
        REACTIONS.map((r) => el('button', {
            type: 'button',
            className: 'reaction-choice',
            dataset: { label: r.label },
            title: r.label,
            'aria-label': `React ${r.label}`,
            onClick: (event) => {
                event.stopPropagation();
                clearTimeout(openTimer);
                clearTimeout(closeTimer);
                reactionDock.classList.remove('open');
                store.setReaction(post.id, r.key);
            },
        }, r.emoji))
    );

    const openDockSoon = () => {
        clearTimeout(closeTimer);
        clearTimeout(openTimer);
        openTimer = setTimeout(() => reactionDock.classList.add('open'), 150);
    };

    const closeDockSoon = () => {
        clearTimeout(openTimer);
        clearTimeout(closeTimer);
        closeTimer = setTimeout(() => reactionDock.classList.remove('open'), 360);
    };

    reactionDock.addEventListener('mouseenter', () => {
        clearTimeout(closeTimer);
        reactionDock.classList.add('open');
    });
    reactionDock.addEventListener('mouseleave', closeDockSoon);

    const reactActionItem = el('div', { className: 'post-action-item' }, [
        reactionDock,
        el('button', {
            type: 'button',
            className: `post-action-btn${activeReaction ? ` reacted-${activeReaction.key}` : ''}`,
            'aria-pressed': String(Boolean(activeReaction)),
            onClick: () => {
                clearTimeout(openTimer);
                clearTimeout(closeTimer);
                reactionDock.classList.remove('open');
                store.setReaction(post.id, activeReaction ? activeReaction.key : 'like');
            },
        }, [
            activeReaction
                ? el('span', { 'aria-hidden': 'true' }, activeReaction.emoji)
                : iconSvg('thumbsUp', { size: 18 }),
            el('span', {}, activeReaction ? activeReaction.label : 'Like'),
        ]),
    ]);
    reactActionItem.addEventListener('mouseenter', openDockSoon);
    reactActionItem.addEventListener('mouseleave', closeDockSoon);

    const actions = el('div', { className: 'post-action-bar' }, [
        reactActionItem,
        el('div', { className: 'post-action-item' }, [
            el('button', {
                type: 'button',
                className: 'post-action-btn',
                onClick: () => {
                    commentInput.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                    commentInput.focus();
                },
            }, [iconSvg('comment', { size: 18 }), el('span', {}, 'Comment')]),
        ]),
        el('div', { className: 'post-action-item' }, [
            el('button', {
                type: 'button',
                className: 'post-action-btn',
                onClick: () => {
                    store.sharePost(post.id);
                    showToast('Post shared! Share count updated.');
                },
            }, [iconSvg('share', { size: 18 }), el('span', {}, 'Share')]),
        ]),
    ]);

    const allComments = post.comments || [];
    const showingAll = showAllCommentsPosts.has(post.id) || allComments.length <= 2;
    const visibleComments = showingAll ? allComments : allComments.slice(-2);

    const commentsWrap = el('div', { className: 'comments-section' }, [
        !showingAll ? el('button', {
            type: 'button',
            className: 'comments-view-more',
            onClick: () => {
                showAllCommentsPosts.add(post.id);
                store.setTheme(state.theme);
            },
        }, `View all ${allComments.length} comments`) : null,
        ...visibleComments.map((c) => buildCommentNode(post, c, state)),
        el('form', {
            className: 'comment-form',
            onSubmit: (event) => {
                event.preventDefault();
                if (!commentInput.value.trim()) return;
                store.addComment(post.id, commentInput.value);
                showAllCommentsPosts.add(post.id);
            },
        }, [
            avatarEl(me, { size: 'sm' }),
            el('div', { className: 'comment-input-box' }, [
                commentInput,
                el('button', { type: 'submit', className: 'btn btn-ghost', 'aria-label': 'Submit comment' }, iconSvg('send', { size: 16 })),
            ]),
        ]),
    ]);

    return el('article', { className: 'card post-card', dataset: { postId: post.id } }, [
        header,
        ...bodyNodes,
        stats,
        actions,
        commentsWrap,
    ]);
}
