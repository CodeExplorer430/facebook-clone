/**
 * Accessible dialog primitives: openModal, closeModal, registerModalCleanup,
 * confirmDialog, Multi-Photo openLightbox, and showToast.
 */

import { el, clear, trapFocus, isSafeImageUrl } from '../utils/dom.js';
import { isIdbMediaRef, resolveMediaUrl, hydrateMediaRef } from '../utils/mediaStore.js';
import { iconSvg } from '../utils/icons.js';

let activeCleanup = null;
let activeOnClose = null;

export function closeModal() {
    const root = document.getElementById('modal-root');
    const cleanup = activeCleanup;
    const onClose = activeOnClose;
    activeCleanup = null;
    activeOnClose = null;
    if (cleanup) cleanup();
    if (onClose) onClose();
    if (root) clear(root);
}

export function registerModalCleanup(fn) {
    activeOnClose = typeof fn === 'function' ? fn : null;
}

export function openModal({ title, body, wide = false, onClose = null }) {
    const root = document.getElementById('modal-root');
    if (!root) return;
    closeModal();

    const titleId = `modal-title-${Date.now()}`;
    activeOnClose = typeof onClose === 'function' ? onClose : null;

    const dialog = el('div', {
        className: `modal-dialog${wide ? ' modal-wide' : ''}`,
        role: 'dialog',
        'aria-modal': 'true',
        'aria-labelledby': titleId,
    }, [
        el('div', { className: 'modal-header' }, [
            el('h2', { id: titleId }, title),
            el('button', {
                type: 'button',
                className: 'icon-btn icon-btn-sm modal-close',
                'aria-label': 'Close dialog',
                onClick: closeModal,
            }, iconSvg('close', { size: 18 })),
        ]),
        el('div', { className: 'modal-body' }, body),
    ]);

    const backdrop = el('div', {
        className: 'modal-backdrop',
        onClick: (event) => {
            if (event.target === backdrop) closeModal();
        },
    }, dialog);

    root.appendChild(backdrop);
    activeCleanup = trapFocus(dialog, closeModal);
}

export function confirmDialog({ title, message, confirmLabel = 'Confirm', danger = true, onConfirm }) {
    const body = el('div', {}, [
        el('p', { style: 'margin-bottom: 16px; line-height: 1.45;' }, message),
        el('div', { className: 'modal-footer', style: 'padding: 12px 0 0;' }, [
            el('button', { type: 'button', className: 'btn btn-secondary', onClick: closeModal }, 'Cancel'),
            el('button', {
                type: 'button',
                className: `btn ${danger ? 'btn-danger' : 'btn-primary'}`,
                onClick: () => {
                    closeModal();
                    onConfirm?.();
                },
            }, confirmLabel),
        ]),
    ]);
    openModal({ title, body });
}

export function openLightbox(imagesOrSrc, caption = '', startIndex = 0) {
    const list = (Array.isArray(imagesOrSrc) ? imagesOrSrc : [imagesOrSrc]).filter((u) => isSafeImageUrl(u));
    if (!list.length) return;
    const root = document.getElementById('modal-root');
    if (!root) return;
    closeModal();

    let idx = Math.max(0, Math.min(startIndex, list.length - 1));
    const imgEl = el('img', { src: list[idx], alt: caption || 'Photo preview', className: 'lightbox-img' });
    const counterEl = list.length > 1
        ? el('div', { 'aria-live': 'polite', style: 'color:#e4e6eb;font-size:13px;font-weight:600;margin-top:8px;' }, `${idx + 1} / ${list.length}`)
        : null;

    function go(delta) {
        idx = (idx + delta + list.length) % list.length;
        const target = list[idx];
        if (isIdbMediaRef(target)) {
            const cached = resolveMediaUrl(target);
            if (cached) imgEl.src = cached;
            else hydrateMediaRef(target).then((u) => { if (u && list[idx] === target) imgEl.src = u; });
        } else {
            imgEl.src = target;
        }
        if (counterEl) counterEl.textContent = `${idx + 1} / ${list.length}`;
    }

    function onKey(event) {
        if (list.length <= 1) return;
        if (event.key === 'ArrowRight') { event.preventDefault(); go(1); }
        if (event.key === 'ArrowLeft') { event.preventDefault(); go(-1); }
    }
    document.addEventListener('keydown', onKey);
    activeOnClose = () => document.removeEventListener('keydown', onKey);

    const closeBtn = el('button', {
        type: 'button',
        className: 'icon-btn',
        'aria-label': 'Close photo preview',
        style: 'position: fixed; top: 16px; right: 16px;',
        onClick: closeModal,
    }, iconSvg('close', { size: 20 }));

    const prevBtn = list.length > 1 ? el('button', {
        type: 'button',
        className: 'icon-btn lightbox-nav-btn',
        'aria-label': 'Previous photo',
        onClick: () => go(-1),
    }, '‹') : null;

    const nextBtn = list.length > 1 ? el('button', {
        type: 'button',
        className: 'icon-btn lightbox-nav-btn',
        'aria-label': 'Next photo',
        onClick: () => go(1),
    }, '›') : null;

    const wrapper = el('div', {
        className: 'story-viewer-backdrop',
        role: 'dialog',
        'aria-modal': 'true',
        'aria-label': caption || 'Image preview',
        onClick: (event) => {
            if (event.target === wrapper) closeModal();
        },
    }, [
        closeBtn,
        el('div', { className: 'lightbox-stage' }, [
            prevBtn,
            el('figure', { style: 'text-align:center;' }, [
                imgEl,
                counterEl,
                caption ? el('figcaption', { style: 'color:#fff;margin-top:8px;font-size:14px;' }, caption) : null,
            ]),
            nextBtn,
        ]),
    ]);

    root.appendChild(wrapper);
    activeCleanup = trapFocus(wrapper, closeModal);
}

export function showToast(message, durationMs = 3000) {
    const root = document.getElementById('toast-root');
    if (!root) return;
    const text = String(message || '').trim();
    if (!text) return;
    const existing = Array.from(root.querySelectorAll('.toast-item'));
    if (existing.length && existing[existing.length - 1].textContent === text) return;
    while (root.children.length >= 3) {
        root.firstElementChild?.remove();
    }
    const toast = el('div', { className: 'toast-item' }, text);
    root.appendChild(toast);
    setTimeout(() => {
        toast.remove();
    }, durationMs);
}
