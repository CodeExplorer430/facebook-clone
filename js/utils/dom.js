/**
 * XSS-safe DOM builders, URL validation, relative time formatting, and focus trapping.
 */

import { isIdbMediaRef, resolveMediaUrl, hydrateMediaRef } from './mediaStore.js';

const SAFE_DATA_IMAGE_RE = /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i;
const SAFE_DATA_AUDIO_RE = /^data:audio\/(webm|ogg|mp4|mpeg|wav|aac|x-m4a)(?:;\s*codecs=(?:"[A-Za-z0-9.,_+-]+"|[A-Za-z0-9.,_+-]+))?;base64,[A-Za-z0-9+/=]+$/i;
const MAX_DATA_URL_LENGTH = 750_000;
const MAX_AUDIO_URL_LENGTH = 360_000;
const UNSAFE_NAV_PROTO_RE = /^(?:javascript|vbscript|data):/i;

function isSameOriginBlobUrl(url) {
    if (!url.startsWith('blob:') || url.length > 256) return false;
    try {
        const inner = new URL(url.slice(5));
        if (typeof window === 'undefined' || !window.location?.origin || window.location.origin === 'null') {
            return inner.protocol === 'https:' || inner.protocol === 'http:';
        }
        return inner.origin === window.location.origin;
    } catch {
        return false;
    }
}

export function isSafeImageUrl(rawUrl) {
    if (typeof rawUrl !== 'string') return false;
    const url = rawUrl.trim();
    if (!url) return false;
    if (isIdbMediaRef(url)) return true;
    if (url.startsWith('./images/') || url.startsWith('images/')) {
        return !url.includes('..') && !url.includes('\\') && !/%2e/i.test(url);
    }
    if (SAFE_DATA_IMAGE_RE.test(url)) {
        return url.length <= MAX_DATA_URL_LENGTH;
    }
    try {
        const parsed = new URL(url);
        return parsed.protocol === 'https:';
    } catch {
        return false;
    }
}

export function isSafeAudioUrl(rawUrl) {
    if (typeof rawUrl !== 'string') return false;
    const url = rawUrl.trim();
    if (!url) return false;
    if (isIdbMediaRef(url)) return true;
    if (isSameOriginBlobUrl(url)) return true;
    return SAFE_DATA_AUDIO_RE.test(url) && url.length <= MAX_AUDIO_URL_LENGTH;
}

export function clear(node) {
    while (node && node.firstChild) {
        node.removeChild(node.firstChild);
    }
}

export function el(tag, attrs = {}, children = []) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(attrs || {})) {
        if (value === null || value === undefined || value === false) continue;
        if (key === 'className') {
            node.className = String(value);
        } else if (key === 'dataset' && typeof value === 'object') {
            for (const [dKey, dVal] of Object.entries(value)) {
                if (dVal !== undefined && dVal !== null) {
                    node.dataset[dKey] = String(dVal);
                }
            }
        } else if (/^on[A-Z]/.test(key) || key.toLowerCase().startsWith('on')) {
            if (typeof value === 'function') {
                node.addEventListener(key.slice(2).toLowerCase(), value);
            }
            // Never set inline on* string attributes (strict CSP hygiene).
        } else if (key === 'value' && ('value' in node)) {
            node.value = String(value);
        } else if (key === 'checked' && ('checked' in node)) {
            node.checked = Boolean(value);
        } else if (['href', 'action', 'formaction'].includes(key.toLowerCase())) {
            const cleaned = String(value).trim();
            const protoCheck = cleaned.replace(/[\u0000-\u0020]+/g, '');
            if (!UNSAFE_NAV_PROTO_RE.test(protoCheck)) {
                node.setAttribute(key, cleaned);
            }
        } else if (key === 'src' && typeof value === 'string' && isIdbMediaRef(value)) {
            const cached = resolveMediaUrl(value);
            if (cached) {
                node.setAttribute('src', cached);
            } else {
                hydrateMediaRef(value).then((url) => {
                    if (url) node.setAttribute('src', url);
                });
            }
        } else if (value === true) {
            node.setAttribute(key, '');
        } else {
            node.setAttribute(key, String(value));
        }
    }
    const list = Array.isArray(children) ? children : [children];
    for (const child of list) {
        appendChildSafe(node, child);
    }
    return node;
}

function appendChildSafe(parent, child) {
    if (child === null || child === undefined || child === false) return;
    if (Array.isArray(child)) {
        for (const item of child) appendChildSafe(parent, item);
        return;
    }
    if (typeof child === 'string' || typeof child === 'number') {
        parent.appendChild(document.createTextNode(String(child)));
        return;
    }
    parent.appendChild(child);
}

