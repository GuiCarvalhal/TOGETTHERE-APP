import React, { useEffect, useMemo, useState } from 'react';
import { base44 } from '@/api/base44Client';
import { DialogFooter } from '@/components/ui/dialog';
import FormSheet from '@/components/tt/FormSheet';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  computeUnitAmounts, expandUnitAmountsToMembers, reconstructEditSelection,
  buildSplitUnits, legacyViewerAllocationIds, participantMembers, EXPENSE_CATEGORIES, COMMON_CURRENCIES,
} from '@/lib/gatheringHelpers';
import { useI18n } from '@/lib/i18n';
import useGatheringFamilies from '@/hooks/useGatheringFamilies';
import CurrencySelect from '@/components/expenses/CurrencySelect';
import SplitMethodTabs from '@/components/expenses/SplitMethodTabs';
import FamilySplitTable from '@/components/expenses/FamilySplitTable';
import AttachmentChip from '@/components/tt/AttachmentChip';
import PlaceAutocomplete from '@/components/journey/PlaceAutocomplete';
import { Loader2, Upload, X, Plus, Check, Trash2, AlertTriangle, Camera } from 'lucide-react';

// Per-user, per-gathering split preferences (last split method + selected split
// units + their fractions + currency) so the next expense in the SAME trip is
// preselected the way the user last filed it. Scoped to the current user and
// gathering — never shared across users or trips on the same browser. Written
// only after a successful save.
const PREFS_KEY = (uid, gid) => `tt-exp-prefs-u:${uid}:g:${gid}`;
function readPrefs(uid, gid) {
  if (!uid || !gid) return null;
  try { return JSON.parse(localStorage.getItem(PREFS_KEY(uid, gid)) || 'null'); } catch { return null; }
}
function writePrefs(uid, gid, p) {
  if (!uid || !gid) return;
  try { localStorage.setItem(PREFS_KEY(uid, gid), JSON.stringify(p)); } catch {}
}

