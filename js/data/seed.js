/**
 * Combined realistic synthetic seed state builder (SCHEMA_VERSION 2).
 */

import { createUsersAndStoriesSeed } from './seedUsers.js';
import { createPostsSeed } from './seedPosts.js';
import { createGroupsAndWatchSeed } from './seedGroupsWatch.js';
import { createMarketAndGamingSeed } from './seedMarketGaming.js';

export const SCHEMA_VERSION = 3;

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
    };
}
