/**
 * Stories horizontal rail, Photo/Text Create Story modal (with live gradient preview),
 * and leak-proof full-screen Story Viewer with keyboard controls, pause-on-type/hold,
 * 7-reaction emoji bar, viewer counts, and delete own story.
 */

import { store } from '../state/store.js';
import { el, clear, avatarEl, formatRelativeTime, trapFocus } from '../utils/dom.js';
import { iconSvg, REACTIONS } from '../utils/icons.js';
import { openModal, closeModal, registerModalCleanup, showToast } from './modals.js';
import { createImageUploader } from './imageUploader.js';

export function openCreateStoryModal() {
    let storyMode = 'photo';
    let bgPreset = 'bg-preset-blue';

    const uploader = createImageUploader({
        initialValue: './images/stories/story1.jpg',
        label: 'Upload Story Photo',
        subtitle: 'Choose a photo from your device or drag and drop',
        inputId: 'story-photo-file-input',
    });

    const textPreview = el('div', {
        className: `story-text-preview ${bgPreset}`,
    }, 'Start typing to preview your Text Story...');

    const captionInput = el('input', {
        type: 'text',
        className: 'field-input',
        maxlength: '160',
        placeholder: 'Write your story caption or text...',
        'aria-label': 'Story text',
        onInput: () => {
            textPreview.textContent = captionInput.value.trim() || 'Start typing to preview your Text Story...';
        },
    });

    const photoSection = el('div', {}, uploader.node);
    const textSection = el('div', { className: 'hidden', style: 'display:flex;flex-direction:column;gap:8px;' }, [
        textPreview,
        el('div', { className: 'field-label' }, 'Choose background gradient'),
        el('div', { className: 'preset-swatches' }, ['bg-preset-blue', 'bg-preset-sunset', 'bg-preset-violet', 'bg-preset-emerald', 'bg-preset-midnight'].map((p) =>
            el('button', {
                type: 'button',
                className: `swatch-btn ${p}${bgPreset === p ? ' active' : ''}`,
                'aria-label': `Select ${p}`,
                onClick: (event) => {
                    bgPreset = p;
                    textPreview.className = `story-text-preview ${bgPreset}`;
                    for (const b of event.currentTarget.parentElement.querySelectorAll('button')) b.classList.remove('active');
                    event.currentTarget.classList.add('active');
                },
            })
        )),
    ]);

    const photoTab = el('button', { type: 'button', className: 'pill active' }, 'Photo Story');
    const textTab = el('button', { type: 'button', className: 'pill' }, 'Text Story');

    photoTab.addEventListener('click', () => {
        storyMode = 'photo';
        photoTab.classList.add('active');
        textTab.classList.remove('active');
        photoSection.classList.remove('hidden');
        textSection.classList.add('hidden');
    });
    textTab.addEventListener('click', () => {
        storyMode = 'text';
        textTab.classList.add('active');
        photoTab.classList.remove('active');
        photoSection.classList.add('hidden');
        textSection.classList.remove('hidden');
    });

    const form = el('form', {
        className: 'login-form',
        onSubmit: (event) => {
            event.preventDefault();
            store.addStory({
                mode: storyMode,
                bgPreset,
                caption: captionInput.value,
                image: uploader.getValue() || './images/stories/story1.jpg',
            });
            closeModal();
            showToast('Story published for 24 hours.');
        },
    }, [
        el('div', { className: 'feed-filter-pills' }, [photoTab, textTab]),
        photoSection,
        textSection,
        captionInput,
        el('button', { type: 'submit', className: 'btn btn-primary btn-block' }, 'Share to Story'),
    ]);

    openModal({ title: 'Create Story', body: form });
}

