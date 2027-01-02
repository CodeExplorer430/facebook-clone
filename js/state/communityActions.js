/**
 * Community & platform completeness actions: Share-to-Feed quoted posts, Pin post,
 * Snooze/Unhide, Comment editing, Story reactions/delete, Full Profile Edit,
 * Watch comments/follow, Marketplace Selling, Groups create, Events, Pages,
 * Settings, Recent Searches, Notifications management, and Activity Log.
 */

import { isSafeImageUrl } from '../utils/dom.js';
import { pruneUnusedMedia } from '../utils/mediaStore.js';
import { uid } from './socialActions.js';

const ALLOWED_SETTINGS_KEYS = new Set(['defaultPrivacy', 'showActiveStatus', 'compactMode', 'reducedMotion', 'emailNotifications']);
const STORY_BG_PRESETS = new Set(['bg-preset-blue', 'bg-preset-sunset', 'bg-preset-violet', 'bg-preset-emerald', 'bg-preset-midnight', 'bg-preset-gold']);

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
            const rootId = orig.sharedPostId || orig.id;
            const post = {
                id: uid('post'),
                authorId: getState().currentUserId,
                groupId: null,
                createdAt: Date.now(),
                privacy: ['public', 'friends', 'only_me'].includes(privacy) ? privacy : 'public',
                feeling: '',
                location: '',
                taggedUserIds: [],
                bgPreset: '',
                text: String(caption || '').trim().slice(0, 500),
                image: '',
                images: [],
                sharedPostId: rootId,
                reactions: {},
                userReaction: null,
                shares: 0,
                comments: [],
            };
            commit((s) => {
                const target = s.posts.find((p) => p.id === rootId) || s.posts.find((p) => p.id === postId);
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
                if (!s.hiddenByUser || typeof s.hiddenByUser !== 'object' || Array.isArray(s.hiddenByUser)) s.hiddenByUser = {};
                s.hiddenByUser[s.currentUserId] = [...s.hiddenPostIds];
            });
        },

        snoozeAuthor(authorId) {
            const users = getState().users;
            if (!users || !Object.prototype.hasOwnProperty.call(users, authorId) || authorId === getState().currentUserId) return;
            commit((s) => {
                if (!Array.isArray(s.snoozedAuthorIds)) s.snoozedAuthorIds = [];
                if (!s.snoozedAuthorIds.includes(authorId)) s.snoozedAuthorIds.push(authorId);
                if (!s.snoozedByUser || typeof s.snoozedByUser !== 'object' || Array.isArray(s.snoozedByUser)) s.snoozedByUser = {};
                s.snoozedByUser[s.currentUserId] = [...s.snoozedAuthorIds];
            });
        },

        unsnoozeAuthor(authorId) {
            commit((s) => {
                s.snoozedAuthorIds = (s.snoozedAuthorIds || []).filter((id) => id !== authorId);
                if (!s.snoozedByUser || typeof s.snoozedByUser !== 'object' || Array.isArray(s.snoozedByUser)) s.snoozedByUser = {};
                s.snoozedByUser[s.currentUserId] = [...s.snoozedAuthorIds];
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
            const cleanEmoji = Array.from(String(emoji || '').trim()).slice(0, 4).join('').slice(0, 12);
            if (!cleanEmoji) return;
            commit((s) => {
                const story = s.stories.find((item) => item.id === storyId);
                if (!story) return;
                if (!Array.isArray(story.reactions)) story.reactions = [];
                const idx = story.reactions.findIndex((r) => r.userId === s.currentUserId);
                if (idx >= 0) {
                    story.reactions[idx] = { userId: s.currentUserId, emoji: cleanEmoji, at: Date.now() };
                } else {
                    story.reactions.push({ userId: s.currentUserId, emoji: cleanEmoji, at: Date.now() });
                }
                if (story.reactions.length > 30) story.reactions = story.reactions.slice(-30);
            });
        },

        deleteStory(storyId) {
            commit((s) => {
                s.stories = s.stories.filter((item) => !(item.id === storyId && item.authorId === s.currentUserId));
            });
            pruneUnusedMedia(getState()).catch(() => {});
        },

        appendStorySlides(storyId, rawSlides) {
            const current = getState();
            const existing = (current.stories || []).find((item) => item.id === storyId && item.authorId === current.currentUserId);
            if (!existing) return { ok: false, error: 'Story not found or not owned by you.' };
            const currentLen = Array.isArray(existing.slides) ? existing.slides.length : 0;
            const remaining = Math.max(0, 4 - currentLen);
            if (remaining === 0) return { ok: false, error: 'Stories can have up to 4 slides.' };
            const cleanSlides = (Array.isArray(rawSlides) ? rawSlides.slice(0, remaining) : []).map((raw) => {
                const isText = raw?.mode === 'text' || Boolean(raw?.bgPreset && !raw?.image);
                const safeImg = !isText && isSafeImageUrl(raw?.image) ? raw.image.trim() : (!isText ? './images/stories/story1.jpg' : '');
                const text = String(raw?.caption || '').trim().slice(0, 160);
                const stickers = (Array.isArray(raw?.stickers) ? raw.stickers : []).slice(0, 6).map((st) => ({
                    text: String(st?.text || '').trim().slice(0, 32),
                    xPct: Math.max(8, Math.min(92, Math.round(Number(st?.xPct) || 50))),
                    yPct: Math.max(12, Math.min(86, Math.round(Number(st?.yPct) || 45))),
                })).filter((st) => st.text);
                return { image: safeImg, bgPreset: isText && STORY_BG_PRESETS.has(raw?.bgPreset) ? raw.bgPreset : (isText ? 'bg-preset-blue' : ''), caption: text || (isText ? 'Sharing a quick moment!' : ''), stickers };
            });
            if (!cleanSlides.length) return { ok: false, error: 'Add at least one slide.' };
            commit((s) => {
                const story = (s.stories || []).find((item) => item.id === storyId && item.authorId === s.currentUserId);
                if (!story) return;
                if (!Array.isArray(story.slides)) story.slides = [];
                story.slides.push(...cleanSlides);
                story.viewed = false;
                story.viewedByUser = {};
                story.updatedAt = Date.now();
                pushActivity(s, `Added ${cleanSlides.length} ${cleanSlides.length === 1 ? 'slide' : 'slides'} to your story.`);
            });
            return { ok: true, addedCount: cleanSlides.length, totalSlides: currentLen + cleanSlides.length };
        },

        updateFullProfile({ name, bio, work, education, location, relationship, hobbies, avatar, cover }) {
            if (name !== undefined && String(name).trim().length < 2) {
                return { ok: false, error: 'Name must be at least 2 characters.' };
            }
            commit((s) => {
                const me = s.users[s.currentUserId];
                if (!me) return;
                if (name !== undefined) me.name = String(name).trim().slice(0, 60);
                if (bio !== undefined) me.bio = String(bio).trim().slice(0, 160);
                if (work !== undefined) me.work = String(work).trim().slice(0, 80);
                if (education !== undefined) me.education = String(education).trim().slice(0, 80);
                if (location !== undefined) me.location = String(location).trim().slice(0, 80);
                if (relationship !== undefined) me.relationship = String(relationship).trim().slice(0, 40);
                if (Array.isArray(hobbies)) me.hobbies = hobbies.map((h) => String(h).trim()).filter(Boolean).slice(0, 8);
                if (avatar !== undefined) {
                    me.avatar = avatar && isSafeImageUrl(avatar) ? avatar.trim() : './images/avatars/user1.jpg';
                }
                if (cover !== undefined) {
                    me.cover = cover && isSafeImageUrl(cover) ? cover.trim() : './images/stories/story2.jpg';
                }
                pushActivity(s, 'Updated profile details.');
            });
            pruneUnusedMedia(getState()).catch(() => {});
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
            const current = getState();
            if (!current.users || !Object.prototype.hasOwnProperty.call(current.users, userId) || userId === current.currentUserId) return;
            commit((s) => {
                if (!Array.isArray(s.followedCreatorIds)) s.followedCreatorIds = [];
                if (s.followedCreatorIds.includes(userId)) {
                    s.followedCreatorIds = s.followedCreatorIds.filter((id) => id !== userId);
                } else {
                    s.followedCreatorIds.push(userId);
                }
                if (!s.followedCreatorsByUser || typeof s.followedCreatorsByUser !== 'object' || Array.isArray(s.followedCreatorsByUser)) s.followedCreatorsByUser = {};
                s.followedCreatorsByUser[s.currentUserId] = [...s.followedCreatorIds];
            });
        },

        toggleListingSold(listingId) {
            commit((s) => {
                const item = s.marketplace.find((m) => m.id === listingId && m.sellerId === s.currentUserId);
                if (item) item.sold = !item.sold;
            });
        },

        deleteListing(listingId) {
            let removed = false;
            commit((s) => {
                if (!s.marketplace.some((m) => m.id === listingId && m.sellerId === s.currentUserId)) return;
                removed = true;
                s.marketplace = s.marketplace.filter((m) => !(m.id === listingId && m.sellerId === s.currentUserId));
                s.savedItems = s.savedItems.filter((i) => !(i.type === 'marketplace' && i.refId === listingId));
                if (s.savedByUser && typeof s.savedByUser === 'object') {
                    for (const uidKey of Object.keys(s.savedByUser)) {
                        if (Array.isArray(s.savedByUser[uidKey])) {
                            s.savedByUser[uidKey] = s.savedByUser[uidKey].filter((i) => !(i.type === 'marketplace' && i.refId === listingId));
                        }
                    }
                }
            });
            if (removed) pruneUnusedMedia(getState()).catch(() => {});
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
                    privacy: privacy === 'Private' ? 'Private' : 'Public',
                    members: '1 member',
                    postsPerDay: 'New group',
                    avatar: isSafeImageUrl(avatar) ? avatar.trim() : './images/posts/golden-wall.jpg',
                    joined: true,
                    joinedByUser: { [s.currentUserId]: true },
                    ownerId: s.currentUserId,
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
                if (!ev.rsvpsByUser || typeof ev.rsvpsByUser !== 'object' || Array.isArray(ev.rsvpsByUser)) ev.rsvpsByUser = {};
                const prev = Object.prototype.hasOwnProperty.call(ev.rsvpsByUser, s.currentUserId) ? ev.rsvpsByUser[s.currentUserId] : (ev.rsvp ?? 'none');
                const next = prev === status ? 'none' : status;
                if (prev === 'going') ev.goingCount = Math.max(0, (ev.goingCount || 0) - 1);
                if (prev === 'interested') ev.interestedCount = Math.max(0, (ev.interestedCount || 0) - 1);
                if (next === 'going') ev.goingCount = (ev.goingCount || 0) + 1;
                if (next === 'interested') ev.interestedCount = (ev.interestedCount || 0) + 1;
                ev.rsvp = next;
                if (next === 'none') delete ev.rsvpsByUser[s.currentUserId];
                else ev.rsvpsByUser[s.currentUserId] = next;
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
                    cover: isSafeImageUrl(cover) ? cover.trim() : './images/stories/story1.jpg',
                    description: String(description || 'Community event hosted on Facebook.').trim().slice(0, 280),
                    goingCount: 1,
                    interestedCount: 0,
                    rsvp: 'going',
                    rsvpsByUser: { [s.currentUserId]: 'going' },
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
                if (!page.followedByUser || typeof page.followedByUser !== 'object' || Array.isArray(page.followedByUser)) page.followedByUser = {};
                if (page.following) page.followedByUser[s.currentUserId] = true;
                else delete page.followedByUser[s.currentUserId];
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
                    avatar: isSafeImageUrl(avatar) ? avatar.trim() : './images/sponsored/coffee-beans.jpg',
                    followersCount: 1,
                    following: true,
                    followedByUser: { [s.currentUserId]: true },
                    owned: true,
                    ownerId: s.currentUserId,
                });
                pushActivity(s, `Created Page "${cleanName}".`);
            });
            return { ok: true };
        },

        updateSettings(patch) {
            if (!patch || typeof patch !== 'object') return;
            const filtered = {};
            for (const [k, v] of Object.entries(patch)) {
                if (!ALLOWED_SETTINGS_KEYS.has(k)) continue;
                if (k === 'defaultPrivacy') {
                    if (['public', 'friends', 'only_me'].includes(v)) filtered[k] = v;
                } else {
                    filtered[k] = Boolean(v);
                }
            }
            if (!Object.keys(filtered).length) return;
            commit((s) => {
                s.settings = { ...(s.settings || {}), ...filtered };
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
