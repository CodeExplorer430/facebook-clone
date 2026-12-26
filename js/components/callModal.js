/**
 * Interactive Voice & Video Call Modal.
 * Attempts real navigator.mediaDevices.getUserMedia with seamless automatic fallback
 * to realistic client-side simulation, releasing all media tracks cleanly on close.
 */

import { el, avatarEl } from '../utils/dom.js';
import { iconSvg } from '../utils/icons.js';
import { openModal, closeModal, showToast } from './modals.js';

function formatTimer(sec) {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function openCallModal({ peerName, peerAvatar, video = false }) {
    let elapsed = 0;
    let micMuted = false;
    let camOff = !video;
    let stream = null;
    let timer = null;

    const statusText = el('div', { style: 'font-size:14px;opacity:0.86;' }, 'Connecting...');
    const mediaBadge = el('div', { style: 'font-size:12px;opacity:0.75;' }, video ? 'Requesting camera & mic...' : 'Requesting microphone...');
    const localVideo = el('video', {
        className: 'call-local-video hidden',
        autoplay: true,
        muted: true,
        playsinline: true,
        'aria-label': 'Your camera preview',
    });

    function stopTracks() {
        clearInterval(timer);
        if (stream) {
            for (const track of stream.getTracks()) track.stop();
            stream = null;
        }
    }

    async function initMedia() {
        if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
            mediaBadge.textContent = 'Simulated call mode (no browser media device)';
            return;
        }
        try {
            stream = await navigator.mediaDevices.getUserMedia({ audio: true, video });
            if (video && stream.getVideoTracks().length > 0) {
                localVideo.srcObject = stream;
                localVideo.classList.remove('hidden');
            }
            mediaBadge.textContent = video ? 'Live camera & mic active' : 'Live microphone active';
        } catch {
            mediaBadge.textContent = 'Simulated call mode (camera/mic unavailable or declined)';
        }
    }

    const micBtn = el('button', {
        type: 'button',
        className: 'icon-btn',
        'aria-label': 'Mute microphone',
        onClick: () => {
            micMuted = !micMuted;
            if (stream) {
                for (const t of stream.getAudioTracks()) t.enabled = !micMuted;
            }
            while (micBtn.firstChild) micBtn.removeChild(micBtn.firstChild);
            micBtn.appendChild(iconSvg(micMuted ? 'micOff' : 'mic', { size: 19 }));
            micBtn.classList.toggle('active', micMuted);
        },
    }, iconSvg('mic', { size: 19 }));

    const camBtn = video ? el('button', {
        type: 'button',
        className: 'icon-btn',
        'aria-label': 'Toggle camera',
        onClick: () => {
            camOff = !camOff;
            if (stream) {
                for (const t of stream.getVideoTracks()) t.enabled = !camOff;
            }
            localVideo.classList.toggle('hidden', camOff || !stream);
            while (camBtn.firstChild) camBtn.removeChild(camBtn.firstChild);
            camBtn.appendChild(iconSvg(camOff ? 'cameraOff' : 'videoCall', { size: 19 }));
            camBtn.classList.toggle('active', camOff);
        },
    }, iconSvg('videoCall', { size: 19 })) : null;

    const endBtn = el('button', {
        type: 'button',
        id: 'end-call-btn',
        className: 'btn btn-danger',
        onClick: () => {
            stopTracks();
            closeModal();
            showToast(`Call with ${peerName} ended (${formatTimer(elapsed)}).`);
        },
    }, 'End Call');

    const body = el('div', {}, [
        el('div', { className: 'call-stage' }, [
            avatarEl({ name: peerName, avatar: peerAvatar, online: true }, { size: 'lg', showOnline: true }),
            el('h3', { style: 'font-size:20px;' }, peerName),
            statusText,
            mediaBadge,
            localVideo,
        ]),
        el('div', { className: 'call-controls' }, [micBtn, camBtn, endBtn]),
    ]);

    openModal({
        title: video ? 'Messenger Video Call' : 'Messenger Voice Call',
        body,
        onClose: stopTracks,
    });

    initMedia();
    setTimeout(() => {
        statusText.textContent = 'Connected · 00:00';
        timer = setInterval(() => {
            elapsed += 1;
            statusText.textContent = `Connected · ${formatTimer(elapsed)}`;
        }, 1000);
    }, 550);
}
