/**
 * Create/Edit Post composer trigger card & modal with multi-photo upload (up to 4),
 * live color-background preview, Tag Friends, Check-in Location, Privacy, and Feelings.
 */

import { store, COMPOSER_DRAFT_KEY } from '../state/store.js';
import { el, avatarEl } from '../utils/dom.js';
import { iconSvg } from '../utils/icons.js';
import { t } from '../utils/i18n.js';
import { openModal, closeModal, showToast } from './modals.js';
import { createImageUploader } from './imageUploader.js';
import { attachMentionAutocomplete } from './mentionMenu.js';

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

function draftSlotKey(uid, groupId) {
    return `${uid}:${groupId || 'feed'}`;
}

function readDraftMap() {
    try {
        const raw = window.localStorage?.getItem(COMPOSER_DRAFT_KEY);
        if (!raw) return {};
        const parsed = JSON.parse(raw);
        return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    } catch {
        return {};
    }
}

function readDraft(uid, groupId) {
    const map = readDraftMap();
    const val = map[draftSlotKey(uid, groupId)];
    return typeof val === 'string' ? val : '';
}

function writeDraft(uid, groupId, text) {
    try {
        const map = readDraftMap();
        const key = draftSlotKey(uid, groupId);
        if (!text.trim()) delete map[key];
        else map[key] = text.slice(0, 500);
        if (Object.keys(map).length === 0) window.localStorage?.removeItem(COMPOSER_DRAFT_KEY);
        else window.localStorage?.setItem(COMPOSER_DRAFT_KEY, JSON.stringify(map));
    } catch {}
}

