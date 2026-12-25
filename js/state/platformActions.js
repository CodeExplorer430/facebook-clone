/**
 * Platform domain actions: auth, theme, saved, groups, watch, marketplace, gaming, notifications, messenger.
 */

import { isSafeImageUrl } from '../utils/dom.js';
import { uid } from './socialActions.js';

const AUTO_REPLIES = [
    'Sounds great! Let me take a look right now.',
    'Haha totally agree with you on that!',
    'Nice! Are we still on for the weekend catch-up?',
    'Thanks for the message — appreciate it!',
];

export function createPlatformActions(getState, commit) {
    return {
        login(identifier) {
            const cleaned = String(identifier || '').trim();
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
            const fullName = `${String(firstName || '').trim()} ${String(lastName || '').trim()}`.trim();
            if (fullName.length < 2) return { ok: false, error: 'Please enter your first and last name.' };
            commit((s) => {
                s.authenticated = true;
                const me = s.users[s.currentUserId];
                me.name = fullName;
                me.email = String(contact || me.email).trim();
                me.bio = 'Just joined Facebook!';
            });
            return { ok: true };
        },

        logout() {
            commit((s) => {
                s.authenticated = false;
            });
        },

        toggleTheme() {
            commit((s) => {
                s.theme = s.theme === 'dark' ? 'light' : 'dark';
            });
            return getState().theme;
        },

        setTheme(theme) {
            const next = theme === 'dark' ? 'dark' : 'light';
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
            });
            return saved;
        },

        toggleJoinGroup(groupId) {
            commit((s) => {
                const group = s.groups.find((g) => g.id === groupId);
                if (group) group.joined = !group.joined;
            });
        },

        toggleVideoLike(videoId) {
            commit((s) => {
                const vid = s.videos.find((v) => v.id === videoId);
                if (!vid) return;
                vid.likedByMe = !vid.likedByMe;
                vid.likes = Math.max(0, vid.likes + (vid.likedByMe ? 1 : -1));
            });
        },

        createListing({ title, price, category, condition = 'Used - Like New', location, description, image }) {
            const cleanTitle = String(title || '').trim();
            const numPrice = Math.max(0, Number(price) || 0);
            if (!cleanTitle) return { ok: false, error: 'Listing title is required.' };
            commit((s) => {
                s.marketplace.unshift({
                    id: uid('mkt'),
                    title: cleanTitle.slice(0, 80),
                    price: numPrice,
                    category: category || 'Electronics',
                    condition: String(condition || 'Used - Like New').slice(0, 30),
                    location: String(location || 'Makati, Metro Manila').trim().slice(0, 60),
                    sellerId: s.currentUserId,
                    image: isSafeImageUrl(image) ? image.trim() : './images/sponsored/ad1.jpg',
                    description: String(description || 'Available for local pickup or meetup.').trim().slice(0, 300),
                    createdAt: Date.now(),
                });
            });
            return { ok: true };
        },

        toggleFollowStreamer(streamId) {
            commit((s) => {
                const stream = (s.gamingStreams || []).find((g) => g.id === streamId);
                if (stream) stream.following = !stream.following;
            });
        },

        sendStreamChat(streamId, text) {
            const trimmed = String(text || '').trim();
            if (!trimmed) return { ok: false };
            commit((s) => {
                const stream = (s.gamingStreams || []).find((g) => g.id === streamId);
                if (!stream) return;
                if (!Array.isArray(stream.chat)) stream.chat = [];
                const me = s.users[s.currentUserId];
                stream.chat.push({
                    id: uid('sc'),
                    author: me?.name || 'John Doe',
                    text: trimmed.slice(0, 180),
                });
            });
            return { ok: true };
        },

        updateProfileBio(bio) {
            commit((s) => {
                const me = s.users[s.currentUserId];
                if (me) me.bio = String(bio || '').trim().slice(0, 160);
            });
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

        openChat(userId) {
            const current = getState();
            if (!current.users[userId] || userId === current.currentUserId) return;
            commit((s) => {
                if (!s.threads[userId]) s.threads[userId] = { userId, unread: 0, messages: [] };
                s.threads[userId].unread = 0;
                s.minimizedChats = s.minimizedChats.filter((id) => id !== userId);
                if (!s.openChats.includes(userId)) {
                    s.openChats.push(userId);
                    if (s.openChats.length > 3) s.openChats.shift();
                }
            });
        },

        closeChat(userId) {
            commit((s) => {
                s.openChats = s.openChats.filter((id) => id !== userId);
                s.minimizedChats = s.minimizedChats.filter((id) => id !== userId);
            });
        },

        minimizeChat(userId) {
            commit((s) => {
                s.openChats = s.openChats.filter((id) => id !== userId);
                if (!s.minimizedChats.includes(userId)) s.minimizedChats.push(userId);
            });
        },

        sendMessage(userId, text) {
            const trimmed = String(text || '').trim();
            if (!trimmed || !getState().users[userId]) return { ok: false };
            commit((s) => {
                if (!s.threads[userId]) s.threads[userId] = { userId, unread: 0, messages: [] };
                s.threads[userId].messages.push({
                    id: uid('msg'),
                    from: s.currentUserId,
                    text: trimmed.slice(0, 400),
                    createdAt: Date.now(),
                });
            });
            return { ok: true };
        },

        receiveSimulatedReply(userId) {
            const current = getState();
            if (!current.users[userId]) return;
            const thread = current.threads[userId];
            const index = (thread?.messages.length || 0) % AUTO_REPLIES.length;
            commit((s) => {
                if (!s.threads[userId]) s.threads[userId] = { userId, unread: 0, messages: [] };
                s.threads[userId].messages.push({
                    id: uid('msg'),
                    from: userId,
                    text: AUTO_REPLIES[index],
                    createdAt: Date.now(),
                });
                if (!s.openChats.includes(userId)) s.threads[userId].unread += 1;
            });
        },
    };
}
