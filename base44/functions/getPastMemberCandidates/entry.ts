import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { getMyMember } from '../../shared/gatheringAcl.ts';
import { resolvePastContacts, canAddPastMembers } from '../../shared/pastMembers.ts';
import { resolveFriendContacts } from '../../shared/friends.ts';

// Candidates for the one-tap add list: the people the current user has MARKED AS
// FRIENDS, minus anyone already in this gathering (by account id or email, which
// also covers legacy rows) and minus themselves. Travel history only supplies the
// "traveled together on" context line — it no longer decides who can be added.
//
// Anyone who can open the invite sheet may SEE the list, since it is built only
// from their own friend marks; only the owner or an admin may add from it
// (can_add), which addPastMembers enforces.
export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const { gathering_id } = body;
    if (!gathering_id) return Response.json({ error: 'gathering_id required' }, { status: 400 });

    const me = await getMyMember(base44, gathering_id, user.id);
    if (!me || me.role === 'viewer') {
      return Response.json({ error: 'Not a member of this gathering' }, { status: 403 });
    }
    const canAdd = canAddPastMembers(me.role);

    const [contacts, friends, currentMembers] = await Promise.all([
      resolvePastContacts(base44, user.id, { includeSharedGatherings: true, myEmail: user.email }),
      resolveFriendContacts(base44, user.id),
      base44.asServiceRole.entities.Member.filter({ gathering_id }).catch(() => []),
    ]);

    const myEmail = (user.email || '').trim().toLowerCase();
    const takenUids = new Set((currentMembers || []).map((m) => (m.user_id || '').trim()));
    const takenEmails = new Set(
      (currentMembers || []).map((m) => (m.email || '').trim().toLowerCase()).filter(Boolean)
    );

    // Shared-gathering context comes from the travel history; a friend who has
    // never traveled with you yet simply has no context line.
    const sharedById = new Map((contacts || []).map((c) => [c.user_id, c.shared_gathering_names || []]));

    const candidates = (friends || [])
      .filter((c) => {
        if (c.user_id === user.id) return false;
        if (c.email && myEmail && c.email === myEmail) return false;
        if (takenUids.has(c.user_id)) return false;
        if (c.email && takenEmails.has(c.email)) return false;
        return true;
      })
      .map((c) => ({ ...c, shared_gathering_names: sharedById.get(c.user_id) || [] }))
      .sort((a, b) => (a.full_name || '').localeCompare(b.full_name || ''));

    return Response.json({ candidates, can_add: canAdd });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}