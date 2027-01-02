/**
 * Per-persona snapshot & synchronization helpers extracted from storeNormalize.js
 * so every source file stays strictly below 400 lines.
 */

const UNSAFE_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const VALID_FRIEND_STATUS = new Set(['friends', 'incoming', 'pending_sent', 'none']);
const VALID_REACTIONS = new Set(['like', 'love', 'care', 'haha', 'wow', 'sad', 'angry']);
const VALID_RSVP = new Set(['going', 'interested', 'none']);

function hasOwn(obj, key) {
    return isPlainObject(obj) && Object.prototype.hasOwnProperty.call(obj, key);
}

function isPlainObject(val) {
    return Boolean(val) && typeof val === 'object' && !Array.isArray(val);
}

function inverseFriendStatus(status) {
    if (status === 'friends') return 'friends';
    if (status === 'incoming') return 'pending_sent';
    if (status === 'pending_sent') return 'incoming';
    return 'none';
}

export function cleanFriendshipsMap(raw, selfId) {
    if (!isPlainObject(raw)) return null;
    const out = {};
    for (const [uid, status] of Object.entries(raw)) {
        if (UNSAFE_KEYS.has(uid) || uid === selfId) continue;
        if (VALID_FRIEND_STATUS.has(status)) out[uid] = status;
    }
    return out;
}

function isParticipant(thread, uid) {
    const parts = Array.isArray(thread?.participants) && thread.participants.length
        ? thread.participants
        : (thread?.userId ? ['user1', thread.userId] : []);
    return parts.includes(uid);
}

function saveUserFlag(list, flagKey, mapKey, uid) {
    for (const item of list || []) {
        if (!isPlainObject(item)) continue;
        if (!isPlainObject(item[mapKey])) item[mapKey] = {};
        if (item[flagKey]) item[mapKey][uid] = true;
        else delete item[mapKey][uid];
    }
}

function syncUserFlag(list, flagKey, mapKey, uid, switched) {
    for (const item of list || []) {
        if (!isPlainObject(item)) continue;
        if (isPlainObject(item[mapKey])) item[flagKey] = hasOwn(item[mapKey], uid) && Boolean(item[mapKey][uid]);
        else if (switched) item[flagKey] = false;
    }
}

export function syncCurrentPersonaSnapshots(s) {
    const uid = s?.currentUserId;
    if (!uid) return;
    if (isPlainObject(s.recentSearchesByUser)) s.recentSearchesByUser[uid] = [...(s.recentSearches || [])];
    if (isPlainObject(s.activityByUser)) s.activityByUser[uid] = [...(s.activityLog || [])];
    if (isPlainObject(s.notificationsByUser)) s.notificationsByUser[uid] = [...(s.notifications || [])];
}

function saveStringListMap(s, mapKey, fieldKey, uid, excludeSelf = false) {
    if (!isPlainObject(s[mapKey])) s[mapKey] = {};
    const arr = Array.isArray(s[fieldKey]) ? s[fieldKey] : [];
    s[mapKey][uid] = excludeSelf ? arr.filter((id) => id !== uid) : [...arr];
}

function syncStringListMap(s, mapKey, fieldKey, uid, switched, excludeSelf = false) {
    if (isPlainObject(s[mapKey]) && Object.prototype.hasOwnProperty.call(s[mapKey], uid)) {
        const list = Array.isArray(s[mapKey][uid]) ? s[mapKey][uid] : [];
        s[fieldKey] = excludeSelf ? list.filter((id) => id !== uid) : [...list];
    } else if (switched) {
        s[fieldKey] = [];
    } else if (excludeSelf && Array.isArray(s[fieldKey])) {
        s[fieldKey] = s[fieldKey].filter((id) => id !== uid);
    }
}

function syncObjListMap(s, mapKey, fieldKey, uid, switched) {
    if (isPlainObject(s[mapKey]) && Object.prototype.hasOwnProperty.call(s[mapKey], uid)) {
        s[fieldKey] = Array.isArray(s[mapKey][uid]) ? s[mapKey][uid].filter(isPlainObject) : [];
    } else if (switched) {
        s[fieldKey] = [];
    }
}

