import { ArrowRight, Layers, TextSearch } from 'lucide-preact'
import { useEffect, useMemo, useState } from 'preact/hooks'
import type { Navidrome } from '../api/client'
import { findAcrossLibrary } from '../api/trackSearch'
import { formatDuration, formatsOf } from '../core/mappers'
import { activePairs, matchAlbums, overridePair, type PairReason, type TrackPair } from '../core/matching'
import { coverage, type MultiMatch, type RankedCandidate } from '../core/trackmatch'
import type { AlbumSummary, Replacement, Track } from '../core/types'
import { AlbumRow, Picked, SearchBox } from './SearchBox'
import { t, tn } from '../i18n'
import { ErrorBox, PageHead, ProgressBar } from './util'

export interface AlbumPrefill {
  oldAlbum: AlbumSummary
  oldTracks: Track[]
  newAlbum?: AlbumSummary
  /** Replacement found track by track, across several albums. */
  multi?: MultiMatch
}

interface Props {
  client: Navidrome
  prefill?: AlbumPrefill | null
  onPreview: (pairs: Replacement[], label: string) => void
  onBack: () => void
}

export function AlbumMode({ client, prefill, onPreview, onBack }: Props) {
  const [oldAlbum, setOldAlbum] = useState<AlbumSummary | null>(prefill?.oldAlbum ?? null)
  const [newAlbum, setNewAlbum] = useState<AlbumSummary | null>(prefill?.newAlbum ?? null)
  const [multi, setMulti] = useState<MultiMatch | null>(prefill?.multi ?? null)
  const [oldTracks, setOldTracks] = useState<Track[] | null>(prefill?.oldTracks ?? null)
  const [newTracks, setNewTracks] = useState<Track[] | null>(null)
  const [pairs, setPairs] = useState<TrackPair[]>([])
  const [error, setError] = useState<unknown>(null)
  const [searching, setSearching] = useState<{ done: number; total: number } | null>(null)

  useEffect(() => {
    setOldAlbum(prefill?.oldAlbum ?? null)
    setOldTracks(prefill?.oldTracks ?? null)
    setNewAlbum(prefill?.newAlbum ?? null)
    setMulti(prefill?.multi ?? null)
  }, [prefill])

  useEffect(() => {
    setError(null)
    if (!oldAlbum) return setOldTracks(null)
    if (prefill?.oldAlbum.id === oldAlbum.id) return setOldTracks(prefill.oldTracks)
    setOldTracks(null)
    setMulti(null)
    client.albumTracks(oldAlbum.id).then(setOldTracks, setError)
  }, [oldAlbum?.id, prefill])

  useEffect(() => {
    setNewTracks(null)
    if (newAlbum) {
      setMulti(null)
      client.albumTracks(newAlbum.id).then(setNewTracks, setError)
    }
  }, [newAlbum?.id])

  useEffect(() => {
    if (multi) setPairs(multi.pairs)
    else setPairs(oldTracks && newTracks ? matchAlbums(oldTracks, newTracks).pairs : [])
  }, [oldTracks, newTracks, multi])

  async function searchTracks() {
    if (!oldTracks || !oldAlbum) return
    setError(null)
    setSearching({ done: 0, total: oldTracks.length })
    try {
      setMulti(await findAcrossLibrary(client, oldTracks, oldAlbum.id, (done, total) => setSearching({ done, total })))
    } catch (e) {
      setError(e)
    } finally {
      setSearching(null)
    }
  }

  const active = activePairs(pairs)
  const counts = pairs.reduce<Record<string, number>>((acc, p) => ((acc[p.status] = (acc[p.status] ?? 0) + 1), acc), {})
  const multiAlbums = multi ? [...new Map(multi.pairs.flatMap((p) => (p.new ? [[p.new.albumId, p.new.album] as const] : []))).values()] : []
  const ranked = useMemo(() => new Map([...(multi?.candidates.values() ?? [])].flat().map((c) => [c.track.id, c])), [multi])
  const showTable = pairs.length > 0 && (multi || newTracks)

  const missingCount = pairs.filter((p) => p.old.missing).length

  return (
    <section class="page">
      <PageHead title={t('album.title')} lead={t('album.lead')} onBack={onBack} />
      <div class="pick-grid">
        {oldAlbum ? (
          <Picked label={t('album.oldLabel')} onClear={() => setOldAlbum(null)}>
            <AlbumRow client={client} album={{ ...oldAlbum, formats: oldTracks ? formatsOf(oldTracks) : undefined }} />
          </Picked>
        ) : (
          <SearchBox client={client} kind="album" label={t('album.oldLabel')} includeMissing onPick={(r) => r.kind === 'album' && setOldAlbum(r.album)} />
        )}
        <span class="pick-arrow" aria-hidden="true">
          <ArrowRight size={18} strokeWidth={1.5} />
        </span>
        {newAlbum ? (
          <Picked label={t('album.newLabel')} onClear={() => setNewAlbum(null)}>
            <AlbumRow client={client} album={{ ...newAlbum, formats: newTracks ? formatsOf(newTracks) : undefined }} />
          </Picked>
        ) : multi ? (
          <Picked label={t('album.newLabel')} onClear={() => setMulti(null)}>
            <div class="media">
              <span class="cover" style={{ width: 40, height: 40 }}>
                <Layers size={18} strokeWidth={1.5} aria-hidden="true" />
              </span>
              <div class="media-text">
                <div class="media-title">{t('album.multiTitle', { albums: tn('n.albums', multiAlbums.length) })}</div>
                <div class="media-sub">{multiAlbums.join(' · ')}</div>
              </div>
            </div>
          </Picked>
        ) : (
          <SearchBox client={client} kind="album" label={t('album.newLabel')} onPick={(r) => r.kind === 'album' && setNewAlbum(r.album)} />
        )}
      </div>

      {!newAlbum && !multi && oldTracks && oldTracks.length > 0 && (
        <div class="panel fav-panel">
          <TextSearch size={18} strokeWidth={1.5} aria-hidden="true" />
          <div class="stack">
            <p class="small">{t('album.searchTracksHint')}</p>
            <button type="button" class="btn btn-quiet small" onClick={searchTracks} disabled={!!searching} style={{ justifySelf: 'start' }}>
              {t('album.searchTracks')}
            </button>
          </div>
        </div>
      )}
      {!client.hasNative && <p class="fine">{t('album.nativeOnly')}</p>}
      {searching && <ProgressBar label={t('album.searchingTracks')} done={searching.done} total={searching.total} />}
      <ErrorBox error={error} />

      {oldAlbum && newAlbum && oldAlbum.id === newAlbum.id && <p class="field-warn">{t('album.same')}</p>}
      {multi && coverage(multi.pairs).found === 0 && <p class="field-warn">{t('album.noTrackFound')}</p>}

      {showTable && (
        <>
          <div class="summary">
            {counts.ok ? <span>{tn('n.matches', counts.ok)}</span> : null}
            {counts.uncertain ? <span class="warn">{tn('n.toCheck', counts.uncertain)}</span> : null}
            {counts.unmatched ? <span class="error">{tn('n.unmatched', counts.unmatched)}</span> : null}
            {counts.manual ? <span>{tn('n.manual', counts.manual)}</span> : null}
            {counts.skipped ? <span>{tn('n.skipped', counts.skipped)}</span> : null}
            {missingCount > 0 && <span class="muted">{tn('n.missingTracks', missingCount)}</span>}
          </div>
          <PairList
            pairs={pairs}
            candidatesFor={(p) => (multi ? (multi.candidates.get(p.old.id) ?? []).map((c) => c.track) : newTracks!)}
            label={(c) => (multi ? multiLabel(c, ranked.get(c.id)) : `${trackPos(c, newTracks!)}. ${c.title} ${formatDuration(c.duration)}`)}
            onChange={setPairs}
          />
          <div class="page-foot">
            <span />
            <button
              type="button"
              class="btn btn-primary"
              disabled={active.length === 0}
              onClick={() => onPreview(active, `${oldAlbum!.name} → ${multi ? t('album.severalReleases') : newAlbum!.name}`)}
            >
              {t('album.preview', { tracks: tn('n.tracks', active.length) })}
            </button>
          </div>
        </>
      )}
    </section>
  )
}