export function avatarEl(user, { size = 'md', showOnline = false, ring = false, seen = false } = {}) {
    const classes = ['avatar', `avatar-${size}`];
    if (ring) classes.push('avatar-ring');
    if (ring && seen) classes.push('seen');

    const imgSrc = isSafeImageUrl(user?.avatar) ? user.avatar : './images/avatars/user1.jpg';
    const children = [
        el('img', {
            src: imgSrc,
            alt: user?.name ? `${user.name}'s profile picture` : 'User avatar',
            loading: 'lazy',
            decoding: 'async',
        }),
    ];
    if (showOnline && user?.online) {
        children.push(el('span', { className: 'online-dot', 'aria-label': 'Active now' }));
    }
    return el('span', { className: classes.join(' ') }, children);
}

export function formatRelativeTime(timestampMs, nowMs = Date.now()) {
    const ts = Number(timestampMs);
    if (!Number.isFinite(ts) || ts <= 0) return 'Just now';
    const diffSec = Math.max(0, Math.floor((nowMs - ts) / 1000));
    if (diffSec < 60) return 'Just now';
    const diffMin = Math.floor(diffSec / 60);
    if (diffMin < 60) return `${diffMin}m`;
    const diffHr = Math.floor(diffMin / 60);
    if (diffHr < 24) return `${diffHr}h`;
    const diffDay = Math.floor(diffHr / 24);
    if (diffDay < 7) return `${diffDay}d`;
    return new Date(ts).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function formatDuration(seconds) {
    const sec = Math.max(0, Math.floor(Number(seconds) || 0));
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
}

export function debounce(fn, waitMs = 150) {
    let timer = null;
    return (...args) => {
        clearTimeout(timer);
        timer = setTimeout(() => fn(...args), waitMs);
    };
}

const FOCUSABLE_SELECTOR = [
    'a[href]',
    'button:not([disabled])',
    'input:not([disabled]):not([type="hidden"])',
    'select:not([disabled])',
    'textarea:not([disabled])',
    '[tabindex]:not([tabindex="-1"])',
].join(', ');

function isVisibleFocusable(node) {
    if (!node || node.closest?.('.hidden') || node.classList?.contains('sr-only')) return false;
    if (typeof window !== 'undefined' && typeof window.getComputedStyle === 'function') {
        const style = window.getComputedStyle(node);
        if (style.display === 'none' || style.visibility === 'hidden') return false;
    }
    return true;
}

export function trapFocus(container, onEscape) {
    const previous = document.activeElement;
    const focusables = () => Array.from(container.querySelectorAll(FOCUSABLE_SELECTOR)).filter(isVisibleFocusable);

    const first = focusables()[0];
    if (first) first.focus();

    function onKeyDown(event) {
        if (!document.contains(container)) return;
        if (event.key === 'Escape') {
            event.preventDefault();
            event.stopPropagation();
            onEscape?.();
            return;
        }
        if (event.key !== 'Tab') return;
        const items = focusables();
        if (items.length === 0) {
            event.preventDefault();
            return;
        }
        const firstItem = items[0];
        const lastItem = items[items.length - 1];
        if (!container.contains(document.activeElement)) {
            event.preventDefault();
            firstItem.focus();
            return;
        }
        if (event.shiftKey && document.activeElement === firstItem) {
            event.preventDefault();
            lastItem.focus();
        } else if (!event.shiftKey && document.activeElement === lastItem) {
            event.preventDefault();
            firstItem.focus();
        }
    }

    document.addEventListener('keydown', onKeyDown, true);
    return () => {
        document.removeEventListener('keydown', onKeyDown, true);
        if (previous && typeof previous.focus === 'function' && document.contains(previous)) {
            previous.focus();
        } else {
            const main = document.getElementById('app-main');
            if (main && typeof main.focus === 'function') main.focus();
        }
    };
}

export function bindTablistKeyboard(tablistEl, keyPrefix = '') {
    if (!tablistEl) return tablistEl;
    if (keyPrefix) {
        tablistEl.querySelectorAll('[role="tab"]').forEach((tab, idx) => {
            if (!tab.dataset.focusKey) tab.dataset.focusKey = `${keyPrefix}-tab-${idx}`;
        });
    }
    tablistEl.addEventListener('keydown', (event) => {
        const tabs = Array.from(tablistEl.querySelectorAll('[role="tab"]:not([disabled])'));
        if (tabs.length < 2) return;
        const idx = tabs.indexOf(document.activeElement);
        if (idx < 0) return;
        let next = -1;
        if (event.key === 'ArrowRight') next = (idx + 1) % tabs.length;
        else if (event.key === 'ArrowLeft') next = (idx - 1 + tabs.length) % tabs.length;
        else if (event.key === 'Home') next = 0;
        else if (event.key === 'End') next = tabs.length - 1;
        if (next < 0) return;
        event.preventDefault();
        tabs[next].focus();
        tabs[next].click();
    });
    return tablistEl;
}