export function savePersonaSnapshot(s, uid) {
    saveStringListMap(s, 'blockedByUser', 'blockedUserIds', uid, true);
    saveStringListMap(s, 'snoozedByUser', 'snoozedAuthorIds', uid, true);
    saveStringListMap(s, 'hiddenByUser', 'hiddenPostIds', uid, false);
    saveStringListMap(s, 'followedCreatorsByUser', 'followedCreatorIds', uid, true);
    saveStringListMap(s, 'recentSearchesByUser', 'recentSearches', uid, false);
    if (!isPlainObject(s.savedByUser)) s.savedByUser = {};
    if (!isPlainObject(s.activityByUser)) s.activityByUser = {};
    if (!isPlainObject(s.notificationsByUser)) s.notificationsByUser = {};
    if (!isPlainObject(s.friendshipsByUser)) s.friendshipsByUser = {};
    s.savedByUser[uid] = [...(s.savedItems || [])];
    s.activityByUser[uid] = [...(s.activityLog || [])];
    s.notificationsByUser[uid] = [...(s.notifications || [])];

    saveUserFlag(s.groups, 'joined', 'joinedByUser', uid);
    saveUserFlag(s.pages, 'following', 'followedByUser', uid);
    saveUserFlag(s.gamingStreams, 'following', 'followedByUser', uid);
    saveUserFlag(s.stories, 'viewed', 'viewedByUser', uid);

    for (const th of Object.values(s.threads || {})) {
        if (!isPlainObject(th) || !isParticipant(th, uid)) continue;
        if (!isPlainObject(th.unreadByUser)) th.unreadByUser = {};
        if (!isPlainObject(th.mutedByUser)) th.mutedByUser = {};
        if (!isPlainObject(th.archivedByUser)) th.archivedByUser = {};
        th.unreadByUser[uid] = Math.max(0, Math.floor(Number(th.unread) || 0));
        th.mutedByUser[uid] = Boolean(th.muted);
        th.archivedByUser[uid] = Boolean(th.archived);
    }

    const mine = cleanFriendshipsMap(s.friendships, uid) || {};
    s.friendshipsByUser[uid] = mine;
    for (const [otherId, status] of Object.entries(mine)) {
        if (!isPlainObject(s.friendshipsByUser[otherId])) s.friendshipsByUser[otherId] = {};
        s.friendshipsByUser[otherId][uid] = inverseFriendStatus(status);
    }

    for (const post of s.posts || []) {
        if (!isPlainObject(post)) continue;
        if (!isPlainObject(post.userReactions)) post.userReactions = {};
        if (post.userReaction) post.userReactions[uid] = post.userReaction;
        else delete post.userReactions[uid];
        if (post.poll) {
            if (!isPlainObject(post.poll.votesByUser)) post.poll.votesByUser = {};
            if (post.poll.userVoteId) post.poll.votesByUser[uid] = post.poll.userVoteId;
            else delete post.poll.votesByUser[uid];
        }
        for (const c of post.comments || []) {
            if (!isPlainObject(c)) continue;
            if (!isPlainObject(c.likedByUsers)) c.likedByUsers = {};
            if (c.likedByMe) c.likedByUsers[uid] = true;
            else delete c.likedByUsers[uid];
            for (const r of c.replies || []) {
                if (!isPlainObject(r)) continue;
                if (!isPlainObject(r.likedByUsers)) r.likedByUsers = {};
                if (r.likedByMe) r.likedByUsers[uid] = true;
                else delete r.likedByUsers[uid];
            }
        }
    }
    for (const vid of s.videos || []) {
        if (!isPlainObject(vid)) continue;
        if (!isPlainObject(vid.likedByUsers)) vid.likedByUsers = {};
        if (vid.likedByMe) vid.likedByUsers[uid] = true;
        else delete vid.likedByUsers[uid];
    }
    for (const ev of s.events || []) {
        if (!isPlainObject(ev)) continue;
        if (!isPlainObject(ev.rsvpsByUser)) ev.rsvpsByUser = {};
        if (ev.rsvp && ev.rsvp !== 'none') ev.rsvpsByUser[uid] = ev.rsvp;
        else delete ev.rsvpsByUser[uid];
    }
}

