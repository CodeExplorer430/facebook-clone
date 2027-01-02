/**
 * Social domain store actions: posts, reactions, comments, replies, stories, and friendships.
 */

import { isSafeImageUrl } from '../utils/dom.js';
import { REACTION_BY_KEY } from '../utils/icons.js';
import { pruneUnusedMedia } from '../utils/mediaStore.js';

function hasUser(users, id) {
    return Boolean(users && typeof users === 'object' && Object.prototype.hasOwnProperty.call(users, id) && users[id]);
}

function setPairFriend(s, userId, status, inverse) {
    s.friendships[userId] = status;
    if (!s.friendshipsByUser || typeof s.friendshipsByUser !== 'object' || Array.isArray(s.friendshipsByUser)) s.friendshipsByUser = {};
    if (!s.friendshipsByUser[s.currentUserId]) s.friendshipsByUser[s.currentUserId] = { ...s.friendships };
    if (!s.friendshipsByUser[userId]) s.friendshipsByUser[userId] = {};
    s.friendshipsByUser[s.currentUserId][userId] = status;
    s.friendshipsByUser[userId][s.currentUserId] = inverse;
}

const VALID_PRIVACY = new Set(['public', 'friends', 'only_me']);
const VALID_BG_PRESETS = new Set([
    '',
    'bg-preset-blue',
    'bg-preset-sunset',
    'bg-preset-violet',
    'bg-preset-emerald',
    'bg-preset-midnight',
    'bg-preset-gold',
]);