export function openPostComposerModal({ editPost = null, groupId = null, initialTab = '' } = {}) {
    const state = store.getState();
    const me = state.users[state.currentUserId];
    const friends = Object.values(state.users).filter((u) => state.friendships[u.id] === 'friends');
    const isEditingPoll = Boolean(editPost?.poll);
    const savedDraft = editPost ? '' : readDraft(state.currentUserId, groupId);

    let selectedBg = isEditingPoll ? '' : (editPost?.bgPreset || '');
    const existingImgs = isEditingPoll ? [] : (editPost?.images?.length ? editPost.images : (editPost?.image ? [editPost.image] : []));
    let showUploader = !isEditingPoll && (initialTab === 'photo' || existingImgs.length > 0);
    let showExtras = Boolean(editPost?.location || editPost?.taggedUserIds?.length);
    let showPoll = false;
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

    const initialText = editPost ? (editPost.text || '') : savedDraft;
    const textarea = el('textarea', {
        id: 'composer-textarea',
        className: 'field-textarea',
        rows: '4',
        maxlength: '500',
        placeholder: `What's on your mind, ${me.name.split(' ')[0]}?`,
        'aria-label': 'Post text',
        value: initialText,
    });
    const textareaWrap = el('div', { style: 'position:relative;' }, textarea);

    const draftNotice = savedDraft ? el('div', {
        style: 'display:flex;align-items:center;justify-content:space-between;font-size:12.5px;padding:6px 10px;border-radius:8px;background:var(--bg-input);color:var(--text-secondary);',
    }, [
        el('span', {}, 'Restored saved draft'),
        el('button', {
            type: 'button',
            className: 'btn btn-ghost',
            style: 'min-height:24px;padding:0 8px;font-size:12px;',
            onClick: () => {
                textarea.value = '';
                writeDraft(state.currentUserId, groupId, '');
                draftNotice.remove();
                updateSubmitState();
            },
        }, 'Discard'),
    ]) : null;

    const charCount = el('div', { style: 'text-align:right;font-size:12px;color:var(--text-muted);' }, `${initialText.length}/500`);
    const submitBtn = el('button', { type: 'submit', className: 'btn btn-primary btn-block' }, editPost ? 'Save Changes' : 'Post');
    const errBox = el('div', { className: 'login-error-box hidden', role: 'alert' });

    const pollQuestionInput = el('input', {
        id: 'composer-poll-question',
        type: 'text',
        className: 'field-input',
        placeholder: 'Ask a poll question...',
        'aria-label': 'Poll question',
    });
    const pollOptInputs = [
        el('input', { type: 'text', className: 'field-input', placeholder: 'Option 1', 'aria-label': 'Poll option 1' }),
        el('input', { type: 'text', className: 'field-input', placeholder: 'Option 2', 'aria-label': 'Poll option 2' }),
    ];
    const pollOptsWrap = el('div', { style: 'display:flex;flex-direction:column;gap:6px;' }, pollOptInputs);
    const addPollOptBtn = el('button', {
        type: 'button',
        className: 'btn btn-ghost',
        style: 'align-self:flex-start;min-height:28px;font-size:13px;',
        onClick: () => {
            if (pollOptInputs.length >= 4) return;
            const next = el('input', {
                type: 'text',
                className: 'field-input',
                placeholder: `Option ${pollOptInputs.length + 1}`,
                'aria-label': `Poll option ${pollOptInputs.length + 1}`,
                onInput: updateSubmitState,
            });
            pollOptInputs.push(next);
            pollOptsWrap.appendChild(next);
            if (pollOptInputs.length >= 4) addPollOptBtn.classList.add('hidden');
            next.focus();
        },
    }, '+ Add choice');
    const pollPanel = el('div', { className: 'poll-builder hidden' }, [
        el('div', { style: 'display:flex;justify-content:space-between;align-items:center;' }, [
            el('span', { className: 'field-label', style: 'margin:0;' }, 'Create a Poll'),
            el('button', {
                type: 'button',
                className: 'btn btn-ghost',
                style: 'min-height:26px;font-size:12.5px;',
                onClick: () => { showPoll = false; pollPanel.classList.add('hidden'); updateSubmitState(); },
            }, 'Remove'),
        ]),
        pollQuestionInput,
        pollOptsWrap,
        addPollOptBtn,
    ]);
    pollQuestionInput.addEventListener('input', updateSubmitState);
    pollOptInputs.forEach((inp) => inp.addEventListener('input', updateSubmitState));

    function hasValidPoll() {
        if (!showPoll) return false;
        const filled = pollOptInputs.map((i) => i.value.trim()).filter(Boolean);
        return new Set(filled.map((s) => s.toLowerCase())).size >= 2;
    }

    function applyBgPreview() {
        const hasPhotos = uploader.getValues().length > 0;
        textarea.className = (!hasPhotos && !showPoll && selectedBg) ? `field-textarea composer-bg-preview ${selectedBg}` : 'field-textarea';
    }

    function updateSubmitState(persistDraft = false) {
        const hasText = Boolean(textarea.value.trim());
        const hasImg = uploader.getValues().length > 0;
        submitBtn.disabled = !hasText && !hasImg && !hasValidPoll() && !isEditingPoll;
        charCount.textContent = `${textarea.value.length}/500`;
        if (persistDraft && !editPost) writeDraft(state.currentUserId, groupId, textarea.value);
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
                'aria-pressed': String(taggedIds.has(f.id)),
                onClick: () => {
                    if (taggedIds.has(f.id)) taggedIds.delete(f.id);
                    else taggedIds.add(f.id);
                    btn.classList.toggle('active', taggedIds.has(f.id));
                    btn.setAttribute('aria-pressed', String(taggedIds.has(f.id)));
                },
            }, f.name.split(' ')[0]);
            return btn;
        })),
    ]);

    const swatchRow = el('div', { className: 'preset-swatches' }, BG_PRESETS.map((preset) =>
        el('button', {
            type: 'button',
            className: `swatch-btn ${preset.key}${selectedBg === preset.key ? ' active' : ''}`,
            'aria-pressed': String(selectedBg === preset.key),
            style: preset.key ? '' : 'background:var(--bg-surface);border:2px solid var(--border-strong);',
            title: preset.label,
            'aria-label': `Background theme: ${preset.label}`,
            onClick: (event) => {
                selectedBg = preset.key;
                if (selectedBg) uploader.clear();
                for (const b of swatchRow.querySelectorAll('button')) {
                    b.classList.remove('active');
                    b.setAttribute('aria-pressed', 'false');
                }
                event.currentTarget.classList.add('active');
                event.currentTarget.setAttribute('aria-pressed', 'true');
                updateSubmitState();
            },
        })
    ));

    textarea.addEventListener('input', () => {
        if (draftNotice && draftNotice.isConnected) draftNotice.remove();
        updateSubmitState(true);
    });
    updateSubmitState(false);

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
                    images: showPoll ? [] : imgs,
                    image: showPoll ? '' : (imgs[0] || ''),
                    privacy: privacySelect.value,
                    feeling: feelingSelect.value,
                    bgPreset: showPoll ? '' : selectedBg,
                    groupId,
                    location: locationInput.value,
                    taggedUserIds: Array.from(taggedIds),
                    poll: showPoll ? { question: pollQuestionInput.value, options: pollOptInputs.map((i) => i.value) } : null,
                });
                if (!res.ok) {
                    errBox.textContent = res.error || 'Write something or attach a photo.';
                    errBox.classList.remove('hidden');
                    return;
                }
                writeDraft(state.currentUserId, groupId, '');
                closeModal();
                showToast('Post published to your feed.');
            }
        },
    }, [
        errBox,
        draftNotice,
        el('div', { className: 'post-author-row' }, [
            avatarEl(me, { size: 'md' }),
            el('div', {}, [
                el('div', { className: 'post-author-name' }, me.name),
                el('div', { style: 'display:flex;gap:6px;margin-top:4px;flex-wrap:wrap;' }, [privacySelect, feelingSelect]),
            ]),
        ]),
        textareaWrap,
        charCount,
        !isEditingPoll ? swatchRow : null,
        el('div', { style: 'display:flex;align-items:center;justify-content:space-between;padding:8px 12px;border:1px solid var(--border-subtle);border-radius:8px;gap:6px;flex-wrap:wrap;' }, [
            el('span', { style: 'font-size:13.5px;font-weight:600;' }, 'Add to your post'),
            el('div', { style: 'display:flex;gap:4px;' }, [
                !isEditingPoll ? el('button', {
                    type: 'button',
                    className: 'btn btn-ghost',
                    style: 'min-height:32px;padding:0 8px;',
                    onClick: () => {
                        showUploader = !showUploader;
                        if (showUploader && showPoll) { showPoll = false; pollPanel.classList.add('hidden'); }
                        uploaderWrap.classList.toggle('hidden', !showUploader);
                        updateSubmitState();
                    },
                }, [iconSvg('photo', { size: 17, color: '#45bd62' }), el('span', {}, 'Photos')]) : null,
                !editPost ? el('button', {
                    type: 'button',
                    id: 'composer-poll-toggle',
                    className: 'btn btn-ghost',
                    style: 'min-height:32px;padding:0 8px;',
                    onClick: () => {
                        showPoll = !showPoll;
                        if (showPoll) {
                            showUploader = false;
                            uploaderWrap.classList.add('hidden');
                            uploader.clear();
                            selectedBg = '';
                        }
                        pollPanel.classList.toggle('hidden', !showPoll);
                        updateSubmitState();
                        if (showPoll) pollQuestionInput.focus();
                    },
                }, [iconSvg('poll', { size: 17, color: '#f7b928' }), el('span', {}, 'Poll')]) : null,
                el('button', {
                    type: 'button',
                    className: 'btn btn-ghost',
                    style: 'min-height:32px;padding:0 8px;',
                    onClick: () => { showExtras = !showExtras; extrasPanel.classList.toggle('hidden', !showExtras); },
                }, [iconSvg('tag', { size: 17, color: '#0866ff' }), el('span', {}, 'Tag / Place')]),
            ]),
        ]),
        pollPanel,
        uploaderWrap,
        extrasPanel,
        submitBtn,
    ]);

    attachMentionAutocomplete(textarea, () => Object.values(state.users).filter((u) => u.id !== state.currentUserId));
    openModal({ title: editPost ? 'Edit Post' : 'Create Post', body: form });
    if (initialTab === 'feeling') feelingSelect.focus();
    else textarea.focus();
}

