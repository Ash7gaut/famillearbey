import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useCousinadeStore } from '../../stores/cousinadeStore';
import { useFamilyStore } from '../../stores/familyStore';
import { useGroupsStore } from '../../stores/groupsStore';
import type { CousinadeDetail } from '../../types/cousinade';
import { FormModal } from './Modal';
import { PersonPicker } from './PersonPicker';
import { Field, INPUT } from './ui';

/** Création (cousinade = null) ou modification de la fiche. */
export function CousinadeFormModal({ cousinade, onClose }: { cousinade: CousinadeDetail | null; onClose: () => void }) {
  const navigate = useNavigate();
  const { createCousinade, write } = useCousinadeStore();
  const members = useFamilyStore((s) => s.members);
  const fetchMembers = useFamilyStore((s) => s.fetchMembers);
  const groups = useGroupsStore((s) => s.groups);
  const fetchGroups = useGroupsStore((s) => s.fetchGroups);

  const [fields, setFields] = useState({
    title: cousinade?.title ?? '',
    description: cousinade?.description ?? '',
    start_date: cousinade?.start_date ?? '',
    end_date: cousinade?.end_date ?? '',
    start_time: cousinade?.start_time?.slice(0, 5) ?? '',
    place_name: cousinade?.place_name ?? '',
    place_address: cousinade?.place_address ?? '',
    practical_info: cousinade?.practical_info ?? '',
    rsvp_deadline: cousinade?.rsvp_deadline ?? '',
    whatsapp_group_id: cousinade?.whatsapp_group_id ?? '',
  });
  const [childShare, setChildShare] = useState(cousinade?.child_share ?? 0.5);
  const [organizerIds, setOrganizerIds] = useState<string[]>(
    () => cousinade?.organizers.filter((o) => o.id !== cousinade.created_by).map((o) => o.id) ?? [],
  );

  useEffect(() => {
    void fetchMembers();
    void fetchGroups();
  }, [fetchMembers, fetchGroups]);

  function bind(name: keyof typeof fields) {
    return {
      value: fields[name],
      onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
        setFields((f) => ({ ...f, [name]: e.target.value })),
      className: INPUT,
      'data-testid': `cousinade-form-${name.replace(/_/g, '-')}-input`,
    };
  }

  async function submit() {
    if (!fields.title.trim()) throw new Error('Donne un nom à la cousinade.');
    const end = fields.end_date || fields.start_date;
    if (fields.start_date && end < fields.start_date) throw new Error('La date de fin est avant la date de début.');

    const { whatsapp_group_id, ...base } = fields;
    const body: Record<string, unknown> = {};
    for (const [key, value] of Object.entries({ ...base, end_date: end })) body[key] = value.trim() || null;
    body.organizer_ids = organizerIds;

    if (cousinade) {
      body.child_share = childShare;
      body.whatsapp_group_id = whatsapp_group_id || null;
      await write('patch', '', body);
    } else {
      for (const key of Object.keys(body)) if (body[key] === null) delete body[key];
      const created = await createCousinade(body);
      navigate(`/cousinade/${created.id}`);
    }
  }

  return (
    <FormModal
      title={cousinade ? 'Modifier la cousinade' : 'Nouvelle cousinade'}
      testId="cousinade-form"
      submitLabel={cousinade ? 'Enregistrer' : 'Créer'}
      onSubmit={submit}
      onClose={onClose}
    >
      <Field label="Nom de la cousinade">
        <input type="text" maxLength={100} placeholder="Ex : Cousinade d'été" {...bind('title')} />
      </Field>
      <Field label="Quelques mots (facultatif)">
        <textarea rows={3} maxLength={2000} {...bind('description')} />
      </Field>
      {!cousinade && (
        <p className="text-sm text-ink-500" data-testid="cousinade-form-poll-hint">
          Pas encore de date ni de lieu ? Laisse vide, tu pourras lancer un sondage.
        </p>
      )}
      <div className="grid grid-cols-1 gap-4 min-[420px]:grid-cols-2">
        <Field label="Début">
          <input type="date" {...bind('start_date')} />
        </Field>
        <Field label="Fin">
          <input type="date" min={fields.start_date || undefined} {...bind('end_date')} />
        </Field>
      </div>
      <Field label="Heure d'arrivée">
        <input type="time" {...bind('start_time')} />
      </Field>
      <Field label="Nom du lieu">
        <input type="text" maxLength={150} placeholder="Ex : Chez Mamie" {...bind('place_name')} />
      </Field>
      <Field label="Adresse">
        <input type="text" maxLength={300} {...bind('place_address')} />
      </Field>
      <Field label="Infos pratiques (code, parking, quoi prévoir…)">
        <textarea rows={3} maxLength={2000} {...bind('practical_info')} />
      </Field>
      <Field label="Répondre avant le">
        <input type="date" {...bind('rsvp_deadline')} />
      </Field>

      <fieldset className="space-y-2">
        <legend className="text-sm font-medium text-ink-600">Autres organisateurs</legend>
        <PersonPicker
          members={members.filter((m) => m.is_alive && m.id !== cousinade?.created_by)}
          selectedIds={organizerIds}
          onToggle={(id) => setOrganizerIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]))}
          data-testid="cousinade-form-organizers"
        />
      </fieldset>

      {cousinade && (
        <>
          <Field label="Part d'un enfant dans les frais">
            <select value={childShare} onChange={(e) => setChildShare(Number(e.target.value))} className={INPUT} data-testid="cousinade-form-child-share-input">
              <option value={0}>Les enfants ne paient pas</option>
              <option value={0.5}>La moitié d'un adulte</option>
              <option value={1}>Comme un adulte</option>
            </select>
          </Field>
          <Field label="Groupe WhatsApp">
            <select {...bind('whatsapp_group_id')}>
              <option value="">Aucun</option>
              {groups.map((g) => (
                <option key={g.id} value={g.id}>{g.name}</option>
              ))}
              {fields.whatsapp_group_id && !groups.some((g) => g.id === fields.whatsapp_group_id) && (
                <option value={fields.whatsapp_group_id}>Groupe à accès limité</option>
              )}
            </select>
          </Field>
        </>
      )}
    </FormModal>
  );
}
