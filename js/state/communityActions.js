/**
 * Community & platform completeness actions: Share-to-Feed quoted posts, Pin post,
 * Snooze/Unhide, Comment editing, Story reactions/delete, Full Profile Edit,
 * Watch comments/follow, Marketplace Selling, Groups create, Events, Pages,
 * Settings, Recent Searches, Notifications management, and Activity Log.
 */

import { isSafeImageUrl } from '../utils/dom.js';
import { uid } from './socialActions.js';

function pushActivity(s, text) {
    if (!Array.isArray(s.activityLog)) s.activityLog = [];
    s.activityLog.unshift({ id: uid('act'), text, createdAt: Date.now() });
    if (s.activityLog.length > 50) s.activityLog.length = 50;
}

export function createCommunityActions(getState, commit) {
    return {
        sharePostToFeed(postId, caption = '', privacy = 'public') {
            const orig = getState().posts.find((p) => p.id === postId);
            if (!orig) return { ok: false };
            const post = {
                id: uid('post'),
                authorId: getState().currentUserId,
                groupId: null,
                createdAt: Date.now(),
                privacy: ['public', 'friends', 'only_me'].includes(privacy) ? privacy : 'public',
                feeling: '',
                bgPreset: '',
                text: String(caption || '').trim().slice(0, 500),
                image: '',
                images: [],
                sharedPostId: orig.sharedPostId || orig.id,
                reactions: {},
                userReaction: null,
                shares: 0,
                comments: [],
            };
            commit((s) => {
                const target = s.posts.find((p) => p.id === postId);
                if (target) target.shares += 1;
                s.posts.unshift(post);
                pushActivity(s, 'Shared a post to your timeline.');
            });
            return { ok: true, post };
        },

        togglePinPost(postId) {
            commit((s) => {
                const post = s.posts.find((p) => p.id === postId && p.authorId === s.currentUserId);
                if (!post) return;
                const next = !post.pinned;
                for (const p of s.posts) {
                    if (p.authorId === s.currentUserId) p.pinned = false;
                }
                post.pinned = next;
                pushActivity(s, next ? 'Pinned a post to your profile.' : 'Unpinned a post.');
            });
        },

        unhidePost(postId) {
            commit((s) => {
                s.hiddenPostIds = s.hiddenPostIds.filter((id) => id !== postId);
            });
        },

        snoozeAuthor(authorId) {
            commit((s) => {
                if (!Array.isArray(s.snoozedAuthorIds)) s.snoozedAuthorIds = [];
                if (!s.snoozedAuthorIds.includes(authorId)) s.snoozedAuthorIds.push(authorId);
            });
        },

        unsnoozeAuthor(authorId) {
            commit((s) => {
                s.snoozedAuthorIds = (s.snoozedAuthorIds || []).filter((id) => id !== authorId);
            });
        },

        editComment(postId, commentId, text) {
            const trimmed = String(text || '').trim().slice(0, 300);
            if (!trimmed) return { ok: false };
            let updated = false;
            commit((s) => {
                const c = s.posts.find((p) => p.id === postId)?.comments.find(
                    (item) => item.id === commentId && item.authorId === s.currentUserId
                );
                if (!c) return;
                c.text = trimmed;
                c.edited = true;
                updated = true;
            });
            return { ok: updated };
        },

        reactToStory(storyId, emoji) {
            commit((s) => {
                const story = s.stories.find((item) => item.id === storyId);
                if (!story) return;
                if (!Array.isArray(story.reactions)) story.reactions = [];
                story.reactions.push({ userId: s.currentUserId, emoji, at: Date.now() });
            });
        },

        deleteStory(storyId) {
            commit((s) => {
                s.stories = s.stories.filter((item) => !(item.id === storyId && item.authorId === s.currentUserId));
            });
        },

        updateFullProfile({ name, bio, work, education, location, relationship, hobbies, avatar, cover }) {
            commit((s) => {
                const me = s.users[s.currentUserId];
                if (!me) return;
                if (name && String(name).trim().length >= 2) me.name = String(name).trim().slice(0, 60);
                if (bio !== undefined) me.bio = String(bio).trim().slice(0, 160);
                if (work !== undefined) me.work = String(work).trim().slice(0, 80);
                if (education !== undefined) me.education = String(education).trim().slice(0, 80);
                if (location !== undefined) me.location = String(location).trim().slice(0, 80);
                if (relationship !== undefined) me.relationship = String(relationship).trim().slice(0, 40);
                if (Array.isArray(hobbies)) me.hobbies = hobbies.map((h) => String(h).trim()).filter(Boolean).slice(0, 8);
                if (avatar && isSafeImageUrl(avatar)) me.avatar = avatar.trim();
                if (cover && isSafeImageUrl(cover)) me.cover = cover.trim();
                pushActivity(s, 'Updated profile details.');
            });
            return { ok: true };
        },

        addVideoComment(videoId, text) {
            const trimmed = String(text || '').trim().slice(0, 300);
            if (!trimmed) return { ok: false };
            commit((s) => {
                const vid = s.videos.find((v) => v.id === videoId);
                if (!vid) return;
                if (!Array.isArray(vid.comments)) vid.comments = [];
                vid.comments.push({
                    id: uid('vc'),
                    authorId: s.currentUserId,
                    text: trimmed,
                    createdAt: Date.now(),
                });
                vid.commentsCount = (vid.commentsCount || 0) + 1;
                pushActivity(s, `Commented on video "${vid.title.slice(0, 40)}".`);
            });
            return { ok: true };
        },

        toggleFollowCreator(userId) {
            commit((s) => {
                if (!Array.isArray(s.followedCreatorIds)) s.followedCreatorIds = [];
                if (s.followedCreatorIds.includes(userId)) {
                    s.followedCreatorIds = s.followedCreatorIds.filter((id) => id !== userId);
                } else {
                    s.followedCreatorIds.push(userId);
                }
            });
        },

        toggleListingSold(listingId) {
            commit((s) => {
                const item = s.marketplace.find((m) => m.id === listingId && m.sellerId === s.currentUserId);
                if (item) item.sold = !item.sold;
            });
        },

        deleteListing(listingId) {
            commit((s) => {
                s.marketplace = s.marketplace.filter((m) => !(m.id === listingId && m.sellerId === s.currentUserId));
                s.savedItems = s.savedItems.filter((i) => !(i.type === 'marketplace' && i.refId === listingId));
            });
        },

        createGroup({ name, category, privacy = 'Public', description = '', avatar = '' }) {
            const cleanName = String(name || '').trim().slice(0, 70);
            if (!cleanName) return { ok: false, error: 'Group name is required.' };
            const id = uid('grp');
            commit((s) => {
                s.groups.unshift({
                    id,
                    name: cleanName,
                    category: category || 'Community',
                    privacy,
                    members: '1 member',
                    postsPerDay: 'New group',
                    avatar: isSafeImageUrl(avatar) ? avatar : './images/posts/golden-wall.jpg',
                    joined: true,
                    description: String(description || 'Welcome to our new Facebook group!').trim().slice(0, 260),
                });
                pushActivity(s, `Created group "${cleanName}".`);
            });
            return { ok: true, groupId: id };
        },

        rsvpEvent(eventId, status) {
            if (!['going', 'interested', 'none'].includes(status)) return;
            commit((s) => {
                const ev = (s.events || []).find((e) => e.id === eventId);
                if (!ev) return;
                const prev = ev.rsvp || 'none';
                ev.rsvp = prev === status ? 'none' : status;
                pushActivity(s, `Marked "${ev.title}" as ${ev.rsvp}.`);
            });
        },

        createEvent({ title, dateLabel, location, description, cover }) {
            const cleanTitle = String(title || '').trim().slice(0, 80);
            if (!cleanTitle) return { ok: false, error: 'Event name is required.' };
            commit((s) => {
                if (!Array.isArray(s.events)) s.events = [];
                s.events.unshift({
                    id: uid('ev'),
                    title: cleanTitle,
                    dateLabel: String(dateLabel || 'Next Saturday · 9:00 AM').trim().slice(0, 50),
                    location: String(location || 'Makati, Metro Manila').trim().slice(0, 70),
                    hostId: s.currentUserId,
                    cover: isSafeImageUrl(cover) ? cover : './images/stories/story1.jpg',
                    description: String(description || 'Community event hosted on Facebook.').trim().slice(0, 280),
                    goingCount: 1,
                    interestedCount: 0,
                    rsvp: 'going',
                });
                pushActivity(s, `Created event "${cleanTitle}".`);
            });
            return { ok: true };
        },

        toggleFollowPage(pageId) {
            commit((s) => {
                const page = (s.pages || []).find((p) => p.id === pageId);
                if (!page) return;
                page.following = !page.following;
                page.followersCount = Math.max(0, (page.followersCount || 0) + (page.following ? 1 : -1));
            });
        },

        createPage({ name, category, bio, avatar }) {
            const cleanName = String(name || '').trim().slice(0, 70);
            if (!cleanName) return { ok: false, error: 'Page name is required.' };
            commit((s) => {
                if (!Array.isArray(s.pages)) s.pages = [];
                s.pages.unshift({
                    id: uid('pg'),
                    name: cleanName,
                    category: category || 'Brand & Business',
                    bio: String(bio || 'Official Facebook Page.').trim().slice(0, 200),
                    avatar: isSafeImageUrl(avatar) ? avatar : './images/sponsored/coffee-beans.jpg',
                    followersCount: 1,
                    following: true,
                    owned: true,
                });
                pushActivity(s, `Created Page "${cleanName}".`);
            });
            return { ok: true };
        },

        updateSettings(patch) {
            commit((s) => {
                s.settings = { ...(s.settings || {}), ...(patch || {}) };
            });
        },

        addRecentSearch(term) {
            const clean = String(term || '').trim().slice(0, 60);
            if (!clean) return;
            commit((s) => {
                const list = (s.recentSearches || []).filter((x) => x.toLowerCase() !== clean.toLowerCase());
                list.unshift(clean);
                s.recentSearches = list.slice(0, 6);
            });
        },

        removeRecentSearch(term) {
            commit((s) => {
                s.recentSearches = (s.recentSearches || []).filter((x) => x !== term);
            });
        },

        toggleNotificationRead(id) {
            commit((s) => {
                const item = s.notifications.find((n) => n.id === id);
                if (item) item.read = !item.read;
            });
        },

        deleteNotification(id) {
            commit((s) => {
                s.notifications = s.notifications.filter((n) => n.id !== id);
            });
        },
    };
}
