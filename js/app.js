/**
 * Main application bootstrap for home.html persistent Facebook shell.
 */

import { store } from './state/store.js';
import { startRouter } from './router.js';
import { clear } from './utils/dom.js';
import { renderHeader, bindHeaderGlobalDismiss, closePopovers } from './components/header.js';
import { renderChatDock } from './components/chatDock.js';
import { closeModal } from './components/modals.js';

import { renderFeedView } from './views/feedView.js';
import { renderProfileView } from './views/profileView.js';
import { renderFriendsView } from './views/friendsView.js';
import { renderWatchView } from './views/watchView.js';
import { renderMarketplaceView } from './views/marketplaceView.js';
import { renderGroupsView } from './views/groupsView.js';
import { renderGamingView } from './views/gamingView.js';
import { renderSavedView } from './views/savedView.js';

const VIEW_MAP = {
    feed: renderFeedView,
    profile: renderProfileView,
    friends: renderFriendsView,
    watch: renderWatchView,
    marketplace: renderMarketplaceView,
    groups: renderGroupsView,
    gaming: renderGamingView,
    saved: renderSavedView,
};

let currentRoute = { name: 'feed', param: null };
let activeViewCleanup = null;

function applyTheme() {
    document.documentElement.dataset.theme = store.getState().theme;
}

function renderActiveView() {
    const main = document.getElementById('app-main');
    if (!main) return;
    if (typeof activeViewCleanup === 'function') {
        activeViewCleanup();
        activeViewCleanup = null;
    }
    clear(main);
    const renderer = VIEW_MAP[currentRoute.name] || renderFeedView;
    const result = renderer(currentRoute.param);
    if (result && result.node) {
        main.appendChild(result.node);
        activeViewCleanup = result.cleanup || null;
    } else if (result) {
        main.appendChild(result);
    }
}

function renderAll() {
    applyTheme();
    renderHeader(currentRoute.name);
    renderActiveView();
    renderChatDock();
}

function init() {
    applyTheme();
    bindHeaderGlobalDismiss();

    store.subscribe(() => {
        renderAll();
    });

    document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape') {
            closePopovers();
            closeModal();
        }
        if (event.key === '/' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) {
            const search = document.getElementById('global-search-input');
            if (search) {
                event.preventDefault();
                search.focus();
            }
        }
    });

    startRouter((route) => {
        currentRoute = route;
        closePopovers();
        renderAll();
    });
}

document.addEventListener('DOMContentLoaded', init);
