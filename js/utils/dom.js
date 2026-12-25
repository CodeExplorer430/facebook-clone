/**
 * XSS-safe DOM builders, URL validation, relative time formatting, and focus trapping.
 */

const SAFE_DATA_IMAGE_RE = /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i;
const MAX_DATA_URL_LENGTH = 2_600_000;

export function isSafeImageUrl(rawUrl) {
    if (typeof rawUrl !== 'string') return false;
    const url = rawUrl.trim();
    if (!url) return false;
    if (url.startsWith('./images/') || url.startsWith('images/')) {
        return !url.includes('..');
    }
    if (SAFE_DATA_IMAGE_RE.test(url)) {
        return url.length <= MAX_DATA_URL_LENGTH;
    }
    try {
        const parsed = new URL(url);
        return parsed.protocol === 'https:' || parsed.protocol === 'http:';
    } catch {
        return false;
    }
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
        } else if (key.startsWith('on') && typeof value === 'function') {
            node.addEventListener(key.slice(2).toLowerCase(), value);
        } else if (key === 'value' && ('value' in node)) {
            node.value = String(value);
        } else if (key === 'checked' && ('checked' in node)) {
            node.checked = Boolean(value);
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
    const diffSec = Math.max(0, Math.floor((nowMs - Number(timestampMs || nowMs)) / 1000));
    if (diffSec < 60) return 'Just now';
    const diffMin = Math.floor(diffSec / 60);
    if (diffMin < 60) return `${diffMin}m`;
    const diffHr = Math.floor(diffMin / 60);
    if (diffHr < 24) return `${diffHr}h`;
    const diffDay = Math.floor(diffHr / 24);
    if (diffDay < 7) return `${diffDay}d`;
    return new Date(timestampMs).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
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
    'input:not([disabled])',
    'select:not([disabled])',
    'textarea:not([disabled])',
    '[tabindex]:not([tabindex="-1"])',
].join(', ');

export function trapFocus(container, onEscape) {
    const previous = document.activeElement;
    const focusables = () => Array.from(container.querySelectorAll(FOCUSABLE_SELECTOR));

    const first = focusables()[0];
    if (first) first.focus();

    function onKeyDown(event) {
        if (event.key === 'Escape') {
            event.preventDefault();
            onEscape?.();
            return;
        }
        if (event.key !== 'Tab') return;
        const items = focusables();
        if (items.length === 0) return;
        const firstItem = items[0];
        const lastItem = items[items.length - 1];
        if (event.shiftKey && document.activeElement === firstItem) {
            event.preventDefault();
            lastItem.focus();
        } else if (!event.shiftKey && document.activeElement === lastItem) {
            event.preventDefault();
            firstItem.focus();
        }
    }

    container.addEventListener('keydown', onKeyDown);
    return () => {
        container.removeEventListener('keydown', onKeyDown);
        if (previous && typeof previous.focus === 'function' && document.contains(previous)) {
            previous.focus();
        }
    };
}