export function syncPersonaFields(s, { switched = false } = {}) {
    const uid = s.currentUserId;
    for (const post of s.posts || []) {
        if (!isPlainObject(post)) continue;
        if (isPlainObject(post.userReactions)) {
            const rawR = hasOwn(post.userReactions, uid) ? post.userReactions[uid] : null;
            post.userReaction = typeof rawR === 'string' && VALID_REACTIONS.has(rawR) ? rawR : null;
        }
        if (isPlainObject(post.poll?.votesByUser)) {
            const rawV = hasOwn(post.poll.votesByUser, uid) ? post.poll.votesByUser[uid] : null;
            post.poll.userVoteId = typeof rawV === 'string' ? rawV : null;
        }
        for (const c of post.comments || []) {
            if (!isPlainObject(c)) continue;
            if (isPlainObject(c.likedByUsers)) c.likedByMe = hasOwn(c.likedByUsers, uid) && Boolean(c.likedByUsers[uid]);
            for (const r of c.replies || []) {
                if (!isPlainObject(r)) continue;
                if (isPlainObject(r.likedByUsers)) r.likedByMe = hasOwn(r.likedByUsers, uid) && Boolean(r.likedByUsers[uid]);
            }
        }
    }
    for (const vid of s.videos || []) {
        if (!isPlainObject(vid)) continue;
        if (isPlainObject(vid.likedByUsers)) vid.likedByMe = hasOwn(vid.likedByUsers, uid) && Boolean(vid.likedByUsers[uid]);
    }
    for (const ev of s.events || []) {
        if (!isPlainObject(ev)) continue;
        if (isPlainObject(ev.rsvpsByUser)) {
            const rawE = hasOwn(ev.rsvpsByUser, uid) ? ev.rsvpsByUser[uid] : 'none';
            ev.rsvp = typeof rawE === 'string' && VALID_RSVP.has(rawE) ? rawE : 'none';
        }
    }

    syncStringListMap(s, 'blockedByUser', 'blockedUserIds', uid, switched, true);
    syncStringListMap(s, 'snoozedByUser', 'snoozedAuthorIds', uid, switched, true);
    syncStringListMap(s, 'hiddenByUser', 'hiddenPostIds', uid, switched, false);
    syncStringListMap(s, 'followedCreatorsByUser', 'followedCreatorIds', uid, switched, true);
    syncStringListMap(s, 'recentSearchesByUser', 'recentSearches', uid, switched, false);
    syncObjListMap(s, 'savedByUser', 'savedItems', uid, switched);
    syncObjListMap(s, 'activityByUser', 'activityLog', uid, switched);
    syncObjListMap(s, 'notificationsByUser', 'notifications', uid, switched);

    if (isPlainObject(s.friendshipsByUser) && Object.prototype.hasOwnProperty.call(s.friendshipsByUser, uid)) {
        s.friendships = cleanFriendshipsMap(s.friendshipsByUser[uid], uid) || {};
    } else if (switched) {
        s.friendships = {};
    } else if (isPlainObject(s.friendships)) {
        s.friendships = cleanFriendshipsMap(s.friendships, uid) || {};
    }

    for (const th of Object.values(s.threads || {})) {
        if (!isPlainObject(th) || !isParticipant(th, uid)) continue;
        if (isPlainObject(th.unreadByUser) && Object.prototype.hasOwnProperty.call(th.unreadByUser, uid)) {
            th.unread = Math.max(0, Math.floor(Number(th.unreadByUser[uid]) || 0));
        } else if (switched) {
            th.unread = 0;
        }
        if (isPlainObject(th.mutedByUser) && Object.prototype.hasOwnProperty.call(th.mutedByUser, uid)) {
            th.muted = Boolean(th.mutedByUser[uid]);
        } else if (switched) {
            th.muted = false;
        }
        if (isPlainObject(th.archivedByUser) && Object.prototype.hasOwnProperty.call(th.archivedByUser, uid)) {
            th.archived = Boolean(th.archivedByUser[uid]);
        } else if (switched) {
            th.archived = false;
        }
    }

    syncUserFlag(s.groups, 'joined', 'joinedByUser', uid, switched);
    syncUserFlag(s.pages, 'following', 'followedByUser', uid, switched);
    syncUserFlag(s.gamingStreams, 'following', 'followedByUser', uid, switched);
    syncUserFlag(s.stories, 'viewed', 'viewedByUser', uid, switched);
}
