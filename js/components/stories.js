/**
 * Stories horizontal rail, interactive full-screen Story Viewer, and Create Story modal.
 */

import { store } from '../state/store.js';
import { el, clear, avatarEl, formatRelativeTime, trapFocus } from '../utils/dom.js';
import { iconSvg } from '../utils/icons.js';
import { openModal, closeModal, showToast } from './modals.js';

const STORY_TEMPLATES = [
    { label: 'Golden Hour', src: './images/stories/story1.jpg' },
    { label: 'Mountain View', src: './images/stories/story2.jpg' },
    { label: 'Studio Vibes', src: './images/stories/story3.jpg' },
];

export function openCreateStoryModal() {
    let selectedImg = STORY_TEMPLATES[0].src;
    const captionInput = el('input', {
        type: 'text',
        className: 'field-input',
        maxlength: '140',
        placeholder: 'Add a short story caption...',
        'aria-label': 'Story caption',
    });

    const preview = el('img', {
        src: selectedImg,
        alt: 'Story preview',
        style: 'width:100%;height:220px;object-fit:cover;border-radius:8px;margin-bottom:10px;',
    });

    const form = el('form', {
        className: 'login-form',
        onSubmit: (event) => {
            event.preventDefault();
            store.addStory({ caption: captionInput.value, image: selectedImg });
            closeModal();
            showToast('Story published for 24 hours.');
        },
    }, [
        preview,
        el('div', { className: 'feed-filter-pills' }, STORY_TEMPLATES.map((tpl) =>
            el('button', {
                type: 'button',
                className: 'pill',
                onClick: () => {
                    selectedImg = tpl.src;
                    preview.src = tpl.src;
                },
            }, tpl.label)
        )),
        captionInput,
        el('button', { type: 'submit', className: 'btn btn-primary btn-block' }, 'Share to Story'),
    ]);

    openModal({ title: 'Create Story', body: form });
}

