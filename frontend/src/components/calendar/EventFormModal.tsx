import { useRef, useState } from 'react';
import { FormModal } from '../cousinade/Modal';
import { Field, INPUT } from '../cousinade/ui';
import { api } from '../../services/api';
import { addDays, diffDays, isIsoDay } from '../../lib/calendarUtils';
import type { CalendarEvent, EventInput } from '../../types/calendar';

/** Création (`date` préremplie) ou modification (`event`). */
export function EventFormModal({
  event,
  date,
  onSaved,
  onClose,
}: {
  event?: CalendarEvent;
  date: string;
  onSaved: (startDate: string) => void;
  onClose: () => void;
}) {
  const [title, setTitle] = useState(event?.title ?? '');
  const [start, setStart] = useState(event?.start_date ?? date);
  const [end, setEnd] = useState(event?.end_date ?? '');
  const [multiDay, setMultiDay] = useState(!!event && event.end_date !== event.start_date);
  const [location, setLocation] = useState(event?.location ?? '');
  const [description, setDescription] = useState(event?.description ?? '');
  // Durée conservée quand on avance le début au-delà de la fin.
  const span = useRef(event ? diffDays(event.end_date, event.start_date) : 1);

  function changeStart(value: string) {
    setStart(value);
    // Les années partielles en cours de saisie (« 0002 ») sont ignorées.
    if (isIsoDay(value) && value >= '1900' && end && value > end) setEnd(addDays(value, span.current));
  }

  function changeEnd(value: string) {
    setEnd(value);
    if (isIsoDay(value) && isIsoDay(start) && value >= start) span.current = diffDays(value, start);
  }

  function toggleMultiDay(checked: boolean) {
    setMultiDay(checked);
    if (checked && (!end || end <= start) && isIsoDay(start)) changeEnd(addDays(start, 1));
  }

  async function submit() {
    if (!title.trim()) throw new Error("Donnez un titre à l'événement.");
    if (!isIsoDay(start) || (multiDay && !isIsoDay(end))) throw new Error('Date invalide.');
    if (multiDay && end < start) throw new Error('La fin doit être après le début.');
    const body: EventInput = {
      title: title.trim(),
      description: description.trim() || null,
      location: location.trim() || null,
      start_date: start,
      end_date: multiDay ? end : null,
    };
    if (event) await api.patch(`/events/${event.id}`, body);
    else await api.post('/events', body);
    onSaved(start);
  }

  return (
    <FormModal
      testId="event-form"
      title={event ? "Modifier l'événement" : 'Nouvel événement'}
      submitLabel={event ? 'Enregistrer' : 'Ajouter'}
      onSubmit={submit}
      onClose={onClose}
    >
      <Field label="Titre">
        <input autoFocus maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Repas de Noël" className={INPUT} data-testid="event-title-input" />
      </Field>
      <Field label={multiDay ? 'Début' : 'Date'}>
        <input type="date" value={start} onChange={(e) => changeStart(e.target.value)} className={INPUT} data-testid="event-start-date-input" />
      </Field>
      <label className="flex min-h-[44px] items-center gap-3 text-sm font-medium text-ink-700">
        <input type="checkbox" checked={multiDay} onChange={(e) => toggleMultiDay(e.target.checked)} className="h-5 w-5 accent-warm-600" data-testid="event-multiday-toggle" />
        Sur plusieurs jours
      </label>
      {multiDay && (
        <Field label="Fin">
          <input type="date" value={end} min={start} onChange={(e) => changeEnd(e.target.value)} className={INPUT} data-testid="event-end-date-input" />
        </Field>
      )}
      <Field label="Lieu (optionnel)">
        <input maxLength={150} value={location} onChange={(e) => setLocation(e.target.value)} placeholder="Chez Mamie" className={INPUT} data-testid="event-location-input" />
      </Field>
      <Field label="Note (optionnel)">
        <textarea rows={3} maxLength={2000} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Heure, quoi apporter…" className={INPUT} data-testid="event-description-input" />
      </Field>
    </FormModal>
  );
}
