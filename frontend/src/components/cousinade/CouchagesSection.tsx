import { useState } from 'react';
import { Plus } from 'lucide-react';
import { useCousinadeStore } from '../../stores/cousinadeStore';
import type { CousinadeDetail, Lodging } from '../../types/cousinade';
import { attendeeName, mapsUrl, plural } from '../../lib/cousinadeUtils';
import { AttendeeAdder } from './AttendeeAdder';
import { FormModal } from './Modal';
import { OccupantList } from './OccupantList';
import { EmptyState, ErrorBanner, Field, INPUT, PRIMARY, RowActions, SectionHeader, useAction } from './ui';

export function CouchagesSection({ cousinade }: { cousinade: CousinadeDetail }) {
  const write = useCousinadeStore((s) => s.write);
  const { busy, error, run } = useAction();
  const [editing, setEditing] = useState<Lodging | null | undefined>(undefined);
  const cancelled = cousinade.phase === 'cancelled';
  const closed = cancelled || (cousinade.phase === 'past' && !cousinade.can_manage);
  const manage = cousinade.can_manage && !cancelled;

  const housed = new Set(cousinade.lodgings.flatMap((l) => l.guest_ids));
  const needed = cousinade.attendees.filter((a) => a.status === 'yes' && a.nights > 0 && !housed.has(a.id));

  return (
    <div className="space-y-4" data-testid="cousinade-lodgings-section">
      <SectionHeader title="Où dormir ?">
        {manage && (
          <button type="button" className={PRIMARY} onClick={() => setEditing(null)} data-testid="cousinade-lodgings-add-button">
            <Plus className="h-4 w-4" aria-hidden /> Ajouter
          </button>
        )}
      </SectionHeader>
      {needed.length > 0 && (
        <p className="rounded-xl bg-warm-50 px-4 py-3 text-sm text-warm-800" data-testid="cousinade-lodgings-needed">
          {plural(needed.length, 'personne')} sans couchage : {needed.map(attendeeName).join(', ')}
        </p>
      )}
      <ErrorBanner message={error} data-testid="cousinade-lodgings-error" />
      {cousinade.lodgings.length === 0 ? (
        <EmptyState title="Aucun couchage pour l'instant." text={manage ? 'Ajoute les chambres, gîtes ou tentes disponibles.' : 'Les organisateurs les ajouteront ici.'} data-testid="cousinade-lodgings-empty" />
      ) : (
        <ul className="space-y-3" data-testid="cousinade-lodgings-list">
          {cousinade.lodgings.map((lodging) => {
            const left = lodging.capacity - lodging.guest_ids.length;
            return (
              <li key={lodging.id} className="card space-y-3 !p-4" data-testid={`cousinade-lodging-${lodging.id}`}>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="break-words font-semibold text-ink-800">{lodging.name}</p>
                    {lodging.address && (
                      <a href={mapsUrl(lodging.address)} target="_blank" rel="noreferrer" className="focus-ring inline-block min-h-[44px] break-words py-2.5 text-sm text-warm-700 underline" data-testid={`cousinade-lodging-map-link-${lodging.id}`}>
                        {lodging.address}
                      </a>
                    )}
                    {lodging.note && <p className="break-words text-sm text-ink-600">{lodging.note}</p>}
                    <p className={`text-sm font-semibold ${left > 0 ? 'text-arbey-700' : 'text-ink-500'}`} data-testid={`cousinade-lodging-places-${lodging.id}`}>
                      {left > 0 ? `${plural(left, 'place')} libre${left > 1 ? 's' : ''} sur ${lodging.capacity}` : 'Complet'}
                    </p>
                  </div>
                  {manage && (
                    <RowActions testId="cousinade-lodging" id={lodging.id} disabled={busy} onEdit={() => setEditing(lodging)} onDelete={() => run(() => write('delete', `/lodgings/${lodging.id}`))} />
                  )}
                </div>
                <OccupantList cousinade={cousinade} ids={lodging.guest_ids} canRemoveAll={cousinade.can_manage} readOnly={closed} disabled={busy} testId={`cousinade-lodging-guest-${lodging.id}`} onRemove={(id) => run(() => write('delete', `/lodgings/${lodging.id}/guests/${id}`))} />
                {!closed && left > 0 && (
                  <AttendeeAdder cousinade={cousinade} excludedIds={new Set(lodging.guest_ids)} selfLabel="Je dors ici" disabled={busy} testId={`cousinade-lodging-${lodging.id}`} onAdd={(id) => run(() => write('put', `/lodgings/${lodging.id}/guests/${id}`))} />
                )}
              </li>
            );
          })}
        </ul>
      )}
      {editing !== undefined && <LodgingModal lodging={editing} onClose={() => setEditing(undefined)} />}
    </div>
  );
}

function LodgingModal({ lodging, onClose }: { lodging: Lodging | null; onClose: () => void }) {
  const write = useCousinadeStore((s) => s.write);
  const [name, setName] = useState(lodging?.name ?? '');
  const [capacity, setCapacity] = useState(String(lodging?.capacity ?? 4));
  const [address, setAddress] = useState(lodging?.address ?? '');
  const [note, setNote] = useState(lodging?.note ?? '');

  return (
    <FormModal
      title={lodging ? 'Modifier le couchage' : 'Ajouter un couchage'}
      testId="cousinade-lodging-form"
      onClose={onClose}
      onSubmit={async () => {
        const places = Number(capacity);
        if (!name.trim()) throw new Error('Donne un nom à ce couchage.');
        if (!Number.isInteger(places) || places < 1 || places > 200) throw new Error('Le nombre de places va de 1 à 200.');
        const body = { name: name.trim(), capacity: places, address: address.trim() || null, note: note.trim() || null };
        await (lodging ? write('patch', `/lodgings/${lodging.id}`, body) : write('post', '/lodgings', body));
      }}
    >
      <Field label="Nom">
        <input type="text" value={name} maxLength={120} onChange={(e) => setName(e.target.value)} placeholder="Ex : Chambre bleue" className={INPUT} data-testid="cousinade-lodging-form-name-input" />
      </Field>
      <Field label="Nombre de places">
        <input type="number" inputMode="numeric" min={1} max={200} value={capacity} onChange={(e) => setCapacity(e.target.value)} className={INPUT} data-testid="cousinade-lodging-form-capacity-input" />
      </Field>
      <Field label="Adresse (si ailleurs)">
        <input type="text" value={address} maxLength={300} onChange={(e) => setAddress(e.target.value)} className={INPUT} data-testid="cousinade-lodging-form-address-input" />
      </Field>
      <Field label="Note (facultatif)">
        <input type="text" value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} placeholder="Ex : draps à apporter" className={INPUT} data-testid="cousinade-lodging-form-note-input" />
      </Field>
    </FormModal>
  );
}
