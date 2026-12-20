import React, { useEffect, useState } from 'react';
import { useGathering } from '@/lib/gatheringContext';
import { base44 } from '@/api/base44Client';
import { canManageMembers, canInviteMembers } from '@/lib/gatheringHelpers';
import MemberRow from '@/components/members/MemberRow';
import MemberDetailsCard from '@/components/members/MemberDetailsCard';
import MemberDetailSheet from '@/components/members/MemberDetailSheet';
import PageToolbar from '@/components/tt/PageToolbar';
import { useDeviceLayout } from '@/hooks/useDeviceLayout';
import FilterChips from '@/components/tt/FilterChips';
import DetailSwitcher from '@/components/tt/DetailSwitcher';
import FormSheet from '@/components/tt/FormSheet';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { UserPlus, Users, X, User, Link2, Eye, Copy, Check, Share2, MessageCircle } from 'lucide-react';
import usePolling from '@/hooks/usePolling';
import EmptyState from '@/components/tt/EmptyState';
import Skeleton from '@/components/tt/Skeleton';
import { useI18n } from '@/lib/i18n';
import { useToast } from '@/components/ui/use-toast';
import PastMembersCard from '@/components/members/PastMembersCard';

// Compact row skeleton — same surface/rhythm as the rendered rows so the
// loading state reads identically to Journey/Expenses.
function MembersSkeleton() {
  return (
    <div className="space-y-3">
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <div key={i} className="flex items-center gap-3 rounded-2xl border border-ink-charcoal/15 bg-card p-3">
          <Skeleton className="w-9 h-9 rounded-full" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-3.5 w-1/3" tone="cream" />
            <Skeleton className="h-3 w-1/4" tone="cream" />
          </div>
          <Skeleton className="h-5 w-14 rounded-full" tone="cream" />
        </div>
      ))}
    </div>
  );
}

// `grid` lays the rows out in two columns — used on desktop (landscape tablet /
// laptop / monitor) so the directory uses the lateral space; phones and
// portrait tablets keep the single stacked column.
function MemberSection({ title, count, icon, children, grid = false }) {
  if (!children || (Array.isArray(children) && children.length === 0)) return null;
  return (
    <section className="space-y-2.5">
      <div className="flex items-center gap-2">
        {icon}
        <h3 className="tt-label text-ink-deep/55">{title}</h3>
        <span className="text-xs text-ink-deep/40">· {count}</span>
      </div>
      <div className={grid ? 'grid grid-cols-2 gap-3 items-start' : 'space-y-3'}>{children}</div>
    </section>
  );
}

const ROLE_FILTER_KEYS = [
  { key: 'all', tk: 'common.all' },
  ...['owner', 'admin', 'member', 'viewer'].map((r) => ({ key: r, tk: `roles.${r}` })),
];

