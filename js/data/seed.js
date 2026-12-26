/**
 * Combined realistic synthetic seed state builder (SCHEMA_VERSION 4).
 */

import { createUsersAndStoriesSeed } from './seedUsers.js';
import { createPostsSeed } from './seedPosts.js';
import { createGroupsAndWatchSeed } from './seedGroupsWatch.js';
import { createMarketAndGamingSeed } from './seedMarketGaming.js';
import { createMessengerSeed } from './seedMessenger.js';
import { createExtrasSeed } from './seedExtras.js';

export const SCHEMA_VERSION = 4;

export function createSeedState(now = Date.now()) {
    return {
        schemaVersion: SCHEMA_VERSION,
        theme: 'light',
        authenticated: true,
        currentUserId: 'user1',
        hiddenPostIds: [],
        openChats: [],
        minimizedChats: [],
        ...createUsersAndStoriesSeed(now),
        ...createPostsSeed(now),
        ...createGroupsAndWatchSeed(now),
        ...createMarketAndGamingSeed(now),
        ...createMessengerSeed(now),
        ...createExtrasSeed(now),
    };
}
