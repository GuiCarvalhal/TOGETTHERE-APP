import React, { useEffect, useRef, useState } from 'react';
import { useGathering } from '@/lib/gatheringContext';
import { base44 } from '@/api/base44Client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Image } from '@/components/ui/image';
import { Loader2, Save, Search, Trash2, AlertTriangle, Check, Wallet, MessageCircle, Music, Pencil } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import SettleGatheringBar from '@/components/expenses/SettleGatheringBar';
import GatheringLifecycleCard from '@/components/GatheringLifecycleCard';
import GatheringInfoSummary from '@/components/gathering/GatheringInfoSummary';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { useI18n } from '@/lib/i18n';

// Both optional group links accept empty; anything typed must be a real URL.
function isValidLink(s) {
  if (!s) return true;
  try { new URL(s); return true; } catch { return false; }
}

// Gathering settings. Two things live here: how the trip presents itself (name
// and cover — the only identity fields the app still keeps by hand, since dates
// and destinations are derived from the itinerary) and the gathering-level
// switches that affect everyone, such as finalizing the payments.
export default function GatheringSettings() {
  const { t } = useI18n();
  const { gatheringId, gathering, role, refresh, setFab } = useGathering();
  const isOwner = role === 'owner';
  // Settings are shared trip configuration: the owner and the admins they
  // appointed. Deleting the gathering stays with the owner alone.
  const canEdit = role === 'owner' || role === 'admin';
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [photoQuery, setPhotoQuery] = useState('');
  const [photoResults, setPhotoResults] = useState([]);
  const [photoLoading, setPhotoLoading] = useState(false);
  const navigate = useNavigate();
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  // Everyone lands on the read-only info page; the owner and admins open the
  // form with Edit.
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    if (gathering) {
      setForm({
        name: gathering.name || '',
        cover_image: gathering.cover_image || '',
        whatsapp_url: gathering.whatsapp_url || '',
        music_url: gathering.music_url || '',
      });
    }
  }, [gathering?.id]);

  useEffect(() => {
    setFab(null);
    return () => setFab(null);
  }, [setFab]);

  // The cover search follows the trip's own name: opening the page already
  // brings photos related to what the owner called the trip.
  const autoSearched = useRef(false);
  useEffect(() => {
    if (autoSearched.current || !canEdit || !editing) return;
    const q = (form?.name || '').trim();
    if (!q) return;
    autoSearched.current = true;
    searchPhotos(q, true);
  }, [form?.name, canEdit, editing]);

  if (!gathering || (canEdit && !form)) {
    return <div className="flex justify-center py-20"><Loader2 className="w-7 h-7 animate-spin text-terra" /></div>;
  }

  async function handleSave(e) {
    e.preventDefault();
    if (!form.name.trim()) return;
    if (!isValidLink(form.whatsapp_url) || !isValidLink(form.music_url)) {
      alert(t('newGathering.invalidLink'));
      return;
    }
    setSaving(true);
    setSaved(false);
    try {
      await base44.functions.invoke('updateGathering', {
        gathering_id: gatheringId,
        fields: {
          name: form.name.trim(),
          cover_image: form.cover_image,
          whatsapp_url: form.whatsapp_url.trim(),
          music_url: form.music_url.trim(),
        },
      });
      await refresh();
      setSaved(true);
      setTimeout(() => setSaved(false), 2200);
      setEditing(false);
    } catch (err) {
      alert(err.response?.data?.error || err.message || t('settings.couldNotSave'));
    } finally {
      setSaving(false);
    }
  }

  // explicit: a query to use instead of the field (the auto search passes the
  // name directly). silent: the automatic search never alerts.
  async function searchPhotos(explicit, silent = false) {
    const q = String(explicit ?? photoQuery).trim() || form.name.trim();
    if (!q) return;
    setPhotoLoading(true);
    try {
      const res = await base44.functions.invoke('searchCoverPhotos', { query: q });
      const data = res.data || res;
      setPhotoResults(data.photos || []);
    } catch (err) {
      if (!silent) alert(err.response?.data?.error || err.message || t('settings.photoSearchFailed'));
    } finally {
      setPhotoLoading(false);
    }
  }

  async function handleDeleteGathering() {
    setDeleting(true);
    try {
      await base44.functions.invoke('deleteGathering', { gathering_id: gatheringId });
      navigate('/');
    } catch (err) {
      setDeleting(false);
      alert(err.response?.data?.error || err.message || t('settings.couldNotDelete'));
    }
  }

  return (
    <div className="space-y-8 max-w-3xl">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="font-display text-3xl font-bold">{t('settings.tripInfo')}</h2>
          <p className="text-muted-foreground text-sm mt-1">{t('settings.tripInfoDesc')}</p>
        </div>
        {canEdit && !editing && (
          <Button variant="outline" onClick={() => setEditing(true)} className="shrink-0">
            <Pencil /> {t('settings.edit')}
          </Button>
        )}
      </div>

      {/* The trip at a glance, the same for every member. */}
      {!editing && <GatheringInfoSummary />}

      {/* Trip identity — owner and admins, inside edit mode: name, cover and
          the group links. */}
      {editing && canEdit && (
      <form onSubmit={handleSave} className="tt-card p-6 space-y-5">
        <div className="flex items-center gap-2 mb-1">
          <Save className="w-5 h-5 text-terra-deep" />
          <h3 className="font-display text-xl font-bold text-ink-deep">{t('settings.tripDetails')}</h3>
        </div>
        <div className="space-y-2">
          <Label className="text-ink-deep">{t('settings.name')}</Label>
          <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required className="bg-cream-pale border-ink-charcoal/20 text-ink-deep" />
        </div>
        <div className="space-y-2">
          <Label className="text-ink-deep">{t('settings.coverImage')}</Label>
          <p className="text-xs text-ink-deep/50">{t('settings.coverHint')}</p>
          {form.cover_image && (
            <div className="w-full max-w-sm aspect-[16/9] rounded-xl overflow-hidden border border-ink-charcoal/20">
              <Image src={form.cover_image} alt={form.name || 'cover'} className="w-full h-full object-cover" fittingType="fill" />
            </div>
          )}
          <div className="flex gap-2">
            <Input
              value={photoQuery}
              onChange={(e) => setPhotoQuery(e.target.value)}
              placeholder={t('settings.coverQueryPlaceholder', { name: form.name.trim() || 'Amalfi' })}
              className="bg-cream-pale border-ink-charcoal/20 text-ink-deep"
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); searchPhotos(); } }}
            />
            <Button type="button" variant="outline" size="sm" onClick={() => searchPhotos()} disabled={photoLoading} className="shrink-0" aria-label={t('settings.searchPhotos')}>
              {photoLoading ? <Loader2 className="animate-spin" /> : <Search />}
            </Button>
          </div>
          {photoResults.length > 0 && (
            <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 mt-2">
              {photoResults.map((p) => (
                <button type="button" key={p.id} onClick={() => setForm({ ...form, cover_image: p.url })}
                  className={`aspect-[4/3] rounded-lg overflow-hidden border-2 ${form.cover_image === p.url ? 'border-terra' : 'border-transparent'}`}>
                  <img src={p.thumb} alt={p.alt} className="w-full h-full object-cover" />
                </button>
              ))}
            </div>
          )}
          <Input value={form.cover_image} onChange={(e) => setForm({ ...form, cover_image: e.target.value })} placeholder={t('settings.pasteUrl')} className="bg-cream-pale border-ink-charcoal/20 text-ink-deep mt-2" />
        </div>

        {/* Group links — the same two fields the creation page asks for, so a
            trip is created and edited with exactly the same form. */}
        <div className="space-y-4 pt-4 border-t border-ink-charcoal/15">
          <p className="tt-label text-ink-deep/40">{t('newGathering.optionalLinks')}</p>
          <div className="space-y-2">
            <Label className="text-ink-deep flex items-center gap-1.5">
              <MessageCircle className="w-3.5 h-3.5" /> {t('newGathering.whatsapp')}
              <span className="text-ink-deep/40 font-normal">({t('common.optional')})</span>
            </Label>
            <Input
              value={form.whatsapp_url}
              onChange={(e) => setForm({ ...form, whatsapp_url: e.target.value })}
              placeholder="https://chat.whatsapp.com/..."
              type="url"
              className="bg-cream-pale border-ink-charcoal/20 text-ink-deep"
            />
          </div>
          <div className="space-y-2">
            <Label className="text-ink-deep flex items-center gap-1.5">
              <Music className="w-3.5 h-3.5" /> {t('newGathering.music')}
              <span className="text-ink-deep/40 font-normal">({t('common.optional')})</span>
            </Label>
            <Input
              value={form.music_url}
              onChange={(e) => setForm({ ...form, music_url: e.target.value })}
              placeholder="https://open.spotify.com/playlist/..."
              type="url"
              className="bg-cream-pale border-ink-charcoal/20 text-ink-deep"
            />
          </div>
        </div>
        <div className="flex items-center gap-3 pt-2">
          <Button type="button" variant="ghost" onClick={() => setEditing(false)}>{t('common.cancel')}</Button>
          <Button type="submit" disabled={saving}>
            {saving ? <Loader2 className="animate-spin" /> : <Check />}
            {t('settings.saveChanges')}
          </Button>
          {saved && <span className="inline-flex items-center gap-1 text-sm text-terra-deep font-semibold"><Check className="w-4 h-4" /> {t('settings.saved')}</span>}
        </div>
      </form>
      )}

      {/* Payments — the gathering-level financial switch: finalizing the trip
          takes it out of the outstanding balances on Home and out of everyone's
          profile summary, and stays reversible. */}
      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <Wallet className="w-5 h-5 text-terra-deep" />
          <h3 className="font-display text-xl font-bold text-ink-deep">{t('settings.payments')}</h3>
        </div>
        <p className="text-sm text-ink-deep/60">{t('settings.paymentsDesc')}</p>
        <SettleGatheringBar canManage={canEdit} />
      </section>

      {/* Archive ritual — closing the trip moves it into the Archived list on
          Home, keeping every record. */}
      <GatheringLifecycleCard canManage={canEdit} />

      {/* Danger zone — owner only. Cascading delete of the gathering and all
          its records, behind an explicit confirmation dialog that names the
          gathering being deleted. */}
      {isOwner && (
        <>
          <section className="tt-card p-6 border-destructive/30">
            <div className="flex items-center gap-2 mb-3">
              <AlertTriangle className="w-5 h-5 text-destructive" />
              <h3 className="font-display text-xl font-bold text-ink-deep">{t('settings.dangerZone')}</h3>
            </div>
            <p className="text-sm text-ink-deep/60 mb-4">{t('settings.dangerDesc')}</p>
            <Button variant="destructive" onClick={() => setDeleteOpen(true)} className="rounded-full">
              <Trash2 /> {t('settings.deleteGathering')}
            </Button>
          </section>

          <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
            <AlertDialogContent className="bg-card">
              <AlertDialogHeader>
                <AlertDialogTitle>{t('settings.deleteConfirm', { name: gathering.name })}</AlertDialogTitle>
                <AlertDialogDescription>
                  {t('settings.deleteConfirmDesc', { name: gathering.name })}
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel disabled={deleting}>{t('common.cancel')}</AlertDialogCancel>
                <AlertDialogAction
                  onClick={handleDeleteGathering}
                  disabled={deleting}
                  className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                >
                  {deleting ? <Loader2 className="animate-spin" /> : <Trash2 />}
                  {t('settings.deleteGathering')}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </>
      )}
    </div>
  );
}