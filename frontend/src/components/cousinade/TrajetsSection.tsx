import { useState } from 'react';
import { Plus } from 'lucide-react';
import { useCousinadeStore } from '../../stores/cousinadeStore';
import type { CousinadeDetail, Ride, RideDirection } from '../../types/cousinade';
import { formatDay, formatTime, plural, todayIso } from '../../lib/cousinadeUtils';
import { AttendeeAdder } from './AttendeeAdder';
import { FormModal } from './Modal';
import { OccupantList } from './OccupantList';
import { EmptyState, ErrorBanner, Field, INPUT, PersonLine, PRIMARY, RowActions, SectionHeader, Segmented, Stepper, useAction } from './ui';

const DIRECTIONS: { value: RideDirection; label: string }[] = [
  { value: 'outbound', label: 'Aller' },
  { value: 'return', label: 'Retour' },
];

export function TrajetsSection({ cousinade }: { cousinade: CousinadeDetail }) {
  const write = useCousinadeStore((s) => s.write);
  const { busy, error, run } = useAction();
  const [direction, setDirection] = useState<RideDirection>('outbound');
  const [editing, setEditing] = useState<Ride | null | undefined>(undefined);
  const closed = cousinade.phase === 'cancelled' || (cousinade.phase === 'past' && !cousinade.can_manage);

  const rides = cousinade.rides.filter((r) => r.direction === direction);
  // Un conducteur ne monte pas ailleurs ; un passager peut changer de voiture (déplacement).
  const drivers = cousinade.attendees.filter((a) => rides.some((r) => r.driver.id === a.member?.id)).map((a) => a.id);

  return (
    <div className="space-y-4" data-testid="cousinade-rides-section">
      <SectionHeader title="Covoiturage">
        {!closed && (
          <button type="button" className={PRIMARY} onClick={() => setEditing(null)} data-testid="cousinade-rides-add-button">
            <Plus className="h-4 w-4" aria-hidden /> Proposer un trajet
          </button>
        )}
      </SectionHeader>
      <Segmented value={direction} options={DIRECTIONS} onChange={setDirection} label="Sens du trajet" data-testid="cousinade-rides-direction" />
      <ErrorBanner message={error} data-testid="cousinade-rides-error" />
      {rides.length === 0 ? (
        <EmptyState title={direction === 'outbound' ? "Aucun trajet pour l'aller." : 'Aucun trajet pour le retour.'} text="Tu as des places dans ta voiture ? Propose-les." data-testid="cousinade-rides-empty" />
      ) : (
        <ul className="space-y-3" data-testid="cousinade-rides-list">
          {rides.map((ride) => {
            const left = ride.seats - ride.passenger_ids.length;
            return (
              <li key={ride.id} className="card space-y-3 !p-4" data-testid={`cousinade-ride-${ride.id}`}>
                <div className="flex items-start justify-between gap-2">
                  <PersonLine person={ride.driver}>
                    <span className="block break-words text-sm text-ink-600">
                      {direction === 'outbound' ? 'Part de' : 'Va à'} {ride.from_place}
                    </span>
                    <span className="block text-sm text-ink-500">
                      {formatDay(ride.ride_date)}{ride.ride_time ? ` à ${formatTime(ride.ride_time)}` : ''}
                    </span>
                  </PersonLine>
                  {ride.can_edit && !closed && (
                    <RowActions testId="cousinade-ride" id={ride.id} disabled={busy} onEdit={() => setEditing(ride)} onDelete={() => run(() => write('delete', `/rides/${ride.id}`))} />
                  )}
                </div>
                {ride.note && <p className="break-words text-sm text-ink-600">{ride.note}</p>}
                <p className={`text-sm font-semibold ${left > 0 ? 'text-arbey-700' : 'text-ink-500'}`} data-testid={`cousinade-ride-seats-${ride.id}`}>
                  {left > 0 ? `${plural(left, 'place')} libre${left > 1 ? 's' : ''} sur ${ride.seats}` : 'Voiture complète'}
                </p>
                <OccupantList cousinade={cousinade} ids={ride.passenger_ids} canRemoveAll={ride.can_edit} readOnly={closed} disabled={busy} testId={`cousinade-ride-passenger-${ride.id}`} onRemove={(id) => run(() => write('delete', `/rides/${ride.id}/passengers/${id}`))} />
                {!closed && left > 0 && (
                  <AttendeeAdder cousinade={cousinade} excludedIds={new Set([...ride.passenger_ids, ...drivers])} selfLabel="Je monte" disabled={busy} testId={`cousinade-ride-${ride.id}`} onAdd={(id) => run(() => write('put', `/rides/${ride.id}/passengers/${id}`))} />
                )}
              </li>
            );
          })}
        </ul>
      )}
      {!closed && rides.length > 0 && cousinade.attendees.length === 0 && (
        <p className="text-sm text-ink-500" data-testid="cousinade-rides-answer-hint">Réponds d'abord « Je viens » pour pouvoir monter.</p>
      )}
      {editing !== undefined && <RideModal cousinade={cousinade} ride={editing} direction={direction} onClose={() => setEditing(undefined)} />}
    </div>
  );
}

