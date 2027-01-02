/**
 * Complete Marketplace View (#/marketplace and #/marketplace/:listingId):
 * Categories, Min/Max Price + Condition + Sort filters, Buying (Saved) & Selling
 * (Mark Sold/Available, Delete), Make Offer into Messenger, and Create Listing.
 */

import { store } from '../state/store.js';
import { navigateTo, parseHash } from '../router.js';
import { el, avatarEl } from '../utils/dom.js';
import { pruneUnusedMedia } from '../utils/mediaStore.js';
import { iconSvg } from '../utils/icons.js';
import { t } from '../utils/i18n.js';
import { requestViewRender } from '../utils/renderBus.js';
import { openModal, closeModal, confirmDialog, showToast } from '../components/modals.js';
import { createImageUploader } from '../components/imageUploader.js';

const MARKET_CATEGORIES = ['All', 'Electronics', 'Home', 'Hobbies', 'Apparel', 'Vehicles'];
const ITEM_CONDITIONS = ['New', 'Used - Like New', 'Used - Good', 'Used - Fair'];

let marketTab = 'browse';
let selectedCategory = 'All';
let marketSearch = '';
let minPriceFilter = '';
let maxPriceFilter = '';
let conditionFilter = 'All';
let sortMode = 'newest';
let lastOpenedListingId = null;
let lastResetGen = -1;

function syncMarketReset() {
    const gen = store.getResetGeneration();
    if (gen === lastResetGen) return;
    lastResetGen = gen;
    marketTab = 'browse';
    selectedCategory = 'All';
    marketSearch = '';
    minPriceFilter = '';
    maxPriceFilter = '';
    conditionFilter = 'All';
    sortMode = 'newest';
    lastOpenedListingId = null;
}

