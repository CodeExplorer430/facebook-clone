/**
 * Create/Edit Post composer trigger card & modal with multi-photo upload (up to 4),
 * live color-background preview, Tag Friends, Check-in Location, Privacy, and Feelings.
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
    const existingImgs = editPost?.images?.length ? editPost.images : (editPost?.image ? [editPost.image] : []);
    let showUploader = initialTab === 'photo' || existingImgs.length > 0;
    let showExtras = Boolean(editPost?.location || editPost?.taggedUserIds?.length);
    const taggedIds = new Set(editPost?.taggedUserIds || []);

    const privacySelect = el('select', { className: 'field-select', 'aria-label': 'Post audience', style: 'width:auto;padding:4px 8px;font-size:13px;' }, [
        el('option', { value: 'public' }, 'Public'),
        el('option', { value: 'friends' }, 'Friends'),
        el('option', { value: 'only_me' }, 'Only me'),
    ]);
    privacySelect.value = editPost?.privacy || state.settings?.defaultPrivacy || 'public';

    const feelingSelect = el('select', { className: 'field-select', 'aria-label': 'Feeling', style: 'width:auto;padding:4px 8px;font-size:13px;' },
        FEELINGS.map((f) => el('option', { value: f }, f ? `Feeling ${f}` : 'Add feeling'))
    );
    feelingSelect.value = editPost?.feeling || '';

    const locationInput = el('input', {
        type: 'text',
        className: 'field-input',
        placeholder: 'Check in location (e.g., Salcedo Village, Makati)',
        value: editPost?.location || '',
        'aria-label': 'Check in location',
    });

    const textarea = el('textarea', {
        id: 'composer-textarea',
        className: 'field-textarea',
        rows: '4',
        maxlength: '500',
        placeholder: `What's on your mind, ${me.name.split(' ')[0]}?`,
        'aria-label': 'Post text',
        value: editPost?.text || '',
    });

    const charCount = el('div', { style: 'text-align:right;font-size:12px;color:var(--text-muted);' }, `${(editPost?.text || '').length}/500`);
    const submitBtn = el('button', { type: 'submit', className: 'btn btn-primary btn-block' }, editPost ? 'Save Changes' : 'Post');
    const errBox = el('div', { className: 'login-error-box hidden', role: 'alert' });

    function applyBgPreview() {
        const hasPhotos = uploader.getValues().length > 0;
        textarea.className = (!hasPhotos && selectedBg) ? `field-textarea composer-bg-preview ${selectedBg}` : 'field-textarea';
    }

    function updateSubmitState() {
        const hasText = Boolean(textarea.value.trim());
        const hasImg = uploader.getValues().length > 0;
        submitBtn.disabled = !hasText && !hasImg;
        charCount.textContent = `${textarea.value.length}/500`;
        applyBgPreview();
    }

    const uploader = createImageUploader({
        initialValues: existingImgs,
        multiple: true,
        maxFiles: 4,
        label: 'Add Photos (up to 4)',
        subtitle: 'Drag and drop or choose photos from your device',
        inputId: 'post-photo-file-input',
        onChange: () => {
            if (uploader.getValues().length > 0) selectedBg = '';
            updateSubmitState();
        },
    });
    const uploaderWrap = el('div', { className: showUploader ? '' : 'hidden' }, uploader.node);

    const extrasPanel = el('div', { className: showExtras ? '' : 'hidden', style: 'display:flex;flex-direction:column;gap:8px;' }, [
        locationInput,
        el('div', { className: 'field-label' }, 'Tag friends'),
        el('div', { className: 'feed-filter-pills' }, friends.map((f) => {
            const btn = el('button', {
                type: 'button',
                className: `pill${taggedIds.has(f.id) ? ' active' : ''}`,
                onClick: () => {
                    if (taggedIds.has(f.id)) taggedIds.delete(f.id);
                    else taggedIds.add(f.id);
                    btn.classList.toggle('active', taggedIds.has(f.id));
                },
            }, f.name.split(' ')[0]);
            return btn;
        })),
    ]);

    const swatchRow = el('div', { className: 'preset-swatches' }, BG_PRESETS.map((preset) =>
        el('button', {
            type: 'button',
            className: `swatch-btn ${preset.key}${selectedBg === preset.key ? ' active' : ''}`,
            style: preset.key ? '' : 'background:var(--bg-surface);border:2px solid var(--border-strong);',
            title: preset.label,
            'aria-label': `Background theme: ${preset.label}`,
            onClick: (event) => {
                selectedBg = preset.key;
                if (selectedBg) uploader.clear();
                for (const b of swatchRow.querySelectorAll('button')) b.classList.remove('active');
                event.currentTarget.classList.add('active');
                updateSubmitState();
            },
        })
    ));

    textarea.addEventListener('input', updateSubmitState);
    updateSubmitState();

    const form = el('form', {
        className: 'login-form',
        onSubmit: (event) => {
            event.preventDefault();
            errBox.classList.add('hidden');
            const imgs = uploader.getValues();
            if (editPost) {
                const res = store.editPost(editPost.id, {
                    text: textarea.value,
                    privacy: privacySelect.value,
                    feeling: feelingSelect.value,
                    images: imgs,
                    bgPreset: selectedBg,
                    location: locationInput.value,
                    taggedUserIds: Array.from(taggedIds),
                });
                if (!res.ok) {
                    errBox.textContent = res.error || 'Could not update post.';
                    errBox.classList.remove('hidden');
                    return;
                }
                closeModal();
                showToast('Post updated.');
            } else {
                const res = store.createPost({
                    text: textarea.value,
                    images: imgs,
                    image: imgs[0] || '',
                    privacy: privacySelect.value,
                    feeling: feelingSelect.value,
                    bgPreset: selectedBg,
                    groupId,
                    location: locationInput.value,
                    taggedUserIds: Array.from(taggedIds),
                });
                if (!res.ok) {
                    errBox.textContent = res.error || 'Write something or attach a photo.';
                    errBox.classList.remove('hidden');
                    return;
                }
                closeModal();
                showToast('Post published to your feed.');
            }
        },
    }, [
        errBox,
        el('div', { className: 'post-author-row' }, [
            avatarEl(me, { size: 'md' }),
            el('div', {}, [
                el('div', { className: 'post-author-name' }, me.name),
                el('div', { style: 'display:flex;gap:6px;margin-top:4px;flex-wrap:wrap;' }, [privacySelect, feelingSelect]),
            ]),
        ]),
        textarea,
        charCount,
        swatchRow,
        el('div', { style: 'display:flex;align-items:center;justify-content:space-between;padding:8px 12px;border:1px solid var(--border-subtle);border-radius:8px;gap:6px;flex-wrap:wrap;' }, [
            el('span', { style: 'font-size:13.5px;font-weight:600;' }, 'Add to your post'),
            el('div', { style: 'display:flex;gap:4px;' }, [
                el('button', {
                    type: 'button',
                    className: 'btn btn-ghost',
                    style: 'min-height:32px;padding:0 8px;',
                    onClick: () => { showUploader = !showUploader; uploaderWrap.classList.toggle('hidden', !showUploader); },
                }, [iconSvg('photo', { size: 17, color: '#45bd62' }), el('span', {}, 'Photos')]),
                el('button', {
                    type: 'button',
                    className: 'btn btn-ghost',
                    style: 'min-height:32px;padding:0 8px;',
                    onClick: () => { showExtras = !showExtras; extrasPanel.classList.toggle('hidden', !showExtras); },
                }, [iconSvg('tag', { size: 17, color: '#0866ff' }), el('span', {}, 'Tag / Place')]),
            ]),
        ]),
        uploaderWrap,
        extrasPanel,
        submitBtn,
    ]);

    openModal({ title: editPost ? 'Edit Post' : 'Create Post', body: form });
    if (initialTab === 'feeling') feelingSelect.focus();
}

export function renderComposerTrigger(groupId = null) {
    const state = store.getState();
    const me = state.users[state.currentUserId];

    return el('section', { className: 'card composer-card', 'aria-label': 'Create a post' }, [
        el('div', { className: 'composer-top' }, [
            el('a', { href: '#/profile' }, avatarEl(me, { size: 'md' })),
            el('button', {
                type: 'button',
                id: 'open-composer-trigger',
                className: 'composer-trigger',
                onClick: () => openPostComposerModal({ groupId }),
            }, `What's on your mind, ${me.name.split(' ')[0]}?`),
        ]),
        el('div', { className: 'composer-actions' }, [
            el('button', { type: 'button', className: 'composer-action-btn', onClick: () => showToast('Live video preview is simulated in Watch & Gaming.') }, [
                iconSvg('video', { size: 20, color: '#f3425f' }), el('span', {}, 'Live video'),
            ]),
            el('button', { type: 'button', className: 'composer-action-btn', onClick: () => openPostComposerModal({ groupId, initialTab: 'photo' }) }, [
                iconSvg('photo', { size: 20, color: '#45bd62' }), el('span', {}, 'Photo/video'),
            ]),
            el('button', { type: 'button', className: 'composer-action-btn', onClick: () => openPostComposerModal({ groupId, initialTab: 'feeling' }) }, [
                iconSvg('smile', { size: 20, color: '#f7b928' }), el('span', {}, 'Feeling/activity'),
            ]),
        ]),
    ]);
}
