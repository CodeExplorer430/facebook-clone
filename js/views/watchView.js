/**
 * Watch / Video & Vertical Reels View (#/watch):
 * Photo-backed animated players, Playback Speed (1x/1.5x/2x), Follow Creator,
 * Real Video Comments persisted in store, and dedicated 9:16 Vertical Reels mode.
 */

import { store } from '../state/store.js';
import { el, avatarEl, formatRelativeTime } from '../utils/dom.js';
import { iconSvg } from '../utils/icons.js';
import { showToast } from '../components/modals.js';

let activeCategory = 'All';
let reelIndex = 0;
const openCommentVideos = new Set();

function formatSec(sec) {
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m}:${String(s).padStart(2, '0')}`;
}

function drawFrame(canvas, video, tSec, playing, thumbImg) {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const { width: w, height: h } = canvas;

    if (thumbImg && thumbImg.complete && thumbImg.naturalWidth > 0) {
        const zoom = playing ? 1.04 + Math.sin(tSec * 0.45) * 0.035 : 1.0;
        const imgAspect = thumbImg.naturalWidth / thumbImg.naturalHeight;
        const boxAspect = w / h;
        let dw = w * zoom;
        let dh = h * zoom;
        if (imgAspect > boxAspect) dw = dh * imgAspect;
        else dh = dw / imgAspect;
        const panX = playing ? Math.sin(tSec * 0.35) * 14 : 0;
        ctx.drawImage(thumbImg, (w - dw) / 2 + panX, (h - dh) / 2, dw, dh);
    } else {
        const [c1, c2, c3] = video.palette || ['#0866ff', '#00c6ff', '#111827'];
        const grad = ctx.createLinearGradient(0, 0, w, h);
        grad.addColorStop(0, c3);
        grad.addColorStop(0.55, c1);
        grad.addColorStop(1, c2);
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);
    }

    const scrim = ctx.createLinearGradient(0, h * 0.48, 0, h);
    scrim.addColorStop(0, 'rgba(0,0,0,0)');
    scrim.addColorStop(1, 'rgba(0,0,0,0.78)');
    ctx.fillStyle = scrim;
    ctx.fillRect(0, h * 0.48, w, h * 0.52);

    ctx.fillStyle = '#ffffff';
    ctx.font = '600 20px system-ui, sans-serif';
    ctx.fillText(video.title.slice(0, 48), 20, h - 76);
    ctx.font = '500 13px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.88)';
    ctx.fillText(playing ? 'Playing video preview' : 'Paused — press Play to watch', 20, h - 54);
}

function renderReelsMode(state) {
    const videos = state.videos || [];
    const current = videos[reelIndex % videos.length];
    if (!current) return el('div', { className: 'card empty-state' }, 'No reels available.');
    const author = state.users[current.authorId] || state.users[state.currentUserId];
    const isSaved = state.savedItems.some((i) => i.type === 'video' && i.refId === current.id);
    const commentInput = el('input', { type: 'text', placeholder: 'Add a Reel comment...', 'aria-label': 'Add a Reel comment' });

    return el('div', { className: 'reels-shell' }, [
        el('div', { style: 'display:flex;justify-content:space-between;align-items:center;' }, [
            el('h2', { style: 'font-size:20px;' }, 'Reels'),
            el('div', { style: 'display:flex;gap:6px;' }, [
                el('button', { type: 'button', className: 'btn btn-secondary', onClick: () => { reelIndex = (reelIndex - 1 + videos.length) % videos.length; store.setTheme(state.theme); } }, 'Prev'),
                el('button', { type: 'button', className: 'btn btn-primary', onClick: () => { reelIndex = (reelIndex + 1) % videos.length; store.setTheme(state.theme); } }, 'Next Reel'),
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
                    el('span', { style: 'font-size:12px;opacity:0.85;' }, current.views),
                ]),
                el('div', { className: 'reel-side-actions' }, [
                    el('button', { type: 'button', className: `icon-btn${current.likedByMe ? ' active' : ''}`, 'aria-label': 'Like reel', onClick: () => store.toggleVideoLike(current.id) }, iconSvg('thumbsUp', { size: 19 })),
                    el('span', { style: 'font-size:12px;font-weight:700;' }, String(current.likes)),
                    el('button', { type: 'button', className: `icon-btn${isSaved ? ' active' : ''}`, 'aria-label': 'Save reel', onClick: () => { store.toggleSave('video', current.id); showToast(isSaved ? 'Removed from Saved.' : 'Reel saved!'); } }, iconSvg('saved', { size: 18, filled: isSaved })),
                ]),
            ]),
        ]),
        el('form', {
            className: 'card',
            style: 'padding:10px;',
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
    ]);
}

export function renderWatchView() {
    const state = store.getState();
    const timers = [];
    const categories = ['All', 'Live', 'Reels', 'Food', 'Travel', 'Tech'];

    const sidebar = el('aside', { className: 'view-sidebar', 'aria-label': 'Watch categories' }, [
        el('h1', { style: 'font-size:24px;margin-bottom:12px;padding:0 8px;' }, 'Video'),
        ...categories.map((cat) => el('button', {
            type: 'button',
            className: `side-item${activeCategory === cat ? ' active' : ''}`,
            onClick: () => { activeCategory = cat; store.setTheme(state.theme); },
        }, [
            el('span', { className: 'side-icon-circle' }, iconSvg('watch', { size: 18 })),
            el('span', {}, cat),
        ])),
    ]);

    if (activeCategory === 'Reels') {
        return {
            node: el('div', { className: 'two-col-layout' }, [sidebar, el('div', { className: 'view-content' }, renderReelsMode(state))]),
            cleanup: () => {},
        };
    }

    const filtered = state.videos.filter((v) => {
        if (activeCategory === 'All') return true;
        if (activeCategory === 'Live') return v.isLive;
        return v.category === activeCategory;
    });

    const cards = filtered.map((vid) => {
        const author = state.users[vid.authorId] || state.users[state.currentUserId];
        const isSaved = state.savedItems.some((i) => i.type === 'video' && i.refId === vid.id);
        const isFollowing = (state.followedCreatorIds || []).includes(author.id);
        let playing = false;
        let muted = false;
        let speed = 1;
        let currentSec = 0;

        const canvas = el('canvas', { className: 'video-canvas', width: '640', height: '360' });
        const thumbImg = new Image();
        thumbImg.onload = () => drawFrame(canvas, vid, currentSec, playing, thumbImg);
        if (vid.thumbnail) thumbImg.src = vid.thumbnail;

        const timeLabel = el('span', { style: 'font-size:12px;min-width:74px;' }, `0:00 / ${formatSec(vid.durationSec)}`);
        const scrubber = el('input', { type: 'range', min: '0', max: String(vid.durationSec), value: '0', className: 'video-scrubber', 'aria-label': `Seek ${vid.title}` });
        const playBtn = el('button', { type: 'button', className: 'icon-btn icon-btn-sm', 'aria-label': `Play ${vid.title}` }, iconSvg('play', { size: 15 }));
        const speedBtn = el('button', { type: 'button', className: 'pill', style: 'padding:3px 8px;font-size:12px;' }, '1x');
        const muteBtn = el('button', { type: 'button', className: 'icon-btn icon-btn-sm', 'aria-label': 'Toggle mute' }, iconSvg('volumeOn', { size: 15 }));

        playBtn.addEventListener('click', () => {
            playing = !playing;
            while (playBtn.firstChild) playBtn.removeChild(playBtn.firstChild);
            playBtn.appendChild(iconSvg(playing ? 'pause' : 'play', { size: 15 }));
            drawFrame(canvas, vid, currentSec, playing, thumbImg);
        });
        speedBtn.addEventListener('click', () => {
            speed = speed === 1 ? 1.5 : speed === 1.5 ? 2 : 1;
            speedBtn.textContent = `${speed}x`;
        });
        muteBtn.addEventListener('click', () => {
            muted = !muted;
            while (muteBtn.firstChild) muteBtn.removeChild(muteBtn.firstChild);
            muteBtn.appendChild(iconSvg(muted ? 'volumeOff' : 'volumeOn', { size: 15 }));
        });
        scrubber.addEventListener('input', () => {
            currentSec = Number(scrubber.value);
            timeLabel.textContent = `${formatSec(currentSec)} / ${formatSec(vid.durationSec)}`;
            drawFrame(canvas, vid, currentSec, playing, thumbImg);
        });

        drawFrame(canvas, vid, 0, false, thumbImg);
        timers.push(setInterval(() => {
            if (!playing) return;
            currentSec = (currentSec + 0.25 * speed) % vid.durationSec;
            scrubber.value = String(Math.floor(currentSec));
            timeLabel.textContent = `${formatSec(currentSec)} / ${formatSec(vid.durationSec)}`;
            drawFrame(canvas, vid, currentSec, true, thumbImg);
        }, 250));

        const commentsOpen = openCommentVideos.has(vid.id) || (vid.comments && vid.comments.length > 0);
        const cInput = el('input', { type: 'text', placeholder: 'Write a comment on this video...', 'aria-label': `Comment on ${vid.title}` });

        return el('article', { className: 'card post-card' }, [
            el('div', { className: 'post-header' }, [
                el('div', { className: 'post-author-row' }, [
                    el('a', { href: `#/profile/${author.id}` }, avatarEl(author, { size: 'md' })),
                    el('div', {}, [
                        el('div', { style: 'display:flex;align-items:center;gap:8px;' }, [
                            el('a', { href: `#/profile/${author.id}`, className: 'post-author-name' }, author.name),
                            el('button', {
                                type: 'button',
                                className: 'btn btn-ghost',
                                style: 'min-height:24px;padding:0 6px;font-size:13px;color:var(--fb-blue);',
                                onClick: () => store.toggleFollowCreator(author.id),
                            }, isFollowing ? 'Following' : 'Follow'),
                        ]),
                        el('div', { className: 'post-meta-row' }, [el('span', {}, formatRelativeTime(vid.createdAt)), el('span', {}, '·'), el('span', {}, vid.views)]),
                    ]),
                ]),
                el('button', {
                    type: 'button',
                    className: 'btn btn-ghost',
                    onClick: () => { const saved = store.toggleSave('video', vid.id); showToast(saved ? 'Video saved.' : 'Video removed from Saved.'); },
                }, [iconSvg('saved', { size: 17, filled: isSaved }), isSaved ? 'Saved' : 'Save']),
            ]),
            el('div', { className: 'post-body', style: 'font-weight:600;' }, vid.title),
            el('div', { className: 'video-stage' }, [
                canvas,
                vid.isLive ? el('span', { className: 'video-live-badge' }, 'LIVE') : null,
                el('div', { className: 'video-controls' }, [playBtn, scrubber, timeLabel, speedBtn, muteBtn]),
            ]),
            el('div', { className: 'post-action-bar' }, [
                el('button', { type: 'button', className: `post-action-btn${vid.likedByMe ? ' reacted-like' : ''}`, onClick: () => store.toggleVideoLike(vid.id) }, [iconSvg('thumbsUp', { size: 18 }), `Like (${vid.likes})`]),
                el('button', { type: 'button', className: 'post-action-btn', onClick: () => { openCommentVideos.add(vid.id); store.setTheme(state.theme); } }, [iconSvg('comment', { size: 18 }), `Comments (${(vid.comments || []).length || vid.commentsCount})`]),
                el('button', { type: 'button', className: 'post-action-btn', onClick: () => showToast('Video link copied!') }, [iconSvg('share', { size: 18 }), 'Share']),
            ]),
            commentsOpen ? el('div', { className: 'comments-section' }, [
                ...(vid.comments || []).map((c) => {
                    const ca = state.users[c.authorId] || author;
                    return el('div', { className: 'comment-row' }, [
                        avatarEl(ca, { size: 'sm' }),
                        el('div', { className: 'comment-bubble' }, [
                            el('span', { className: 'comment-author' }, ca.name),
                            el('span', { className: 'comment-text' }, c.text),
                        ]),
                    ]);
                }),
                el('form', {
                    className: 'comment-form',
                    onSubmit: (e) => {
                        e.preventDefault();
                        if (!cInput.value.trim()) return;
                        store.addVideoComment(vid.id, cInput.value);
                        openCommentVideos.add(vid.id);
                    },
                }, [
                    el('div', { className: 'comment-input-box' }, [
                        cInput,
                        el('button', { type: 'submit', className: 'btn btn-ghost', 'aria-label': 'Post video comment' }, iconSvg('send', { size: 16 })),
                    ]),
                ]),
            ]) : null,
        ]);
    });

    return {
        node: el('div', { className: 'two-col-layout' }, [
            sidebar,
            el('div', { className: 'view-content' }, [el('div', { className: 'watch-feed' }, cards.length ? cards : el('div', { className: 'card empty-state' }, 'No videos in this category.'))]),
        ]),
        cleanup: () => { for (const id of timers) clearInterval(id); },
    };
}
