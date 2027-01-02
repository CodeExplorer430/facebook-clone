/**
 * Zero-dependency offline-capable Service Worker for GitHub Pages subpath (/facebook-clone/)
 * and root local development. Precaches 100% of JS modules, CSS stylesheets, and local images.
 */

const CACHE_NAME = 'fb-clone-v2.9.9';

const CORE_ASSETS = [
    './',
    './index.html',
    './home.html',
    './404.html',
    './manifest.webmanifest',
    './images/avatars/user1.jpg',
    './images/avatars/user2.jpg',
    './images/avatars/user3.jpg',
    './images/avatars/user4.jpg',
    './images/avatars/user5.jpg',
    './images/avatars/user6.jpg',
    './images/avatars/user7.jpg',
    './images/avatars/user8.jpg',
    './images/avatars/user9.jpg',
    './images/avatars/user10.jpg',
    './images/gaming/cozy-minecraft.jpg',
    './images/gaming/esports-arena.jpg',
    './images/gaming/fps-clutch.jpg',
    './images/gaming/mobile-esports.jpg',
    './images/gaming/racing-cup.jpg',
    './images/gaming/rpg-setup.jpg',
    './images/icons/icon-192.png',
    './images/icons/icon-512.png',
    './images/icons/login_logo.svg',
    './images/icons/logo.svg',
    './images/marketplace/bike.jpg',
    './images/marketplace/camera.jpg',
    './images/marketplace/chair.jpg',
    './images/marketplace/guitar.jpg',
    './images/marketplace/jacket.jpg',
    './images/marketplace/keyboard.jpg',
    './images/marketplace/monitor.jpg',
    './images/marketplace/pourover.jpg',
    './images/marketplace/scooter.jpg',
    './images/marketplace/shoes.jpg',
    './images/posts/baguio-pines.jpg',
    './images/posts/cookies.jpg',
    './images/posts/desk-setup.jpg',
    './images/posts/golden-wall.jpg',
    './images/posts/running-10k.jpg',
    './images/posts/vinyl-records.jpg',
    './images/sponsored/ad1.jpg',
    './images/sponsored/ad2.jpg',
    './images/sponsored/backpack.jpg',
    './images/sponsored/coffee-beans.jpg',
    './images/stories/story1.jpg',
    './images/stories/story2.jpg',
    './images/stories/story3.jpg',
    './images/watch/desk-lighting.jpg',
    './images/watch/ramen.jpg',
    './images/watch/running-drills.jpg',
    './images/watch/street-walk.jpg',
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
    './js/components/postComposerDrafts.js',
    './js/components/postModals.js',
    './js/components/postPoll.js',
    './js/components/postReactionDock.js',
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
    './js/state/messengerModeration.js',
    './js/state/platformActions.js',
    './js/state/socialActions.js',
    './js/state/store.js',
    './js/state/storeNormalize.js',
    './js/state/storePersona.js',
    './js/state/storeSanitize.js',
    './js/utils/dom.js',
    './js/utils/i18n.js',
    './js/utils/i18nEnFil.js',
    './js/utils/i18nEsFr.js',
    './js/utils/icons.js',
    './js/utils/mediaStore.js',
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

function safeCachePut(req, res) {
    if (!res || res.status !== 200 || res.type !== 'basic') return Promise.resolve();
    const copy = res.clone();
    return caches.open(CACHE_NAME)
        .then((cache) => cache.put(req, copy))
        .catch(() => {});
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
                    if (res.status === 200 && res.type === 'basic') {
                        event.waitUntil(safeCachePut(req, res));
                    }
                    return res;
                })
                .catch(async () => (
                    (await caches.match(req, { ignoreSearch: true }))
                    || (await caches.match('./home.html'))
                    || (await caches.match('./index.html'))
                    || offlineResponse()
                ))
        );
        return;
    }

    const revalidatePromise = fetch(req)
        .then((res) => {
            if (res.status === 200 && res.type === 'basic') {
                return safeCachePut(req, res).then(() => res);
            }
            return res;
        })
        .catch(() => null);

    event.waitUntil(revalidatePromise);
    event.respondWith(
        caches.match(req).then((cached) => {
            if (cached) return cached;
            return revalidatePromise.then((res) => res || offlineResponse());
        })
    );
});
