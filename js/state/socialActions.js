/**
 * Social domain store actions: posts, reactions, comments, stories, and friendships.
 */

import { isSafeImageUrl } from '../utils/dom.js';
import { REACTION_BY_KEY } from '../utils/icons.js';

export function uid(prefix) {
    return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function createSocialActions(getState, commit) {
    return {
        createPost({ text = '', image = '', privacy = 'public', feeling = '', bgPreset = '', groupId = null }) {
            const trimmed = String(text).trim();
            const safeImg = isSafeImageUrl(image) ? image.trim() : '';
            if (!trimmed && !safeImg) return { ok: false, error: 'Write something or attach a photo first.' };
            const post = {
                id: uid('post'),
                authorId: getState().currentUserId,
                groupId: groupId || null,
                createdAt: Date.now(),
                privacy: ['public', 'friends', 'only_me'].includes(privacy) ? privacy : 'public',
                feeling: String(feeling || '').trim().slice(0, 40),
                bgPreset: safeImg ? '' : String(bgPreset || ''),
                text: trimmed.slice(0, 500),
                image: safeImg,
                reactions: {},
                userReaction: null,
                shares: 0,
                comments: [],
            };
            commit((s) => {
                s.posts.unshift(post);
            });
            return { ok: true, post: JSON.parse(JSON.stringify(post)) };
        },

        editPost(postId, { text, privacy, feeling }) {
            const trimmed = String(text || '').trim();
            if (!trimmed) return { ok: false, error: 'Post text cannot be empty.' };
            let updated = false;
            commit((s) => {
                const post = s.posts.find((p) => p.id === postId && p.authorId === s.currentUserId);
                if (!post) return;
                post.text = trimmed.slice(0, 500);
                if (privacy) post.privacy = privacy;
                if (feeling !== undefined) post.feeling = String(feeling).trim().slice(0, 40);
                updated = true;
            });
            return { ok: updated };
        },

        deletePost(postId) {
            commit((s) => {
                s.posts = s.posts.filter((p) => !(p.id === postId && p.authorId === s.currentUserId));
                s.savedItems = s.savedItems.filter((item) => !(item.type === 'post' && item.refId === postId));
            });
        },

        hidePost(postId) {
            commit((s) => {
                if (!s.hiddenPostIds.includes(postId)) s.hiddenPostIds.push(postId);
            });
        },

        setReaction(postId, reactionKey) {
            const key = REACTION_BY_KEY[reactionKey] ? reactionKey : 'like';
            commit((s) => {
                const post = s.posts.find((p) => p.id === postId);
                if (!post) return;
                const prev = post.userReaction;
                if (prev) {
                    post.reactions[prev] = Math.max(0, (post.reactions[prev] || 1) - 1);
                    if (post.reactions[prev] === 0) delete post.reactions[prev];
                }
                if (prev === key) {
                    post.userReaction = null;
                } else {
                    post.reactions[key] = (post.reactions[key] || 0) + 1;
                    post.userReaction = key;
                }
            });
        },

        sharePost(postId) {
            commit((s) => {
                const post = s.posts.find((p) => p.id === postId);
                if (post) post.shares += 1;
            });
        },

        addComment(postId, text) {
            const trimmed = String(text || '').trim();
            if (!trimmed) return { ok: false };
            commit((s) => {
                const post = s.posts.find((p) => p.id === postId);
                if (!post) return;
                post.comments.push({
                    id: uid('c'),
                    authorId: s.currentUserId,
                    createdAt: Date.now(),
                    text: trimmed.slice(0, 300),
                    likes: 0,
                    likedByMe: false,
                    replies: [],
                });
            });
            return { ok: true };
        },

        addReply(postId, commentId, text) {
            const trimmed = String(text || '').trim();
            if (!trimmed) return { ok: false };
            commit((s) => {
                const post = s.posts.find((p) => p.id === postId);
                const comment = post?.comments.find((c) => c.id === commentId);
                if (!comment) return;
                comment.replies.push({
                    id: uid('r'),
                    authorId: s.currentUserId,
                    createdAt: Date.now(),
                    text: trimmed.slice(0, 300),
                });
            });
            return { ok: true };
        },

        toggleCommentLike(postId, commentId) {
            commit((s) => {
                const post = s.posts.find((p) => p.id === postId);
                const comment = post?.comments.find((c) => c.id === commentId);
                if (!comment) return;
                comment.likedByMe = !comment.likedByMe;
                comment.likes = Math.max(0, comment.likes + (comment.likedByMe ? 1 : -1));
            });
        },

        deleteComment(postId, commentId) {
            commit((s) => {
                const post = s.posts.find((p) => p.id === postId);
                if (!post) return;
                post.comments = post.comments.filter((c) => !(c.id === commentId && c.authorId === s.currentUserId));
            });
        },

        addStory({ caption, image }) {
            const safeImg = isSafeImageUrl(image) ? image.trim() : './images/stories/story2.jpg';
            const text = String(caption || '').trim().slice(0, 140);
            commit((s) => {
                s.stories.unshift({
                    id: uid('story'),
                    authorId: s.currentUserId,
                    viewed: false,
                    createdAt: Date.now(),
                    slides: [{ image: safeImg, caption: text || 'Sharing a quick moment!' }],
                });
            });
        },

        markStoryViewed(storyId) {
            commit((s) => {
                const story = s.stories.find((item) => item.id === storyId);
                if (story) story.viewed = true;
            });
        },

        acceptFriend(userId) {
            commit((s) => {
                if (s.friendships[userId] !== 'incoming') return;
                s.friendships[userId] = 'friends';
                const person = s.users[userId];
                if (person) {
                    s.notifications.unshift({
                        id: uid('notif'),
                        actorId: userId,
                        text: `You and ${person.name} are now friends.`,
                        route: `#/profile/${userId}`,
                        createdAt: Date.now(),
                        read: false,
                    });
                }
            });
        },

        declineFriend(userId) {
            commit((s) => {
                if (s.friendships[userId] === 'incoming') s.friendships[userId] = 'none';
            });
        },

        sendFriendRequest(userId) {
            commit((s) => {
                if (!s.friendships[userId] || s.friendships[userId] === 'none') {
                    s.friendships[userId] = 'pending_sent';
                }
            });
        },

        cancelFriendRequest(userId) {
            commit((s) => {
                if (s.friendships[userId] === 'pending_sent') s.friendships[userId] = 'none';
            });
        },

        unfriend(userId) {
            commit((s) => {
                if (s.friendships[userId] === 'friends') s.friendships[userId] = 'none';
            });
        },
    };
}
