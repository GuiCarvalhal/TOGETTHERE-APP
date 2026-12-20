import React from 'react';
import { Sparkles, Loader2, TrendingUp, Trash2, FlaskConical } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useI18n } from '@/lib/i18n';

const HEALTH_CLASS = {
  healthy: 'border-emerald-600/30 bg-emerald-600/10 text-emerald-700 dark:text-emerald-300',
  watch: 'border-amber-600/30 bg-amber-600/10 text-amber-700 dark:text-amber-300',
  at_risk: 'border-red-600/30 bg-red-600/10 text-red-700 dark:text-red-300',
};

const IMPACT_CLASS = {
  high: 'bg-terra text-cream',
  medium: 'bg-foreground/10 text-ink-deep',
  low: 'bg-foreground/5 text-ink-deep/60',
};

// The architect: the saved analysis, plus the button that produces a new one.
// Every recommendation shows the evidence it came from, so the owner can judge
// it instead of trusting a black box.
export default function AdminInsights({ insight, generating, error, onGenerate }) {
  const { t, fmt } = useI18n();

  const action = (
    <Button onClick={onGenerate} disabled={generating} className="shrink-0">
      {generating ? <Loader2 className="animate-spin" /> : <Sparkles />}
      {generating
        ? t('admin.assistant.generating')
        : insight
          ? t('admin.assistant.regenerate')
          : t('admin.assistant.generate')}
    </Button>
  );

  if (!insight) {
    return (
      <div className="tt-card p-6 text-center">
        <div className="w-14 h-14 rounded-2xl bg-terra/10 border border-terra/20 grid place-items-center mx-auto mb-4">
          <Sparkles className="w-6 h-6 text-terra-deep" />
        </div>
        <p className="font-display text-xl font-bold text-ink-deep">{t('admin.assistant.emptyTitle')}</p>
        <p className="text-sm text-ink-deep/55 mt-1.5 mb-5 max-w-sm mx-auto">{t('admin.assistant.emptyBody')}</p>
        {error ? (
          <p className="text-xs text-destructive mb-3">
            {error === 'no_data' ? t('admin.assistant.noData') : error}
          </p>
        ) : null}
        <div className="flex justify-center">{action}</div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="tt-card p-4 min-w-0">
        <div className="flex items-start justify-between gap-3 mb-3">
          <div className="min-w-0">
            <p className="font-display text-lg font-bold text-ink-deep">{t('admin.assistant.title')}</p>
            <p className="text-[0.7rem] text-ink-deep/45 mt-0.5">
              {t('admin.assistant.generatedAt', { when: fmt.formatDateTime(insight.generated_at) })}
            </p>
          </div>
          <span className={`tt-stamp shrink-0 ${HEALTH_CLASS[insight.health] || HEALTH_CLASS.watch}`}>
            {t(`admin.health.${insight.health}`)}
          </span>
        </div>
        <p className="text-sm text-ink-deep/80 leading-relaxed">{insight.summary}</p>
        {error ? (
          <p className="text-xs text-destructive mt-3">
            {error === 'no_data' ? t('admin.assistant.noData') : error}
          </p>
        ) : null}
        <div className="mt-4">{action}</div>
      </div>

      {insight.recommendations?.length ? (
        <div className="space-y-3">
          <p className="tt-label text-ink-deep/45 px-1">{t('admin.assistant.recommendations')}</p>
          {insight.recommendations.map((rec, i) => (
            <div key={`${rec.title}-${i}`} className="tt-card p-4 min-w-0">
              <div className="flex items-start justify-between gap-2">
                <p className="font-display text-sm font-bold text-ink-deep leading-snug">{rec.title}</p>
                <span className={`tt-stamp shrink-0 border-transparent ${IMPACT_CLASS[rec.impact] || IMPACT_CLASS.low}`}>
                  {t(`admin.impact.${rec.impact}`)}
                </span>
              </div>
              <p className="text-[0.65rem] uppercase tracking-[0.1em] font-semibold text-terra-deep mt-1.5">
                {t(`admin.area.${rec.area}`)}
              </p>
              <p className="text-xs text-ink-deep/60 mt-2 leading-relaxed">{rec.why}</p>
              <p className="text-sm text-ink-deep mt-2 leading-relaxed flex gap-1.5">
                <TrendingUp className="w-3.5 h-3.5 mt-0.5 shrink-0 text-terra-deep" />
                <span>{rec.action}</span>
              </p>
            </div>
          ))}
        </div>
      ) : null}

      {insight.remove?.length ? (
        <div className="tt-card p-4 min-w-0">
          <p className="tt-label text-ink-deep/45 mb-2 flex items-center gap-1.5">
            <Trash2 className="w-3.5 h-3.5" /> {t('admin.assistant.remove')}
          </p>
          <ul className="space-y-1.5 text-xs text-ink-deep/70 list-disc pl-4">
            {insight.remove.map((item, i) => <li key={i}>{item}</li>)}
          </ul>
        </div>
      ) : null}

      {insight.experiments?.length ? (
        <div className="tt-card p-4 min-w-0">
          <p className="tt-label text-ink-deep/45 mb-2 flex items-center gap-1.5">
            <FlaskConical className="w-3.5 h-3.5" /> {t('admin.assistant.experiments')}
          </p>
          <ul className="space-y-1.5 text-xs text-ink-deep/70 list-disc pl-4">
            {insight.experiments.map((item, i) => <li key={i}>{item}</li>)}
          </ul>
        </div>
      ) : null}
    </div>
  );
}