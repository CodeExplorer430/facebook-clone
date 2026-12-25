/**
 * Accessible dialog primitives: openModal, closeModal, confirmDialog, openLightbox, showToast.
 */

import { el, clear, trapFocus, isSafeImageUrl } from '../utils/dom.js';
import { iconSvg } from '../utils/icons.js';

let activeCleanup = null;

export function closeModal() {
    const root = document.getElementById('modal-root');
    if (activeCleanup) {
        activeCleanup();
        activeCleanup = null;
    }
    if (root) clear(root);
}

export function openModal({ title, body, wide = false, onClose = null }) {
    const root = document.getElementById('modal-root');
    if (!root) return;
    closeModal();

    const titleId = `modal-title-${Date.now()}`;
    const handleClose = () => {
        closeModal();
        onClose?.();
    };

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
                onClick: handleClose,
            }, iconSvg('close', { size: 18 })),
        ]),
        el('div', { className: 'modal-body' }, body),
    ]);

    const backdrop = el('div', {
        className: 'modal-backdrop',
        onClick: (event) => {
            if (event.target === backdrop) handleClose();
        },
    }, dialog);

    root.appendChild(backdrop);
    activeCleanup = trapFocus(dialog, handleClose);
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

export function openLightbox(imageSrc, caption = '') {
    if (!isSafeImageUrl(imageSrc)) return;
    const root = document.getElementById('modal-root');
    if (!root) return;
    closeModal();

    const closeBtn = el('button', {
        type: 'button',
        className: 'icon-btn',
        'aria-label': 'Close photo preview',
        style: 'position: fixed; top: 16px; right: 16px;',
        onClick: closeModal,
    }, iconSvg('close', { size: 20 }));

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
        el('figure', { style: 'text-align:center;' }, [
            el('img', { src: imageSrc, alt: caption || 'Post attachment', className: 'lightbox-img' }),
            caption ? el('figcaption', { style: 'color:#fff;margin-top:10px;font-size:14px;' }, caption) : null,
        ]),
    ]);

    root.appendChild(wrapper);
    activeCleanup = trapFocus(wrapper, closeModal);
}

export function showToast(message, durationMs = 3000) {
    const root = document.getElementById('toast-root');
    if (!root) return;
    const toast = el('div', { className: 'toast-item', role: 'status' }, message);
    root.appendChild(toast);
    setTimeout(() => {
        toast.remove();
    }, durationMs);
}
