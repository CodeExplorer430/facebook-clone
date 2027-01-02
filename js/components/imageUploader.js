/**
 * Native Facebook-style drag-and-drop & file-picker photo uploader
 * with transparency-safe PNG/GIF preservation, Canvas resize, and multi-photo support.
 */

import { el, clear, isSafeImageUrl } from '../utils/dom.js';
import { storeDataUrlAsMedia, deleteMediaRef } from '../utils/mediaStore.js';
import { iconSvg } from '../utils/icons.js';

const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);
const MAX_RAW_BYTES = 10 * 1024 * 1024;
const MAX_DIMENSION = 1100;

export function compressImageFile(file) {
    return new Promise((resolve, reject) => {
        if (!file || !file.type || !ALLOWED_IMAGE_MIMES.has(file.type.toLowerCase())) {
            reject(new Error('Please select a valid JPG, PNG, WebP, or GIF image file.'));
            return;
        }
        if (file.size > MAX_RAW_BYTES) {
            reject(new Error('Image is larger than 10 MB. Choose a smaller photo.'));
            return;
        }
        const finalize = async (dataUrl) => {
            try {
                const stored = await storeDataUrlAsMedia(dataUrl, 'img');
                if (!isSafeImageUrl(stored)) {
                    reject(new Error('Compressed image is still too large. Please choose a smaller photo.'));
                    return;
                }
                resolve(stored);
            } catch {
                reject(new Error('Could not store the selected image.'));
            }
        };
        const reader = new FileReader();
        reader.onerror = () => reject(new Error('Could not read the selected image file.'));
        reader.onload = () => {
            const rawDataUrl = String(reader.result || '');
            if (file.type === 'image/gif') {
                finalize(rawDataUrl);
                return;
            }
            const img = new Image();
            img.onerror = () => reject(new Error('Selected file could not be decoded as an image.'));
            img.onload = () => {
                try {
                    const scale = Math.min(1, MAX_DIMENSION / Math.max(img.width || 1, img.height || 1));
                    const w = Math.max(1, Math.round(img.width * scale));
                    const h = Math.max(1, Math.round(img.height * scale));
                    const canvas = document.createElement('canvas');
                    canvas.width = w;
                    canvas.height = h;
                    const ctx = canvas.getContext('2d');
                    const keepAlpha = file.type === 'image/png' || file.type === 'image/webp';
                    if (!keepAlpha) {
                        ctx.fillStyle = '#ffffff';
                        ctx.fillRect(0, 0, w, h);
                    }
                    ctx.drawImage(img, 0, 0, w, h);
                    const mime = keepAlpha ? 'image/webp' : 'image/jpeg';
                    const compressed = canvas.toDataURL(mime, 0.8);
                    const chosen = compressed.length < rawDataUrl.length ? compressed : rawDataUrl;
                    finalize(chosen);
                } catch {
                    finalize(rawDataUrl);
                }
            };
            img.src = rawDataUrl;
        };
        reader.readAsDataURL(file);
    });
}

