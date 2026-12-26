/**
 * Complete Marketplace View (#/marketplace):
 * 5 Categories, Price Range + Condition + Sort filters, Buying (Saved) & Selling
 * (Mark Sold/Available, Delete), Make Offer into Messenger, and Create Listing with native photo upload.
 */

import { store } from '../state/store.js';
import { el, avatarEl } from '../utils/dom.js';
import { iconSvg } from '../utils/icons.js';
import { openModal, closeModal, confirmDialog, showToast } from '../components/modals.js';
import { createImageUploader } from '../components/imageUploader.js';

const MARKET_CATEGORIES = ['All', 'Electronics', 'Home', 'Hobbies', 'Apparel', 'Vehicles'];
const ITEM_CONDITIONS = ['New', 'Used - Like New', 'Used - Good', 'Used - Fair'];

let marketTab = 'browse';
let selectedCategory = 'All';
let marketSearch = '';
let maxPriceFilter = '';
let sortMode = 'newest';

function openListingDetailModal(item) {
    const state = store.getState();
    const seller = state.users[item.sellerId] || state.users[state.currentUserId];
    const isOwn = item.sellerId === state.currentUserId;
    const isSaved = state.savedItems.some((i) => i.type === 'marketplace' && i.refId === item.id);
    const offerInput = el('input', { type: 'number', min: '1', className: 'field-input', value: String(Math.max(1, Math.round(item.price * 0.9))), 'aria-label': 'Your offer amount in USD' });

    const body = el('div', { style: 'display:flex;flex-direction:column;gap:14px;' }, [
        el('img', { src: item.image, alt: item.title, style: 'width:100%;max-height:280px;object-fit:cover;border-radius:8px;' }),
        el('div', {}, [
            el('div', { className: 'listing-price', style: 'font-size:22px;' }, [
                `$${item.price}`,
                item.sold ? el('span', { className: 'sold-tag' }, 'SOLD') : null,
            ]),
            el('h3', { style: 'font-size:18px;margin:4px 0;' }, item.title),
            el('p', { className: 'listing-location' }, `${item.category} · ${item.location}`),
            item.condition ? el('span', { className: 'listing-condition-badge' }, item.condition) : null,
        ]),
        el('p', { style: 'line-height:1.5;' }, item.description),
        el('div', { className: 'post-author-row' }, [
            avatarEl(seller, { size: 'sm', showOnline: true }),
            el('div', {}, [
                el('div', { style: 'font-weight:600;font-size:14px;' }, seller.name),
                el('div', { className: 'search-result-meta' }, 'Seller'),
            ]),
        ]),
        !isOwn && !item.sold ? el('form', {
            style: 'display:flex;gap:8px;',
            onSubmit: (e) => {
                e.preventDefault();
                store.sendMessage(seller.id, { text: `Hi ${seller.name.split(' ')[0]}, would you accept $${offerInput.value} for "${item.title}"?` });
                store.openChat(seller.id);
                closeModal();
                showToast(`Sent $${offerInput.value} offer to ${seller.name}.`);
            },
        }, [
            offerInput,
            el('button', { type: 'submit', className: 'btn btn-secondary' }, 'Make Offer'),
        ]) : null,
        el('div', { style: 'display:flex;gap:8px;flex-wrap:wrap;' }, [
            !isOwn ? el('button', {
                type: 'button',
                className: 'btn btn-primary',
                style: 'flex:1;',
                onClick: () => {
                    store.sendMessage(seller.id, { text: `Hi ${seller.name.split(' ')[0]}, is "${item.title}" ($${item.price}) still available?` });
                    store.openChat(seller.id);
                    closeModal();
                },
            }, [iconSvg('messenger', { size: 16, color: '#fff' }), 'Message Seller']) : null,
            isOwn ? el('button', {
                type: 'button',
                className: 'btn btn-primary',
                style: 'flex:1;',
                onClick: () => { store.toggleListingSold(item.id); closeModal(); showToast(item.sold ? 'Marked as Available.' : 'Marked as Sold!'); },
            }, item.sold ? 'Mark as Available' : 'Mark as Sold') : null,
            isOwn ? el('button', {
                type: 'button',
                className: 'btn btn-danger',
                onClick: () => confirmDialog({
                    title: 'Delete Listing?',
                    message: `Permanently delete "${item.title}" from Marketplace?`,
                    confirmLabel: 'Delete',
                    danger: true,
                    onConfirm: () => { store.deleteListing(item.id); showToast('Listing deleted.'); },
                }),
            }, 'Delete') : null,
            el('button', {
                type: 'button',
                className: 'btn btn-secondary',
                onClick: () => { const saved = store.toggleSave('marketplace', item.id); showToast(saved ? 'Listing saved.' : 'Listing removed from Saved.'); closeModal(); },
            }, [iconSvg('saved', { size: 16, filled: isSaved }), isSaved ? 'Saved' : 'Save']),
        ]),
    ]);

    openModal({ title: 'Marketplace Listing', body });
}

