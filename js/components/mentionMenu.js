/**
 * Accessible @mention autocomplete helper for textareas and comment inputs.
 * Supports ArrowDown/ArrowUp/Enter/Tab insertion and Escape dismissal.
 */

import { el, clear, avatarEl } from '../utils/dom.js';

export function attachMentionAutocomplete(inputEl, getUsers) {
    if (!inputEl) return () => {};

    const menu = el('div', { className: 'mention-dropdown hidden', role: 'listbox', 'aria-label': 'Mention a friend' });
    let matches = [];
    let activeIdx = 0;
    let activeTokenStart = -1;

    function mountMenu() {
        const parent = inputEl.parentElement;
        if (!parent || menu.parentElement === parent) return;
        if (getComputedStyle(parent).position === 'static') {
            parent.style.position = 'relative';
        }
        parent.appendChild(menu);
    }

    function hide() {
        matches = [];
        activeTokenStart = -1;
        menu.classList.add('hidden');
        clear(menu);
    }

    function insertUser(user) {
        if (!user || activeTokenStart < 0) return;
        const caret = inputEl.selectionStart ?? inputEl.value.length;
        const handle = user.name.split(/\s+/)[0];
        const before = inputEl.value.slice(0, activeTokenStart);
        const after = inputEl.value.slice(caret);
        const inserted = `@${handle} `;
        inputEl.value = before + inserted + after;
        const nextPos = before.length + inserted.length;
        inputEl.setSelectionRange(nextPos, nextPos);
        inputEl.dispatchEvent(new Event('input', { bubbles: true }));
        hide();
        inputEl.focus();
    }

    function renderMenu() {
        clear(menu);
        if (!matches.length) {
            menu.classList.add('hidden');
            return;
        }
        mountMenu();
        matches.forEach((user, idx) => {
            menu.appendChild(el('button', {
                type: 'button',
                role: 'option',
                'aria-selected': String(idx === activeIdx),
                className: `mention-item${idx === activeIdx ? ' active' : ''}`,
                onMousedown: (event) => {
                    event.preventDefault();
                    insertUser(user);
                },
            }, [
                avatarEl(user, { size: 'xs' }),
                el('span', { style: 'font-weight:600;font-size:13.5px;' }, user.name),
            ]));
        });
        menu.classList.remove('hidden');
    }

    function onInput() {
        const caret = inputEl.selectionStart ?? inputEl.value.length;
        const slice = inputEl.value.slice(0, caret);
        const match = slice.match(/(?:^|\s)@([A-Za-z0-9_.-]{0,20})$/);
        if (!match) {
            hide();
            return;
        }
        const query = match[1].toLowerCase();
        activeTokenStart = caret - match[1].length - 1;
        const users = typeof getUsers === 'function' ? getUsers() : [];
        matches = users
            .filter((u) => u && u.name && (!query || u.name.toLowerCase().includes(query)))
            .slice(0, 5);
        activeIdx = 0;
        renderMenu();
    }

    function onKeydown(event) {
        if (menu.classList.contains('hidden') || !matches.length) return;
        if (event.key === 'ArrowDown') {
            event.preventDefault();
            activeIdx = (activeIdx + 1) % matches.length;
            renderMenu();
        } else if (event.key === 'ArrowUp') {
            event.preventDefault();
            activeIdx = (activeIdx - 1 + matches.length) % matches.length;
            renderMenu();
        } else if (event.key === 'Enter' || event.key === 'Tab') {
            event.preventDefault();
            event.stopPropagation();
            insertUser(matches[activeIdx]);
        } else if (event.key === 'Escape') {
            event.preventDefault();
            event.stopPropagation();
            hide();
        }
    }

    function onBlur() {
        setTimeout(hide, 120);
    }

    inputEl.addEventListener('input', onInput);
    inputEl.addEventListener('keydown', onKeydown);
    inputEl.addEventListener('blur', onBlur);

    return () => {
        inputEl.removeEventListener('input', onInput);
        inputEl.removeEventListener('keydown', onKeydown);
        inputEl.removeEventListener('blur', onBlur);
        menu.remove();
    };
}
