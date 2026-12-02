import React, { useEffect, useRef, useState } from 'react';
import { base44 } from '@/api/base44Client';
import { useToast } from '@/components/ui/use-toast';
import { useI18n } from '@/lib/i18n';
import FormSheet from '@/components/tt/FormSheet';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import PlaceAutocomplete from '@/components/journey/PlaceAutocomplete';
import SourceBadge from '@/components/inspiration/SourceBadge';
import {
  AlertCircle, ImagePlus, Instagram, Link2, Loader2, MapPin, PencilLine, RefreshCw, Sparkles, X,
} from 'lucide-react';

const TYPES = ['place', 'food', 'stay', 'activity', 'other'];
const TABS = [
  { key: 'link', Icon: Link2, labelKey: 'inspiration.tabs.link' },
  { key: 'social', Icon: Instagram, labelKey: 'inspiration.tabs.social' },
  { key: 'manual', Icon: PencilLine, labelKey: 'inspiration.tabs.manual' },
];

// Fast add for the Inspiration Inbox. Three doors, one pipeline:
//   Link   — a blog, booking, TripAdvisor, GetYourGuide… URL
//   Social — an Instagram / TikTok / YouTube share link
//   Manual — your own words, a place, an optional photo
// Every link is previewed first (server-side parse + public oEmbed), so the
// reader sees what will be saved before committing, and a duplicate offers
// "join with the existing idea" or "keep separate" instead of silently failing.
export default function InspirationAddSheet({ open, onOpenChange, gatheringId, onSaved }) {
  const { t } = useI18n();
  const { toast } = useToast();
  const [tab, setTab] = useState('link');
  const [url, setUrl] = useState('');
  const [text, setText] = useState('');
  const [notes, setNotes] = useState('');
  const [title, setTitle] = useState('');
  const [placeText, setPlaceText] = useState('');
  const [place, setPlace] = useState(null);
  const [type, setType] = useState('place');
  const [photo, setPhoto] = useState('');
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [preview, setPreview] = useState(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState('');
  const [previewNonce, setPreviewNonce] = useState(0);
  const [duplicate, setDuplicate] = useState(null);
  const fileRef = useRef(null);

  function reset() {
    setTab('link');
    setUrl(''); setText(''); setNotes(''); setTitle('');
    setPlaceText(''); setPlace(null); setType('place'); setPhoto('');
    setError(''); setSaving(false); setPreview(null); setPreviewError('');
    setPreviewLoading(false); setDuplicate(null); setUploading(false);
  }

  function close(next) {
    if (!next) reset();
    onOpenChange(next);
  }

  // Live preview: debounced so typing a URL costs one parse, not one per key.
  useEffect(() => {
    if (!open || tab === 'manual') { setPreview(null); setPreviewError(''); return undefined; }
    const source = url.trim() || text.trim();
    // A link previews as soon as it looks like one; free text waits until there
    // is something worth reading, so typing a note is not one call per pause.
    const worthPreviewing = !!url.trim() ? source.length >= 8 : source.length >= 12;
    if (!worthPreviewing) { setPreview(null); setPreviewError(''); return undefined; }
    let alive = true;
    const timer = setTimeout(async () => {
      setPreviewLoading(true);
      setPreviewError('');
      try {
        const res = await base44.functions.invoke('previewInspiration', {
          url: url.trim(), text: text.trim(),
        });
        const data = res.data || res;
        if (!alive) return;
        if (!data?.preview) throw new Error('no_preview');
        setPreview(data.preview);
        if (data.preview.error === 'invalid_url') setPreviewError(t('inspiration.previewInvalid'));
        if (data.preview.error === 'no_title') setPreviewError(t('inspiration.previewNoTitle'));
      } catch {
        if (alive) { setPreview(null); setPreviewError(t('inspiration.previewFailed')); }
      } finally {
        if (alive) setPreviewLoading(false);
      }
    }, 650);
    return () => { alive = false; clearTimeout(timer); };
  }, [open, tab, url, text, previewNonce, t]);

  async function pickPhoto(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setError('');
    try {
      const { file_url } = await base44.integrations.Core.UploadPublicFile({ file });
      setPhoto(file_url);
    } catch {
      setError(t('optionalFields.uploadFailedDesc'));
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  }

  const canSubmit = tab === 'manual'
    ? !!(place?.name || placeText.trim() || title.trim() || notes.trim() || photo)
    : !!(url.trim() || text.trim() || notes.trim());

  async function submit(extra = {}) {
    if (!canSubmit || saving) return;
    setSaving(true);
    setError('');
    try {
      const payload = {
        gathering_id: gatheringId,
        url: tab === 'manual' ? '' : url.trim(),
        text: tab === 'manual' ? '' : text.trim(),
        notes,
        title,
        photo,
        type: tab === 'manual' ? type : undefined,
        place: tab === 'manual' ? (place || (placeText.trim() ? { name: placeText.trim() } : null)) : null,
        ...extra,
      };
      const res = await base44.functions.invoke('createInspiration', payload);
      const data = res.data || res;
      if (data?.merged) {
        toast({ title: t('inspiration.merged'), description: data.item?.title || '' });
        onSaved?.(data.item, true);
        close(false);
        return;
      }
      if (data?.duplicate) {
        setDuplicate(data.item || { title: '' });
        return;
      }
      if (!data?.item) throw new Error(data?.error || 'failed');
      toast({ title: t('inspiration.saved'), description: data.item.title || '' });
      onSaved?.(data.item, false);
      close(false);
    } catch (e) {
      const body = e?.response?.data || e?.data || {};
      const code = body.error || e?.message || '';
      setError(code === 'nothing_to_parse' ? t('inspiration.errorNothing')
        : code === 'invalid_url' ? t('inspiration.previewInvalid')
          : t('inspiration.errorSave'));
    } finally {
      setSaving(false);
    }
  }

  const previewTitle = title.trim() || preview?.title || '';
  const previewCost = preview?.cost || '';
  const previewPlace = preview?.location?.city || preview?.location?.address || preview?.location_hint || '';

  return (
    <FormSheet open={open} onOpenChange={close} title={t('inspiration.addTitle')}>
      <div className="pb-4 space-y-4">
        <div className="grid grid-cols-3 gap-1.5">
          {TABS.map(({ key, Icon, labelKey }) => (
            <button
              key={key}
              type="button"
              onClick={() => { setTab(key); setDuplicate(null); setError(''); }}
              aria-pressed={tab === key}
              className={`h-11 rounded-full text-sm font-semibold border transition-colors inline-flex items-center justify-center gap-1.5 ${
                tab === key ? 'bg-terra text-cream border-terra' : 'bg-foreground/5 text-ink-deep/70 border-foreground/10'
              }`}
            >
              <Icon className="w-4 h-4" /> {t(labelKey)}
            </button>
          ))}
        </div>

        {tab === 'social' && (
          <p className="text-xs text-ink-deep/55 leading-relaxed">{t('inspiration.socialHint')}</p>
        )}

        {tab === 'manual' ? (
          <>
            <div>
              <Label>{t('inspiration.placeLabel')}</Label>
              <div className="mt-1.5">
                <PlaceAutocomplete
                  value={placeText}
                  onText={(v) => { setPlaceText(v); setPlace(null); }}
                  onSelect={(p) => setPlace(p)}
                  placeholder={t('inspiration.placePlaceholder')}
                />
              </div>
            </div>
            <div>
              <Label>{t('inspiration.typeLabel')}</Label>
              <div className="flex gap-1.5 flex-wrap mt-1.5">
                {TYPES.map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setType(k)}
                    aria-pressed={type === k}
                    className={`px-3 py-2 rounded-full text-xs font-semibold border ${type === k ? 'bg-terra text-cream border-terra' : 'bg-foreground/5 text-ink-deep/70 border-foreground/10'}`}
                  >
                    {t(`inspiration.types.${k}`)}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <Label>{t('inspiration.photoLabel')}</Label>
              <div className="mt-1.5 flex items-center gap-2">
                <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={pickPhoto} />
                <Button type="button" variant="outline" size="sm" onClick={() => fileRef.current?.click()} disabled={uploading}>
                  {uploading ? <Loader2 className="animate-spin" /> : <ImagePlus />} {t('inspiration.photoAdd')}
                </Button>
                {photo && (
                  <button
                    type="button"
                    onClick={() => setPhoto('')}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-ink-deep/60"
                  >
                    <X className="w-3.5 h-3.5" /> {t('common.remove')}
                  </button>
                )}
              </div>
            </div>
          </>
        ) : (
          <>
            <div>
              <Label>{t('inspiration.urlLabel')}</Label>
              <Input
                value={url}
                onChange={(e) => { setUrl(e.target.value); setDuplicate(null); }}
                placeholder={tab === 'social' ? t('inspiration.socialPlaceholder') : t('inspiration.urlPlaceholder')}
                inputMode="url"
                autoComplete="off"
                enterKeyHint="done"
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); submit(); } }}
                className="mt-1.5"
              />
            </div>
            <div>
              <Label>{t('inspiration.textLabel')}</Label>
              <Textarea
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder={t('inspiration.textPlaceholder')}
                rows={3}
                className="mt-1.5"
              />
            </div>

            {previewLoading && (
              <div className="tt-card-flat p-3 flex items-center gap-2 text-xs text-ink-deep/60">
                <Loader2 className="w-4 h-4 animate-spin shrink-0" /> {t('inspiration.previewChecking')}
              </div>
            )}

            {!previewLoading && previewError && (
              <div className="tt-card-flat p-3 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-destructive shrink-0 mt-0.5" />
                <p className="text-xs text-ink-deep/70 flex-1 min-w-0">{previewError}</p>
                <Button variant="outline" size="sm" className="shrink-0" onClick={() => setPreviewNonce((n) => n + 1)}>
                  <RefreshCw /> {t('common.tryAgain')}
                </Button>
              </div>
            )}

            {!previewLoading && preview && !previewError && (
              <div className="tt-card-flat p-3 space-y-2">
                <div className="flex items-start gap-2.5">
                  {preview.thumbnail ? (
                    <img
                      src={preview.thumbnail}
                      alt=""
                      loading="lazy"
                      className="w-14 h-14 rounded-xl object-cover shrink-0 border border-foreground/10"
                    />
                  ) : (
                    <div className="w-14 h-14 rounded-xl bg-terra/12 border border-terra/25 flex items-center justify-center shrink-0">
                      <Sparkles className="w-5 h-5 text-terra-deep" />
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <SourceBadge platform={preview.platform} />
                      {preview.needs_resolve && (
                        <span className="tt-stamp bg-amber-500/12 text-amber-700 dark:text-amber-400 border-amber-500/30 !text-[0.6rem] !py-0.5">
                          {t('inspiration.shortLink')}
                        </span>
                      )}
                    </div>
                    <p className="font-display text-sm font-bold text-ink-deep leading-snug mt-1 line-clamp-2">
                      {previewTitle || t('inspiration.previewUntitled')}
                    </p>
                    {preview.author && (
                      <p className="text-[0.68rem] text-ink-deep/50 truncate mt-0.5">@{preview.author}</p>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-2 flex-wrap text-[0.68rem] text-ink-deep/60">
                  {previewCost && <span className="px-1.5 py-0.5 rounded-full bg-foreground/5 font-semibold">{previewCost}</span>}
                  {previewPlace && (
                    <span className="inline-flex items-center gap-1 min-w-0">
                      <MapPin className="w-3 h-3 shrink-0" />
                      <span className="truncate">{previewPlace}</span>
                    </span>
                  )}
                  <span className="px-1.5 py-0.5 rounded-full bg-foreground/5 font-semibold">
                    {t(`inspiration.types.${preview.type || 'place'}`)}
                  </span>
                </div>
              </div>
            )}
          </>
        )}

        <div>
          <Label>{t('inspiration.titleLabel')}</Label>
          <Input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={t('inspiration.titlePlaceholder')}
            className="mt-1.5"
          />
        </div>
        <div>
          <Label>{t('inspiration.notesLabel')}</Label>
          <Textarea
            value={notes}
            onChange={(e) => { setNotes(e.target.value); setDuplicate(null); }}
            placeholder={t('inspiration.notesPlaceholder')}
            rows={2}
            className="mt-1.5"
          />
        </div>

        {duplicate && (
          <div className="tt-card-flat p-3 space-y-2 border-amber-500/30">
            <p className="font-display text-sm font-bold text-ink-deep">{t('inspiration.duplicateTitle')}</p>
            <p className="text-xs text-ink-deep/60 leading-relaxed">
              {t('inspiration.duplicateBody', { title: duplicate.title || '' })}
            </p>
            <div className="flex items-center gap-2">
              <Button size="sm" className="flex-1" onClick={() => submit({ merge_into: duplicate.id })} disabled={saving}>
                {saving ? <Loader2 className="animate-spin" /> : null} {t('inspiration.mergeInto')}
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="flex-1"
                onClick={() => submit({ allow_duplicate: true })}
                disabled={saving}
              >
                {t('inspiration.keepSeparate')}
              </Button>
            </div>
          </div>
        )}

        {error && <p className="text-sm text-destructive">{error}</p>}

        {/* The drawer scrolls; the primary action stays reachable at the bottom. */}
        {!duplicate && (
          <div className="sticky bottom-0 -mx-1 px-1 pt-2 pb-1 bg-card">
            <Button className="w-full" onClick={() => submit()} disabled={!canSubmit || saving}>
              {saving ? <><Loader2 className="animate-spin" /> {t('inspiration.saving')}</> : t('inspiration.save')}
            </Button>
          </div>
        )}
      </div>
    </FormSheet>
  );
}