export function openCreateListingModal() {
    const defaultCategory = selectedCategory !== 'All' ? selectedCategory : 'Electronics';
    const errorBox = el('div', { className: 'login-error-box hidden', role: 'alert' });
    const uploader = createImageUploader({ label: 'Add Listing Photo', subtitle: 'Upload a photo from your device or drag and drop', inputId: 'listing-photo-file-input' });

    const titleInput = el('input', { id: 'listing-title-input', type: 'text', className: 'field-input', placeholder: 'e.g., Vintage Denim Jacket (Size M)', required: true });
    const priceInput = el('input', { id: 'listing-price-input', type: 'number', min: '0', step: '1', className: 'field-input', placeholder: '45', required: true });
    const categorySel = el('select', { id: 'listing-category-select', className: 'field-select' }, MARKET_CATEGORIES.filter((c) => c !== 'All').map((c) => el('option', { value: c }, c)));
    categorySel.value = defaultCategory;
    const conditionSel = el('select', { id: 'listing-condition-select', className: 'field-select' }, ITEM_CONDITIONS.map((c) => el('option', { value: c }, c)));
    const locationInput = el('input', { id: 'listing-location-input', type: 'text', className: 'field-input', value: 'Makati, Metro Manila' });
    const descInput = el('textarea', { id: 'listing-desc-input', className: 'field-textarea', rows: '3', placeholder: 'Describe condition, sizing, meetup or shipping details...' });

    const form = el('form', {
        className: 'login-form',
        novalidate: true,
        onSubmit: (event) => {
            event.preventDefault();
            errorBox.classList.add('hidden');
            if (!titleInput.value.trim()) { errorBox.textContent = 'Please enter a title for your listing.'; errorBox.classList.remove('hidden'); titleInput.focus(); return; }
            if (priceInput.value === '' || Number(priceInput.value) < 0) { errorBox.textContent = 'Please enter a valid non-negative price.'; errorBox.classList.remove('hidden'); priceInput.focus(); return; }
            const chosenCategory = categorySel.value;
            const res = store.createListing({
                title: titleInput.value,
                price: priceInput.value,
                category: chosenCategory,
                condition: conditionSel.value,
                location: locationInput.value,
                description: descInput.value,
                image: uploader.getValue(),
            });
            if (!res.ok) { errorBox.textContent = res.error; errorBox.classList.remove('hidden'); return; }
            marketTab = 'browse';
            selectedCategory = chosenCategory;
            closeModal();
            store.setTheme(store.getState().theme);
            showToast(`Published "${titleInput.value.trim()}" in ${chosenCategory}.`);
        },
    }, [
        errorBox,
        uploader.node,
        el('div', {}, [el('label', { for: 'listing-title-input', className: 'field-label' }, 'Title'), titleInput]),
        el('div', { className: 'signup-grid' }, [
            el('div', {}, [el('label', { for: 'listing-price-input', className: 'field-label' }, 'Price (USD)'), priceInput]),
            el('div', {}, [el('label', { for: 'listing-category-select', className: 'field-label' }, 'Category'), categorySel]),
        ]),
        el('div', { className: 'signup-grid' }, [
            el('div', {}, [el('label', { for: 'listing-condition-select', className: 'field-label' }, 'Condition'), conditionSel]),
            el('div', {}, [el('label', { for: 'listing-location-input', className: 'field-label' }, 'Location'), locationInput]),
        ]),
        el('div', {}, [el('label', { for: 'listing-desc-input', className: 'field-label' }, 'Description'), descInput]),
        el('button', { type: 'submit', className: 'btn btn-primary btn-block' }, 'Publish Listing'),
    ]);

    openModal({ title: 'Create New Listing', body: form });
}

