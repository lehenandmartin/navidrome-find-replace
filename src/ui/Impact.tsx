import { useEffect, useMemo, useState } from 'preact/hooks'
import type { Navidrome } from '../api/client'
import { computePlaylistChange, toReplacementMap, type PlaylistChange } from '../core/diff'
import { describeError } from '../core/errors'
import { formatDuration } from '../core/mappers'
import { mapLimit } from '../core/pool'
import type { PlaylistInfo, Replacement, Track } from '../core/types'
import { applyChanges, favoritesToTransfer, handledOldIds, isEditable, type ApplyReport } from '../core/workflow'
import { markHandled } from './handled'
import { t, tn } from '../i18n'
import { ArrowRight, ChevronDown, Star } from 'lucide-preact'
import { Cover } from './Cover'
import { ErrorBox, PageHead, ProgressBar } from './util'

interface Props {
  client: Navidrome
  pairs: Replacement[]
  label: string
  onBack: () => void
  /** `handled`: old tracks fully taken care of, hidden from the suggestions from now on. */
  onDone: (report: ApplyReport, handled: string[]) => void
}

interface Scan {
  changes: PlaylistChange[]
  excluded: { notOwned: number; readonly: number }
  readErrors: { playlist: PlaylistInfo; message: string; detail?: string }[]
  scanned: number
}

