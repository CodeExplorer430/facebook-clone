/**
 * Main application bootstrap for home.html persistent Facebook shell:
 * Routing, focus-preserving view updates, Service Worker PWA registration,
 * live offline banner, Command Palette (Ctrl+K), and keyboard shortcuts.
 */

import { store } from './state/store.js';
import { startRouter, navigateTo } from './router.js';
import { clear, el } from './utils/dom.js';
import { t } from './utils/i18n.js';
import { captureFocusState, restoreFocusState, subscribeViewRender } from './utils/renderBus.js';
import { renderHeader, bindHeaderGlobalDismiss, closePopovers } from './components/header.js';
import { renderChatDock } from './components/chatDock.js';
import { closeModal, showToast } from './components/modals.js';
import { openPostComposerModal } from './components/postComposer.js';
import { openShortcutsModal } from './components/shortcutsModal.js';
import { openCommandPalette } from './components/commandPalette.js';

import { renderFeedView } from './views/feedView.js';
import { renderPostView } from './views/postView.js';
import { renderMessagesView } from './views/messagesView.js';
import { renderProfileView } from './views/profileView.js';
import { renderFriendsView } from './views/friendsView.js';
import { renderWatchView } from './views/watchView.js';
import { renderMarketplaceView } from './views/marketplaceView.js';
import { renderGroupsView } from './views/groupsView.js';
import { renderGamingView } from './views/gamingView.js';
import { renderSavedView } from './views/savedView.js';
import { renderEventsView } from './views/eventsView.js';
import { renderMemoriesView } from './views/memoriesView.js';
import { renderPagesView } from './views/pagesView.js';
import { renderSearchView } from './views/searchView.js';
import { renderSettingsView } from './views/settingsView.js';

const VIEW_MAP = {
    feed: renderFeedView,
    post: renderPostView,
    messages: renderMessagesView,
    profile: renderProfileView,
    friends: renderFriendsView,
    watch: renderWatchView,
    marketplace: renderMarketplaceView,
    groups: renderGroupsView,
    gaming: renderGamingView,
    saved: renderSavedView,
    events: renderEventsView,
    memories: renderMemoriesView,
    pages: renderPagesView,
    search: renderSearchView,
    settings: renderSettingsView,
};

const CHORD_ROUTES = {
    f: 'feed',
    m: 'messages',
    p: 'profile',
    w: 'watch',
    k: 'marketplace',
    e: 'events',
    s: 'settings',
};

let currentRoute = { name: 'feed', param: null };
let activeViewCleanup = null;
let focusedPostIdx = -1;
let pendingGoChord = false;
let chordTimer = null;

const ROUTE_TITLE_KEYS = {
    feed: 'navHome',
    post: 'postTitle',
    messages: 'messenger',
    profile: 'posts',
    friends: 'friendsTitle',
    watch: 'videoTitle',
    marketplace: 'marketplace',
    groups: 'groupsTitle',
    gaming: 'gamingTitle',
    saved: 'savedTitle',
    events: 'eventsTitle',
    memories: 'memoriesTitle',
    pages: 'pagesTitle',
    search: 'searchResults',
    settings: 'settingsPrivacy',
};

function announceRoute(routeName) {
    const announcer = document.getElementById('route-announcer');
    if (!announcer) return;
    const locale = store.getState().locale || 'en';
    const label = t(ROUTE_TITLE_KEYS[routeName] || 'navHome', {}, locale);
    announcer.textContent = t('navigatedTo', { view: label }, locale);
}

function applyDisplayPreferences() {
    const state = store.getState();
    const root = document.documentElement;
    root.dataset.theme = state.theme;
    root.lang = state.locale || 'en';
    root.classList.toggle('compact-mode', Boolean(state.settings?.compactMode));
    root.classList.toggle('reduced-motion', Boolean(state.settings?.reducedMotion));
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
    const focusSnap = captureFocusState();
    applyDisplayPreferences();
    renderHeader(currentRoute.name);
    renderActiveView();
    const dock = document.getElementById('chat-dock');
    if (currentRoute.name === 'messages') {
        if (dock) clear(dock);
    } else {
        renderChatDock();
    }
    restoreFocusState(focusSnap);
}