function RideModal({ cousinade, ride, direction: initial, onClose }: { cousinade: CousinadeDetail; ride: Ride | null; direction: RideDirection; onClose: () => void }) {
  const write = useCousinadeStore((s) => s.write);
  const defaultDate = (d: RideDirection) => (d === 'outbound' ? cousinade.start_date : cousinade.end_date) ?? todayIso();
  const [direction, setDirection] = useState<RideDirection>(ride?.direction ?? initial);
  const [place, setPlace] = useState(ride?.from_place ?? '');
  const [date, setDate] = useState(ride?.ride_date ?? defaultDate(initial));
  const [time, setTime] = useState(ride?.ride_time?.slice(0, 5) ?? '');
  const [seats, setSeats] = useState(ride?.seats ?? 3);
  const [note, setNote] = useState(ride?.note ?? '');

  return (
    <FormModal
      title={ride ? 'Modifier le trajet' : 'Proposer un trajet'}
      testId="cousinade-ride-form"
      onClose={onClose}
      onSubmit={async () => {
        if (!place.trim()) throw new Error(direction === 'outbound' ? 'Indique d’où tu pars.' : 'Indique où tu vas.');
        if (!date) throw new Error('Choisis le jour.');
        const body = { direction, from_place: place.trim(), ride_date: date, ride_time: time || null, seats, note: note.trim() || null };
        await (ride ? write('patch', `/rides/${ride.id}`, body) : write('post', '/rides', body));
      }}
    >
      <Segmented
        value={direction}
        options={DIRECTIONS}
        label="Sens"
        data-testid="cousinade-ride-form-direction"
        onChange={(d) => {
          setDirection(d);
          if (!ride) setDate(defaultDate(d));
        }}
      />
      <Field label={direction === 'outbound' ? 'Je pars de' : 'Je rentre vers'}>
        <input type="text" value={place} maxLength={150} onChange={(e) => setPlace(e.target.value)} placeholder="Ex : Lyon" className={INPUT} data-testid="cousinade-ride-form-place-input" />
      </Field>
      <Field label="Jour">
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={INPUT} data-testid="cousinade-ride-form-date-input" />
      </Field>
      <Field label="Heure de départ">
        <input type="time" value={time} onChange={(e) => setTime(e.target.value)} className={INPUT} data-testid="cousinade-ride-form-time-input" />
      </Field>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-medium text-ink-600">Places libres (sans toi)</span>
        <Stepper value={seats} min={1} max={8} onChange={setSeats} label="places" data-testid="cousinade-ride-form-seats" />
      </div>
      <Field label="Note (facultatif)">
        <input type="text" value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} className={INPUT} data-testid="cousinade-ride-form-note-input" />
      </Field>
    </FormModal>
  );
}
