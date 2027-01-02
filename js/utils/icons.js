/**
 * Self-contained inline SVG icon registry and Facebook 7-reaction metadata.
 * Built strictly via createElementNS (zero innerHTML, zero external CDN dependencies).
 */

const SVG_NS = 'http://www.w3.org/2000/svg';

const ICON_PATHS = {
    home: ['M3 10.5L12 3l9 7.5V20a1 1 0 0 1-1 1h-5.5v-6.5h-5V21H4a1 1 0 0 1-1-1v-9.5z'],
    friends: [
        'M16 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z',
        'M8 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
        'M2 20c0-3.2 2.7-5.5 6-5.5s6 2.3 6 5.5',
        'M15.5 14.8c2.9.3 5.5 2.2 5.5 5.2',
    ],
    watch: [
        'M3 6.5A2.5 2.5 0 0 1 5.5 4h13A2.5 2.5 0 0 1 21 6.5v11a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 17.5v-11z',
        'M10 9l5.5 3-5.5 3V9z',
    ],
    marketplace: [
        'M3 9.5L4.8 4h14.4L21 9.5',
        'M3 9.5a2.5 2.5 0 0 0 4.5 1.5A2.5 2.5 0 0 0 12 11a2.5 2.5 0 0 0 4.5 0A2.5 2.5 0 0 0 21 9.5',
        'M5 12v8h14v-8',
    ],
    groups: [
        'M12 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z',
        'M5 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
        'M19 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
        'M6.5 20c0-3 2.5-5 5.5-5s5.5 2 5.5 5',
        'M2 19.5c0-2.1 1.6-3.7 3.8-4',
        'M22 19.5c0-2.1-1.6-3.7-3.8-4',
    ],
    gaming: [
        'M6 8h12a4 4 0 0 1 3.8 5.2l-1 3.2A2.5 2.5 0 0 1 18.4 18a2.5 2.5 0 0 1-2.2-1.3L15 15H9l-1.2 1.7A2.5 2.5 0 0 1 5.6 18a2.5 2.5 0 0 1-2.4-1.6l-1-3.2A4 4 0 0 1 6 8z',
        'M8 11v3M6.5 12.5h3',
        'M15.5 11.5h.01M17.5 13h.01',
    ],
    saved: ['M6 4h12a1 1 0 0 1 1 1v16l-7-4.5L5 21V5a1 1 0 0 1 1-1z'],
    search: ['M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16z', 'M21 21l-4.35-4.35'],
    menuGrid: [
        'M5 5h3v3H5zM10.5 5h3v3h-3zM16 5h3v3h-3z',
        'M5 10.5h3v3H5zM10.5 10.5h3v3h-3zM16 10.5h3v3h-3z',
        'M5 16h3v3H5zM10.5 16h3v3h-3zM16 16h3v3h-3z',
    ],
    messenger: [
        'M12 3C6.8 3 2.5 6.9 2.5 11.7c0 2.7 1.3 5.1 3.5 6.7V21l2.8-1.5c1 .3 2.1.4 3.2.4 5.2 0 9.5-3.9 9.5-8.2C21.5 6.9 17.2 3 12 3z',
        'M8.5 13.5l2.8-3 2.2 2.2 2.8-3',
    ],
    bell: [
        'M18 8a6 6 0 1 0-12 0c0 7-3 8.5-3 8.5h18s-3-1.5-3-8.5',
        'M10 20a2 2 0 0 0 4 0',
    ],
    caretDown: ['M6 9l6 6 6-6'],
    sun: [
        'M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
        'M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4',
    ],
    moon: ['M20.5 14.5A8.5 8.5 0 0 1 9.5 3.5a8.5 8.5 0 1 0 11 11z'],
    thumbsUp: [
        'M7 11v9H4a1 1 0 0 1-1-1v-7a1 1 0 0 1 1-1h3z',
        'M7 11l3.6-7.2A1.8 1.8 0 0 1 14 4.6V9h4.6a2 2 0 0 1 2 2.3l-1.1 6.5A2 2 0 0 1 17.5 20H7',
    ],
    comment: ['M20 11.5a8 8 0 0 1-11.8 7L4 20l1.3-3.8A8 8 0 1 1 20 11.5z'],
    share: ['M14 5l7 7-7 7v-4.5c-5 0-8.5 1.5-11 4.5 1-5 4-9 11-10V5z'],
    globe: [
        'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z',
        'M3.6 9h16.8M3.6 15h16.8M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18',
    ],
    lock: ['M6 11h12v9H6z', 'M8 11V7a4 4 0 1 1 8 0v4'],
    moreHoriz: ['M6 12h.01M12 12h.01M18 12h.01'],
    edit: ['M4 20h4l10.5-10.5a2.1 2.1 0 0 0-3-3L5 17v3z'],
    trash: ['M4 7h16', 'M9 7V4h6v3', 'M6 7l1 13h10l1-13'],
    eyeOff: [
        'M3 3l18 18',
        'M10.6 10.6a2 2 0 0 0 2.8 2.8',
        'M9.9 4.3A9.5 9.5 0 0 1 21 12c-.7 1.3-1.8 2.6-3.2 3.6',
        'M6.2 6.2C4.5 7.4 3.3 9.2 3 12c1.4 3.3 4.8 6 9 6 1.5 0 2.9-.3 4.2-.9',
    ],
    eye: ['M2 12s3.8-7 10-7 10 7 10 7-3.8 7-10 7S2 12 2 12z', 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z'],
    photo: [
        'M4 5h16a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z',
        'M8.5 10a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z',
        'M21 15l-5-5L6 19',
    ],
    video: ['M3 7a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z', 'M16 10l5-3v10l-5-3v-4z'],
    smile: [
        'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z',
        'M8.5 14.5c1 1.5 2.3 2 3.5 2s2.5-.5 3.5-2',
        'M9 10h.01M15 10h.01',
    ],
    send: ['M21 3L10 14', 'M21 3l-6 18-4-7-7-4 17-7z'],
    close: ['M6 6l12 12M18 6L6 18'],
    plus: ['M12 5v14M5 12h14'],
    chevronLeft: ['M15 6l-6 6 6 6'],
    chevronRight: ['M9 6l6 6-6 6'],
    play: ['M7 5l12 7-12 7V5z'],
    pause: ['M7 5h3.5v14H7zM13.5 5H17v14h-3.5z'],
    volumeOn: ['M4 9h4l5-4v14l-5-4H4V9z', 'M16.5 8.5a5 5 0 0 1 0 7', 'M19 6a8.5 8.5 0 0 1 0 12'],
    volumeOff: ['M4 9h4l5-4v14l-5-4H4V9z', 'M16 9l5 6M21 9l-5 6'],
    gift: ['M3 8h18v4H3zM5 12h14v8H5zM12 8v12', 'M12 8c-2 0-4-1.2-4-2.8S9.4 3 10.8 4.2L12 8zm0 0c2 0 4-1.2 4-2.8S14.6 3 13.2 4.2L12 8z'],
    logout: ['M10 4H5a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h5', 'M15 8l4 4-4 4', 'M19 12H9'],
    refresh: ['M20 11a8 8 0 1 0-2.3 5.7', 'M20 4v7h-7'],
    check: ['M5 12.5l4.5 4.5L19 7.5'],
    briefcase: ['M4 8h16a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z', 'M9 8V5h6v3'],
    mapPin: ['M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 1 1 13 0c0 5.4-6.5 11-6.5 11z', 'M12 12a2 2 0 1 0 0-4 2 2 0 0 0 0 4z'],
    clock: ['M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z', 'M12 7v5l3.5 2'],
    minus: ['M5 12h14'],
    phone: ['M22 16.9v3a2 2 0 0 1-2.2 2A19.8 19.8 0 0 1 11.2 19a19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 2 .7 2.9a2 2 0 0 1-.4 2.1L8.1 10a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.9.6 2.9.7a2 2 0 0 1 1.6 1.9z'],
    videoCall: ['M2 7a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7z', 'M16 10l6-3.5v11L16 14v-4z'],
    mic: ['M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3z', 'M19 10v2a7 7 0 0 1-14 0v-2', 'M12 19v3M8 22h8'],
    micOff: ['M3 3l18 18', 'M9 9v3a3 3 0 0 0 5.1 2.1', 'M15 9.3V5a3 3 0 0 0-5.9-.7', 'M19 10v2a7 7 0 0 1-11.9 5', 'M12 19v3'],
    cameraOff: ['M3 3l18 18', 'M10.5 5H14a2 2 0 0 1 2 2v3.5', 'M16 16a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h1.5', 'M16 10l6-3.5v11l-3.2-1.9'],
    paperclip: ['M21.4 11.1l-9.2 9.2a6 6 0 0 1-8.5-8.5l9.2-9.2a4 4 0 0 1 5.7 5.7l-9.2 9.2a2 2 0 0 1-2.8-2.8l8.5-8.5'],
    info: ['M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z', 'M12 16v-4', 'M12 8h.01'],
    archive: ['M3 5h18v4H3z', 'M5 9v10a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9', 'M10 13h4'],
    bellOff: ['M3 3l18 18', 'M18 8a6 6 0 0 0-9.3-5', 'M6 8c0 5.5-2.5 7.5-3 8.5h13', 'M10 20a2 2 0 0 0 4 0'],
    pin: ['M12 17v5', 'M7 4h10l-1 6 3 3H5l3-3-1-6z'],
    calendar: ['M4 6h16a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1z', 'M8 3v4M16 3v4M3 11h18'],
    flag: ['M5 3v18', 'M5 4h11l-1.5 4.5L16 13H5'],
    poll: ['M4 20h16', 'M7 16v-5', 'M12 16V7', 'M17 16v-8'],
    settings: ['M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z', 'M19.4 15a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-1.8-.3 1.6 1.6 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.6 1.6 0 0 0-1-1.5 1.6 1.6 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.6 1.6 0 0 0 .3-1.8 1.6 1.6 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.6 1.6 0 0 0 1.5-1 1.6 1.6 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.6 1.6 0 0 0 1.8.3H9a1.6 1.6 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.6 1.6 0 0 0 1 1.5 1.6 1.6 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0-.3 1.8V9a1.6 1.6 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.6 1.6 0 0 0-1.5 1z'],
    forward: ['M15 10l5 5-5 5', 'M4 4v7a4 4 0 0 0 4 4h12'],
    reply: ['M9 10l-5 5 5 5', 'M20 4v7a4 4 0 0 1-4 4H4'],
    maximize: ['M15 3h6v6', 'M9 21H3v-6', 'M21 3l-7 7', 'M3 21l7-7'],
    star: ['M12 3l2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 17.8 6.2 20.9l1.1-6.5-4.7-4.6 6.5-.9L12 3z'],
    tag: ['M20.6 13.4l-7.2 7.2a2 2 0 0 1-2.8 0L2 12V2h10l8.6 8.6a2 2 0 0 1 0 2.8z', 'M7 7h.01'],
};

export function iconSvg(name, { size = 20, filled = false, color = 'currentColor' } = {}) {
    const wrap = document.createElement('span');
    wrap.className = 'icon-svg';
    wrap.setAttribute('aria-hidden', 'true');

    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('width', String(size));
    svg.setAttribute('height', String(size));
    svg.setAttribute('fill', filled ? color : 'none');
    svg.setAttribute('stroke', color);
    svg.setAttribute('stroke-width', name === 'moreHoriz' ? '2.8' : '2');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');

    const paths = Object.prototype.hasOwnProperty.call(ICON_PATHS, name) ? ICON_PATHS[name] : ICON_PATHS.globe;
    const cutoutIcon = filled && (name === 'watch' || name === 'gaming');
    paths.forEach((d, idx) => {
        const path = document.createElementNS(SVG_NS, 'path');
        path.setAttribute('d', d);
        if (cutoutIcon && idx > 0) {
            path.setAttribute('stroke', 'var(--bg-surface)');
            path.setAttribute('fill', name === 'watch' ? 'var(--bg-surface)' : 'none');
        } else if (filled && ((name === 'groups' && idx >= 4) || (name === 'marketplace' && idx === 1))) {
            path.setAttribute('fill', 'none');
        }
        svg.appendChild(path);
    });
    wrap.appendChild(svg);
    return wrap;
}

export const REACTIONS = [
    { key: 'like', label: 'Like', emoji: '👍', color: '#0866ff' },
    { key: 'love', label: 'Love', emoji: '❤️', color: '#f33e58' },
    { key: 'care', label: 'Care', emoji: '🤗', color: '#f7b125' },
    { key: 'haha', label: 'Haha', emoji: '😆', color: '#f7b125' },
    { key: 'wow', label: 'Wow', emoji: '😮', color: '#f7b125' },
    { key: 'sad', label: 'Sad', emoji: '😢', color: '#f7b125' },
    { key: 'angry', label: 'Angry', emoji: '😡', color: '#e9710f' },
];

export const REACTION_BY_KEY = Object.assign(Object.create(null), Object.fromEntries(REACTIONS.map((r) => [r.key, r])));

export function reactionBadge(key) {
    const meta = (key && REACTION_BY_KEY[key]) || REACTION_BY_KEY.like;
    const badge = document.createElement('span');
    badge.setAttribute('aria-hidden', 'true');
    badge.style.width = '18px';
    badge.style.height = '18px';
    badge.style.fontSize = '11px';
    badge.style.background = meta.color;
    badge.style.color = '#fff';
    badge.style.alignItems = 'center';
    badge.style.justifyContent = 'center';
    badge.textContent = meta.emoji;
    return badge;
}
