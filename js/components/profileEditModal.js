/**
 * Full Edit Profile Modal: native avatar & cover photo upload, bio, work, education,
 * location, relationship status, and hobbies with explicit label-for associations and validation.
 */

import { store } from '../state/store.js';
import { el } from '../utils/dom.js';
import { pruneUnusedMedia } from '../utils/mediaStore.js';
import { openModal, closeModal, showToast } from './modals.js';
import { createImageUploader } from './imageUploader.js';

export function openEditProfileModal() {
    const state = store.getState();
    const me = state.users[state.currentUserId];

    const avatarUploader = createImageUploader({
        initialValue: me.avatar,
        label: 'Update Profile Picture',
        subtitle: 'Upload a square photo',
        inputId: 'profile-avatar-upload',
    });

    const coverUploader = createImageUploader({
        initialValue: me.cover,
        label: 'Update Cover Photo',
        subtitle: 'Upload a wide cover banner',
        inputId: 'profile-cover-upload',
    });

    const errBox = el('div', { className: 'login-error-box hidden', role: 'alert' });
    const nameInput = el('input', { id: 'prof-edit-name', type: 'text', className: 'field-input', value: me.name || '', required: true });
    const bioInput = el('textarea', { id: 'prof-edit-bio', className: 'field-textarea', rows: '2', value: me.bio || '' });
    const workInput = el('input', { id: 'prof-edit-work', type: 'text', className: 'field-input', value: me.work || '' });
    const eduInput = el('input', { id: 'prof-edit-edu', type: 'text', className: 'field-input', value: me.education || '' });
    const locInput = el('input', { id: 'prof-edit-loc', type: 'text', className: 'field-input', value: me.location || '' });
    const relSel = el('select', { id: 'prof-edit-rel', className: 'field-select' }, [
        '', 'Single', 'In a relationship', 'Engaged', 'Married', 'Prefer not to say',
    ].map((opt) => el('option', { value: opt }, opt || 'Select relationship status')));
    relSel.value = me.relationship || '';

    const hobbiesInput = el('input', {
        id: 'prof-edit-hobbies',
        type: 'text',
        className: 'field-input',
        placeholder: 'Coffee, Photography, Running, Baking (comma separated)',
        value: (me.hobbies || []).join(', '),
    });

    const form = el('form', {
        className: 'login-form',
        novalidate: true,
        onSubmit: (event) => {
            event.preventDefault();
            errBox.classList.add('hidden');
            const res = store.updateFullProfile({
                name: nameInput.value,
                bio: bioInput.value,
                work: workInput.value,
                education: eduInput.value,
                location: locInput.value,
                relationship: relSel.value,
                hobbies: hobbiesInput.value.split(','),
                avatar: avatarUploader.getValue(),
                cover: coverUploader.getValue(),
            });
            if (!res.ok) {
                errBox.textContent = res.error || 'Name must be at least 2 characters.';
                errBox.classList.remove('hidden');
                nameInput.focus();
                return;
            }
            closeModal();
            showToast('Profile updated!');
        },
    }, [
        errBox,
        el('div', { className: 'field-label' }, 'Profile Picture'),
        avatarUploader.node,
        el('div', { className: 'field-label' }, 'Cover Photo'),
        coverUploader.node,
        el('div', {}, [el('label', { for: 'prof-edit-name', className: 'field-label' }, 'Name'), nameInput]),
        el('div', {}, [el('label', { for: 'prof-edit-bio', className: 'field-label' }, 'Bio'), bioInput]),
        el('div', { className: 'signup-grid' }, [
            el('div', {}, [el('label', { for: 'prof-edit-work', className: 'field-label' }, 'Work'), workInput]),
            el('div', {}, [el('label', { for: 'prof-edit-edu', className: 'field-label' }, 'Education'), eduInput]),
        ]),
        el('div', { className: 'signup-grid' }, [
            el('div', {}, [el('label', { for: 'prof-edit-loc', className: 'field-label' }, 'Location'), locInput]),
            el('div', {}, [el('label', { for: 'prof-edit-rel', className: 'field-label' }, 'Relationship'), relSel]),
        ]),
        el('div', {}, [el('label', { for: 'prof-edit-hobbies', className: 'field-label' }, 'Hobbies'), hobbiesInput]),
        el('button', { type: 'submit', className: 'btn btn-primary btn-block' }, 'Save Profile'),
    ]);

    openModal({
        title: 'Edit Profile',
        body: form,
        onClose: () => pruneUnusedMedia(store.getState()).catch(() => {}),
    });
}
