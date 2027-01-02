/**
 * Accessible 7-Reaction Floating Dock for Post Cards:
 * Hover-intent bridge, touch long-press, ArrowUp open, ArrowLeft/ArrowRight toolbar cycling,
 * and Escape / outside-click dismissal with synchronized aria-hidden state.
 */

import { store } from '../state/store.js';
import { el } from '../utils/dom.js';
import { iconSvg, REACTIONS, REACTION_BY_KEY } from '../utils/icons.js';
import { t } from '../utils/i18n.js';

export function closeAllReactionDocks() {
    document.querySelectorAll('.reaction-dock.open').forEach((dock) => {
        if (dock.contains(document.activeElement)) {
            const trigger = dock.closest('.post-action-item')?.querySelector('.post-action-btn');
            if (trigger) trigger.focus();
            else document.activeElement?.blur?.();
        }
        dock.classList.remove('open');
        dock.setAttribute('aria-hidden', 'true');
        dock.querySelectorAll('.reaction-choice').forEach((b) => b.setAttribute('tabindex', '-1'));
    });
}

export function createReactionActionItem(post, locale) {
    const activeReaction = post.userReaction ? REACTION_BY_KEY[post.userReaction] : null;
    let openTimer = null;
    let closeTimer = null;
    let pressTimer = null;
    let longPressed = false;

    const choiceBtns = REACTIONS.map((r) => el('button', {
        type: 'button',
        className: 'reaction-choice',
        tabindex: '-1',
        dataset: { label: r.label },
        title: r.label,
        'aria-label': `React ${r.label}`,
        onClick: (event) => {
            event.stopPropagation();
            clearTimeout(openTimer);
            clearTimeout(closeTimer);
            setDockOpen(false);
            store.setReaction(post.id, r.key);
        },
    }, r.emoji));

    const reactionDock = el('div', {
        className: 'reaction-dock',
        role: 'toolbar',
        'aria-label': 'Choose a reaction',
        'aria-hidden': 'true',
    }, choiceBtns);

    function setDockOpen(open) {
        if (open && !reactionDock.classList.contains('open')) closeAllReactionDocks();
        if (!open && reactionDock.contains(document.activeElement)) {
            likeBtn.focus();
        }
        reactionDock.classList.toggle('open', open);
        reactionDock.setAttribute('aria-hidden', String(!open));
        choiceBtns.forEach((btn) => btn.setAttribute('tabindex', open ? '0' : '-1'));
    }

    const openDockSoon = () => {
        clearTimeout(closeTimer);
        clearTimeout(openTimer);
        openTimer = setTimeout(() => { if (reactionDock.isConnected) setDockOpen(true); }, 150);
    };
    const closeDockSoon = () => {
        clearTimeout(openTimer);
        clearTimeout(closeTimer);
        closeTimer = setTimeout(() => { if (reactionDock.isConnected) setDockOpen(false); }, 360);
    };

    reactionDock.addEventListener('mouseenter', () => { clearTimeout(closeTimer); setDockOpen(true); });
    reactionDock.addEventListener('mouseleave', closeDockSoon);
    reactionDock.addEventListener('keydown', (event) => {
        const idx = choiceBtns.indexOf(document.activeElement);
        if (event.key === 'ArrowRight') {
            event.preventDefault();
            choiceBtns[(idx + 1) % choiceBtns.length]?.focus();
        } else if (event.key === 'ArrowLeft') {
            event.preventDefault();
            choiceBtns[(idx - 1 + choiceBtns.length) % choiceBtns.length]?.focus();
        } else if (event.key === 'Home') {
            event.preventDefault();
            choiceBtns[0]?.focus();
        } else if (event.key === 'End') {
            event.preventDefault();
            choiceBtns[choiceBtns.length - 1]?.focus();
        } else if (event.key === 'Escape') {
            event.stopPropagation();
            likeBtn.focus();
            setDockOpen(false);
        }
    });

    const likeBtn = el('button', {
        type: 'button',
        className: `post-action-btn${activeReaction ? ` reacted-${activeReaction.key}` : ''}`,
        'aria-pressed': String(Boolean(activeReaction)),
        'aria-haspopup': 'true',
        onKeydown: (e) => {
            if (e.key === 'ArrowUp' || e.key === 'ContextMenu') {
                e.preventDefault();
                setDockOpen(true);
                choiceBtns[0]?.focus();
            }
        },
        onPointerdown: (e) => {
            if (e.pointerType !== 'touch') return;
            clearTimeout(pressTimer);
            longPressed = false;
            pressTimer = setTimeout(() => {
                if (!reactionDock.isConnected) return;
                longPressed = true;
                setDockOpen(true);
            }, 380);
        },
        onPointerup: () => clearTimeout(pressTimer),
        onPointercancel: () => clearTimeout(pressTimer),
        onClick: () => {
            if (longPressed) { longPressed = false; return; }
            clearTimeout(openTimer);
            clearTimeout(closeTimer);
            setDockOpen(false);
            store.setReaction(post.id, activeReaction ? activeReaction.key : 'like');
        },
    }, [
        activeReaction ? el('span', { 'aria-hidden': 'true' }, activeReaction.emoji) : iconSvg('thumbsUp', { size: 18 }),
        el('span', {}, activeReaction ? activeReaction.label : t('like', {}, locale)),
    ]);

    const item = el('div', { className: 'post-action-item' }, [likeBtn, reactionDock]);
    item.addEventListener('mouseenter', openDockSoon);
    item.addEventListener('mouseleave', closeDockSoon);
    item.addEventListener('focusout', (e) => {
        if (!item.contains(e.relatedTarget)) setDockOpen(false);
    });
    return item;
}
