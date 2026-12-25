/**
 * Create/Edit Post composer trigger card and accessible composer modal.
 */

import { store } from '../state/store.js';
import { el, avatarEl, isSafeImageUrl } from '../utils/dom.js';
import { iconSvg } from '../utils/icons.js';
import { openModal, closeModal, showToast } from './modals.js';

const BG_PRESETS = [
    { key: '', label: 'Default' },
    { key: 'bg-preset-blue', label: 'Ocean' },
    { key: 'bg-preset-sunset', label: 'Sunset' },
    { key: 'bg-preset-violet', label: 'Violet' },
    { key: 'bg-preset-emerald', label: 'Emerald' },
    { key: 'bg-preset-midnight', label: 'Midnight' },
    { key: 'bg-preset-gold', label: 'Gold' },
];

const FEELINGS = ['', 'happy', 'excited', 'grateful', 'motivated', 'creative', 'relaxed'];

const SAMPLE_PHOTOS = [
    { label: 'Golden Hour', src: './images/stories/story1.jpg' },
    { label: 'Mountain Trail', src: './images/stories/story2.jpg' },
    { label: 'Studio Desk', src: './images/stories/story3.jpg' },
];

export function openPostComposerModal({ editPost = null, groupId = null, initialTab = '' } = {}) {
    const state = store.getState();
    const me = state.users[state.currentUserId];

    let selectedBg = editPost?.bgPreset || '';
    let selectedPhoto = editPost?.image || '';

    const privacySelect = el('select', { className: 'field-select', 'aria-label': 'Post audience', style: 'width:auto;padding:4px 8px;font-size:13px;' }, [
        el('option', { value: 'public' }, 'Public'),
        el('option', { value: 'friends' }, 'Friends'),
        el('option', { value: 'only_me' }, 'Only me'),
    ]);
    privacySelect.value = editPost?.privacy || 'public';

    const feelingSelect = el('select', { className: 'field-select', 'aria-label': 'Feeling or activity', style: 'width:auto;padding:4px 8px;font-size:13px;' }, FEELINGS.map((f) =>
        el('option', { value: f }, f ? `Feeling ${f}` : 'Add feeling')
    ));
    feelingSelect.value = editPost?.feeling || '';

    const textarea = el('textarea', {
        id: 'composer-textarea',
        className: 'composer-textarea',
        maxlength: '500',
        placeholder: `What's on your mind, ${me.name.split(' ')[0]}?`,
        'aria-label': 'Write a post',
        value: editPost?.text || '',
    });

    const charCount = el('div', { className: 'search-result-meta', style: 'text-align:right;margin-bottom:8px;' }, `${(editPost?.text || '').length}/500`);
    const errorMsg = el('div', { className: 'field-error hidden', role: 'alert' });
    const submitBtn = el('button', { type: 'submit', className: 'btn btn-primary btn-block' }, editPost ? 'Save Changes' : 'Post');

    const photoUrlInput = el('input', {
        type: 'text',
        className: 'field-input',
        placeholder: 'Image URL (https://... or choose a sample below)',
        value: selectedPhoto,
        'aria-label': 'Photo URL',
    });

    const photoPanel = el('div', {
        className: initialTab === 'photo' || selectedPhoto ? '' : 'hidden',
        style: 'margin:10px 0;padding:10px;border:1px solid var(--border-subtle);border-radius:8px;',
    }, [
        photoUrlInput,
        el('div', { className: 'feed-filter-pills', style: 'margin-top:8px;' }, [
            ...SAMPLE_PHOTOS.map((sample) => el('button', {
                type: 'button',
                className: 'pill',
                onClick: () => {
                    selectedPhoto = sample.src;
                    photoUrlInput.value = sample.src;
                    selectedBg = '';
                    updateSwatchUI();
                    updateSubmitState();
                },
            }, sample.label)),
            el('button', {
                type: 'button',
                className: 'pill',
                onClick: () => {
                    selectedPhoto = '';
                    photoUrlInput.value = '';
                    updateSubmitState();
                },
            }, 'Clear photo'),
        ]),
    ]);

    const swatchRow = el('div', { className: 'preset-swatches', 'aria-label': 'Background color presets' });

    function updateSwatchUI() {
        for (const btn of swatchRow.querySelectorAll('button')) {
            btn.classList.toggle('active', btn.dataset.preset === selectedBg);
        }
    }

    for (const preset of BG_PRESETS) {
        swatchRow.appendChild(el('button', {
            type: 'button',
            className: `swatch-btn ${preset.key || ''}${selectedBg === preset.key ? ' active' : ''}`,
            dataset: { preset: preset.key },
            title: preset.label,
            'aria-label': `Background ${preset.label}`,
            onClick: () => {
                selectedBg = preset.key;
                if (selectedBg) {
                    selectedPhoto = '';
                    photoUrlInput.value = '';
                }
                updateSwatchUI();
            },
        }));
    }

    function updateSubmitState() {
        charCount.textContent = `${textarea.value.length}/500`;
        submitBtn.disabled = !textarea.value.trim() && !photoUrlInput.value.trim();
    }

    textarea.addEventListener('input', updateSubmitState);
    photoUrlInput.addEventListener('input', () => {
        selectedPhoto = photoUrlInput.value.trim();
        updateSubmitState();
    });
    updateSubmitState();

    const form = el('form', {
        onSubmit: (event) => {
            event.preventDefault();
            errorMsg.classList.add('hidden');
            const imgVal = photoUrlInput.value.trim();
            if (imgVal && !isSafeImageUrl(imgVal)) {
                errorMsg.textContent = 'Please provide a valid relative ./images/ or https:// image URL.';
                errorMsg.classList.remove('hidden');
                return;
            }
            if (editPost) {
                const res = store.editPost(editPost.id, {
                    text: textarea.value,
                    privacy: privacySelect.value,
                    feeling: feelingSelect.value,
                });
                if (!res.ok) {
                    errorMsg.textContent = res.error || 'Unable to update post.';
                    errorMsg.classList.remove('hidden');
                    return;
                }
                closeModal();
                showToast('Post updated.');
            } else {
                const res = store.createPost({
                    text: textarea.value,
                    image: imgVal,
                    privacy: privacySelect.value,
                    feeling: feelingSelect.value,
                    bgPreset: selectedBg,
                    groupId,
                });
                if (!res.ok) {
                    errorMsg.textContent = res.error;
                    errorMsg.classList.remove('hidden');
                    return;
                }
                closeModal();
                showToast('Post shared to your feed.');
            }
        },
    }, [
        el('div', { className: 'post-author-row', style: 'margin-bottom:12px;' }, [
            avatarEl(me, { size: 'md' }),
            el('div', {}, [
                el('div', { className: 'post-author-name' }, me.name),
                el('div', { style: 'display:flex;gap:6px;margin-top:4px;flex-wrap:wrap;' }, [privacySelect, feelingSelect]),
            ]),
        ]),
        textarea,
        charCount,
        !editPost ? swatchRow : null,
        !editPost ? el('div', { style: 'display:flex;justify-content:space-between;align-items:center;padding:8px 12px;border:1px solid var(--border-subtle);border-radius:8px;margin-bottom:12px;' }, [
            el('span', { style: 'font-weight:600;font-size:14px;' }, 'Add to your post'),
            el('button', {
                type: 'button',
                className: 'btn btn-ghost',
                onClick: () => photoPanel.classList.toggle('hidden'),
            }, [iconSvg('photo', { size: 18, color: '#45bd62' }), 'Photo']),
        ]) : null,
        !editPost ? photoPanel : null,
        errorMsg,
        submitBtn,
    ]);

    openModal({ title: editPost ? 'Edit Post' : 'Create Post', body: form });
}

