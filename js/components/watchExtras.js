/**
 * Watch companion components: 9:16 Vertical Reels player and floating Picture-in-Picture Mini-Player.
 */

import { store } from '../state/store.js';
import { navigateTo } from '../router.js';
import { el, avatarEl, formatDuration } from '../utils/dom.js';
import { requestViewRender } from '../utils/renderBus.js';
import { iconSvg } from '../utils/icons.js';
import { t } from '../utils/i18n.js';
import { createAmbientPlayer } from '../utils/watchAudio.js';
import { showToast } from './modals.js';

let reelIndex = 0;
let lastResetGen = -1;
const reelCommentDrafts = new Map();
let miniCleanup = null;
let miniAuthorId = null;

export function closeWatchMiniPlayer() {
    miniAuthorId = null;
    if (miniCleanup) {
        const fn = miniCleanup;
        miniCleanup = null;
        fn();
    }
    document.getElementById('watch-mini-player')?.remove();
}

export function syncWatchMiniPlayer(state) {
    if (!miniAuthorId) return;
    if ((state.blockedUserIds || []).includes(miniAuthorId) || (state.snoozedAuthorIds || []).includes(miniAuthorId)) {
        closeWatchMiniPlayer();
    }
}

export function openWatchMiniPlayer(vid, startSec = 0, { muted: initialMuted = false, onReturn = null } = {}) {
    closeWatchMiniPlayer();
    miniAuthorId = vid?.authorId || null;
    const locale = store.getState().locale || 'en';
    let playing = true;
    let muted = Boolean(initialMuted);
    let sec = Math.max(0, Number(startSec) || 0);
    const total = Math.max(1, Number(vid.durationSec) || 120);
    const audio = createAmbientPlayer();

    const progressFill = el('div', {
        style: `height:3px;background:var(--fb-blue);border-radius:2px;width:${Math.min(100, (sec / total) * 100)}%;transition:width 0.3s linear;`,
    });
    const clockEl = el('span', { style: 'font-size:11.5px;color:var(--text-secondary);font-variant-numeric:tabular-nums;' }, `${formatDuration(sec)} / ${formatDuration(total)}`);

    let timer = null;
    function startTick() {
        if (timer) clearInterval(timer);
        audio.start(muted);
        timer = setInterval(() => {
            sec = (sec + 1) % total;
            clockEl.textContent = `${formatDuration(sec)} / ${formatDuration(total)}`;
            progressFill.style.width = `${Math.min(100, (sec / total) * 100)}%`;
        }, 1000);
    }

    function stopTick() {
        if (timer) { clearInterval(timer); timer = null; }
        audio.stop();
    }

    miniCleanup = stopTick;
    startTick();

    const toggleBtn = el('button', {
        type: 'button',
        className: 'icon-btn icon-btn-sm',
        'aria-label': 'Pause mini-player',
        'aria-pressed': 'true',
        onClick: () => {
            playing = !playing;
            if (playing) startTick();
            else stopTick();
            while (toggleBtn.firstChild) toggleBtn.removeChild(toggleBtn.firstChild);
            toggleBtn.appendChild(iconSvg(playing ? 'pause' : 'play', { size: 14 }));
            toggleBtn.setAttribute('aria-label', playing ? 'Pause mini-player' : 'Play mini-player');
            toggleBtn.setAttribute('aria-pressed', String(playing));
        },
    }, iconSvg('pause', { size: 14 }));

    const muteBtn = el('button', {
        type: 'button',
        className: 'icon-btn icon-btn-sm',
        'aria-label': muted ? 'Unmute mini-player' : 'Mute mini-player',
        'aria-pressed': String(muted),
        onClick: () => {
            muted = !muted;
            audio.setMuted(muted);
            while (muteBtn.firstChild) muteBtn.removeChild(muteBtn.firstChild);
            muteBtn.appendChild(iconSvg(muted ? 'volumeOff' : 'volumeOn', { size: 14 }));
            muteBtn.setAttribute('aria-label', muted ? 'Unmute mini-player' : 'Mute mini-player');
            muteBtn.setAttribute('aria-pressed', String(muted));
        },
    }, iconSvg(muted ? 'volumeOff' : 'volumeOn', { size: 14 }));

    const mini = el('aside', {
        id: 'watch-mini-player',
        className: 'watch-mini-player card',
        'aria-label': `Mini player: ${vid.title}`,
    }, [
        el('img', { src: vid.thumbnail, alt: vid.title, className: 'watch-mini-thumb', decoding: 'async' }),
        el('div', { className: 'watch-mini-body' }, [
            el('div', { className: 'watch-mini-title' }, vid.title),
            el('div', { style: 'height:3px;background:var(--bg-input);border-radius:2px;overflow:hidden;' }, progressFill),
            el('div', { style: 'display:flex;gap:6px;align-items:center;justify-content:space-between;' }, [
                clockEl,
                el('div', { style: 'display:flex;gap:4px;align-items:center;' }, [
                    toggleBtn,
                    muteBtn,
                    el('button', {
                        type: 'button',
                        className: 'btn btn-secondary',
                        style: 'min-height:28px;padding:0 10px;font-size:12px;',
                        onClick: () => {
                            onReturn?.(vid.id, sec, muted);
                            closeWatchMiniPlayer();
                            navigateTo('watch', vid.id);
                        },
                    }, t('open', {}, locale)),
                    el('button', {
                        type: 'button',
                        className: 'icon-btn icon-btn-sm',
                        'aria-label': 'Close mini-player',
                        onClick: closeWatchMiniPlayer,
                    }, iconSvg('close', { size: 14 })),
                ]),
            ]),
        ]),
    ]);
    document.body.appendChild(mini);
}

