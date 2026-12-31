/**
 * Dedicated Post Permalink View (#/post/:postId):
 * Opens a single post directly with all comments expanded and a quick Back to Feed link.
 */

import { store } from '../state/store.js';
import { el } from '../utils/dom.js';
import { t } from '../utils/i18n.js';
import { renderPostCard } from '../components/postCard.js';

export function renderPostView(postId = null) {
    const state = store.getState();
    const locale = state.locale || 'en';
    const blocked = new Set(state.blockedUserIds || []);
    const snoozed = new Set(state.snoozedAuthorIds || []);
    const rawPost = postId ? state.posts.find((p) => p.id === postId) : null;
    const post = rawPost && !blocked.has(rawPost.authorId) && !snoozed.has(rawPost.authorId) ? rawPost : null;

    return el('div', { className: 'view-content', style: 'max-width:680px;margin:20px auto;' }, [
        el('div', { style: 'margin-bottom:14px;display:flex;align-items:center;justify-content:space-between;' }, [
            el('a', { href: '#/feed', className: 'btn btn-secondary' }, `← ${t('backToFeed', {}, locale)}`),
        ]),
        post
            ? renderPostCard(post, { expandAllComments: true })
            : el('div', { className: 'card empty-state' }, [
                el('h2', {}, 'Post not found'),
                el('p', {}, 'This post may have been deleted or is unavailable.'),
                el('a', { href: '#/feed', className: 'btn btn-primary' }, t('backToFeed', {}, locale)),
            ]),
    ]);
}
