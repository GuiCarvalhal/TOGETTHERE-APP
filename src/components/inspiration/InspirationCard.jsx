import React from 'react';
import {
  Check, Loader2, MapPin, Navigation, Send, ThumbsDown, ThumbsUp, Trash2,
  Utensils, BedDouble, Compass, Landmark, Sparkles,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import MemberAvatar from '@/components/tt/MemberAvatar';
import { Image } from '@/components/ui/image';
import SourceBadge from '@/components/inspiration/SourceBadge';
import { useI18n } from '@/lib/i18n';
import { voteSummary } from '@/lib/inspirationVote';

const TYPE_ICON = {
  food: Utensils,
  stay: BedDouble,
  activity: Compass,
  place: Landmark,
  other: Sparkles,
};

// One idea in the group inbox, built for a phone at 373px: a two-line title with
// the source badge and the person who added it, one meta line (place · price ·
// distance to the nearest planned stop), then the keep/pass pair and the single
// send action. Every control stays at the 40px tap floor.
export default function InspirationCard({ idea, members = [], myUserId, canVote, canAdd, voting, nearest, onVote, onSend, onRemove, onOpenFiledDay, removing }) {
  const { t } = useI18n();
  const { up, down, myVote, consensus, upUserIds } = voteSummary(idea, myUserId);
  const Icon = TYPE_ICON[idea.type] || Sparkles;
  const mine = !!myUserId && idea.created_by_id === myUserId;
  const voters = upUserIds.slice(0, 4).map((id) => members.find((m) => m.user_id === id)).filter(Boolean);
  const owner = members.find((m) => m.user_id === idea.created_by_id);
  const filed = idea.status === 'filed';
  const thumb = idea.source_meta?.thumbnail || '';
  const placeLine = idea.location?.city || idea.location?.address || idea.location?.name || '';
  const meta = [placeLine, idea.extracted_cost].filter(Boolean).join(' · ');

  // h-10 / min-w-[56px]: a 40px tap target, the iOS floor for a control that
  // sits beside another one at 373px.
  const voteClass = (active, tone) => `inline-flex items-center justify-center gap-1.5 h-10 min-w-[56px] px-2.5 rounded-full border text-xs font-bold transition-colors ${
    active
      ? tone === 'up'
        ? 'bg-emerald-600/12 border-emerald-600/35 text-emerald-700 dark:text-emerald-400'
        : 'bg-destructive/10 border-destructive/35 text-destructive'
      : 'bg-foreground/5 border-foreground/10 text-ink-deep/70 hover:text-ink-deep'
  }`;

  return (
    <article className="tt-card-hairline p-3">
      <div className="flex items-start gap-2.5">
        {thumb ? (
          <Image
            src={thumb}
            alt=""
            fittingType="fill"
            className="w-12 h-12 rounded-xl shrink-0 border border-foreground/10"
          />
        ) : (
          <div className="w-12 h-12 rounded-xl bg-terra/12 border border-terra/25 flex items-center justify-center shrink-0">
            <Icon className="w-4 h-4 text-terra-deep" />
          </div>
        )}
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 flex-wrap">
            <SourceBadge platform={idea.source_platform} label={idea.source_label} />
            {idea.status === 'needs_review' && (
              <span className="tt-stamp bg-amber-500/12 text-amber-700 dark:text-amber-400 border-amber-500/30 !text-[0.6rem] !py-0.5">
                {t('inspiration.needsReview')}
              </span>
            )}
            {filed && (onOpenFiledDay ? (
              <button
                type="button"
                onClick={onOpenFiledDay}
                className="tt-stamp bg-sky-500/12 text-sky-700 dark:text-sky-400 border-sky-500/30 !text-[0.6rem] !py-0.5 hover:bg-sky-500/20 transition-colors"
              >
                <Check className="w-2.5 h-2.5" /> {t('inspiration.inItinerary')}
              </button>
            ) : (
              <span className="tt-stamp bg-sky-500/12 text-sky-700 dark:text-sky-400 border-sky-500/30 !text-[0.6rem] !py-0.5">
                <Check className="w-2.5 h-2.5" /> {t('inspiration.inItinerary')}
              </span>
            ))}
          </div>
          <h3 className="font-display text-[0.95rem] font-bold leading-snug text-ink-deep mt-1 line-clamp-2">{idea.title}</h3>
          {(meta || nearest) && (
            <p className="flex items-center gap-1 text-[0.7rem] text-ink-deep/55 mt-0.5 min-w-0">
              {nearest ? <Navigation className="w-3 h-3 shrink-0" /> : <MapPin className="w-3 h-3 shrink-0" />}
              <span className="truncate">
                {meta}
                {meta && nearest ? ' · ' : ''}
                {nearest ? t('inspiration.nearStop', { distance: `${nearest.km} km`, title: nearest.title }) : ''}
              </span>
            </p>
          )}
        </div>
        {owner && (
          <span title={owner.display_name || owner.full_name || ''} className="shrink-0 rounded-full ring-2 ring-card mt-0.5">
            <MemberAvatar member={owner} size="xs" />
          </span>
        )}
      </div>

      <div className="mt-2.5 flex items-center gap-2">
        <button
          type="button"
          onClick={() => onVote('up')}
          disabled={!canVote || voting}
          aria-pressed={myVote === 'up'}
          aria-label={t('inspiration.keep')}
          className={voteClass(myVote === 'up', 'up')}
        >
          {voting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ThumbsUp className="w-3.5 h-3.5" />}
          {up}
        </button>
        <button
          type="button"
          onClick={() => onVote('down')}
          disabled={!canVote || voting}
          aria-pressed={myVote === 'down'}
          aria-label={t('inspiration.pass')}
          className={voteClass(myVote === 'down', 'down')}
        >
          <ThumbsDown className="w-3.5 h-3.5" />
          {down}
        </button>

        <span aria-live="polite" className={`text-[0.62rem] font-bold uppercase tracking-wide truncate ${
          consensus === 'ready' ? 'text-terra-deep'
            : consensus === 'rejected' ? 'text-ink-deep/40'
              : 'text-ink-deep/55'
        }`}>
          {consensus === 'ready' ? t('inspiration.ready')
            : consensus === 'rejected' ? t('inspiration.rejected')
              : consensus === 'promising' ? t('inspiration.promising')
                : t('inspiration.noVotes')}
        </span>

        {voters.length > 0 && (
          <div className="ml-auto flex items-center -space-x-1.5 shrink-0">
            {voters.map((m) => (
              <span key={m.user_id} title={m.display_name || m.full_name || ''} className="rounded-full ring-2 ring-card">
                <MemberAvatar member={m} size="xs" />
              </span>
            ))}
            {up > voters.length && (
              <span className="ml-2 text-[0.6rem] font-semibold text-ink-deep/45">+{up - voters.length}</span>
            )}
          </div>
        )}
      </div>

      {!filed && (
        <div className="mt-2 flex items-center gap-2">
          <Button
            size="sm"
            variant={consensus === 'ready' ? 'default' : 'outline'}
            className="flex-1"
            onClick={onSend}
            disabled={!canAdd}
          >
            <Send /> {t('inspiration.send')}
          </Button>
          {mine && (
            <Button
              variant="ghost"
              size="icon"
              onClick={onRemove}
              disabled={removing}
              aria-label={t('inspiration.remove')}
              title={t('inspiration.remove')}
            >
              {removing ? <Loader2 className="animate-spin" /> : <Trash2 />}
            </Button>
          )}
        </div>
      )}
    </article>
  );
}