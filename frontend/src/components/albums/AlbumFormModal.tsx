import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAlbumStore } from '../../stores/albumStore';
import type { AlbumVisibility } from '../../types';
import { FormModal } from '../cousinade/Modal';
import { Field, INPUT } from '../cousinade/ui';
import { AlbumVisibilityOption } from './AlbumVisibilityBadge';

export function AlbumFormModal({ onClose }: { onClose: () => void }) {
  const createAlbum = useAlbumStore((s) => s.createAlbum);
  const navigate = useNavigate();
  const [title, setTitle] = useState('');
  const [eventDate, setEventDate] = useState('');
  const [visibility, setVisibility] = useState<AlbumVisibility>('family');
  const [description, setDescription] = useState('');

  const handleSubmit = async () => {
    if (!title.trim()) throw new Error("Donnez un titre à l'album.");
    const album = await createAlbum({
      title: title.trim(),
      description: description || undefined,
      event_date: eventDate || undefined,
      visibility,
    });
    navigate(`/albums/${album.id}`);
  };

  return (
    <FormModal title="Nouvel album" testId="album-form" submitLabel="Créer" onSubmit={handleSubmit} onClose={onClose}>
      <Field label="Titre">
        <input
          autoFocus
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Noël Arbey 2026"
          required
          data-testid="album-title-input"
          className={INPUT}
        />
      </Field>
      <Field label="Date de l'événement (optionnel)">
        <input
          type="date"
          value={eventDate}
          onChange={(e) => setEventDate(e.target.value)}
          data-testid="album-event-date-input"
          className={INPUT}
        />
        <span className="block text-xs text-ink-400">Affichée sur le calendrier familial.</span>
      </Field>
      <fieldset className="space-y-2">
        <legend className="mb-1 text-sm font-medium text-ink-600">Qui peut voir cet album ?</legend>
        <AlbumVisibilityOption value="family" selected={visibility === 'family'} onChange={setVisibility} />
        <AlbumVisibilityOption value="close_family" selected={visibility === 'close_family'} onChange={setVisibility} />
      </fieldset>
      <Field label="Description (optionnel)">
        <textarea
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Un moment inoubliable en famille..."
          rows={2}
          data-testid="album-description-input"
          className={`${INPUT} resize-none`}
        />
      </Field>
    </FormModal>
  );
}