function moveFocusedPost(delta) {
    const cards = Array.from(document.querySelectorAll('#app-main .post-card'));
    if (!cards.length) return;
    cards.forEach((c) => c.classList.remove('post-card-focused'));
    focusedPostIdx = focusedPostIdx < 0
        ? (delta > 0 ? 0 : cards.length - 1)
        : Math.max(0, Math.min(cards.length - 1, focusedPostIdx + delta));
    const card = cards[focusedPostIdx];
    card.classList.add('post-card-focused');
    card.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

function getFocusedPostCard() {
    return document.querySelector('#app-main .post-card.post-card-focused')
        || document.querySelector('#app-main .post-card');
}

function bindOfflineBanner() {
    let banner = document.getElementById('offline-banner');
    if (!banner) {
        banner = el('div', { id: 'offline-banner', className: 'offline-banner hidden', role: 'status' }, 'You are offline — browsing cached demo mode.');
        document.body.appendChild(banner);
    }
    const sync = () => {
        const offline = navigator.onLine === false;
        banner.classList.toggle('hidden', !offline);
    };
    window.addEventListener('online', () => { sync(); showToast('Back online.'); });
    window.addEventListener('offline', () => { sync(); showToast('Offline mode active.'); });
    sync();
}

function registerServiceWorker() {
    if (!('serviceWorker' in navigator)) return;
    if (!['http:', 'https:'].includes(window.location.protocol)) return;
    navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(() => {
        // Ignore registration errors in restricted browser contexts.
    });
}

function init() {
    applyDisplayPreferences();
    bindHeaderGlobalDismiss();
    bindOfflineBanner();
    registerServiceWorker();

    store.onQuotaError(() => {
        showToast('Browser storage quota reached — changes stay active in memory until you reset demo data.', 4500);
    });

    subscribeViewRender(() => {
        const focusSnap = captureFocusState();
        renderActiveView();
        restoreFocusState(focusSnap);
    });

    store.subscribe(() => {
        renderAll();
    });

    document.addEventListener('keydown', (event) => {
        if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
            event.preventDefault();
            closePopovers();
            openCommandPalette();
            return;
        }
        if (event.key === 'Escape') {
            closePopovers();
            closeModal();
            return;
        }
        const active = document.activeElement;
        const isTyping = active && (
            ['INPUT', 'TEXTAREA', 'SELECT'].includes(active.tagName)
            || active.isContentEditable
        );
        const modalOpen = Boolean(document.querySelector('#modal-root [aria-modal="true"]'));
        if (isTyping || modalOpen || event.ctrlKey || event.metaKey || event.altKey) return;

        const key = event.key;
        if (pendingGoChord) {
            pendingGoChord = false;
            clearTimeout(chordTimer);
            const targetRoute = CHORD_ROUTES[key.toLowerCase()];
            if (targetRoute) {
                event.preventDefault();
                navigateTo(targetRoute);
                return;
            }
        }

        if (key === 'g') {
            pendingGoChord = true;
            clearTimeout(chordTimer);
            chordTimer = setTimeout(() => { pendingGoChord = false; }, 800);
        } else if (key === '/') {
            const search = document.getElementById('global-search-input');
            if (search) { event.preventDefault(); search.focus(); }
        } else if (key === '?') {
            event.preventDefault();
            openShortcutsModal();
        } else if (key === 'd') {
            event.preventDefault();
            const next = store.toggleTheme();
            showToast(`Switched to ${next === 'dark' ? 'Dark' : 'Light'} Mode.`);
        } else if (key === 'n') {
            event.preventDefault();
            openPostComposerModal();
        } else if (key === 'j' && currentRoute.name === 'feed') {
            event.preventDefault();
            moveFocusedPost(1);
        } else if (key === 'k' && currentRoute.name === 'feed') {
            event.preventDefault();
            moveFocusedPost(-1);
        } else if (key === 'l' && currentRoute.name === 'feed') {
            const card = getFocusedPostCard();
            const postId = card?.dataset?.postId;
            if (postId) {
                event.preventDefault();
                store.setReaction(postId, 'like');
            }
        } else if (key === 'c' && currentRoute.name === 'feed') {
            const card = getFocusedPostCard();
            const input = card?.querySelector('.comment-input-box input');
            if (input) { event.preventDefault(); input.focus(); }
        }
    });

    startRouter((route) => {
        currentRoute = route;
        focusedPostIdx = -1;
        if (route.name !== 'messages') {
            store.setActiveMessengerThread(null);
        }
        closePopovers();
        closeModal();
        renderAll();
        announceRoute(route.name);
    });
}

document.addEventListener('DOMContentLoaded', init);
