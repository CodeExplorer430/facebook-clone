import test from 'node:test';
import assert from 'node:assert/strict';
import { parseHash } from '../../js/router.js';
import { isSafeImageUrl, isSafeAudioUrl, formatRelativeTime, formatDuration } from '../../js/utils/dom.js';
import { extractTrendingTags } from '../../js/utils/richText.js';
import { MESSAGES, SUPPORTED_LOCALES, t, mapLangLabelToLocale } from '../../js/utils/i18n.js';
import { dataUrlToBlob, collectMediaRefs, isIdbMediaRef } from '../../js/utils/mediaStore.js';

test('parseHash resolves valid routes, params, query strings, malformed URI encoding, and falls back safely', () => {
    assert.deepEqual(parseHash(''), { name: 'feed', param: null });
    assert.deepEqual(parseHash('#/feed'), { name: 'feed', param: null });
    assert.deepEqual(parseHash('#/feed?tab=top'), { name: 'feed', param: null });
    assert.deepEqual(parseHash('#/post/post-1'), { name: 'post', param: 'post-1' });
    assert.deepEqual(parseHash('#/profile/user2'), { name: 'profile', param: 'user2' });
    assert.deepEqual(parseHash('#/messages/gchat-crew'), { name: 'messages', param: 'gchat-crew' });
    assert.deepEqual(parseHash('#/groups/grp-1'), { name: 'groups', param: 'grp-1' });
    assert.deepEqual(parseHash('#/events/ev-1'), { name: 'events', param: 'ev-1' });
    assert.deepEqual(parseHash('#/memories'), { name: 'memories', param: null });
    assert.deepEqual(parseHash('#/pages/pg-1'), { name: 'pages', param: 'pg-1' });
    assert.deepEqual(parseHash('#/search/coffee'), { name: 'search', param: 'coffee' });
    assert.deepEqual(parseHash('#/search/%ZZ'), { name: 'search', param: '%ZZ' });
    assert.deepEqual(parseHash('#/settings'), { name: 'settings', param: null });
    assert.deepEqual(parseHash('#/MARKETPLACE/mkt-1'), { name: 'marketplace', param: 'mkt-1' });
    assert.deepEqual(parseHash('#/unknown-route/abc'), { name: 'feed', param: null });
    assert.deepEqual(parseHash('#///'), { name: 'feed', param: null });
});

test('isSafeImageUrl and isSafeAudioUrl enforce HTTPS-only, safe data URIs, and reject XSS/traversal', () => {
    assert.equal(isSafeImageUrl('./images/avatars/user1.jpg'), true);
    assert.equal(isSafeImageUrl('images/stories/story1.jpg'), true);
    assert.equal(isSafeImageUrl('https://example.com/photo.jpg'), true);
    assert.equal(isSafeImageUrl('data:image/png;base64,AAAA'), true);
    assert.equal(isSafeImageUrl('idb://img-m12345-abcd1234'), true);

    assert.equal(isSafeImageUrl('http://example.com/photo.jpg'), false);
    assert.equal(isSafeImageUrl('javascript:alert(1)'), false);
    assert.equal(isSafeImageUrl('data:text/html;base64,PHNjcmlwdD4='), false);
    assert.equal(isSafeImageUrl('idb://../traversal'), false);
    assert.equal(isSafeImageUrl('./images/../secret.txt'), false);
    assert.equal(isSafeImageUrl('./images/%2e%2e/secret.txt'), false);
    assert.equal(isSafeImageUrl('/images/avatars/user1.jpg'), false);
    assert.equal(isSafeImageUrl(''), false);

    assert.equal(isSafeAudioUrl('blob:https://example.com/123'), true);
    assert.equal(isSafeAudioUrl('idb://voice-m12345-abcd1234'), true);
    assert.equal(isSafeAudioUrl('data:audio/webm;base64,AAAA'), true);
    assert.equal(isSafeAudioUrl('data:audio/webm;codecs=opus;base64,AAAA'), true);
    assert.equal(isSafeAudioUrl('data:audio/ogg;codecs=opus;base64,AAAA'), true);
    assert.equal(isSafeAudioUrl('data:audio/mp4;codecs="mp4a.40.2";base64,AAAA'), true);
    assert.equal(isSafeAudioUrl('data:audio/aac;base64,AAAA'), true);
    assert.equal(isSafeAudioUrl('javascript:alert(1)'), false);
    assert.equal(isSafeAudioUrl('data:text/html;base64,AAAA'), false);
});

