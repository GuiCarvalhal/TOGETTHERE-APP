import { describe, it, expect } from 'vitest';
import { voteSummary, nextVoteState, canParticipate } from '../inspirationVote';

describe('inspiration voting', () => {
  it('reads an empty idea as no consensus', () => {
    const v = voteSummary({}, 'u1');
    expect(v).toMatchObject({ up: 0, down: 0, score: 0, myVote: 'none', consensus: 'none' });
  });

  it('is promising with a single keep and ready at two keeps with a lead', () => {
    expect(voteSummary({ vote_up_user_ids: ['a'] }, 'b').consensus).toBe('promising');
    expect(voteSummary({ vote_up_user_ids: ['a', 'b'] }, 'c').consensus).toBe('ready');
    // 2 keeps vs 1 pass is not a clear enough lead yet
    expect(voteSummary({ vote_up_user_ids: ['a', 'b'], vote_down_user_ids: ['c'] }, 'd').consensus).toBe('promising');
  });

  it('treats more passes than keeps as rejected', () => {
    const v = voteSummary({ vote_up_user_ids: ['a'], vote_down_user_ids: ['b', 'c'] }, 'a');
    expect(v.consensus).toBe('rejected');
    expect(v.myVote).toBe('up');
    expect(v.score).toBe(-1);
  });

  it('moves a vote instead of keeping it in both arrays', () => {
    const next = nextVoteState({ vote_up_user_ids: ['a', 'b'] }, 'a', 'down');
    expect(next.vote_up_user_ids).toEqual(['b']);
    expect(next.vote_down_user_ids).toEqual(['a']);
    expect(next.applied).toBe('down');
  });

  it('toggles the same vote off', () => {
    const next = nextVoteState({ vote_down_user_ids: ['a'] }, 'a', 'down');
    expect(next.vote_down_user_ids).toEqual([]);
    expect(next.vote_up_user_ids).toEqual([]);
    expect(next.applied).toBe('none');
  });

  it('only lets participants act', () => {
    expect(canParticipate('viewer')).toBe(false);
    expect(canParticipate(null)).toBe(false);
    expect(canParticipate('member')).toBe(true);
    expect(canParticipate('admin')).toBe(true);
    expect(canParticipate('owner')).toBe(true);
  });
});