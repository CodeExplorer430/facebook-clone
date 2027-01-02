/**
 * Facebook Events View (#/events and #/events/:eventId):
 * Discover, Going, Interested, Hosting filters, Going/Interested RSVP toggles,
 * and Create Event modal with optional date-time picker & native cover upload.
 */

import { store } from '../state/store.js';
import { navigateTo, parseHash } from '../router.js';
import { el, avatarEl } from '../utils/dom.js';
import { pruneUnusedMedia } from '../utils/mediaStore.js';
import { iconSvg } from '../utils/icons.js';
import { t } from '../utils/i18n.js';
import { requestViewRender } from '../utils/renderBus.js';
import { openModal, closeModal, showToast } from '../components/modals.js';
import { createImageUploader } from '../components/imageUploader.js';

let eventsTab = 'discover';
let lastEventParam = null;
let lastResetGen = -1;

function formatEventDatePicker(isoLocal) {
    const dt = new Date(isoLocal);
    if (Number.isNaN(dt.getTime())) return '';
    const day = dt.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
    const time = dt.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
    return `${day} · ${time}`;
}

export function openCreateEventModal() {
    const titleInput = el('input', { id: 'event-title-input', type: 'text', className: 'field-input', placeholder: 'Event name', required: true });
    const datePicker = el('input', { id: 'event-datetime-picker', type: 'datetime-local', className: 'field-input' });
    const dateInput = el('input', { id: 'event-date-label', type: 'text', className: 'field-input', value: 'Next Saturday · 10:00 AM', placeholder: 'Date & time label' });
    const locInput = el('input', { id: 'event-location-input', type: 'text', className: 'field-input', value: 'Makati, Metro Manila', placeholder: 'Location' });
    const descInput = el('textarea', { id: 'event-desc-input', className: 'field-textarea', rows: '3', placeholder: 'Describe your event...' });
    const uploader = createImageUploader({ label: 'Upload Event Cover', subtitle: 'Optional banner photo', inputId: 'event-cover-upload' });
    const errBox = el('div', { className: 'login-error-box hidden', role: 'alert' });

    datePicker.addEventListener('change', () => {
        const formatted = formatEventDatePicker(datePicker.value);
        if (formatted) dateInput.value = formatted;
    });

    const form = el('form', {
        className: 'login-form',
        onSubmit: (event) => {
            event.preventDefault();
            const prevTab = eventsTab;
            eventsTab = 'hosting';
            const res = store.createEvent({
                title: titleInput.value,
                dateLabel: dateInput.value,
                location: locInput.value,
                description: descInput.value,
                cover: uploader.getValue(),
            });
            if (!res.ok) {
                eventsTab = prevTab;
                errBox.textContent = res.error;
                errBox.classList.remove('hidden');
                return;
            }
            closeModal();
            showToast(`Event "${titleInput.value.trim()}" created!`);
        },
    }, [
        errBox,
        uploader.node,
        el('div', {}, [el('label', { for: 'event-title-input', className: 'field-label' }, 'Event name'), titleInput]),
        el('div', { className: 'signup-grid' }, [
            el('div', {}, [el('label', { for: 'event-datetime-picker', className: 'field-label' }, 'Pick date & time'), datePicker]),
            el('div', {}, [el('label', { for: 'event-date-label', className: 'field-label' }, 'Display date'), dateInput]),
        ]),
        el('div', {}, [el('label', { for: 'event-location-input', className: 'field-label' }, 'Location'), locInput]),
        el('div', {}, [el('label', { for: 'event-desc-input', className: 'field-label' }, 'Description'), descInput]),
        el('button', { type: 'submit', className: 'btn btn-primary btn-block' }, 'Create Event'),
    ]);

    openModal({
        title: 'Create Event',
        body: form,
        onClose: () => pruneUnusedMedia(store.getState()).catch(() => {}),
    });
}

