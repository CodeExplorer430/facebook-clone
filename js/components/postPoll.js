/**
 * Interactive Feed Poll card with live percentage bars, winning option highlight,
 * and one-click vote / switch-vote support.
 */

import { store } from '../state/store.js';
import { el } from '../utils/dom.js';

export function renderPostPoll(post) {
    const poll = post?.poll;
    if (!poll || !Array.isArray(poll.options) || poll.options.length < 2) return null;

    const totalVotes = poll.options.reduce((sum, opt) => sum + Number(opt.votes || 0), 0);
    const maxVotes = Math.max(0, ...poll.options.map((o) => Number(o.votes || 0)));
    const hasVoted = Boolean(poll.userVoteId);

    return el('div', { className: 'poll-card', role: 'group', 'aria-label': `Poll: ${poll.question}` }, [
        el('div', { className: 'poll-question' }, poll.question),
        el('div', { className: 'poll-options-list' }, poll.options.map((opt) => {
            const votes = Number(opt.votes || 0);
            const pct = totalVotes > 0 ? Math.round((votes / totalVotes) * 100) : 0;
            const isSelected = poll.userVoteId === opt.id;
            const isLeader = totalVotes > 0 && votes === maxVotes;

            return el('button', {
                type: 'button',
                className: `poll-option-btn${isSelected ? ' voted' : ''}${isLeader && hasVoted ? ' leading' : ''}`,
                'aria-pressed': String(isSelected),
                onClick: () => store.votePoll(post.id, opt.id),
            }, [
                el('span', { className: 'poll-bar-fill', style: `width:${hasVoted || totalVotes > 0 ? pct : 0}%;`, 'aria-hidden': 'true' }),
                el('span', { className: 'poll-option-label' }, [
                    isSelected ? el('span', { className: 'poll-check', 'aria-hidden': 'true' }, '✓') : null,
                    el('span', {}, opt.text),
                ]),
                el('span', { className: 'poll-option-pct' }, `${pct}%`),
            ]);
        })),
        el('div', { className: 'poll-meta' }, [
            el('span', {}, `${totalVotes} ${totalVotes === 1 ? 'vote' : 'votes'}`),
            el('span', {}, hasVoted ? 'Click another choice to switch or click yours to undo' : 'Click an option to vote'),
        ]),
    ]);
}
