/**
 * Watch / Video & Vertical Reels View (#/watch and #/watch/:videoId):
 * Photo-backed animated players (zero idle timers when paused), Playback Speed (1x/1.5x/2x),
 * Follow Creator, Real Video Comments persisted in store, and 9:16 Vertical Reels with comments.
 */

import { store } from '../state/store.js';
import { navigateTo } from '../router.js';
import { el, avatarEl, formatRelativeTime, formatDuration } from '../utils/dom.js';
import { requestViewRender } from '../utils/renderBus.js';
import { iconSvg } from '../utils/icons.js';
import { createAmbientPlayer } from '../utils/watchAudio.js';
import { showToast } from '../components/modals.js';

let activeCategory = 'All';
let reelIndex = 0;
const openCommentVideos = new Set();

function activeCaptionText(vid, sec) {
    const list = vid.captions || [];
    if (!list.length) return '';
    const cycleSec = sec % Math.max(1, list[list.length - 1].end || 30);
    const hit = list.find((c) => cycleSec >= c.start && cycleSec < c.end);
    return hit ? hit.text : list[0].text;
}

function openWatchMiniPlayer(vid) {
    document.getElementById('watch-mini-player')?.remove();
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
                }, 'Open'),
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
    const comments = current.comments || [];

    return el('div', { className: 'reels-shell' }, [
        el('div', { style: 'display:flex;justify-content:space-between;align-items:center;' }, [
            el('h2', { style: 'font-size:20px;' }, 'Reels'),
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

export function renderWatchView(targetVideoId = null) {
    const state = store.getState();
    const activeTimers = new Set();
    const activeAudios = new Set();
    const categories = ['All', 'Live', 'Reels', 'Food', 'Travel', 'Tech'];

    if (targetVideoId && activeCategory !== 'All') {
        activeCategory = 'All';
    }

    const sidebar = el('aside', { className: 'view-sidebar', 'aria-label': 'Watch categories' }, [
        el('h1', { style: 'font-size:24px;margin-bottom:12px;padding:0 8px;' }, 'Video'),
        ...categories.map((cat) => el('button', {
            type: 'button',
            className: `side-item${activeCategory === cat ? ' active' : ''}`,
            onClick: () => { activeCategory = cat; requestViewRender(); },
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

    let filtered = state.videos.filter((v) => {
        if (activeCategory === 'All') return true;
        if (activeCategory === 'Live') return v.isLive;
        return v.category === activeCategory;
    });
    if (targetVideoId) {
        filtered = [...filtered].sort((a, b) => (b.id === targetVideoId ? 1 : 0) - (a.id === targetVideoId ? 1 : 0));
    }

    const cards = filtered.map((vid) => {
        const author = state.users[vid.authorId] || state.users[state.currentUserId];
        const isSaved = state.savedItems.some((i) => i.type === 'video' && i.refId === vid.id);
        const isFollowing = (state.followedCreatorIds || []).includes(author.id);
        let playing = false;
        let muted = false;
        let captionsOn = false;
        let speed = 1;
        let currentSec = 0;
        let vidTimer = null;
        const audio = createAmbientPlayer();
        activeAudios.add(audio);

        const canvas = el('canvas', { className: 'video-canvas', width: '640', height: '360' });
        const thumbImg = new Image();
        thumbImg.onload = () => drawFrame(canvas, vid, currentSec, playing, thumbImg);
        if (vid.thumbnail) thumbImg.src = vid.thumbnail;

        const captionBar = el('div', { className: 'video-caption-bar hidden', 'aria-live': 'off' }, activeCaptionText(vid, 0));
        const timeLabel = el('span', { style: 'font-size:12px;min-width:74px;' }, `0:00 / ${formatDuration(vid.durationSec)}`);
        const scrubber = el('input', { type: 'range', min: '0', max: String(vid.durationSec), value: '0', className: 'video-scrubber', 'aria-label': `Seek ${vid.title}` });
        const playBtn = el('button', { type: 'button', className: 'icon-btn icon-btn-sm', 'aria-label': `Play ${vid.title}`, 'aria-pressed': 'false' }, iconSvg('play', { size: 15 }));
        const ccBtn = el('button', {
            type: 'button',
            className: 'pill',
            style: 'padding:3px 7px;font-size:11.5px;',
            'aria-label': 'Toggle closed captions',
            'aria-pressed': 'false',
        }, 'CC');
        const pipBtn = el('button', {
            type: 'button',
            className: 'pill',
            style: 'padding:3px 7px;font-size:11.5px;',
            'aria-label': 'Open floating mini-player',
            onClick: () => {
                openWatchMiniPlayer(vid);
                showToast('Pinned video to Mini-Player.');
            },
        }, 'PiP');
        const speedBtn = el('button', { type: 'button', className: 'pill', style: 'padding:3px 8px;font-size:12px;' }, '1x');
        const muteBtn = el('button', { type: 'button', className: 'icon-btn icon-btn-sm', 'aria-label': 'Mute video', 'aria-pressed': 'false' }, iconSvg('volumeOn', { size: 15 }));

        function stopVideoTimer() {
            if (vidTimer) {
                clearInterval(vidTimer);
                activeTimers.delete(vidTimer);
                vidTimer = null;
            }
            audio.stop();
        }

        function syncCaption() {
            const text = activeCaptionText(vid, currentSec);
            captionBar.textContent = text;
            captionBar.classList.toggle('hidden', !captionsOn || !text);
        }

        playBtn.addEventListener('click', () => {
            playing = !playing;
            while (playBtn.firstChild) playBtn.removeChild(playBtn.firstChild);
            playBtn.appendChild(iconSvg(playing ? 'pause' : 'play', { size: 15 }));
            playBtn.setAttribute('aria-label', playing ? `Pause ${vid.title}` : `Play ${vid.title}`);
            playBtn.setAttribute('aria-pressed', String(playing));
            drawFrame(canvas, vid, currentSec, playing, thumbImg);
            if (playing) {
                stopVideoTimer();
                audio.start(muted);
                vidTimer = setInterval(() => {
                    currentSec = (currentSec + 0.25 * speed) % vid.durationSec;
                    scrubber.value = String(Math.floor(currentSec));
                    timeLabel.textContent = `${formatDuration(currentSec)} / ${formatDuration(vid.durationSec)}`;
                    syncCaption();
                    drawFrame(canvas, vid, currentSec, true, thumbImg);
                }, 250);
                activeTimers.add(vidTimer);
            } else {
                stopVideoTimer();
            }
        });
        ccBtn.addEventListener('click', () => {
            captionsOn = !captionsOn;
            ccBtn.classList.toggle('active', captionsOn);
            ccBtn.setAttribute('aria-pressed', String(captionsOn));
            syncCaption();
        });
        speedBtn.addEventListener('click', () => {
            speed = speed === 1 ? 1.5 : speed === 1.5 ? 2 : 1;
            speedBtn.textContent = `${speed}x`;
        });
        muteBtn.addEventListener('click', () => {
            muted = !muted;
            audio.setMuted(muted);
            while (muteBtn.firstChild) muteBtn.removeChild(muteBtn.firstChild);
            muteBtn.appendChild(iconSvg(muted ? 'volumeOff' : 'volumeOn', { size: 15 }));
            muteBtn.setAttribute('aria-pressed', String(muted));
            muteBtn.setAttribute('aria-label', muted ? 'Unmute video' : 'Mute video');
        });
        scrubber.addEventListener('input', () => {
            currentSec = Number(scrubber.value);
            timeLabel.textContent = `${formatDuration(currentSec)} / ${formatDuration(vid.durationSec)}`;
            syncCaption();
            drawFrame(canvas, vid, currentSec, playing, thumbImg);
        });

        drawFrame(canvas, vid, 0, false, thumbImg);

        const commentsOpen = openCommentVideos.has(vid.id) || (vid.comments && vid.comments.length > 0);
        const totalComments = Math.max(Number(vid.commentsCount || 0), (vid.comments || []).length);
        const cInput = el('input', { type: 'text', placeholder: 'Write a comment on this video...', 'aria-label': `Comment on ${vid.title}` });

        return el('article', { className: `card post-card${targetVideoId === vid.id ? ' highlight-card' : ''}` }, [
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
                captionBar,
                el('div', { className: 'video-controls' }, [playBtn, scrubber, timeLabel, ccBtn, pipBtn, speedBtn, muteBtn]),
            ]),
            el('div', { className: 'post-action-bar' }, [
                el('button', { type: 'button', className: `post-action-btn${vid.likedByMe ? ' reacted-like' : ''}`, onClick: () => store.toggleWatchLike(vid.id) }, [iconSvg('thumbsUp', { size: 18 }), `Like (${vid.likes})`]),
                el('button', { type: 'button', className: 'post-action-btn', onClick: () => { openCommentVideos.add(vid.id); requestViewRender(); } }, [iconSvg('comment', { size: 18 }), `Comments (${totalComments})`]),
                el('button', { type: 'button', className: 'post-action-btn', onClick: () => showToast(`Link copied: #/watch/${vid.id}`) }, [iconSvg('share', { size: 18 }), 'Share']),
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
        cleanup: () => {
            for (const id of activeTimers) clearInterval(id);
            activeTimers.clear();
            for (const a of activeAudios) a.stop();
            activeAudios.clear();
        },
    };
}
