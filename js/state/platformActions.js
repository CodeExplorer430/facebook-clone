/**
 * Core platform actions: auth, theme, saved items, groups join, watch like,
 * marketplace listing creation, gaming stream follow/chat, notifications.
 */

import { isSafeImageUrl } from '../utils/dom.js';
import { uid } from './socialActions.js';

export function createPlatformActions(getState, commit, meta = {}) {
    return {
        login(identifier) {
            const cleaned = String(identifier || '').trim().slice(0, 100);
            if (!cleaned) return { ok: false, error: 'Enter your email or phone number.' };
            commit((s) => {
                s.authenticated = true;
                if (cleaned.includes('@') && s.users[s.currentUserId]) {
                    s.users[s.currentUserId].email = cleaned;
                }
            });
            return { ok: true };
        },

        signup({ firstName, lastName, contact }) {
            const fullName = `${String(firstName || '').trim()} ${String(lastName || '').trim()}`.trim().slice(0, 60);
            if (fullName.length < 2) return { ok: false, error: 'Please enter your first and last name.' };
            commit((s) => {
                s.authenticated = true;
                const me = s.users[s.currentUserId];
                if (!me) return;
                me.name = fullName;
                me.email = String(contact || me.email || '').trim().slice(0, 100);
                me.bio = 'Just joined Facebook!';
            });
            return { ok: true };
        },

        logout() {
            commit((s) => {
                s.authenticated = false;
            });
            if (typeof meta.clearDraftStorage === 'function') {
                meta.clearDraftStorage();
            } else {
                try { window.localStorage?.removeItem('fb_clone_composer_draft_v1'); } catch {}
            }
        },

        toggleTheme() {
            commit((s) => {
                s.theme = s.theme === 'dark' ? 'light' : 'dark';
            });
            return getState().theme;
        },

        setTheme(theme) {
            const next = theme === 'dark' ? 'dark' : 'light';
            if (getState().theme === next) return;
            commit((s) => {
                s.theme = next;
            });
        },

        toggleSave(type, refId) {
            let saved = false;
            commit((s) => {
                const idx = s.savedItems.findIndex((i) => i.type === type && i.refId === refId);
                if (idx >= 0) {
                    s.savedItems.splice(idx, 1);
                    saved = false;
                } else {
                    s.savedItems.unshift({ id: uid('save'), type, refId, savedAt: Date.now() });
                    saved = true;
                }
                if (!s.savedByUser || typeof s.savedByUser !== 'object') s.savedByUser = {};
                s.savedByUser[s.currentUserId] = [...s.savedItems];
            });
            return saved;
        },

        toggleJoinGroup(groupId) {
            commit((s) => {
                const grp = s.groups.find((g) => g.id === groupId);
                if (!grp) return;
                grp.joined = !grp.joined;
                if (!grp.joinedByUser || typeof grp.joinedByUser !== 'object' || Array.isArray(grp.joinedByUser)) grp.joinedByUser = {};
                if (grp.joined) grp.joinedByUser[s.currentUserId] = true;
                else delete grp.joinedByUser[s.currentUserId];
            });
        },

        toggleWatchLike(videoId) {
            commit((s) => {
                const vid = s.videos.find((v) => v.id === videoId);
                if (!vid) return;
                if (!vid.likedByUsers || typeof vid.likedByUsers !== 'object' || Array.isArray(vid.likedByUsers)) vid.likedByUsers = {};
                vid.likedByMe = !vid.likedByMe;
                if (vid.likedByMe) vid.likedByUsers[s.currentUserId] = true;
                else delete vid.likedByUsers[s.currentUserId];
                vid.likes = Math.max(0, (Number(vid.likes) || 0) + (vid.likedByMe ? 1 : -1));
            });
        },

        createListing({ title, price, category, condition, location, description, image }) {
            const cleanTitle = String(title || '').trim();
            if (!cleanTitle) return { ok: false, error: 'Listing title is required.' };
            const parsedPrice = Number(price);
            if (!Number.isFinite(parsedPrice) || parsedPrice < 0) {
                return { ok: false, error: 'Please enter a valid non-negative price.' };
            }
            const numericPrice = Math.round(parsedPrice);
            const safeImg = isSafeImageUrl(image) ? image.trim() : './images/marketplace/jacket.jpg';
            const cleanCondition = String(condition || 'Used - Good').trim().slice(0, 30);
            commit((s) => {
                s.marketplace.unshift({
                    id: uid('mkt'),
                    title: cleanTitle.slice(0, 80),
                    price: numericPrice,
                    category: category || 'Electronics',
                    condition: cleanCondition,
                    location: String(location || 'Makati, Metro Manila').trim().slice(0, 60),
                    sellerId: s.currentUserId,
                    image: safeImg,
                    sold: false,
                    description: String(description || 'Available for local pickup or shipping.').trim().slice(0, 280),
                    createdAt: Date.now(),
                });
            });
            return { ok: true };
        },

        toggleFollowStreamer(streamId) {
            commit((s) => {
                const stream = s.gamingStreams.find((item) => item.id === streamId);
                if (!stream) return;
                stream.following = !stream.following;
                if (!stream.followedByUser || typeof stream.followedByUser !== 'object' || Array.isArray(stream.followedByUser)) stream.followedByUser = {};
                if (stream.following) stream.followedByUser[s.currentUserId] = true;
                else delete stream.followedByUser[s.currentUserId];
            });
        },

        sendStreamChat(streamId, text) {
            const trimmed = String(text || '').trim();
            if (!trimmed) return { ok: false };
            commit((s) => {
                const stream = s.gamingStreams.find((item) => item.id === streamId);
                const me = s.users[s.currentUserId];
                if (!stream || !me) return;
                stream.chat.push({
                    id: uid('sc'),
                    author: me.name,
                    text: trimmed.slice(0, 200),
                });
            });
            return { ok: true };
        },

        markNotificationRead(id) {
            commit((s) => {
                const item = s.notifications.find((n) => n.id === id);
                if (item) item.read = true;
            });
        },

        markAllNotificationsRead() {
            commit((s) => {
                for (const item of s.notifications) item.read = true;
            });
        },
    };
}
