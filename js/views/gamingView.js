/**
 * Authentic Meta Facebook Gaming Hub (#/gaming):
 * Search, Game Filter Chips, Featured Live Stream, Live Channels, Tournaments, Clips,
 * Following, and Interactive Live Stream Viewer with Send Stars / Reactions & Live Chat.
 */

import { store } from '../state/store.js';
import { el, clear, avatarEl } from '../utils/dom.js';
import { isIdbMediaRef, resolveMediaUrl, hydrateMediaRef } from '../utils/mediaStore.js';
import { iconSvg } from '../utils/icons.js';
import { t } from '../utils/i18n.js';
import { requestViewRender } from '../utils/renderBus.js';
import { openModal, showToast } from '../components/modals.js';

let gamingTab = 'for_you';
let selectedGame = 'All Games';
let gamingSearch = '';
let lastResetGen = -1;

function drawGameplayCanvas(canvas, stream, frame, thumbImg) {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const { width: w, height: h } = canvas;

    if (thumbImg && thumbImg.complete && thumbImg.naturalWidth > 0) {
        const zoom = 1.04 + Math.sin(frame * 0.05) * 0.03;
        const imgAspect = thumbImg.naturalWidth / thumbImg.naturalHeight;
        const boxAspect = w / h;
        let dw = w * zoom;
        let dh = h * zoom;
        if (imgAspect > boxAspect) dw = dh * imgAspect;
        else dh = dw / imgAspect;
        const panX = Math.sin(frame * 0.03) * 12;
        ctx.drawImage(thumbImg, (w - dw) / 2 + panX, (h - dh) / 2, dw, dh);
    } else {
        const [c1, c2, c3] = stream.palette || ['#0f172a', '#2563eb', '#38bdf8'];
        const grad = ctx.createLinearGradient(0, 0, w, h);
        grad.addColorStop(0, c1);
        grad.addColorStop(0.6, c2);
        grad.addColorStop(1, c3);
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);
    }

    ctx.fillStyle = 'rgba(0,0,0,0.68)';
    ctx.fillRect(14, h - 64, w - 28, 50);
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 16px system-ui, sans-serif';
    ctx.fillText(stream.title.slice(0, 52), 26, h - 41);
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.font = '500 13px system-ui, sans-serif';
    ctx.fillText(`${stream.streamer} · ${stream.game} · ${stream.viewers}`, 26, h - 22);
}

