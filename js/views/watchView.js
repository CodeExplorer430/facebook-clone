/**
 * Watch / Video View (#/watch and #/watch/:videoId):
 * Photo-backed animated players (zero idle timers when paused), Closed Captions (CC),
 * Web Audio ambient player, Playback Speed (1x/1.5x/2x), Follow Creator, Video Comments,
 * delegated 9:16 Vertical Reels & floating Picture-in-Picture Mini-Player.
 */

import { store } from '../state/store.js';
import { navigateTo, parseHash } from '../router.js';
import { el, avatarEl, formatRelativeTime, formatDuration } from '../utils/dom.js';
import { requestViewRender } from '../utils/renderBus.js';
import { iconSvg } from '../utils/icons.js';
import { t } from '../utils/i18n.js';
import { createAmbientPlayer } from '../utils/watchAudio.js';
import { isIdbMediaRef, resolveMediaUrl, hydrateMediaRef } from '../utils/mediaStore.js';
import { renderReelsMode, openWatchMiniPlayer } from '../components/watchExtras.js';
import { showToast } from '../components/modals.js';

let activeCategory = 'All';
let lastTargetVideoId = null;
let lastResetGen = -1;
const openCommentVideos = new Set();
const playbackState = new Map();
const videoCommentDrafts = new Map();

function syncWatchReset() {
    const gen = store.getResetGeneration();
    if (gen === lastResetGen) return;
    lastResetGen = gen;
    activeCategory = 'All';
    lastTargetVideoId = null;
    openCommentVideos.clear();
    playbackState.clear();
    videoCommentDrafts.clear();
}

function activeCaptionText(vid, sec) {
    const list = vid.captions || [];
    if (!list.length) return '';
    const cycleSec = sec % Math.max(1, list[list.length - 1].end || 30);
    const hit = list.find((c) => cycleSec >= c.start && cycleSec < c.end);
    return hit ? hit.text : list[0].text;
}

function drawFrame(canvas, video, tSec, playing, thumbImg, captionsOn = false) {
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

    if (!captionsOn) {
        ctx.fillStyle = '#ffffff';
        ctx.font = '600 20px system-ui, sans-serif';
        ctx.fillText(video.title.slice(0, 48), 20, h - 76);
        ctx.font = '500 13px system-ui, sans-serif';
        ctx.fillStyle = 'rgba(255,255,255,0.88)';
        ctx.fillText(playing ? 'Playing video preview' : 'Paused — press Play to watch', 20, h - 54);
    }
}

