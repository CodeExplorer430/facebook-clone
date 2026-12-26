import test from 'node:test';
import assert from 'node:assert/strict';
import { parseHash } from '../../js/router.js';
import { isSafeImageUrl, formatRelativeTime } from '../../js/utils/dom.js';

test('parseHash resolves valid routes, params, and falls back safely to feed', () => {
    assert.deepEqual(parseHash(''), { name: 'feed', param: null });
    assert.deepEqual(parseHash('#/feed'), { name: 'feed', param: null });
    assert.deepEqual(parseHash('#/profile/user2'), { name: 'profile', param: 'user2' });
    assert.deepEqual(parseHash('#/messages/gchat-crew'), { name: 'messages', param: 'gchat-crew' });
    assert.deepEqual(parseHash('#/groups/grp-1'), { name: 'groups', param: 'grp-1' });
    assert.deepEqual(parseHash('#/events'), { name: 'events', param: null });
    assert.deepEqual(parseHash('#/memories'), { name: 'memories', param: null });
    assert.deepEqual(parseHash('#/pages'), { name: 'pages', param: null });
    assert.deepEqual(parseHash('#/search/coffee'), { name: 'search', param: 'coffee' });
    assert.deepEqual(parseHash('#/settings'), { name: 'settings', param: null });
    assert.deepEqual(parseHash('#/MARKETPLACE'), { name: 'marketplace', param: null });
    assert.deepEqual(parseHash('#/unknown-route/abc'), { name: 'feed', param: null });
});

test('isSafeImageUrl allows relative images, https, valid base64 images and rejects XSS/traversal', () => {
    assert.equal(isSafeImageUrl('./images/avatars/user1.jpg'), true);
    assert.equal(isSafeImageUrl('images/stories/story1.jpg'), true);
    assert.equal(isSafeImageUrl('https://example.com/photo.jpg'), true);
    assert.equal(isSafeImageUrl('data:image/png;base64,AAAA'), true);

    assert.equal(isSafeImageUrl('javascript:alert(1)'), false);
    assert.equal(isSafeImageUrl('data:text/html;base64,PHNjcmlwdD4='), false);
    assert.equal(isSafeImageUrl('./images/../secret.txt'), false);
    assert.equal(isSafeImageUrl('/images/avatars/user1.jpg'), false);
    assert.equal(isSafeImageUrl(''), false);
});

test('formatRelativeTime formats seconds, minutes, hours, and days deterministically', () => {
    const now = 1_700_000_000_000;
    assert.equal(formatRelativeTime(now - 20_000, now), 'Just now');
    assert.equal(formatRelativeTime(now - 5 * 60_000, now), '5m');
    assert.equal(formatRelativeTime(now - 3 * 3_600_000, now), '3h');
    assert.equal(formatRelativeTime(now - 2 * 86_400_000, now), '2d');
});
