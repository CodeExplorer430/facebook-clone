/**
 * Zero-dependency offline-capable Service Worker for GitHub Pages subpath (/facebook-clone/)
 * and root local development. Network-first for HTML navigations; stale-while-revalidate for assets.
 */

const CACHE_NAME = 'fb-clone-v2.1.0';

const CORE_ASSETS = [
    './',
    './index.html',
    './home.html',
    './manifest.webmanifest',
    './images/icons/logo.svg',
    './images/icons/login_logo.svg',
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
    './js/login.js',
    './js/app.js',
    './js/router.js',
];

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
                        caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
                    }
                    return res;
                })
                .catch(() => caches.match(req).then((hit) => hit || caches.match('./home.html') || caches.match('./index.html')))
        );
        return;
    }

    event.respondWith(
        caches.match(req).then((cached) => {
            const networkFetch = fetch(req)
                .then((res) => {
                    if (res.ok && res.type === 'basic') {
                        const copy = res.clone();
                        caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
                    }
                    return res;
                })
                .catch(() => cached);
            return cached || networkFetch;
        })
    );
});