export function openStoryViewer(startStoryIndex) {
    const root = document.getElementById('modal-root');
    if (!root) return;
    closeModal();

    const state = store.getState();
    let storyIdx = startStoryIndex;
    let slideIdx = 0;
    let paused = false;
    let progress = 0;
    let timer = null;
    let releaseTrap = null;

    function stopViewer() {
        clearInterval(timer);
        if (releaseTrap) releaseTrap();
        clear(root);
    }

    function advance(step) {
        const stories = store.getState().stories;
        const current = stories[storyIdx];
        if (!current) {
            stopViewer();
            return;
        }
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

    function renderSlide() {
        clear(root);
        const latest = store.getState();
        const story = latest.stories[storyIdx];
        if (!story) {
            stopViewer();
            return;
        }
        store.markStoryViewed(story.id);
        const author = latest.users[story.authorId] || latest.users[latest.currentUserId];
        const slide = story.slides[slideIdx] || story.slides[0];

        const bars = story.slides.map((_, idx) => {
            const fill = el('div', { className: 'story-progress-fill' });
            fill.style.width = idx < slideIdx ? '100%' : idx === slideIdx ? `${progress}%` : '0%';
            return el('div', { className: 'story-progress-track' }, fill);
        });

        const replyInput = el('input', {
            type: 'text',
            placeholder: `Reply to ${author.name}...`,
            'aria-label': `Reply to ${author.name}'s story`,
        });

        const stage = el('div', {
            className: 'story-viewer-stage',
            role: 'dialog',
            'aria-modal': 'true',
            'aria-label': `${author.name}'s story`,
        }, [
            el('img', { src: slide.image, alt: slide.caption || `${author.name}'s story`, className: 'story-viewer-media' }),
            el('div', { className: 'story-viewer-top' }, [
                el('div', { className: 'story-progress-bars' }, bars),
                el('div', { className: 'story-viewer-author' }, [
                    el('div', { className: 'post-author-row' }, [
                        avatarEl(author, { size: 'sm' }),
                        el('div', {}, [
                            el('div', { style: 'font-weight:700;font-size:14px;' }, author.name),
                            el('div', { style: 'font-size:12px;opacity:0.85;' }, formatRelativeTime(story.createdAt)),
                        ]),
                    ]),
                    el('div', { style: 'display:flex;gap:6px;' }, [
                        el('button', {
                            type: 'button',
                            className: 'icon-btn icon-btn-sm',
                            'aria-label': paused ? 'Resume story' : 'Pause story',
                            onClick: () => {
                                paused = !paused;
                                renderSlide();
                            },
                        }, iconSvg(paused ? 'play' : 'pause', { size: 16 })),
                        el('button', {
                            type: 'button',
                            className: 'icon-btn icon-btn-sm',
                            'aria-label': 'Close story viewer',
                            onClick: stopViewer,
                        }, iconSvg('close', { size: 16 })),
                    ]),
                ]),
            ]),
            el('button', {
                type: 'button',
                className: 'story-nav-btn story-nav-prev',
                'aria-label': 'Previous story',
                onClick: () => advance(-1),
            }, iconSvg('chevronLeft', { size: 22 })),
            el('button', {
                type: 'button',
                className: 'story-nav-btn story-nav-next',
                'aria-label': 'Next story',
                onClick: () => advance(1),
            }, iconSvg('chevronRight', { size: 22 })),
            el('div', { className: 'story-viewer-bottom' }, [
                slide.caption ? el('p', { className: 'story-caption' }, slide.caption) : null,
                el('form', {
                    className: 'story-reply-row',
                    onSubmit: (event) => {
                        event.preventDefault();
                        if (!replyInput.value.trim()) return;
                        if (author.id !== latest.currentUserId) {
                            store.sendMessage(author.id, `Replied to your story: ${replyInput.value.trim()}`);
                            store.openChat(author.id);
                        }
                        showToast(`Reply sent to ${author.name}.`);
                        stopViewer();
                    },
                }, [
                    replyInput,
                    el('button', {
                        type: 'button',
                        className: 'icon-btn icon-btn-sm',
                        'aria-label': 'Send heart reaction',
                        onClick: () => showToast(`Sent ❤️ to ${author.name}'s story.`),
                    }, '❤️'),
                ]),
            ]),
        ]);

        const backdrop = el('div', {
            className: 'story-viewer-backdrop',
            onClick: (event) => {
                if (event.target === backdrop) stopViewer();
            },
        }, stage);

        root.appendChild(backdrop);
        if (releaseTrap) releaseTrap();
        releaseTrap = trapFocus(stage, stopViewer);
    }

    renderSlide();
    timer = setInterval(() => {
        if (paused) return;
        progress += 4;
        const fills = root.querySelectorAll('.story-progress-fill');
        if (fills[slideIdx]) fills[slideIdx].style.width = `${Math.min(100, progress)}%`;
        if (progress >= 100) advance(1);
    }, 200);
}

export function renderStoriesRail() {
    const state = store.getState();
    const me = state.users[state.currentUserId];

    const rail = el('div', { className: 'stories-rail', role: 'list', 'aria-label': 'Stories' }, [
        el('button', {
            type: 'button',
            className: 'story-tile create-story-tile',
            role: 'listitem',
            onClick: openCreateStoryModal,
        }, [
            el('img', { src: me.avatar, alt: `${me.name}`, className: 'story-bg' }),
            el('div', { className: 'create-story-bottom' }, [
                el('span', { className: 'create-story-plus' }, iconSvg('plus', { size: 18, color: '#fff' })),
                el('span', {}, 'Create story'),
            ]),
        ]),
        ...state.stories.map((story, idx) => {
            const author = state.users[story.authorId] || me;
            const thumb = story.slides[0]?.image || author.avatar;
            return el('button', {
                type: 'button',
                className: 'story-tile',
                role: 'listitem',
                'aria-label': `View ${author.name}'s story`,
                onClick: () => openStoryViewer(idx),
            }, [
                el('img', { src: thumb, alt: `${author.name}'s story`, className: 'story-bg', loading: 'lazy', decoding: 'async' }),
                el('span', { className: 'story-scrim', 'aria-hidden': 'true' }),
                el('span', { className: 'story-tile-avatar' }, avatarEl(author, { size: 'sm', ring: true, seen: story.viewed })),
                el('span', { className: 'story-tile-name' }, author.name),
            ]);
        }),
    ]);

    return el('section', { className: 'stories-wrap', 'aria-label': 'Stories' }, rail);
}
