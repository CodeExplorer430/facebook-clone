/**
 * Watch companion components: 9:16 Vertical Reels player and floating Picture-in-Picture Mini-Player.
 */

import { store } from '../state/store.js';
import { navigateTo } from '../router.js';
import { el, avatarEl } from '../utils/dom.js';
import { requestViewRender } from '../utils/renderBus.js';
import { iconSvg } from '../utils/icons.js';
import { t } from '../utils/i18n.js';
import { showToast } from './modals.js';

let reelIndex = 0;

export function openWatchMiniPlayer(vid) {
    document.getElementById('watch-mini-player')?.remove();
    const locale = store.getState().locale || 'en';
    let playing = true;
    const toggleBtn = el('button', {
        type: 'button',
        className: 'icon-btn icon-btn-sm',
        'aria-label': 'Pause mini-player',
        onClick: () => {
            playing = !playing;
            while (toggleBtn.firstChild) toggleBtn.removeChild(toggleBtn.firstChild);
            toggleBtn.appendChild(iconSvg(playing ? 'pause' : 'play', { size: 14 }));
            toggleBtn.setAttribute('aria-label', playing ? 'Pause mini-player' : 'Play mini-player');
        },
    }, iconSvg('pause', { size: 14 }));

    const mini = el('aside', {
        id: 'watch-mini-player',
        className: 'watch-mini-player card',
        'aria-label': `Mini player: ${vid.title}`,
    }, [
        el('img', { src: vid.thumbnail, alt: vid.title, className: 'watch-mini-thumb' }),
        el('div', { className: 'watch-mini-body' }, [
            el('div', { className: 'watch-mini-title' }, vid.title),
            el('div', { style: 'display:flex;gap:6px;align-items:center;' }, [
                toggleBtn,
                el('button', {
                    type: 'button',
                    className: 'btn btn-secondary',
                    style: 'min-height:28px;padding:0 10px;font-size:12px;',
                    onClick: () => { mini.remove(); navigateTo('watch', vid.id); },
                }, t('open', {}, locale)),
                el('button', {
                    type: 'button',
                    className: 'icon-btn icon-btn-sm',
                    'aria-label': 'Close mini-player',
                    onClick: () => mini.remove(),
                }, iconSvg('close', { size: 14 })),
            ]),
        ]),
    ]);
    document.body.appendChild(mini);
}

export function renderReelsMode(state) {
    const locale = state.locale || 'en';
    const videos = state.videos || [];
    const current = videos[reelIndex % videos.length];
    if (!current) return el('div', { className: 'card empty-state' }, 'No reels available.');
    const author = state.users[current.authorId] || state.users[state.currentUserId];
    const isSaved = state.savedItems.some((i) => i.type === 'video' && i.refId === current.id);
    const commentInput = el('input', { type: 'text', placeholder: 'Add a Reel comment...', 'aria-label': 'Add a Reel comment' });
    const comments = current.comments || [];

    return el('div', { className: 'reels-shell' }, [
        el('div', { style: 'display:flex;justify-content:space-between;align-items:center;' }, [
            el('h2', { style: 'font-size:20px;' }, t('reels', {}, locale)),
            el('div', { style: 'display:flex;gap:6px;' }, [
                el('button', { type: 'button', className: 'btn btn-secondary', onClick: () => { reelIndex = (reelIndex - 1 + videos.length) % videos.length; requestViewRender(); } }, 'Prev'),
                el('button', { type: 'button', className: 'btn btn-primary', onClick: () => { reelIndex = (reelIndex + 1) % videos.length; requestViewRender(); } }, 'Next Reel'),
            ]),
        ]),
        el('article', { className: 'reel-card' }, [
            el('img', { src: current.thumbnail, alt: current.title }),
            el('div', { className: 'reel-overlay' }, [
                el('div', { style: 'flex:1;min-width:0;' }, [
                    el('div', { className: 'post-author-row', style: 'margin-bottom:8px;' }, [
                        avatarEl(author, { size: 'sm' }),
                        el('strong', {}, author.name),
                    ]),
                    el('p', { style: 'font-size:15px;font-weight:600;line-height:1.35;' }, current.title),
                    el('span', { style: 'font-size:12px;opacity:0.85;' }, `${current.views} · ${current.commentsCount || comments.length} comments`),
                ]),
                el('div', { className: 'reel-side-actions' }, [
                    el('button', { type: 'button', className: `icon-btn${current.likedByMe ? ' active' : ''}`, 'aria-label': 'Like reel', onClick: () => store.toggleWatchLike(current.id) }, iconSvg('thumbsUp', { size: 19 })),
                    el('span', { style: 'font-size:12px;font-weight:700;' }, String(current.likes)),
                    el('button', { type: 'button', className: `icon-btn${isSaved ? ' active' : ''}`, 'aria-label': 'Save reel', onClick: () => { const nowSaved = store.toggleSave('video', current.id); showToast(nowSaved ? 'Reel saved!' : 'Removed from Saved.'); } }, iconSvg('saved', { size: 18, filled: isSaved })),
                ]),
            ]),
        ]),
        el('div', { className: 'card', style: 'padding:12px;display:flex;flex-direction:column;gap:8px;' }, [
            comments.length ? el('div', { style: 'display:flex;flex-direction:column;gap:6px;max-height:160px;overflow-y:auto;' }, comments.map((c) => {
                const ca = state.users[c.authorId] || author;
                return el('div', { className: 'comment-row' }, [
                    avatarEl(ca, { size: 'xs' }),
                    el('div', { className: 'comment-bubble' }, [
                        el('span', { className: 'comment-author' }, ca.name),
                        el('span', { className: 'comment-text' }, c.text),
                    ]),
                ]);
            })) : null,
            el('form', {
                onSubmit: (e) => {
                    e.preventDefault();
                    if (!commentInput.value.trim()) return;
                    store.addVideoComment(current.id, commentInput.value);
                    commentInput.value = '';
                    showToast('Reel comment posted!');
                },
            }, [
                el('div', { className: 'comment-input-box' }, [
                    commentInput,
                    el('button', { type: 'submit', className: 'btn btn-ghost', 'aria-label': 'Submit reel comment' }, iconSvg('send', { size: 16 })),
                ]),
            ]),
        ]),
    ]);
}
