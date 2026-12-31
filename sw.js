/**
 * Zero-dependency offline-capable Service Worker for GitHub Pages subpath (/facebook-clone/)
 * and root local development. Network-first for HTML navigations; stale-while-revalidate for assets.
 */

const CACHE_NAME = 'fb-clone-v2.3.0';

const CORE_ASSETS = [
    './',
    './index.html',
    './home.html',
    './404.html',
    './manifest.webmanifest',
    './images/icons/logo.svg',
    './images/icons/login_logo.svg',
    './images/icons/icon-192.png',
    './images/icons/icon-512.png',
    './css/normalize.css',
    './css/tokens.css',
    './css/base.css',
    './css/login.css',
    './css/shell.css',
    './css/stories.css',
    './css/feed.css',
    './css/comments.css',
    './css/views.css',
    './css/gaming.css',
    './css/messenger.css',
    './css/community.css',
    './css/overlays.css',
    './css/polish.css',
    './css/wave4.css',
    './css/v21.css',
    './css/responsive.css',
    './js/app.js',
    './js/login.js',
    './js/router.js',
    './js/components/callModal.js',
    './js/components/chatDock.js',
    './js/components/commandPalette.js',
    './js/components/emojiPicker.js',
    './js/components/header.js',
    './js/components/headerPopovers.js',
    './js/components/headerSearch.js',
    './js/components/imageUploader.js',
    './js/components/mentionMenu.js',
    './js/components/messengerComposer.js',
    './js/components/messengerInfo.js',
    './js/components/messengerMessages.js',
    './js/components/modals.js',
    './js/components/postCard.js',
    './js/components/postComments.js',
    './js/components/postComposer.js',
    './js/components/postModals.js',
    './js/components/postPoll.js',
    './js/components/profileEditModal.js',
    './js/components/shortcutsModal.js',
    './js/components/stories.js',
    './js/components/storyStudio.js',
    './js/components/watchExtras.js',
    './js/data/seed.js',
    './js/data/seedExtras.js',
    './js/data/seedGroupsWatch.js',
    './js/data/seedMarketGaming.js',
    './js/data/seedMessenger.js',
    './js/data/seedPosts.js',
    './js/data/seedUsers.js',
    './js/state/communityActions.js',
    './js/state/messengerActions.js',
    './js/state/platformActions.js',
    './js/state/socialActions.js',
    './js/state/store.js',
    './js/utils/dom.js',
    './js/utils/i18n.js',
    './js/utils/i18nEnFil.js',
    './js/utils/i18nEsFr.js',
    './js/utils/icons.js',
    './js/utils/renderBus.js',
    './js/utils/richText.js',
    './js/utils/watchAudio.js',
    './js/views/eventsView.js',
    './js/views/feedView.js',
    './js/views/friendsView.js',
    './js/views/gamingView.js',
    './js/views/groupDetailView.js',
    './js/views/groupsView.js',
    './js/views/marketplaceView.js',
    './js/views/memoriesView.js',
    './js/views/messagesView.js',
    './js/views/pagesView.js',
    './js/views/postView.js',
    './js/views/profileView.js',
    './js/views/savedView.js',
    './js/views/searchView.js',
    './js/views/settingsView.js',
    './js/views/watchView.js',
];

function offlineResponse() {
    return new Response('Offline — resource not cached.', {
        status: 503,
        statusText: 'Service Unavailable',
        headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    });
}

self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(CACHE_NAME)
            .then((cache) => cache.addAll(CORE_ASSETS))
            .then(() => self.skipWaiting())
    );
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys()
            .then((keys) => Promise.all(
                keys.filter((key) => key.startsWith('fb-clone-') && key !== CACHE_NAME)
                    .map((key) => caches.delete(key))
            ))
            .then(() => self.clients.claim())
    );
});

self.addEventListener('fetch', (event) => {
    const req = event.request;
    if (req.method !== 'GET') return;

    const url = new URL(req.url);
    if (url.origin !== self.location.origin) return;

    if (req.mode === 'navigate') {
        event.respondWith(
            fetch(req)
                .then((res) => {
                    if (res.ok) {
                        const copy = res.clone();
                        event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)));
                    }
                    return res;
                })
                .catch(() => caches.match(req)
                    .then((hit) => hit || caches.match('./home.html') || caches.match('./index.html'))
                    .then((hit) => hit || offlineResponse()))
        );
        return;
    }

    event.respondWith(
        caches.match(req).then((cached) => {
            const networkFetch = fetch(req)
                .then((res) => {
                    if (res.ok && res.type === 'basic') {
                        const copy = res.clone();
                        event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)));
                    }
                    return res;
                })
                .catch(() => cached || offlineResponse());
            if (cached) {
                event.waitUntil(networkFetch);
                return cached;
            }
            return networkFetch;
        })
    );
});
