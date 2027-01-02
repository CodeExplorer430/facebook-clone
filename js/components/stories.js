/**
 * Stories horizontal rail, Photo/Text Create Story modal (with live gradient preview),
 * and leak-proof full-screen Story Viewer with keyboard controls, pause-on-type/hold,
 * 7-reaction emoji bar, viewer counts, and delete own story.
 */

import { store } from '../state/store.js';
import { el, clear, avatarEl, formatRelativeTime, trapFocus, isSafeImageUrl } from '../utils/dom.js';
import { iconSvg, REACTIONS } from '../utils/icons.js';
import { closeModal, registerModalCleanup, showToast } from './modals.js';
import { openCreateStoryModal } from './storyStudio.js';

export { openCreateStoryModal };

function getVisibleStories(state) {
    const blocked = new Set(state.blockedUserIds || []);
    const snoozed = new Set(state.snoozedAuthorIds || []);
    return (state.stories || []).filter((st) => Array.isArray(st.slides) && st.slides.length > 0 && !blocked.has(st.authorId) && !snoozed.has(st.authorId));
}

function openStoryViewer(startStoryIdOrIdx) {
    const root = document.getElementById('modal-root');
    if (!root) return;
    closeModal();

    const initialStories = getVisibleStories(store.getState());
    let storyIdx = typeof startStoryIdOrIdx === 'string'
        ? Math.max(0, initialStories.findIndex((s) => s.id === startStoryIdOrIdx))
        : Math.max(0, Number(startStoryIdOrIdx) || 0);
    let slideIdx = 0;
    let paused = false;
    let typingPause = false;
    let holdingPause = false;
    let closed = false;
    let progress = 0;
    let timer = null;
    let releaseTrap = null;

    function onViewerKey(event) {
        if (closed) return;
        const active = document.activeElement;
        const tag = active?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA') return;
        if (event.key === 'ArrowRight') { event.preventDefault(); advance(1); }
        else if (event.key === 'ArrowLeft') { event.preventDefault(); advance(-1); }
        else if (event.key === ' ') {
            if (tag === 'BUTTON' || tag === 'A' || active?.closest('button, a')) return;
            event.preventDefault();
            paused = !paused;
            updatePauseBtn();
        }
    }

    function teardownViewer() {
        if (closed) return;
        closed = true;
        clearInterval(timer);
        timer = null;
        document.removeEventListener('keydown', onViewerKey);
        if (releaseTrap) { releaseTrap(); releaseTrap = null; }
        clear(root);
    }

    function stopViewer() {
        closeModal();
    }

    document.addEventListener('keydown', onViewerKey);
    registerModalCleanup(teardownViewer);

    let pauseBtnRef = null;
    function updatePauseBtn() {
        if (!pauseBtnRef) return;
        clear(pauseBtnRef);
        pauseBtnRef.appendChild(iconSvg(paused ? 'play' : 'pause', { size: 16 }));
        pauseBtnRef.setAttribute('aria-label', paused ? 'Resume story' : 'Pause story');
        pauseBtnRef.setAttribute('aria-pressed', String(paused));
    }

    function advance(step) {
        if (closed) return;
        const stories = getVisibleStories(store.getState());
        const current = stories[storyIdx];
        if (!current) { stopViewer(); return; }
        const nextSlide = slideIdx + step;
        if (nextSlide >= 0 && nextSlide < current.slides.length) {
            slideIdx = nextSlide;
        } else if (storyIdx + step >= 0 && storyIdx + step < stories.length) {
            storyIdx += step;
            slideIdx = step > 0 ? 0 : stories[storyIdx].slides.length - 1;
        } else {
            stopViewer();
            return;
        }
        progress = 0;
        renderSlide();
    }

    const stage = el('div', {
        className: 'story-viewer-stage',
        role: 'dialog',
        'aria-modal': 'true',
        'aria-label': 'Story viewer',
    });
    const backdrop = el('div', {
        className: 'story-viewer-backdrop',
        onClick: (event) => { if (event.target === backdrop) stopViewer(); },
    }, stage);
    root.appendChild(backdrop);

    function renderSlide(isInitial = false) {
        if (closed) return;
        holdingPause = false;
        typingPause = false;
        const hadFocusInside = Boolean(stage.contains(document.activeElement));
        clear(stage);
        const latest = store.getState();
        const story = getVisibleStories(latest)[storyIdx];
        if (!story) { stopViewer(); return; }
        if (!story.viewed) queueMicrotask(() => store.markStoryViewed(story.id));
        const author = latest.users[story.authorId] || latest.users[latest.currentUserId];
        const isOwn = story.authorId === latest.currentUserId;
        const slide = story.slides[slideIdx] || story.slides[0];
        if (!slide) { stopViewer(); return; }
        const safeImg = isSafeImageUrl(slide.image) ? slide.image : './images/stories/story1.jpg';
        stage.setAttribute('aria-label', `${author.name}'s story`);

        const bars = story.slides.map((_, idx) => {
            const fill = el('div', { className: 'story-progress-fill' });
            fill.style.width = idx < slideIdx ? '100%' : idx === slideIdx ? `${progress}%` : '0%';
            return el('div', { className: 'story-progress-track' }, fill);
        });

        const replyInput = el('input', {
            type: 'text',
            placeholder: `Reply to ${author.name}...`,
            'aria-label': `Reply to ${author.name}'s story`,
            onFocus: () => { typingPause = true; },
            onBlur: () => { typingPause = false; },
        });

        pauseBtnRef = el('button', {
            type: 'button',
            className: 'icon-btn icon-btn-sm',
            'aria-label': paused ? 'Resume story' : 'Pause story',
            'aria-pressed': String(paused),
            onClick: () => { paused = !paused; updatePauseBtn(); },
        }, iconSvg(paused ? 'play' : 'pause', { size: 16 }));

        const mediaNode = slide.bgPreset
            ? el('div', { className: `story-text-canvas ${slide.bgPreset}` }, slide.caption)
            : el('img', { src: safeImg, alt: slide.caption || `${author.name}'s story`, className: 'story-viewer-media' });
        mediaNode.addEventListener('pointerdown', () => { holdingPause = true; });
        mediaNode.addEventListener('pointerup', () => { holdingPause = false; });
        mediaNode.addEventListener('pointercancel', () => { holdingPause = false; });
        mediaNode.addEventListener('pointerleave', () => { holdingPause = false; });

        const stickerNodes = (slide.stickers || []).map((st) => {
            const x = Math.max(8, Math.min(92, Math.round(Number(st.xPct) || 50)));
            const y = Math.max(12, Math.min(86, Math.round(Number(st.yPct) || 45)));
            return el('div', {
                className: 'story-sticker-badge',
                style: `left:${x}%;top:${y}%;`,
            }, st.text);
        });

        stage.append(
            mediaNode,
            ...stickerNodes,
            el('div', { className: 'story-viewer-top' }, [
                el('div', { className: 'story-progress-bars' }, bars),
                el('div', { className: 'story-viewer-author' }, [
                    el('div', { className: 'post-author-row' }, [
                        avatarEl(author, { size: 'sm' }),
                        el('div', {}, [
                            el('div', { style: 'font-weight:700;font-size:14px;' }, author.name),
                            el('div', { style: 'font-size:12px;opacity:0.85;' }, `${formatRelativeTime(story.createdAt)}${isOwn ? ` · ${story.viewsCount || 1} views` : ''}`),
                        ]),
                    ]),
                    el('div', { style: 'display:flex;gap:6px;' }, [
                        isOwn && story.slides.length < 4 ? el('button', {
                            type: 'button',
                            className: 'icon-btn icon-btn-sm',
                            'aria-label': 'Add slide to story',
                            title: 'Add slide to story',
                            onClick: () => { stopViewer(); openCreateStoryModal({ appendToStory: story }); },
                        }, iconSvg('plus', { size: 15 })) : null,
                        isOwn ? el('button', {
                            type: 'button',
                            className: 'icon-btn icon-btn-sm',
                            'aria-label': 'Delete story',
                            onClick: () => { store.deleteStory(story.id); showToast('Story deleted.'); stopViewer(); },
                        }, iconSvg('trash', { size: 15 })) : null,
                        pauseBtnRef,
                        el('button', { type: 'button', className: 'icon-btn icon-btn-sm', 'aria-label': 'Close story viewer', onClick: stopViewer }, iconSvg('close', { size: 16 })),
                    ]),
                ]),
            ]),
            el('button', { type: 'button', className: 'story-nav-btn story-nav-prev', 'aria-label': 'Previous story', onClick: () => advance(-1) }, iconSvg('chevronLeft', { size: 22 })),
            el('button', { type: 'button', className: 'story-nav-btn story-nav-next', 'aria-label': 'Next story', onClick: () => advance(1) }, iconSvg('chevronRight', { size: 22 })),
            el('div', { className: 'story-viewer-bottom' }, [
                !slide.bgPreset && slide.caption ? el('p', { className: 'story-caption' }, slide.caption) : null,
                !isOwn ? el('form', {
                    className: 'story-reply-row',
                    onSubmit: (event) => {
                        event.preventDefault();
                        if (!replyInput.value.trim()) return;
                        const res = store.sendMessage(author.id, { text: `Replied to your story: ${replyInput.value.trim()}` });
                        if (!res.ok) {
                            showToast(res.error || 'Could not send story reply.');
                            return;
                        }
                        store.openChat(author.id);
                        showToast(`Reply sent to ${author.name}.`);
                        stopViewer();
                    },
                }, [replyInput]) : null,
                !isOwn ? (() => {
                    const bar = el('div', { className: 'story-react-bar' }, REACTIONS.slice(0, 6).map((r) => {
                        const reacted = (story.reactions || []).some((x) => x.userId === latest.currentUserId && x.emoji === r.emoji);
                        return el('button', {
                            type: 'button',
                            className: `icon-btn icon-btn-sm${reacted ? ' active' : ''}`,
                            'aria-label': `React ${r.label} to story`,
                            'aria-pressed': String(reacted),
                            onClick: (ev) => {
                                store.reactToStory(story.id, r.emoji);
                                for (const sibling of bar.querySelectorAll('button')) {
                                    sibling.classList.remove('active');
                                    sibling.setAttribute('aria-pressed', 'false');
                                }
                                ev.currentTarget.classList.add('active');
                                ev.currentTarget.setAttribute('aria-pressed', 'true');
                                showToast(`Sent ${r.emoji} to ${author.name}'s story.`);
                            },
                        }, r.emoji);
                    }));
                    return bar;
                })() : null,
            ])
        );

        if (isInitial || !releaseTrap) {
            releaseTrap = trapFocus(stage, stopViewer);
        } else if (hadFocusInside) {
            pauseBtnRef?.focus();
        }
    }

    renderSlide(true);
    if (!closed) {
        timer = setInterval(() => {
            if (closed || paused || typingPause || holdingPause) return;
            progress += 4;
            const fills = root.querySelectorAll('.story-progress-fill');
            if (fills[slideIdx]) fills[slideIdx].style.width = `${Math.min(100, progress)}%`;
            if (progress >= 100) advance(1);
        }, 200);
    }
}

