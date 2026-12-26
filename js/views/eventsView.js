/**
 * Facebook Events View (#/events): Discover, Going, Interested, Hosting filters,
 * Going/Interested RSVP toggles, and Create Event modal with native cover upload.
 */

import { store } from '../state/store.js';
import { el, avatarEl } from '../utils/dom.js';
import { iconSvg } from '../utils/icons.js';
import { openModal, closeModal, showToast } from '../components/modals.js';
import { createImageUploader } from '../components/imageUploader.js';

let eventsTab = 'discover';

export function openCreateEventModal() {
    const titleInput = el('input', { type: 'text', className: 'field-input', placeholder: 'Event name', required: true, 'aria-label': 'Event name' });
    const dateInput = el('input', { type: 'text', className: 'field-input', value: 'Sat, Jan 17 · 10:00 AM', placeholder: 'Date & time', 'aria-label': 'Event date and time' });
    const locInput = el('input', { type: 'text', className: 'field-input', value: 'Makati, Metro Manila', placeholder: 'Location', 'aria-label': 'Event location' });
    const descInput = el('textarea', { className: 'field-textarea', rows: '3', placeholder: 'Describe your event...', 'aria-label': 'Event description' });
    const uploader = createImageUploader({ label: 'Upload Event Cover', subtitle: 'Optional banner photo', inputId: 'event-cover-upload' });
    const errBox = el('div', { className: 'login-error-box hidden', role: 'alert' });

    const form = el('form', {
        className: 'login-form',
        onSubmit: (event) => {
            event.preventDefault();
            const res = store.createEvent({
                title: titleInput.value,
                dateLabel: dateInput.value,
                location: locInput.value,
                description: descInput.value,
                cover: uploader.getValue(),
            });
            if (!res.ok) {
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
        titleInput,
        el('div', { className: 'signup-grid' }, [dateInput, locInput]),
        descInput,
        el('button', { type: 'submit', className: 'btn btn-primary btn-block' }, 'Create Event'),
    ]);

    openModal({ title: 'Create Event', body: form });
}

export function renderEventsView() {
    const state = store.getState();
    const events = state.events || [];

    const filtered = events.filter((ev) => {
        if (eventsTab === 'going') return ev.rsvp === 'going';
        if (eventsTab === 'interested') return ev.rsvp === 'interested';
        if (eventsTab === 'hosting') return ev.hostId === state.currentUserId;
        return true;
    });

    const sidebar = el('aside', { className: 'view-sidebar', 'aria-label': 'Events navigation' }, [
        el('h1', { style: 'font-size:24px;margin-bottom:12px;padding:0 8px;' }, 'Events'),
        el('button', {
            type: 'button',
            className: 'btn btn-primary btn-block',
            style: 'margin-bottom:12px;',
            onClick: () => openCreateEventModal(),
        }, '+ Create new event'),
        ...[
            { id: 'discover', label: 'Discover' },
            { id: 'going', label: `Going (${events.filter((e) => e.rsvp === 'going').length})` },
            { id: 'interested', label: `Interested (${events.filter((e) => e.rsvp === 'interested').length})` },
            { id: 'hosting', label: `Hosting (${events.filter((e) => e.hostId === state.currentUserId).length})` },
        ].map((tab) => el('button', {
            type: 'button',
            className: `side-item${eventsTab === tab.id ? ' active' : ''}`,
            onClick: () => {
                eventsTab = tab.id;
                store.setTheme(state.theme);
            },
        }, [
            el('span', { className: 'side-icon-circle' }, iconSvg('calendar', { size: 18 })),
            el('span', {}, tab.label),
        ])),
    ]);

    const cards = filtered.map((ev) => {
        const host = state.users[ev.hostId] || state.users[state.currentUserId];
        const goingTotal = ev.goingCount + (ev.rsvp === 'going' ? 1 : 0);
        const interestedTotal = ev.interestedCount + (ev.rsvp === 'interested' ? 1 : 0);

        return el('article', { className: 'card event-card', 'data-event-id': ev.id }, [
            el('img', { src: ev.cover, alt: ev.title, className: 'event-cover', loading: 'lazy', decoding: 'async' }),
            el('div', { style: 'padding:14px;display:flex;flex-direction:column;gap:8px;flex:1;' }, [
                el('div', { className: 'event-date-tag' }, ev.dateLabel),
                el('h3', { style: 'font-size:17px;' }, ev.title),
                el('div', { style: 'font-size:13.5px;color:var(--text-secondary);' }, ev.location),
                el('p', { style: 'font-size:13.5px;line-height:1.45;color:var(--text-secondary);' }, ev.description),
                el('div', { className: 'post-author-row', style: 'margin-top:auto;padding-top:6px;' }, [
                    avatarEl(host, { size: 'sm' }),
                    el('div', { style: 'font-size:12.5px;color:var(--text-secondary);' }, `Hosted by ${host.name} · ${goingTotal} going · ${interestedTotal} interested`),
                ]),
                el('div', { style: 'display:flex;gap:8px;margin-top:6px;' }, [
                    el('button', {
                        type: 'button',
                        className: `btn ${ev.rsvp === 'interested' ? 'btn-primary' : 'btn-secondary'}`,
                        style: 'flex:1;white-space:nowrap;font-size:13.5px;',
                        onClick: () => {
                            store.rsvpEvent(ev.id, 'interested');
                            showToast(`Updated RSVP for "${ev.title}".`);
                        },
                    }, [iconSvg('star', { size: 15 }), el('span', {}, 'Interested')]),
                    el('button', {
                        type: 'button',
                        className: `btn ${ev.rsvp === 'going' ? 'btn-primary' : 'btn-secondary'}`,
                        style: 'flex:1;white-space:nowrap;font-size:13.5px;',
                        onClick: () => {
                            store.rsvpEvent(ev.id, 'going');
                            showToast(`Updated RSVP for "${ev.title}".`);
                        },
                    }, ev.rsvp === 'going' ? 'Going ✓' : 'Going'),
                ]),
            ]),
        ]);
    });

    const main = el('section', { className: 'view-content', 'aria-label': 'Events list' }, [
        el('h2', { className: 'section-heading' }, eventsTab === 'discover' ? 'Upcoming Events Near You' : `Events · ${eventsTab[0].toUpperCase()}${eventsTab.slice(1)}`),
        cards.length
            ? el('div', { className: 'cards-grid' }, cards)
            : el('div', { className: 'card empty-state' }, [
                el('h3', {}, 'No events in this tab yet'),
                el('p', {}, 'RSVP to events from Discover or create your own event.'),
            ]),
    ]);

    return el('div', { className: 'two-col-layout' }, [sidebar, main]);
}
