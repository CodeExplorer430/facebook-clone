/**
 * Facebook Settings & Privacy View (#/settings):
 * General, Privacy (with Blocked & Snoozed management), Display & Accessibility, and Activity Log.
 */

import { store } from '../state/store.js';
import { el, avatarEl, formatRelativeTime } from '../utils/dom.js';
import { iconSvg } from '../utils/icons.js';
import { SUPPORTED_LOCALES, t } from '../utils/i18n.js';
import { requestViewRender } from '../utils/renderBus.js';
import { confirmDialog, showToast } from '../components/modals.js';

let settingsTab = 'general';
let lastResetGen = -1;

function renderToggleRow(label, sub, checked, onChange) {
    const key = `setting-toggle-${String(label || '').toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
    return el('div', { className: 'setting-toggle-row' }, [
        el('div', {}, [
            el('div', { style: 'font-weight:600;font-size:15px;' }, label),
            el('div', { style: 'font-size:13px;color:var(--text-secondary);' }, sub),
        ]),
        el('input', {
            type: 'checkbox',
            dataset: { focusKey: key },
            checked,
            'aria-label': label,
            style: 'width:18px;height:18px;cursor:pointer;',
            onChange: (event) => onChange(event.target.checked),
        }),
    ]);
}

function renderManagedUsers(title, userIds, usersMap, emptyMsg, btnLabel, onAction) {
    const valid = (userIds || []).map((id) => usersMap[id]).filter(Boolean);
    return el('div', { style: 'display:flex;flex-direction:column;gap:8px;' }, [
        el('div', { style: 'font-weight:700;font-size:15px;' }, title),
        valid.length
            ? el('div', { style: 'display:flex;flex-direction:column;gap:8px;' }, valid.map((u) => el('div', { className: 'setting-toggle-row' }, [
                el('div', { style: 'display:flex;align-items:center;gap:10px;' }, [
                    avatarEl(u, { size: 'sm' }),
                    el('span', { style: 'font-weight:600;font-size:14px;' }, u.name),
                ]),
                el('button', { type: 'button', className: 'btn btn-secondary', style: 'padding:5px 12px;font-size:13px;', onClick: () => onAction(u) }, btnLabel),
            ])))
            : el('p', { style: 'font-size:13.5px;color:var(--text-secondary);' }, emptyMsg),
    ]);
}

export function renderSettingsView() {
    const gen = store.getResetGeneration();
    if (gen !== lastResetGen) {
        lastResetGen = gen;
        settingsTab = 'general';
    }
    const state = store.getState();
    const locale = state.locale || 'en';
    const me = state.users[state.currentUserId];
    const cfg = state.settings || {};

    const sidebar = el('aside', { className: 'view-sidebar', 'aria-label': 'Settings sections' }, [
        el('h1', { style: 'font-size:24px;margin-bottom:12px;padding:0 8px;' }, t('settingsPrivacy', {}, locale)),
        ...[
            { id: 'general', label: t('general', {}, locale), icon: 'settings' },
            { id: 'privacy', label: t('privacy', {}, locale), icon: 'globe' },
            { id: 'display', label: t('displayA11y', {}, locale), icon: 'moon' },
            { id: 'activity', label: t('activityLog', {}, locale), icon: 'clock' },
        ].map((tab) => el('button', {
            type: 'button',
            className: `side-item${settingsTab === tab.id ? ' active' : ''}`,
            onClick: () => {
                settingsTab = tab.id;
                requestViewRender();
            },
        }, [
            el('span', { className: 'side-icon-circle' }, iconSvg(tab.icon, { size: 18 })),
            el('span', {}, tab.label),
        ])),
    ]);

    let panel;
    if (settingsTab === 'general') {
        const errorBox = el('div', { className: 'login-error-box hidden', role: 'alert' });
        const nameInput = el('input', { id: 'settings-name', type: 'text', className: 'field-input', value: me.name, required: true });
        const workInput = el('input', { id: 'settings-work', type: 'text', className: 'field-input', value: me.work || '' });
        const locInput = el('input', { id: 'settings-location', type: 'text', className: 'field-input', value: me.location || '' });
        const langSelect = el('select', {
            id: 'settings-locale-select',
            className: 'field-select',
            onChange: (event) => {
                const code = event.target.value;
                const chosen = SUPPORTED_LOCALES.find((l) => l.code === code);
                store.setLocale(code);
                showToast(t('languageUpdated', { lang: chosen?.label || code }, code));
            },
        }, SUPPORTED_LOCALES.map((loc) => el('option', { value: loc.code }, loc.label)));
        langSelect.value = state.locale || 'en';

        const personas = ['user1', 'user2', 'user3', 'user8'].map((id) => state.users[id]).filter(Boolean);

        panel = el('form', {
            className: 'card settings-card',
            novalidate: true,
            onSubmit: (event) => {
                event.preventDefault();
                errorBox.classList.add('hidden');
                const res = store.updateFullProfile({ name: nameInput.value, work: workInput.value, location: locInput.value });
                if (!res.ok) {
                    errorBox.textContent = res.error;
                    errorBox.classList.remove('hidden');
                    nameInput.focus();
                    return;
                }
                showToast('General account settings saved.');
            },
        }, [
            el('h2', { style: 'font-size:20px;' }, 'General Account Settings'),
            errorBox,
            el('label', { for: 'settings-name', className: 'field-label' }, 'Name'),
            nameInput,
            el('label', { for: 'settings-work', className: 'field-label' }, 'Work'),
            workInput,
            el('label', { for: 'settings-location', className: 'field-label' }, 'Current City'),
            locInput,
            el('button', { type: 'submit', className: 'btn btn-primary', style: 'align-self:flex-start;' }, t('saveChanges', {}, locale)),
            el('div', { className: 'divider' }),
            el('label', { for: 'settings-locale-select', className: 'field-label' }, t('language', {}, state.locale)),
            langSelect,
            el('div', { className: 'divider' }),
            el('div', { style: 'font-weight:700;font-size:15px;' }, t('switchAccount', {}, state.locale)),
            el('p', { style: 'font-size:13px;color:var(--text-secondary);' }, 'Test two-sided Messenger chats, posts, and reactions as any demo persona.'),
            el('div', { className: 'persona-chips' }, personas.map((p) => el('button', {
                type: 'button',
                className: `persona-chip${p.id === state.currentUserId ? ' active' : ''}`,
                'aria-pressed': String(p.id === state.currentUserId),
                onClick: () => {
                    if (p.id === state.currentUserId) return;
                    store.switchUser(p.id);
                    showToast(t('switchedPersona', { name: p.name }, store.getState().locale));
                },
            }, [avatarEl(p, { size: 'xs' }), el('span', {}, p.name)]))),
        ]);
    } else if (settingsTab === 'privacy') {
        const privSelect = el('select', {
            id: 'settings-default-privacy',
            className: 'field-select',
            onChange: (event) => {
                store.updateSettings({ defaultPrivacy: event.target.value });
                showToast('Default post audience updated.');
            },
        }, [
            el('option', { value: 'public' }, 'Public'),
            el('option', { value: 'friends' }, 'Friends'),
            el('option', { value: 'only_me' }, 'Only me'),
        ]);
        privSelect.value = cfg.defaultPrivacy || 'public';

        panel = el('div', { className: 'card settings-card' }, [
            el('h2', { style: 'font-size:20px;' }, 'Privacy Settings'),
            el('label', { for: 'settings-default-privacy', className: 'field-label' }, 'Default audience for future posts'),
            privSelect,
            renderToggleRow(
                'Active Status',
                'Show friends when you are online in Contacts and Messenger.',
                cfg.showActiveStatus !== false,
                (val) => {
                    store.updateSettings({ showActiveStatus: val });
                    showToast(`Active status ${val ? 'enabled' : 'hidden'}.`);
                }
            ),
            renderToggleRow(
                'Email Notifications',
                'Receive simulated digests for comments, tags, and event reminders.',
                cfg.emailNotifications !== false,
                (val) => store.updateSettings({ emailNotifications: val })
            ),
            el('div', { className: 'divider' }),
            renderManagedUsers(
                'Blocked Users',
                state.blockedUserIds,
                state.users,
                'You have not blocked anyone.',
                'Unblock',
                (u) => {
                    store.toggleBlockUser(u.id);
                    showToast(`Unblocked ${u.name}.`);
                }
            ),
            el('div', { className: 'divider' }),
            renderManagedUsers(
                'Snoozed Accounts',
                state.snoozedAuthorIds,
                state.users,
                'No accounts are currently snoozed from your Feed.',
                'Restore',
                (u) => {
                    store.unsnoozeAuthor(u.id);
                    showToast(`Restored ${u.name} to your News Feed.`);
                }
            ),
        ]);
    } else if (settingsTab === 'display') {
        const importError = el('div', { className: 'login-error-box hidden', role: 'alert' });
        const importInput = el('input', {
            id: 'import-backup-input',
            type: 'file',
            tabindex: '-1',
            accept: 'application/json,.json',
            className: 'sr-only',
            'aria-label': 'Import JSON session backup',
            onChange: async () => {
                importError.classList.add('hidden');
                const file = importInput.files?.[0];
                importInput.value = '';
                if (!file) return;
                try {
                    const text = await file.text();
                    const res = await store.importStateAsync(text);
                    if (!res.ok) {
                        importError.textContent = res.error;
                        importError.classList.remove('hidden');
                        return;
                    }
                    showToast('Session backup restored!');
                } catch {
                    importError.textContent = 'Could not read backup file.';
                    importError.classList.remove('hidden');
                }
            },
        });

        panel = el('div', { className: 'card settings-card' }, [
            el('h2', { style: 'font-size:20px;' }, 'Display & Accessibility'),
            renderToggleRow(
                'Dark Mode',
                'Adjust appearance to reduce glare and give your eyes a break.',
                state.theme === 'dark',
                (val) => {
                    store.setTheme(val ? 'dark' : 'light');
                    showToast(`Switched to ${val ? 'Dark' : 'Light'} Mode.`);
                }
            ),
            renderToggleRow(
                'Compact Mode',
                'Tighten font size and spacing so more content fits on screen.',
                Boolean(cfg.compactMode),
                (val) => {
                    store.updateSettings({ compactMode: val });
                    showToast(`Compact Mode ${val ? 'on' : 'off'}.`);
                }
            ),
            renderToggleRow(
                'Reduced Motion',
                'Minimize animations and transitions across views.',
                Boolean(cfg.reducedMotion),
                (val) => {
                    store.updateSettings({ reducedMotion: val });
                    showToast(`Reduced Motion ${val ? 'enabled' : 'disabled'}.`);
                }
            ),
            el('div', { className: 'divider' }),
            el('div', { style: 'display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;' }, [
                el('div', {}, [
                    el('div', { style: 'font-weight:600;' }, 'Backup & Restore Session (JSON)'),
                    el('div', { style: 'font-size:13px;color:var(--text-secondary);' }, 'Download or restore your local posts, polls, messages, and settings.'),
                ]),
                el('div', { style: 'display:flex;gap:8px;flex-wrap:wrap;' }, [
                    el('button', {
                        type: 'button',
                        id: 'export-backup-btn',
                        className: 'btn btn-secondary',
                        onClick: async () => {
                            const json = await store.exportStateAsync();
                            const blob = new Blob([json], { type: 'application/json' });
                            const url = URL.createObjectURL(blob);
                            const a = el('a', { href: url, download: `facebook-clone-backup-${new Date().toISOString().slice(0, 10)}.json` });
                            document.body.appendChild(a);
                            a.click();
                            a.remove();
                            setTimeout(() => URL.revokeObjectURL(url), 1000);
                            showToast('Downloaded JSON session backup.');
                        },
                    }, 'Export JSON'),
                    el('button', {
                        type: 'button',
                        className: 'btn btn-secondary',
                        onClick: () => importInput.click(),
                    }, 'Import JSON'),
                    importInput,
                ]),
            ]),
            importError,
            el('div', { className: 'divider' }),
            el('div', { style: 'display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;' }, [
                el('div', {}, [
                    el('div', { style: 'font-weight:600;' }, 'Reset Local Demo Data'),
                    el('div', { style: 'font-size:13px;color:var(--text-secondary);' }, 'Restore the original synthetic posts, messages, and settings.'),
                ]),
                el('button', {
                    type: 'button',
                    className: 'btn btn-danger',
                    onClick: () => confirmDialog({
                        title: 'Reset Demo Data?',
                        message: 'All local changes will be cleared and restored to the default dataset.',
                        confirmLabel: 'Reset Demo Data',
                        danger: true,
                        onConfirm: () => {
                            store.resetDemoData();
                            showToast('Demo data restored.');
                        },
                    }),
                }, 'Reset Data'),
            ]),
        ]);
    } else {
        const log = state.activityLog || [];
        panel = el('div', { className: 'card settings-card' }, [
            el('h2', { style: 'font-size:20px;' }, 'Activity Log'),
            el('p', { style: 'font-size:13.5px;color:var(--text-secondary);' }, 'Recent actions performed in this local session.'),
            log.length
                ? el('div', { style: 'display:flex;flex-direction:column;gap:8px;' }, log.map((entry) =>
                    el('div', { className: 'setting-toggle-row' }, [
                        el('span', { style: 'font-size:14px;' }, entry.text),
                        el('span', { style: 'font-size:12.5px;color:var(--text-secondary);white-space:nowrap;' }, formatRelativeTime(entry.createdAt)),
                    ])
                ))
                : el('p', { className: 'empty-state' }, 'No recorded activity yet.'),
        ]);
    }

    const main = el('section', { className: 'view-content', 'aria-label': 'Settings panel' }, [
        el('div', { style: 'max-width:720px;margin:0 auto;' }, [panel]),
    ]);

    return el('div', { className: 'two-col-layout' }, [sidebar, main]);
}
