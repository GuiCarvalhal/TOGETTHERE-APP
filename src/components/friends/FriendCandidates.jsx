import React, { useMemo, useState } from 'react';
import { Loader2, Plus, Search } from 'lucide-react';
import MemberAvatar from '@/components/tt/MemberAvatar';
import { Input } from '@/components/ui/input';
import { useI18n } from '@/lib/i18n';

const MAX_RESULTS = 8;

// The pool of people the owner can mark as a friend: everyone they have shared a
// gathering with. A short list is shown straight away and the search narrows it,
// so the card stays compact however many people the owner has traveled with.
export default function FriendCandidates({ people = [], addingId, onAdd }) {
  const { t } = useI18n();
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();

  const results = useMemo(() => {
    const list = q
      ? people.filter((p) => (p.full_name || '').toLowerCase().includes(q))
      : people;
    return list.slice(0, MAX_RESULTS);
  }, [q, people]);

  return (
    <div className="space-y-2">
      <div className="relative">
        <Search className="w-3.5 h-3.5 text-ink-deep/40 absolute left-3 top-1/2 -translate-y-1/2" />
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t('friends.searchPlaceholder')}
          className="pl-8 bg-cream-pale border-ink-charcoal/20 text-ink-deep"
        />
      </div>

      {results.length === 0 ? (
        <p className="text-xs text-ink-deep/45">
          {q ? t('friends.noResults') : t('friends.noCandidatesBody')}
        </p>
      ) : (
        <div className="space-y-1.5">
          {results.map((person) => {
            const adding = addingId === person.user_id;
            const shared = (person.shared_gathering_names || []).join(', ');
            return (
              <button
                key={person.user_id}
                type="button"
                onClick={() => onAdd(person)}
                disabled={adding}
                aria-label={t('friends.markAsFriend', { name: person.full_name })}
                className="w-full flex items-center gap-2.5 rounded-2xl border border-ink-charcoal/12 bg-card p-2 text-left transition-colors hover:bg-foreground/5 disabled:opacity-60"
              >
                <MemberAvatar member={{ full_name: person.full_name, photo: person.photo }} size="sm" />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold text-ink-deep truncate">{person.full_name}</span>
                  {shared ? (
                    <span className="block text-[11px] text-ink-deep/45 truncate">
                      {t('members.pastSharedGatherings', { names: shared })}
                    </span>
                  ) : null}
                </span>
                {adding
                  ? <Loader2 className="w-4 h-4 animate-spin text-terra-deep shrink-0" />
                  : <Plus className="w-4 h-4 text-terra-deep shrink-0" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}