/** "3" or "2-3" when the release has several discs. */
function trackPos(x: Track, all: Track[]): string {
  return `${x.discNumber > 1 || all.some((c) => c.discNumber > 1) ? x.discNumber + '-' : ''}${x.trackNumber}`
}

/** Option text for a candidate from any album: title — album · year · format · duration (· live). */
function multiLabel(c: Track, r?: RankedCandidate): string {
  const meta = [c.album, c.year, c.suffix?.toUpperCase(), formatDuration(c.duration), r?.live ? t('common.live') : ''].filter(Boolean)
  return `${c.title} — ${meta.join(' · ')}`
}

interface PairListProps {
  pairs: TrackPair[]
  /** Replacement options for one row: the new album's tracks, or that track's own candidates. */
  candidatesFor: (p: TrackPair) => Track[]
  label: (t: Track) => string
  onChange: (p: TrackPair[]) => void
}

/** One row per old track: number, title, arrow, replacement picker, and a note when it needs a look. */
function PairList({ pairs, candidatesFor, label, onChange }: PairListProps) {
  const oldTracks = pairs.map((p) => p.old)
  return (
    <ol class="pairs">
      {pairs.map((p, i) => {
        const options = candidatesFor(p)
        const note = noteFor(p)
        return (
          <li key={p.old.id} class={`pair ${p.status === 'skipped' ? 'is-skipped' : ''}`}>
            <span class="pair-num">{trackPos(p.old, oldTracks)}</span>
            <span class="pair-old">
              <span class="media-title">
                {p.old.title}
                {p.old.missing && <span class="tag-missing">{t('common.missing')}</span>}
              </span>
              <span class="media-sub">{formatDuration(p.old.duration)}</span>
            </span>
            <ArrowRight class="pair-arrow" size={16} strokeWidth={1.5} aria-hidden="true" />
            <select
              aria-label={t('pairs.replacementFor', { title: p.old.title })}
              value={p.new?.id ?? ''}
              onChange={(e) => {
                const id = e.currentTarget.value
                const next = [...pairs]
                next[i] = overridePair(p, options.find((c) => c.id === id) ?? null)
                onChange(next)
              }}
            >
              <option value="">{t('pairs.skip')}</option>
              {options.map((c) => (
                <option key={c.id} value={c.id}>
                  {label(c)}
                </option>
              ))}
            </select>
            {note && <span class={`pair-note ${p.status === 'unmatched' ? 'error' : ''}`}>{note}</span>}
          </li>
        )
      })}
    </ol>
  )
}

/** Only pairs that need a look get a note; a good match stays silent. */
function noteFor(p: TrackPair): string {
  if (p.status === 'uncertain') return reasonText(p.reason)
  if (p.status === 'unmatched') return t('reason.none')
  return ''
}

function reasonText(r: PairReason | undefined): string {
  if (!r) return t('status.uncertain')
  switch (r.code) {
    case 'position':
      return t('reason.position', { d1: r.d1, t1: r.t1, d2: r.d2, t2: r.t2 })
    case 'title':
      return t('reason.title')
    case 'none':
      return t('reason.none')
    case 'skipped':
      return t('reason.skipped')
    case 'live':
      return t('reason.live')
    case 'duration':
      return t('reason.duration', { seconds: r.seconds })
  }
}