function openListingDetailModal(item) {
    const state = store.getState();
    const showActive = state.settings?.showActiveStatus !== false;
    const seller = state.users[item.sellerId] || state.users[state.currentUserId];
    const isOwn = item.sellerId === state.currentUserId;
    const isSaved = state.savedItems.some((i) => i.type === 'marketplace' && i.refId === item.id);
    const offerInput = el('input', {
        type: 'number',
        min: '1',
        max: '999999',
        className: 'field-input',
        value: String(Math.max(1, Math.round(item.price * 0.9))),
        'aria-label': 'Your offer amount in USD',
    });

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
            avatarEl(seller, { size: 'sm', showOnline: showActive }),
            el('div', {}, [
                el('div', { style: 'font-weight:600;font-size:14px;' }, seller.name),
                el('div', { className: 'search-result-meta' }, 'Seller'),
            ]),
        ]),
        !isOwn && !item.sold ? el('form', {
            style: 'display:flex;gap:8px;',
            onSubmit: (e) => {
                e.preventDefault();
                const offerAmt = Number(offerInput.value);
                if (!Number.isFinite(offerAmt) || offerAmt < 1 || offerAmt > 999999) {
                    showToast('Enter a valid offer between $1 and $999,999.');
                    offerInput.focus();
                    return;
                }
                const cleanAmt = Math.round(offerAmt);
                const res = store.sendMessage(seller.id, {
                    text: `Hi ${seller.name.split(' ')[0]}, would you accept $${cleanAmt} for "${item.title}"?`,
                    offer: {
                        listingId: item.id,
                        title: item.title,
                        image: item.image,
                        askPrice: item.price,
                        amount: cleanAmt,
                        sellerId: seller.id,
                    },
                });
                if (!res.ok) {
                    showToast(res.error || 'Could not send offer to this seller.');
                    return;
                }
                closeModal();
                store.openChat(seller.id);
                showToast(`Sent $${cleanAmt} offer to ${seller.name}.`);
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
                    const res = store.sendMessage(seller.id, { text: `Hi ${seller.name.split(' ')[0]}, is "${item.title}" ($${item.price}) still available?` });
                    if (!res.ok) {
                        showToast(res.error || 'Could not message this seller.');
                        return;
                    }
                    closeModal();
                    store.openChat(seller.id);
                },
            }, [iconSvg('messenger', { size: 16, color: '#fff' }), 'Message Seller']) : null,
            isOwn ? el('button', {
                type: 'button',
                className: 'btn btn-primary',
                style: 'flex:1;',
                onClick: () => {
                    const wasSold = Boolean(item.sold);
                    closeModal();
                    store.toggleListingSold(item.id);
                    showToast(wasSold ? 'Marked as Available.' : 'Marked as Sold!');
                },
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
                onClick: () => {
                    closeModal();
                    const saved = store.toggleSave('marketplace', item.id);
                    showToast(saved ? 'Listing saved.' : 'Listing removed from Saved.');
                },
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
            const priceVal = Number(priceInput.value);
            if (priceInput.value === '' || !Number.isFinite(priceVal) || priceVal < 0) {
                errorBox.textContent = 'Please enter a valid non-negative price.';
                errorBox.classList.remove('hidden');
                priceInput.focus();
                return;
            }
            const chosenCategory = categorySel.value;
            const prev = { tab: marketTab, cat: selectedCategory, q: marketSearch, min: minPriceFilter, max: maxPriceFilter, cond: conditionFilter };
            marketTab = 'browse'; selectedCategory = chosenCategory; marketSearch = ''; minPriceFilter = ''; maxPriceFilter = ''; conditionFilter = 'All';
            const res = store.createListing({
                title: titleInput.value,
                price: priceVal,
                category: chosenCategory,
                condition: conditionSel.value,
                location: locationInput.value,
                description: descInput.value,
                image: uploader.getValue(),
            });
            if (!res.ok) {
                marketTab = prev.tab; selectedCategory = prev.cat; marketSearch = prev.q; minPriceFilter = prev.min; maxPriceFilter = prev.max; conditionFilter = prev.cond;
                errorBox.textContent = res.error;
                errorBox.classList.remove('hidden');
                return;
            }
            closeModal();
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

    openModal({
        title: 'Create New Listing',
        body: form,
        onClose: () => pruneUnusedMedia(store.getState()).catch(() => {}),
    });
}

export function renderMarketplaceView(listingId = null) {
    syncMarketReset();
    const state = store.getState();
    const locale = state.locale || 'en';
    const blocked = new Set(state.blockedUserIds || []);
    const visibleMarket = state.marketplace.filter((item) => !blocked.has(item.sellerId));
    const visibleIds = new Set(visibleMarket.map((m) => m.id));
    const savedIds = new Set(
        state.savedItems.filter((i) => i.type === 'marketplace' && visibleIds.has(i.refId)).map((i) => i.refId)
    );

    if (!listingId) {
        lastOpenedListingId = null;
    } else if (listingId !== lastOpenedListingId) {
        const target = visibleMarket.find((item) => item.id === listingId);
        if (target) {
            lastOpenedListingId = listingId;
            marketTab = 'browse'; selectedCategory = 'All'; conditionFilter = 'All';
            marketSearch = ''; minPriceFilter = ''; maxPriceFilter = '';
            queueMicrotask(() => openListingDetailModal(target));
        }
    }

    const minVal = minPriceFilter !== '' && Number.isFinite(Number(minPriceFilter)) ? Number(minPriceFilter) : null;
    const maxVal = maxPriceFilter !== '' && Number.isFinite(Number(maxPriceFilter)) ? Number(maxPriceFilter) : null;

    let filtered = visibleMarket.filter((item) => {
        if (marketTab === 'buying' && !savedIds.has(item.id)) return false;
        if (marketTab === 'selling' && item.sellerId !== state.currentUserId) return false;
        if (marketTab === 'browse' && selectedCategory !== 'All' && item.category !== selectedCategory) return false;
        if (conditionFilter !== 'All' && item.condition !== conditionFilter) return false;
        if (marketSearch.trim() && !item.title.toLowerCase().includes(marketSearch.trim().toLowerCase())) return false;
        if (minVal !== null && minVal >= 0 && item.price < minVal) return false;
        if (maxVal !== null && maxVal >= 0 && item.price > maxVal) return false;
        return true;
    });

    if (sortMode === 'price_asc') filtered = [...filtered].sort((a, b) => a.price - b.price);
    else if (sortMode === 'price_desc') filtered = [...filtered].sort((a, b) => b.price - a.price);

    const sortSel = el('select', { className: 'field-select', 'data-focus-key': 'mkt-sort', style: 'width:auto;padding:6px 10px;font-size:13.5px;', 'aria-label': 'Sort listings' }, [
        el('option', { value: 'newest' }, 'Sort: Newest'),
        el('option', { value: 'price_asc' }, 'Price: Low to High'),
        el('option', { value: 'price_desc' }, 'Price: High to Low'),
    ]);
    sortSel.value = sortMode;
    sortSel.addEventListener('change', () => { sortMode = sortSel.value; requestViewRender(); });

    const condSel = el('select', { className: 'field-select', 'data-focus-key': 'mkt-condition', style: 'margin-bottom:10px;padding:7px 10px;font-size:13.5px;', 'aria-label': 'Filter by condition' }, [
        el('option', { value: 'All' }, 'Condition: All'),
        ...ITEM_CONDITIONS.map((c) => el('option', { value: c }, c)),
    ]);
    condSel.value = conditionFilter;
    condSel.addEventListener('change', () => { conditionFilter = condSel.value; requestViewRender(); });

    const sidebar = el('aside', { className: 'view-sidebar', 'aria-label': 'Marketplace filters' }, [
        el('h1', { style: 'font-size:24px;margin-bottom:12px;padding:0 8px;' }, t('marketplace', {}, locale)),
        el('input', {
            type: 'search',
            className: 'field-input',
            placeholder: t('searchMarketplace', {}, locale),
            value: marketSearch,
            'data-focus-key': 'mkt-search',
            'aria-label': 'Search Marketplace',
            style: 'margin-bottom:8px;border-radius:999px;padding:7px 12px;',
            onInput: (e) => { marketSearch = e.target.value; requestViewRender(); },
        }),
        el('div', { className: 'signup-grid', style: 'margin-bottom:8px;' }, [
            el('input', {
                type: 'number',
                min: '0',
                className: 'field-input',
                placeholder: 'Min ($)',
                value: minPriceFilter,
                'data-focus-key': 'mkt-min-price',
                'aria-label': 'Minimum price filter',
                style: 'padding:7px 10px;font-size:13.5px;',
                onInput: (e) => { minPriceFilter = e.target.value; requestViewRender(); },
            }),
            el('input', {
                type: 'number',
                min: '0',
                className: 'field-input',
                placeholder: 'Max ($)',
                value: maxPriceFilter,
                'data-focus-key': 'mkt-max-price',
                'aria-label': 'Maximum price filter',
                style: 'padding:7px 10px;font-size:13.5px;',
                onInput: (e) => { maxPriceFilter = e.target.value; requestViewRender(); },
            }),
        ]),
        condSel,
        el('button', { type: 'button', id: 'open-create-listing-btn', className: 'btn btn-primary btn-block', style: 'margin-bottom:12px;', onClick: openCreateListingModal }, [
            iconSvg('plus', { size: 17, color: '#fff' }), t('createListing', {}, locale),
        ]),
        ...[
            { id: 'browse', label: t('browseAll', {}, locale) },
            { id: 'buying', label: `${t('saved', {}, locale)} (${savedIds.size})` },
            { id: 'selling', label: t('yourListings', {}, locale) },
        ].map((tab) => el('button', {
            type: 'button',
            className: `side-item${marketTab === tab.id ? ' active' : ''}`,
            onClick: () => {
                marketTab = tab.id;
                if (listingId) navigateTo('marketplace');
                else requestViewRender();
            },
        }, [el('span', { className: 'side-icon-circle' }, iconSvg('marketplace', { size: 17 })), el('span', {}, tab.label)])),
        el('div', { className: 'divider' }),
        el('div', { className: 'side-heading' }, t('categories', {}, locale)),
        ...MARKET_CATEGORIES.map((cat) => el('button', {
            type: 'button',
            className: `side-item${marketTab === 'browse' && selectedCategory === cat ? ' active' : ''}`,
            onClick: () => {
                marketTab = 'browse';
                selectedCategory = cat;
                if (listingId) navigateTo('marketplace');
                else requestViewRender();
            },
        }, [el('span', { className: 'side-icon-circle' }, iconSvg('tag', { size: 16 })), el('span', {}, cat)])),
    ]);

    const grid = filtered.length
        ? el('div', { className: 'marketplace-grid' }, filtered.map((item) => el('button', {
            type: 'button',
            className: `card listing-card${listingId === item.id ? ' highlight-card' : ''}`,
            onClick: () => openListingDetailModal(item),
        }, [
            el('img', { src: item.image, alt: item.title, className: 'listing-card-img', loading: 'lazy', decoding: 'async' }),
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

    const heading = marketTab === 'buying' ? t('savedItems', {}, locale) : marketTab === 'selling' ? t('yourListings', {}, locale) : (selectedCategory === 'All' ? t('todaysPicks', {}, locale) : selectedCategory);

    return {
        node: el('div', { className: 'two-col-layout' }, [
            sidebar,
            el('div', { className: 'view-content' }, [
                el('div', { style: 'display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:14px;flex-wrap:wrap;' }, [
                    el('h2', { style: 'font-size:20px;' }, heading),
                    sortSel,
                ]),
                grid,
            ]),
        ]),
        cleanup: () => {
            if (typeof window !== 'undefined' && parseHash(window.location.hash).name !== 'marketplace') {
                lastOpenedListingId = null;
            }
        },
    };
}