export function uid(prefix) {
    return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function createSocialActions(getState, commit) {
    return {
        createPost({ text = '', image = '', images = [], privacy = 'public', feeling = '', bgPreset = '', groupId = null, location = '', taggedUserIds = [], poll = null }) {
            const state = getState();
            const trimmed = String(text).trim();
            let normalizedPoll = null;
            if (poll && typeof poll === 'object') {
                const q = String(poll.question || '').trim().slice(0, 120);
                const rawOpts = Array.isArray(poll.options) ? poll.options : [];
                const cleanOpts = [];
                const seen = new Set();
                for (const raw of rawOpts) {
                    const label = String(raw || '').trim().slice(0, 80);
                    if (!label || seen.has(label.toLowerCase())) continue;
                    seen.add(label.toLowerCase());
                    cleanOpts.push({ id: uid('opt'), text: label, votes: 0 });
                    if (cleanOpts.length >= 4) break;
                }
                if (cleanOpts.length < 2) {
                    return { ok: false, error: 'A poll needs at least 2 distinct choices.' };
                }
                normalizedPoll = { question: q || 'Quick Poll', options: cleanOpts, userVoteId: null };
            }
            const safeList = normalizedPoll ? [] : (Array.isArray(images) ? images : [])
                .filter((u) => isSafeImageUrl(u))
                .map((u) => u.trim())
                .slice(0, 4);
            const safeImg = normalizedPoll ? '' : (safeList[0] || (isSafeImageUrl(image) ? image.trim() : ''));
            if (!trimmed && !safeImg && !normalizedPoll) return { ok: false, error: 'Write something, attach a photo, or add a poll first.' };
            const validGroup = groupId && state.groups.some((g) => g.id === groupId) ? groupId : null;
            const validTags = (Array.isArray(taggedUserIds) ? taggedUserIds : [])
                .filter((id) => hasUser(state.users, id) && id !== state.currentUserId)
                .slice(0, 6);
            const post = {
                id: uid('post'),
                authorId: state.currentUserId,
                groupId: validGroup,
                createdAt: Date.now(),
                privacy: VALID_PRIVACY.has(privacy) ? privacy : 'public',
                feeling: String(feeling || '').trim().slice(0, 40),
                location: String(location || '').trim().slice(0, 60),
                taggedUserIds: validTags,
                bgPreset: (safeImg || normalizedPoll) ? '' : (VALID_BG_PRESETS.has(bgPreset) ? bgPreset : ''),
                text: trimmed.slice(0, 500),
                image: safeImg,
                images: safeList.length > 1 ? safeList : [],
                poll: normalizedPoll,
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

        votePoll(postId, optionId) {
            commit((s) => {
                const post = s.posts.find((p) => p.id === postId);
                const poll = post?.poll;
                if (!poll || !Array.isArray(poll.options)) return;
                const target = poll.options.find((o) => o.id === optionId);
                if (!target) return;
                if (!poll.votesByUser || typeof poll.votesByUser !== 'object' || Array.isArray(poll.votesByUser)) poll.votesByUser = {};
                const prevId = Object.prototype.hasOwnProperty.call(poll.votesByUser, s.currentUserId) ? poll.votesByUser[s.currentUserId] : poll.userVoteId;
                if (prevId) {
                    const prevOpt = poll.options.find((o) => o.id === prevId);
                    if (prevOpt) prevOpt.votes = Math.max(0, (prevOpt.votes || 0) - 1);
                }
                if (prevId === optionId) {
                    poll.userVoteId = null;
                    delete poll.votesByUser[s.currentUserId];
                } else {
                    target.votes = (target.votes || 0) + 1;
                    poll.userVoteId = optionId;
                    poll.votesByUser[s.currentUserId] = optionId;
                }
            });
        },

        editPost(postId, { text, privacy, feeling, image, images, bgPreset, location, taggedUserIds }) {
            const existing = getState().posts.find((p) => p.id === postId && p.authorId === getState().currentUserId);
            if (!existing) return { ok: false, error: 'Post not found.' };

            const hasPoll = Boolean(existing.poll);
            const trimmed = text !== undefined ? String(text).trim() : existing.text;
            let nextImages = hasPoll ? [] : (existing.images || []);
            let nextImage = hasPoll ? '' : (existing.image || '');
            if (!hasPoll && Array.isArray(images)) {
                const safeList = images.filter((u) => isSafeImageUrl(u)).map((u) => u.trim()).slice(0, 4);
                nextImage = safeList[0] || '';
                nextImages = safeList.length > 1 ? safeList : [];
            } else if (!hasPoll && image !== undefined) {
                nextImage = isSafeImageUrl(image) ? image.trim() : '';
                nextImages = [];
            }
            if (!trimmed && !nextImage && !hasPoll && !existing.sharedPostId) return { ok: false, error: 'Write something or attach a photo.' };

            commit((s) => {
                const post = s.posts.find((p) => p.id === postId && p.authorId === s.currentUserId);
                if (!post) return;
                post.text = trimmed.slice(0, 500);
                post.image = nextImage;
                post.images = nextImages;
                if (privacy && VALID_PRIVACY.has(privacy)) post.privacy = privacy;
                if (feeling !== undefined) post.feeling = String(feeling).trim().slice(0, 40);
                if (location !== undefined) post.location = String(location).trim().slice(0, 60);
                if (Array.isArray(taggedUserIds)) {
                    post.taggedUserIds = taggedUserIds.filter((id) => hasUser(s.users, id) && id !== s.currentUserId).slice(0, 6);
                }
                if (nextImage || hasPoll) {
                    post.bgPreset = '';
                } else if (bgPreset !== undefined) {
                    post.bgPreset = VALID_BG_PRESETS.has(bgPreset) ? bgPreset : '';
                }
            });
            pruneUnusedMedia(getState()).catch(() => {});
            return { ok: true };
        },

        deletePost(postId) {
            let removed = false;
            commit((s) => {
                if (!s.posts.some((p) => p.id === postId && p.authorId === s.currentUserId)) return;
                removed = true;
                s.posts = s.posts.filter((p) => !(p.id === postId && p.authorId === s.currentUserId));
                const notPost = (i) => !(i.type === 'post' && i.refId === postId);
                s.savedItems = s.savedItems.filter(notPost);
                for (const list of Object.values(s.savedByUser || {})) {
                    if (Array.isArray(list)) list.splice(0, list.length, ...list.filter(notPost));
                }
                s.hiddenPostIds = s.hiddenPostIds.filter((id) => id !== postId);
                for (const list of Object.values(s.hiddenByUser || {})) {
                    if (Array.isArray(list)) list.splice(0, list.length, ...list.filter((id) => id !== postId));
                }
            });
            if (removed) pruneUnusedMedia(getState()).catch(() => {});
        },

        hidePost(postId) {
            commit((s) => {
                if (!s.hiddenPostIds.includes(postId)) s.hiddenPostIds.push(postId);
                if (!s.hiddenByUser || typeof s.hiddenByUser !== 'object' || Array.isArray(s.hiddenByUser)) s.hiddenByUser = {};
                s.hiddenByUser[s.currentUserId] = [...s.hiddenPostIds];
            });
        },

        setReaction(postId, reactionKey) {
            const key = (typeof reactionKey === 'string' && Object.prototype.hasOwnProperty.call(REACTION_BY_KEY, reactionKey))
                ? reactionKey
                : 'like';
            commit((s) => {
                const post = s.posts.find((p) => p.id === postId);
                if (!post) return;
                if (!post.userReactions || typeof post.userReactions !== 'object' || Array.isArray(post.userReactions)) post.userReactions = {};
                const prev = Object.prototype.hasOwnProperty.call(post.userReactions, s.currentUserId)
                    ? post.userReactions[s.currentUserId]
                    : post.userReaction;
                if (prev && Object.prototype.hasOwnProperty.call(REACTION_BY_KEY, prev)) {
                    post.reactions[prev] = Math.max(0, (post.reactions[prev] || 1) - 1);
                    if (post.reactions[prev] === 0) delete post.reactions[prev];
                }
                if (prev === key) {
                    post.userReaction = null;
                    delete post.userReactions[s.currentUserId];
                } else {
                    post.reactions[key] = (post.reactions[key] || 0) + 1;
                    post.userReaction = key;
                    post.userReactions[s.currentUserId] = key;
                }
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
                    likes: 0,
                    likedByMe: false,
                });
            });
            return { ok: true };
        },

        toggleCommentLike(postId, commentId) {
            commit((s) => {
                const post = s.posts.find((p) => p.id === postId);
                const comment = post?.comments.find((c) => c.id === commentId);
                if (!comment) return;
                if (!comment.likedByUsers || typeof comment.likedByUsers !== 'object' || Array.isArray(comment.likedByUsers)) comment.likedByUsers = {};
                comment.likedByMe = !comment.likedByMe;
                if (comment.likedByMe) comment.likedByUsers[s.currentUserId] = true;
                else delete comment.likedByUsers[s.currentUserId];
                comment.likes = Math.max(0, comment.likes + (comment.likedByMe ? 1 : -1));
            });
        },

        toggleReplyLike(postId, commentId, replyId) {
            commit((s) => {
                const comment = s.posts.find((p) => p.id === postId)?.comments.find((c) => c.id === commentId);
                const reply = comment?.replies?.find((r) => r.id === replyId);
                if (!reply) return;
                if (!reply.likedByUsers || typeof reply.likedByUsers !== 'object' || Array.isArray(reply.likedByUsers)) reply.likedByUsers = {};
                reply.likedByMe = !reply.likedByMe;
                if (reply.likedByMe) reply.likedByUsers[s.currentUserId] = true;
                else delete reply.likedByUsers[s.currentUserId];
                reply.likes = Math.max(0, (reply.likes || 0) + (reply.likedByMe ? 1 : -1));
            });
        },

        deleteComment(postId, commentId) {
            commit((s) => {
                const post = s.posts.find((p) => p.id === postId);
                if (!post) return;
                post.comments = post.comments.filter((c) => !(c.id === commentId && c.authorId === s.currentUserId));
            });
        },

        deleteReply(postId, commentId, replyId) {
            commit((s) => {
                const comment = s.posts.find((p) => p.id === postId)?.comments.find((c) => c.id === commentId);
                if (!comment) return;
                comment.replies = (comment.replies || []).filter((r) => !(r.id === replyId && r.authorId === s.currentUserId));
            });
        },

        addStory({ caption, image, mode = 'photo', bgPreset = 'bg-preset-blue', slides = null }) {
            const cleanSlides = [];
            if (Array.isArray(slides) && slides.length) {
                for (const raw of slides.slice(0, 4)) {
                    const isText = raw?.mode === 'text' || Boolean(raw?.bgPreset && !raw?.image);
                    const safeImg = !isText && isSafeImageUrl(raw?.image)
                        ? raw.image.trim()
                        : (!isText ? './images/stories/story1.jpg' : '');
                    const text = String(raw?.caption || '').trim().slice(0, 160);
                    const safeStickers = (Array.isArray(raw?.stickers) ? raw.stickers : [])
                        .slice(0, 6)
                        .map((st) => ({
                            text: String(st?.text || '').trim().slice(0, 32),
                            xPct: Math.max(8, Math.min(92, Math.round(Number(st?.xPct) || 50))),
                            yPct: Math.max(12, Math.min(86, Math.round(Number(st?.yPct) || 45))),
                        }))
                        .filter((st) => st.text);
                    cleanSlides.push({
                        image: safeImg,
                        bgPreset: isText && VALID_BG_PRESETS.has(raw?.bgPreset) ? raw.bgPreset : (isText ? 'bg-preset-blue' : ''),
                        caption: text || (isText ? 'Sharing a quick moment!' : ''),
                        stickers: safeStickers,
                    });
                }
            } else {
                const isText = mode === 'text';
                const safeImg = !isText && isSafeImageUrl(image) ? image.trim() : (!isText ? './images/stories/story1.jpg' : '');
                const text = String(caption || '').trim().slice(0, 160);
                cleanSlides.push({
                    image: safeImg,
                    bgPreset: isText && VALID_BG_PRESETS.has(bgPreset) ? bgPreset : (isText ? 'bg-preset-blue' : ''),
                    caption: text || 'Sharing a quick moment!',
                    stickers: [],
                });
            }
            if (!cleanSlides.length) return;
            commit((s) => {
                s.stories.unshift({
                    id: uid('story'),
                    authorId: s.currentUserId,
                    viewed: false,
                    viewsCount: 1,
                    reactions: [],
                    createdAt: Date.now(),
                    slides: cleanSlides,
                });
            });
        },

        markStoryViewed(storyId) {
            const current = getState().stories.find((item) => item.id === storyId);
            if (!current || current.viewed) return;
            commit((s) => {
                const story = s.stories.find((item) => item.id === storyId);
                if (!story) return;
                story.viewed = true;
                if (!story.viewedByUser || typeof story.viewedByUser !== 'object' || Array.isArray(story.viewedByUser)) story.viewedByUser = {};
                story.viewedByUser[s.currentUserId] = true;
            });
        },

        acceptFriend(userId) {
            commit((s) => {
                if (!hasUser(s.users, userId) || s.friendships[userId] !== 'incoming') return;
                setPairFriend(s, userId, 'friends', 'friends');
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
                if (s.friendships[userId] === 'incoming') setPairFriend(s, userId, 'none', 'none');
            });
        },

        sendFriendRequest(userId) {
            const state = getState();
            if (!hasUser(state.users, userId) || userId === state.currentUserId) return;
            commit((s) => {
                if (!s.friendships[userId] || s.friendships[userId] === 'none') {
                    setPairFriend(s, userId, 'pending_sent', 'incoming');
                }
            });
        },

        cancelFriendRequest(userId) {
            commit((s) => {
                if (s.friendships[userId] === 'pending_sent') setPairFriend(s, userId, 'none', 'none');
            });
        },

        unfriend(userId) {
            commit((s) => {
                if (s.friendships[userId] === 'friends') setPairFriend(s, userId, 'none', 'none');
            });
        },
    };
}
