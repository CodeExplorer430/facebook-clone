/**
 * Lightweight UI-only view rerender bus + focus/selection preservation.
 * Replaces store.setTheme() force-rerender hacks so local filters/tabs/search inputs
 * never write to localStorage, never wipe #chat-dock, and never lose typing focus.
 */

const viewListeners = new Set();

export function captureFocusState() {
    if (typeof document === 'undefined') return null;
    const active = document.activeElement;
    if (!active || active === document.body) return null;
    const focusKey = active.dataset?.focusKey || active.id || null;
    if (!focusKey) return null;
    const isText = active.tagName === 'INPUT' || active.tagName === 'TEXTAREA';
    return {
        key: focusKey,
        byId: !active.dataset?.focusKey && Boolean(active.id),
        start: isText ? active.selectionStart : null,
        end: isText ? active.selectionEnd : null,
    };
}

export function restoreFocusState(snapshot) {
    if (!snapshot || typeof document === 'undefined') return;
    let target = null;
    if (snapshot.byId) {
        target = document.getElementById(snapshot.key);
    } else {
        for (const el of document.querySelectorAll('[data-focus-key]')) {
            if (el.dataset.focusKey === snapshot.key) {
                target = el;
                break;
            }
        }
    }
    if (!target || typeof target.focus !== 'function') return;
    target.focus({ preventScroll: true });
    if (snapshot.start !== null && typeof target.setSelectionRange === 'function') {
        try {
            target.setSelectionRange(snapshot.start, snapshot.end ?? snapshot.start);
        } catch {
            // Some input types (e.g., number/date) do not support setSelectionRange.
        }
    }
}

export function subscribeViewRender(listener) {
    viewListeners.add(listener);
    return () => viewListeners.delete(listener);
}

export function requestViewRender() {
    const focusSnap = captureFocusState();
    for (const fn of viewListeners) fn();
    restoreFocusState(focusSnap);
}