export function Impact({ client, pairs, label, onBack, onDone }: Props) {
  const [scan, setScan] = useState<Scan | null>(null)
  const [progress, setProgress] = useState<{ label: string; done: number; total: number } | null>(null)
  const [error, setError] = useState<unknown>(null)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [dedupe, setDedupe] = useState<Set<string>>(new Set())
  const [confirming, setConfirming] = useState(false)
  const [expanded, setExpanded] = useState<Set<string>>(new Set())
  const [applying, setApplying] = useState(false)
  /** New tracks to add to the favorites (null while checking). */
  const [favorites, setFavorites] = useState<string[] | null>(null)
  const [transferFavorites, setTransferFavorites] = useState(true)

  // Fresh favorite status of both sides: the search results may be stale.
  useEffect(() => {
    let cancelled = false
    setFavorites(null)
    ;(async () => {
      const ids = [...new Set(pairs.flatMap((p) => [p.old.id, p.new.id]))]
      const fresh = new Map<string, boolean>()
      await mapLimit(ids, 4, async (id) => {
        fresh.set(id, !!(await client.song(id)).starred)
      })
      const withStars = pairs.map((p) => ({
        old: { ...p.old, starred: fresh.get(p.old.id) ?? p.old.starred },
        new: { ...p.new, starred: fresh.get(p.new.id) ?? p.new.starred },
      }))
      if (!cancelled) setFavorites(favoritesToTransfer(withStars))
    })().catch(() => !cancelled && setFavorites([]))
    return () => {
      cancelled = true
    }
  }, [pairs, client])

  const byId = useMemo(() => {
    const m = new Map<string, Track>()
    for (const p of pairs) {
      m.set(p.old.id, p.old)
      m.set(p.new.id, p.new)
    }
    return m
  }, [pairs])

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        const map = toReplacementMap(pairs)
        setProgress({ label: t('progress.listing'), done: 0, total: 0 })
        const all = await client.playlists()
        const username = client.session.username
        const editable = all.filter((p) => isEditable(p, username))
        const excluded = {
          notOwned: all.filter((p) => p.owner !== username).length,
          readonly: all.filter((p) => p.owner === username && !isEditable(p, username)).length,
        }
        const readErrors: Scan['readErrors'] = []
        const results = await mapLimit(
          editable,
          4,
          (p) => client.read(p.id),
          (done, total) => !cancelled && setProgress({ label: t('progress.reading'), done, total }),
        )
        const changes: PlaylistChange[] = []
        results.forEach((r, i) => {
          if (r.status === 'rejected') {
            const d = describeError(r.reason)
            readErrors.push({ playlist: editable[i], message: d.message, detail: d.detail })
          } else {
            const c = computePlaylistChange({ ...r.value, name: r.value.name || editable[i].name }, map)
            if (c) changes.push(c)
          }
        })
        changes.sort((a, b) => a.name.localeCompare(b.name))
        if (cancelled) return
        setScan({ changes, excluded, readErrors, scanned: editable.length })
        setSelected(new Set(changes.map((c) => c.playlistId)))
        setProgress(null)
      } catch (e) {
        if (!cancelled) {
          setError(e)
          setProgress(null)
        }
      }
    })()
    return () => {
      cancelled = true
    }
  }, [pairs, client])

  const toggle = (set: Set<string>, id: string, on: boolean) => {
    const n = new Set(set)
    if (on) n.add(id)
    else n.delete(id)
    return n
  }

  const chosen = scan?.changes.filter((c) => selected.has(c.playlistId)) ?? []
  const totalOcc = chosen.reduce((n, c) => n + c.occurrences.length, 0)
  const favToAdd = transferFavorites && favorites ? favorites : []
  const hasWork = chosen.length > 0 || favToAdd.length > 0

  async function apply() {
    setApplying(true)
    setError(null)
    try {
      const plans = chosen.map((change) => ({ change, dedupe: dedupe.has(change.playlistId) }))
      const report = await applyChanges(
        plans,
        client,
        { server: client.session.serverUrl, username: client.session.username },
        (label, done, total) => setProgress({ label, done, total }),
        undefined,
        favToAdd,
      )
      const handled = handledOldIds(pairs, plans, report)
      markHandled(handled)
      onDone(report, handled)
    } catch (e) {
      setError(e)
    } finally {
      setApplying(false)
      setProgress(null)
    }
  }

  const title = (id: string) => {
    const x = byId.get(id)
    return x ? `${x.title}${x.album ? ` (${x.album})` : ''}` : id
  }

  /** A track as two lines: title, then album · year · format · duration, so two releases stay distinguishable. */
  const trackCell = (id: string) => {
    const x = byId.get(id)
    if (!x) return <span class="muted">{id}</span>
    return (
      <span class="pair-old">
        <span class="media-title">
          {x.title}
          {x.missing && <span class="tag-missing">{t('common.missing')}</span>}
        </span>
        <span class="media-sub">{[x.album, x.year, x.suffix?.toUpperCase(), formatDuration(x.duration)].filter(Boolean).join(' · ')}</span>
      </span>
    )
  }

  const scannedLine = scan
    ? [
        tn('impact.scanned', scan.scanned),
        scan.excluded.notOwned > 0 ? tn('impact.notOwned', scan.excluded.notOwned) : '',
        scan.excluded.readonly > 0 ? tn('impact.readonly', scan.excluded.readonly) : '',
      ]
        .filter(Boolean)
        .join(' ')
    : undefined

  return (
    <section class="page">
      <PageHead title={label} lead={scannedLine} back={t('impact.back')} onBack={onBack} />
      {progress && <ProgressBar {...progress} />}
      <ErrorBox error={error} />

      {scan && (
        <>
          {scan.readErrors.length > 0 && (
            <div class="notice">
              <strong>{tn('impact.readErrors', scan.readErrors.length)}</strong>
              {scan.readErrors.map((e) => (
                <p key={e.playlist.id}>
                  {e.playlist.name} : {e.message} {e.detail && <span class="muted">{e.detail}</span>}
                </p>
              ))}
            </div>
          )}

          {scan.changes.length === 0 ? (
            <p class="notice">{favorites?.length ? t('impact.nonePlaylists') : t('impact.none')}</p>
          ) : (
            <ul class="list impact">
              {scan.changes.map((c) => {
                const open = expanded.has(c.playlistId)
                return (
                  <li key={c.playlistId} class="list-row">
                    <label class="check">
                      <input
                        type="checkbox"
                        checked={selected.has(c.playlistId)}
                        onChange={(e) => setSelected(toggle(selected, c.playlistId, e.currentTarget.checked))}
                        disabled={applying}
                        aria-label={c.name}
                      />
                    </label>
                    <div class="list-main with-cover static">
                      <Cover client={client} id={`pl-${c.playlistId}`} label={c.name} size={40} />
                      <span class="list-text">
                        <span class="list-title">{c.name}</span>
                        <span class="list-tracks">
                          <span class="num">{tn('n.occurrences', c.occurrences.length)}</span> · {t('impact.inTotal', { tracks: tn('n.tracks', c.originalIds.length) })}
                        </span>
                      </span>
                    </div>
                    <button type="button" class="btn-text quiet" aria-expanded={open} onClick={() => setExpanded(toggle(expanded, c.playlistId, !open))}>
                      {t('impact.details')}
                      <ChevronDown size={16} strokeWidth={1.5} style={{ transform: open ? 'rotate(180deg)' : undefined }} aria-hidden="true" />
                    </button>
                    {open && (
                      <ol class="occ">
                        {c.occurrences.map((o) => (
                          <li key={o.position}>
                            <span class="pair-num">{o.position}</span>
                            {trackCell(o.oldId)}
                            <ArrowRight size={14} strokeWidth={1.5} aria-hidden="true" />
                            {trackCell(o.newId)}
                          </li>
                        ))}
                      </ol>
                    )}
                    {c.duplicateIds.length > 0 && (
                      <div class="dup">
                        <p class="field-warn">{t('impact.duplicates', { n: c.duplicateIds.length, titles: c.duplicateIds.map(title).join(', ') })}</p>
                        <label class="check small">
                          <input
                            type="checkbox"
                            checked={dedupe.has(c.playlistId)}
                            onChange={(e) => setDedupe(toggle(dedupe, c.playlistId, e.currentTarget.checked))}
                            disabled={applying}
                          />
                          {tn('impact.dedupe', c.originalIds.length - c.dedupedIds.length)}
                        </label>
                      </div>
                    )}
                  </li>
                )
              })}
            </ul>
          )}

          {favorites === null && <p class="fine">{t('fav.checking')}</p>}
          {favorites && favorites.length > 0 && (
            <div class="panel fav-panel">
              <Star size={18} strokeWidth={1.5} aria-hidden="true" />
              <div class="stack">
                <span>
                  <strong>{t('fav.title')}</strong> <span class="muted">{tn('fav.body', favorites.length)}</span>
                </span>
                <label class="check small">
                  <input
                    type="checkbox"
                    checked={transferFavorites}
                    onChange={(e) => setTransferFavorites(e.currentTarget.checked)}
                    disabled={applying}
                  />
                  {tn('fav.option', favorites.length)}
                </label>
              </div>
            </div>
          )}

          {confirming ? (
            <div class="confirm">
              {chosen.length > 0 && (
                <p>
                  <strong>
                    {t('impact.confirmTitle', { playlists: tn('n.playlists', chosen.length), replacements: tn('n.replacements', totalOcc) })}
                  </strong>
                </p>
              )}
              {favToAdd.length > 0 && (
                <p>
                  <strong>{tn('impact.confirmFavorites', favToAdd.length)}</strong>
                </p>
              )}
              {chosen.length > 0 && <p class="small">{t('impact.confirmBody')}</p>}
              <div class="inline-row">
                <button type="button" class="btn btn-primary" onClick={apply} disabled={applying}>
                  {applying ? t('impact.applying') : t('impact.yesApply')}
                </button>
                <button type="button" class="btn btn-quiet" onClick={() => setConfirming(false)} disabled={applying}>
                  {t('common.cancel')}
                </button>
              </div>
            </div>
          ) : (
            hasWork &&
            favorites !== null && (
              <div class="page-foot">
                <span />
                <button type="button" class="btn btn-primary" onClick={() => setConfirming(true)}>
                  {chosen.length > 0 ? t('impact.apply', { playlists: tn('n.playlists', chosen.length) }) : t('impact.applyFavorites')}
                </button>
              </div>
            )
          )}
        </>
      )}
    </section>
  )
}
