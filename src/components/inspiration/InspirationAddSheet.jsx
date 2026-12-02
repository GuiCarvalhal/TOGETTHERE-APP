import React, { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { useToast } from '@/components/ui/use-toast';
import { useI18n } from '@/lib/i18n';
import FormSheet from '@/components/tt/FormSheet';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import PlaceAutocomplete from '@/components/journey/PlaceAutocomplete';
import { Loader2, Link2, MapPin } from 'lucide-react';

const TYPES = ['place', 'food', 'stay', 'activity', 'other'];

// Fast add for the Inspiration Inbox: paste a link or a few words, or search a
// real place. Both paths go through createInspiration, which normalizes,
// resolves and dedupes — the sheet only collects input and reports the outcome.
export default function InspirationAddSheet({ open, onOpenChange, gatheringId, onSaved }) {
  const { t } = useI18n();
  const { toast } = useToast();
  const [mode, setMode] = useState('link');
  const [url, setUrl] = useState('');
  const [text, setText] = useState('');
  const [notes, setNotes] = useState('');
  const [title, setTitle] = useState('');
  const [placeText, setPlaceText] = useState('');
  const [place, setPlace] = useState(null);
  const [type, setType] = useState('place');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  function reset() {
    setUrl(''); setText(''); setNotes(''); setTitle('');
    setPlaceText(''); setPlace(null); setType('place'); setError(''); setSaving(false);
  }

  function close(next) {
    if (!next) reset();
    onOpenChange(next);
  }

  const canSubmit = mode === 'place'
    ? !!(place?.name || placeText.trim())
    : !!(url.trim() || text.trim() || notes.trim());

  async function submit() {
    if (!canSubmit || saving) return;
    setSaving(true);
    setError('');
    try {
      const payload = mode === 'place'
        ? { gathering_id: gatheringId, place: place || { name: placeText.trim() }, title, notes, type }
        : { gathering_id: gatheringId, url: url.trim(), text: text.trim(), notes, title };
      const res = await base44.functions.invoke('createInspiration', payload);
      const data = res.data || res;
      if (data?.duplicate) {
        toast({ title: t('inspiration.duplicate'), description: data.item?.title || '' });
        onSaved?.(data.item, true);
        close(false);
        return;
      }
      if (!data?.item) throw new Error(data?.error || 'failed');
      toast({ title: t('inspiration.saved'), description: data.item.title || '' });
      onSaved?.(data.item, false);
      close(false);
    } catch (e) {
      const code = e?.response?.data?.error || e?.data?.error || e?.message || '';
      setError(code === 'nothing_to_parse' ? t('inspiration.errorNothing') : t('inspiration.errorSave'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <FormSheet open={open} onOpenChange={close} title={t('inspiration.addTitle')}>
      <div className="pb-4 space-y-4">
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setMode('link')}
            aria-pressed={mode === 'link'}
            className={`h-11 rounded-full text-sm font-semibold border transition-colors inline-flex items-center justify-center gap-2 ${mode === 'link' ? 'bg-terra text-cream border-terra' : 'bg-foreground/5 text-ink-deep/70 border-foreground/10'}`}
          >
            <Link2 className="w-4 h-4" /> {t('inspiration.modeLink')}
          </button>
          <button
            type="button"
            onClick={() => setMode('place')}
            aria-pressed={mode === 'place'}
            className={`h-11 rounded-full text-sm font-semibold border transition-colors inline-flex items-center justify-center gap-2 ${mode === 'place' ? 'bg-terra text-cream border-terra' : 'bg-foreground/5 text-ink-deep/70 border-foreground/10'}`}
          >
            <MapPin className="w-4 h-4" /> {t('inspiration.modePlace')}
          </button>
        </div>

        {mode === 'link' ? (
          <>
            <div>
              <Label>{t('inspiration.urlLabel')}</Label>
              <Input
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder={t('inspiration.urlPlaceholder')}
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
          </>
        ) : (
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
                    className={`px-3 py-1.5 rounded-full text-xs font-semibold border ${type === k ? 'bg-terra text-cream border-terra' : 'bg-foreground/5 text-ink-deep/70 border-foreground/10'}`}
                  >
                    {t(`inspiration.types.${k}`)}
                  </button>
                ))}
              </div>
            </div>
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
            onChange={(e) => setNotes(e.target.value)}
            placeholder={t('inspiration.notesPlaceholder')}
            rows={2}
            className="mt-1.5"
          />
        </div>

        {error && <p className="text-sm text-destructive">{error}</p>}

        {/* The drawer scrolls; the primary action stays reachable at the bottom. */}
        <div className="sticky bottom-0 -mx-1 px-1 pt-2 pb-1 bg-card">
          <Button className="w-full" onClick={submit} disabled={!canSubmit || saving}>
            {saving ? <><Loader2 className="animate-spin" /> {t('inspiration.saving')}</> : t('inspiration.save')}
          </Button>
        </div>
      </div>
    </FormSheet>
  );
}