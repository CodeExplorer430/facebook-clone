/**
 * Full Edit Profile Modal: native avatar & cover photo upload, bio, work, education,
 * location, relationship status, and hobbies.
 */

import { store } from '../state/store.js';
import { el } from '../utils/dom.js';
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

    const nameInput = el('input', { type: 'text', className: 'field-input', value: me.name || '', required: true, 'aria-label': 'Full name' });
    const bioInput = el('textarea', { className: 'field-textarea', rows: '2', value: me.bio || '', 'aria-label': 'Bio' });
    const workInput = el('input', { type: 'text', className: 'field-input', value: me.work || '', 'aria-label': 'Work' });
    const eduInput = el('input', { type: 'text', className: 'field-input', value: me.education || '', 'aria-label': 'Education' });
    const locInput = el('input', { type: 'text', className: 'field-input', value: me.location || '', 'aria-label': 'Location' });
    const relSel = el('select', { className: 'field-select', 'aria-label': 'Relationship status' }, [
        '', 'Single', 'In a relationship', 'Engaged', 'Married', 'Prefer not to say',
    ].map((opt) => el('option', { value: opt }, opt || 'Select relationship status')));
    relSel.value = me.relationship || '';

    const hobbiesInput = el('input', {
        type: 'text',
        className: 'field-input',
        placeholder: 'Coffee, Photography, Running, Baking (comma separated)',
        value: (me.hobbies || ['Photography', 'Espresso', 'Hiking']).join(', '),
        'aria-label': 'Hobbies',
    });

    const form = el('form', {
        className: 'login-form',
        onSubmit: (event) => {
            event.preventDefault();
            store.updateFullProfile({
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
            closeModal();
            showToast('Profile updated!');
        },
    }, [
        el('div', { className: 'field-label' }, 'Profile Picture'),
        avatarUploader.node,
        el('div', { className: 'field-label' }, 'Cover Photo'),
        coverUploader.node,
        el('div', {}, [el('label', { className: 'field-label' }, 'Name'), nameInput]),
        el('div', {}, [el('label', { className: 'field-label' }, 'Bio'), bioInput]),
        el('div', { className: 'signup-grid' }, [
            el('div', {}, [el('label', { className: 'field-label' }, 'Work'), workInput]),
            el('div', {}, [el('label', { className: 'field-label' }, 'Education'), eduInput]),
        ]),
        el('div', { className: 'signup-grid' }, [
            el('div', {}, [el('label', { className: 'field-label' }, 'Location'), locInput]),
            el('div', {}, [el('label', { className: 'field-label' }, 'Relationship'), relSel]),
        ]),
        el('div', {}, [el('label', { className: 'field-label' }, 'Hobbies'), hobbiesInput]),
        el('button', { type: 'submit', className: 'btn btn-primary btn-block' }, 'Save Profile'),
    ]);

    openModal({ title: 'Edit Profile', body: form });
}
