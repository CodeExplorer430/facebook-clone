/**
 * Watch / Video View (#/watch): Interactive vanilla Canvas-simulated video player cards.
 */

import { store } from '../state/store.js';
import { el, avatarEl, formatRelativeTime } from '../utils/dom.js';
import { iconSvg } from '../utils/icons.js';
import { showToast } from '../components/modals.js';

let activeCategory = 'All';

function formatSec(sec) {
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m}:${String(s).padStart(2, '0')}`;
}

function drawFrame(canvas, video, tSec, playing) {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const { width: w, height: h } = canvas;
    const [c1, c2, c3] = video.palette || ['#0866ff', '#00c6ff', '#111827'];
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, c3);
    grad.addColorStop(0.55, c1);
    grad.addColorStop(1, c2);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Animated ambient waves
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    for (let i = 0; i < 4; i += 1) {
        const cx = ((tSec * 45 + i * 170) % (w + 160)) - 80;
        const cy = h * 0.45 + Math.sin(tSec * 1.4 + i) * 34;
        ctx.beginPath();
        ctx.arc(cx, cy, 46 + i * 12, 0, Math.PI * 2);
        ctx.fill();
    }

    ctx.fillStyle = '#ffffff';
    ctx.font = '600 22px system-ui, sans-serif';
    ctx.fillText(video.title.slice(0, 44), 24, h - 78);
    ctx.font = '500 14px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillText(playing ? 'Playing simulated video stream' : 'Paused — press Play to preview', 24, h - 54);
}

export function renderWatchView() {
    const state = store.getState();
    const timers = [];

    const categories = ['All', 'Live', 'Reels', 'Food', 'Travel', 'Tech'];
    const filtered = state.videos.filter((v) => {
        if (activeCategory === 'All') return true;
        if (activeCategory === 'Live') return v.isLive;
        return v.category === activeCategory;
    });

    const sidebar = el('aside', { className: 'view-sidebar', 'aria-label': 'Watch categories' }, [
        el('h1', { style: 'font-size:24px;margin-bottom:12px;padding:0 8px;' }, 'Video'),
        ...categories.map((cat) => el('button', {
            type: 'button',
            className: `side-item${activeCategory === cat ? ' active' : ''}`,
            onClick: () => {
                activeCategory = cat;
                store.setTheme(state.theme);
            },
        }, [
            el('span', { className: 'side-icon-circle' }, iconSvg('watch', { size: 18 })),
            el('span', {}, cat),
        ])),
    ]);

    const cards = filtered.map((vid) => {
        const author = state.users[vid.authorId] || state.users[state.currentUserId];
        const isSaved = state.savedItems.some((i) => i.type === 'video' && i.refId === vid.id);
        let playing = false;
        let muted = false;
        let currentSec = 0;

        const canvas = el('canvas', { className: 'video-canvas', width: '640', height: '360' });
        const timeLabel = el('span', { style: 'font-size:12px;min-width:74px;' }, `0:00 / ${formatSec(vid.durationSec)}`);
        const scrubber = el('input', {
            type: 'range',
            min: '0',
            max: String(vid.durationSec),
            value: '0',
            className: 'video-scrubber',
            'aria-label': `Seek ${vid.title}`,
        });
        const playBtn = el('button', {
            type: 'button',
            className: 'icon-btn icon-btn-sm',
            'aria-label': `Play ${vid.title}`,
        }, iconSvg('play', { size: 15 }));
        const muteBtn = el('button', {
            type: 'button',
            className: 'icon-btn icon-btn-sm',
            'aria-label': 'Toggle mute',
        }, iconSvg('volumeOn', { size: 15 }));

        function updatePlayIcon() {
            while (playBtn.firstChild) playBtn.removeChild(playBtn.firstChild);
            playBtn.appendChild(iconSvg(playing ? 'pause' : 'play', { size: 15 }));
            playBtn.setAttribute('aria-label', playing ? `Pause ${vid.title}` : `Play ${vid.title}`);
        }

        playBtn.addEventListener('click', () => {
            playing = !playing;
            updatePlayIcon();
            drawFrame(canvas, vid, currentSec, playing);
        });

        muteBtn.addEventListener('click', () => {
            muted = !muted;
            while (muteBtn.firstChild) muteBtn.removeChild(muteBtn.firstChild);
            muteBtn.appendChild(iconSvg(muted ? 'volumeOff' : 'volumeOn', { size: 15 }));
        });

        scrubber.addEventListener('input', () => {
            currentSec = Number(scrubber.value);
            timeLabel.textContent = `${formatSec(currentSec)} / ${formatSec(vid.durationSec)}`;
            drawFrame(canvas, vid, currentSec, playing);
        });

        drawFrame(canvas, vid, 0, false);
        const interval = setInterval(() => {
            if (!playing) return;
            currentSec = (currentSec + 0.25) % vid.durationSec;
            scrubber.value = String(Math.floor(currentSec));
            timeLabel.textContent = `${formatSec(currentSec)} / ${formatSec(vid.durationSec)}`;
            drawFrame(canvas, vid, currentSec, true);
        }, 250);
        timers.push(interval);

        return el('article', { className: 'card post-card' }, [
            el('div', { className: 'post-header' }, [
                el('div', { className: 'post-author-row' }, [
                    el('a', { href: `#/profile/${author.id}` }, avatarEl(author, { size: 'md' })),
                    el('div', {}, [
                        el('a', { href: `#/profile/${author.id}`, className: 'post-author-name' }, author.name),
                        el('div', { className: 'post-meta-row' }, [
                            el('span', {}, formatRelativeTime(vid.createdAt)),
                            el('span', {}, '·'),
                            el('span', {}, vid.views),
                        ]),
                    ]),
                ]),
                el('button', {
                    type: 'button',
                    className: 'btn btn-ghost',
                    onClick: () => {
                        const saved = store.toggleSave('video', vid.id);
                        showToast(saved ? 'Video saved.' : 'Video removed from Saved.');
                    },
                }, [iconSvg('saved', { size: 17, filled: isSaved }), isSaved ? 'Saved' : 'Save']),
            ]),
            el('div', { className: 'post-body', style: 'font-weight:600;' }, vid.title),
            el('div', { className: 'video-stage' }, [
                canvas,
                vid.isLive ? el('span', { className: 'video-live-badge' }, 'LIVE') : null,
                el('div', { className: 'video-controls' }, [playBtn, scrubber, timeLabel, muteBtn]),
            ]),
            el('div', { className: 'post-action-bar', style: 'border-bottom:none;' }, [
                el('button', {
                    type: 'button',
                    className: `post-action-btn${vid.likedByMe ? ' reacted-like' : ''}`,
                    onClick: () => store.toggleVideoLike(vid.id),
                }, [iconSvg('thumbsUp', { size: 18 }), `Like (${vid.likes})`]),
                el('button', {
                    type: 'button',
                    className: 'post-action-btn',
                    onClick: () => showToast(`${vid.commentsCount} comments on this video.`),
                }, [iconSvg('comment', { size: 18 }), `Comments (${vid.commentsCount})`]),
                el('button', {
                    type: 'button',
                    className: 'post-action-btn',
                    onClick: () => showToast('Video link copied (simulated).'),
                }, [iconSvg('share', { size: 18 }), 'Share']),
            ]),
        ]);
    });

    const node = el('div', { className: 'two-col-layout' }, [
        sidebar,
        el('div', { className: 'view-content' }, [
            el('div', { className: 'watch-feed' }, cards.length ? cards : el('div', { className: 'card empty-state' }, 'No videos in this category.')),
        ]),
    ]);

    return {
        node,
        cleanup: () => {
            for (const id of timers) clearInterval(id);
        },
    };
}
