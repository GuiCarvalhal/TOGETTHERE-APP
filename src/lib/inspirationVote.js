// Client-side mirror of the vote rules in base44/shared/inspiration.ts.
//
// The server module is authoritative (it is what persists), but the folder is
// server-only, so the UI keeps ONE client source for the same decisions:
// consensus labels, the optimistic toggle, and who may vote at all. Keeping it
// here means the card and the page can never disagree with each other.

export const READY_MIN_UP = 2;

export function uniqIds(value) {
  return Array.isArray(value) ? [...new Set(value.filter((v) => typeof v === 'string' && v))] : [];
}

export function voteSummary(idea, userId) {
  const upUserIds = uniqIds(idea?.vote_up_user_ids);
  const downUserIds = uniqIds(idea?.vote_down_user_ids);
  const score = upUserIds.length - downUserIds.length;
  const myVote = userId && upUserIds.includes(userId) ? 'up'
    : userId && downUserIds.includes(userId) ? 'down' : 'none';
  const consensus = !upUserIds.length && !downUserIds.length ? 'none'
    : downUserIds.length > upUserIds.length ? 'rejected'
      : upUserIds.length >= READY_MIN_UP && score >= 2 ? 'ready'
        : 'promising';
  return {
    up: upUserIds.length,
    down: downUserIds.length,
    score,
    myVote,
    consensus,
    upUserIds,
    downUserIds,
  };
}

// The arrays the UI should show after this tap (optimistic). Voting the same
// value again clears it, and a user never appears in both arrays.
export function nextVoteState(idea, userId, vote) {
  const up = uniqIds(idea?.vote_up_user_ids).filter((id) => id !== userId);
  const down = uniqIds(idea?.vote_down_user_ids).filter((id) => id !== userId);
  const current = uniqIds(idea?.vote_up_user_ids).includes(userId) ? 'up'
    : uniqIds(idea?.vote_down_user_ids).includes(userId) ? 'down' : 'none';
  const target = vote === current ? 'none' : vote;
  if (target === 'up') up.push(userId);
  if (target === 'down') down.push(userId);
  return { vote_up_user_ids: up, vote_down_user_ids: down, applied: target };
}

// Viewers are read-only across the gathering; only participants act.
export function canParticipate(role) {
  return !!role && role !== 'viewer';
}