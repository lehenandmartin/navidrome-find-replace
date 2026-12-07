import { useState } from 'preact/hooks'
import type { Navidrome } from '../api/client'

/** Initials on a quiet tile when there is no artwork. */
function Placeholder({ label }: { label: string }) {
  const letters = label
    .split(/\s+/)
    .filter((w) => /\p{L}|\p{N}/u.test(w))
    .slice(0, 2)
    .map((w) => [...w].find((c) => /\p{L}|\p{N}/u.test(c))?.toUpperCase() ?? '')
    .join('')
  return (
    <span class="cover-ph" aria-hidden="true">
      {letters || '♪'}
    </span>
  )
}

/** Artwork from Navidrome (album "al-…", track "mf-…", playlist "pl-…"), or the initials of `label`. */
export function Cover({ client, id, label, size, class: cls = '' }: { client: Navidrome; id?: string; label: string; size: number; class?: string }) {
  const [failed, setFailed] = useState(false)
  const src = client.coverUrl(id, size * 2)
  return (
    <span class={`cover ${cls}`} style={{ width: size, height: size }}>
      {src && !failed ? (
        <img src={src} alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" onError={() => setFailed(true)} />
      ) : (
        <Placeholder label={label} />
      )}
    </span>
  )
}