export function renderComposerTrigger({ groupId = null } = {}) {
    const state = store.getState();
    const me = state.users[state.currentUserId];
    const firstName = me.name.split(' ')[0];

    return el('section', { className: 'card composer-card', 'aria-label': 'Create a post' }, [
        el('div', { className: 'composer-top' }, [
            el('a', { href: '#/profile', 'aria-label': 'Your profile' }, avatarEl(me, { size: 'md' })),
            el('button', {
                type: 'button',
                className: 'composer-trigger',
                onClick: () => openPostComposerModal({ groupId }),
            }, `What's on your mind, ${firstName}?`),
        ]),
        el('div', { className: 'composer-actions' }, [
            el('button', {
                type: 'button',
                className: 'composer-action-btn',
                onClick: () => showToast('Live video simulation available in Watch.'),
            }, [iconSvg('video', { size: 20, color: '#f3425f' }), el('span', {}, 'Live video')]),
            el('button', {
                type: 'button',
                className: 'composer-action-btn',
                onClick: () => openPostComposerModal({ groupId, initialTab: 'photo' }),
            }, [iconSvg('photo', { size: 20, color: '#45bd62' }), el('span', {}, 'Photo/video')]),
            el('button', {
                type: 'button',
                className: 'composer-action-btn',
                onClick: () => openPostComposerModal({ groupId }),
            }, [iconSvg('smile', { size: 20, color: '#f7b928' }), el('span', {}, 'Feeling/activity')]),
        ]),
    ]);
}
