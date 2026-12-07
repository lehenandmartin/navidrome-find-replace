import { t } from '../i18n'

export const REPO_URL = 'https://github.com/lehenandmartin/navidrome-find-replace'

/**
 * Lucide's square-sparkles frame, as in Smart Playlists, with a magnifier in the open corner
 * instead of the sparkles; drawn in the page background on the amber tile.
 */
const FRAME = 'M21 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h6'
const HANDLE = 'm21 13-3-3'

export function BrandMark({ size = 24 }: { size?: number }) {
  return (
    <svg class="brand-mark" viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
      <rect x="0" y="0" width="24" height="24" rx="7" fill="currentColor" />
      <g transform="translate(4.5 4.5) scale(0.625)" fill="none" stroke="var(--bg)" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
        <path d={FRAME} />
        <circle cx="15.5" cy="7.5" r="3.5" />
        <path d={HANDLE} />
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