export function openStoryViewer(startStoryIndex) {
    const root = document.getElementById('modal-root');
    if (!root) return;
    closeModal();

    let storyIdx = startStoryIndex;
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
        const tag = document.activeElement?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA') return;
        if (event.key === 'ArrowRight') { event.preventDefault(); advance(1); }
        else if (event.key === 'ArrowLeft') { event.preventDefault(); advance(-1); }
        else if (event.key === ' ') { event.preventDefault(); paused = !paused; updatePauseBtn(); }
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
    }

    function advance(step) {
        if (closed) return;
        const stories = store.getState().stories;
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

    function renderSlide() {
        if (closed) return;
        clear(root);
        const latest = store.getState();
        const story = latest.stories[storyIdx];
        if (!story) { stopViewer(); return; }
        if (!story.viewed) store.markStoryViewed(story.id);
        const author = latest.users[story.authorId] || latest.users[latest.currentUserId];
        const isOwn = story.authorId === latest.currentUserId;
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
            onFocus: () => { typingPause = true; },
            onBlur: () => { typingPause = false; },
        });

        pauseBtnRef = el('button', {
            type: 'button',
            className: 'icon-btn icon-btn-sm',
            'aria-label': paused ? 'Resume story' : 'Pause story',
            onClick: () => { paused = !paused; updatePauseBtn(); },
        }, iconSvg(paused ? 'play' : 'pause', { size: 16 }));

        const mediaNode = slide.bgPreset
            ? el('div', { className: `story-text-canvas ${slide.bgPreset}` }, slide.caption)
            : el('img', { src: slide.image, alt: slide.caption || `${author.name}'s story`, className: 'story-viewer-media' });
        mediaNode.addEventListener('pointerdown', () => { holdingPause = true; });
        mediaNode.addEventListener('pointerup', () => { holdingPause = false; });
        mediaNode.addEventListener('pointerleave', () => { holdingPause = false; });

        const stage = el('div', {
            className: 'story-viewer-stage',
            role: 'dialog',
            'aria-modal': 'true',
            'aria-label': `${author.name}'s story`,
        }, [
            mediaNode,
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
                        store.sendMessage(author.id, { text: `Replied to your story: ${replyInput.value.trim()}` });
                        store.openChat(author.id);
                        showToast(`Reply sent to ${author.name}.`);
                        stopViewer();
                    },
                }, [replyInput]) : null,
                !isOwn ? el('div', { className: 'story-react-bar' }, REACTIONS.slice(0, 6).map((r) => el('button', {
                    type: 'button',
                    className: 'icon-btn icon-btn-sm',
                    'aria-label': `React ${r.label} to story`,
                    onClick: () => { store.reactToStory(story.id, r.emoji); showToast(`Sent ${r.emoji} to ${author.name}'s story.`); },
                }, r.emoji))) : null,
            ]),
        ]);

        const backdrop = el('div', {
            className: 'story-viewer-backdrop',
            onClick: (event) => { if (event.target === backdrop) stopViewer(); },
        }, stage);

        root.appendChild(backdrop);
        if (releaseTrap) releaseTrap();
        releaseTrap = trapFocus(stage, stopViewer);
    }

    renderSlide();
    timer = setInterval(() => {
        if (closed || paused || typingPause || holdingPause) return;
        progress += 4;
        const fills = root.querySelectorAll('.story-progress-fill');
        if (fills[slideIdx]) fills[slideIdx].style.width = `${Math.min(100, progress)}%`;
        if (progress >= 100) advance(1);
    }, 200);
}

export function renderStoriesRail() {
    const state = store.getState();
    const me = state.users[state.currentUserId];

    const rail = el('div', { className: 'stories-rail', 'aria-label': 'Stories' }, [
        el('button', { type: 'button', className: 'story-tile create-story-tile', onClick: openCreateStoryModal }, [
            el('img', { src: me.avatar, alt: me.name, className: 'story-bg' }),
            el('div', { className: 'create-story-bottom' }, [
                el('span', { className: 'create-story-plus' }, iconSvg('plus', { size: 18, color: '#fff' })),
                el('span', {}, 'Create story'),
            ]),
        ]),
        ...state.stories.map((story, idx) => {
            const author = state.users[story.authorId] || me;
            const slide0 = story.slides[0] || {};
            return el('button', {
                type: 'button',
                className: 'story-tile',
                'aria-label': `View ${author.name}'s story`,
                onClick: () => openStoryViewer(idx),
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
