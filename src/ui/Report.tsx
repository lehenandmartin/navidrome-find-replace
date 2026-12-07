import { useState } from 'preact/hooks'
import type { Navidrome } from '../api/client'
import { backupFileName, serializeBackup, type BackupFile } from '../core/backup'
import { removeAddedFavorites, restoreBackup, type ApplyReport, type FavoritesResult, type RestoreResult } from '../core/workflow'
import { t, tn } from '../i18n'
import { unmarkHandled } from './handled'
import { CircleCheck, Download, Undo2 } from 'lucide-preact'
import { download, ErrorBox, ProgressBar } from './util'

export function downloadBackup(b: BackupFile) {
  download(backupFileName(b), serializeBackup(b))
}

export function Report({ client, report, handled, onNew }: { client: Navidrome; report: ApplyReport; handled: string[]; onNew: () => void }) {
  const [restore, setRestore] = useState<RestoreResult[] | null>(null)
  const [progress, setProgress] = useState<{ label: string; done: number; total: number } | null>(null)
  const [error, setError] = useState<unknown>(null)
  const [confirmUndo, setConfirmUndo] = useState(false)
  const [favUndone, setFavUndone] = useState<FavoritesResult | null>(null)
  const updated = report.results.filter((r) => r.status === 'updated')
  const problems = report.results.filter((r) => r.status !== 'updated')
  const favAdded = report.favorites?.ids ?? []
  const playlistCount = report.backup.playlists.length
  const canUndo = playlistCount > 0 || favAdded.length > 0

  async function undo() {
    setConfirmUndo(false)
    setError(null)
    try {
      setRestore(await restoreBackup(report.backup.playlists, client, (label, done, total) => setProgress({ label, done, total })))
      // Only the favorites this replacement really added.
      if (favAdded.length) setFavUndone(await removeAddedFavorites(favAdded, client))
      // Undone: these tracks need a replacement again.
      unmarkHandled(handled)
    } catch (e) {
      setError(e)
    } finally {
      setProgress(null)
    }
  }

  const statusClass = (st: string) => (st === 'updated' || st === 'restored' ? 'ok' : st === 'skipped' || st === 'unchanged' ? 'warn' : 'error')
  const summary = [
    tn('report.updatedCount', updated.length),
    problems.length > 0 ? tn('n.problems', problems.length) : '',
    favAdded.length > 0 ? tn('report.favAdded', favAdded.length) : '',
  ]
    .filter(Boolean)
    .join(' · ')

  return (
    <section class="page page-narrow">
      <header class="page-head">
        <div class="done-head">
          <CircleCheck size={24} strokeWidth={1.5} aria-hidden="true" />
          <h1>{t('report.done')}</h1>
        </div>
        <p class="lead">{summary}</p>
      </header>

      {report.results.length > 0 && (
        <ul class="list results-list">
          {report.results.map((r) => (
            <li key={r.playlistId} class="list-row">
              <span class="list-text">
                <span class="list-title">{r.name}</span>
                {r.status === 'updated' && <span class="list-tracks">{tn('report.replaced', r.replaced)}</span>}
                {r.message && <span class="list-tracks">{r.message}</span>}
              </span>
              <span class={`result-status ${statusClass(r.status)}`}>{t(`result.${r.status}`)}</span>
            </li>
          ))}
        </ul>
      )}
      {report.favorites?.error && <div class="notice notice-error">{t('report.favFailed', { message: report.favorites.error })}</div>}

      <div class="panel stack">
        <h2>{t('report.backupTitle')}</h2>
        {playlistCount > 0 && <p class="small muted">{t('report.backupBody', { playlists: tn('n.playlists', playlistCount) })}</p>}
        {confirmUndo ? (
          <div class="confirm">
            {playlistCount > 0 && <p>{t('report.undoConfirm', { playlists: tn('n.playlists', playlistCount) })}</p>}
            {favAdded.length > 0 && <p>{tn('report.undoFavorites', favAdded.length)}</p>}
            <div class="inline-row">
              <button type="button" class="btn btn-primary" onClick={undo}>
                {t('report.yesUndo')}
              </button>
              <button type="button" class="btn btn-quiet" onClick={() => setConfirmUndo(false)}>
                {t('common.cancel')}
              </button>
            </div>
          </div>
        ) : (
          <div class="inline-row">
            <button type="button" class="btn btn-quiet" onClick={() => downloadBackup(report.backup)} disabled={!canUndo}>
              <Download size={16} strokeWidth={1.5} aria-hidden="true" />
              {t('report.download')}
            </button>
            <button type="button" class="btn btn-quiet" onClick={() => setConfirmUndo(true)} disabled={!canUndo || !!progress || !!restore || !!favUndone}>
              <Undo2 size={16} strokeWidth={1.5} aria-hidden="true" />
              {t('report.undo')}
            </button>
          </div>
        )}
        {progress && <ProgressBar {...progress} />}
        <ErrorBox error={error} />
        {restore && <RestoreResults results={restore} statusClass={statusClass} />}
        {favUndone && <FavoritesUndone result={favUndone} />}
      </div>

      <div class="page-foot">
        <span />
        <button type="button" class="btn btn-primary" onClick={onNew}>
          {t('report.new')}
        </button>
      </div>
    </section>
  )
}

export function FavoritesUndone({ result }: { result: FavoritesResult }) {
  if (result.error) return <div class="notice notice-error">{t('report.favRemoveFailed', { message: result.error })}</div>
  return <p class="result-status ok">{tn('report.favRemoved', result.ids.length)}</p>
}

export function RestoreResults({ results, statusClass }: { results: RestoreResult[]; statusClass: (s: string) => string }) {
  return (
    <ul class="list results-list">
      {results.map((r) => (
        <li key={r.playlistId} class="list-row">
          <span class="list-text">
            <span class="list-title">{r.name}</span>
            {r.message && <span class="list-tracks">{r.message}</span>}
          </span>
          <span class={`result-status ${statusClass(r.status)}`}>{t(`result.${r.status}`)}</span>
        </li>
      ))}
    </ul>
  )
}
