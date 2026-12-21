import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { FileDown, ExternalLink, Loader2 } from 'lucide-react';
import { base44 } from '@/api/base44Client';
import { Button } from '@/components/ui/button';
import BrandLogo from '@/components/tt/BrandLogo';
import { useI18n } from '@/lib/i18n';

// The album of a closed trip, at a link on the app's own domain so it can be
// dropped in the group chat and opened by anyone, signed in or not.
const COPY = {
  'pt-BR': {
    kicker: 'Álbum da viagem',
    intro: 'O álbum que o grupo guardou desta viagem: a rota no mapa, os lugares, as pessoas e os dias.',
    open: 'Abrir o PDF',
    download: 'Baixar',
    loading: 'Abrindo o álbum…',
    notFoundTitle: 'Este álbum ainda não está disponível',
    notFoundBody: 'O link pode estar incompleto ou a viagem ainda não foi encerrada.',
    home: 'Conhecer o TOGETTHERE',
    frameHint: 'Se o álbum não aparecer aqui, use Abrir o PDF.',
  },
  en: {
    kicker: 'Trip album',
    intro: 'The album the group kept from this trip: the route on a map, the places, the people and the days.',
    open: 'Open the PDF',
    download: 'Download',
    loading: 'Opening the album…',
    notFoundTitle: 'This album is not available yet',
    notFoundBody: 'The link may be incomplete, or the trip has not been closed yet.',
    home: 'Discover TOGETTHERE',
    frameHint: 'If the album does not appear here, use Open the PDF.',
  },
};

export default function TripMemories() {
  const { gatheringId } = useParams();
  const { locale } = useI18n();
  const copy = COPY[locale] || COPY.en;
  const [state, setState] = useState({ loading: true, album: null });

  useEffect(() => {
    let alive = true;
    base44.functions
      .invoke('getPublicTripMemories', { gathering_id: gatheringId })
      .then((res) => {
        const album = res?.data?.pdf_url ? res.data : null;
        if (alive) setState({ loading: false, album });
      })
      .catch(() => {
        if (alive) setState({ loading: false, album: null });
      });
    return () => {
      alive = false;
    };
  }, [gatheringId]);

  // A closed album that does not exist is a real 404 for crawlers.
  useEffect(() => {
    if (state.loading || state.album) return undefined;
    const tag = document.createElement('meta');
    tag.name = 'prerender-status-code';
    tag.content = '404';
    document.head.appendChild(tag);
    return () => tag.remove();
  }, [state]);

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-10 bg-background/85 backdrop-blur border-b border-ink-charcoal/10">
        <div className="tt-page flex items-center gap-2 h-14">
          <BrandLogo className="w-7 h-7" />
          <span className="font-display font-bold tracking-tight text-ink-deep">TOGETTHERE</span>
        </div>
      </header>

      <main className="tt-page py-6 space-y-4">
        {state.loading && (
          <div className="flex items-center gap-2 text-sm text-ink-deep/60 py-16 justify-center">
            <Loader2 className="w-4 h-4 animate-spin" />
            {copy.loading}
          </div>
        )}

        {!state.loading && !state.album && (
          <section className="tt-card p-6 space-y-3 text-center">
            <h1 className="font-display text-xl font-bold text-ink-deep">{copy.notFoundTitle}</h1>
            <p className="text-sm text-ink-deep/60">{copy.notFoundBody}</p>
            <Link to="/">
              <Button variant="outline" size="sm">
                <ExternalLink /> {copy.home}
              </Button>
            </Link>
          </section>
        )}

        {state.album && (
          <>
            <section className="tt-card p-5 sm:p-6 space-y-3">
              <p className="tt-label text-terra-deep">{copy.kicker}</p>
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-ink-deep tt-text-balance">
                {state.album.name}
              </h1>
              <p className="text-sm text-ink-deep/60">{copy.intro}</p>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <a href={state.album.pdf_url} target="_blank" rel="noopener noreferrer">
                  <Button>
                    <ExternalLink /> {copy.open}
                  </Button>
                </a>
                <a href={state.album.pdf_url} target="_blank" rel="noopener noreferrer" download>
                  <Button variant="outline">
                    <FileDown /> {copy.download}
                  </Button>
                </a>
              </div>
            </section>

            <section className="tt-card overflow-hidden">
              <iframe
                src={state.album.pdf_url}
                title={state.album.name}
                className="w-full h-[70vh] border-0 bg-cream-pale"
              />
            </section>
            <p className="text-xs text-ink-deep/50 text-center">{copy.frameHint}</p>
          </>
        )}
      </main>
    </div>
  );
}