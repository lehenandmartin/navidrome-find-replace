import { useEffect, useRef, useState } from 'preact/hooks'
import type { Navidrome } from '../api/client'
import { formatDuration, formatsOf, trackFromNative } from '../core/mappers'
import { mapLimit } from '../core/pool'
import type { AlbumSummary, Track } from '../core/types'
import { t, tn } from '../i18n'
import { Search, X } from 'lucide-preact'
import { Cover } from './Cover'
import { useDebounced } from './util'

type Kind = 'album' | 'song'
type Result = { kind: 'album'; album: AlbumSummary } | { kind: 'song'; track: Track }

const formatCache = new Map<string, string[]>()

interface Props {
  client: Navidrome
  kind: Kind
  label: string
  /** Also look for missing albums/songs (native API only). */
  includeMissing?: boolean
  onPick: (r: Result) => void
}

/** Debounced autocomplete over search3 (plus missing items from the native API). */
export function SearchBox({ client, kind, label, includeMissing, onPick }: Props) {
  const [q, setQ] = useState('')
  const debounced = useDebounced(q.trim(), 300)
  const [results, setResults] = useState<Result[]>([])
  const [loading, setLoading] = useState(false)
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const [, setTick] = useState(0)
  const reqId = useRef(0)
  const listId = useRef(`sb-${Math.random().toString(36).slice(2)}`).current

  useEffect(() => {
    if (debounced.length < 2) {
      setResults([])
      return
    }
    const id = ++reqId.current
    setLoading(true)
    ;(async () => {
      const out: Result[] = []
      const tasks: Promise<void>[] = [
        client.search(debounced, kind === 'album' ? { albums: 10, songs: 0 } : { albums: 0, songs: 12 }).then((r) => {
          if (kind === 'album') out.push(...r.albums.map((album): Result => ({ kind: 'album', album })))
          else out.push(...r.songs.map((track): Result => ({ kind: 'song', track })))
        }),
      ]
      if (includeMissing && client.hasNative) {
        tasks.push(
          (kind === 'album'
            ? client.searchMissingAlbums(debounced).then((as) => as.map((album): Result => ({ kind: 'album', album })))
            : client
                .native('/api/song', { start: 0, end: 8, sort: 'title', order: 'ASC', filters: { title: debounced, missing: true } })
                .then(({ data }) => (data as Record<string, unknown>[]).map((r): Result => ({ kind: 'song', track: trackFromNative(r) })))
          )
            .then((rs) => void out.push(...rs))
            .catch(() => undefined),
        )
      }
      await Promise.allSettled(tasks)
      if (id !== reqId.current) return
      setResults(out)
      setOpen(true)
      setActive(-1)
      setLoading(false)
      // Album formats are not in search results: fetch them in the background.
      if (kind === 'album') {
        const todo = out.flatMap((r) => (r.kind === 'album' && !formatCache.has(r.album.id) ? [r.album.id] : []))
        await mapLimit(todo, 3, async (albumId) => {
          formatCache.set(albumId, formatsOf(await client.albumTracks(albumId)))
          if (id === reqId.current) setTick((x) => x + 1)
        })
      }
    })().catch(() => {
      if (id === reqId.current) setLoading(false)
    })
  }, [debounced, kind, includeMissing, client])

  function pick(r: Result) {
    setOpen(false)
    setQ('')
    setResults([])
    onPick(r)
  }

  function onKey(e: KeyboardEvent) {
    if (!open || results.length === 0) return
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setActive((a) => Math.min(results.length - 1, a + 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActive((a) => Math.max(0, a - 1))
    } else if (e.key === 'Enter' && active >= 0) {
      e.preventDefault()
      pick(results[active])
    } else if (e.key === 'Escape') {
      setOpen(false)
    }
  }

  return (
    <div class="picker">
      <label class="row-label" for={`${listId}-in`}>
        {label}
      </label>
      <div class="search">
        <Search size={16} strokeWidth={1.5} aria-hidden="true" />
        <input
          id={`${listId}-in`}
          type="search"
          value={q}
          placeholder={kind === 'album' ? t('search.placeholderAlbum') : t('search.placeholderSong')}
          onInput={(e) => setQ(e.currentTarget.value)}
          onKeyDown={onKey}
          onFocus={() => results.length && setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          autoComplete="off"
        />
        {loading && <span class="spinner" aria-label={t('common.searching')} />}
      </div>
      {open && (
        <ul class="results" id={listId} role="listbox">
          {results.length === 0 && <li class="empty">{t('search.noResults')}</li>}
          {results.map((r, i) => (
            <li
              key={(r.kind === 'album' ? r.album.id : r.track.id) + i}
              role="option"
              aria-selected={i === active}
              class={i === active ? 'active' : ''}
              onMouseDown={(e) => {
                e.preventDefault()
                pick(r)
              }}
            >
              {r.kind === 'album' ? <AlbumRow client={client} album={r.album} /> : <SongRow client={client} track={r.track} />}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function MissingTag() {
  return <span class="tag-missing">{t('common.missing')}</span>
}

export function AlbumRow({ client, album }: { client: Navidrome; album: AlbumSummary }) {
  const formats = album.formats ?? formatCache.get(album.id)
  return (
    <div class="media">
      <Cover client={client} id={album.coverArt} label={album.name} size={40} />
      <div class="media-text">
        <div class="media-title">
          {album.name}
          {album.missing && <MissingTag />}
        </div>
        <div class="media-sub">{[album.artist, album.year, tn('n.tracks', album.songCount), formats?.join(' / ')].filter(Boolean).join(' · ')}</div>
      </div>
    </div>
  )
}

export function SongRow({ client, track }: { client: Navidrome; track: Track }) {
  return (
    <div class="media">
      <Cover client={client} id={track.coverArt} label={track.album || track.title} size={40} />
      <div class="media-text">
        <div class="media-title">
          {track.title}
          {track.missing && <MissingTag />}
        </div>
        <div class="media-sub">
          {[track.artist, track.album, track.year, track.suffix?.toUpperCase(), formatDuration(track.duration)].filter(Boolean).join(' · ')}
        </div>
      </div>
    </div>
  )
}

/** What was picked, in place of its search box; the ✕ goes back to searching. */
export function Picked({ children, label, onClear }: { children: preact.ComponentChildren; label: string; onClear?: () => void }) {
  return (
    <div class="picker">
      <span class="row-label">{label}</span>
      <div class="picked">
        {children}
        {onClear && (
          <button type="button" class="icon-btn" onClick={onClear} title={t('common.change')} aria-label={t('common.change')}>
            <X size={16} strokeWidth={1.5} />
          </button>
        )}
      </div>
    </div>
  )
}