export function createImageUploader({
    initialValue = '',
    initialValues = null,
    multiple = false,
    maxFiles = 4,
    label = 'Add Photos',
    subtitle = 'Click to choose a file or drag and drop',
    inputId = 'photo-upload-input',
    onChange = null,
} = {}) {
    let values = Array.isArray(initialValues)
        ? initialValues.filter(isSafeImageUrl).slice(0, maxFiles)
        : (isSafeImageUrl(initialValue) ? [initialValue] : []);
    let showUrlFallback = false;

    const container = el('div', { className: 'upload-box' });
    const stage = el('div');
    const errorEl = el('div', { className: 'field-error hidden', role: 'alert' });

    const fileInput = el('input', {
        id: inputId,
        type: 'file',
        tabindex: '-1',
        multiple: multiple || null,
        accept: 'image/jpeg,image/png,image/webp,image/gif',
        className: 'sr-only',
        'aria-label': label,
    });

    const urlWrap = el('div', { className: 'hidden', style: 'margin-top:8px;display:flex;gap:6px;' });
    const urlInput = el('input', {
        type: 'url',
        className: 'field-input',
        placeholder: 'https://example.com/photo.jpg',
        'aria-label': 'Paste image URL',
        onKeydown: (event) => {
            if (event.key === 'Enter') {
                event.preventDefault();
                event.stopPropagation();
                applyUrl();
            }
        },
    });

    function showError(msg) {
        errorEl.textContent = msg;
        errorEl.classList.remove('hidden');
    }

    function clearError() {
        errorEl.textContent = '';
        errorEl.classList.add('hidden');
    }

    function emitChange() {
        onChange?.(multiple ? [...values] : (values[0] || ''));
    }

    function applyUrl() {
        const val = urlInput.value.trim();
        if (!val) return;
        if (!isSafeImageUrl(val)) {
            showError('Enter a valid https:// or relative ./images/ image URL.');
            return;
        }
        if (multiple && values.length >= maxFiles) {
            showError(`Maximum of ${maxFiles} photos reached.`);
            return;
        }
        clearError();
        if (multiple) {
            values.push(val);
        } else {
            values = [val];
        }
        urlInput.value = '';
        urlWrap.classList.add('hidden');
        showUrlFallback = false;
        renderStage();
        emitChange();
    }

    const urlApplyBtn = el('button', { type: 'button', className: 'btn btn-secondary', onClick: applyUrl }, 'Use URL');
    urlWrap.append(urlInput, urlApplyBtn);

    let busy = false;
    async function handleFiles(fileList) {
        const files = Array.from(fileList || []);
        if (!files.length || busy) return;
        busy = true;
        clearError();
        let changed = false;
        try {
            const limit = multiple ? Math.max(0, maxFiles - values.length) : 1;
            for (const file of files.slice(0, limit)) {
                if (multiple && values.length >= maxFiles) break;
                const mediaRef = await compressImageFile(file);
                if (!container.isConnected) {
                    deleteMediaRef(mediaRef).catch(() => {});
                    return;
                }
                if (multiple) {
                    if (values.length < maxFiles) { values.push(mediaRef); changed = true; }
                } else {
                    values = [mediaRef];
                    changed = true;
                }
            }
        } catch (err) {
            showError(err.message);
        } finally {
            if (changed && container.isConnected) {
                renderStage();
                emitChange();
            }
            busy = false;
        }
    }

    fileInput.addEventListener('change', () => {
        handleFiles(fileInput.files);
        fileInput.value = '';
    });

    function renderStage() {
        clear(stage);
        const atLimit = multiple && values.length >= maxFiles;
        fallbackRow.classList.toggle('hidden', atLimit);
        if (atLimit) {
            showUrlFallback = false;
            urlWrap.classList.add('hidden');
        }
        if (values.length && !multiple) {
            stage.appendChild(el('div', { className: 'upload-preview-wrap' }, [
                el('img', { src: values[0], alt: 'Uploaded photo preview', className: 'upload-preview-img' }),
                el('button', {
                    type: 'button',
                    className: 'icon-btn icon-btn-sm upload-remove-btn',
                    'aria-label': 'Remove photo',
                    onClick: () => { values = []; renderStage(); emitChange(); },
                }, iconSvg('close', { size: 16 })),
            ]));
            return;
        }

        if (values.length && multiple) {
            stage.appendChild(el('div', { className: 'multi-upload-grid' }, values.map((src, idx) =>
                el('div', { className: 'upload-preview-wrap' }, [
                    el('img', { src, alt: `Uploaded photo ${idx + 1}`, className: 'upload-preview-img', style: 'max-height:130px;' }),
                    el('button', {
                        type: 'button',
                        className: 'icon-btn icon-btn-sm upload-remove-btn',
                        'aria-label': `Remove photo ${idx + 1}`,
                        onClick: () => { values.splice(idx, 1); renderStage(); emitChange(); },
                    }, iconSvg('close', { size: 14 })),
                ])
            )));
        }

        if (!multiple || values.length < maxFiles) {
            const dropzone = el('label', {
                for: inputId,
                role: 'button',
                className: 'upload-dropzone',
                tabindex: '0',
                onKeydown: (event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        fileInput.click();
                    }
                },
            }, [
                el('span', { className: 'side-icon-circle' }, iconSvg('photo', { size: 20 })),
                el('span', { className: 'upload-dropzone-title' }, multiple && values.length ? `Add more photos (${values.length}/${maxFiles})` : label),
                el('span', { className: 'upload-dropzone-sub' }, subtitle),
            ]);

            dropzone.addEventListener('dragover', (event) => { event.preventDefault(); dropzone.classList.add('dragover'); });
            dropzone.addEventListener('dragleave', () => dropzone.classList.remove('dragover'));
            dropzone.addEventListener('drop', (event) => {
                event.preventDefault();
                dropzone.classList.remove('dragover');
                handleFiles(event.dataTransfer?.files);
            });
            stage.appendChild(dropzone);
        }
    }

    const fallbackRow = el('div', { className: 'upload-fallback-row' }, [
        el('button', {
            type: 'button',
            className: 'btn btn-ghost',
            style: 'font-size:12.5px;min-height:28px;padding:0 8px;',
            onClick: () => {
                showUrlFallback = !showUrlFallback;
                urlWrap.classList.toggle('hidden', !showUrlFallback);
                if (showUrlFallback) urlInput.focus();
            },
        }, 'Or paste image URL'),
    ]);

    renderStage();
    container.append(fileInput, stage, fallbackRow, urlWrap, errorEl);

    return {
        node: container,
        getValue: () => values[0] || '',
        getValues: () => [...values],
        clear: () => {
            values = [];
            clearError();
            renderStage();
            emitChange();
        },
    };
}
