/**
 * 12-collection URL, Marketplace offer, sticker, and notification route sanitizer for imported/loaded store state.
 */

import { isSafeImageUrl, isSafeAudioUrl } from '../utils/dom.js';

const VALID_OFFER_STATUS = new Set(['pending', 'accepted', 'declined', 'countered']);

function isPlainObject(val) {
    return Boolean(val) && typeof val === 'object' && !Array.isArray(val);
}

function clampNum(val, min, max, fallback) {
    const n = Number(val);
    return Number.isFinite(n) ? Math.max(min, Math.min(max, Math.round(n))) : fallback;
}

function sanitizeUrlList(items, field, fallback) {
    for (const item of items || []) {
        if (!isPlainObject(item)) continue;
        if (item[field] && !isSafeImageUrl(item[field])) item[field] = fallback;
    }
}

export function sanitizeImportedUrls(data) {
    for (const user of Object.values(data.users || {})) {
        if (!isPlainObject(user)) continue;
        if (user.avatar && !isSafeImageUrl(user.avatar)) user.avatar = './images/avatars/user1.jpg';
        if (user.cover && !isSafeImageUrl(user.cover)) user.cover = './images/stories/story2.jpg';
    }
    for (const post of data.posts || []) {
        if (!isPlainObject(post)) continue;
        if (post.image && !isSafeImageUrl(post.image)) post.image = '';
        if (Array.isArray(post.images)) post.images = post.images.filter(isSafeImageUrl).slice(0, 4);
    }
    for (const thread of Object.values(data.threads || {})) {
        for (const msg of thread?.messages || []) {
            if (msg?.image && !isSafeImageUrl(msg.image)) msg.image = '';
            if (msg?.voice?.audioUrl && !isSafeAudioUrl(msg.voice.audioUrl)) delete msg.voice.audioUrl;
            if (msg?.offer && !isPlainObject(msg.offer)) {
                msg.offer = null;
            } else if (isPlainObject(msg?.offer)) {
                const o = msg.offer;
                const parts = Array.isArray(thread.participants) ? thread.participants : [];
                const hasSeller = typeof o.sellerId === 'string' && Object.prototype.hasOwnProperty.call(data.users || {}, o.sellerId);
                const hasBuyer = typeof o.buyerId === 'string' && Object.prototype.hasOwnProperty.call(data.users || {}, o.buyerId);
                if (thread.isGroup || !hasSeller || !hasBuyer || o.sellerId === o.buyerId || !parts.includes(o.sellerId) || !parts.includes(o.buyerId)) {
                    msg.offer = null;
                } else {
                    o.listingId = typeof o.listingId === 'string' ? o.listingId.trim().slice(0, 60) : '';
                    if (o.image && !isSafeImageUrl(o.image)) o.image = './images/marketplace/jacket.jpg';
                    o.title = String(o.title || 'Marketplace Item').trim().slice(0, 80);
                    o.askPrice = clampNum(o.askPrice, 0, 999999, 0);
                    o.amount = clampNum(o.amount, 1, 999999, Math.max(1, o.askPrice));
                    if (!VALID_OFFER_STATUS.has(o.status)) o.status = 'pending';
                    if (o.proposedBy !== o.buyerId && o.proposedBy !== o.sellerId) o.proposedBy = o.buyerId;
                }
            }
        }
    }
    for (const story of data.stories || []) {
        for (const slide of story?.slides || []) {
            if (slide?.image && !isSafeImageUrl(slide.image)) slide.image = './images/stories/story1.jpg';
            if (Array.isArray(slide?.stickers)) {
                slide.stickers = slide.stickers.slice(0, 6).map((st) => ({
                    text: String(st?.text || '').trim().slice(0, 32),
                    xPct: clampNum(st?.xPct, 8, 92, 50),
                    yPct: clampNum(st?.yPct, 12, 86, 45),
                })).filter((st) => st.text);
            } else if (slide && slide.stickers !== undefined) {
                slide.stickers = [];
            }
        }
    }
    sanitizeUrlList(data.marketplace, 'image', './images/marketplace/jacket.jpg');
    sanitizeUrlList(data.groups, 'avatar', './images/posts/golden-wall.jpg');
    sanitizeUrlList(data.videos, 'thumbnail', './images/watch/ramen.jpg');
    sanitizeUrlList(data.gamingStreams, 'thumbnail', './images/gaming/esports-arena.jpg');
    sanitizeUrlList(data.events, 'cover', './images/stories/story1.jpg');
    sanitizeUrlList(data.memories, 'image', './images/stories/story2.jpg');
    sanitizeUrlList(data.pages, 'avatar', './images/sponsored/coffee-beans.jpg');
    sanitizeUrlList(data.sponsored, 'image', './images/sponsored/coffee-beans.jpg');
    for (const notif of data.notifications || []) {
        if (!isPlainObject(notif)) continue;
        if (typeof notif.route !== 'string' || !notif.route.startsWith('#/')) notif.route = '#/feed';
    }
    if (isPlainObject(data.notificationsByUser)) {
        for (const list of Object.values(data.notificationsByUser)) {
            if (!Array.isArray(list)) continue;
            for (const notif of list) {
                if (!isPlainObject(notif)) continue;
                if (typeof notif.route !== 'string' || !notif.route.startsWith('#/')) notif.route = '#/feed';
            }
        }
    }
    return data;
}
