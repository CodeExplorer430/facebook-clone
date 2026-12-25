/**
 * Combined synthetic seed state builder.
 */

import { createSocialSeed } from './seedSocial.js';
import { createCatalogSeed } from './seedCatalog.js';

export const SCHEMA_VERSION = 1;

export function createSeedState(now = Date.now()) {
    return {
        schemaVersion: SCHEMA_VERSION,
        theme: 'light',
        authenticated: true,
        currentUserId: 'user1',
        hiddenPostIds: [],
        memoryBestMoves: null,
        openChats: [],
        minimizedChats: [],
        ...createSocialSeed(now),
        ...createCatalogSeed(now),
    };
}
