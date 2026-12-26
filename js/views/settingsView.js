/**
 * Facebook Settings & Privacy View (#/settings):
 * General, Privacy, Display & Accessibility, and Activity Log.
 */

import { store } from '../state/store.js';
import { el, formatRelativeTime } from '../utils/dom.js';
import { iconSvg } from '../utils/icons.js';
import { confirmDialog, showToast } from '../components/modals.js';

let settingsTab = 'general';

function renderToggleRow(label, sub, checked, onChange) {
    return el('div', { className: 'setting-toggle-row' }, [
        el('div', {}, [
            el('div', { style: 'font-weight:600;font-size:15px;' }, label),
            el('div', { style: 'font-size:13px;color:var(--text-secondary);' }, sub),
        ]),
        el('input', {
            type: 'checkbox',
            checked,
            'aria-label': label,
            style: 'width:18px;height:18px;cursor:pointer;',
            onChange: (event) => onChange(event.target.checked),
        }),
    ]);
}

export function renderSettingsView() {
    const state = store.getState();
    const me = state.users[state.currentUserId];
    const cfg = state.settings || {};

    const sidebar = el('aside', { className: 'view-sidebar', 'aria-label': 'Settings sections' }, [
        el('h1', { style: 'font-size:24px;margin-bottom:12px;padding:0 8px;' }, 'Settings & Privacy'),
        ...[
            { id: 'general', label: 'General', icon: 'settings' },
            { id: 'privacy', label: 'Privacy', icon: 'globe' },
            { id: 'display', label: 'Display & Accessibility', icon: 'moon' },
            { id: 'activity', label: 'Activity Log', icon: 'clock' },
        ].map((tab) => el('button', {
            type: 'button',
            className: `side-item${settingsTab === tab.id ? ' active' : ''}`,
            onClick: () => {
                settingsTab = tab.id;
                store.setTheme(state.theme);
            },
        }, [
            el('span', { className: 'side-icon-circle' }, iconSvg(tab.icon, { size: 18 })),
            el('span', {}, tab.label),
        ])),
    ]);

    let panel;
    if (settingsTab === 'general') {
        const nameInput = el('input', { type: 'text', className: 'field-input', value: me.name, 'aria-label': 'Display name' });
        const workInput = el('input', { type: 'text', className: 'field-input', value: me.work || '', 'aria-label': 'Work' });
        const locInput = el('input', { type: 'text', className: 'field-input', value: me.location || '', 'aria-label': 'Location' });
        panel = el('form', {
            className: 'card settings-card',
            onSubmit: (event) => {
                event.preventDefault();
                store.updateFullProfile({ name: nameInput.value, work: workInput.value, location: locInput.value });
                showToast('General account settings saved.');
            },
        }, [
            el('h2', { style: 'font-size:20px;' }, 'General Account Settings'),
            el('label', { className: 'field-label' }, 'Name'),
            nameInput,
            el('label', { className: 'field-label' }, 'Work'),
            workInput,
            el('label', { className: 'field-label' }, 'Current City'),
            locInput,
            el('button', { type: 'submit', className: 'btn btn-primary', style: 'align-self:flex-start;' }, 'Save Changes'),
        ]);
    } else if (settingsTab === 'privacy') {
        const privSelect = el('select', {
            className: 'field-select',
            'aria-label': 'Default audience for new posts',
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
            el('label', { className: 'field-label' }, 'Default audience for future posts'),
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
        ]);
    } else if (settingsTab === 'display') {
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
            el('div', { style: 'display:flex;justify-content:space-between;align-items:center;gap:12px;' }, [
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
