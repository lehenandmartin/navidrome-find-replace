import { Code, LogOut } from 'lucide-preact'
import { useEffect, useRef, useState } from 'preact/hooks'
import { Navidrome } from '../api/client'
import { clearSession, loadSession } from '../api/session'
import type { Replacement } from '../core/types'
import type { ApplyReport } from '../core/workflow'
import { onLocaleChange, t, type Key } from '../i18n'
import { AlbumMode, type AlbumPrefill } from './AlbumMode'
import { Brand, REPO_URL } from './Brand'
import { useHandledScope } from './handled'
import { Impact } from './Impact'
import { Login } from './Login'
import { Report } from './Report'
import { Restore } from './Restore'
import { Start, type StartChoice } from './Start'
import { Sidebar, useSuggestions } from './Suggestions'
import { TrackMode } from './TrackMode'
import { LanguageSelect } from './util'

export function App() {
  const [client, setClient] = useState<Navidrome | null>(() => {
    const s = loadSession()
    return s ? new Navidrome(s) : null
  })
  const [warning, setWarning] = useState<Key | undefined>()
  // Re-render everything when the language changes.
  const [, setLocaleVersion] = useState(0)
  useEffect(() => onLocaleChange(() => setLocaleVersion((v) => v + 1)), [])

  if (!client) {
    return (
      <Login
        onLogin={(c, w) => {
          setClient(c)
          setWarning(w)
        }}
      />
    )
  }

  return (
    <Workspace
      // A new session gets a fresh workspace (pages, suggestions…).
      key={`${client.session.serverUrl}|${client.session.username}`}
      client={client}
      warning={warning}
      onDismissWarning={() => setWarning(undefined)}
      onLogout={() => {
        clearSession()
        setClient(null)
        setWarning(undefined)
      }}
    />
  )
}

/** Where a replacement is prepared. */
type Builder = { kind: 'start' } | { kind: 'track'; n: number } | { kind: 'album'; n: number; prefill: AlbumPrefill | null } | { kind: 'restore'; n: number }
/** Shown over the builder, which stays mounted so "back" finds it as it was. */
type Overlay = { kind: 'impact'; pairs: Replacement[]; label: string; n: number } | { kind: 'report'; report: ApplyReport; handled: string[] }

interface WorkspaceProps {
  client: Navidrome
  warning?: Key
  onDismissWarning: () => void
  onLogout: () => void
}

function Workspace({ client, warning, onDismissWarning, onLogout }: WorkspaceProps) {
  const [builder, setBuilder] = useState<Builder>({ kind: 'start' })
  const [overlay, setOverlay] = useState<Overlay | null>(null)
  // On narrow screens only one side shows: the list of things to fix, or what is open.
  const [pane, setPane] = useState<'library' | 'main'>('main')
  const counter = useRef(0)
  useHandledScope(client.session.serverUrl, client.session.username)
  const canList = client.session.isAdmin && client.hasNative
  const suggestions = useSuggestions(client, canList)

  const show = (b: Builder) => {
    setBuilder(b)
    setOverlay(null)
    setPane('main')
    window.scrollTo({ top: 0 })
  }
  const toStart = () => show({ kind: 'start' })
  const pick = (c: StartChoice) => show(c === 'album' ? { kind: 'album', n: ++counter.current, prefill: null } : { kind: c, n: ++counter.current })
  const preview = (pairs: Replacement[], label: string) => {
    setOverlay({ kind: 'impact', pairs, label, n: ++counter.current })
    window.scrollTo({ top: 0 })
  }
  const activeAlbumId = builder.kind === 'album' && !overlay ? builder.prefill?.oldAlbum.id : undefined

  return (
    <div class="app" data-pane={pane}>
      <header class="topbar">
        <Brand />
        <Account client={client} onLogout={onLogout} />
      </header>
      <div class="shell">
        <Sidebar
          client={client}
          state={suggestions}
          canList={canList}
          activeAlbumId={activeAlbumId}
          creating={builder.kind === 'start' && !overlay}
          onOpen={(prefill) => show({ kind: 'album', n: ++counter.current, prefill })}
          onNew={toStart}
        />
        <main class="main">
          {warning && (
            <div class="notice notice-ok" style={{ marginBottom: 20, maxWidth: 960 }}>
              <span>{t(warning)}</span>
              <button type="button" class="btn-text quiet" onClick={onDismissWarning}>
                {t('common.dismiss')}
              </button>
            </div>
          )}
          <div hidden={!!overlay}>
            {builder.kind === 'start' && <Start onPick={pick} onBack={() => setPane('library')} />}
            {builder.kind === 'track' && <TrackMode key={builder.n} client={client} onPreview={preview} onBack={toStart} />}
            {builder.kind === 'album' && <AlbumMode key={builder.n} client={client} prefill={builder.prefill} onPreview={preview} onBack={toStart} />}
            {builder.kind === 'restore' && <Restore key={builder.n} client={client} onBack={toStart} />}
          </div>
          {overlay?.kind === 'impact' && (
            <Impact
              key={overlay.n}
              client={client}
              pairs={overlay.pairs}
              label={overlay.label}
              onBack={() => setOverlay(null)}
              onDone={(report, handled) => {
                setOverlay({ kind: 'report', report, handled })
                window.scrollTo({ top: 0 })
              }}
            />
          )}
          {overlay?.kind === 'report' && <Report client={client} report={overlay.report} handled={overlay.handled} onNew={toStart} />}
        </main>
      </div>
    </div>
  )
}

/** Who is signed in where, the language, and the way out. */
function Account({ client, onLogout }: { client: Navidrome; onLogout: () => void }) {
  const ref = useRef<HTMLDetailsElement>(null)
  const s = client.session
  const host = s.serverUrl.replace(/^https?:\/\//, '')

  useEffect(() => {
    const close = (e: Event) => {
      const el = ref.current
      if (el?.open && !el.contains(e.target as Node)) el.open = false
    }
    document.addEventListener('pointerdown', close)
    return () => document.removeEventListener('pointerdown', close)
  }, [])

  return (
    <details class="menu account" ref={ref}>
      <summary class="account-btn">
        <span class="avatar" aria-hidden="true">
          {s.username.slice(0, 1).toUpperCase()}
        </span>
        <span class="account-name">{s.username}</span>
      </summary>
      <div class="menu-pop account-pop">
        <div class="account-info">
          <span class="row-label">{t('acct.server')}</span>
          <span class="account-host">{host}</span>
          <span class="muted small">
            {s.serverVersion ? `Navidrome ${s.serverVersion.split(' ')[0]}` : 'Navidrome'}
            {s.isAdmin && ' · admin'}
          </span>
        </div>
        <LanguageSelect />
        <a class="menu-item" href={REPO_URL} target="_blank" rel="noreferrer">
          <Code size={16} strokeWidth={1.5} aria-hidden="true" />
          {t('acct.source')}
        </a>
        <button type="button" class="menu-item" onClick={onLogout}>
          <LogOut size={16} strokeWidth={1.5} aria-hidden="true" />
          {t('common.signOut')}
        </button>
      </div>
    </details>
  )
}