function openStreamModal(streamId) {
    let frame = 0;
    let timer = null;

    const canvas = el('canvas', { className: 'video-canvas', width: '640', height: '360' });
    const chatList = el('div', { className: 'stream-chat-messages' });
    const followBtn = el('button', { type: 'button', className: 'btn btn-primary' });

    function syncStreamUI() {
        const state = store.getState();
        const stream = state.gamingStreams.find((s) => s.id === streamId);
        if (!stream) return;
        followBtn.textContent = stream.following ? 'Following' : 'Follow';
        followBtn.className = `btn ${stream.following ? 'btn-secondary' : 'btn-primary'}`;

        const blocked = new Set(state.blockedUserIds || []);
        const blockedNames = new Set([...blocked].map((id) => state.users[id]?.name).filter(Boolean));
        clear(chatList);
        for (const msg of stream.chat || []) {
            if ((msg.authorId && blocked.has(msg.authorId)) || blockedNames.has(msg.author)) continue;
            chatList.appendChild(el('div', { className: 'stream-chat-msg' }, [
                el('strong', {}, msg.author),
                el('span', {}, msg.text),
            ]));
        }
        chatList.scrollTop = chatList.scrollHeight;
    }

    const initialStream = store.getState().gamingStreams.find((s) => s.id === streamId);
    if (!initialStream) return;

    followBtn.addEventListener('click', () => { store.toggleFollowStreamer(streamId); syncStreamUI(); });

    const chatInput = el('input', { type: 'text', placeholder: 'Say something in live chat...', 'aria-label': 'Send live stream chat message' });
    const chatForm = el('form', {
        className: 'chat-input-bar',
        onSubmit: (event) => {
            event.preventDefault();
            if (!chatInput.value.trim()) return;
            store.sendStreamChat(streamId, chatInput.value);
            chatInput.value = '';
            syncStreamUI();
        },
    }, [
        chatInput,
        el('button', { type: 'submit', className: 'icon-btn icon-btn-sm btn-ghost', 'aria-label': 'Send chat message' }, iconSvg('send', { size: 16, color: 'var(--fb-blue-text)' })),
    ]);

    const body = el('div', { className: 'stream-modal-layout' }, [
        el('div', { style: 'display:flex;flex-direction:column;gap:10px;' }, [
            el('div', { className: 'video-stage', style: 'border-radius:8px;' }, [
                canvas,
                initialStream.isLive ? el('span', { className: 'live-pill' }, 'LIVE') : null,
                el('span', { className: 'viewer-pill' }, initialStream.viewers),
            ]),
            el('div', { style: 'display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;' }, [
                el('div', {}, [
                    el('div', { style: 'font-weight:700;font-size:16px;' }, initialStream.streamer),
                    el('div', { className: 'search-result-meta' }, `${initialStream.game} · ${initialStream.category}`),
                ]),
                el('div', { style: 'display:flex;gap:8px;flex-wrap:wrap;' }, [
                    followBtn,
                    el('button', {
                        type: 'button',
                        className: 'btn btn-secondary',
                        onClick: () => {
                            store.sendStreamChat(streamId, '⭐ Sent 50 Stars!');
                            syncStreamUI();
                            showToast(`Sent 50 Stars to ${initialStream.streamer}!`);
                        },
                    }, [iconSvg('star', { size: 15, color: '#f7b928' }), 'Send Stars']),
                    el('button', { type: 'button', className: 'btn btn-secondary', onClick: () => showToast(`Shared ${initialStream.streamer}'s stream link.`) }, 'Share'),
                ]),
            ]),
        ]),
        el('aside', { className: 'stream-chat-panel', 'aria-label': 'Live stream chat' }, [
            el('div', { style: 'padding:10px;font-weight:700;border-bottom:1px solid var(--border-subtle);font-size:14px;' }, 'Live Chat'),
            chatList,
            chatForm,
        ]),
    ]);

    const thumbImg = new Image();
    thumbImg.onload = () => drawGameplayCanvas(canvas, initialStream, frame, thumbImg);
    if (initialStream.thumbnail) {
        if (isIdbMediaRef(initialStream.thumbnail)) {
            const cachedThumb = resolveMediaUrl(initialStream.thumbnail);
            if (cachedThumb) thumbImg.src = cachedThumb;
            else hydrateMediaRef(initialStream.thumbnail).then((u) => { if (u) thumbImg.src = u; });
        } else {
            thumbImg.src = initialStream.thumbnail;
        }
    }

    syncStreamUI();
    drawGameplayCanvas(canvas, initialStream, 0, thumbImg);
    if (!store.getState().settings?.reducedMotion) {
        timer = setInterval(() => {
            frame += 1;
            drawGameplayCanvas(canvas, initialStream, frame, thumbImg);
        }, 120);
    }

    openModal({ title: initialStream.title, body, wide: true, onClose: () => { if (timer) clearInterval(timer); } });
}

