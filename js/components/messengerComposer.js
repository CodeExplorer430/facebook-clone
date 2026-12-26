/**
 * Rich Messenger Composer: photo attach, file attach, Emoji picker, Voice Note recorder
 * (real MediaRecorder with graceful simulated fallback), reply quote banner, and custom quick emoji.
 */

import { el } from '../utils/dom.js';
import { iconSvg } from '../utils/icons.js';
import { createEmojiPopover } from './emojiPicker.js';
import { showToast } from './modals.js';

function compressFileToDataUrl(file) {
    return new Promise((resolve, reject) => {
        if (!file?.type?.startsWith('image/')) return reject(new Error('Invalid image'));
        const reader = new FileReader();
        reader.onerror = () => reject(new Error('Read failed'));
        reader.onload = () => {
            const img = new Image();
            img.onerror = () => resolve(String(reader.result || ''));
            img.onload = () => {
                const scale = Math.min(1, 900 / Math.max(img.width || 1, img.height || 1));
                const canvas = document.createElement('canvas');
                canvas.width = Math.max(1, Math.round(img.width * scale));
                canvas.height = Math.max(1, Math.round(img.height * scale));
                canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
                resolve(canvas.toDataURL('image/jpeg', 0.78));
            };
            img.src = String(reader.result || '');
        };
        reader.readAsDataURL(file);
    });
}

export function createMessengerComposer({
    thread,
    replyTarget = null,
    onClearReply = null,
    onSend,
}) {
    const wrap = el('div');
    let recording = false;
    let recSeconds = 0;
    let recTimer = null;
    let mediaRecorder = null;
    let recStream = null;
    let recChunks = [];
    let emojiOpen = false;
    let emojiNode = null;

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
        accept: 'image/jpeg,image/png,image/webp,image/gif',
        className: 'sr-only',
        'aria-label': 'Attach photo to message',
        onChange: async (event) => {
            const file = event.target.files?.[0];
            event.target.value = '';
            if (!file) return;
            try {
                const dataUrl = await compressFileToDataUrl(file);
                onSend({ image: dataUrl, replyToId: replyTarget?.id || null });
            } catch {
                showToast('Could not attach image file.');
            }
        },
    });

    const fileInput = el('input', {
        type: 'file',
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
        placeholder: 'Aa',
        'aria-label': 'Type a message',
    });

    const voiceBtn = el('button', {
        type: 'button',
        className: 'icon-btn icon-btn-sm btn-ghost',
        'aria-label': 'Record voice note',
        title: 'Voice note',
    }, iconSvg('mic', { size: 17 }));

    function stopRecording(sendIt) {
        clearInterval(recTimer);
        const duration = Math.max(1, recSeconds);
        recording = false;
        voiceBtn.classList.remove('active');
        voiceBtn.setAttribute('aria-label', 'Record voice note');
        textInput.placeholder = 'Aa';

        if (mediaRecorder && mediaRecorder.state !== 'inactive') {
            mediaRecorder.onstop = () => {
                let audioUrl = '';
                if (sendIt && recChunks.length) {
                    const blob = new Blob(recChunks, { type: 'audio/webm' });
                    audioUrl = URL.createObjectURL(blob);
                }
                if (recStream) {
                    for (const t of recStream.getTracks()) t.stop();
                    recStream = null;
                }
                if (sendIt) onSend({ voice: { durationSec: duration, audioUrl }, replyToId: replyTarget?.id || null });
            };
            mediaRecorder.stop();
            mediaRecorder = null;
        } else {
            if (recStream) {
                for (const t of recStream.getTracks()) t.stop();
                recStream = null;
            }
            if (sendIt) onSend({ voice: { durationSec: duration, audioUrl: '' }, replyToId: replyTarget?.id || null });
        }
    }

    voiceBtn.addEventListener('click', async () => {
        if (recording) {
            stopRecording(true);
            return;
        }
        recording = true;
        recSeconds = 0;
        recChunks = [];
        voiceBtn.classList.add('active');
        voiceBtn.setAttribute('aria-label', 'Stop and send voice note');
        textInput.placeholder = 'Recording voice note (0:00) — click mic to send...';

        try {
            if (navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined') {
                recStream = await navigator.mediaDevices.getUserMedia({ audio: true });
                mediaRecorder = new MediaRecorder(recStream);
                mediaRecorder.ondataavailable = (e) => { if (e.data.size > 0) recChunks.push(e.data); };
                mediaRecorder.start();
            }
        } catch {
            // Automatic fallback to simulated voice note recording
        }

        recTimer = setInterval(() => {
            recSeconds += 1;
            textInput.placeholder = `Recording voice note (0:${String(recSeconds).padStart(2, '0')}) — click mic to send...`;
        }, 1000);
    });

    const bar = el('form', {
        className: 'messenger-composer-bar',
        onSubmit: (event) => {
            event.preventDefault();
            if (!textInput.value.trim()) return;
            const val = textInput.value;
            textInput.value = '';
            onSend({ text: val, replyToId: replyTarget?.id || null });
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
        textInput,
        el('button', {
            type: 'button',
            className: 'icon-btn icon-btn-sm btn-ghost',
            'aria-label': 'Insert emoji',
            onClick: (event) => {
                event.stopPropagation();
                if (emojiOpen && emojiNode) {
                    emojiNode.remove();
                    emojiNode = null;
                    emojiOpen = false;
                } else {
                    emojiNode = createEmojiPopover((em) => {
                        textInput.value += em;
                        textInput.focus();
                    });
                    bar.appendChild(emojiNode);
                    emojiOpen = true;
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
    return wrap;
}
