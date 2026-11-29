import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { getMyMember } from '../../shared/gatheringAcl.ts';
import { resolvePastContacts, canAddPastMembers } from '../../shared/pastMembers.ts';

// Candidates for "People you've traveled with": accounts the current user has
// traveled with before, across every gathering of theirs (matched by account id
// AND by email-linked memberships), minus anyone already in this gathering (by
// account id or email, which also covers legacy rows) and minus themselves.
//
// Anyone who can open the invite sheet may SEE the list, since it is built only
// from their own travel history; only the owner or an admin may add from it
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

    const [contacts, currentMembers] = await Promise.all([
      resolvePastContacts(base44, user.id, { includeSharedGatherings: true, myEmail: user.email }),
      base44.asServiceRole.entities.Member.filter({ gathering_id }).catch(() => []),
    ]);

    const myEmail = (user.email || '').trim().toLowerCase();
    const takenUids = new Set((currentMembers || []).map((m) => (m.user_id || '').trim()));
    const takenEmails = new Set(
      (currentMembers || []).map((m) => (m.email || '').trim().toLowerCase()).filter(Boolean)
    );

    const candidates = (contacts || [])
      .filter((c) => {
        if (c.user_id === user.id) return false;
        if (c.email && myEmail && c.email === myEmail) return false;
        if (takenUids.has(c.user_id)) return false;
        if (c.email && takenEmails.has(c.email)) return false;
        return true;
      })
      .sort((a, b) => (a.full_name || '').localeCompare(b.full_name || ''));

    return Response.json({ candidates, can_add: canAdd });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}