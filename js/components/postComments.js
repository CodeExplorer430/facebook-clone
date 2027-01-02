/**
 * Threaded Post Comments & Replies section:
 * True Most Relevant / Newest First sorting, inline Edit Comment,
 * Reply Like & Delete, and lightweight view-only rerendering (zero localStorage thrashing).
 */

import { store } from '../state/store.js';
import { el, avatarEl, formatRelativeTime } from '../utils/dom.js';
import { findByFocusKey, requestViewRender } from '../utils/renderBus.js';
import { iconSvg } from '../utils/icons.js';
import { renderRichText } from '../utils/richText.js';
import { attachMentionAutocomplete } from './mentionMenu.js';
import { showToast } from './modals.js';

const showAllCommentsPosts = new Set();
const activeReplyBoxes = new Set();
const editingCommentKeys = new Set();
const commentSortMap = new Map();
const commentDrafts = new Map();
const replyDrafts = new Map();
const editDrafts = new Map();
let lastResetGen = -1;

function syncCommentsReset() {
    const gen = store.getResetGeneration();
    if (gen === lastResetGen) return;
    lastResetGen = gen;
    showAllCommentsPosts.clear();
    activeReplyBoxes.clear();
    editingCommentKeys.clear();
    commentSortMap.clear();
    commentDrafts.clear();
    replyDrafts.clear();
    editDrafts.clear();
}

export function expandCommentsForPost(postId) {
    showAllCommentsPosts.add(postId);
    requestViewRender();
}

export function totalCommentsCount(post, blocked = new Set()) {
    return (post.comments || [])
        .filter((c) => !blocked.has(c.authorId))
        .reduce((acc, c) => acc + 1 + (c.replies || []).filter((r) => !blocked.has(r.authorId)).length, 0);
}

function buildCommentNode(post, comment, state, blocked) {
    const author = state.users[comment.authorId] || state.users[state.currentUserId];
    const isOwn = comment.authorId === state.currentUserId;
    const key = `${post.id}:${comment.id}`;
    const isEditing = isOwn && editingCommentKeys.has(key);
    const visibleReplies = (comment.replies || []).filter((r) => !blocked.has(r.authorId));

    const repliesNode = el('div', { className: 'comment-replies' }, [
        ...visibleReplies.map((reply) => {
            const replyAuthor = state.users[reply.authorId] || author;
            const isOwnReply = reply.authorId === state.currentUserId;
            return el('div', { className: 'comment-row' }, [
                el('a', { href: `#/profile/${replyAuthor.id}` }, avatarEl(replyAuthor, { size: 'xs' })),
                el('div', { className: 'comment-bubble-wrap' }, [
                    el('div', { className: 'comment-bubble' }, [
                        el('a', { href: `#/profile/${replyAuthor.id}`, className: 'comment-author' }, replyAuthor.name),
                        el('span', { className: 'comment-text' }, renderRichText(reply.text, state.users)),
                    ]),
                    el('div', { className: 'comment-meta' }, [
                        el('button', {
                            type: 'button',
                            className: reply.likedByMe ? 'liked' : '',
                            'aria-pressed': String(Boolean(reply.likedByMe)),
                            onClick: () => store.toggleReplyLike(post.id, comment.id, reply.id),
                        }, 'Like'),
                        isOwnReply ? el('button', {
                            type: 'button',
                            onClick: () => store.deleteReply(post.id, comment.id, reply.id),
                        }, 'Delete') : null,
                        el('span', {}, formatRelativeTime(reply.createdAt)),
                        reply.likes > 0 ? el('span', { className: 'comment-like-pill' }, `👍 ${reply.likes}`) : null,
                    ]),
                ]),
            ]);
        }),
    ]);

    if (activeReplyBoxes.has(key)) {
        const replyInput = el('input', {
            type: 'text',
            dataset: { focusKey: `reply-${key}` },
            value: replyDrafts.get(key) || '',
            placeholder: `Reply to ${author.name}...`,
            'aria-label': `Reply to ${author.name}`,
            onInput: (e) => replyDrafts.set(key, e.target.value),
        });
        attachMentionAutocomplete(replyInput, () => Object.values(state.users).filter((u) => u.id !== state.currentUserId && !blocked.has(u.id)));
        repliesNode.appendChild(el('form', {
            className: 'comment-form',
            onSubmit: (event) => {
                event.preventDefault();
                if (!replyInput.value.trim()) return;
                const val = replyInput.value;
                replyDrafts.delete(key);
                activeReplyBoxes.delete(key);
                store.addReply(post.id, comment.id, val);
            },
        }, [
            el('div', { className: 'comment-input-box' }, [
                replyInput,
                el('button', { type: 'submit', className: 'btn btn-ghost', 'aria-label': 'Send reply' }, iconSvg('send', { size: 15 })),
            ]),
        ]));
    }

    let bubbleContent;
    if (isEditing) {
        const editInput = el('input', {
            type: 'text',
            className: 'field-input',
            dataset: { focusKey: `edit-comment-${key}` },
            value: editDrafts.has(key) ? editDrafts.get(key) : comment.text,
            style: 'padding:6px 10px;font-size:13.5px;',
            'aria-label': 'Edit comment text',
            onInput: (e) => editDrafts.set(key, e.target.value),
            onKeydown: (e) => {
                if (e.key === 'Escape') {
                    e.stopPropagation();
                    editingCommentKeys.delete(key);
                    editDrafts.delete(key);
                    requestViewRender();
                }
            },
        });
        bubbleContent = el('form', {
            style: 'display:flex;gap:6px;align-items:center;',
            onSubmit: (event) => {
                event.preventDefault();
                if (!editInput.value.trim()) return;
                const val = editInput.value;
                editingCommentKeys.delete(key);
                editDrafts.delete(key);
                const res = store.editComment(post.id, comment.id, val);
                if (res.ok) {
                    if (editInput.isConnected) requestViewRender();
                    showToast('Comment updated.');
                } else {
                    editingCommentKeys.add(key);
                    editDrafts.set(key, val);
                    requestViewRender();
                }
            },
        }, [
            editInput,
            el('button', { type: 'submit', className: 'btn btn-primary', style: 'min-height:30px;padding:0 10px;font-size:12.5px;' }, 'Save'),
            el('button', {
                type: 'button',
                className: 'btn btn-ghost',
                style: 'min-height:30px;padding:0 8px;font-size:12.5px;',
                onClick: () => { editingCommentKeys.delete(key); editDrafts.delete(key); requestViewRender(); },
            }, 'Cancel'),
        ]);
    } else {
        bubbleContent = el('div', { className: 'comment-bubble' }, [
            el('a', { href: `#/profile/${author.id}`, className: 'comment-author' }, author.name),
            el('span', { className: 'comment-text' }, renderRichText(comment.text, state.users)),
            comment.edited ? el('span', { className: 'msg-edited-tag' }, '(edited)') : null,
        ]);
    }

    return el('div', { className: 'comment-row' }, [
        el('a', { href: `#/profile/${author.id}` }, avatarEl(author, { size: 'sm' })),
        el('div', { className: 'comment-bubble-wrap' }, [
            bubbleContent,
            el('div', { className: 'comment-meta' }, [
                el('button', { type: 'button', className: comment.likedByMe ? 'liked' : '', 'aria-pressed': String(Boolean(comment.likedByMe)), onClick: () => store.toggleCommentLike(post.id, comment.id) }, 'Like'),
                el('button', {
                    type: 'button',
                    onClick: () => {
                        if (activeReplyBoxes.has(key)) activeReplyBoxes.delete(key);
                        else activeReplyBoxes.add(key);
                        requestViewRender();
                        findByFocusKey(`reply-${key}`)?.focus();
                    },
                }, 'Reply'),
                isOwn ? el('button', {
                    type: 'button',
                    onClick: () => {
                        editingCommentKeys.add(key);
                        requestViewRender();
                        findByFocusKey(`edit-comment-${key}`)?.focus();
                    },
                }, 'Edit') : null,
                isOwn ? el('button', { type: 'button', onClick: () => store.deleteComment(post.id, comment.id) }, 'Delete') : null,
                el('span', {}, formatRelativeTime(comment.createdAt)),
                comment.likes > 0 ? el('span', { className: 'comment-like-pill' }, `👍 ${comment.likes}`) : null,
            ]),
            (visibleReplies.length || activeReplyBoxes.has(key)) ? repliesNode : null,
        ]),
    ]);
}