export function renderWatchView(targetVideoId = null) {
    syncWatchReset();
    const state = store.getState();
    const locale = state.locale || 'en';
    const activeTimers = new Set();
    const activeAudios = new Set();
    const categories = ['All', 'Live', 'Reels', 'Food', 'Travel', 'Tech'];

    if (targetVideoId !== lastTargetVideoId) {
        lastTargetVideoId = targetVideoId;
        if (targetVideoId) activeCategory = 'All';
    }

    const sidebar = el('aside', { className: 'view-sidebar', 'aria-label': 'Watch categories' }, [
        el('h1', { style: 'font-size:24px;margin-bottom:12px;padding:0 8px;' }, t('videoTitle', {}, locale)),
        ...categories.map((cat) => el('button', {
            type: 'button',
            className: `side-item${activeCategory === cat ? ' active' : ''}`,
            onClick: () => {
                activeCategory = cat;
                for (const st of playbackState.values()) st.playing = false;
                if (targetVideoId) navigateTo('watch');
                else requestViewRender();
            },
        }, [
            el('span', { className: 'side-icon-circle' }, iconSvg('watch', { size: 18 })),
            el('span', {}, cat === 'Reels' ? t('reels', {}, locale) : cat),
        ])),
    ]);

    if (activeCategory === 'Reels') {
        return {
            node: el('div', { className: 'two-col-layout' }, [sidebar, el('div', { className: 'view-content' }, renderReelsMode(state))]),
            cleanup: () => {},
        };
    }

    const blocked = new Set(state.blockedUserIds || []);
    const snoozed = new Set(state.snoozedAuthorIds || []);
    let filtered = state.videos.filter((v) => {
        if (blocked.has(v.authorId) || snoozed.has(v.authorId)) return false;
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

        const savedState = playbackState.get(vid.id) || {
            playing: false,
            muted: false,
            captionsOn: false,
            speed: 1,
            currentSec: 0,
        };
        let { playing, muted, captionsOn, speed, currentSec } = savedState;
        let vidTimer = null;
        const audio = createAmbientPlayer();
        activeAudios.add(audio);

        function savePlayback() {
            playbackState.set(vid.id, { playing, muted, captionsOn, speed, currentSec });
        }

        const canvas = el('canvas', { className: 'video-canvas', width: '640', height: '360' });
        const thumbImg = new Image();
        thumbImg.onload = () => drawFrame(canvas, vid, currentSec, playing, thumbImg, captionsOn);
        if (vid.thumbnail) {
            if (isIdbMediaRef(vid.thumbnail)) {
                const cachedThumb = resolveMediaUrl(vid.thumbnail);
                if (cachedThumb) thumbImg.src = cachedThumb;
                else hydrateMediaRef(vid.thumbnail).then((u) => { if (u) thumbImg.src = u; });
            } else {
                thumbImg.src = vid.thumbnail;
            }
        }

        const safeDuration = Math.max(1, Number(vid.durationSec) || 60);
        const initCaption = activeCaptionText(vid, currentSec);
        const captionBar = el('div', { className: `video-caption-bar${captionsOn && initCaption ? '' : ' hidden'}`, 'aria-live': 'off' }, initCaption);
        const timeLabel = el('span', { style: 'font-size:12px;min-width:74px;' }, `${formatDuration(currentSec)} / ${formatDuration(safeDuration)}`);
        const scrubber = el('input', { type: 'range', min: '0', max: String(safeDuration), value: String(Math.floor(currentSec)), className: 'video-scrubber', 'aria-label': `Seek ${vid.title}` });
        const playBtn = el('button', { type: 'button', className: 'icon-btn icon-btn-sm', 'aria-label': playing ? `Pause ${vid.title}` : `Play ${vid.title}`, 'aria-pressed': String(playing) }, iconSvg(playing ? 'pause' : 'play', { size: 15 }));
        const ccBtn = el('button', { type: 'button', className: `pill${captionsOn ? ' active' : ''}`, style: 'padding:3px 7px;font-size:11.5px;', 'aria-label': 'Toggle closed captions', 'aria-pressed': String(captionsOn) }, 'CC');
        const pipBtn = el('button', {
            type: 'button',
            className: 'pill',
            style: 'padding:3px 7px;font-size:11.5px;',
            'aria-label': 'Open floating mini-player',
            onClick: () => {
                if (playing) {
                    playing = false;
                    savePlayback();
                    stopVideoTimer();
                    while (playBtn.firstChild) playBtn.removeChild(playBtn.firstChild);
                    playBtn.appendChild(iconSvg('play', { size: 15 }));
                    playBtn.setAttribute('aria-label', `Play ${vid.title}`);
                    playBtn.setAttribute('aria-pressed', 'false');
                    drawFrame(canvas, vid, currentSec, false, thumbImg, captionsOn);
                }
                openWatchMiniPlayer(vid, currentSec, {
                    muted,
                    onReturn: (vidId, returnedSec, returnedMuted) => {
                        const prev = playbackState.get(vidId) || { playing: false, muted: false, captionsOn: false, speed: 1, currentSec: 0 };
                        playbackState.set(vidId, { ...prev, currentSec: returnedSec, muted: returnedMuted, playing: false });
                        lastTargetVideoId = null;
                    },
                });
                showToast('Pinned video to Mini-Player.');
            },
        }, 'PiP');
        const speedBtn = el('button', { type: 'button', className: 'pill', style: 'padding:3px 8px;font-size:12px;', 'aria-label': `Playback speed ${speed}x` }, `${speed}x`);
        const muteBtn = el('button', { type: 'button', className: 'icon-btn icon-btn-sm', 'aria-label': muted ? 'Unmute video' : 'Mute video', 'aria-pressed': String(muted) }, iconSvg(muted ? 'volumeOff' : 'volumeOn', { size: 15 }));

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

        function startPlaybackLoop() {
            stopVideoTimer();
            audio.start(muted);
            vidTimer = setInterval(() => {
                currentSec = (currentSec + 0.25 * speed) % safeDuration;
                savePlayback();
                scrubber.value = String(Math.floor(currentSec));
                timeLabel.textContent = `${formatDuration(currentSec)} / ${formatDuration(safeDuration)}`;
                syncCaption();
                drawFrame(canvas, vid, currentSec, true, thumbImg, captionsOn);
            }, 250);
            activeTimers.add(vidTimer);
        }

        playBtn.addEventListener('click', () => {
            playing = !playing;
            savePlayback();
            while (playBtn.firstChild) playBtn.removeChild(playBtn.firstChild);
            playBtn.appendChild(iconSvg(playing ? 'pause' : 'play', { size: 15 }));
            playBtn.setAttribute('aria-label', playing ? `Pause ${vid.title}` : `Play ${vid.title}`);
            playBtn.setAttribute('aria-pressed', String(playing));
            drawFrame(canvas, vid, currentSec, playing, thumbImg, captionsOn);
            if (playing) startPlaybackLoop();
            else stopVideoTimer();
        });
        ccBtn.addEventListener('click', () => {
            captionsOn = !captionsOn;
            savePlayback();
            ccBtn.classList.toggle('active', captionsOn);
            ccBtn.setAttribute('aria-pressed', String(captionsOn));
            syncCaption();
            drawFrame(canvas, vid, currentSec, playing, thumbImg, captionsOn);
        });
        speedBtn.addEventListener('click', () => {
            speed = speed === 1 ? 1.5 : speed === 1.5 ? 2 : 1;
            savePlayback();
            speedBtn.textContent = `${speed}x`;
            speedBtn.setAttribute('aria-label', `Playback speed ${speed}x`);
        });
        muteBtn.addEventListener('click', () => {
            muted = !muted;
            savePlayback();
            audio.setMuted(muted);
            while (muteBtn.firstChild) muteBtn.removeChild(muteBtn.firstChild);
            muteBtn.appendChild(iconSvg(muted ? 'volumeOff' : 'volumeOn', { size: 15 }));
            muteBtn.setAttribute('aria-pressed', String(muted));
            muteBtn.setAttribute('aria-label', muted ? 'Unmute video' : 'Mute video');
        });
        scrubber.addEventListener('input', () => {
            currentSec = Number(scrubber.value);
            savePlayback();
            timeLabel.textContent = `${formatDuration(currentSec)} / ${formatDuration(safeDuration)}`;
            syncCaption();
            drawFrame(canvas, vid, currentSec, playing, thumbImg, captionsOn);
        });

        drawFrame(canvas, vid, currentSec, playing, thumbImg, captionsOn);
        if (playing) startPlaybackLoop();

        const commentsOpen = openCommentVideos.has(vid.id) || (vid.comments && vid.comments.length > 0);
        const totalComments = Math.max(Number(vid.commentsCount || 0), (vid.comments || []).length);
        const cInput = el('input', {
            type: 'text',
            dataset: { focusKey: `vid-comment-${vid.id}` },
            value: videoCommentDrafts.get(vid.id) || '',
            placeholder: 'Write a comment on this video...',
            'aria-label': `Comment on ${vid.title}`,
            onInput: (e) => videoCommentDrafts.set(vid.id, e.target.value),
        });

        return el('article', { className: `card post-card${targetVideoId === vid.id ? ' highlight-card' : ''}` }, [
            el('div', { className: 'post-header' }, [
                el('div', { className: 'post-author-row' }, [
                    el('a', { href: `#/profile/${author.id}` }, avatarEl(author, { size: 'md' })),
                    el('div', {}, [
                        el('div', { style: 'display:flex;align-items:center;gap:8px;' }, [
                            el('a', { href: `#/profile/${author.id}`, className: 'post-author-name' }, author.name),
                            author.id !== state.currentUserId ? el('button', {
                                type: 'button',
                                className: 'btn btn-ghost',
                                style: 'min-height:24px;padding:0 6px;font-size:13px;color:var(--fb-blue-text, var(--fb-blue));',
                                'aria-pressed': String(isFollowing),
                                onClick: () => store.toggleFollowCreator(author.id),
                            }, isFollowing ? t('following', {}, locale) : t('follow', {}, locale)) : null,
                        ]),
                        el('div', { className: 'post-meta-row' }, [el('span', {}, formatRelativeTime(vid.createdAt)), el('span', {}, '·'), el('span', {}, vid.views)]),
                    ]),
                ]),
                el('button', {
                    type: 'button',
                    className: 'btn btn-ghost',
                    onClick: () => { const saved = store.toggleSave('video', vid.id); showToast(saved ? 'Video saved.' : 'Video removed from Saved.'); },
                }, [iconSvg('saved', { size: 17, filled: isSaved }), isSaved ? t('saved', {}, locale) : t('save', {}, locale)]),
            ]),
            el('div', { className: 'post-body', style: 'font-weight:600;' }, vid.title),
            el('div', { className: 'video-stage' }, [
                canvas,
                vid.isLive ? el('span', { className: 'video-live-badge' }, 'LIVE') : null,
                captionBar,
                el('div', { className: 'video-controls' }, [playBtn, scrubber, timeLabel, ccBtn, pipBtn, speedBtn, muteBtn]),
            ]),
            el('div', { className: 'post-action-bar' }, [
                el('button', { type: 'button', className: `post-action-btn${vid.likedByMe ? ' reacted-like' : ''}`, 'aria-pressed': String(Boolean(vid.likedByMe)), onClick: () => store.toggleWatchLike(vid.id) }, [iconSvg('thumbsUp', { size: 18 }), `${t('like', {}, locale)} (${vid.likes})`]),
                el('button', { type: 'button', className: 'post-action-btn', onClick: () => { openCommentVideos.add(vid.id); requestViewRender(); } }, [iconSvg('comment', { size: 18 }), `${t('comment', {}, locale)} (${totalComments})`]),
                el('button', {
                    type: 'button',
                    className: 'post-action-btn',
                    onClick: async () => {
                        const permalink = `${window.location.origin}${window.location.pathname}#/watch/${vid.id}`;
                        try {
                            if (navigator.clipboard?.writeText) {
                                await navigator.clipboard.writeText(permalink);
                                showToast('Video link copied!');
                            } else {
                                showToast(`Link: #/watch/${vid.id}`);
                            }
                        } catch {
                            showToast(`Link: #/watch/${vid.id}`);
                        }
                    },
                }, [iconSvg('share', { size: 18 }), t('share', {}, locale)]),
            ]),
            commentsOpen ? el('div', { className: 'comments-section' }, [
                ...(vid.comments || []).filter((c) => !blocked.has(c.authorId)).map((c) => {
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
                        videoCommentDrafts.delete(vid.id);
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
            if (typeof window !== 'undefined' && parseHash(window.location.hash).name !== 'watch') {
                for (const st of playbackState.values()) st.playing = false;
            }
        },
    };
}
