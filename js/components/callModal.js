/**
 * Interactive Voice & Video Call Modal.
 * Attempts real navigator.mediaDevices.getUserMedia with seamless automatic fallback
 * to client-side simulation, guarding async races and releasing all tracks & timers on close.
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
    let closed = false;
    let stream = null;
    let connectTimer = null;
    let tickTimer = null;

    const statusText = el('div', { style: 'font-size:14px;opacity:0.86;' }, 'Connecting...');
    const mediaBadge = el('div', { style: 'font-size:12px;opacity:0.75;' }, video ? 'Requesting camera & mic...' : 'Requesting microphone...');
    const localVideo = el('video', {
        className: 'call-local-video hidden',
        autoplay: true,
        muted: true,
        playsinline: true,
        'aria-label': 'Your camera preview',
    });
    localVideo.muted = true;

    function stopTracks() {
        closed = true;
        clearTimeout(connectTimer);
        clearInterval(tickTimer);
        connectTimer = null;
        tickTimer = null;
        if (stream) {
            for (const track of stream.getTracks()) track.stop();
            stream = null;
        }
        localVideo.srcObject = null;
    }

    async function initMedia() {
        if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
            mediaBadge.textContent = 'Simulated call mode (no browser media device)';
            return;
        }
        try {
            const acquired = await navigator.mediaDevices.getUserMedia({ audio: true, video });
            if (closed) {
                for (const track of acquired.getTracks()) track.stop();
                return;
            }
            stream = acquired;
            for (const t of stream.getAudioTracks()) t.enabled = !micMuted;
            for (const t of stream.getVideoTracks()) t.enabled = !camOff;
            if (video && stream.getVideoTracks().length > 0) {
                localVideo.srcObject = stream;
                localVideo.classList.toggle('hidden', camOff);
            }
            mediaBadge.textContent = video ? 'Live camera & mic active' : 'Live microphone active';
        } catch {
            if (!closed) {
                mediaBadge.textContent = 'Simulated call mode (camera/mic unavailable or declined)';
            }
        }
    }

    const micBtn = el('button', {
        type: 'button',
        className: 'icon-btn',
        'aria-label': 'Mute microphone',
        'aria-pressed': 'false',
        onClick: () => {
            micMuted = !micMuted;
            if (stream) {
                for (const t of stream.getAudioTracks()) t.enabled = !micMuted;
            }
            while (micBtn.firstChild) micBtn.removeChild(micBtn.firstChild);
            micBtn.appendChild(iconSvg(micMuted ? 'micOff' : 'mic', { size: 19 }));
            micBtn.classList.toggle('active', micMuted);
            micBtn.setAttribute('aria-pressed', String(micMuted));
            micBtn.setAttribute('aria-label', micMuted ? 'Unmute microphone' : 'Mute microphone');
        },
    }, iconSvg('mic', { size: 19 }));

    const camBtn = video ? el('button', {
        type: 'button',
        className: 'icon-btn',
        'aria-label': 'Turn camera off',
        'aria-pressed': 'false',
        onClick: () => {
            camOff = !camOff;
            if (stream) {
                for (const t of stream.getVideoTracks()) t.enabled = !camOff;
            }
            localVideo.classList.toggle('hidden', camOff || !stream);
            while (camBtn.firstChild) camBtn.removeChild(camBtn.firstChild);
            camBtn.appendChild(iconSvg(camOff ? 'cameraOff' : 'videoCall', { size: 19 }));
            camBtn.classList.toggle('active', camOff);
            camBtn.setAttribute('aria-pressed', String(camOff));
            camBtn.setAttribute('aria-label', camOff ? 'Turn camera on' : 'Turn camera off');
        },
    }, iconSvg('videoCall', { size: 19 })) : null;

    const endBtn = el('button', {
        type: 'button',
        id: 'end-call-btn',
        className: 'btn btn-danger',
        onClick: () => {
            const finalTime = formatTimer(elapsed);
            closeModal();
            showToast(`Call with ${peerName} ended (${finalTime}).`);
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
    connectTimer = setTimeout(() => {
        if (closed) return;
        statusText.textContent = 'Connected · 00:00';
        tickTimer = setInterval(() => {
            if (closed) return;
            elapsed += 1;
            statusText.textContent = `Connected · ${formatTimer(elapsed)}`;
        }, 1000);
    }, 550);
}
