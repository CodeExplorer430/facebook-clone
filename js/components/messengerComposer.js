/**
 * Rich Messenger Composer: photo attach, file attach, Emoji picker (with outside-click/Escape),
 * Voice Note recorder (real MediaRecorder persisted as base64 data:audio or simulated fallback),
 * reply quote banner, custom quick emoji, and leak-proof cleanup hook.
 */

import { store } from '../state/store.js';
import { el, formatDuration } from '../utils/dom.js';
import { findByFocusKey } from '../utils/renderBus.js';
import { storeMediaBlob, deleteMediaRef } from '../utils/mediaStore.js';
import { iconSvg } from '../utils/icons.js';
import { createEmojiPopover } from './emojiPicker.js';
import { compressImageFile } from './imageUploader.js';
import { showToast } from './modals.js';

const draftTextByThread = new Map();
let lastResetGen = -1;

async function persistVoiceBlob(blob) {
    if (!blob || blob.size === 0) return '';
    if (blob.size > 4 * 1024 * 1024) {
        showToast('Voice note exceeded 4 MB limit; sending duration marker only.');
        return '';
    }
    return storeMediaBlob(blob, 'voice');
}

export function createMessengerComposer({
    thread,
    replyTarget = null,
    onClearReply = null,
    onSend,
}) {
    const gen = store.getResetGeneration();
    if (gen !== lastResetGen) {
        lastResetGen = gen;
        draftTextByThread.clear();
    }
    const wrap = el('div');
    let disposed = false;
    let recording = false;
    let recSessionId = 0;
    let recSeconds = 0;
    let recTimer = null;
    let mediaRecorder = null;
    let recStream = null;
    let recChunks = [];
    let emojiNode = null;
    let emojiBtnRef = null;

    function closeEmoji({ restoreFocus = false } = {}) {
        if (emojiNode) {
            emojiNode.remove();
            emojiNode = null;
        }
        emojiBtnRef?.setAttribute('aria-expanded', 'false');
        if (restoreFocus) emojiBtnRef?.focus();
    }

    function onDocClick(event) {
        if (emojiNode && !emojiNode.contains(event.target) && !emojiBtnRef?.contains(event.target)) closeEmoji();
    }

    function onDocKey(event) {
        if (
            event.key === 'Escape'
            && emojiNode
            && !document.querySelector('#modal-root [aria-modal="true"]')
            && !document.querySelector('#popover-root .popover-panel')
        ) {
            event.stopImmediatePropagation();
            closeEmoji({ restoreFocus: true });
        }
    }

    document.addEventListener('click', onDocClick, true);
    document.addEventListener('keydown', onDocKey, true);

    if (replyTarget) {
        wrap.appendChild(el('div', { className: 'messenger-reply-banner' }, [
            el('span', {}, `Replying to: "${(replyTarget.text || 'Attachment').slice(0, 60)}"`),
            el('button', {
                type: 'button',
                className: 'icon-btn icon-btn-sm btn-ghost',
                'aria-label': 'Cancel reply',
                onClick: () => onClearReply?.(),
            }, iconSvg('close', { size: 14 })),
        ]));
    }

    const photoInput = el('input', {
        type: 'file',
        tabindex: '-1',
        accept: 'image/jpeg,image/png,image/webp,image/gif',
        className: 'sr-only',
        'aria-label': 'Attach photo to message',
        onChange: async (event) => {
            const file = event.target.files?.[0];
            event.target.value = '';
            if (!file) return;
            try {
                const mediaRef = await compressImageFile(file);
                if (disposed) {
                    deleteMediaRef(mediaRef).catch(() => {});
                    return;
                }
                if (onSend({ image: mediaRef, replyToId: replyTarget?.id || null }) === false) {
                    deleteMediaRef(mediaRef).catch(() => {});
                }
            } catch (err) {
                if (!disposed) showToast(err.message || 'Could not attach image file.');
            }
        },
    });

    const fileInput = el('input', {
        type: 'file',
        tabindex: '-1',
        className: 'sr-only',
        'aria-label': 'Attach file to message',
        onChange: (event) => {
            const file = event.target.files?.[0];
            event.target.value = '';
            if (!file) return;
            const kb = Math.max(1, Math.round(file.size / 1024));
            onSend({ file: { name: file.name, size: `${kb} KB` }, replyToId: replyTarget?.id || null });
        },
    });

    const textInput = el('input', {
        type: 'text',
        dataset: { focusKey: `msg-composer-${thread.id}` },
        value: draftTextByThread.get(thread.id) || '',
        placeholder: 'Aa',
        'aria-label': 'Type a message',
        onInput: (e) => draftTextByThread.set(thread.id, e.target.value),
    });

    const voiceBtn = el('button', {
        type: 'button',
        className: 'icon-btn icon-btn-sm btn-ghost',
        'aria-label': 'Record voice note',
        'aria-pressed': 'false',
        title: 'Voice note',
    }, iconSvg('mic', { size: 17 }));

    const cancelVoiceBtn = el('button', {
        type: 'button',
        className: 'icon-btn icon-btn-sm btn-ghost hidden',
        'aria-label': 'Cancel voice note recording',
        title: 'Cancel recording',
        onClick: () => stopRecording(false),
    }, iconSvg('close', { size: 15 }));

    function releaseStream(targetStream = recStream) {
        if (targetStream) {
            for (const t of targetStream.getTracks()) t.stop();
            if (targetStream === recStream) recStream = null;
        }
    }

    function stopRecording(sendIt) {
        recSessionId += 1;
        clearInterval(recTimer);
        recTimer = null;
        const duration = Math.max(1, recSeconds);
        recording = false;
        voiceBtn.classList.remove('active');
        voiceBtn.setAttribute('aria-label', 'Record voice note');
        voiceBtn.setAttribute('aria-pressed', 'false');
        cancelVoiceBtn.classList.add('hidden');
        textInput.placeholder = 'Aa';

        if (mediaRecorder && mediaRecorder.state !== 'inactive') {
            const rec = mediaRecorder;
            const sessionStream = recStream;
            const sessionChunks = recChunks;
            mediaRecorder = null;
            recStream = null;
            recChunks = [];
            rec.onstop = async () => {
                let audioUrl = '';
                if (sendIt && !disposed && sessionChunks.length) {
                    const mime = rec.mimeType || 'audio/webm';
                    const blob = new Blob(sessionChunks, { type: mime });
                    audioUrl = await persistVoiceBlob(blob);
                }
                releaseStream(sessionStream);
                if (sendIt && !disposed) {
                    if (onSend({ voice: { durationSec: duration, audioUrl }, replyToId: replyTarget?.id || null }) === false && audioUrl) {
                        deleteMediaRef(audioUrl).catch(() => {});
                    }
                } else if (audioUrl) {
                    deleteMediaRef(audioUrl).catch(() => {});
                }
            };
            try { rec.stop(); } catch { releaseStream(sessionStream); }
        } else {
            mediaRecorder = null;
            releaseStream();
            if (sendIt && !disposed) {
                onSend({ voice: { durationSec: duration, audioUrl: '' }, replyToId: replyTarget?.id || null });
            }
        }
    }

    voiceBtn.addEventListener('click', async () => {
        if (recording) {
            stopRecording(true);
            return;
        }
        const mySession = ++recSessionId;
        recording = true;
        recSeconds = 0;
        recChunks = [];
        voiceBtn.classList.add('active');
        voiceBtn.setAttribute('aria-label', 'Stop and send voice note');
        voiceBtn.setAttribute('aria-pressed', 'true');
        cancelVoiceBtn.classList.remove('hidden');
        textInput.placeholder = 'Recording voice note (0:00) — click mic to send...';

        recTimer = setInterval(() => {
            recSeconds += 1;
            textInput.placeholder = `Recording voice note (${formatDuration(recSeconds)}) — click mic to send...`;
        }, 1000);

        try {
            if (navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined') {
                const acquired = await navigator.mediaDevices.getUserMedia({ audio: true });
                if (disposed || !recording || mySession !== recSessionId) {
                    for (const t of acquired.getTracks()) t.stop();
                    return;
                }
                recStream = acquired;
                const localChunks = recChunks;
                mediaRecorder = new MediaRecorder(recStream);
                mediaRecorder.ondataavailable = (e) => { if (e.data.size > 0) localChunks.push(e.data); };
                mediaRecorder.start();
            }
        } catch {
            if (mySession === recSessionId) {
                mediaRecorder = null;
                releaseStream();
            }
        }
    });

    const bar = el('form', {
        className: 'messenger-composer-bar',
        onSubmit: (event) => {
            event.preventDefault();
            if (!textInput.value.trim()) return;
            const val = textInput.value;
            draftTextByThread.delete(thread.id);
            textInput.value = '';
            if (onSend({ text: val, replyToId: replyTarget?.id || null }) === false) {
                draftTextByThread.set(thread.id, val);
                const liveInput = findByFocusKey(`msg-composer-${thread.id}`);
                if (liveInput) liveInput.value = val;
            }
        },
    }, [
        photoInput,
        fileInput,
        el('button', {
            type: 'button',
            className: 'icon-btn icon-btn-sm btn-ghost',
            'aria-label': 'Attach photo',
            onClick: () => photoInput.click(),
        }, iconSvg('photo', { size: 17, color: 'var(--chat-accent)' })),
        el('button', {
            type: 'button',
            className: 'icon-btn icon-btn-sm btn-ghost',
            'aria-label': 'Attach file',
            onClick: () => fileInput.click(),
        }, iconSvg('paperclip', { size: 17, color: 'var(--chat-accent)' })),
        voiceBtn,
        cancelVoiceBtn,
        textInput,
        el('button', {
            type: 'button',
            className: 'icon-btn icon-btn-sm btn-ghost',
            'aria-label': 'Insert emoji',
            'aria-expanded': 'false',
            onClick: (event) => {
                event.stopPropagation();
                emojiBtnRef = event.currentTarget;
                if (emojiNode) {
                    closeEmoji();
                } else {
                    emojiNode = createEmojiPopover((em) => {
                        const start = textInput.selectionStart ?? textInput.value.length;
                        const end = textInput.selectionEnd ?? textInput.value.length;
                        textInput.value = `${textInput.value.slice(0, start)}${em}${textInput.value.slice(end)}`;
                        draftTextByThread.set(thread.id, textInput.value);
                        textInput.focus();
                        const caret = start + em.length;
                        textInput.setSelectionRange?.(caret, caret);
                    });
                    bar.appendChild(emojiNode);
                    emojiBtnRef.setAttribute('aria-expanded', 'true');
                }
            },
        }, iconSvg('smile', { size: 17, color: 'var(--chat-accent)' })),
        el('button', {
            type: 'button',
            className: 'icon-btn icon-btn-sm btn-ghost',
            'aria-label': `Send ${thread.quickEmoji || '👍'}`,
            onClick: () => onSend({ text: thread.quickEmoji || '👍', replyToId: replyTarget?.id || null }),
        }, thread.quickEmoji || '👍'),
        el('button', {
            type: 'submit',
            className: 'icon-btn icon-btn-sm btn-ghost',
            'aria-label': 'Send message',
        }, iconSvg('send', { size: 17, color: 'var(--chat-accent)' })),
    ]);

    wrap.appendChild(bar);

    return {
        node: wrap,
        cleanup: () => {
            disposed = true;
            closeEmoji();
            document.removeEventListener('click', onDocClick, true);
            document.removeEventListener('keydown', onDocKey, true);
            if (recording) stopRecording(false);
            else {
                clearInterval(recTimer);
                releaseStream();
            }
        },
    };
}
