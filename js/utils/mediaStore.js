/**
 * Zero-dependency IndexedDB client media store for uploaded images & voice recordings.
 * Offloads large binary Blobs out of localStorage (~5 MB cap) using safe `idb://<key>` refs,
 * caches Blob ObjectURLs in memory for synchronous DOM rendering, and supports portable
 * base64 hydration/offload for JSON backup Export/Import.
 */

const DB_NAME = 'fb_clone_media_v1';
const STORE_NAME = 'blobs';
export const IDB_REF_PREFIX = 'idb://';
const SAFE_IDB_KEY_RE = /^idb:\/\/[a-z0-9_-]{8,64}$/i;

const objectUrlCache = new Map();
const pendingHydrations = new Map();
const protectedRefs = new Set();
let dbPromise = null;
let clearGen = 0;
let mediaMutationGen = 0;

export function releaseProtectedMediaRefs(refs) {
    let removed = false;
    for (const ref of refs || []) {
        if (protectedRefs.delete(ref)) removed = true;
    }
    if (removed) mediaMutationGen += 1;
}

export function isIdbMediaRef(url) {
    return typeof url === 'string' && SAFE_IDB_KEY_RE.test(url.trim());
}

function hasIndexedDb() {
    return typeof indexedDB !== 'undefined' && typeof Blob !== 'undefined' && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function';
}

function openDb() {
    if (!hasIndexedDb()) return Promise.resolve(null);
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve) => {
        try {
            const req = indexedDB.open(DB_NAME, 1);
            req.onupgradeneeded = () => {
                const db = req.result;
                if (!db.objectStoreNames.contains(STORE_NAME)) {
                    db.createObjectStore(STORE_NAME);
                }
            };
            req.onsuccess = () => {
                const db = req.result;
                db.onclose = () => { dbPromise = null; };
                db.onversionchange = () => { db.close(); dbPromise = null; };
                resolve(db);
            };
            req.onerror = () => { dbPromise = null; resolve(null); };
            req.onblocked = () => { dbPromise = null; resolve(null); };
        } catch {
            dbPromise = null;
            resolve(null);
        }
    });
    return dbPromise;
}

export function dataUrlToBlob(dataUrl) {
    const str = String(dataUrl || '');
    const comma = str.indexOf(',');
    if (comma < 0) return null;
    const header = str.slice(0, comma);
    const mimeMatch = /^data:([^;,]+)(?:;[^,]*)?;base64$/i.exec(header);
    if (!mimeMatch) return null;
    try {
        const bin = atob(str.slice(comma + 1));
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
        return new Blob([bytes], { type: mimeMatch[1] });
    } catch {
        return null;
    }
}

export function blobToDataUrl(blob) {
    return new Promise((resolve) => {
        if (!blob) { resolve(''); return; }
        const reader = new FileReader();
        reader.onerror = () => resolve('');
        reader.onload = () => resolve(String(reader.result || ''));
        reader.readAsDataURL(blob);
    });
}

function makeMediaKey(prefix = 'media') {
    const rand = Math.random().toString(36).slice(2, 10);
    return `${IDB_REF_PREFIX}${prefix}-${Date.now().toString(36)}-${rand}`;
}

export async function storeMediaBlob(blob, prefix = 'img') {
    if (!blob) return '';
    mediaMutationGen += 1;
    const gen = clearGen;
    const db = await openDb();
    if (!db) {
        return blobToDataUrl(blob);
    }
    const ref = makeMediaKey(prefix);
    const ok = await new Promise((resolve) => {
        try {
            const tx = db.transaction(STORE_NAME, 'readwrite');
            tx.objectStore(STORE_NAME).put(blob, ref);
            tx.oncomplete = () => resolve(true);
            tx.onerror = () => resolve(false);
            tx.onabort = () => resolve(false);
        } catch {
            resolve(false);
        }
    });
    if (!ok) return blobToDataUrl(blob);
    if (gen !== clearGen) {
        deleteMediaRef(ref).catch(() => {});
        return '';
    }
    const objUrl = URL.createObjectURL(blob);
    objectUrlCache.set(ref, objUrl);
    return ref;
}

export async function storeDataUrlAsMedia(dataUrl, prefix = 'img') {
    if (!dataUrl || typeof dataUrl !== 'string') return '';
    if (!dataUrl.startsWith('data:')) return dataUrl;
    if (!hasIndexedDb()) return dataUrl;
    const blob = dataUrlToBlob(dataUrl);
    if (!blob) return dataUrl;
    return storeMediaBlob(blob, prefix);
}

export async function getMediaBlob(ref) {
    if (!isIdbMediaRef(ref)) return null;
    const key = ref.trim();
    const db = await openDb();
    if (!db) return null;
    return new Promise((resolve) => {
        try {
            const tx = db.transaction(STORE_NAME, 'readonly');
            const req = tx.objectStore(STORE_NAME).get(key);
            req.onsuccess = () => resolve(req.result || null);
            req.onerror = () => resolve(null);
        } catch {
            resolve(null);
        }
    });
}