export function renderEventsView(eventId = null) {
    const gen = store.getResetGeneration();
    if (gen !== lastResetGen) {
        lastResetGen = gen;
        eventsTab = 'discover';
        lastEventParam = null;
    }
    if (eventId !== lastEventParam) {
        lastEventParam = eventId;
        if (eventId) eventsTab = 'discover';
    }
    const state = store.getState();
    const locale = state.locale || 'en';
    const blocked = new Set(state.blockedUserIds || []);
    const events = (state.events || []).filter((ev) => !blocked.has(ev.hostId));

    let filtered = events.filter((ev) => {
        if (eventsTab === 'going') return ev.rsvp === 'going';
        if (eventsTab === 'interested') return ev.rsvp === 'interested';
        if (eventsTab === 'hosting') return ev.hostId === state.currentUserId;
        return true;
    });

    if (eventId) {
        filtered = [...filtered].sort((a, b) => (a.id === eventId ? -1 : b.id === eventId ? 1 : 0));
    }

    const sidebar = el('aside', { className: 'view-sidebar', 'aria-label': 'Events navigation' }, [
        el('h1', { style: 'font-size:24px;margin-bottom:12px;padding:0 8px;' }, t('eventsTitle', {}, locale)),
        el('button', {
            type: 'button',
            className: 'btn btn-primary btn-block',
            style: 'margin-bottom:12px;',
            onClick: () => openCreateEventModal(),
        }, t('createEvent', {}, locale)),
        ...[
            { id: 'discover', label: t('discover', {}, locale) },
            { id: 'going', label: `${t('going', {}, locale)} (${events.filter((e) => e.rsvp === 'going').length})` },
            { id: 'interested', label: `${t('interested', {}, locale)} (${events.filter((e) => e.rsvp === 'interested').length})` },
            { id: 'hosting', label: `${t('hosting', {}, locale)} (${events.filter((e) => e.hostId === state.currentUserId).length})` },
        ].map((tab) => el('button', {
            type: 'button',
            className: `side-item${eventsTab === tab.id ? ' active' : ''}`,
            onClick: () => {
                eventsTab = tab.id;
                if (eventId) navigateTo('events');
                else requestViewRender();
            },
        }, [
            el('span', { className: 'side-icon-circle' }, iconSvg('calendar', { size: 18 })),
            el('span', {}, tab.label),
        ])),
    ]);

    const cards = filtered.map((ev) => {
        const host = state.users[ev.hostId] || state.users[state.currentUserId];
        return el('article', {
            className: `card event-card${eventId === ev.id ? ' highlight-card' : ''}`,
            'data-event-id': ev.id,
        }, [
            el('img', { src: ev.cover, alt: ev.title, className: 'event-cover', loading: 'lazy', decoding: 'async' }),
            el('div', { style: 'padding:14px;display:flex;flex-direction:column;gap:8px;flex:1;' }, [
                el('div', { className: 'event-date-tag' }, ev.dateLabel),
                el('h3', { style: 'font-size:17px;' }, ev.title),
                el('div', { style: 'font-size:13.5px;color:var(--text-secondary);' }, ev.location),
                el('p', { style: 'font-size:13.5px;line-height:1.45;color:var(--text-secondary);' }, ev.description),
                el('div', { className: 'post-author-row', style: 'margin-top:auto;padding-top:6px;' }, [
                    avatarEl(host, { size: 'sm' }),
                    el('div', { style: 'font-size:12.5px;color:var(--text-secondary);' }, `Hosted by ${host.name} · ${ev.goingCount} going · ${ev.interestedCount} interested`),
                ]),
                el('div', { style: 'display:flex;gap:8px;margin-top:6px;' }, [
                    el('button', {
                        type: 'button',
                        className: `btn ${ev.rsvp === 'interested' ? 'btn-primary' : 'btn-secondary'}`,
                        'aria-pressed': String(ev.rsvp === 'interested'),
                        style: 'flex:1;white-space:nowrap;font-size:13.5px;',
                        onClick: () => {
                            store.rsvpEvent(ev.id, 'interested');
                            showToast(`Updated RSVP for "${ev.title}".`);
                        },
                    }, [iconSvg('star', { size: 15 }), el('span', {}, t('interested', {}, locale))]),
                    el('button', {
                        type: 'button',
                        className: `btn ${ev.rsvp === 'going' ? 'btn-primary' : 'btn-secondary'}`,
                        'aria-pressed': String(ev.rsvp === 'going'),
                        style: 'flex:1;white-space:nowrap;font-size:13.5px;',
                        onClick: () => {
                            store.rsvpEvent(ev.id, 'going');
                            showToast(`Updated RSVP for "${ev.title}".`);
                        },
                    }, ev.rsvp === 'going' ? `${t('going', {}, locale)} ✓` : t('going', {}, locale)),
                ]),
            ]),
        ]);
    });

    const main = el('section', { className: 'view-content', 'aria-label': 'Events list' }, [
        el('h2', { className: 'section-heading' }, eventsTab === 'discover' ? t('upcomingEvents', {}, locale) : `${t('eventsTitle', {}, locale)} · ${t(eventsTab, {}, locale)}`),
        cards.length
            ? el('div', { className: 'cards-grid' }, cards)
            : el('div', { className: 'card empty-state' }, [
                el('h3', {}, 'No events in this tab yet'),
                el('p', {}, 'RSVP to events from Discover or create your own event.'),
            ]),
    ]);

    return {
        node: el('div', { className: 'two-col-layout' }, [sidebar, main]),
        cleanup: () => {
            if (typeof window !== 'undefined' && parseHash(window.location.hash).name !== 'events') {
                lastEventParam = null;
            }
        },
    };
}
