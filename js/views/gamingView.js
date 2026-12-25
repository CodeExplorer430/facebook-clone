/**
 * Gaming View (#/gaming): Featured games + playable vanilla JS Memory Match mini-game.
 */

import { store } from '../state/store.js';
import { el, clear } from '../utils/dom.js';
import { iconSvg } from '../utils/icons.js';
import { openModal, showToast } from '../components/modals.js';

const SYMBOLS = ['🚀', '🎨', '⚡', '🎯', '🧩', '🎮', '🌟', '🔥'];

function openMemoryGameModal() {
    const deck = [...SYMBOLS, ...SYMBOLS]
        .map((sym, idx) => ({ id: idx, sym, flipped: false, matched: false }))
        .sort(() => Math.random() - 0.5);

    let firstPick = null;
    let locked = false;
    let moves = 0;

    const statusLine = el('div', { style: 'display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;font-weight:600;' });
    const board = el('div', { className: 'memory-board', role: 'grid', 'aria-label': 'Memory Match cards' });

    function renderBoard() {
        const best = store.getState().memoryBestMoves;
        statusLine.textContent = `Moves: ${moves}   ·   Best: ${best === null ? '—' : `${best} moves`}`;
        clear(board);
        for (const card of deck) {
            const visible = card.flipped || card.matched;
            board.appendChild(el('button', {
                type: 'button',
                className: `memory-card${card.flipped ? ' flipped' : ''}${card.matched ? ' matched' : ''}`,
                disabled: card.matched,
                'aria-label': visible ? `Card ${card.sym}` : 'Hidden card',
                onClick: () => onFlip(card),
            }, visible ? card.sym : '?'));
        }
    }

    function onFlip(card) {
        if (locked || card.flipped || card.matched) return;
        card.flipped = true;
        renderBoard();

        if (!firstPick) {
            firstPick = card;
            return;
        }
        moves += 1;
        if (firstPick.sym === card.sym) {
            firstPick.matched = true;
            card.matched = true;
            firstPick = null;
            renderBoard();
            if (deck.every((c) => c.matched)) {
                store.recordMemoryScore(moves);
                renderBoard();
                showToast(`You won Memory Match in ${moves} moves!`);
            }
        } else {
            locked = true;
            const prev = firstPick;
            firstPick = null;
            setTimeout(() => {
                prev.flipped = false;
                card.flipped = false;
                locked = false;
                renderBoard();
            }, 600);
        }
    }

    renderBoard();
    openModal({
        title: 'Memory Match Studio',
        body: el('div', {}, [
            statusLine,
            board,
            el('button', {
                type: 'button',
                className: 'btn btn-secondary btn-block',
                onClick: openMemoryGameModal,
            }, 'Restart Game'),
        ]),
    });
}

export function renderGamingView() {
    const state = store.getState();

    const sidebar = el('aside', { className: 'view-sidebar', 'aria-label': 'Gaming menu' }, [
        el('h1', { style: 'font-size:24px;margin-bottom:12px;padding:0 8px;' }, 'Gaming'),
        el('button', { type: 'button', className: 'side-item active', onClick: openMemoryGameModal }, [
            el('span', { className: 'side-icon-circle' }, iconSvg('gaming', { size: 18 })),
            el('span', {}, 'Play Memory Match'),
        ]),
        el('div', { className: 'divider' }),
        el('div', { style: 'padding:0 10px;font-size:13px;color:var(--text-secondary);' },
            state.memoryBestMoves !== null
                ? `Your best Memory Match score: ${state.memoryBestMoves} moves`
                : 'Complete Memory Match to record your personal best!'
        ),
    ]);

    const content = el('div', { className: 'view-content' }, [
        el('section', { className: 'gaming-hero' }, [
            el('div', {}, [
                el('h2', { style: 'font-size:24px;margin-bottom:6px;' }, 'Instant Play: Memory Match Studio'),
                el('p', { style: 'opacity:0.9;font-size:14px;' }, 'Pure vanilla JavaScript puzzle game — zero installs, instant play.'),
            ]),
            el('button', {
                type: 'button',
                id: 'launch-memory-game-btn',
                className: 'btn btn-success',
                onClick: openMemoryGameModal,
            }, 'Play Now'),
        ]),
        el('h2', { style: 'font-size:20px;margin-bottom:14px;' }, 'Featured Games'),
        el('div', { className: 'marketplace-grid' }, state.games.map((game) => el('article', { className: 'card listing-card' }, [
            el('img', { src: game.banner, alt: game.title, className: 'listing-card-img', loading: 'lazy' }),
            el('div', { className: 'listing-card-body', style: 'display:flex;flex-direction:column;gap:8px;flex:1;' }, [
                el('div', { className: 'listing-price', style: 'font-size:16px;' }, game.title),
                el('div', { className: 'listing-location' }, `${game.category} · ${game.players}`),
                el('p', { style: 'font-size:13px;color:var(--text-secondary);' }, game.description),
                el('button', {
                    type: 'button',
                    className: `btn ${game.playable ? 'btn-primary' : 'btn-secondary'} btn-block`,
                    style: 'margin-top:auto;',
                    onClick: () => {
                        if (game.playable) openMemoryGameModal();
                        else showToast(`${game.title} is a featured showcase tile. Try Memory Match Studio to play!`);
                    },
                }, game.playable ? 'Play Now' : 'Preview'),
            ]),
        ]))),
    ]);

    return el('div', { className: 'two-col-layout' }, [sidebar, content]);
}
