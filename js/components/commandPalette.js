/**
 * Spotlight-style Quick-Jump Command Palette (Ctrl+K / Cmd+K):
 * Fuzzy-searches all 15 views, friends, groups, and quick actions with full keyboard navigation.
 */

import { store } from '../state/store.js';
import { navigateTo } from '../router.js';
import { el, clear } from '../utils/dom.js';
import { iconSvg } from '../utils/icons.js';
import { SUPPORTED_LOCALES, t } from '../utils/i18n.js';
import { openModal, closeModal, showToast } from './modals.js';
import { openPostComposerModal } from './postComposer.js';
import { openShortcutsModal } from './shortcutsModal.js';

async function triggerJsonExport() {
    const json = await store.exportStateAsync();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const stamp = new Date().toISOString().slice(0, 10);
    const a = el('a', { href: url, download: `facebook-clone-backup-${stamp}.json` });
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast('Exported session backup JSON.');
}

function buildCommands(state) {
    const routes = [
        { label: 'News Feed', meta: 'View · g f', icon: 'home', run: () => navigateTo('feed') },
        { label: 'Messenger', meta: 'View · g m', icon: 'messenger', run: () => navigateTo('messages') },
        { label: 'Your Profile', meta: 'View · g p', icon: 'friends', run: () => navigateTo('profile') },
        { label: 'Friends', meta: 'View', icon: 'friends', run: () => navigateTo('friends') },
        { label: 'Watch & Reels', meta: 'View · g w', icon: 'watch', run: () => navigateTo('watch') },
        { label: 'Marketplace', meta: 'View · g k', icon: 'marketplace', run: () => navigateTo('marketplace') },
        { label: 'Groups', meta: 'View', icon: 'groups', run: () => navigateTo('groups') },
        { label: 'Gaming', meta: 'View', icon: 'gaming', run: () => navigateTo('gaming') },
        { label: 'Events', meta: 'View · g e', icon: 'calendar', run: () => navigateTo('events') },
        { label: 'Memories', meta: 'View', icon: 'clock', run: () => navigateTo('memories') },
        { label: 'Pages', meta: 'View', icon: 'flag', run: () => navigateTo('pages') },
        { label: 'Saved Items', meta: 'View', icon: 'saved', run: () => navigateTo('saved') },
        { label: 'Full Search', meta: 'View', icon: 'search', run: () => navigateTo('search') },
        { label: 'Settings & Privacy', meta: 'View · g s', icon: 'settings', run: () => navigateTo('settings') },
    ];

    const actions = [
        { label: 'Create New Post / Poll', meta: 'Action · n', icon: 'plus', run: () => openPostComposerModal() },
        {
            label: state.theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode',
            meta: 'Action · d',
            icon: state.theme === 'dark' ? 'sun' : 'moon',
            run: () => {
                const next = store.toggleTheme();
                showToast(`Switched to ${next === 'dark' ? 'Dark' : 'Light'} Mode.`);
            },
        },
        {
            label: state.settings?.compactMode ? 'Disable Compact Mode' : 'Enable Compact Mode',
            meta: 'Display',
            icon: 'settings',
            run: () => {
                const next = !state.settings?.compactMode;
                store.updateSettings({ compactMode: next });
                showToast(`Compact Mode ${next ? 'on' : 'off'}.`);
            },
        },
        { label: 'Export Session Backup (JSON)', meta: 'Data', icon: 'paperclip', run: triggerJsonExport },
        { label: 'Keyboard Shortcuts Cheat Sheet', meta: 'Help · ?', icon: 'info', run: () => openShortcutsModal() },
    ];

    const blocked = new Set(state.blockedUserIds || []);
    const people = Object.values(state.users)
        .filter((u) => u.id !== state.currentUserId && !blocked.has(u.id))
        .map((u) => ({
            label: u.name,
            meta: 'Profile',
            icon: 'friends',
            run: () => navigateTo('profile', u.id),
        }));

    const groups = state.groups.filter((g) => !blocked.has(g.ownerId)).map((g) => ({
        label: g.name,
        meta: 'Group',
        icon: 'groups',
        run: () => navigateTo('groups', g.id),
    }));

    const personaCmds = ['user1', 'user2', 'user3', 'user8']
        .filter((id) => id !== state.currentUserId && state.users[id])
        .map((id) => {
            const u = state.users[id];
            return {
                label: `Switch Persona: ${u.name}`,
                meta: 'Account',
                icon: 'friends',
                run: () => {
                    store.switchUser(u.id);
                    showToast(t('switchedPersona', { name: u.name }, store.getState().locale));
                },
            };
        });

    const langCmds = SUPPORTED_LOCALES
        .filter((loc) => loc.code !== state.locale)
        .map((loc) => ({
            label: `Language: ${loc.label}`,
            meta: 'Locale',
            icon: 'globe',
            run: () => {
                store.setLocale(loc.code);
                showToast(t('languageUpdated', { lang: loc.label }, loc.code));
            },
        }));

    return [...actions, ...routes, ...personaCmds, ...langCmds, ...people, ...groups];
}

