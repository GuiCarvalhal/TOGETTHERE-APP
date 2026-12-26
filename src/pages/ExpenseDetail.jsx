import React, { useEffect, useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { base44 } from '@/api/base44Client';
import { useExpensesData } from '@/hooks/useExpensesData';
import { EXPENSE_CATEGORIES, canSeeExpenses, isParticipant } from '@/lib/gatheringHelpers';
import DetailActionBar from '@/components/tt/DetailActionBar';
import ExpenseForm from '@/components/expenses/ExpenseForm';
import LinkJourneyItemsSheet from '@/components/expenses/LinkJourneyItemsSheet';
import { Button } from '@/components/ui/button';
import UnitIdentity from '@/components/expenses/UnitIdentity';
import AttachmentChip from '@/components/tt/AttachmentChip';
import { Image } from '@/components/ui/image';
import Skeleton from '@/components/tt/Skeleton';
import { useI18n } from '@/lib/i18n';
import { softDeleteFields, restoreFields } from '@/lib/softDelete';
import { useToast } from '@/components/ui/use-toast';
import { ToastAction } from '@/components/ui/toast';
import { Receipt, UtensilsCrossed, Hotel, Car, Compass, MapPin, Link2, Pencil, Trash2, Loader2 } from 'lucide-react';

const CAT_ICON = { food: UtensilsCrossed, lodging: Hotel, transport: Car, activities: Compass, other: Receipt };
const CAT_COLOR = Object.fromEntries(EXPENSE_CATEGORIES.map((c) => [c.key, c.color]));
const isImg = (u) => /\.(jpe?g|png|webp|gif|avif)(\?|$)/i.test(u || '');

// Full-page expense detail — the same structural pattern as the Journey item
// detail: sticky action bar (back / open gathering / edit / delete), a hero
// card, then one section per fact. Permissions are unchanged from the list:
// owner + admin can always edit, a member only the expenses they paid.
export default function ExpenseDetail() {
  const { expenseId } = useParams();
  const d = useExpensesData();
  const navigate = useNavigate();
  const { t, fmt } = useI18n();
  const { toast } = useToast();
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [linkOpen, setLinkOpen] = useState(false);
  const [linkedIds, setLinkedIds] = useState([]);
  const [linkedItems, setLinkedItems] = useState([]);

  const { gatheringId, members, currentMember, role, memberById, splitsByExpense, displayFor, splitInBase, baseCurrency, setFab } = d;
  const exp = d.expenseById[expenseId];

  useEffect(() => { setFab(null); return () => setFab(null); }, [setFab]);

  // Journey segments this expense belongs to (written from either side), and
  // then the segments themselves for the summary card below.
  useEffect(() => {
    setLinkedIds(exp?.journey_item_ids || []);
  }, [exp?.id, (exp?.journey_item_ids || []).join(',')]);

  useEffect(() => {
    if (!linkedIds.length || !gatheringId) { setLinkedItems([]); return; }
    let active = true;
    base44.entities.JourneyItem.filter({ gathering_id: gatheringId })
      .then((rows) => {
        if (!active) return;
        const list = Array.isArray(rows) ? rows : (rows?.items || []);
        setLinkedItems(list.filter((i) => linkedIds.includes(i.id) && i.is_deleted !== true));
      })
      .catch(() => { if (active) setLinkedItems([]); });
    return () => { active = false; };
  }, [linkedIds.join(','), gatheringId]);

  const back = () => {
    if (window.history.state && window.history.state.idx > 0) navigate(-1);
    else navigate(`/gathering/${gatheringId}/expenses`);
  };
  const openExpenses = () => navigate(`/gathering/${gatheringId}/expenses`);

  if (!canSeeExpenses(role)) {
    return (
      <div className="space-y-4">
        <DetailActionBar onBack={back} onOpenGathering={openExpenses} />
        <div className="tt-card-hairline p-10 text-center max-w-md mx-auto">
          <Receipt className="w-10 h-10 text-terra mx-auto mb-4" />
          <p className="font-display text-2xl mb-2 text-ink-deep">{t('expenses.viewersExcluded')}</p>
          <p className="text-ink-deep/60 text-sm">{t('expenses.viewersExcludedBody')}</p>
        </div>
      </div>
    );
  }

  if (d.loading) {
    return (
      <div className="space-y-4">
        <DetailActionBar onBack={back} onOpenGathering={openExpenses} />
        <div className="tt-card-hairline p-4 space-y-4">
          <Skeleton className="h-12 w-12 rounded-xl" />
          <Skeleton className="h-7 w-2/3" tone="cream" />
          <Skeleton className="h-4 w-1/2" tone="cream" />
        </div>
        <div className="tt-card-hairline p-4 space-y-3">
          <Skeleton className="h-4 w-1/3" tone="cream" />
          <Skeleton className="h-24 w-full rounded-xl" tone="cream" />
        </div>
      </div>
    );
  }

  if (d.error || !exp) {
    return (
      <div className="space-y-4">
        <DetailActionBar onBack={back} onOpenGathering={openExpenses} />
        <div className="tt-card-hairline p-10 text-center max-w-md mx-auto">
          <Receipt className="w-10 h-10 text-terra mx-auto mb-4" />
          <p className="font-display text-2xl mb-2 text-ink-deep">{t('expenseDetail.notFound')}</p>
          <p className="text-ink-deep/60 text-sm">{t('expenseDetail.notFoundBody')}</p>
        </div>
      </div>
    );
  }

  const canEdit = role === 'owner' || role === 'admin' || (role === 'member' && exp.payer_member_id === currentMember?.id);
  const splits = splitsByExpense[exp.id] || [];
  const payer = memberById[exp.payer_member_id];
  const displayPayer = payer && isParticipant(payer.role) ? payer : null;
  const splitRows = splits
    .map((s) => ({ split: s, member: memberById[s.member_id] }))
    .filter((r) => r.member && isParticipant(r.member.role));
  // Rows are expense PARTIES, not people: a household with 2+ participants is
  // ONE row whose members' splits are summed, so a family's cost is never read
  // person by person — the same unit rule the expense form uses to pick who
  // shares. Someone outside a family stays their own row.
  const unitRows = [];
  const rowByKey = {};
  splitRows.forEach(({ split, member }) => {
    const unit = d.unitOf?.(member.id) || null;
    const key = unit?.key || member.id;
    if (!rowByKey[key]) {
      rowByKey[key] = { key, unit, members: [], amount: 0 };
      unitRows.push(rowByKey[key]);
    }
    rowByKey[key].members.push(member);
    rowByKey[key].amount += splitInBase(split);
  });
  const disp = displayFor(exp);
  const CatIcon = CAT_ICON[exp.category] || Receipt;
  const catColor = CAT_COLOR[exp.category] || '#7a8290';
  const splitMethod = t('splitMethods.' + exp.split_method) || t('expenseCard.split');

  // Undo outlives this page (we navigate back to the list right after
  // deleting), so it restores by id and never depends on local state.
  async function undoDelete(title) {
    try {
      await base44.entities.Expense.update(expenseId, restoreFields());
      toast({ title: t('recentlyDeleted.restored'), description: t('recentlyDeleted.restoredDesc', { title }) });
    } catch (e) {
      toast({ variant: 'destructive', title: t('recentlyDeleted.restoreFailed'), description: e?.message });
    }
  }

  async function handleDelete() {
    if (!confirm(t('recentlyDeleted.expenseConfirm'))) return;
    setDeleting(true);
    try {
      await base44.entities.Expense.update(exp.id, softDeleteFields(currentMember?.user_id));
      const title = exp.title || t('common.untitled');
      toast({
        title: t('recentlyDeleted.expenseDeleted'),
        description: t('recentlyDeleted.expenseDeletedDesc', { title }),
        duration: 10000,
        action: (
          <ToastAction altText={t('recentlyDeleted.undo')} onClick={() => undoDelete(title)}>
            {t('recentlyDeleted.undo')}
          </ToastAction>
        ),
      });
      navigate(`/gathering/${gatheringId}/expenses`);
    } catch (e) {
      toast({ variant: 'destructive', title: t('expenseDetail.deleteFailed'), description: e?.message || t('common.error') });
      setDeleting(false);
    }
  }

  return (
    <div>
      <DetailActionBar
        onBack={back}
        onOpenGathering={openExpenses}
        actions={isParticipant(role) ? (
          <>
            {/* Linking lives in the action bar, both directions: this one attaches
                the expense to journey segments, the segment page has its own. */}
            <Button variant="secondary" size="sm" onClick={() => setLinkOpen(true)} className="shrink-0">
              <Link2 />
              <span className="hidden sm:inline">{t('expenseDetail.linkJourney')}</span>
            </Button>
            {canEdit && (
              <Button variant="secondary" size="sm" onClick={() => setEditing(true)} className="shrink-0">
                <Pencil />
                <span className="hidden sm:inline">{t('detailActionBar.edit')}</span>
              </Button>
            )}
            {canEdit && (
              <Button variant="destructive" size="icon" onClick={handleDelete} disabled={deleting} aria-label={t('detailActionBar.delete')} className="shrink-0">
                {deleting ? <Loader2 className="animate-spin" /> : <Trash2 />}
              </Button>
            )}
          </>
        ) : undefined}
      />

      <div className="mt-5 space-y-4">
        {/* Hero */}
        <div className="tt-card-hairline p-4">
          <div className="flex items-start gap-4">
            <div className="w-14 h-14 rounded-2xl flex items-center justify-center shrink-0 text-white" style={{ backgroundColor: catColor }}>
              <CatIcon className="w-7 h-7" strokeWidth={2} />
            </div>
            <div className="min-w-0">
              <span className="tt-label" style={{ color: catColor }}>{t('expenseCategories.' + exp.category)}</span>
              <h1 className="font-display text-2xl font-bold text-ink-deep leading-tight tt-text-balance">{exp.title}</h1>
            </div>
          </div>
        </div>

        {/* Amount — converted value first, then the original + how it was split */}
        <div className="tt-card-hairline p-4">
          <p className="tt-label text-ink-deep/40 mb-1">{t('expenseDetail.amount')}</p>
          <p className="font-display text-3xl font-bold text-ink-deep leading-none">{fmt.formatCurrency(disp.amount, disp.currency)}</p>
          <div className="mt-3 pt-3 border-t border-ink-charcoal/10 space-y-1 text-xs text-ink-deep/60">
            <p>{t('expenseDetail.original', { amount: fmt.formatCurrency(exp.amount, exp.currency || 'USD') })}</p>
            <p>{t('expenseDetail.splitMethod', { method: splitMethod })}</p>
            {exp.date && <p>{t('expenseDetail.date')}: {fmt.formatDate(exp.date, { month: 'long', day: 'numeric', year: 'numeric' })}</p>}
          </div>
        </div>

        {/* Paid by */}
        <div className="tt-card-hairline p-4">
          <p className="tt-label text-ink-deep/40 mb-2.5">{t('expenseDetail.paidBy')}</p>
          {displayPayer ? (
            // A payer inside a family is that family — the household is the
            // party that paid, not one of its members.
            <UnitIdentity unit={d.unitOf?.(displayPayer.id) || null} members={[displayPayer]} size="sm" />
          ) : (
            <p className="text-sm text-ink-deep/50">—</p>
          )}
        </div>

        {/* Split between */}
        <div className="tt-card-hairline p-4">
          <div className="flex items-center justify-between mb-2.5">
            <p className="tt-label text-ink-deep/40">{t('expenseDetail.split')}</p>
            {unitRows.length > 0 && <span className="text-xs text-ink-deep/45">{t('expenseDetail.splitUnits', { count: unitRows.length })}</span>}
          </div>
          {unitRows.length > 0 ? (
            <ul className="space-y-2.5">
              {unitRows.map((row) => (
                <li key={row.key} className="flex items-center gap-3">
                  <UnitIdentity unit={row.unit} members={row.members} />
                  <span className="text-sm font-semibold text-ink-deep whitespace-nowrap shrink-0">
                    {fmt.formatCurrency(row.amount, baseCurrency)}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-ink-deep/50">{t('expenseDetail.noSplit')}</p>
          )}
        </div>

        {/* Journey segments — the same link, seen from the expense's side */}
        <div className="tt-card-hairline p-4">
          <div className="flex items-center justify-between mb-2.5">
            <p className="tt-label text-ink-deep/40">{t('expenseDetail.journey')}</p>
            {linkedItems.length > 0 && (
              <span className="text-xs text-ink-deep/45">{t('expenseDetail.journeyCount', { count: linkedItems.length })}</span>
            )}
          </div>
          {linkedItems.length > 0 ? (
            <ul className="space-y-2">
              {linkedItems.map((it) => (
                <li key={it.id}>
                  <Link to={`/gathering/${gatheringId}/journey/${it.id}`} className="flex items-center gap-2 text-sm text-ink-deep hover:text-terra-deep min-w-0">
                    <MapPin className="w-4 h-4 text-terra-coral shrink-0" />
                    <span className="truncate flex-1 min-w-0">{it.title}</span>
                    {it.start_datetime && (
                      <span className="text-xs text-ink-deep/45 shrink-0">{fmt.formatDate(it.start_datetime.slice(0, 10), { month: 'short', day: 'numeric' })}</span>
                    )}
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-ink-deep/50">{t('expenseDetail.journeyEmpty')}</p>
          )}
        </div>

        {/* Receipt */}
        {exp.receipt && (
          <div className="tt-card-hairline p-4">
            <p className="tt-label text-ink-deep/40 mb-2.5">{t('expenseDetail.receipt')}</p>
            {isImg(exp.receipt) ? (
              <a href={exp.receipt} target="_blank" rel="noopener noreferrer" className="block aspect-[16/9] rounded-xl overflow-hidden border border-ink-charcoal/10 bg-cream-pale">
                <Image src={exp.receipt} alt={t('expenseDetail.receipt')} className="w-full h-full object-cover" fittingType="fill" />
              </a>
            ) : (
              <AttachmentChip url={exp.receipt} />
            )}
          </div>
        )}

        {editing && (
          <ExpenseForm
            gatheringId={gatheringId}
            members={members}
            currentMember={currentMember}
            expense={exp}
            splits={splits}
            baseCurrency={baseCurrency}
            onClose={() => setEditing(false)}
            onSaved={() => { setEditing(false); d.reload(); }}
          />
        )}

        <LinkJourneyItemsSheet
          open={linkOpen}
          onOpenChange={setLinkOpen}
          gatheringId={gatheringId}
          expense={exp}
          onChanged={(next) => { setLinkedIds(next); d.reload(); }}
        />
      </div>
    </div>
  );
}