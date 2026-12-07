import { useCallback, useEffect, useRef, useState } from 'preact/hooks'
import type { Navidrome } from '../api/client'
import { describeError } from '../core/errors'
import { mapLimit } from '../core/pool'
import { findAcrossLibrary } from '../api/trackSearch'
import { matchAlbums } from '../core/matching'
import { candidateQuery, fullScore, groupMissingByAlbum, rankCandidates, type MissingAlbum } from '../core/suggest'
import { coverage, restrictMatch, type MultiMatch } from '../core/trackmatch'
import type { AlbumSummary } from '../core/types'
import type { AlbumPrefill } from './AlbumMode'
import { t, tn } from '../i18n'
import { Plus, RefreshCw } from 'lucide-preact'
import { Cover } from './Cover'
import { useHandled } from './handled'

interface Candidate {
  album: AlbumSummary
  score: number
  /** Old tracks this album can replace. */
  found: number
}

/** Replacement found track by track, across several albums. */
interface TrackSuggestion {
  match: MultiMatch
  found: number
  total: number
  albums: string[]
}

interface Row {
  missing: MissingAlbum
  state: 'searching' | 'done' | 'error'
  candidates: Candidate[]
  tracks?: TrackSuggestion
}

export interface SuggestionsState {
  rows: Row[] | null
  loading: boolean
  error: unknown
  reload: () => void
}

/**
 * Loads albums with missing files, and a likely replacement for each, as soon as the
 * session allows it (admin + native API). Lives in App so it survives screen changes.
 */
export function useSuggestions(client: Navidrome, enabled: boolean): SuggestionsState {
  const [rows, setRows] = useState<Row[] | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const run = useRef(0)

  const reload = useCallback(async () => {
    const id = ++run.current
    setLoading(true)
    setError(null)
    try {
      const groups = groupMissingByAlbum(await client.missingTracks())
      let current: Row[] = groups.map((missing) => ({ missing, state: 'searching', candidates: [] }))
      if (id !== run.current) return
      setRows(current)
      await mapLimit(groups, 3, async (g, i) => {
        let patch: Partial<Row>
        try {
          patch = { state: 'done', ...(await findCandidates(client, g)) }
        } catch {
          patch = { state: 'error' }
        }
        if (id !== run.current) return
        current = current.map((r, j) => (j === i ? { ...r, ...patch } : r))
        setRows(current)
      })
    } catch (e) {
      if (id === run.current) setError(e)
    } finally {
      if (id === run.current) setLoading(false)
    }
  }, [client])

  useEffect(() => {
    if (enabled) reload()
    else setRows(null)
    return () => {
      run.current++
    }
  }, [enabled, reload])

  return { rows, loading, error, reload }
}

/** The row without the tracks already replaced this session, or null when nothing is left. */
function remaining(row: Row, handled: ReadonlySet<string>): Row | null {
  const tracks = row.missing.tracks.filter((t) => !handled.has(t.id))
  if (tracks.length === 0) return null
  if (tracks.length === row.missing.tracks.length) return row
  let multi = row.tracks
  if (multi) {
    const match = restrictMatch(multi.match, new Set(tracks.map((t) => t.id)))
    const cov = coverage(match.pairs)
    const albums = [...new Map(match.pairs.flatMap((p) => (p.new ? [[p.new.albumId, p.new.album] as const] : []))).values()]
    multi = cov.found ? { match, found: cov.found, total: cov.total, albums } : undefined
  }
  return { ...row, missing: { ...row.missing, tracks }, tracks: multi }
}

/** The prefill for the album page: best single album, or the track-by-track match when it covers more. */
export function prefillFor(row: Row): AlbumPrefill {
  const { missing } = row
  const best = row.candidates[0]
  const oldAlbum: AlbumSummary = {
    id: missing.albumId,
    name: missing.album,
    artist: missing.artist,
    year: missing.year,
    songCount: missing.tracks.length,
    coverArt: missing.albumId ? `al-${missing.albumId}` : undefined,
    missing: true,
  }
  if (tracksFirst(row)) return { oldAlbum, oldTracks: missing.tracks, multi: row.tracks!.match }
  return { oldAlbum, oldTracks: missing.tracks, newAlbum: best?.album }
}

/** Track by track wins when it replaces more tracks than the best single album. */
function tracksFirst(row: Row): boolean {
  return !!row.tracks && row.tracks.found > (row.candidates[0]?.found ?? 0)
}

/** What the row proposes, in a few words. */
function proposal(row: Row): { text: string; warn?: boolean } {
  if (row.state === 'searching') return { text: t('sugg.searching') }
  if (row.state === 'error') return { text: t('sugg.failed'), warn: true }
  if (tracksFirst(row)) {
    const tr = row.tracks!
    const partial = tr.found < tr.total ? ` · ${tr.found}/${tr.total}` : ''
    // One album: name it ("Pure Shores → Saints & Sinners" says more than "tracks from 1 album").
    if (tr.albums.length === 1) return { text: `→ ${tr.albums[0]}${partial}`, warn: tr.found < tr.total }
    return { text: `${t('sugg.tracksFrom', { albums: tn('n.albums', tr.albums.length) })}${partial}`, warn: tr.found < tr.total }
  }
  const best = row.candidates[0]
  if (best) return { text: `→ ${best.album.name}${best.album.year ? ` (${best.album.year})` : ''}`, warn: best.score <= 0.8 }
  return { text: t('sugg.none'), warn: true }
}

