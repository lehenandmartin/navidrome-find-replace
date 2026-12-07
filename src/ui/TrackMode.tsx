import { ArrowRight } from 'lucide-preact'
import { useState } from 'preact/hooks'
import type { Navidrome } from '../api/client'
import { titleSimilarity } from '../core/normalize'
import type { Replacement, Track } from '../core/types'
import { t } from '../i18n'
import { Picked, SearchBox, SongRow } from './SearchBox'
import { PageHead } from './util'

/** Replace one track by another. */
export function TrackMode({ client, onPreview, onBack }: { client: Navidrome; onPreview: (pairs: Replacement[], label: string) => void; onBack: () => void }) {
  const [oldT, setOld] = useState<Track | null>(null)
  const [newT, setNew] = useState<Track | null>(null)
  const same = !!oldT && !!newT && oldT.id === newT.id
  const differs = !!oldT && !!newT && !same && titleSimilarity(oldT.title, newT.title) < 0.85

  return (
    <section class="page page-narrow">
      <PageHead title={t('track.title')} lead={t('track.lead')} onBack={onBack} />
      <div class="pick-grid">
        {oldT ? (
          <Picked label={t('track.oldLabel')} onClear={() => setOld(null)}>
            <SongRow client={client} track={oldT} />
          </Picked>
        ) : (
          <SearchBox client={client} kind="song" label={t('track.oldLabel')} includeMissing onPick={(r) => r.kind === 'song' && setOld(r.track)} />
        )}
        <span class="pick-arrow" aria-hidden="true">
          <ArrowRight size={18} strokeWidth={1.5} />
        </span>
        {newT ? (
          <Picked label={t('track.newLabel')} onClear={() => setNew(null)}>
            <SongRow client={client} track={newT} />
          </Picked>
        ) : (
          <SearchBox client={client} kind="song" label={t('track.newLabel')} onPick={(r) => r.kind === 'song' && setNew(r.track)} />
        )}
      </div>
      {same && <p class="field-warn">{t('track.same')}</p>}
      {differs && <p class="field-warn">{t('track.differs')}</p>}
      <div class="page-foot">
        <span />
        <button type="button" class="btn btn-primary" disabled={!oldT || !newT || same} onClick={() => onPreview([{ old: oldT!, new: newT! }], `${oldT!.title} → ${newT!.title}`)}>
          {t('track.preview')}
        </button>
      </div>
    </section>
  )
}
