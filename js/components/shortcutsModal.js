/**
 * Accessible Keyboard Shortcuts Cheat Sheet Modal (opened via '?' or Account Menu).
 */

import { el } from '../utils/dom.js';
import { openModal } from './modals.js';

const SHORTCUT_GROUPS = [
    {
        title: 'Global Controls',
        items: [
            { keys: ['Ctrl', 'K'], label: 'Open Quick-Jump Command Palette' },
            { keys: ['/'], label: 'Focus Global Search' },
            { keys: ['?'], label: 'Open Keyboard Shortcuts' },
            { keys: ['d'], label: 'Toggle Light / Dark Mode' },
            { keys: ['n'], label: 'Create a New Post' },
            { keys: ['Esc'], label: 'Close Modal, Popover, or Menu' },
        ],
    },
    {
        title: 'Feed Navigation',
        items: [
            { keys: ['j'], label: 'Focus Next Post in Feed' },
            { keys: ['k'], label: 'Focus Previous Post in Feed' },
            { keys: ['l'], label: 'Toggle Like on Focused Post' },
            { keys: ['c'], label: 'Comment on Focused Post' },
        ],
    },
    {
        title: 'Quick View Chords (Press g, then key)',
        items: [
            { keys: ['g', 'f'], label: 'Go to News Feed' },
            { keys: ['g', 'm'], label: 'Go to Messenger' },
            { keys: ['g', 'p'], label: 'Go to Profile' },
            { keys: ['g', 'w'], label: 'Go to Watch & Reels' },
            { keys: ['g', 'k'], label: 'Go to Marketplace' },
            { keys: ['g', 'e'], label: 'Go to Events' },
            { keys: ['g', 's'], label: 'Go to Settings & Privacy' },
        ],
    },
];

export function openShortcutsModal() {
    const body = el('div', { className: 'shortcuts-grid' }, SHORTCUT_GROUPS.map((group) =>
        el('section', { className: 'shortcuts-section' }, [
            el('h3', { className: 'shortcuts-heading' }, group.title),
            el('div', { className: 'shortcuts-list' }, group.items.map((item) =>
                el('div', { className: 'shortcut-row' }, [
                    el('span', { className: 'shortcut-desc' }, item.label),
                    el('span', { className: 'shortcut-keys' }, item.keys.map((k) => el('kbd', { className: 'kbd-chip' }, k))),
                ])
            )),
        ])
    ));

    openModal({ title: 'Keyboard Shortcuts', body, wide: true });
}
