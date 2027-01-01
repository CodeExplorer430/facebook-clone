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
            if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
                ctx.resume().catch(() => {});
            }
            gainNode = ctx.createGain();
            const targetGain = muted ? 0 : 0.025;
            if (gainNode.gain.setTargetAtTime) {
                gainNode.gain.setValueAtTime(0, ctx.currentTime);
                gainNode.gain.setTargetAtTime(targetGain, ctx.currentTime, 0.04);
            } else {
                gainNode.gain.value = targetGain;
            }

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
            if (!muted && ctx && ctx.state === 'suspended' && typeof ctx.resume === 'function') {
                ctx.resume().catch(() => {});
            }
            const targetGain = muted ? 0 : 0.025;
            if (ctx && gainNode.gain.setTargetAtTime) {
                gainNode.gain.setTargetAtTime(targetGain, ctx.currentTime, 0.03);
            } else {
                gainNode.gain.value = targetGain;
            }
        } catch {
            // Ignore audio gain errors.
        }
    }

    function stop() {
        running = false;
        const activeCtx = ctx;
        const activeA = oscA;
        const activeB = oscB;
        oscA = null;
        oscB = null;
        gainNode = null;
        ctx = null;
        try { activeA?.stop(); } catch {}
        try { activeB?.stop(); } catch {}
        try { activeCtx?.close?.()?.catch?.(() => {}); } catch {}
    }

    return { start, setMuted, stop };
}
