/**
 * Facebook Memories View (#/memories): "On This Day" highlights with Share to Feed.
 */

import { store } from '../state/store.js';
import { navigateTo } from '../router.js';
import { el, avatarEl } from '../utils/dom.js';
import { iconSvg } from '../utils/icons.js';
import { t } from '../utils/i18n.js';
import { openLightbox, showToast } from '../components/modals.js';

export function renderMemoriesView() {
    const state = store.getState();
    const locale = state.locale || 'en';
    const me = state.users[state.currentUserId];
    const memories = state.memories || [];

    const sidebar = el('aside', { className: 'view-sidebar', 'aria-label': 'Memories navigation' }, [
        el('h1', { style: 'font-size:24px;margin-bottom:12px;padding:0 8px;' }, t('memoriesTitle', {}, locale)),
        el('div', { className: 'side-item active' }, [
            el('span', { className: 'side-icon-circle' }, iconSvg('clock', { size: 18 })),
            el('span', {}, t('memoriesHome', {}, locale)),
        ]),
        el('p', { style: 'padding:10px 8px;font-size:13.5px;color:var(--text-secondary);line-height:1.45;' }, 'Look back at posts and photos you shared on this date in previous years.'),
    ]);

    const cards = memories.length
        ? memories.map((mem) => el('article', { className: 'card post-card', style: 'margin-bottom:16px;' }, [
            el('div', { className: 'post-header' }, [
                el('div', { className: 'post-author-row' }, [
                    avatarEl(me, { size: 'md' }),
                    el('div', {}, [
                        el('div', { className: 'post-author-name' }, `${me.name} · ${mem.dateLabel}`),
                        el('div', { className: 'post-meta-row' }, [
                            iconSvg('clock', { size: 13 }),
                            el('span', {}, `${mem.yearsAgo} ${mem.yearsAgo === 1 ? 'year' : 'years'} ago`),
                        ]),
                    ]),
                ]),
            ]),
            el('div', { className: 'post-body' }, mem.caption),
            el('button', {
                type: 'button',
                className: 'post-media-btn',
                'aria-label': 'Open memory photo full size',
                onClick: () => openLightbox(mem.image, mem.caption),
            }, el('img', { src: mem.image, alt: String(mem.caption || '').slice(0, 80), className: 'post-media-img', loading: 'lazy', decoding: 'async' })),
            el('div', { className: 'post-stats' }, [
                el('span', {}, `${mem.reactionsCount} reactions`),
                el('span', {}, `${mem.commentsCount} comments`),
            ]),
            el('div', { style: 'padding:12px 16px;display:flex;justify-content:flex-end;gap:8px;' }, [
                el('button', {
                    type: 'button',
                    className: 'btn btn-primary',
                    onClick: () => {
                        store.createPost({
                            text: `Throwback (${mem.dateLabel}): ${mem.caption}`,
                            image: mem.image,
                            privacy: state.settings?.defaultPrivacy || 'public',
                        });
                        showToast('Memory shared to your News Feed!');
                        navigateTo('feed');
                    },
                }, [iconSvg('share', { size: 16 }), el('span', {}, t('shareMemory', {}, locale))]),
            ]),
        ]))
        : [el('div', { className: 'card empty-state' }, [
            el('h3', {}, 'No memories for today'),
            el('p', {}, 'Check back tomorrow to look back on past moments you shared.'),
        ])];

    const main = el('section', { className: 'view-content', 'aria-label': 'On This Day memories' }, [
        el('div', { style: 'max-width:680px;margin:0 auto;' }, [
            el('div', { className: 'memory-banner' }, [
                el('div', { style: 'font-size:13px;font-weight:700;text-transform:uppercase;opacity:0.9;' }, t('onThisDay', {}, locale)),
                el('h2', { style: 'font-size:24px;margin:6px 0;' }, `We hope you enjoy looking back, ${me.name.split(' ')[0]}`),
                el('p', { style: 'font-size:14px;opacity:0.92;' }, `${memories.length} ${memories.length === 1 ? 'memory' : 'memories'} from this day ready to revisit or share.`),
            ]),
            ...cards,
        ]),
    ]);

    return el('div', { className: 'two-col-layout' }, [sidebar, main]);
}
