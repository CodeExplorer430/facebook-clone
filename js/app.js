/**
 * Main application bootstrap for home.html persistent Facebook shell:
 * Routing, focus-preserving view updates, Service Worker PWA registration,
 * live offline banner, Command Palette (Ctrl+K), and keyboard shortcuts.
 */

import { store } from './state/store.js';
import { getThreadPeerId } from './state/messengerActions.js';
import { startRouter, navigateTo } from './router.js';
import { clear, el } from './utils/dom.js';
import { t } from './utils/i18n.js';
import { preloadMediaCache } from './utils/mediaStore.js';
import { captureFocusState, restoreFocusState, subscribeViewRender } from './utils/renderBus.js';
import { renderHeader, bindHeaderGlobalDismiss, closePopovers } from './components/header.js';
import { renderChatDock, saveChatDockDrafts } from './components/chatDock.js';
import { closeModal, showToast } from './components/modals.js';
import { closeWatchMiniPlayer, syncWatchMiniPlayer } from './components/watchExtras.js';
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
let lastAppResetGen = store.getResetGeneration();

const ROUTE_TITLE_KEYS = {
    feed: 'navHome',
    post: 'postTitle',
    messages: 'messenger',
    profile: 'profileTitle',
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

function updateDocumentTitle(routeName) {
    const state = store.getState();
    const locale = state.locale || 'en';
    const label = t(ROUTE_TITLE_KEYS[routeName] || 'navHome', {}, locale);
    const blocked = new Set(state.blockedUserIds || []);
    const unreadNotifs = (state.notifications || []).filter((n) => n && !n.read && !blocked.has(n.actorId)).length;
    const unreadMsgs = Object.values(state.threads || {})
        .filter((th) => {
            if (!th || th.archived || th.muted) return false;
            if (!(th.participants || [th.userId]).includes(state.currentUserId)) return false;
            if (!th.isGroup && blocked.has(getThreadPeerId(th, state.currentUserId))) return false;
            return true;
        })
        .reduce((sum, th) => sum + (Number.isFinite(Number(th.unread)) ? Math.max(0, Number(th.unread)) : 0), 0);
    const totalUnread = unreadNotifs + unreadMsgs;
    const prefix = totalUnread > 0 ? `(${totalUnread}) ` : '';
    document.title = `${prefix}${label} · Facebook UI Clone`;
}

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
    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) themeMeta.setAttribute('content', state.theme === 'dark' ? '#242526' : '#0866ff');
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
    if (currentRoute.name === 'feed' && focusedPostIdx >= 0) {
        const cards = main.querySelectorAll('.post-card');
        if (cards[focusedPostIdx]) cards[focusedPostIdx].classList.add('post-card-focused');
    }
}

function renderAll() {
    const gen = store.getResetGeneration();
    if (gen !== lastAppResetGen) {
        lastAppResetGen = gen;
        closeWatchMiniPlayer();
    } else {
        syncWatchMiniPlayer(store.getState());
    }
    const focusSnap = captureFocusState();
    applyDisplayPreferences();
    updateDocumentTitle(currentRoute.name);
    renderHeader(currentRoute.name);
    renderActiveView();
    const dock = document.getElementById('chat-dock');
    if (currentRoute.name === 'messages') {
        saveChatDockDrafts();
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
    const reduced = Boolean(store.getState().settings?.reducedMotion);
    card.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'center' });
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
        document.body.classList.toggle('has-offline-banner', offline);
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

async function init() {
    applyDisplayPreferences();
    bindHeaderGlobalDismiss();
    bindOfflineBanner();
    registerServiceWorker();
    await preloadMediaCache(store.getState()).catch(() => {});

    store.onQuotaError(() => {
        showToast('Browser storage quota reached — changes stay active in memory until you reset demo data.', 4500);
    });

    subscribeViewRender(() => {
        renderActiveView();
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
            const hadPopover = Boolean(document.querySelector('#popover-root .popover-panel'));
            closePopovers({ restoreFocus: hadPopover });
            closeModal();
            return;
        }
        const active = document.activeElement;
        const isTyping = active && (
            ['INPUT', 'TEXTAREA', 'SELECT'].includes(active.tagName)
            || active.isContentEditable
        );
        const modalOpen = Boolean(document.querySelector('#modal-root [aria-modal="true"]'));
        const popoverOpen = Boolean(document.querySelector('#popover-root .popover-panel'));
        if (isTyping || modalOpen || popoverOpen || event.ctrlKey || event.metaKey || event.altKey) return;

        const key = event.key;
        const lowerKey = key.toLowerCase();
        if (pendingGoChord) {
            pendingGoChord = false;
            clearTimeout(chordTimer);
            const targetRoute = CHORD_ROUTES[lowerKey];
            if (targetRoute) {
                event.preventDefault();
                navigateTo(targetRoute);
                return;
            }
        }

        if (lowerKey === 'g') {
            pendingGoChord = true;
            clearTimeout(chordTimer);
            chordTimer = setTimeout(() => { pendingGoChord = false; }, 800);
        } else if (key === '/') {
            const search = document.getElementById('global-search-input');
            if (search) { event.preventDefault(); search.focus(); }
        } else if (key === '?') {
            event.preventDefault();
            openShortcutsModal();
        } else if (lowerKey === 'd') {
            event.preventDefault();
            const next = store.toggleTheme();
            showToast(`Switched to ${next === 'dark' ? 'Dark' : 'Light'} Mode.`);
        } else if (lowerKey === 'n') {
            event.preventDefault();
            openPostComposerModal();
        } else if (lowerKey === 'j' && currentRoute.name === 'feed') {
            event.preventDefault();
            moveFocusedPost(1);
        } else if (lowerKey === 'k' && currentRoute.name === 'feed') {
            event.preventDefault();
            moveFocusedPost(-1);
        } else if (lowerKey === 'l' && currentRoute.name === 'feed') {
            const card = getFocusedPostCard();
            const postId = card?.dataset?.postId;
            if (postId) {
                event.preventDefault();
                store.setReaction(postId, 'like');
            }
        } else if (lowerKey === 'c' && currentRoute.name === 'feed') {
            const card = getFocusedPostCard();
            const input = card?.querySelector('.comment-input-box input');
            if (input) { event.preventDefault(); input.focus(); }
        }
    });

    const skipLink = document.querySelector('.skip-link');
    if (skipLink) {
        skipLink.addEventListener('click', (event) => {
            event.preventDefault();
            const mainEl = document.getElementById('app-main');
            if (mainEl) {
                mainEl.focus();
                mainEl.scrollIntoView?.({ block: 'start' });
            }
        });
    }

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