export function renderReelsMode(state) {
    const gen = store.getResetGeneration();
    if (gen !== lastResetGen) {
        lastResetGen = gen;
        reelIndex = 0;
        reelCommentDrafts.clear();
    }
    const locale = state.locale || 'en';
    const blocked = new Set(state.blockedUserIds || []);
    const snoozed = new Set(state.snoozedAuthorIds || []);
    const videos = (state.videos || []).filter((v) => !blocked.has(v.authorId) && !snoozed.has(v.authorId));
    const current = videos.length ? videos[reelIndex % videos.length] : null;
    if (!current) return el('div', { className: 'card empty-state' }, 'No reels available.');
    const author = state.users[current.authorId] || state.users[state.currentUserId];
    const isSaved = state.savedItems.some((i) => i.type === 'video' && i.refId === current.id);
    const commentInput = el('input', {
        type: 'text',
        dataset: { focusKey: `reel-comment-${current.id}` },
        value: reelCommentDrafts.get(current.id) || '',
        placeholder: 'Add a Reel comment...',
        'aria-label': 'Add a Reel comment',
        onInput: (e) => reelCommentDrafts.set(current.id, e.target.value),
    });
    const comments = (current.comments || []).filter((c) => !blocked.has(c.authorId));

    return el('div', { className: 'reels-shell' }, [
        el('div', { style: 'display:flex;justify-content:space-between;align-items:center;' }, [
            el('h2', { style: 'font-size:20px;' }, t('reels', {}, locale)),
            el('div', { style: 'display:flex;gap:6px;' }, [
                el('button', { type: 'button', className: 'btn btn-secondary', onClick: () => { reelIndex = (reelIndex - 1 + videos.length) % videos.length; requestViewRender(); } }, 'Prev'),
                el('button', { type: 'button', className: 'btn btn-primary', onClick: () => { reelIndex = (reelIndex + 1) % videos.length; requestViewRender(); } }, 'Next Reel'),
            ]),
        ]),
        el('article', { className: 'reel-card' }, [
            el('img', { src: current.thumbnail, alt: current.title, decoding: 'async' }),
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
                    el('button', { type: 'button', className: `icon-btn${current.likedByMe ? ' active' : ''}`, 'aria-label': 'Like reel', 'aria-pressed': String(Boolean(current.likedByMe)), onClick: () => store.toggleWatchLike(current.id) }, iconSvg('thumbsUp', { size: 19 })),
                    el('span', { style: 'font-size:12px;font-weight:700;' }, String(current.likes)),
                    el('button', { type: 'button', className: `icon-btn${isSaved ? ' active' : ''}`, 'aria-label': 'Save reel', 'aria-pressed': String(Boolean(isSaved)), onClick: () => { const nowSaved = store.toggleSave('video', current.id); showToast(nowSaved ? 'Reel saved!' : 'Removed from Saved.'); } }, iconSvg('saved', { size: 18, filled: isSaved })),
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
                    reelCommentDrafts.delete(current.id);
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
