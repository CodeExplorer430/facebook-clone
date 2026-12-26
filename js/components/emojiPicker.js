/**
 * Lightweight accessible categorized emoji picker popover.
 */

import { el } from '../utils/dom.js';

const COMMON_EMOJIS = [
    '👍', '❤️', '😂', '😮', '😢', '😡',
    '🔥', '🎉', '🙌', '😍', '🤔', '😎',
    '☕', '🏃', '🍪', '📸', '🎮', '✨',
    '👋', '💯', '🙏', '🥳', '🚀', '🎶',
];

export function createEmojiPopover(onSelect) {
    return el('div', { className: 'emoji-popover', role: 'dialog', 'aria-label': 'Choose an emoji' },
        COMMON_EMOJIS.map((emoji) => el('button', {
            type: 'button',
            className: 'emoji-cell',
            'aria-label': `Insert ${emoji}`,
            onClick: (event) => {
                event.stopPropagation();
                onSelect(emoji);
            },
        }, emoji))
    );
}
