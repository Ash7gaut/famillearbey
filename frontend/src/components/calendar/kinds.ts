import { Cake, Images, PartyPopper, Tent, type LucideIcon } from 'lucide-react';
import type { CalendarKind } from '../../lib/calendarUtils';

/** Classes écrites en entier : Tailwind ne voit pas les noms composés. */
export const KINDS: Record<
  CalendarKind,
  { plural: string; icon: LucideIcon; pill: string; card: string; strip: string }
> = {
  birthday: {
    plural: 'Anniversaires',
    icon: Cake,
    pill: 'bg-warm-100 text-warm-800',
    card: 'border-warm-200 bg-warm-50',
    strip: '',
  },
  event: {
    plural: 'Événements',
    icon: PartyPopper,
    pill: 'bg-arbey-100 text-arbey-800',
    card: 'border-arbey-200 bg-arbey-50',
    strip: 'bg-arbey-500',
  },
  cousinade: {
    plural: 'Cousinades',
    icon: Tent,
    pill: 'bg-arbey-700 text-cream-50',
    card: 'border-arbey-300 bg-arbey-50',
    strip: 'bg-arbey-800',
  },
  album: {
    plural: 'Albums',
    icon: Images,
    pill: 'bg-cream-200 text-ink-700',
    card: 'border-cream-300 bg-cream-50',
    strip: '',
  },
};

export const FILTER_ORDER: CalendarKind[] = ['birthday', 'event', 'cousinade', 'album'];