export function renderPostCommentsSection(post, state, commentInput, { expandAll = false } = {}) {
    syncCommentsReset();
    const me = state.users[state.currentUserId];
    const blocked = new Set(state.blockedUserIds || []);
    const sortMode = commentSortMap.get(post.id) || 'relevant';
    const sortedComments = (post.comments || []).filter((c) => !blocked.has(c.authorId));
    if (sortMode === 'newest') {
        sortedComments.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    } else {
        sortedComments.sort((a, b) => ((b.likes || 0) + (b.replies?.length || 0)) - ((a.likes || 0) + (a.replies?.length || 0)));
    }

    const showingAll = expandAll || showAllCommentsPosts.has(post.id) || sortedComments.length <= 2;
    const visibleComments = showingAll ? sortedComments : sortedComments.slice(0, 2);

    if (commentDrafts.has(post.id)) commentInput.value = commentDrafts.get(post.id);
    commentInput.addEventListener('input', () => commentDrafts.set(post.id, commentInput.value));
    attachMentionAutocomplete(commentInput, () => Object.values(state.users).filter((u) => u.id !== state.currentUserId && !blocked.has(u.id)));

    return el('div', { className: 'comments-section' }, [
        sortedComments.length > 1 ? el('div', { style: 'display:flex;justify-content:space-between;align-items:center;' }, [
            !showingAll ? el('button', {
                type: 'button',
                className: 'comments-view-more',
                onClick: () => {
                    showAllCommentsPosts.add(post.id);
                    requestViewRender();
                },
            }, `View all ${sortedComments.length} comments`) : el('span', {}),
            el('button', {
                type: 'button',
                className: 'comments-view-more',
                'aria-label': `Comment sort order: ${sortMode === 'newest' ? 'Newest first' : 'Most relevant'}`,
                onClick: () => {
                    commentSortMap.set(post.id, sortMode === 'newest' ? 'relevant' : 'newest');
                    requestViewRender();
                },
            }, sortMode === 'newest' ? 'Newest first ▾' : 'Most relevant ▾'),
        ]) : null,
        ...visibleComments.map((c) => buildCommentNode(post, c, state, blocked)),
        el('form', {
            className: 'comment-form',
            onSubmit: (event) => {
                event.preventDefault();
                if (!commentInput.value.trim()) return;
                const val = commentInput.value;
                commentDrafts.delete(post.id);
                showAllCommentsPosts.add(post.id);
                store.addComment(post.id, val);
            },
        }, [
            avatarEl(me, { size: 'sm' }),
            el('div', { className: 'comment-input-box' }, [
                commentInput,
                el('button', { type: 'submit', className: 'btn btn-ghost', 'aria-label': 'Submit comment' }, iconSvg('send', { size: 16 })),
            ]),
        ]),
    ]);
}