export function renderComposerTrigger(groupId = null) {
    const state = store.getState();
    const locale = state.locale || 'en';
    const me = state.users[state.currentUserId];

    return el('section', { className: 'card composer-card', 'aria-label': 'Create a post' }, [
        el('div', { className: 'composer-top' }, [
            el('a', { href: '#/profile' }, avatarEl(me, { size: 'md' })),
            el('button', {
                type: 'button',
                id: 'open-composer-trigger',
                className: 'composer-trigger',
                onClick: () => openPostComposerModal({ groupId }),
            }, t('composerPrompt', { name: me.name.split(' ')[0] }, locale)),
        ]),
        el('div', { className: 'composer-actions' }, [
            el('button', { type: 'button', className: 'composer-action-btn', onClick: () => showToast('Live video preview is simulated in Watch & Gaming.') }, [
                iconSvg('video', { size: 20, color: '#f3425f' }), el('span', {}, t('liveVideo', {}, locale)),
            ]),
            el('button', { type: 'button', className: 'composer-action-btn', onClick: () => openPostComposerModal({ groupId, initialTab: 'photo' }) }, [
                iconSvg('photo', { size: 20, color: '#45bd62' }), el('span', {}, t('photoVideo', {}, locale)),
            ]),
            el('button', { type: 'button', className: 'composer-action-btn', onClick: () => openPostComposerModal({ groupId, initialTab: 'feeling' }) }, [
                iconSvg('smile', { size: 20, color: '#f7b928' }), el('span', {}, t('feelingActivity', {}, locale)),
            ]),
        ]),
    ]);
}
