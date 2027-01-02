/**
 * Hash-based client router for persistent Facebook web shell.
 * Subpath-safe on GitHub Pages (/facebook-clone/home.html#/feed).
 */

export const VALID_ROUTES = new Set([
    'feed',
    'post',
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

function safeDecode(raw) {
    try {
        return decodeURIComponent(raw);
    } catch {
        return raw;
    }
}

export function parseHash(rawHash) {
    const withoutQuery = String(rawHash || '').split('?')[0];
    const cleaned = withoutQuery.replace(/^#\/?/, '').trim();
    if (!cleaned) return { name: 'feed', param: null };
    const [segment, ...rest] = cleaned.split('/').filter(Boolean);
    if (!segment) return { name: 'feed', param: null };
    const name = segment.toLowerCase();
    if (!VALID_ROUTES.has(name)) {
        return { name: 'feed', param: null };
    }
    return {
        name,
        param: rest.length > 0 ? safeDecode(rest.join('/')) : null,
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
    let lastRouteName = null;

    function handle() {
        const rawHash = window.location.hash || '';
        if (lastRouteName !== null && rawHash.startsWith('#') && !rawHash.startsWith('#/')) {
            const targetId = rawHash.slice(1);
            if (targetId && typeof document !== 'undefined' && document.getElementById(targetId)) return;
        }
        const route = parseHash(rawHash);
        const stayingInMessages = lastRouteName === 'messages' && route.name === 'messages';
        lastRouteName = route.name;
        onRoute(route);
        if (!stayingInMessages) {
            window.scrollTo({ top: 0, behavior: 'instant' });
        }
    }

    window.addEventListener('hashchange', handle);
    handle();

    return () => window.removeEventListener('hashchange', handle);
}
