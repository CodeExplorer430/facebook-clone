/**
 * Hash-based client router for persistent Facebook web shell.
 * Subpath-safe on GitHub Pages (/facebook-clone/home.html#/feed).
 */

export const VALID_ROUTES = new Set([
    'feed',
    'messages',
    'profile',
    'friends',
    'watch',
    'marketplace',
    'groups',
    'gaming',
    'saved',
    'events',
    'memories',
    'pages',
    'search',
    'settings',
]);

export function parseHash(rawHash) {
    const cleaned = String(rawHash || '').replace(/^#\/?/, '').trim();
    if (!cleaned) return { name: 'feed', param: null };
    const [segment, ...rest] = cleaned.split('/').filter(Boolean);
    const name = segment.toLowerCase();
    if (!VALID_ROUTES.has(name)) {
        return { name: 'feed', param: null };
    }
    return {
        name,
        param: rest.length > 0 ? decodeURIComponent(rest.join('/')) : null,
    };
}

export function navigateTo(routeName, param = null) {
    const target = VALID_ROUTES.has(routeName) ? routeName : 'feed';
    const nextHash = param ? `#/${target}/${encodeURIComponent(param)}` : `#/${target}`;
    if (window.location.hash !== nextHash) {
        window.location.hash = nextHash;
    } else {
        window.dispatchEvent(new HashChangeEvent('hashchange'));
    }
}

export function startRouter(onRoute) {
    function handle() {
        const route = parseHash(window.location.hash);
        onRoute(route);
        window.scrollTo({ top: 0, behavior: 'instant' });
    }

    window.addEventListener('hashchange', handle);
    handle();

    return () => window.removeEventListener('hashchange', handle);
}
