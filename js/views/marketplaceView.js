/**
 * Marketplace View (#/marketplace): Browse 5 categories, search, view details,
 * message seller via Messenger Chat Dock, save items, and create listings with native photo upload.
 */

import { store } from '../state/store.js';
import { el, avatarEl } from '../utils/dom.js';
import { iconSvg } from '../utils/icons.js';
import { openModal, closeModal, showToast } from '../components/modals.js';
import { createImageUploader } from '../components/imageUploader.js';

const MARKET_CATEGORIES = ['All', 'Electronics', 'Home', 'Hobbies', 'Apparel', 'Vehicles'];
const ITEM_CONDITIONS = ['New', 'Used - Like New', 'Used - Good', 'Used - Fair'];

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
    const defaultCategory = selectedCategory !== 'All' ? selectedCategory : 'Electronics';
    const errorBox = el('div', { className: 'login-error-box hidden', role: 'alert' });

    const uploader = createImageUploader({
        label: 'Add Listing Photo',
        subtitle: 'Upload a photo from your device or drag and drop',
        inputId: 'listing-photo-file-input',
    });

    const titleInput = el('input', {
        id: 'listing-title-input',
        type: 'text',
        className: 'field-input',
        placeholder: 'e.g., Vintage Denim Jacket (Size M)',
        required: true,
    });
    const priceInput = el('input', {
        id: 'listing-price-input',
        type: 'number',
        min: '0',
        step: '1',
        className: 'field-input',
        placeholder: '45',
        required: true,
    });
    const categorySel = el('select', { id: 'listing-category-select', className: 'field-select' },
        MARKET_CATEGORIES.filter((c) => c !== 'All').map((c) => el('option', { value: c }, c))
    );
    categorySel.value = defaultCategory;

    const conditionSel = el('select', { id: 'listing-condition-select', className: 'field-select' },
        ITEM_CONDITIONS.map((c) => el('option', { value: c }, c))
    );

    const locationInput = el('input', {
        id: 'listing-location-input',
        type: 'text',
        className: 'field-input',
        value: 'Makati, Metro Manila',
    });
    const descInput = el('textarea', {
        id: 'listing-desc-input',
        className: 'field-textarea',
        rows: '3',
        placeholder: 'Describe condition, sizing, meetup or shipping details...',
    });

    const form = el('form', {
        className: 'login-form',
        novalidate: true,
        onSubmit: (event) => {
            event.preventDefault();
            errorBox.classList.add('hidden');
            if (!titleInput.value.trim()) {
                errorBox.textContent = 'Please enter a title for your listing.';
                errorBox.classList.remove('hidden');
                titleInput.focus();
                return;
            }
            if (priceInput.value === '' || Number(priceInput.value) < 0) {
                errorBox.textContent = 'Please enter a valid non-negative price.';
                errorBox.classList.remove('hidden');
                priceInput.focus();
                return;
            }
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
            if (!res.ok) {
                errorBox.textContent = res.error;
                errorBox.classList.remove('hidden');
                return;
            }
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
            id: 'open-create-listing-btn',
            className: 'btn btn-primary btn-block',
            style: 'margin-bottom:14px;',
            onClick: openCreateListingModal,
        }, [iconSvg('plus', { size: 17, color: '#fff' }), 'Create new listing']),
        el('div', { className: 'side-heading' }, 'Categories'),
        ...MARKET_CATEGORIES.map((cat) => el('button', {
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
                item.condition ? el('span', { className: 'listing-condition-badge' }, item.condition) : null,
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