export function renderStoriesRail() {
    const state = store.getState();
    const me = state.users[state.currentUserId];

    const rail = el('div', { className: 'stories-rail', 'aria-label': 'Stories' }, [
        el('button', { type: 'button', className: 'story-tile create-story-tile', onClick: openCreateStoryModal }, [
            el('img', { src: me.avatar, alt: me.name, className: 'story-bg', decoding: 'async' }),
            el('div', { className: 'create-story-bottom' }, [
                el('span', { className: 'create-story-plus' }, iconSvg('plus', { size: 18, color: '#fff' })),
                el('span', {}, 'Create story'),
            ]),
        ]),
        ...getVisibleStories(state).map((story) => {
            const author = state.users[story.authorId] || me;
            const slide0 = story.slides[0] || {};
            return el('button', {
                type: 'button',
                className: 'story-tile',
                'aria-label': `View ${author.name}'s story`,
                onClick: () => openStoryViewer(story.id),
            }, [
                slide0.bgPreset
                    ? el('div', { className: `story-bg ${slide0.bgPreset}`, style: 'display:flex;align-items:center;justify-content:center;padding:12px;color:#fff;font-size:12px;font-weight:700;text-align:center;' }, slide0.caption)
                    : el('img', { src: slide0.image || author.avatar, alt: `${author.name}'s story`, className: 'story-bg', loading: 'lazy', decoding: 'async' }),
                el('span', { className: 'story-scrim', 'aria-hidden': 'true' }),
                el('span', { className: 'story-tile-avatar' }, avatarEl(author, { size: 'sm', ring: true, seen: story.viewed })),
                el('span', { className: 'story-tile-name' }, author.name),
            ]);
        }),
    ]);

    return el('section', { className: 'stories-wrap', 'aria-label': 'Stories' }, rail);
}