test('formatRelativeTime and formatDuration format timestamps and seconds deterministically', () => {
    const now = 1_700_000_000_000;
    assert.equal(formatRelativeTime(0, now), 'Just now');
    assert.equal(formatRelativeTime('not-a-timestamp', now), 'Just now');
    assert.equal(formatRelativeTime(now - 20_000, now), 'Just now');
    assert.equal(formatRelativeTime(now - 5 * 60_000, now), '5m');
    assert.equal(formatRelativeTime(now - 3 * 3_600_000, now), '3h');
    assert.equal(formatRelativeTime(now - 2 * 86_400_000, now), '2d');

    assert.equal(formatDuration(265), '4:25');
    assert.equal(formatDuration(0), '0:00');
    assert.equal(formatDuration(-5), '0:00');
});

test('extractTrendingTags counts hashtags per post, ignores URL fragments, and supports Unicode', () => {
    const tags = extractTrendingTags([
        { text: 'Morning brew #CoffeeWalk #coffeewalk #MetroManila https://example.com/#ignoredFragment' },
        { text: 'Weekend meetup #CoffeeWalk #35mmFilm #CaféManila' },
    ], 5);
    assert.deepEqual(tags[0], { tag: 'CoffeeWalk', count: 2 });
    assert.equal(tags.some((x) => x.tag === 'ignoredFragment'), false);
    assert.equal(tags.some((x) => x.tag === 'CaféManila'), true);
});

test('i18n translates across en/fil/es/fr with interpolation and safe fallback', () => {
    assert.equal(t('loginSubmit', {}, 'fil'), 'Mag-log In');
    assert.equal(t('loginSubmit', {}, 'es'), 'Iniciar sesión');
    assert.equal(t('loginSubmit', {}, 'fr'), 'Se connecter');
    assert.equal(t('composerPrompt', { name: 'Sarah' }, 'fil'), 'Ano ang nasa isip mo, Sarah?');
    assert.equal(t('loginSubmit', {}, 'unknown'), 'Log In');
    assert.equal(mapLangLabelToLocale('Français (France)'), 'fr');
    assert.equal(mapLangLabelToLocale('Filipino'), 'fil');

    // Enforce 100% key and {placeholder} parity across all 4 locales
    const enKeys = Object.keys(MESSAGES.en);
    assert.ok(enKeys.length >= 100, `Expected full catalog (>=100 keys), got ${enKeys.length}`);
    for (const { code } of SUPPORTED_LOCALES) {
        const dict = MESSAGES[code];
        assert.ok(dict, `Missing locale bundle: ${code}`);
        for (const key of enKeys) {
            assert.equal(typeof dict[key], 'string', `Missing key "${key}" in locale "${code}"`);
            assert.ok(dict[key].trim().length > 0, `Empty translation for "${key}" in locale "${code}"`);
            const enVars = [...MESSAGES.en[key].matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
            const locVars = [...dict[key].matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
            assert.deepEqual(locVars, enVars, `Placeholder mismatch for "${key}" in locale "${code}"`);
        }
    }
});

test('mediaStore validates idb:// refs, decodes base64 data URLs, and collects refs across all 12 collections', () => {
    assert.equal(isIdbMediaRef('idb://img-abc12345-xyz'), true);
    assert.equal(isIdbMediaRef('idb://bad/path'), false);
    const blob = dataUrlToBlob('data:image/png;base64,iVBORw0KGgo=');
    assert.ok(blob && blob.type === 'image/png' && blob.size > 0);
    assert.equal(dataUrlToBlob('not-a-data-url'), null);

    const refs = collectMediaRefs({
        users: { u1: { avatar: 'idb://img-11111111', cover: 'idb://img-22222222' } },
        posts: [{ image: 'idb://img-33333333', images: ['idb://img-44444444'] }],
        stories: [{ slides: [{ image: 'idb://img-55555555' }] }],
        threads: { t1: { messages: [{ image: 'idb://img-66666666', voice: { audioUrl: 'idb://voice-77777777' }, offer: { image: 'idb://img-12345678' } }] } },
        marketplace: [{ image: 'idb://img-88888888' }],
        groups: [{ avatar: 'idb://img-99999999' }],
        videos: [{ thumbnail: 'idb://img-aaaaaaaa' }],
        gamingStreams: [{ thumbnail: 'idb://img-bbbbbbbb' }],
        events: [{ cover: 'idb://img-cccccccc' }],
        memories: [{ image: 'idb://img-dddddddd' }],
        pages: [{ avatar: 'idb://img-eeeeeeee' }],
        sponsored: [{ image: 'idb://img-ffffffff' }],
    });
    assert.equal(refs.size, 16);
});