export function resolveMediaUrl(ref) {
    if (typeof ref !== 'string') return '';
    if (!isIdbMediaRef(ref)) return ref;
    return objectUrlCache.get(ref.trim()) || '';
}

export async function hydrateMediaRef(ref) {
    if (!isIdbMediaRef(ref)) return ref || '';
    const key = ref.trim();
    if (objectUrlCache.has(key)) return objectUrlCache.get(key);
    if (pendingHydrations.has(key)) return pendingHydrations.get(key);
    const gen = clearGen;
    const task = (async () => {
        const blob = await getMediaBlob(key);
        if (!blob || gen !== clearGen) return '';
        if (objectUrlCache.has(key)) return objectUrlCache.get(key);
        const url = URL.createObjectURL(blob);
        objectUrlCache.set(key, url);
        return url;
    })().finally(() => {
        if (pendingHydrations.get(key) === task) pendingHydrations.delete(key);
    });
    pendingHydrations.set(key, task);
    return task;
}

export function collectMediaRefs(state) {
    const refs = new Set();
    const visit = (val) => {
        if (isIdbMediaRef(val)) refs.add(val.trim());
    };
    for (const u of Object.values(state?.users || {})) { visit(u?.avatar); visit(u?.cover); }
    for (const p of state?.posts || []) {
        visit(p?.image);
        for (const img of p?.images || []) visit(img);
    }
    for (const st of state?.stories || []) {
        for (const sl of st?.slides || []) visit(sl?.image);
    }
    for (const th of Object.values(state?.threads || {})) {
        for (const m of th?.messages || []) {
            visit(m?.image);
            visit(m?.voice?.audioUrl);
            visit(m?.offer?.image);
        }
    }
    for (const m of state?.marketplace || []) visit(m?.image);
    for (const g of state?.groups || []) visit(g?.avatar);
    for (const v of state?.videos || []) visit(v?.thumbnail);
    for (const gs of state?.gamingStreams || []) visit(gs?.thumbnail);
    for (const e of state?.events || []) visit(e?.cover);
    for (const mem of state?.memories || []) visit(mem?.image);
    for (const pg of state?.pages || []) visit(pg?.avatar);
    for (const sp of state?.sponsored || []) visit(sp?.image);
    return refs;
}

export async function preloadMediaCache(state) {
    if (!hasIndexedDb()) return;
    const refs = collectMediaRefs(state);
    await Promise.all(Array.from(refs).map((ref) => hydrateMediaRef(ref)));
}

export async function pruneUnusedMedia(state) {
    const startMut = mediaMutationGen;
    const keep = collectMediaRefs(state);
    const db = await openDb();
    if (!db || mediaMutationGen !== startMut) return;
    const allKeys = await new Promise((resolve) => {
        try {
            const tx = db.transaction(STORE_NAME, 'readonly');
            const req = tx.objectStore(STORE_NAME).getAllKeys();
            req.onsuccess = () => resolve(req.result || []);
            req.onerror = () => resolve([]);
        } catch {
            resolve([]);
        }
    });
    if (mediaMutationGen !== startMut) return;
    const stale = allKeys.filter((k) => !keep.has(k) && !protectedRefs.has(k));
    if (!stale.length) return;
    await new Promise((resolve) => {
        try {
            const tx = db.transaction(STORE_NAME, 'readwrite');
            const st = tx.objectStore(STORE_NAME);
            for (const key of stale) {
                st.delete(key);
                const cached = objectUrlCache.get(key);
                if (cached) {
                    URL.revokeObjectURL(cached);
                    objectUrlCache.delete(key);
                }
            }
            tx.oncomplete = () => resolve();
            tx.onerror = () => resolve();
            tx.onabort = () => resolve();
        } catch {
            resolve();
        }
    });
}

export async function deleteMediaRef(ref) {
    if (!isIdbMediaRef(ref)) return;
    const key = ref.trim();
    const cached = objectUrlCache.get(key);
    if (cached) {
        try { URL.revokeObjectURL(cached); } catch {}
        objectUrlCache.delete(key);
    }
    const db = await openDb();
    if (!db) return;
    await new Promise((resolve) => {
        try {
            const tx = db.transaction(STORE_NAME, 'readwrite');
            tx.objectStore(STORE_NAME).delete(key);
            tx.oncomplete = () => resolve();
            tx.onerror = () => resolve();
            tx.onabort = () => resolve();
        } catch {
            resolve();
        }
    });
}

export function pruneMemoryCache(state) {
    const keep = collectMediaRefs(state);
    for (const [key, url] of Array.from(objectUrlCache.entries())) {
        if (!keep.has(key) && !protectedRefs.has(key)) {
            try { URL.revokeObjectURL(url); } catch {}
            objectUrlCache.delete(key);
        }
    }
}

