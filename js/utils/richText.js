/**
 * XSS-safe rich text tokenizer for #hashtags and @mentions (builds real DOM nodes, zero innerHTML).
 * Also extracts trending #hashtags across visible posts.
 */

import { el } from './dom.js';

const TOKEN_RE = /(#(?=[\p{L}\p{N}_]{2,32}(?![\p{L}\p{N}_]))[\p{L}\p{N}_]*\p{L}[\p{L}\p{N}_]*)|(@\p{L}(?:[\p{L}\p{N}_.-]{0,29}[\p{L}\p{N}_]))/gu;

function findMentionedUser(handle, usersMap) {
    if (!usersMap || typeof usersMap !== 'object') return null;
    const target = handle.toLowerCase();
    for (const user of Object.values(usersMap)) {
        if (!user || !user.name) continue;
        const first = user.name.split(/\s+/)[0].toLowerCase();
        const compact = user.name.replace(/\s+/g, '').toLowerCase();
        if (first === target || compact === target || user.id.toLowerCase() === target) {
            return user;
        }
    }
    return null;
}

export function renderRichText(rawText, usersMap = {}, { onColoredBg = false } = {}) {
    const text = String(rawText || '');
    const frag = document.createDocumentFragment();
    let lastIndex = 0;

    for (const match of text.matchAll(TOKEN_RE)) {
        const idx = match.index ?? 0;
        const token = match[0];

        // Avoid splitting email addresses like user@domain.com or URL #fragments
        const prevChar = idx > 0 ? text[idx - 1] : '';
        if (token.startsWith('@') && /[\p{L}\p{N}._%+-]/u.test(prevChar)) {
            continue;
        }
        if (token.startsWith('#') && idx > 0 && !/[\s([{"'—–-]/.test(prevChar)) {
            continue;
        }

        if (idx > lastIndex) {
            frag.appendChild(document.createTextNode(text.slice(lastIndex, idx)));
        }

        if (token.startsWith('#')) {
            const tag = token.slice(1);
            frag.appendChild(el('a', {
                href: `#/search/${encodeURIComponent(tag)}`,
                className: onColoredBg ? 'hashtag-link hashtag-on-color' : 'hashtag-link',
            }, token));
        } else {
            const user = findMentionedUser(token.slice(1), usersMap);
            if (user) {
                frag.appendChild(el('a', {
                    href: `#/profile/${encodeURIComponent(user.id)}`,
                    className: onColoredBg ? 'mention-link hashtag-on-color' : 'mention-link',
                    title: user.name,
                }, token));
            } else {
                frag.appendChild(document.createTextNode(token));
            }
        }
        lastIndex = idx + token.length;
    }

    if (lastIndex < text.length) {
        frag.appendChild(document.createTextNode(text.slice(lastIndex)));
    }
    return frag;
}

export function extractTrendingTags(posts = [], limit = 6) {
    const counts = new Map();
    const displayCase = new Map();
    for (const post of posts) {
        const text = String(post?.text || '');
        const seenInPost = new Set();
        for (const match of text.matchAll(/#((?=[\p{L}\p{N}_]{2,32}(?![\p{L}\p{N}_]))[\p{L}\p{N}_]*\p{L}[\p{L}\p{N}_]*)/gu)) {
            const idx = match.index ?? 0;
            const prevChar = idx > 0 ? text[idx - 1] : '';
            if (idx > 0 && !/[\s([{"'—–-]/.test(prevChar)) continue;
            const tag = match[1];
            const key = tag.toLowerCase();
            if (seenInPost.has(key)) continue;
            seenInPost.add(key);
            counts.set(key, (counts.get(key) || 0) + 1);
            if (!displayCase.has(key)) displayCase.set(key, tag);
        }
    }
    return Array.from(counts.entries())
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
        .slice(0, limit)
        .map(([key, count]) => ({ tag: displayCase.get(key), count }));
}
