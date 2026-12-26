/**
 * Create/Edit Post composer trigger card & modal with native photo upload,
 * Tag Friends, Check-in Location, Privacy, Feelings, and Color Background presets.
 */

import { store } from '../state/store.js';
import { el, avatarEl } from '../utils/dom.js';
import { iconSvg } from '../utils/icons.js';
import { openModal, closeModal, showToast } from './modals.js';
import { createImageUploader } from './imageUploader.js';

const BG_PRESETS = [
    { key: '', label: 'Default' },
    { key: 'bg-preset-blue', label: 'Ocean' },
    { key: 'bg-preset-sunset', label: 'Sunset' },
    { key: 'bg-preset-violet', label: 'Violet' },
    { key: 'bg-preset-emerald', label: 'Emerald' },
    { key: 'bg-preset-midnight', label: 'Midnight' },
    { key: 'bg-preset-gold', label: 'Gold' },
];

const FEELINGS = ['', 'happy', 'excited', 'grateful', 'motivated', 'relaxed', 'blessed'];

export function openPostComposerModal({ editPost = null, groupId = null, initialTab = '' } = {}) {
    const state = store.getState();
    const me = state.users[state.currentUserId];
    const friends = Object.values(state.users).filter((u) => state.friendships[u.id] === 'friends');

    let selectedBg = editPost?.bgPreset || '';
    let showUploader = initialTab === 'photo' || Boolean(editPost?.image);
    let showExtras = false;
    const taggedIds = new Set(editPost?.taggedUserIds || []);

    const privacySelect = el('select', { className: 'field-select', 'aria-label': 'Post audience', style: 'width:auto;padding:4px 8px;font-size:13px;' }, [
        el('option', { value: 'public' }, 'Public'),
        el('option', { value: 'friends' }, 'Friends'),
        el('option', { value: 'only_me' }, 'Only me'),
    ]);
    privacySelect.value = editPost?.privacy || state.settings?.defaultPrivacy || 'public';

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

    const locationInput = el('input', {
        type: 'text',
        className: 'field-input',
        placeholder: 'Check in location (e.g., Salcedo Park, Makati)',
        value: editPost?.location || '',
        'aria-label': 'Check in location',
    });

    const extrasPanel = el('div', { className: 'hidden', style: 'margin:8px 0;display:flex;flex-direction:column;gap:8px;' }, [
        locationInput,
        el('div', { className: 'field-label' }, 'Tag friends'),
        el('div', { className: 'feed-filter-pills' }, friends.map((f) => el('button', {
            type: 'button',
            className: `pill${taggedIds.has(f.id) ? ' active' : ''}`,
            onClick: (event) => {
                if (taggedIds.has(f.id)) taggedIds.delete(f.id);
                else taggedIds.add(f.id);
                event.currentTarget.classList.toggle('active', taggedIds.has(f.id));
            },
        }, f.name.split(' ')[0]))),
    ]);

    const charCount = el('div', { className: 'search-result-meta', style: 'text-align:right;margin-bottom:8px;' }, `${(editPost?.text || '').length}/500`);
    const errorMsg = el('div', { className: 'field-error hidden', role: 'alert' });
    const submitBtn = el('button', { type: 'submit', className: 'btn btn-primary btn-block' }, editPost ? 'Save Changes' : 'Post');

    const uploader = createImageUploader({
        initialValue: editPost?.image || '',
        label: 'Add Photos/Videos',
        subtitle: 'Click to upload from your device or drag and drop',
        inputId: 'post-photo-file-input',
        onChange: (val) => {
            if (val) { selectedBg = ''; updateSwatchUI(); }
            updateSubmitState();
        },
    });

    const uploaderWrap = el('div', { className: showUploader ? '' : 'hidden' }, uploader.node);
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
                if (selectedBg) uploader.clear();
                updateSwatchUI();
            },
        }));
    }

    function updateSubmitState() {
        charCount.textContent = `${textarea.value.length}/500`;
        submitBtn.disabled = !textarea.value.trim() && !uploader.getValue();
    }

    textarea.addEventListener('input', updateSubmitState);
    updateSubmitState();

    const form = el('form', {
        onSubmit: (event) => {
            event.preventDefault();
            errorMsg.classList.add('hidden');
            if (editPost) {
                const res = store.editPost(editPost.id, { text: textarea.value, privacy: privacySelect.value, feeling: feelingSelect.value });
                if (!res.ok) { errorMsg.textContent = res.error || 'Unable to update post.'; errorMsg.classList.remove('hidden'); return; }
                closeModal();
                showToast('Post updated.');
            } else {
                const res = store.createPost({
                    text: textarea.value,
                    image: uploader.getValue(),
                    privacy: privacySelect.value,
                    feeling: feelingSelect.value,
                    bgPreset: selectedBg,
                    groupId,
                    location: locationInput.value,
                    taggedUserIds: Array.from(taggedIds),
                });
                if (!res.ok) { errorMsg.textContent = res.error; errorMsg.classList.remove('hidden'); return; }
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
        !editPost ? el('div', { style: 'display:flex;justify-content:space-between;align-items:center;padding:8px 12px;border:1px solid var(--border-subtle);border-radius:8px;margin-bottom:10px;flex-wrap:wrap;gap:6px;' }, [
            el('span', { style: 'font-weight:600;font-size:14px;' }, 'Add to your post'),
            el('div', { style: 'display:flex;gap:4px;' }, [
                el('button', { type: 'button', className: 'btn btn-ghost', onClick: () => { showUploader = !showUploader; uploaderWrap.classList.toggle('hidden', !showUploader); } }, [iconSvg('photo', { size: 18, color: '#45bd62' }), 'Photo']),
                el('button', { type: 'button', className: 'btn btn-ghost', onClick: () => { showExtras = !showExtras; extrasPanel.classList.toggle('hidden', !showExtras); } }, [iconSvg('tag', { size: 17, color: '#0866ff' }), 'Tag / Check-in']),
            ]),
        ]) : null,
        !editPost ? uploaderWrap : null,
        !editPost ? extrasPanel : null,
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
            el('button', { type: 'button', className: 'composer-trigger', onClick: () => openPostComposerModal({ groupId }) }, `What's on your mind, ${firstName}?`),
        ]),
        el('div', { className: 'composer-actions' }, [
            el('button', { type: 'button', className: 'composer-action-btn', onClick: () => showToast('Live streams are available in Watch and Gaming.') }, [iconSvg('video', { size: 20, color: '#f3425f' }), el('span', {}, 'Live video')]),
            el('button', { type: 'button', className: 'composer-action-btn', onClick: () => openPostComposerModal({ groupId, initialTab: 'photo' }) }, [iconSvg('photo', { size: 20, color: '#45bd62' }), el('span', {}, 'Photo/video')]),
            el('button', { type: 'button', className: 'composer-action-btn', onClick: () => openPostComposerModal({ groupId }) }, [iconSvg('smile', { size: 20, color: '#f7b928' }), el('span', {}, 'Feeling/activity')]),
        ]),
    ]);
}
