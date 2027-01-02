/**
 * Interactive Multi-Slide Story Studio (1–4 mixed Photo/Text slides)
 * with live 9:16 preview stage and pointer-draggable emoji/text sticker overlays.
 */

import { store } from '../state/store.js';
import { el, clear } from '../utils/dom.js';
import { captureFocusState, restoreFocusState } from '../utils/renderBus.js';
import { pruneUnusedMedia } from '../utils/mediaStore.js';
import { openModal, closeModal, showToast } from './modals.js';
import { createImageUploader } from './imageUploader.js';

const GRADIENT_PRESETS = [
    'bg-preset-blue',
    'bg-preset-sunset',
    'bg-preset-violet',
    'bg-preset-emerald',
    'bg-preset-midnight',
];

const QUICK_STICKERS = ['🔥', '❤️', '🎉', '☕ Coffee', '📍 Makati', '✨ Weekend'];

function makeDefaultSlide(idx) {
    return {
        mode: idx === 0 ? 'photo' : 'text',
        bgPreset: GRADIENT_PRESETS[idx % GRADIENT_PRESETS.length],
        image: './images/stories/story1.jpg',
        caption: '',
        stickers: [],
    };
}

export function openCreateStoryModal(opts = {}) {
    const appendToStory = opts && opts.appendToStory && Array.isArray(opts.appendToStory.slides) ? opts.appendToStory : null;
    const existingCount = appendToStory ? appendToStory.slides.length : 0;
    const maxNewSlides = appendToStory ? Math.max(0, 4 - existingCount) : 4;
    if (appendToStory && maxNewSlides === 0) {
        showToast('This story already has the maximum of 4 slides.');
        return;
    }
    const slides = [makeDefaultSlide(existingCount)];
    let activeIdx = 0;
    let activeDragCleanup = null;

    const slideTabsRow = el('div', { className: 'story-slide-tabs' });
    const stagePreview = el('div', { className: 'story-studio-stage' });
    const controlsWrap = el('div', { style: 'display:flex;flex-direction:column;gap:8px;' });

    function activeSlide() {
        return slides[activeIdx] || slides[0];
    }

    function renderStage() {
        clear(stagePreview);
        const slide = activeSlide();
        if (slide.mode === 'text') {
            stagePreview.appendChild(el('div', { className: `story-studio-bg ${slide.bgPreset}` }, slide.caption.trim() || 'Tap below to type your Text Story...'));
        } else {
            stagePreview.appendChild(el('img', { src: slide.image || './images/stories/story1.jpg', alt: 'Story slide preview', className: 'story-studio-img' }));
            if (slide.caption.trim()) {
                stagePreview.appendChild(el('div', { className: 'story-studio-caption' }, slide.caption));
            }
        }

        slide.stickers.forEach((st, sIdx) => {
            const chip = el('div', {
                className: 'story-sticker-badge draggable',
                role: 'group',
                'aria-roledescription': 'draggable sticker',
                tabindex: '0',
                style: `left:${st.xPct}%;top:${st.yPct}%;`,
                'aria-label': `Sticker ${st.text}, use arrow keys or drag to move`,
                title: 'Drag or use Arrow keys to reposition sticker',
            }, [
                el('span', {}, st.text),
                el('button', {
                    type: 'button',
                    className: 'sticker-remove-x',
                    'aria-label': `Remove ${st.text} sticker`,
                    onPointerdown: (e) => e.stopPropagation(),
                    onClick: (e) => {
                        e.stopPropagation();
                        slide.stickers.splice(sIdx, 1);
                        renderStage();
                    },
                }, '×'),
            ]);

            chip.addEventListener('keydown', (e) => {
                const step = e.shiftKey ? 10 : 4;
                if (e.key === 'ArrowLeft') { e.preventDefault(); st.xPct = Math.max(10, st.xPct - step); }
                else if (e.key === 'ArrowRight') { e.preventDefault(); st.xPct = Math.min(90, st.xPct + step); }
                else if (e.key === 'ArrowUp') { e.preventDefault(); st.yPct = Math.max(14, st.yPct - step); }
                else if (e.key === 'ArrowDown') { e.preventDefault(); st.yPct = Math.min(84, st.yPct + step); }
                else return;
                chip.style.left = `${st.xPct}%`;
                chip.style.top = `${st.yPct}%`;
            });

            chip.addEventListener('pointerdown', (downEvent) => {
                downEvent.preventDefault();
                if (activeDragCleanup) activeDragCleanup();
                const rect = stagePreview.getBoundingClientRect();
                if (!rect.width || !rect.height) return;
                const move = (ev) => {
                    const x = Math.max(10, Math.min(90, Math.round(((ev.clientX - rect.left) / rect.width) * 100)));
                    const y = Math.max(14, Math.min(84, Math.round(((ev.clientY - rect.top) / rect.height) * 100)));
                    st.xPct = x;
                    st.yPct = y;
                    chip.style.left = `${x}%`;
                    chip.style.top = `${y}%`;
                };
                const up = () => {
                    window.removeEventListener('pointermove', move);
                    window.removeEventListener('pointerup', up);
                    window.removeEventListener('pointercancel', up);
                    activeDragCleanup = null;
                };
                activeDragCleanup = up;
                window.addEventListener('pointermove', move);
                window.addEventListener('pointerup', up);
                window.addEventListener('pointercancel', up);
            });

            stagePreview.appendChild(chip);
        });
    }

    function renderTabs() {
        clear(slideTabsRow);
        slides.forEach((_, idx) => {
            slideTabsRow.appendChild(el('button', {
                type: 'button',
                dataset: { focusKey: `studio-tab-${idx}` },
                className: `pill${idx === activeIdx ? ' active' : ''}`,
                'aria-pressed': String(idx === activeIdx),
                onClick: () => { if (activeDragCleanup) activeDragCleanup(); activeIdx = idx; renderAllStudio(); },
            }, `Slide ${existingCount + idx + 1}`));
        });
        if (slides.length < maxNewSlides) {
            slideTabsRow.appendChild(el('button', {
                type: 'button',
                id: 'story-add-slide-btn',
                className: 'pill',
                onClick: () => {
                    slides.push(makeDefaultSlide(existingCount + slides.length));
                    activeIdx = slides.length - 1;
                    renderAllStudio();
                    if (slides.length >= maxNewSlides) {
                        slideTabsRow.querySelector(`[data-focus-key="studio-tab-${activeIdx}"]`)?.focus();
                    }
                },
            }, '+ Add slide'));
        }
        if (slides.length > 1) {
            slideTabsRow.appendChild(el('button', {
                type: 'button',
                className: 'btn btn-ghost',
                style: 'min-height:28px;font-size:12px;color:var(--fb-red-text, var(--fb-red));',
                onClick: () => {
                    if (activeDragCleanup) activeDragCleanup();
                    slides.splice(activeIdx, 1);
                    activeIdx = Math.max(0, activeIdx - 1);
                    renderAllStudio();
                    slideTabsRow.querySelector(`[data-focus-key="studio-tab-${activeIdx}"]`)?.focus();
                },
            }, 'Remove slide'));
        }
    }

    function renderControls() {
        clear(controlsWrap);
        const slide = activeSlide();

        const modeRow = el('div', { className: 'feed-filter-pills' }, [
            el('button', {
                type: 'button',
                dataset: { focusKey: 'studio-mode-photo' },
                className: `pill${slide.mode === 'photo' ? ' active' : ''}`,
                'aria-pressed': String(slide.mode === 'photo'),
                onClick: () => { slide.mode = 'photo'; renderAllStudio(); },
            }, 'Photo Slide'),
            el('button', {
                type: 'button',
                dataset: { focusKey: 'studio-mode-text' },
                className: `pill${slide.mode === 'text' ? ' active' : ''}`,
                'aria-pressed': String(slide.mode === 'text'),
                onClick: () => { slide.mode = 'text'; renderAllStudio(); },
            }, 'Text Slide'),
        ]);

        const uploader = createImageUploader({
            initialValue: slide.image,
            label: 'Upload Slide Photo',
            subtitle: 'Choose or drag a photo',
            inputId: `story-photo-file-input-${activeIdx}`,
            onChange: (val) => {
                slide.image = val || './images/stories/story1.jpg';
                renderStage();
            },
        });

        const swatchRow = el('div', { className: 'preset-swatches' }, GRADIENT_PRESETS.map((p) =>
            el('button', {
                type: 'button',
                dataset: { focusKey: `studio-swatch-${p}` },
                className: `swatch-btn ${p}${slide.bgPreset === p ? ' active' : ''}`,
                'aria-pressed': String(slide.bgPreset === p),
                'aria-label': `Select ${p}`,
                onClick: () => { slide.bgPreset = p; renderAllStudio(); },
            })
        ));

        const captionInput = el('input', {
            type: 'text',
            className: 'field-input',
            maxlength: '160',
            value: slide.caption,
            placeholder: 'Write caption or text for this slide...',
            'aria-label': 'Story slide caption',
            onInput: () => { slide.caption = captionInput.value; renderStage(); },
        });

        const customStickerInput = el('input', {
            type: 'text',
            className: 'field-input',
            maxlength: '24',
            placeholder: 'Custom sticker text...',
            'aria-label': 'Custom sticker text',
            style: 'flex:1;padding:6px 10px;font-size:13px;',
            onKeydown: (e) => {
                if (e.key === 'Enter') {
                    e.preventDefault();
                    addSticker(customStickerInput.value);
                    customStickerInput.value = '';
                }
            },
        });

        const addSticker = (text) => {
            const clean = String(text || '').trim();
            if (!clean || slide.stickers.length >= 6) return;
            const offset = slide.stickers.length * 7;
            slide.stickers.push({ text: clean, xPct: Math.min(80, 35 + offset), yPct: Math.min(75, 34 + offset) });
            renderStage();
        };

        const stickerSection = el('div', { style: 'display:flex;flex-direction:column;gap:6px;' }, [
            el('div', { className: 'field-label', style: 'margin:0;' }, 'Stickers (drag on preview to position)'),
            el('div', { className: 'feed-filter-pills' }, QUICK_STICKERS.map((s) =>
                el('button', {
                    type: 'button',
                    className: 'pill',
                    style: 'font-size:12.5px;padding:3px 9px;',
                    onClick: () => addSticker(s),
                }, s)
            )),
            el('div', { style: 'display:flex;gap:6px;' }, [
                customStickerInput,
                el('button', {
                    type: 'button',
                    className: 'btn btn-secondary',
                    style: 'min-height:32px;font-size:12.5px;',
                    onClick: () => { addSticker(customStickerInput.value); customStickerInput.value = ''; },
                }, 'Add'),
            ]),
        ]);

        controlsWrap.append(
            modeRow,
            slide.mode === 'photo' ? uploader.node : swatchRow,
            captionInput,
            stickerSection
        );
    }

    function renderAllStudio() {
        const snap = captureFocusState();
        renderTabs();
        renderStage();
        renderControls();
        restoreFocusState(snap);
    }

    renderAllStudio();

    const form = el('form', {
        className: 'login-form',
        onSubmit: (event) => {
            event.preventDefault();
            if (appendToStory) {
                const res = store.appendStorySlides(appendToStory.id, slides);
                if (!res.ok) { showToast(res.error || 'Could not append slides.'); return; }
                closeModal();
                showToast(`Added ${res.addedCount} ${res.addedCount === 1 ? 'slide' : 'slides'} (now ${res.totalSlides} total)!`);
            } else {
                store.addStory({ slides });
                closeModal();
                showToast(`Published ${slides.length}-slide story for 24 hours!`);
            }
        },
    }, [
        appendToStory ? el('div', { className: 'search-result-meta' }, `Appending to your ${existingCount}-slide story (up to ${maxNewSlides} more ${maxNewSlides === 1 ? 'slide' : 'slides'}).`) : null,
        slideTabsRow,
        el('div', { className: 'story-studio-layout' }, [stagePreview, controlsWrap]),
        el('button', { type: 'submit', className: 'btn btn-primary btn-block' }, appendToStory ? 'Add to Story' : 'Share to Story'),
    ]);

    openModal({
        title: appendToStory ? 'Add to Your Story' : 'Story Studio',
        body: form,
        wide: true,
        onClose: () => {
            if (activeDragCleanup) activeDragCleanup();
            pruneUnusedMedia(store.getState()).catch(() => {});
        },
    });
}
