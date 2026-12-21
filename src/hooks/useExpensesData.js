import { useEffect, useState } from 'react';
import { base44 } from '@/api/base44Client';
import { useGathering } from '@/lib/gatheringContext';
import { computeBalances, settleUp, COMMON_CURRENCIES } from '@/lib/gatheringHelpers';
import { buildMemberUnits, unitMemberIdsOf } from '@/lib/familyUnits';
import useGatheringFamilies from '@/hooks/useGatheringFamilies';
import { useOfflineExpensesCache } from '@/lib/useOfflineSync';
import usePolling from '@/hooks/usePolling';

const LS_BASE = (gid) => `tt-exp-base-${gid}`;

// Shared expenses data layer for the three expense screens (home, Running
// Balance, Individual Statement). Loads expenses + splits + live exchange
// rates, derives the base/group currency (persisted per gathering, defaulting
// to the gathering's most common currency), and computes converted balances
// and settle-up transactions.
//
// Currency model (no USD round-trip at save; deterministic display):
//  - Canonical storage is the ORIGINAL entered amount + payment currency
//    (Expense.amount/currency) and per-person splits in that same currency
//    (ExpenseSplit.amount). Nothing is converted to USD when saving.
//  - At save time, createExpense also snapshots a display-currency amount
//    (Expense.display_amount / display_currency) using the live rate THEN, so
//    an old expense renders the same value forever — it never re-fetches a live
//    rate (no drift over time). Historical rows without a snapshot fall back.
//  - displayFor(expense) returns {amount, currency} applying, in order:
//      SAME-CURRENCY (payment === display) => original amount exactly, no
//        conversion, no round-trip;
//      SNAPSHOT (persisted display_amount in the current display currency) =>
//        the snapshot (no live rate);
//      FALLBACK => live USD conversion, or the original amount (in its own
//        currency) when rates are unavailable — the number is never mislabeled.
//  - splitInBase(split) is derived PROPORTIONALLY from its expense's base
//    amount, so a split and its expense always use the same rate and the
//    splits sum exactly to the expense's base amount (no mixed-rate /
//    double-conversion math; rounding happens only at the final balance).
export function useExpensesData() {
  const { gatheringId, members, currentMember, role, setFab } = useGathering();
  const [expenses, setExpenses] = useState([]);
  const [splits, setSplits] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [rates, setRates] = useState(null);
  const [ratesAsOf, setRatesAsOf] = useState(null);
  const [ratesLoading, setRatesLoading] = useState(false);
  const [ratesError, setRatesError] = useState(null);
  const [baseCurrency, setBaseCurrency] = useState(() => {
    try { return localStorage.getItem(LS_BASE(gatheringId)) || 'USD'; } catch { return 'USD'; }
  });

  async function load(silent) {
    if (!silent) { setLoading(true); setError(null); }
    try {
      const [es, sp] = await Promise.all([
        base44.entities.Expense.filter({ gathering_id: gatheringId }),
        base44.entities.ExpenseSplit.filter({ gathering_id: gatheringId }),
      ]);
      // Soft-deleted expenses live in Recently deleted: excluded from every
      // list, total, balance and family-unit calculation. Their splits are kept
      // untouched so a restore reintegrates them exactly as before.
      const active = es.filter((e) => e.is_deleted !== true);
      active.sort((a, b) => new Date(b.date || b.created_date) - new Date(a.date || a.created_date));
      setExpenses(active);
      setSplits(sp);
    } catch (e) {
      if (!silent) setError(e);
    } finally {
      if (!silent) setLoading(false);
    }
  }
  useEffect(() => { load(); }, [gatheringId]);
  usePolling(() => load(true), 25000);

  // Populate the offline cache from successfully loaded expenses. NEVER stores
  // for viewer role (shouldStoreExpenses guard inside saveExpenses).
  useOfflineExpensesCache({
    userId: currentMember?.user_id,
    gatheringId, role,
    expenses, error, loading,
  });

  async function loadRates() {
    setRatesLoading(true); setRatesError(null);
    try {
      const res = await base44.functions.invoke('getExchangeRates', {});
      const data = res.data || res;
      setRates(data.rates || null);
      setRatesAsOf(data.as_of || null);
    } catch (e) {
      setRatesError(e);
    } finally {
      setRatesLoading(false);
    }
  }
  useEffect(() => { loadRates(); }, []);

  // Default base currency to the gathering's most common currency, unless the
  // user has already chosen one (persisted). Does not override an explicit choice.
  useEffect(() => {
    if (!expenses.length) return;
    let stored = null;
    try { stored = localStorage.getItem(LS_BASE(gatheringId)); } catch {}
    if (stored) { if (stored !== baseCurrency) setBaseCurrency(stored); return; }
    const counts = {};
    expenses.forEach((e) => { const c = (e.currency || 'USD').toUpperCase(); counts[c] = (counts[c] || 0) + 1; });
    const mode = Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0];
    if (mode && mode !== baseCurrency) setBaseCurrency(mode);
  }, [expenses, gatheringId]);

  function changeBaseCurrency(c) {
    setBaseCurrency(c);
    try { localStorage.setItem(LS_BASE(gatheringId), c); } catch {}
  }

  const participantMembers = members.filter((m) => m.role === 'owner' || m.role === 'admin' || m.role === 'member');
  const memberById = Object.fromEntries(members.map((m) => [m.id, m]));
  const expenseById = Object.fromEntries(expenses.map((e) => [e.id, e]));

  // Family units: a household with 2+ participants is ONE expense unit, so its
  // share is never divided between its members on screen. Stored splits stay
  // per person (the balance engine needs them to sum to the expense), and every
  // person-facing number below is aggregated over the unit instead — which is
  // also what keeps the global close from counting a household's cost twice.
  const { families } = useGatheringFamilies(participantMembers.map((m) => m.user_id).filter(Boolean));
  const unitIndex = buildMemberUnits(participantMembers, families);

  const rateOf = (c) => (c === 'USD' ? 1 : rates?.[String(c).toUpperCase()]);

  // {amount, currency} to display for an expense. The currency always matches
  // the amount: same-currency/snapshot/live-success => base; fallback (rates
  // unavailable or unknown) => the original payment currency, so a fallback
  // number is never mislabeled as the base currency.
  const displayFor = (e) => {
    const cur = (e.currency || 'USD').toUpperCase();
    const base = baseCurrency.toUpperCase();
    if (cur === base) return { amount: Number(e.amount || 0), currency: base };
    if (e.display_amount != null && e.display_currency && e.display_currency.toUpperCase() === base) {
      return { amount: Number(e.display_amount), currency: base };
    }
    if (!rates) return { amount: Number(e.amount || 0), currency: cur };
    const rCur = rateOf(cur);
    const rBase = rateOf(base);
    if (rCur == null || rBase == null) return { amount: Number(e.amount || 0), currency: cur };
    return { amount: (Number(e.amount || 0) / rCur) * rBase, currency: base };
  };

  // Canonical display-currency amount for a single expense (see rules above).
  const expenseInBase = (e) => displayFor(e).amount;

  // A split's display-currency share, derived PROPORTIONALLY from its expense's
  // base amount so both use the same rate and the splits sum to the expense.
  const splitInBase = (s) => {
    const e = expenseById[s.expense_id];
    if (!e) return 0;
    const base = expenseInBase(e);
    const amt = Number(e.amount || 0);
    if (!amt) return 0;
    return (Number(s.amount || 0) / amt) * base;
  };

  const ratesAvailable = !!rates && !ratesError;

  // Convert all amounts to the base currency before computing balances, using
  // the canonical per-expense amount + proportional splits (same rate per
  // expense, no mixed-rate math). `id` is carried so computeBalances can match
  // each expense's splits to it.
  const baseExpensesForBalances = expenses.map((e) => ({ id: e.id, payer_member_id: e.payer_member_id, amount: expenseInBase(e) }));
  const baseSplitsForBalances = splits.map((s) => ({ expense_id: s.expense_id, member_id: s.member_id, amount: splitInBase(s) }));
  const balances = computeBalances(baseExpensesForBalances, baseSplitsForBalances, participantMembers.map((m) => m.id));

  // Member ids the person shares an expense unit with (itself alone when it
  // belongs to no family).
  const unitIdsOf = (memberId) => unitMemberIdsOf(unitIndex.byMember, memberId);
  const unitOf = (memberId) => unitIndex.byMember[memberId] || null;
  const familyNameFor = (memberId) => (unitOf(memberId)?.type === 'family' ? unitOf(memberId).name : null);

  // Balance reported for one person = their household's WHOLE balance, so a
  // family expense shows in full for every member of that family.
  const balanceFor = (memberId) => {
    if (!memberId) return 0;
    const total = unitIdsOf(memberId).reduce((sum, id) => sum + (balances[id] || 0), 0);
    return Math.round(total * 100) / 100;
  };

  // Settle-up runs across UNITS (a household settles as one party) — so a
  // family never yields two transfers for the same debt. Only participant
  // balances feed the greedy matcher: a former member demoted to Viewer still
  // contributes to its unit's total (their saved splits are not discarded), but
  // a viewer is never shown as a settle-up party.
  const unitBalances = {};
  unitIndex.units.forEach((u) => {
    unitBalances[u.key] = Math.round(u.members.reduce((sum, m) => sum + (balances[m.id] || 0), 0) * 100) / 100;
  });
  const settle = settleUp(unitBalances).map((tx) => ({
    from: unitIndex.byKey[tx.from],
    to: unitIndex.byKey[tx.to],
    amount: tx.amount,
  }));

  const splitsByExpense = {};
  splits.forEach((s) => { (splitsByExpense[s.expense_id] = splitsByExpense[s.expense_id] || []).push(s); });

  // A member only ever loads the expenses they are involved in, so a group-wide
  // settle-up would pair people from a partial picture. Their own debts are
  // computed pairwise instead — "I paid, so they owe me their share" / "they
  // paid, so I owe mine" — which is exact for the one number they need.
  const isManager = role === 'owner' || role === 'admin';
  const myUnitIds = new Set(currentMember ? unitIdsOf(currentMember.id) : []);
  const myDebtByUnit = {};
  if (currentMember && myUnitIds.size) {
    expenses.forEach((e) => {
      const payerIsMine = myUnitIds.has(e.payer_member_id);
      (splitsByExpense[e.id] || []).forEach((s) => {
        const shareIsMine = myUnitIds.has(s.member_id);
        if (shareIsMine === payerIsMine) return;
        const amount = splitInBase(s);
        if (!amount) return;
        const otherId = shareIsMine ? e.payer_member_id : s.member_id;
        const unit = unitOf(otherId);
        if (!unit) return;
        myDebtByUnit[unit.key] = (myDebtByUnit[unit.key] || 0) + (payerIsMine ? amount : -amount);
      });
    });
  }
  const myDebts = Object.entries(myDebtByUnit)
    .map(([key, amount]) => ({ unit: unitIndex.byKey[key], amount: Math.round(amount * 100) / 100 }))
    .filter((d) => d.unit && Math.abs(d.amount) > 0.01)
    .sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount));

  const presentCurrencies = [...new Set(expenses.map((e) => (e.currency || 'USD').toUpperCase()))];
  const currencyOptions = [...new Set([...COMMON_CURRENCIES, ...presentCurrencies])];

  return {
    gatheringId, members, currentMember, role, setFab,
    expenses, splits, loading, error, reload: () => load(false),
    rates, ratesAsOf, ratesLoading, ratesError, ratesAvailable,
    baseCurrency, changeBaseCurrency, currencyOptions,
    participantMembers, memberById, expenseById,
    expenseInBase, splitInBase, displayFor,
    balances, settle, splitsByExpense, isManager, myDebts,
    units: unitIndex.units,
    unitIdsOf, unitOf, familyNameFor, balanceFor,
  };
}