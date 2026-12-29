/**
 * Zero-dependency Web Audio API gentle ambient soundscape for Watch previews.
 * Gracefully no-ops in environments where AudioContext is unavailable or blocked.
 */

export function createAmbientPlayer() {
    let ctx = null;
    let gainNode = null;
    let oscA = null;
    let oscB = null;
    let running = false;

    function start(muted = false) {
        if (running || typeof window === 'undefined') return;
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;
        try {
            ctx = new AudioCtx();
            gainNode = ctx.createGain();
            gainNode.gain.value = muted ? 0 : 0.025;

            oscA = ctx.createOscillator();
            oscB = ctx.createOscillator();
            oscA.type = 'sine';
            oscB.type = 'triangle';
            oscA.frequency.value = 220;
            oscB.frequency.value = 329.63;

            oscA.connect(gainNode);
            oscB.connect(gainNode);
            gainNode.connect(ctx.destination);
            oscA.start();
            oscB.start();
            running = true;
        } catch {
            stop();
        }
    }

    function setMuted(muted) {
        if (!gainNode) return;
        try {
            gainNode.gain.value = muted ? 0 : 0.025;
        } catch {
            // Ignore audio gain errors.
        }
    }

    function stop() {
        running = false;
        try { oscA?.stop(); } catch {}
        try { oscB?.stop(); } catch {}
        try { ctx?.close(); } catch {}
        oscA = null;
        oscB = null;
        gainNode = null;
        ctx = null;
    }

    return { start, setMuted, stop };
}
