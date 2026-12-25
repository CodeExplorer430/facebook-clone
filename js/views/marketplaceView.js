/**
 * Marketplace View (#/marketplace): Browse, filter, view listing details,
 * message seller via Messenger Chat Dock, save items, and create new listings.
 */

import { store } from '../state/store.js';
import { el, avatarEl } from '../utils/dom.js';
import { iconSvg } from '../utils/icons.js';
import { openModal, closeModal, showToast } from '../components/modals.js';

let selectedCategory = 'All';
let marketSearch = '';

function openListingDetailModal(item) {
    const state = store.getState();
    const seller = state.users[item.sellerId] || state.users[state.currentUserId];
    const isSaved = state.savedItems.some((i) => i.type === 'marketplace' && i.refId === item.id);

    const body = el('div', { style: 'display:flex;flex-direction:column;gap:14px;' }, [
        el('img', {
            src: item.image,
            alt: item.title,
            style: 'width:100%;max-height:280px;object-fit:cover;border-radius:8px;',
        }),
        el('div', {}, [
            el('div', { className: 'listing-price', style: 'font-size:22px;' }, `$${item.price}`),
            el('h3', { style: 'font-size:18px;margin:4px 0;' }, item.title),
            el('p', { className: 'listing-location' }, `${item.category} · ${item.location}`),
        ]),
        el('p', { style: 'line-height:1.5;' }, item.description),
        el('div', { className: 'post-author-row' }, [
            avatarEl(seller, { size: 'sm', showOnline: true }),
            el('div', {}, [
                el('div', { style: 'font-weight:600;font-size:14px;' }, seller.name),
                el('div', { className: 'search-result-meta' }, 'Seller'),
            ]),
        ]),
        el('div', { style: 'display:flex;gap:8px;flex-wrap:wrap;' }, [
            seller.id !== state.currentUserId ? el('button', {
                type: 'button',
                className: 'btn btn-primary',
                style: 'flex:1;',
                onClick: () => {
                    store.sendMessage(seller.id, `Hi ${seller.name.split(' ')[0]}, is "${item.title}" ($${item.price}) still available?`);
                    store.openChat(seller.id);
                    closeModal();
                },
            }, [iconSvg('messenger', { size: 16, color: '#fff' }), 'Message Seller']) : null,
            el('button', {
                type: 'button',
                className: 'btn btn-secondary',
                onClick: () => {
                    const saved = store.toggleSave('marketplace', item.id);
                    showToast(saved ? 'Listing saved.' : 'Listing removed from Saved.');
                    closeModal();
                },
            }, [iconSvg('saved', { size: 16, filled: isSaved }), isSaved ? 'Saved' : 'Save']),
        ]),
    ]);

    openModal({ title: 'Marketplace Listing', body });
}

function openCreateListingModal() {
    const titleInput = el('input', { type: 'text', className: 'field-input', placeholder: 'Item title', required: true, 'aria-label': 'Item title' });
    const priceInput = el('input', { type: 'number', min: '0', className: 'field-input', placeholder: 'Price (USD)', required: true, 'aria-label': 'Price' });
    const categorySel = el('select', { className: 'field-select', 'aria-label': 'Category' }, ['Electronics', 'Home', 'Hobbies', 'Apparel'].map((c) => el('option', { value: c }, c)));
    const locationInput = el('input', { type: 'text', className: 'field-input', value: 'Manila, Philippines', 'aria-label': 'Location' });
    const descInput = el('textarea', { className: 'field-textarea', rows: '3', placeholder: 'Condition and details...', 'aria-label': 'Description' });

    const form = el('form', {
        className: 'login-form',
        onSubmit: (event) => {
            event.preventDefault();
            const res = store.createListing({
                title: titleInput.value,
                price: priceInput.value,
                category: categorySel.value,
                location: locationInput.value,
                description: descInput.value,
            });
            if (!res.ok) {
                showToast(res.error);
                return;
            }
            closeModal();
            showToast('New Marketplace listing published!');
        },
    }, [
        titleInput,
        priceInput,
        categorySel,
        locationInput,
        descInput,
        el('button', { type: 'submit', className: 'btn btn-primary btn-block' }, 'Publish Listing'),
    ]);

    openModal({ title: 'Create New Listing', body: form });
}

export function renderMarketplaceView() {
    const state = store.getState();
    const categories = ['All', 'Electronics', 'Home', 'Hobbies', 'Apparel'];
    const filtered = state.marketplace.filter((item) => {
        if (selectedCategory !== 'All' && item.category !== selectedCategory) return false;
        if (marketSearch.trim() && !item.title.toLowerCase().includes(marketSearch.trim().toLowerCase())) return false;
        return true;
    });

    const searchInput = el('input', {
        type: 'search',
        className: 'field-input',
        placeholder: 'Search Marketplace...',
        value: marketSearch,
        'aria-label': 'Search Marketplace',
        style: 'margin-bottom:10px;border-radius:999px;',
        onInput: (event) => {
            marketSearch = event.target.value;
            store.setTheme(state.theme);
        },
    });

    const sidebar = el('aside', { className: 'view-sidebar', 'aria-label': 'Marketplace filters' }, [
        el('h1', { style: 'font-size:24px;margin-bottom:12px;padding:0 8px;' }, 'Marketplace'),
        searchInput,
        el('button', {
            type: 'button',
            className: 'btn btn-primary btn-block',
            style: 'margin-bottom:14px;',
            onClick: openCreateListingModal,
        }, [iconSvg('plus', { size: 17, color: '#fff' }), 'Create new listing']),
        el('div', { className: 'side-heading' }, 'Categories'),
        ...categories.map((cat) => el('button', {
            type: 'button',
            className: `side-item${selectedCategory === cat ? ' active' : ''}`,
            onClick: () => {
                selectedCategory = cat;
                store.setTheme(state.theme);
            },
        }, [
            el('span', { className: 'side-icon-circle' }, iconSvg('marketplace', { size: 17 })),
            el('span', {}, cat),
        ])),
    ]);

    const grid = filtered.length
        ? el('div', { className: 'marketplace-grid' }, filtered.map((item) => el('button', {
            type: 'button',
            className: 'card listing-card',
            onClick: () => openListingDetailModal(item),
        }, [
            el('img', { src: item.image, alt: item.title, className: 'listing-card-img', loading: 'lazy' }),
            el('div', { className: 'listing-card-body' }, [
                el('div', { className: 'listing-price' }, `$${item.price}`),
                el('div', { className: 'listing-title' }, item.title),
                el('div', { className: 'listing-location' }, item.location),
            ]),
        ])))
        : el('div', { className: 'card empty-state' }, 'No listings match your current filter.');

    return el('div', { className: 'two-col-layout' }, [
        sidebar,
        el('div', { className: 'view-content' }, [
            el('h2', { style: 'font-size:20px;margin-bottom:14px;' }, selectedCategory === 'All' ? 'Today\'s Picks' : selectedCategory),
            grid,
        ]),
    ]);
}
