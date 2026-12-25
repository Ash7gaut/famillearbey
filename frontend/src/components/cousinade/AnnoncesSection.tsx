import { useState } from 'react';
import { Plus, Share2 } from 'lucide-react';
import { useCousinadeStore } from '../../stores/cousinadeStore';
import type { Announcement, CousinadeDetail } from '../../types/cousinade';
import { cousinadeUrl, personName, shareText } from '../../lib/cousinadeUtils';
import { FormModal } from './Modal';
import { BUTTON, EmptyState, ErrorBanner, Field, INPUT, PRIMARY, RowActions, SectionHeader, useAction } from './ui';

export function sortAnnouncements(list: Announcement[]): Announcement[] {
  return [...list].sort((a, b) => b.created_at.localeCompare(a.created_at));
}

export function announcementMeta(a: Announcement): string {
  const date = new Date(a.created_at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });
  return a.author ? `${personName(a.author)} · ${date}` : date;
}

export function AnnoncesSection({ cousinade }: { cousinade: CousinadeDetail }) {
  const write = useCousinadeStore((s) => s.write);
  const { busy, error, run } = useAction();
  const [adding, setAdding] = useState(false);
  const [body, setBody] = useState('');
  const manage = cousinade.can_manage && cousinade.phase !== 'cancelled';

  return (
    <div className="space-y-4" data-testid="cousinade-announcements-section">
      <SectionHeader title="Annonces">
        {manage && (
          <button type="button" className={PRIMARY} onClick={() => setAdding(true)} data-testid="cousinade-announcements-add-button">
            <Plus className="h-4 w-4" aria-hidden /> Écrire
          </button>
        )}
      </SectionHeader>
      <ErrorBanner message={error} data-testid="cousinade-announcements-error" />
      {cousinade.announcements.length === 0 ? (
        <EmptyState title="Aucune annonce." text="Les nouvelles des organisateurs apparaîtront ici." data-testid="cousinade-announcements-empty" />
      ) : (
        <ul className="space-y-3" data-testid="cousinade-announcements-list">
          {sortAnnouncements(cousinade.announcements).map((a) => (
            <li key={a.id} className="card space-y-2 !p-4" data-testid={`cousinade-announcement-${a.id}`}>
              <p className="whitespace-pre-line break-words text-ink-800">{a.body}</p>
              <p className="text-sm text-ink-500">{announcementMeta(a)}</p>
              <div className="flex items-center justify-between gap-2">
                <button type="button" className={BUTTON} onClick={() => void shareText(cousinade.title, a.body, cousinadeUrl(cousinade.id))} data-testid={`cousinade-announcement-share-button-${a.id}`}>
                  <Share2 className="h-4 w-4" aria-hidden /> Partager
                </button>
                {manage && (
                  <RowActions testId="cousinade-announcement" id={a.id} disabled={busy} onDelete={() => run(() => write('delete', `/announcements/${a.id}`))} />
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      {adding && (
        <FormModal
          title="Nouvelle annonce"
          testId="cousinade-announcement-form"
          submitLabel="Publier"
          onClose={() => setAdding(false)}
          onSubmit={async () => {
            if (!body.trim()) throw new Error('Écris ton message.');
            await write('post', '/announcements', { body: body.trim() });
            setBody('');
          }}
        >
          <Field label="Message à la famille">
            <textarea rows={5} maxLength={1000} value={body} onChange={(e) => setBody(e.target.value)} className={INPUT} data-testid="cousinade-announcement-form-body-input" />
          </Field>
        </FormModal>
      )}
    </div>
  );
}
