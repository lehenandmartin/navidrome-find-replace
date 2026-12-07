import { ArrowLeft } from 'lucide-preact'
import { useEffect, useState } from 'preact/hooks'
import { describeError } from '../core/errors'
import { detectLocale, getLocale, LOCALES, setLocale, t, type Locale } from '../i18n'

export function useDebounced<T>(value: T, ms: number): T {
  const [v, setV] = useState(value)
  useEffect(() => {
    const id = setTimeout(() => setV(value), ms)
    return () => clearTimeout(id)
  }, [value, ms])
  return v
}

export function download(filename: string, text: string, type = 'application/json'): void {
  const url = URL.createObjectURL(new Blob([text], { type }))
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function ErrorBox({ error }: { error: unknown }) {
  if (!error) return null
  const { message, detail } = describeError(error)
  return (
    <div class="notice notice-error" role="alert">
      <strong>{message}</strong>
      {detail && <p>{detail}</p>}
    </div>
  )
}

export function ProgressBar({ label, done, total }: { label: string; done: number; total: number }) {
  const pct = total > 0 ? Math.round((done / total) * 100) : 0
  return (
    <div class="progress" role="status">
      <div class="progress-label">
        {label} {total > 0 && <span class="num">{done} / {total}</span>}
      </div>
      <div class="progress-track">
        <div class="progress-fill" style={{ width: `${pct}%` }} />
      </div>
    </div>
  )
}

/** Title of a page, with the way back to where it was opened from. */
export function PageHead({ title, lead, back, onBack }: { title: string; lead?: string; back?: string; onBack: () => void }) {
  return (
    <header class="page-head">
      <button type="button" class="btn-text back-always" onClick={onBack}>
        <ArrowLeft size={16} strokeWidth={1.5} aria-hidden="true" />
        {back ?? t('start.title')}
      </button>
      <h1>{title}</h1>
      {lead && <p class="lead">{lead}</p>}
    </header>
  )
}

/** Language picker, shown on the sign-in page and in the account menu. */
export function LanguageSelect() {
  return (
    <label class="lang">
      <span class="visually-hidden">{t('lang.label')}</span>
      <select value={getLocale()} onChange={(e) => changeLocale(e.currentTarget.value as Locale)} aria-label={t('lang.label')}>
        {(Object.keys(LOCALES) as Locale[]).map((l) => (
          <option key={l} value={l}>
            {LOCALES[l]['lang.name']}
          </option>
        ))}
      </select>
    </label>
  )
}

const LANG_KEY = 'navidrome-find-replace.lang'

/** Saved choice, else the browser's languages. */
export function initialLocale(): Locale {
  try {
    const saved = localStorage.getItem(LANG_KEY)
    if (saved && saved in LOCALES) return saved as Locale
  } catch {
    /* storage unavailable */
  }
  return detectLocale(navigator.languages?.length ? navigator.languages : [navigator.language])
}

export function changeLocale(l: Locale): void {
  try {
    localStorage.setItem(LANG_KEY, l)
  } catch {
    /* storage unavailable */
  }
  applyLocale(l)
}

export function applyLocale(l: Locale): void {
  document.documentElement.lang = l
  setLocale(l)
}
