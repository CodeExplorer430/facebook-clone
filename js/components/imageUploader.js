/**
 * Native Facebook-style drag-and-drop & file-picker photo uploader
 * with client-side Canvas resize/compression for reliable localStorage persistence.
 */

import { el, clear, isSafeImageUrl } from '../utils/dom.js';
import { iconSvg } from '../utils/icons.js';

const MAX_RAW_BYTES = 10 * 1024 * 1024;
const MAX_DIMENSION = 1200;

function readAndCompressImage(file) {
    return new Promise((resolve, reject) => {
        if (!file || !file.type || !file.type.startsWith('image/')) {
            reject(new Error('Please select a valid image file (JPG, PNG, WebP, or GIF).'));
            return;
        }
        if (file.size > MAX_RAW_BYTES) {
            reject(new Error('Image is larger than 10 MB. Choose a smaller photo.'));
            return;
        }
        const reader = new FileReader();
        reader.onerror = () => reject(new Error('Could not read the selected image file.'));
        reader.onload = () => {
            const rawDataUrl = String(reader.result || '');
            const img = new Image();
            img.onerror = () => resolve(rawDataUrl);
            img.onload = () => {
                try {
                    const scale = Math.min(1, MAX_DIMENSION / Math.max(img.width || 1, img.height || 1));
                    const w = Math.max(1, Math.round(img.width * scale));
                    const h = Math.max(1, Math.round(img.height * scale));
                    const canvas = document.createElement('canvas');
                    canvas.width = w;
                    canvas.height = h;
                    const ctx = canvas.getContext('2d');
                    ctx.drawImage(img, 0, 0, w, h);
                    const compressed = canvas.toDataURL('image/jpeg', 0.8);
                    resolve(compressed.length < rawDataUrl.length ? compressed : rawDataUrl);
                } catch {
                    resolve(rawDataUrl);
                }
            };
            img.src = rawDataUrl;
        };
        reader.readAsDataURL(file);
    });
}

export function createImageUploader({
    initialValue = '',
    label = 'Add Photos',
    subtitle = 'Click to choose a file or drag and drop',
    inputId = 'photo-upload-input',
    onChange = null,
} = {}) {
    let currentValue = isSafeImageUrl(initialValue) ? initialValue : '';
    let currentFileName = '';
    let showUrlFallback = false;

    const container = el('div', { className: 'upload-box' });
    const stage = el('div');
    const errorEl = el('div', { className: 'field-error hidden', role: 'alert' });

    const fileInput = el('input', {
        id: inputId,
        type: 'file',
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
    });
    const urlApplyBtn = el('button', {
        type: 'button',
        className: 'btn btn-secondary',
        onClick: () => {
            const val = urlInput.value.trim();
            if (!val) return;
            if (!isSafeImageUrl(val)) {
                showError('Enter a valid https:// or relative ./images/ image URL.');
                return;
            }
            clearError();
            currentValue = val;
            currentFileName = 'Linked photo';
            urlWrap.classList.add('hidden');
            showUrlFallback = false;
            renderStage();
            onChange?.(currentValue);
        },
    }, 'Use URL');
    urlWrap.append(urlInput, urlApplyBtn);

    function showError(msg) {
        errorEl.textContent = msg;
        errorEl.classList.remove('hidden');
    }

    function clearError() {
        errorEl.textContent = '';
        errorEl.classList.add('hidden');
    }

    async function handleFile(file) {
        if (!file) return;
        clearError();
        try {
            const dataUrl = await readAndCompressImage(file);
            currentValue = dataUrl;
            currentFileName = file.name;
            renderStage();
            onChange?.(currentValue);
        } catch (err) {
            showError(err.message);
        }
    }

    fileInput.addEventListener('change', () => {
        const file = fileInput.files?.[0];
        if (file) handleFile(file);
        fileInput.value = '';
    });

    function renderStage() {
        clear(stage);
        if (currentValue) {
            stage.appendChild(el('div', { className: 'upload-preview-wrap' }, [
                el('img', { src: currentValue, alt: currentFileName || 'Uploaded photo preview', className: 'upload-preview-img' }),
                el('button', {
                    type: 'button',
                    className: 'icon-btn icon-btn-sm upload-remove-btn',
                    'aria-label': 'Remove photo',
                    onClick: () => {
                        currentValue = '';
                        currentFileName = '';
                        renderStage();
                        onChange?.('');
                    },
                }, iconSvg('close', { size: 16 })),
            ]));
            if (currentFileName) {
                stage.appendChild(el('div', { className: 'search-result-meta', style: 'margin-top:6px;' }, `Selected: ${currentFileName}`));
            }
            return;
        }

        const dropzone = el('label', {
            for: inputId,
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
            el('span', { className: 'upload-dropzone-title' }, label),
            el('span', { className: 'upload-dropzone-sub' }, subtitle),
        ]);

        dropzone.addEventListener('dragover', (event) => {
            event.preventDefault();
            dropzone.classList.add('dragover');
        });
        dropzone.addEventListener('dragleave', () => dropzone.classList.remove('dragover'));
        dropzone.addEventListener('drop', (event) => {
            event.preventDefault();
            dropzone.classList.remove('dragover');
            const file = event.dataTransfer?.files?.[0];
            if (file) handleFile(file);
        });

        stage.appendChild(dropzone);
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
        getValue: () => currentValue,
        clear: () => {
            currentValue = '';
            currentFileName = '';
            clearError();
            renderStage();
            onChange?.('');
        },
    };
}