export function renderGamingView() {
    const gen = store.getResetGeneration();
    if (gen !== lastResetGen) {
        lastResetGen = gen;
        gamingTab = 'for_you';
        selectedGame = 'All Games';
        gamingSearch = '';
    }
    const state = store.getState();
    const locale = state.locale || 'en';
    const showActive = state.settings?.showActiveStatus !== false;
    const blocked = new Set(state.blockedUserIds || []);
    const streams = (state.gamingStreams || []).filter((s) => !blocked.has(s.hostUserId));
    const games = ['All Games', ...Array.from(new Set(streams.map((s) => s.game)))];
    if (!games.includes(selectedGame)) selectedGame = 'All Games';
    const q = gamingSearch.trim().toLowerCase();

    const filtered = streams.filter((item) => {
        if (gamingTab === 'live' && !item.isLive) return false;
        if (gamingTab === 'tournaments' && item.category !== 'Tournament') return false;
        if (gamingTab === 'clips' && item.category !== 'Clip') return false;
        if (gamingTab === 'following' && !item.following) return false;
        if (selectedGame !== 'All Games' && item.game !== selectedGame) return false;
        if (q && !(item.title.toLowerCase().includes(q) || item.game.toLowerCase().includes(q) || item.streamer.toLowerCase().includes(q))) return false;
        return true;
    });

    const featured = streams.find((s) => s.isLive) || streams[0];

    const sidebar = el('aside', { className: 'view-sidebar', 'aria-label': 'Gaming sections' }, [
        el('h1', { style: 'font-size:24px;margin-bottom:12px;padding:0 8px;' }, t('gamingTitle', {}, locale)),
        el('input', {
            type: 'search',
            className: 'field-input',
            style: 'margin-bottom:10px;border-radius:999px;padding:7px 12px;font-size:13.5px;',
            placeholder: 'Search games or streamers...',
            value: gamingSearch,
            'data-focus-key': 'gaming-search',
            'aria-label': 'Search Gaming',
            onInput: (e) => { gamingSearch = e.target.value; requestViewRender(); },
        }),
        ...[
            { id: 'for_you', label: t('forYou', {}, locale) },
            { id: 'live', label: t('liveStreams', {}, locale) },
            { id: 'tournaments', label: t('tournaments', {}, locale) },
            { id: 'clips', label: t('topClips', {}, locale) },
            { id: 'following', label: `${t('following', {}, locale)} (${streams.filter((s) => s.following).length})` },
        ].map((tab) => el('button', {
            type: 'button',
            className: `side-item${gamingTab === tab.id ? ' active' : ''}`,
            onClick: () => { gamingTab = tab.id; requestViewRender(); },
        }, [el('span', { className: 'side-icon-circle' }, iconSvg('gaming', { size: 18 })), el('span', {}, tab.label)])),
    ]);

    const content = el('div', { className: 'view-content' }, [
        featured && gamingTab === 'for_you' && selectedGame === 'All Games' && !q ? el('section', { className: 'gaming-featured-card' }, [
            el('div', { className: 'gaming-featured-media' }, [
                el('img', { src: featured.thumbnail, alt: featured.title, decoding: 'async' }),
                featured.isLive ? el('span', { className: 'live-pill' }, 'LIVE') : null,
                el('span', { className: 'viewer-pill' }, featured.viewers),
            ]),
            el('div', { className: 'gaming-featured-info' }, [
                el('span', { className: 'game-tag', style: 'align-self:flex-start;' }, featured.game),
                el('h2', { style: 'font-size:22px;line-height:1.25;' }, featured.title),
                el('p', { style: 'font-size:14px;opacity:0.86;' }, `${featured.streamer} · ${featured.description}`),
                el('div', { style: 'display:flex;gap:8px;margin-top:4px;flex-wrap:wrap;' }, [
                    el('button', { type: 'button', id: 'watch-featured-stream-btn', className: 'btn btn-primary', onClick: () => openStreamModal(featured.id) }, [iconSvg('play', { size: 15, color: '#fff' }), featured.isLive ? t('watchLive', {}, locale) : 'Watch Now']),
                    el('button', { type: 'button', className: 'btn btn-secondary', onClick: () => store.toggleFollowStreamer(featured.id) }, featured.following ? t('following', {}, locale) : t('follow', {}, locale)),
                ]),
            ]),
        ]) : null,
        el('div', { className: 'feed-filter-pills', style: 'margin-bottom:14px;' }, games.map((g) => el('button', {
            type: 'button',
            className: `pill${selectedGame === g ? ' active' : ''}`,
            'aria-pressed': String(selectedGame === g),
            onClick: () => { selectedGame = g; requestViewRender(); },
        }, g))),
        el('h2', { style: 'font-size:20px;margin-bottom:14px;' }, selectedGame === 'All Games' ? 'Suggested Live Streams & Clips' : selectedGame),
        filtered.length
            ? el('div', { className: 'gaming-stream-grid' }, filtered.map((stream) => {
                const host = state.users[stream.hostUserId] || { name: stream.streamer, avatar: stream.thumbnail };
                return el('article', { className: 'card listing-card' }, [
                    el('button', { type: 'button', className: 'stream-thumb-wrap', 'aria-label': `Watch ${stream.title}`, onClick: () => openStreamModal(stream.id) }, [
                        el('img', { src: stream.thumbnail, alt: stream.title, loading: 'lazy', decoding: 'async' }),
                        stream.isLive ? el('span', { className: 'live-pill' }, 'LIVE') : null,
                        el('span', { className: 'viewer-pill' }, stream.viewers),
                    ]),
                    el('div', { className: 'listing-card-body', style: 'display:flex;flex-direction:column;gap:8px;flex:1;' }, [
                        el('div', { className: 'post-author-row' }, [
                            avatarEl(host, { size: 'sm', showOnline: showActive && stream.isLive }),
                            el('div', { style: 'min-width:0;' }, [
                                el('div', { style: 'font-weight:700;font-size:14px;' }, stream.title),
                                el('div', { className: 'search-result-meta' }, `${stream.streamer} · ${stream.game}`),
                            ]),
                        ]),
                        el('div', { style: 'display:flex;gap:8px;margin-top:auto;' }, [
                            el('button', { type: 'button', className: 'btn btn-primary', style: 'flex:1;', onClick: () => openStreamModal(stream.id) }, stream.isLive ? 'Watch' : 'Play Clip'),
                            el('button', { type: 'button', className: 'btn btn-secondary', onClick: () => store.toggleFollowStreamer(stream.id) }, stream.following ? 'Following' : 'Follow'),
                        ]),
                    ]),
                ]);
            }))
            : el('div', { className: 'card empty-state' }, 'No streams match this filter.'),
    ]);

    return el('div', { className: 'two-col-layout' }, [sidebar, content]);
}