export default function GatheringMembers() {
  const { t } = useI18n();
  const { toast } = useToast();
  const { gatheringId, gathering, members, currentMember, role, setFab, refresh, silentRefresh, loading } = useGathering();
  const ROLE_FILTER_OPTIONS = ROLE_FILTER_KEYS.map((o) => ({ key: o.key, label: t(o.tk) }));
  const [detailMode, setDetailMode] = useState('summary');
  const [families, setFamilies] = useState([]);
  const [shareOpen, setShareOpen] = useState(false);
  const [roleFilter, setRoleFilter] = useState('all');
  const [activeMember, setActiveMember] = useState(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [copied, setCopied] = useState('');
  // Same device model as Journey/Expenses/Agent: phone and tablet-portrait keep
  // the stacked list; desktop (landscape tablet included) uses two columns.
  const isDesktop = useDeviceLayout() === 'desktop';

  const canManage = canManageMembers(role);
  const canInvite = canInviteMembers(role);
  const isOwner = role === 'owner';
  const isViewer = role === 'viewer';

  // Add member lives in the sticky PageToolbar (canonical button), not a FAB —
  // matching Journey/Expenses.
  useEffect(() => { setFab(null); return () => setFab(null); }, [setFab]);

  usePolling(silentRefresh, 25000);

  // Load families only when Details mode is active — the Family entity is
  // separate from Member and requires a backend call. Families are matched to
  // members by user_id (owner_user_id or member_user_ids). Each family carries
  // its name and the display names of its members in this gathering.
  useEffect(() => {
    if (detailMode !== 'details') return;
    let active = true;
    (async () => {
      try {
        const userIds = (members || []).map((m) => m.user_id).filter(Boolean);
        if (!userIds.length) return;
        const res = await base44.functions.invoke('getFamiliesForUsers', { user_ids: userIds });
        const data = res.data || res;
        const fams = (data.families || []).map((f) => {
          const famUids = new Set([f.owner_user_id, ...(f.member_user_ids || [])]);
          const famMembers = (members || []).filter((m) => m.user_id && famUids.has(m.user_id));
          return {
            id: f.id,
            name: f.name,
            user_ids: [...famUids],
            memberNames: famMembers.map((m) => m.full_name).filter(Boolean),
          };
        });
        if (active) setFamilies(fams);
      } catch { /* ignore — Details just shows no family info */ }
    })();
    return () => { active = false; };
  }, [detailMode, members]);

  // Map: user_id -> family (the first family that includes this user)
  const familyByUid = {};
  families.forEach((f) => {
    f.user_ids.forEach((uid) => {
      if (!familyByUid[uid]) familyByUid[uid] = f;
    });
  });

  const inviteUrl = `${window.location.origin}/join/${gatheringId}`;
  const viewerInviteUrl = `${inviteUrl}?as=viewer`;

  async function copy(text, key) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(key);
      setTimeout(() => setCopied(''), 1800);
    } catch { /* ignore */ }
  }

  const inviteMessage = () => t('inviteShare.text', { name: gathering?.name || 'TOGETTHERE' });

  // The invite loop: the device's own share sheet when it has one (WhatsApp sits
  // there on both platforms), otherwise the link is copied with a confirmation.
  async function shareInvite() {
    const text = inviteMessage();
    if (navigator.share) {
      try {
        await navigator.share({ title: gathering?.name || 'TOGETTHERE', text, url: inviteUrl });
        return;
      } catch { /* dismissed or unsupported — fall back to copying */ }
    }
    await copy(inviteUrl, 'share');
    toast({ title: t('inviteShare.copied') });
  }

  function shareWhatsApp() {
    const text = `${inviteMessage()} ${inviteUrl}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
  }

  async function handleRoleChange(member, newRole) {
    try {
      await base44.functions.invoke('updateMemberRole', { gathering_id: gatheringId, member_id: member.id, role: newRole });
      refresh();
    } catch (e) {
      alert(e.response?.data?.error || e.message || t('members.couldNotChangeRole'));
    }
  }

  async function handleRemove(member) {
    if (!confirm(t('members.removeConfirm', { name: member.full_name }))) return;
    setSheetOpen(false);
    try {
      await base44.functions.invoke('removeMember', { gathering_id: gatheringId, member_id: member.id });
      refresh();
    } catch (e) {
      alert(e.response?.data?.error || e.message || t('members.couldNotRemove'));
    }
  }

  // All members are shown in both Summary and Details mode (the toggle
  // controls detail level, not which members are visible). The role filter
  // narrows by gathering role (owner/admin/member/viewer).
  const roleFiltered = roleFilter === 'all' ? members : members.filter((m) => m.role === roleFilter);
  const others = roleFiltered.filter((m) => m.id !== currentMember?.id);
  const selfMember = roleFiltered.find((m) => m.id === currentMember?.id) || null;
  // Re-derive the open sheet's member from fresh data so role edits reflect
  // immediately; falls back to the stored object if it's gone.
  const active = activeMember ? (members.find((m) => m.id === activeMember.id) || activeMember) : null;

  return (
    <PageToolbar switcher={<DetailSwitcher mode={detailMode} setMode={setDetailMode} />} action={canInvite ? (
      <Button variant="default" size="sm" onClick={() => setShareOpen(true)} className="shrink-0">
        <UserPlus />
        <span className="hidden sm:inline">{t('members.invite')}</span>
        <span className="sm:hidden">{t('members.invite')}</span>
      </Button>
    ) : undefined} filtersActive={roleFilter !== 'all'} filterRow={<FilterChips options={ROLE_FILTER_OPTIONS} value={roleFilter} onChange={setRoleFilter} />}>
      {loading ? (
        <MembersSkeleton />
      ) : roleFiltered.length === 0 ? (
        <EmptyState
          icon={Users}
          title={roleFilter !== 'all' ? t('members.noMembersRole') : t('members.noMembers')}
          body={roleFilter !== 'all' ? t('members.noMembersRoleBody') : t('members.noMembersBody')}
          action={canInvite && roleFilter === 'all' ? (
            <Button onClick={() => setShareOpen(true)}>
              <UserPlus /> {t('members.shareInviteLink')}
            </Button>
          ) : undefined}
        />
      ) : (
        <div className="space-y-6">
          {selfMember && (
            <MemberSection title={t('members.you')} count={1} icon={<User className="w-3.5 h-3.5 text-terra-deep" />}>
              {detailMode === 'details' ? (
                <MemberDetailsCard key={selfMember.id} member={selfMember} family={familyByUid[selfMember.user_id] || null} isSelf gatheringId={gatheringId} onOpen={() => { setActiveMember(selfMember); setSheetOpen(true); }} />
              ) : (
                <MemberRow key={selfMember.id} member={selfMember} gatheringId={gatheringId} isSelf onOpen={() => { setActiveMember(selfMember); setSheetOpen(true); }} />
              )}
            </MemberSection>
          )}
          <MemberSection title={t('members.everyone')} count={others.length} icon={<Users className="w-3.5 h-3.5 text-terra-deep" />} grid={isDesktop && others.length > 1}>
            {others.map((m) => (
              detailMode === 'details' ? (
                <MemberDetailsCard key={m.id} member={m} family={familyByUid[m.user_id] || null} isSelf={m.id === currentMember?.id} gatheringId={gatheringId} onOpen={() => { setActiveMember(m); setSheetOpen(true); }} />
              ) : (
                <MemberRow key={m.id} member={m} gatheringId={gatheringId} isSelf={m.id === currentMember?.id} onOpen={() => { setActiveMember(m); setSheetOpen(true); }} />
              )
            ))}
          </MemberSection>
        </div>
      )}

      <MemberDetailSheet
        member={active}
        gatheringId={gatheringId}
        isOwner={isOwner}
        canManage={canManage}
        isSelf={active ? active.id === currentMember?.id : false}
        visibility={active?.visibility}
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        onRoleChange={(r) => active && handleRoleChange(active, r)}
        onRemove={() => active && handleRemove(active)}
      />

      <FormSheet open={shareOpen} onOpenChange={setShareOpen} title={t('members.inviteTitle')} maxWidth="max-w-2xl">
        <div className="space-y-5">
          <p className="text-sm text-ink-deep/70">{t('members.inviteDesc')}</p>

          {/* One tap out of the app: the group is almost always already in a
              chat, so the invite leaves through the phone's own share sheet. */}
          <div className="flex flex-wrap gap-2">
            <Button type="button" onClick={shareInvite} className="flex-1 min-w-[8rem]">
              <Share2 /> {t('inviteShare.share')}
            </Button>
            <Button type="button" variant="outline" onClick={shareWhatsApp} className="flex-1 min-w-[8rem]">
              <MessageCircle /> {t('inviteShare.whatsapp')}
            </Button>
          </div>

          {/* Always rendered, always ABOVE the invite links. Add permission is the
              SAME rule that lets this role share the invite links below, so the
              sheet's two paths never disagree. */}
          <PastMembersCard gatheringId={gatheringId} onAdded={refresh} canAdd={canInvite} />

          <div className="pt-5 border-t border-ink-charcoal/15" />
          <div className="flex items-center gap-2">
            <Link2 className="w-3.5 h-3.5 text-terra-deep" />
            <h3 className="tt-label text-ink-deep/55">{t('members.inviteLinksSection')}</h3>
          </div>
          <div className="space-y-2">
            <Label className="text-ink-deep flex items-center gap-1.5"><Link2 className="w-3.5 h-3.5" /> {t('members.memberLink')}</Label>
            <div className="flex gap-2">
              <Input readOnly value={inviteUrl} className="bg-cream-pale border-ink-charcoal/20 text-ink-deep text-sm min-w-0 truncate" />
              <Button type="button" size="sm" onClick={() => copy(inviteUrl, 'member')} className="shrink-0" aria-label={t('members.copyMemberLink')}>
                {copied === 'member' ? <Check /> : <Copy />}
              </Button>
            </div>
            <p className="text-xs text-ink-deep/50">{t('members.memberLinkDesc')}</p>
          </div>
          <div className="space-y-2">
            <Label className="text-ink-deep flex items-center gap-1.5"><Eye className="w-3.5 h-3.5" /> {t('members.viewerLink')}</Label>
            <div className="flex gap-2">
              <Input readOnly value={viewerInviteUrl} className="bg-cream-pale border-ink-charcoal/20 text-ink-deep text-sm min-w-0 truncate" />
              <Button type="button" variant="outline" size="sm" onClick={() => copy(viewerInviteUrl, 'viewer')} className="shrink-0" aria-label={t('members.copyViewerLink')}>
                {copied === 'viewer' ? <Check /> : <Copy />}
              </Button>
            </div>
            <p className="text-xs text-ink-deep/50">{t('members.viewerLinkDesc')}</p>
          </div>

          <div className="flex justify-end pt-1">
            <Button type="button" variant="outline" onClick={() => setShareOpen(false)}><X /> {t('common.done')}</Button>
          </div>
        </div>
      </FormSheet>
    </PageToolbar>
  );
}