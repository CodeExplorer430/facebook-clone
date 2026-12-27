/**
 * Demo Sandbox entry page controller:
 * One-click Demo Persona launcher, Create Demo Profile modal (zero credential inputs),
 * and About Demo Sandbox info modal.
 */

import { store } from './state/store.js';
import { el } from './utils/dom.js';
import { openModal, closeModal, showToast } from './components/modals.js';

const DEMO_PERSONAS = {
    john: {
        name: 'John Doe',
        email: 'john.doe@example.com',
        work: 'Product Engineer at Northstar Labs',
        location: 'Makati, Metro Manila',
    },
    maya: {
        name: 'Maya Santos',
        email: 'maya.santos@example.com',
        work: 'Frontend Designer at Studio Sol',
        location: 'BGC, Taguig',
    },
    alex: {
        name: 'Alex Rivera',
        email: 'alex.rivera@example.com',
        work: 'Documentary Photographer & Coffee Roaster',
        location: 'Quezon City, Metro Manila',
    },
};

function applyTheme() {
    document.documentElement.dataset.theme = store.getState().theme;
}

function showError(box, message, inputEl) {
    box.textContent = message;
    box.classList.remove('hidden');
    if (inputEl) {
        inputEl.setAttribute('aria-invalid', 'true');
        inputEl.focus();
    }
}

function clearErrors(box, inputs) {
    box.textContent = '';
    box.classList.add('hidden');
    for (const input of inputs) input.removeAttribute('aria-invalid');
}

function openCreateDemoProfileModal() {
    const errorBox = el('div', { className: 'login-error-box hidden', role: 'alert' });
    const firstInput = el('input', {
        type: 'text',
        className: 'field-input',
        placeholder: 'Demo first name (e.g., Jordan)',
        required: true,
        'aria-label': 'Demo first name',
    });
    const lastInput = el('input', {
        type: 'text',
        className: 'field-input',
        placeholder: 'Demo last name (e.g., Lee)',
        required: true,
        'aria-label': 'Demo last name',
    });
    const workInput = el('input', {
        type: 'text',
        className: 'field-input',
        placeholder: 'Demo role or bio (optional)',
        'aria-label': 'Demo role or bio',
    });

    const form = el('form', {
        className: 'login-form',
        novalidate: true,
        onSubmit: (event) => {
            event.preventDefault();
            clearErrors(errorBox, [firstInput, lastInput]);
            if (!firstInput.value.trim() || !lastInput.value.trim()) {
                showError(
                    errorBox,
                    'Please enter both a demo first and last name.',
                    !firstInput.value.trim() ? firstInput : lastInput
                );
                return;
            }
            const res = store.signup({
                firstName: firstInput.value,
                lastName: lastInput.value,
                contact: 'demo.profile@example.com',
            });
            if (!res.ok) {
                showError(errorBox, res.error, firstInput);
                return;
            }
            if (workInput.value.trim()) {
                store.updateFullProfile({ work: workInput.value.trim() });
            }
            closeModal();
            window.location.href = './home.html#/feed';
        },
    }, [
        el('p', { className: 'search-result-meta' }, 'Customize a local demo display name stored only in your browser. No email, phone, or password is collected.'),
        errorBox,
        el('div', { className: 'signup-grid' }, [firstInput, lastInput]),
        workInput,
        el('button', { type: 'submit', className: 'btn btn-success btn-block' }, 'Launch Demo Profile'),
    ]);

    openModal({ title: 'Create Demo Profile', body: form });
}

function openAboutSandboxModal() {
    const body = el('div', { className: 'login-form' }, [
        el('p', { style: 'font-size:14.5px;line-height:1.5;' },
            'This is an open-source educational frontend portfolio project demonstrating a responsive social media web UI built purely with vanilla HTML5, CSS3, and native ES Module JavaScript.'
        ),
        el('p', { style: 'font-size:14px;line-height:1.5;color:var(--text-secondary);' },
            'There is no backend server, no account authentication, no password collection, and no external network transmission. All posts, reactions, chats, and settings live locally in your browser localStorage and can be reset anytime.'
        ),
        el('div', { className: 'modal-footer' }, [
            el('a', {
                href: 'https://github.com/CodeExplorer430/facebook-clone',
                target: '_blank',
                rel: 'noopener noreferrer',
                className: 'btn btn-secondary',
            }, 'Inspect Source on GitHub'),
            el('button', { type: 'button', className: 'btn btn-primary', onClick: closeModal }, 'Got It'),
        ]),
    ]);

    openModal({ title: 'About this Demo Sandbox', body });
}

function init() {
    applyTheme();
    let activeKey = 'john';

    const previewEl = document.getElementById('demo-account-preview');
    const demoBtn = document.getElementById('demo-login-btn');
    const signupBtn = document.getElementById('open-signup-btn');
    const aboutBtn = document.getElementById('about-sandbox-btn');
    const langList = document.getElementById('language-list');
    const personaButtons = Array.from(document.querySelectorAll('[data-persona]'));

    function selectPersona(key) {
        if (!DEMO_PERSONAS[key]) return;
        activeKey = key;
        const p = DEMO_PERSONAS[key];
        for (const btn of personaButtons) {
            btn.classList.toggle('active', btn.dataset.persona === key);
        }
        if (previewEl) previewEl.textContent = `${p.name} · ${p.email}`;
        if (demoBtn) demoBtn.textContent = `Enter Demo as ${p.name}`;
    }

    for (const btn of personaButtons) {
        btn.addEventListener('click', () => selectPersona(btn.dataset.persona));
    }

    demoBtn?.addEventListener('click', () => {
        const persona = DEMO_PERSONAS[activeKey] || DEMO_PERSONAS.john;
        store.login(persona.email);
        store.updateFullProfile({
            name: persona.name,
            work: persona.work,
            location: persona.location,
        });
        window.location.href = './home.html#/feed';
    });

    signupBtn?.addEventListener('click', openCreateDemoProfileModal);
    aboutBtn?.addEventListener('click', openAboutSandboxModal);

    langList?.addEventListener('click', (event) => {
        const link = event.target.closest('a[data-lang]');
        if (!link) return;
        event.preventDefault();
        for (const item of langList.querySelectorAll('a')) item.classList.remove('active');
        link.classList.add('active');
        showToast(`Display language set to ${link.dataset.lang} (demo UI remains English).`);
    });
}

document.addEventListener('DOMContentLoaded', init);