export function renderMarketplaceView() {
    const state = store.getState();
    const savedIds = new Set(state.savedItems.filter((i) => i.type === 'marketplace').map((i) => i.refId));

    let filtered = state.marketplace.filter((item) => {
        if (marketTab === 'buying') return savedIds.has(item.id);
        if (marketTab === 'selling') return item.sellerId === state.currentUserId;
        if (selectedCategory !== 'All' && item.category !== selectedCategory) return false;
        if (marketSearch.trim() && !item.title.toLowerCase().includes(marketSearch.trim().toLowerCase())) return false;
        if (maxPriceFilter !== '' && Number(maxPriceFilter) > 0 && item.price > Number(maxPriceFilter)) return false;
        return true;
    });

    if (sortMode === 'price_asc') filtered = [...filtered].sort((a, b) => a.price - b.price);
    else if (sortMode === 'price_desc') filtered = [...filtered].sort((a, b) => b.price - a.price);

    const sortSel = el('select', { className: 'field-select', style: 'width:auto;padding:6px 10px;font-size:13.5px;', 'aria-label': 'Sort listings' }, [
        el('option', { value: 'newest' }, 'Sort: Newest'),
        el('option', { value: 'price_asc' }, 'Price: Low to High'),
        el('option', { value: 'price_desc' }, 'Price: High to Low'),
    ]);
    sortSel.value = sortMode;
    sortSel.addEventListener('change', () => { sortMode = sortSel.value; store.setTheme(state.theme); });

    const sidebar = el('aside', { className: 'view-sidebar', 'aria-label': 'Marketplace filters' }, [
        el('h1', { style: 'font-size:24px;margin-bottom:12px;padding:0 8px;' }, 'Marketplace'),
        el('input', {
            type: 'search',
            className: 'field-input',
            placeholder: 'Search Marketplace...',
            value: marketSearch,
            'aria-label': 'Search Marketplace',
            style: 'margin-bottom:8px;border-radius:999px;padding:7px 12px;',
            onInput: (e) => { marketSearch = e.target.value; store.setTheme(state.theme); },
        }),
        el('input', {
            type: 'number',
            min: '0',
            className: 'field-input',
            placeholder: 'Max price ($)',
            value: maxPriceFilter,
            'aria-label': 'Maximum price filter',
            style: 'margin-bottom:10px;padding:7px 12px;font-size:13.5px;',
            onInput: (e) => { maxPriceFilter = e.target.value; store.setTheme(state.theme); },
        }),
        el('button', { type: 'button', id: 'open-create-listing-btn', className: 'btn btn-primary btn-block', style: 'margin-bottom:12px;', onClick: openCreateListingModal }, [
            iconSvg('plus', { size: 17, color: '#fff' }), 'Create new listing',
        ]),
        ...[
            { id: 'browse', label: 'Browse all' },
            { id: 'buying', label: `Buying / Saved (${savedIds.size})` },
            { id: 'selling', label: 'Your Listings (Selling)' },
        ].map((tab) => el('button', {
            type: 'button',
            className: `side-item${marketTab === tab.id ? ' active' : ''}`,
            onClick: () => { marketTab = tab.id; store.setTheme(state.theme); },
        }, [el('span', { className: 'side-icon-circle' }, iconSvg('marketplace', { size: 17 })), el('span', {}, tab.label)])),
        el('div', { className: 'divider' }),
        el('div', { className: 'side-heading' }, 'Categories'),
        ...MARKET_CATEGORIES.map((cat) => el('button', {
            type: 'button',
            className: `side-item${marketTab === 'browse' && selectedCategory === cat ? ' active' : ''}`,
            onClick: () => { marketTab = 'browse'; selectedCategory = cat; store.setTheme(state.theme); },
        }, [el('span', { className: 'side-icon-circle' }, iconSvg('tag', { size: 16 })), el('span', {}, cat)])),
    ]);

    const grid = filtered.length
        ? el('div', { className: 'marketplace-grid' }, filtered.map((item) => el('button', {
            type: 'button',
            className: 'card listing-card',
            onClick: () => openListingDetailModal(item),
        }, [
            el('img', { src: item.image, alt: item.title, className: 'listing-card-img', loading: 'lazy' }),
            el('div', { className: 'listing-card-body' }, [
                el('div', { className: 'listing-price' }, [`$${item.price}`, item.sold ? el('span', { className: 'sold-tag' }, 'SOLD') : null]),
                el('div', { className: 'listing-title' }, item.title),
                el('div', { className: 'listing-location' }, item.location),
                item.condition ? el('span', { className: 'listing-condition-badge' }, item.condition) : null,
            ]),
        ])))
        : el('div', { className: 'card empty-state' }, marketTab === 'selling'
            ? 'You haven\'t published any listings yet. Click "Create new listing" to list an item!'
            : 'No listings match your current filter.');

    const heading = marketTab === 'buying' ? 'Saved Listings' : marketTab === 'selling' ? 'Your Listings' : (selectedCategory === 'All' ? 'Today\'s Picks' : selectedCategory);

    return el('div', { className: 'two-col-layout' }, [
        sidebar,
        el('div', { className: 'view-content' }, [
            el('div', { style: 'display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:14px;flex-wrap:wrap;' }, [
                el('h2', { style: 'font-size:20px;' }, heading),
                sortSel,
            ]),
            grid,
        ]),
    ]);
}
