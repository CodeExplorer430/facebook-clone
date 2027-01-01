/**
 * Demo login page controller: validation, password visibility toggle, Demo Login,
 * Sign-Up & simulated Recovery modals. Zero network transmission; passwords are never stored.
 */

import { store } from './state/store.js';
import { el, clear } from './utils/dom.js';
import { iconSvg } from './utils/icons.js';
import { t, mapLangLabelToLocale } from './utils/i18n.js';
import { openModal, closeModal, showToast } from './components/modals.js';

function applyTheme() {
    const state = store.getState();
    const theme = state.theme;
    document.documentElement.dataset.theme = theme;
    document.documentElement.classList.toggle('reduced-motion', Boolean(state.settings?.reducedMotion));
    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) themeMeta.setAttribute('content', theme === 'dark' ? '#242526' : '#0866ff');
}

function registerServiceWorker() {
    if (!('serviceWorker' in navigator)) return;
    if (!['http:', 'https:'].includes(window.location.protocol)) return;
    navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(() => {});
}

function applyLocale() {
    const locale = store.getState().locale || 'en';
    document.documentElement.lang = locale;
    const tagline = document.querySelector('.login-tagline');
    const idInput = document.getElementById('login-identifier');
    const passInput = document.getElementById('login-password');
    const submitBtn = document.querySelector('.btn-login-submit');
    const demoBtn = document.getElementById('demo-login-btn');
    const forgotBtn = document.getElementById('forgot-password-btn');
    const signupBtn = document.getElementById('open-signup-btn');
    const demoNote = document.querySelector('.login-demo-note');
    if (tagline) tagline.textContent = t('loginTagline', {}, locale);
    if (idInput) idInput.placeholder = t('loginIdPlaceholder', {}, locale);
    if (passInput) passInput.placeholder = t('loginPassPlaceholder', {}, locale);
    if (submitBtn) submitBtn.textContent = t('loginSubmit', {}, locale);
    if (demoBtn) demoBtn.textContent = t('loginDemoBtn', {}, locale);
    if (forgotBtn) forgotBtn.textContent = t('loginForgot', {}, locale);
    if (signupBtn) signupBtn.textContent = t('loginCreate', {}, locale);
    if (demoNote) demoNote.textContent = t('loginDemoNote', {}, locale);
    document.querySelectorAll('#language-list a[data-lang]').forEach((a) => {
        const mapped = mapLangLabelToLocale(a.dataset.lang);
        a.classList.toggle('active', mapped === locale);
    });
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

function openSignupModal() {
    const errorBox = el('div', { className: 'login-error-box hidden', role: 'alert' });
    const firstInput = el('input', { type: 'text', className: 'field-input', autocomplete: 'off', placeholder: 'First name', required: true, 'aria-label': 'First name' });
    const lastInput = el('input', { type: 'text', className: 'field-input', autocomplete: 'off', placeholder: 'Last name', required: true, 'aria-label': 'Last name' });
    const contactInput = el('input', { type: 'text', className: 'field-input', autocomplete: 'off', placeholder: 'Demo email or phone (synthetic)', required: true, 'aria-label': 'Demo email or phone' });
    const passInput = el('input', { type: 'password', className: 'field-input', autocomplete: 'off', placeholder: 'Demo password (min 6 chars, not saved)', required: true, 'aria-label': 'Demo password' });

    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const monthSel = el('select', { className: 'field-select', 'aria-label': 'Birth month' }, months.map((m) => el('option', { value: m }, m)));
    const daySel = el('select', { className: 'field-select', 'aria-label': 'Birth day' }, Array.from({ length: 28 }, (_, i) => el('option', { value: i + 1 }, String(i + 1))));
    const yearSel = el('select', { className: 'field-select', 'aria-label': 'Birth year' }, Array.from({ length: 45 }, (_, i) => el('option', { value: 2006 - i }, String(2006 - i))));

    const form = el('form', {
        className: 'login-form',
        autocomplete: 'off',
        novalidate: true,
        onSubmit: (event) => {
            event.preventDefault();
            clearErrors(errorBox, [firstInput, lastInput, contactInput, passInput]);
            if (!firstInput.value.trim() || !lastInput.value.trim()) {
                showError(errorBox, 'Please enter both first and last name.', !firstInput.value.trim() ? firstInput : lastInput);
                return;
            }
            if (!contactInput.value.trim()) {
                showError(errorBox, 'Please enter a synthetic email or phone number.', contactInput);
                return;
            }
            if (passInput.value.length < 6) {
                showError(errorBox, 'Demo password must be at least 6 characters (never stored).', passInput);
                return;
            }
            const res = store.signup({
                firstName: firstInput.value,
                lastName: lastInput.value,
                contact: contactInput.value,
            });
            if (!res.ok) {
                showError(errorBox, res.error, firstInput);
                return;
            }
            closeModal();
            window.location.href = './home.html#/feed';
        },
    }, [
        errorBox,
        el('div', { className: 'signup-grid' }, [firstInput, lastInput]),
        contactInput,
        passInput,
        el('span', { className: 'signup-label' }, 'Birthday'),
        el('div', { className: 'signup-dob-grid' }, [monthSel, daySel, yearSel]),
        el('span', { className: 'signup-label' }, 'Gender'),
        el('div', { className: 'signup-gender-grid' }, ['Female', 'Male', 'Custom'].map((g, idx) =>
            el('label', { className: 'gender-option' }, [
                el('span', {}, g),
                el('input', { type: 'radio', name: 'gender', value: g, checked: idx === 2 }),
            ])
        )),
        el('button', { type: 'submit', className: 'btn btn-success btn-block' }, 'Sign Up'),
    ]);

    openModal({ title: 'Sign Up (Local Demo)', body: form });
}

function openForgotModal() {
    const emailInput = el('input', {
        type: 'text',
        className: 'field-input',
        autocomplete: 'off',
        placeholder: 'Demo email or phone number',
        'aria-label': 'Demo email or phone number for simulated recovery',
    });
    const status = el('p', { className: 'search-result-meta' }, 'Enter any synthetic email or phone number to simulate a local recovery toast.');

    const form = el('form', {
        className: 'login-form',
        autocomplete: 'off',
        onSubmit: (event) => {
            event.preventDefault();
            if (!emailInput.value.trim()) {
                status.textContent = 'Please enter an email or phone number first.';
                return;
            }
            closeModal();
            showToast(`Simulated recovery instructions sent to ${emailInput.value.trim()}.`);
        },
    }, [
        status,
        emailInput,
        el('div', { className: 'modal-footer' }, [
            el('button', { type: 'button', className: 'btn btn-secondary', onClick: closeModal }, 'Cancel'),
            el('button', { type: 'submit', className: 'btn btn-primary' }, 'Search'),
        ]),
    ]);

    openModal({ title: 'Find Your Account (Simulated)', body: form });
}

function init() {
    applyTheme();
    applyLocale();
    registerServiceWorker();
    const form = document.getElementById('login-form');
    const idInput = document.getElementById('login-identifier');
    const passInput = document.getElementById('login-password');
    const errorBox = document.getElementById('login-error');
    const toggleBtn = document.getElementById('toggle-password-btn');
    const demoBtn = document.getElementById('demo-login-btn');
    const signupBtn = document.getElementById('open-signup-btn');
    const forgotBtn = document.getElementById('forgot-password-btn');
    const langList = document.getElementById('language-list');

    if (toggleBtn) {
        toggleBtn.appendChild(iconSvg('eye', { size: 18 }));
        toggleBtn.addEventListener('click', () => {
            const visible = passInput.type === 'text';
            passInput.type = visible ? 'password' : 'text';
            toggleBtn.setAttribute('aria-pressed', String(!visible));
            toggleBtn.setAttribute('aria-label', visible ? 'Show password' : 'Hide password');
            clear(toggleBtn);
            toggleBtn.appendChild(iconSvg(visible ? 'eye' : 'eyeOff', { size: 18 }));
        });
    }

    form?.addEventListener('submit', (event) => {
        event.preventDefault();
        clearErrors(errorBox, [idInput, passInput]);
        const idVal = idInput.value.trim();
        const passVal = passInput.value;
        if (!idVal) {
            showError(errorBox, 'The email or mobile number you entered cannot be empty.', idInput);
            return;
        }
        if (passVal.length < 4) {
            showError(errorBox, 'Please enter a demo password of at least 4 characters (never stored).', passInput);
            return;
        }
        const res = store.login(idVal);
        if (!res.ok) {
            showError(errorBox, res.error, idInput);
            return;
        }
        window.location.href = './home.html#/feed';
    });

    demoBtn?.addEventListener('click', () => {
        if (store.getState().currentUserId !== 'user1') {
            store.switchUser('user1');
        }
        store.login('john.doe@example.com');
        window.location.href = './home.html#/feed';
    });

    signupBtn?.addEventListener('click', openSignupModal);
    forgotBtn?.addEventListener('click', openForgotModal);

    langList?.addEventListener('click', (event) => {
        const link = event.target.closest('a[data-lang]');
        if (!link) return;
        event.preventDefault();
        const code = mapLangLabelToLocale(link.dataset.lang);
        if (code) {
            store.setLocale(code);
            applyLocale();
            showToast(t('languageUpdated', { lang: link.dataset.lang }, code));
        } else {
            store.setLocale('en');
            applyLocale();
            showToast(`Display language set to ${link.dataset.lang} (preview uses English fallback).`);
        }
    });
}

document.addEventListener('DOMContentLoaded', init);
