/**
 * Messenger conversation message rows: date dividers, per-message timestamps,
 * 6-emoji reaction picker, single-instance voice playback, accessible photo buttons,
 * Forward / Edit / Unsend / Reply actions.
 */

import { store } from '../state/store.js';
import { getThreadPeerId } from '../state/messengerActions.js';
import { el, avatarEl, formatRelativeTime, formatDuration, isSafeImageUrl, isSafeAudioUrl } from '../utils/dom.js';
import { hydrateMediaRef } from '../utils/mediaStore.js';
import { renderRichText } from '../utils/richText.js';
import { iconSvg } from '../utils/icons.js';
import { openModal, closeModal, openLightbox, showToast } from './modals.js';

const MSG_REACTIONS = ['❤️', '😂', '😮', '😢', '😠', '👍'];
let activeAudio = null;
let activeAudioMsgId = null;
let activeAudioPill = null;
let playbackGen = 0;

export function stopActiveVoicePlayback() {
    playbackGen += 1;
    if (activeAudioPill) {
        activeAudioPill.setAttribute('aria-pressed', 'false');
        activeAudioPill = null;
    }
    if (activeAudio) {
        activeAudio.pause();
        activeAudio = null;
        activeAudioMsgId = null;
    }
}

function formatDayLabel(ts) {
    const d = new Date(ts || Date.now());
    const today = new Date();
    if (d.toDateString() === today.toDateString()) return 'Today';
    const yest = new Date(today.getTime() - 86_400_000);
    if (d.toDateString() === yest.toDateString()) return 'Yesterday';
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function formatClock(ts) {
    return new Date(ts || Date.now()).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
}

function openForwardModal(fromThreadId, messageId, resolveThreadDisplay) {
    const state = store.getState();
    const blocked = new Set(state.blockedUserIds || []);
    const threads = Object.values(state.threads).filter((th) => {
        if (th.id === fromThreadId || th.archived) return false;
        if (!(th.participants || [th.userId]).includes(state.currentUserId)) return false;
        if (!th.isGroup && blocked.has(getThreadPeerId(th, state.currentUserId))) return false;
        return true;
    });
    const body = threads.length
        ? el('div', { style: 'display:flex;flex-direction:column;gap:8px;' }, threads.map((th) => {
            const peer = resolveThreadDisplay(th, state);
            return el('button', {
                type: 'button',
                className: 'popover-item',
                onClick: () => {
                    closeModal();
                    const res = store.forwardMessage(fromThreadId, messageId, th.id);
                    showToast(res.ok ? `Forwarded to ${peer.name}.` : 'Could not forward this message.');
                },
            }, [
                avatarEl(peer, { size: 'sm' }),
                el('span', { className: 'popover-item-title' }, peer.name),
            ]);
        }))
        : el('p', { className: 'empty-state', style: 'padding:16px;' }, 'No other conversations available to forward to.');
    openModal({ title: 'Forward Message', body });
}

function openEditMsgModal(threadId, msg) {
    const errBox = el('div', { className: 'login-error-box hidden', role: 'alert' });
    const input = el('input', { type: 'text', className: 'field-input', value: msg.text, 'aria-label': 'Edit message text' });
    const form = el('form', {
        className: 'login-form',
        onSubmit: (e) => {
            e.preventDefault();
            const nextVal = input.value.trim();
            if (!nextVal) {
                errBox.textContent = 'Message text cannot be empty.';
                errBox.classList.remove('hidden');
                return;
            }
            closeModal();
            store.editMessage(threadId, msg.id, nextVal);
            showToast('Message edited.');
        },
    }, [errBox, input, el('button', { type: 'submit', className: 'btn btn-primary btn-block' }, 'Save Edit')]);
    openModal({ title: 'Edit Message', body: form });
    input.focus();
}

function renderOfferCard(threadId, msg, currentUserId) {
    const o = msg.offer;
    if (!o) return null;
    const statusLabels = {
        pending: 'Pending Offer',
        countered: 'Counter Offer',
        accepted: 'Accepted · Sold',
        declined: 'Declined',
    };
    const canRespond = (o.status === 'pending' || o.status === 'countered') && o.proposedBy !== currentUserId;
    const counterInput = canRespond ? el('input', {
        type: 'number',
        min: '1',
        max: '999999',
        dataset: { focusKey: `offer-counter-${msg.id}` },
        className: 'field-input',
        style: 'width:92px;padding:4px 8px;font-size:12.5px;',
        value: String(Math.max(1, Math.round((o.amount + o.askPrice) / 2))),
        'aria-label': `Counter offer amount for ${o.title}`,
    }) : null;
    const counterForm = canRespond ? el('form', {
        className: 'msg-offer-counter-form hidden',
        onSubmit: (e) => {
            e.preventDefault();
            const res = store.respondToOffer(threadId, msg.id, 'counter', Number(counterInput.value));
            if (!res.ok) { showToast(res.error || 'Invalid counter offer.'); return; }
            showToast(`Sent counter offer of $${Math.round(Number(counterInput.value))}.`);
        },
    }, [
        counterInput,
        el('button', { type: 'submit', className: 'btn btn-primary', style: 'min-height:28px;padding:0 10px;font-size:12px;' }, 'Send'),
    ]) : null;

    return el('div', { className: 'msg-offer-card', dataset: { offerStatus: o.status } }, [
        el('a', { href: o.listingId ? `#/marketplace/${encodeURIComponent(o.listingId)}` : '#/marketplace', className: 'msg-offer-header' }, [
            o.image && isSafeImageUrl(o.image)
                ? el('img', { src: o.image, alt: o.title, className: 'msg-offer-thumb', loading: 'lazy', decoding: 'async' })
                : null,
            el('div', { style: 'min-width:0;flex:1;' }, [
                el('div', { className: 'msg-offer-kicker' }, 'Marketplace Offer'),
                el('div', { className: 'msg-offer-title' }, o.title),
                el('div', { className: 'msg-offer-prices' }, [
                    el('strong', {}, `$${o.amount}`),
                    o.askPrice ? el('span', { className: 'msg-offer-ask' }, `Listed $${o.askPrice}`) : null,
                ]),
            ]),
        ]),
        el('div', { className: 'msg-offer-footer' }, [
            el('span', { className: `msg-offer-status status-${o.status}` }, statusLabels[o.status] || 'Pending Offer'),
            canRespond ? el('div', { className: 'msg-offer-actions' }, [
                el('button', {
                    type: 'button',
                    className: 'btn btn-primary',
                    style: 'min-height:28px;padding:0 10px;font-size:12px;',
                    onClick: () => {
                        const res = store.respondToOffer(threadId, msg.id, 'accept');
                        showToast(res.ok ? `Offer accepted ($${o.amount})!` : (res.error || 'Could not accept offer.'));
                    },
                }, 'Accept'),
                el('button', {
                    type: 'button',
                    className: 'btn btn-secondary',
                    style: 'min-height:28px;padding:0 10px;font-size:12px;',
                    'aria-expanded': 'false',
                    onClick: (ev) => {
                        counterForm.classList.toggle('hidden');
                        const open = !counterForm.classList.contains('hidden');
                        ev.currentTarget.setAttribute('aria-expanded', String(open));
                        if (open) counterInput.focus();
                    },
                }, 'Counter'),
                el('button', {
                    type: 'button',
                    className: 'btn btn-ghost',
                    style: 'min-height:28px;padding:0 8px;font-size:12px;',
                    onClick: () => {
                        const res = store.respondToOffer(threadId, msg.id, 'decline');
                        showToast(res.ok ? 'Offer declined.' : (res.error || 'Could not decline offer.'));
                    },
                }, 'Decline'),
            ]) : null,
        ]),
        counterForm,
    ]);
}

export function renderMessageList({ thread, peer, state, searchQ, onReply, resolveThreadDisplay }) {
    const nodes = [];
    let lastDay = '';

    for (const msg of thread.messages) {
        const day = formatDayLabel(msg.createdAt);
        if (day !== lastDay) {
            lastDay = day;
            nodes.push(el('div', { className: 'msg-day-divider' }, day));
        }

        const isOut = msg.from === state.currentUserId;
        const sender = state.users[msg.from] || peer;
        const quoted = msg.replyToId ? thread.messages.find((m) => m.id === msg.replyToId) : null;
        const matchesSearch = Boolean(searchQ && msg.text && msg.text.toLowerCase().includes(searchQ));
        const reactList = Object.values(msg.reactions || {});

        const contentNodes = [];
        if (quoted && !msg.unsent) {
            contentNodes.push(el('div', { className: 'msg-quote-ref' }, `↩ ${quoted.unsent ? 'Unsent message' : (quoted.text || 'Attachment')}`));
        }
        if (msg.unsent) {
            contentNodes.push(el('div', { className: 'msg-bubble unsent' }, isOut ? 'You unsent a message' : `${sender.name.split(' ')[0]} unsent a message`));
        } else {
            if (msg.image && isSafeImageUrl(msg.image)) {
                contentNodes.push(el('button', {
                    type: 'button',
                    className: 'media-thumb-btn',
                    'aria-label': 'View chat photo full screen',
                    onClick: () => openLightbox(msg.image, msg.text || 'Chat photo'),
                }, el('img', { src: msg.image, alt: 'Chat attachment', className: 'msg-photo-img', loading: 'lazy', decoding: 'async' })));
            }
            if (msg.file) {
                contentNodes.push(el('div', { className: 'msg-file-card' }, [
                    iconSvg('paperclip', { size: 15 }),
                    el('span', {}, `${msg.file.name} (${msg.file.size})`),
                ]));
            }
            if (msg.voice) {
                const dur = Number.isFinite(Number(msg.voice.durationSec)) ? Math.max(1, Math.round(Number(msg.voice.durationSec))) : 1;
                const voicePill = el('button', {
                    type: 'button',
                    className: 'msg-voice-pill',
                    'aria-pressed': String(activeAudioMsgId === msg.id),
                    onClick: async () => {
                        if (activeAudio && activeAudioMsgId === msg.id) {
                            stopActiveVoicePlayback();
                            voicePill.setAttribute('aria-pressed', 'false');
                            showToast('Voice note paused.');
                            return;
                        }
                        stopActiveVoicePlayback();
                        const myGen = playbackGen;
                        const rawUrl = msg.voice.audioUrl && isSafeAudioUrl(msg.voice.audioUrl) ? msg.voice.audioUrl : '';
                        const playableUrl = rawUrl ? await hydrateMediaRef(rawUrl) : '';
                        if (myGen !== playbackGen) return;
                        if (playableUrl) {
                            const audio = new Audio(playableUrl);
                            activeAudio = audio;
                            activeAudioMsgId = msg.id;
                            activeAudioPill = voicePill;
                            voicePill.setAttribute('aria-pressed', 'true');
                            const clearPlaying = () => {
                                if (activeAudio === audio) { activeAudio = null; activeAudioMsgId = null; activeAudioPill = null; }
                                voicePill.setAttribute('aria-pressed', 'false');
                            };
                            audio.onended = clearPlaying;
                            audio.onerror = () => { clearPlaying(); showToast('Could not play this voice note.'); };
                            audio.play().catch(() => { clearPlaying(); showToast('Audio playback blocked by browser.'); });
                        } else {
                            showToast(`Playing voice note (${formatDuration(dur)}).`);
                        }
                    },
                }, [iconSvg('play', { size: 14, color: '#fff' }), `Voice note · ${formatDuration(dur)}`]);
                contentNodes.push(voicePill);
            }
            if (msg.offer) {
                contentNodes.push(renderOfferCard(thread.id, msg, state.currentUserId));
            }
            if (msg.text) {
                contentNodes.push(el('div', { className: `msg-bubble${matchesSearch ? ' highlight-match' : ''}`, title: formatRelativeTime(msg.createdAt) }, [
                    renderRichText(msg.text, state.users, { onColoredBg: isOut }),
                    msg.edited ? el('span', { className: 'msg-edited-tag' }, '(edited)') : null,
                ]));
            }
        }
        if (reactList.length && !msg.unsent) {
            contentNodes.push(el('span', { className: 'msg-reactions-strip' }, reactList.join(' ')));
        }
        contentNodes.push(el('span', { className: 'msg-time-caption' }, formatClock(msg.createdAt)));

        const hoverActions = !msg.unsent ? el('div', { className: 'msg-hover-actions' }, [
            el('div', { className: 'msg-react-mini', role: 'group', 'aria-label': 'React to message' }, MSG_REACTIONS.slice(0, 4).map((em) =>
                el('button', {
                    type: 'button',
                    className: 'icon-btn icon-btn-sm btn-ghost',
                    style: 'width:26px;height:26px;font-size:13px;',
                    'aria-label': `React ${em} to message`,
                    onClick: () => store.reactToMessage(thread.id, msg.id, em),
                }, em)
            )),
            el('button', {
                type: 'button',
                className: 'icon-btn icon-btn-sm btn-ghost',
                'aria-label': 'Reply to message',
                onClick: () => onReply(msg),
            }, iconSvg('reply', { size: 14 })),
            el('button', {
                type: 'button',
                className: 'icon-btn icon-btn-sm btn-ghost',
                'aria-label': 'Forward message',
                onClick: () => openForwardModal(thread.id, msg.id, resolveThreadDisplay),
            }, iconSvg('forward', { size: 14 })),
            isOut && msg.text ? el('button', {
                type: 'button',
                className: 'icon-btn icon-btn-sm btn-ghost',
                'aria-label': 'Edit message',
                onClick: () => openEditMsgModal(thread.id, msg),
            }, iconSvg('edit', { size: 14 })) : null,
            isOut ? el('button', {
                type: 'button',
                className: 'icon-btn icon-btn-sm btn-ghost',
                'aria-label': 'Unsend message',
                onClick: () => { store.unsendMessage(thread.id, msg.id); showToast('Message unsent.'); },
            }, iconSvg('trash', { size: 14 })) : null,
        ]) : null;

        nodes.push(el('div', { className: `msg-row${isOut ? ' outgoing' : ''}`, dataset: { msgId: msg.id } }, [
            !isOut ? avatarEl(sender, { size: 'xs' }) : null,
            el('div', { className: 'msg-col' }, [
                thread.isGroup && !isOut ? el('span', { className: 'msg-sender-label' }, sender.name) : null,
                ...contentNodes,
            ]),
            hoverActions,
        ]));
    }

    return nodes;
}