export function openCommandPalette() {
    const state = store.getState();
    const allItems = buildCommands(state);
    let filtered = allItems.slice(0, 10);
    let activeIdx = 0;

    const listEl = el('div', { id: 'cmd-palette-listbox', className: 'cmd-palette-list', role: 'listbox', 'aria-label': 'Quick jump results' });
    const searchInput = el('input', {
        type: 'search',
        id: 'command-palette-input',
        role: 'combobox',
        'aria-autocomplete': 'list',
        'aria-expanded': 'true',
        'aria-controls': 'cmd-palette-listbox',
        className: 'field-input cmd-palette-input',
        placeholder: 'Jump to a view, friend, group, or action...',
        'aria-label': 'Command palette search',
    });

    function runItem(item) {
        if (!item) return;
        closeModal();
        item.run();
    }

    function renderList() {
        clear(listEl);
        if (!filtered.length) {
            searchInput.removeAttribute('aria-activedescendant');
            listEl.appendChild(el('div', { className: 'empty-state', style: 'padding:20px;' }, 'No matching commands or views.'));
            return;
        }
        filtered.forEach((item, idx) => {
            const optId = `cmd-opt-${idx}`;
            const optEl = el('button', {
                type: 'button',
                id: optId,
                role: 'option',
                'aria-selected': String(idx === activeIdx),
                className: `cmd-palette-item${idx === activeIdx ? ' active' : ''}`,
                onClick: () => runItem(item),
            }, [
                el('span', { className: 'side-icon-circle' }, iconSvg(item.icon, { size: 16 })),
                el('span', { style: 'flex:1;text-align:left;font-weight:600;font-size:14px;' }, item.label),
                el('span', { className: 'search-result-meta' }, item.meta),
            ]);
            listEl.appendChild(optEl);
            if (idx === activeIdx) {
                searchInput.setAttribute('aria-activedescendant', optId);
                optEl.scrollIntoView?.({ block: 'nearest' });
            }
        });
    }

    searchInput.addEventListener('input', () => {
        const q = searchInput.value.trim().toLowerCase();
        filtered = (q
            ? allItems.filter((item) => item.label.toLowerCase().includes(q) || item.meta.toLowerCase().includes(q))
            : allItems
        ).slice(0, 10);
        activeIdx = 0;
        renderList();
    });

    searchInput.addEventListener('keydown', (event) => {
        if (event.key === 'ArrowDown' && filtered.length) {
            event.preventDefault();
            activeIdx = (activeIdx + 1) % filtered.length;
            renderList();
        } else if (event.key === 'ArrowUp' && filtered.length) {
            event.preventDefault();
            activeIdx = (activeIdx - 1 + filtered.length) % filtered.length;
            renderList();
        } else if (event.key === 'Enter' && filtered.length) {
            event.preventDefault();
            runItem(filtered[activeIdx]);
        }
    });

    renderList();

    openModal({
        title: 'Quick Jump',
        body: el('div', { style: 'display:flex;flex-direction:column;gap:10px;' }, [
            searchInput,
            listEl,
            el('div', { className: 'search-result-meta', style: 'display:flex;justify-content:space-between;padding-top:4px;' }, [
                el('span', {}, '↑↓ navigate · Enter open · Esc close'),
                el('span', {}, 'Tip: Press ? for all shortcuts'),
            ]),
        ]),
    });

    setTimeout(() => searchInput.focus(), 0);
}
