import { ArrowLeft, Disc3, FileUp, Music2 } from 'lucide-preact'
import { t } from '../i18n'

export type StartChoice = 'track' | 'album' | 'restore'

/** The ways to begin; replacements end in the preview. */
export function Start({ onPick, onBack }: { onPick: (c: StartChoice) => void; onBack: () => void }) {
  const choices = [
    { id: 'track' as const, Icon: Music2, title: t('start.track'), hint: t('start.trackHint') },
    { id: 'album' as const, Icon: Disc3, title: t('start.album'), hint: t('start.albumHint') },
    { id: 'restore' as const, Icon: FileUp, title: t('start.restore'), hint: t('start.restoreHint') },
  ]
  return (
    <section class="page page-narrow">
      <header class="page-head">
        <button type="button" class="btn-text back" onClick={onBack}>
          <ArrowLeft size={16} strokeWidth={1.5} aria-hidden="true" />
          {t('lib.toFix')}
        </button>
        <h1>{t('start.title')}</h1>
        <p class="lead">{t('start.lead')}</p>
      </header>
      <div class="start-grid">
        {choices.map(({ id, Icon, title, hint }) => (
          <button key={id} type="button" class="start-card" onClick={() => onPick(id)}>
            <Icon size={20} strokeWidth={1.5} aria-hidden="true" />
            <span class="start-title">{title}</span>
            <span class="start-hint">{hint}</span>
          </button>
        ))}
      </div>
    </section>
  )
}