// `initial` optionally prefills a NEW expense (e.g. from an imported bank
// transaction). It never overrides an existing expense being edited.
export default function ExpenseForm({ gatheringId, members, currentMember, expense, splits, baseCurrency, initial, onClose, onSaved, onDelete }) {
  const { t, fmt } = useI18n();
  const participants = participantMembers(members);
  const isEdit = !!expense;
  const userId = currentMember?.user_id || '';
  const prefs = useMemo(() => (!isEdit && userId ? readPrefs(userId, gatheringId) : null), [isEdit, userId, gatheringId]);

  // Eligibility: the initial payer must be a current participant. A saved
  // payer who is now a Viewer is not eligible, so fall back to the current
  // member (or the first participant) instead of preselecting a viewer — the
  // legacy-viewer guard below blocks the save regardless.
  const eligibleInitialPayer = (mid) => participants.some((m) => m.id === mid);
  const [form, setForm] = useState({
    title: expense?.title || initial?.title || '',
    amount: expense?.amount || initial?.amount || '',
    currency: expense?.currency || initial?.currency || prefs?.currency || 'USD',
    category: expense?.category || initial?.category || 'other',
    split_method: expense?.split_method || prefs?.split_method || 'equal',
    payer_member_id: (isEdit && expense?.payer_member_id && eligibleInitialPayer(expense.payer_member_id))
      ? expense.payer_member_id
      : (currentMember?.id || participants[0]?.id || ''),
    date: expense?.date || initial?.date || new Date().toISOString().slice(0, 10),
    receipt: expense?.receipt || '',
    place_name: expense?.place_name || '',
    place_photo: expense?.place_photo || '',
  });

  // Legacy viewer guard: if an existing expense has a split (or payer) for a
  // member who is now a Viewer, block the save and show an actionable warning.
  // The viewer cannot be represented in the participant-only split picker, so
  // saving would silently drop their allocation and redistribute the total.
  // Instead the edit is refused — records stay unchanged until the owner
  // changes the member's role back to Member (or the user cancels).
  const legacy = useMemo(
    () => (isEdit ? legacyViewerAllocationIds(participants, splits, expense?.payer_member_id) : { hasLegacy: false, viewerSplitIds: [], viewerPayerId: null }),
    [isEdit, participants, splits, expense]
  );
  const legacyNames = useMemo(() => {
    if (!legacy.hasLegacy) return [];
    const ids = new Set([...legacy.viewerSplitIds, ...(legacy.viewerPayerId ? [legacy.viewerPayerId] : [])]);
    return (members || []).filter((m) => ids.has(m.id)).map((m) => m.full_name || 'A member');
  }, [legacy, members]);
  const [selected, setSelected] = useState(null); // unit keys; null = pending init
  const [inputs, setInputs] = useState({});
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [scanNote, setScanNote] = useState('');
  // Families come from the same hook the expenses data layer uses, so a
  // household is resolved identically when saving a split and when reporting.
  const participantUids = participants.map((m) => m.user_id).filter(Boolean);
  const { families, loaded: familiesLoaded } = useGatheringFamilies(participantUids);

  const groupedUnits = useMemo(() => buildSplitUnits(participants, families), [participants, families]);
  const editRecon = useMemo(
    () => (isEdit ? reconstructEditSelection(participants, families, splits, expense?.split_method) : null),
    [isEdit, participants, families, splits, expense]
  );
  const units = isEdit ? (editRecon?.units || groupedUnits) : groupedUnits;

  // Initialize the split selection once family info is available (so family unit
  // keys are known). Runs once — guarded by `selected === null`.
  useEffect(() => {
    if (selected !== null) return;
    if (!familiesLoaded) return;
    if (isEdit && editRecon) {
      setSelected(editRecon.selected);
      setInputs(editRecon.inputs);
    } else {
      const validKeys = new Set(groupedUnits.map((u) => u.key));
      let sel = (prefs?.selected || []).filter((k) => validKeys.has(k));
      if (!sel.length) sel = groupedUnits.map((u) => u.key);
      const inp = {};
      Object.entries(prefs?.inputs || {}).forEach(([k, v]) => { if (validKeys.has(k)) inp[k] = v; });
      setSelected(sel);
      setInputs(inp);
    }
  }, [familiesLoaded, selected, isEdit, editRecon, groupedUnits, prefs]);

  const total = Number(form.amount) || 0;
  const selectedKeys = selected || [];
  const unitAmounts = computeUnitAmounts(form.split_method, total, selectedKeys, inputs, units);
  const memberAmounts = expandUnitAmountsToMembers(units, unitAmounts);
  const sumSplits = Object.values(memberAmounts).reduce((a, b) => a + b, 0);
  const balanced = Math.abs(sumSplits - total) < 0.02;

  function toggleUnit(key, force) {
    setSelected((cur) => {
      const list = cur || [];
      const has = list.includes(key);
      const next = force === undefined ? !has : force;
      return next ? (has ? list : [...list, key]) : list.filter((x) => x !== key);
    });
  }
  function setUnitInput(key, val) {
    setInputs((cur) => ({ ...cur, [key]: val }));
  }

  // Photograph (or pick) a receipt: the photo is uploaded once and becomes the
  // expense's receipt, then the reading function fills the form with what the
  // receipt says. Whoever took the photo is almost always the payer, so that is
  // preselected — the fields stay fully editable afterwards.
  async function scanReceipt(file) {
    setUploading(true);
    setScanning(true);
    setScanNote('');
    try {
      const { file_url } = await base44.integrations.Core.UploadPublicFile({ file });
      setForm((f) => ({ ...f, receipt: file_url }));
      const res = await base44.functions.invoke('scanReceipt', { receipt_url: file_url });
      const draft = (res.data || res)?.draft;
      if (!draft) throw new Error('empty');
      const mine = currentMember?.id && eligibleInitialPayer(currentMember.id) ? currentMember.id : '';
      setForm((f) => ({
        ...f,
        title: draft.title || f.title,
        amount: draft.amount ? String(draft.amount) : f.amount,
        currency: draft.currency || f.currency,
        date: draft.date || f.date,
        category: draft.category || f.category,
        payer_member_id: mine || f.payer_member_id,
      }));
      setScanNote(draft.amount || draft.title ? t('expenseForm.scanReceiptDone') : t('expenseForm.scanReceiptFailed'));
    } catch {
      setScanNote(t('expenseForm.scanReceiptFailed'));
    } finally {
      setScanning(false);
      setUploading(false);
    }
  }

  async function uploadReceipt(file) {
    setUploading(true);
    try {
      const { file_url } = await base44.integrations.Core.UploadPublicFile({ file });
      setForm((f) => ({ ...f, receipt: file_url }));
    } finally {
      setUploading(false);
    }
  }

  // Resolve a Google Places photo for an optional expense place and persist the
  // URL on the expense so cards never fetch at render. Reuses the agent place
  // photo resolver (searchPlacePhotos -> UploadPublicFile). On edit the existing
  // place_photo is preserved unless the user picks a different place.
  async function resolvePlacePhoto(place) {
    if (!place?.name) { setForm((f) => ({ ...f, place_photo: '' })); return; }
    setUploading(true);
    try {
      const res = await base44.functions.invoke('resolveAgentPlacePhoto', { name: place.name, address: place.address || '' });
      const data = res.data || res;
      setForm((f) => ({ ...f, place_name: place.name, place_photo: data.photo_url || '' }));
    } catch {
      setForm((f) => ({ ...f, place_name: place.name, place_photo: '' }));
    } finally {
      setUploading(false);
    }
  }

  async function handleSave(e) {
    e.preventDefault();
    if (legacy.hasLegacy) return; // blocked — actionable warning shown below
    if (!form.title.trim() || !form.amount || !form.payer_member_id) return;
    if (!balanced && form.split_method === 'custom') {
      alert(t('expenseForm.customMismatch'));
      return;
    }
    setSaving(true);
    try {
      const expensePayload = {
        payer_member_id: form.payer_member_id,
        title: form.title.trim(),
        amount: Number(form.amount),
        currency: form.currency,
        split_method: form.split_method,
        category: form.category,
        receipt: form.receipt,
        place_name: form.place_name.trim(),
        place_photo: form.place_photo,
        date: form.date,
        display_currency: baseCurrency || '',
      };
      // Expand selected units to per-member splits (one per member). Family
      // members each receive their equal portion of the family's single unit
      // share, so the existing per-person balance math is unchanged.
      const splitInputs = [];
      selectedKeys.forEach((key) => {
        const u = units.find((x) => x.key === key);
        if (!u) return;
        // The row's count (shares, or people) is whatever the user typed; the
        // saved share keeps it so reopening the expense reproduces the same
        // distribution instead of falling back to the household size.
        const typed = Number(inputs[key]);
        const share = form.split_method === 'by_share'
          ? (Number.isFinite(typed) && typed > 0 ? typed : 1)
          : form.split_method === 'by_people'
            ? (Number.isFinite(typed) && typed > 0 ? typed : u.members.length)
            : 1;
        u.members.forEach((m) => {
          splitInputs.push({
            member_id: m.id,
            amount: Math.round((memberAmounts[m.id] || 0) * 100) / 100,
            share,
          });
        });
      });
      let savedExpense = null;
      if (expense) {
        await base44.functions.invoke('updateExpense', { gathering_id: gatheringId, expense_id: expense.id, expense: expensePayload, splits: splitInputs });
        savedExpense = { id: expense.id };
      } else {
        const res = await base44.functions.invoke('createExpense', { gathering_id: gatheringId, expense: expensePayload, splits: splitInputs });
        savedExpense = (res.data || res)?.expense || null;
      }
      // Remember the last split method + selected units + their fractions as
      // this user's default for this gathering. NEW expenses only: an existing
      // expense keeps the distribution it was saved with, and editing it never
      // rewrites anyone's default.
      if (!isEdit && userId && gatheringId) {
        writePrefs(userId, gatheringId, {
          split_method: form.split_method,
          selected: selectedKeys,
          inputs,
          currency: form.currency,
        });
      }
      onSaved(savedExpense);
      onClose();
    } catch (err) {
      alert(err.message || t('expenseForm.couldNotSave'));
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!confirm(t('recentlyDeleted.expenseConfirm'))) return;
    setDeleting(true);
    try {
      await onDelete();
      onClose();
    } catch (err) {
      alert(err.message || t('expenseForm.couldNotDelete'));
    } finally {
      setDeleting(false);
    }
  }

  const currencyOptions = [...new Set([(form.currency || 'USD').toUpperCase(), ...COMMON_CURRENCIES])];

  return (
    <FormSheet open onOpenChange={(o) => { if (!o) onClose(); }} title={expense ? t('expenseForm.editExpense') : t('expenseForm.addExpense')}>
      <form onSubmit={handleSave} className="space-y-4">
        {legacy.hasLegacy && (
          <div className="rounded-xl border border-terra/40 bg-terra/10 p-3.5 space-y-1.5">
            <div className="flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-terra-deep shrink-0 mt-0.5" />
              <div className="min-w-0">
                <p className="text-sm font-semibold text-ink-deep">{t('expenseForm.legacyWarning')}</p>
                <p className="text-xs text-ink-deep/70 mt-0.5 leading-relaxed">
                  {t('expenseForm.legacyWarningBody', { names: legacyNames.join(', ') })}
                </p>
              </div>
            </div>
          </div>
        )}
        {!isEdit && (
          <div className="rounded-xl border border-dashed border-ink-charcoal/30 bg-cream-pale/60 p-3 space-y-2">
            <label className={`inline-flex items-center justify-center gap-2 w-full min-h-[48px] rounded-lg bg-terra text-cream font-semibold text-sm cursor-pointer hover:bg-terra-deep transition-colors${scanning ? ' opacity-70 pointer-events-none' : ''}`}>
              {scanning ? <Loader2 className="w-4 h-4 animate-spin" /> : <Camera className="w-4 h-4" />}
              {scanning ? t('expenseForm.scanningReceipt') : t('expenseForm.scanReceipt')}
              <input
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                onChange={(e) => { const f = e.target.files?.[0]; if (f) scanReceipt(f); e.target.value = ''; }}
              />
            </label>
            <p className="text-[0.6875rem] text-ink-deep/55 text-center leading-relaxed">
              {scanNote || t('expenseForm.scanReceiptHint')}
            </p>
          </div>
        )}
        <div className="space-y-2">
          <Label className="text-ink-deep">{t('expenseForm.title')}</Label>
          <Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder={t('expenseForm.titlePlaceholder')} required className="bg-cream-pale border-ink-charcoal/20 text-ink-deep" />
        </div>
        <div className="grid grid-cols-2 gap-3 [&>*]:min-w-0">
          <div className="space-y-2">
            <Label className="text-ink-deep">{t('expenseForm.amount')}</Label>
            <Input type="number" step="0.01" min="0" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} placeholder={t('expenseForm.amountPlaceholder')} required className="bg-cream-pale border-ink-charcoal/20 text-ink-deep" />
          </div>
          <div className="space-y-2">
            <Label className="text-ink-deep">{t('expenseForm.currency')}</Label>
            <CurrencySelect value={(form.currency || 'USD').toUpperCase()} onChange={(v) => setForm({ ...form, currency: v })} options={currencyOptions} triggerClass="w-full h-11" />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3 [&>*]:min-w-0">
          <div className="space-y-2">
            <Label className="text-ink-deep">{t('expenseForm.paidBy')}</Label>
            <Select value={form.payer_member_id} onValueChange={(v) => setForm({ ...form, payer_member_id: v })}>
              <SelectTrigger className="bg-cream-pale border-ink-charcoal/20 text-ink-deep h-11"><SelectValue /></SelectTrigger>
              <SelectContent>
                {participants.map((m) => <SelectItem key={m.id} value={m.id}>{m.full_name || t('account.member')}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label className="text-ink-deep">{t('expenseForm.category')}</Label>
            <Select value={form.category} onValueChange={(v) => setForm({ ...form, category: v })}>
              <SelectTrigger className="bg-cream-pale border-ink-charcoal/20 text-ink-deep h-11"><SelectValue /></SelectTrigger>
              <SelectContent>
                {EXPENSE_CATEGORIES.map((c) => <SelectItem key={c.key} value={c.key}>{t('expenseCategories.' + c.key)}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        </div>
        <div className="space-y-2">
          <Label className="text-ink-deep">{t('expenseForm.place')}</Label>
          <PlaceAutocomplete
            value={form.place_name}
            onText={(v) => setForm((f) => ({ ...f, place_name: v, place_photo: '' }))}
            onSelect={(place) => resolvePlacePhoto(place)}
            placeholder={t('expenseForm.placePlaceholder')}
            className="bg-cream-pale border-ink-charcoal/20 text-ink-deep"
          />
          {form.place_photo && (
            <p className="text-xs text-ink-deep/50">{t('expenseForm.placePhotoNote')}</p>
          )}
        </div>
        <div className="space-y-2">
          <Label className="text-ink-deep">{t('expenseForm.splitMethod')}</Label>
          <SplitMethodTabs value={form.split_method} onChange={(v) => setForm({ ...form, split_method: v })} />
        </div>
        <div className="space-y-2">
          <Label className="text-ink-deep">{t('expenseForm.splitBetween')}</Label>
          {selected === null ? (
            <div className="space-y-2">
              <div className="tt-skeleton h-11 w-full rounded-lg" />
              <div className="tt-skeleton h-11 w-full rounded-lg" />
            </div>
          ) : (
            <>
              <FamilySplitTable
                units={units}
                selected={selectedKeys}
                inputs={inputs}
                splitMethod={form.split_method}
                unitAmounts={unitAmounts}
                currency={form.currency}
                onToggleUnit={toggleUnit}
                onSetUnitInput={setUnitInput}
              />
              <p className={`text-xs ${balanced ? 'text-ink-deep/50' : 'text-terra-deep'}`}>
                {balanced ? t('expenseForm.splitsSum', { amount: fmt.formatCurrency(total, form.currency) }) : t('expenseForm.splitsSumAdjust', { sum: fmt.formatCurrency(sumSplits, form.currency), total: fmt.formatCurrency(total, form.currency) })}
              </p>
            </>
          )}
        </div>
        <div className="space-y-2">
          <Label className="text-ink-deep">{t('expenseForm.receipt')}</Label>
          <div className="flex flex-wrap items-center gap-2">
            {form.receipt && <AttachmentChip url={form.receipt} onRemove={() => setForm((f) => ({ ...f, receipt: '' }))} />}
            <label className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[44px] rounded-lg border border-dashed border-ink-charcoal/30 text-xs text-ink-deep/70 cursor-pointer hover:bg-cream-pale">
              {uploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
              {form.receipt ? t('expenseForm.replace') : t('expenseForm.upload')}
              <input type="file" className="hidden" onChange={(e) => e.target.files?.[0] && uploadReceipt(e.target.files[0])} />
            </label>
          </div>
        </div>
        <DialogFooter className="pt-2 gap-2 flex-wrap">
          {expense && onDelete && (
            <Button type="button" variant="destructive" onClick={handleDelete} disabled={deleting} className="mr-auto">
              {deleting ? <Loader2 className="animate-spin" /> : <Trash2 />}
              {t('common.delete')}
            </Button>
          )}
          <Button type="button" variant="outline" onClick={onClose}><X /> {t('common.cancel')}</Button>
          <Button type="submit" disabled={saving || legacy.hasLegacy}>
            {saving ? <Loader2 className="animate-spin" /> : expense ? <Check /> : <Plus />}
            {expense ? t('common.saveChanges') : t('expenseForm.addExpense')}
          </Button>
        </DialogFooter>
      </form>
    </FormSheet>
  );
}