interface SidebarProps {
  client: Navidrome
  state: SuggestionsState
  /** Albums with missing files are only listed for administrators, through the native API. */
  canList: boolean
  activeAlbumId?: string
  creating: boolean
  onOpen: (p: AlbumPrefill) => void
  onNew: () => void
}

/** Left column: a new replacement, then the albums whose files went missing, with what could replace them. */
export function Sidebar({ client, state, canList, activeAlbumId, creating, onOpen, onNew }: SidebarProps) {
  const { rows: allRows, loading, error, reload } = state
  const handled = useHandled()
  const rows = allRows?.flatMap((r) => remaining(r, handled) ?? []) ?? null

  return (
    <nav class="library" aria-label={t('lib.toFix')}>
      <button type="button" class={`btn btn-primary lib-new ${creating ? 'active' : ''}`} onClick={onNew}>
        <Plus size={16} strokeWidth={2} aria-hidden="true" />
        {t('lib.new')}
      </button>

      <div class="lib-head">
        <span>{t('lib.toFix')}</span>
        {canList && (
          <button type="button" class="icon-btn" title={t('sugg.refresh')} aria-label={t('sugg.refresh')} onClick={reload} disabled={loading}>
            <RefreshCw size={16} strokeWidth={1.5} />
          </button>
        )}
      </div>
      {!canList && <p class="lib-empty">{client.session.isAdmin ? t('lib.noNative') : t('lib.adminOnly')}</p>}
      {canList && error ? (
        <p class="lib-empty">
          {t('sugg.loadError', { message: describeError(error).message })}{' '}
          <button type="button" class="btn-text" onClick={reload}>
            {t('common.retry')}
          </button>
        </p>
      ) : null}
      {canList && !error && !rows && <p class="lib-empty">{t('sugg.checking')}</p>}
      {canList && rows && rows.length === 0 && <p class="lib-empty">{t('lib.nothing')}</p>}
      {rows && rows.length > 0 && (
        <ul class="lib-list">
          {rows.map((r) => {
            const p = proposal(r)
            const active = r.missing.albumId === activeAlbumId
            return (
              <li key={r.missing.albumId || r.missing.album}>
                <button
                  type="button"
                  class={`lib-row ${active ? 'active' : ''} ${r.state === 'searching' ? 'is-busy' : ''}`}
                  onClick={() => onOpen(prefillFor(r))}
                  aria-current={active ? 'true' : undefined}
                >
                  <Cover client={client} id={r.missing.albumId ? `al-${r.missing.albumId}` : undefined} label={r.missing.album} size={40} />
                  <span class="lib-text">
                    <span class="lib-name">{r.missing.album || t('sugg.noAlbum')}</span>
                    <span class="lib-meta">
                      {[r.missing.artist, tn('n.missingTracks', r.missing.tracks.length)].filter(Boolean).join(' · ')}
                    </span>
                    <span class={`lib-meta ${p.warn ? 'warn' : ''}`}>{p.text}</span>
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </nav>
  )
}

/**
 * Replacement for one missing album: the best single albums first; when none of them
 * replaces every track cleanly, a track-by-track search across the whole library.
 */
async function findCandidates(client: Navidrome, m: MissingAlbum): Promise<Pick<Row, 'candidates' | 'tracks'>> {
  const queries = [...new Set([`${candidateQuery(m)} ${m.artist}`.trim(), candidateQuery(m)])]
  const found: AlbumSummary[] = []
  for (const q of queries) found.push(...(await client.search(q, { albums: 15, songs: 0 })).albums)
  const top = rankCandidates(m, found).slice(0, 3)
  const scored = await mapLimit(top, 2, async (c) => {
    const tracks = await client.albumTracks(c.album.id)
    const pairs = matchAlbums(m.tracks, tracks).pairs
    return {
      album: c.album,
      score: fullScore(m, c.album, tracks),
      found: pairs.filter((p) => p.status !== 'unmatched').length,
      complete: pairs.every((p) => p.status === 'ok'),
    }
  })
  const albums = scored
    .flatMap((s) => (s.status === 'fulfilled' ? [s.value] : []))
    .filter((c) => c.score > 0.3)
    .sort((a, b) => b.score - a.score)
  const candidates: Candidate[] = albums.map(({ album, score, found }) => ({ album, score, found }))
  if (albums[0]?.complete) return { candidates }

  const match = await findAcrossLibrary(client, m.tracks, m.albumId || undefined)
  const cov = coverage(match.pairs)
  if (cov.found === 0) return { candidates }
  const names = [...new Map(match.pairs.flatMap((p) => (p.new ? [[p.new.albumId, p.new.album] as const] : []))).values()]
  return { candidates, tracks: { match, found: cov.found, total: cov.total, albums: names } }
}
