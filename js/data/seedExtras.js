/**
 * Extra platform data: Events, Memories ("On This Day"), Pages,
 * Settings & Privacy defaults, Recent Searches, and Activity Log.
 */

function formatUpcoming(nowMs, daysAhead, timeLabel) {
    const d = new Date(nowMs + daysAhead * 86_400_000);
    const label = d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
    return `${label} · ${timeLabel}`;
}

export function createExtrasSeed(now) {
    const H = 3_600_000;

    return {
        events: [
            {
                id: 'ev-1',
                title: 'Salcedo Saturday Coffee & 35mm Photo Walk',
                dateLabel: formatUpcoming(now, 3, '8:00 AM'),
                location: 'Salcedo Village, Makati',
                hostId: 'user2',
                cover: './images/stories/story1.jpg',
                description: 'Casual morning pour-over meetup followed by a 90-minute street photography stroll. All cameras and phones welcome.',
                goingCount: 42,
                interestedCount: 118,
                rsvp: 'going',
            },
            {
                id: 'ev-2',
                title: 'Ayala Triangle Sunrise 10K Community Run',
                dateLabel: formatUpcoming(now, 4, '5:30 AM'),
                location: 'Ayala Triangle Gardens, Makati',
                hostId: 'user3',
                cover: './images/posts/running-10k.jpg',
                description: 'Paced groups from 5:00/km to 7:00/km plus post-run hydration and stretching session.',
                goingCount: 96,
                interestedCount: 204,
                rsvp: 'interested',
            },
            {
                id: 'ev-3',
                title: 'SEA Masters Finals Viewing Party',
                dateLabel: formatUpcoming(now, 9, '7:00 PM'),
                location: 'BGC High Street Lounge, Taguig',
                hostId: 'user9',
                cover: './images/gaming/esports-arena.jpg',
                description: 'Big-screen esports finals watch party with trivia giveaways and community bracket picks.',
                goingCount: 64,
                interestedCount: 151,
                rsvp: 'none',
            },
            {
                id: 'ev-4',
                title: 'Weekend Sourdough & Brown-Butter Cookie Workshop',
                dateLabel: formatUpcoming(now, 10, '2:00 PM'),
                location: 'Flour & Fig Bakehouse, Alabang',
                hostId: 'user8',
                cover: './images/posts/cookies.jpg',
                description: 'Hands-on afternoon baking workshop — take home your own starter jar and a box of cookies.',
                goingCount: 24,
                interestedCount: 83,
                rsvp: 'none',
            },
        ],
        memories: [
            {
                id: 'mem-1',
                yearsAgo: 1,
                dateLabel: '1 Year Ago Today',
                caption: 'First sunrise hike up the misty pine ridge in Baguio with the weekend crew — best hot chocolate at the summit!',
                image: './images/posts/baguio-pines.jpg',
                reactionsCount: 84,
                commentsCount: 14,
            },
            {
                id: 'mem-2',
                yearsAgo: 2,
                dateLabel: '2 Years Ago Today',
                caption: 'Finally got the home studio monitors dialed in and sorted all the desk cables. Still looks clean!',
                image: './images/posts/desk-setup.jpg',
                reactionsCount: 61,
                commentsCount: 9,
            },
        ],
        pages: [
            {
                id: 'pg-1',
                name: 'Kape Lokal Roasters',
                category: 'Coffee Shop · Local Business',
                bio: 'Small-batch Philippine single-origin roasters featuring Benguet, Sagada, and Mt. Apo harvests.',
                avatar: './images/sponsored/coffee-beans.jpg',
                followersCount: 18420,
                following: true,
                owned: false,
            },
            {
                id: 'pg-2',
                name: 'Nomad Gear Carry Co.',
                category: 'Bags & Luggage · Retail',
                bio: 'Weather-resistant commuter backpacks, modular camera slings, and travel organizers.',
                avatar: './images/sponsored/backpack.jpg',
                followersCount: 12950,
                following: false,
                owned: false,
            },
            {
                id: 'pg-3',
                name: 'Flour & Fig Bakehouse',
                category: 'Bakery · Artisan Food',
                bio: 'Weekend sourdough loaves, miso brown-butter cookies, and seasonal fruit galettes in Alabang.',
                avatar: './images/posts/cookies.jpg',
                followersCount: 9310,
                following: true,
                owned: false,
            },
            {
                id: 'pg-4',
                name: 'ArenaLive Esports',
                category: 'Gaming & Broadcasting',
                bio: 'Live tournament coverage, regional watch parties, and pro player highlights across Southeast Asia.',
                avatar: './images/gaming/esports-arena.jpg',
                followersCount: 54100,
                following: true,
                owned: false,
            },
        ],
        settings: {
            defaultPrivacy: 'public',
            showActiveStatus: true,
            compactMode: false,
            reducedMotion: false,
            emailNotifications: true,
        },
        recentSearches: ['Sarah Johnson', 'Coffee', 'Denim Jacket'],
        followedCreatorIds: ['user2', 'user8'],
        snoozedAuthorIds: [],
        blockedUserIds: [],
        activityLog: [
            { id: 'act-1', text: 'Shared a restaurant question on your timeline.', createdAt: now - 5 * H },
            { id: 'act-2', text: 'Commented on David Wilson\'s birthday post.', createdAt: now - 25 * H },
        ],
    };
}
