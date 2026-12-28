import { useState } from 'react';
import { Plus } from 'lucide-react';
import { useCousinadeStore } from '../../stores/cousinadeStore';
import type { CousinadeDetail, Item, ItemCategory } from '../../types/cousinade';
import { personName, plural } from '../../lib/cousinadeUtils';
import { FormModal } from './Modal';
import { BUTTON, EmptyState, ErrorBanner, Field, INPUT, PRIMARY, RowActions, SectionHeader, Stepper, useAction } from './ui';

const CATEGORIES: Record<ItemCategory, string> = {
  savory: 'Salé',
  sweet: 'Sucré',
  drinks: 'Boissons',
  equipment: 'Matériel',
  other: 'Autre',
};

export function ApporterSection({ cousinade }: { cousinade: CousinadeDetail }) {
  const write = useCousinadeStore((s) => s.write);
  const { busy, error, run } = useAction();
  const [editing, setEditing] = useState<Item | null | undefined>(undefined);
  const readOnly = cousinade.phase === 'cancelled';

  const claim = (item: Item, quantity: number) => run(() => write('put', `/items/${item.id}/claim`, { quantity }));

  return (
    <div className="space-y-4" data-testid="cousinade-items-section">
      <SectionHeader title="Qui apporte quoi ?">
        {!readOnly && (
          <button type="button" className={PRIMARY} onClick={() => setEditing(null)} data-testid="cousinade-items-add-button">
            <Plus className="h-4 w-4" aria-hidden /> Ajouter
          </button>
        )}
      </SectionHeader>
      <ErrorBanner message={error} data-testid="cousinade-items-error" />
      {cousinade.items.length === 0 && (
        <EmptyState title="La liste est vide." text="Ajoute ce qu'il faut : entrées, desserts, boissons, tables…" data-testid="cousinade-items-empty" />
      )}
      <div className="space-y-4" data-testid="cousinade-items-list">
        {(Object.keys(CATEGORIES) as ItemCategory[]).map((category) => {
          const items = cousinade.items.filter((i) => i.category === category);
          if (items.length === 0) return null;
          return (
            <div key={category}>
              <h2 className="mb-2 font-display text-lg font-semibold text-ink-800">{CATEGORIES[category]}</h2>
              <ul className="space-y-3" data-testid={`cousinade-items-category-${category}`}>
                {items.map((item) => {
                  const left = item.quantity - item.claimed;
                  return (
                    <li key={item.id} className="card space-y-2 !p-4" data-testid={`cousinade-item-${item.id}`}>
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="break-words font-semibold text-ink-800">{item.label}</p>
                          <p className={`text-sm font-medium ${left > 0 ? 'text-warm-700' : 'text-arbey-700'}`} data-testid={`cousinade-item-status-${item.id}`}>
                            {left > 0 ? `Il en manque ${left} sur ${item.quantity}` : `Complet (${item.quantity})`}
                          </p>
                        </div>
                        {item.can_edit && !readOnly && (
                          <RowActions testId="cousinade-item" id={item.id} disabled={busy} onEdit={() => setEditing(item)} onDelete={() => run(() => write('delete', `/items/${item.id}`))} />
                        )}
                      </div>
                      {item.claims.length > 0 && (
                        <p className="text-sm text-ink-600" data-testid={`cousinade-item-claims-${item.id}`}>
                          {item.claims.map((c) => `${personName(c.member)}${item.quantity > 1 ? ` (${c.quantity})` : ''}`).join(', ')}
                        </p>
                      )}
                      {!readOnly && item.my_quantity === 0 && left > 0 && (
                        <button type="button" disabled={busy} className={`${BUTTON} w-full`} onClick={() => claim(item, 1)} data-testid={`cousinade-item-claim-button-${item.id}`}>
                          Je m'en occupe
                        </button>
                      )}
                      {!readOnly && item.my_quantity > 0 && (
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-sm font-semibold text-ink-800">Tu apportes {plural(item.my_quantity, 'part')}</span>
                          {item.quantity > 1 && (
                            <Stepper value={item.my_quantity} min={1} max={item.my_quantity + Math.max(0, left)} disabled={busy} onChange={(q) => claim(item, q)} label="ma quantité" data-testid={`cousinade-item-quantity-${item.id}`} />
                          )}
                          <button type="button" disabled={busy} className={BUTTON} onClick={() => claim(item, 0)} data-testid={`cousinade-item-unclaim-button-${item.id}`}>
                            Finalement non
                          </button>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </div>
      {editing !== undefined && <ItemModal item={editing} onClose={() => setEditing(undefined)} />}
    </div>
  );
}

function ItemModal({ item, onClose }: { item: Item | null; onClose: () => void }) {
  const write = useCousinadeStore((s) => s.write);
  const [label, setLabel] = useState(item?.label ?? '');
  const [category, setCategory] = useState<ItemCategory>(item?.category ?? 'savory');
  const [quantity, setQuantity] = useState(item?.quantity ?? 1);

  return (
    <FormModal
      title={item ? 'Modifier' : 'Ajouter à la liste'}
      testId="cousinade-item-form"
      onClose={onClose}
      onSubmit={async () => {
        if (!label.trim()) throw new Error('Indique ce qu’il faut apporter.');
        const body = { label: label.trim(), category, quantity };
        await (item ? write('patch', `/items/${item.id}`, body) : write('post', '/items', body));
      }}
    >
      <Field label="Quoi ?">
        <input type="text" value={label} maxLength={120} onChange={(e) => setLabel(e.target.value)} placeholder="Ex : salades composées" className={INPUT} data-testid="cousinade-item-form-label-input" />
      </Field>
      <Field label="Catégorie">
        <select value={category} onChange={(e) => setCategory(e.target.value as ItemCategory)} className={INPUT} data-testid="cousinade-item-form-category-input">
          {Object.entries(CATEGORIES).map(([value, name]) => (
            <option key={value} value={value}>{name}</option>
          ))}
        </select>
      </Field>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-medium text-ink-600">Combien ?</span>
        <Stepper value={quantity} min={1} max={99} onChange={setQuantity} label="quantité" data-testid="cousinade-item-form-quantity" />
      </div>
    </FormModal>
  );
}
