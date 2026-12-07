import { t } from '../i18n'

export const REPO_URL = 'https://github.com/lehenandmartin/navidrome-find-replace'

/** Lucide's "replace" icon, drawn in the page background on the amber tile. */
const PATHS = [
  'M14 4a1 1 0 0 1 1-1',
  'M15 10a1 1 0 0 1-1-1',
  'M21 4a1 1 0 0 0-1-1',
  'M21 9a1 1 0 0 1-1 1',
  'm3 7 3 3 3-3',
  'M6 10V5a2 2 0 0 1 2-2h2',
]

export function BrandMark({ size = 24 }: { size?: number }) {
  return (
    <svg class="brand-mark" viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
      <rect x="0" y="0" width="24" height="24" rx="7" fill="currentColor" />
      <g transform="translate(4.5 4.5) scale(0.625)" fill="none" stroke="var(--bg)" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">
        {PATHS.map((d) => (
          <path key={d} d={d} />
        ))}
        <rect x="3" y="14" width="7" height="7" rx="1" fill="var(--bg)" />
      </g>
    </svg>
  )
}

/** Wordmark: the mark and the product name. */
export function Brand() {
  return (
    <span class="brand">
      <BrandMark />
      <span class="brand-name">{t('app.title')}</span>
      <span class="brand-sub">{t('app.subtitle')}</span>
    </span>
  )
}