export async function clearAllMedia() {
    clearGen += 1;
    mediaMutationGen += 1;
    pendingHydrations.clear();
    protectedRefs.clear();
    for (const url of objectUrlCache.values()) {
        try { URL.revokeObjectURL(url); } catch {}
    }
    objectUrlCache.clear();
    const db = await openDb();
    if (!db) return;
    await new Promise((resolve) => {
        try {
            const tx = db.transaction(STORE_NAME, 'readwrite');
            tx.objectStore(STORE_NAME).clear();
            tx.oncomplete = () => resolve();
            tx.onerror = () => resolve();
            tx.onabort = () => resolve();
        } catch {
            resolve();
        }
    });
}

async function transformMediaFields(clone, transformer) {
    for (const u of Object.values(clone.users || {})) {
        if (!u || typeof u !== 'object') continue;
        if (u.avatar) u.avatar = await transformer(u.avatar, 'avatar');
        if (u.cover) u.cover = await transformer(u.cover, 'cover');
    }
    for (const p of clone.posts || []) {
        if (!p || typeof p !== 'object') continue;
        if (p.image) p.image = await transformer(p.image, 'post');
        if (Array.isArray(p.images)) {
            for (let i = 0; i < p.images.length; i += 1) {
                p.images[i] = await transformer(p.images[i], 'post');
            }
        }
    }
    for (const st of clone.stories || []) {
        for (const sl of st?.slides || []) {
            if (sl?.image) sl.image = await transformer(sl.image, 'story');
        }
    }
    for (const th of Object.values(clone.threads || {})) {
        for (const m of th?.messages || []) {
            if (m?.image) m.image = await transformer(m.image, 'msg');
            if (m?.voice?.audioUrl) m.voice.audioUrl = await transformer(m.voice.audioUrl, 'voice');
            if (m?.offer?.image) m.offer.image = await transformer(m.offer.image, 'mkt');
        }
    }
    for (const m of clone.marketplace || []) {
        if (m?.image) m.image = await transformer(m.image, 'mkt');
    }
    for (const g of clone.groups || []) {
        if (g?.avatar) g.avatar = await transformer(g.avatar, 'grp');
    }
    for (const v of clone.videos || []) {
        if (v?.thumbnail) v.thumbnail = await transformer(v.thumbnail, 'vid');
    }
    for (const gs of clone.gamingStreams || []) {
        if (gs?.thumbnail) gs.thumbnail = await transformer(gs.thumbnail, 'game');
    }
    for (const e of clone.events || []) {
        if (e?.cover) e.cover = await transformer(e.cover, 'ev');
    }
    for (const mem of clone.memories || []) {
        if (mem?.image) mem.image = await transformer(mem.image, 'mem');
    }
    for (const pg of clone.pages || []) {
        if (pg?.avatar) pg.avatar = await transformer(pg.avatar, 'pg');
    }
    for (const sp of clone.sponsored || []) {
        if (sp?.image) sp.image = await transformer(sp.image, 'ad');
    }
    return clone;
}

export async function exportHydrateMedia(stateClone) {
    return transformMediaFields(stateClone, async (val) => {
        if (!isIdbMediaRef(val)) return val;
        const blob = await getMediaBlob(val);
        return blob ? await blobToDataUrl(blob) : '';
    });
}

const SAFE_IMPORT_IMAGE_DATA_RE = /^data:image\/(png|jpeg|jpg|webp|gif);base64,/i;
const SAFE_IMPORT_AUDIO_DATA_RE = /^data:audio\/(webm|ogg|mp4|mpeg|wav|aac|x-m4a)(?:;\s*codecs=(?:"[A-Za-z0-9.,_+-]+"|[A-Za-z0-9.,_+-]+))?;base64,/i;
const MAX_IMPORT_IMAGE_DATA_LEN = 14_000_000;
const MAX_IMPORT_AUDIO_DATA_LEN = 5_600_000;

export async function importOffloadMedia(stateClone, createdRefs = null) {
    if (!hasIndexedDb()) return stateClone;
    return transformMediaFields(stateClone, async (val, prefix) => {
        if (typeof val !== 'string' || !val.startsWith('data:')) return val;
        const isVoice = prefix === 'voice';
        const re = isVoice ? SAFE_IMPORT_AUDIO_DATA_RE : SAFE_IMPORT_IMAGE_DATA_RE;
        const maxLen = isVoice ? MAX_IMPORT_AUDIO_DATA_LEN : MAX_IMPORT_IMAGE_DATA_LEN;
        if (!re.test(val) || val.length > maxLen) return val;
        const stored = await storeDataUrlAsMedia(val, prefix);
        if (isIdbMediaRef(stored)) {
            protectedRefs.add(stored);
            createdRefs?.add(stored);
        }
        return stored;
    });
}
