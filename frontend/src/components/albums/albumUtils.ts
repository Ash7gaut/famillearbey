import type { Album } from '../../types';

/** `event_date` (YYYY-MM-DD) est lu en heure locale : `new Date('2026-12-25')` serait en UTC. */
export function albumDate(album: Album): Date {
  if (!album.event_date) return new Date(album.created_at);
  const [year, month, day] = album.event_date.slice(0, 10).split('-').map(Number);
  return new Date(year, month - 1, day);
}

/** Années décroissantes, albums du plus récent au plus ancien. */
export function groupAlbumsByYear(albums: Album[]): [number, Album[]][] {
  const groups = new Map<number, Album[]>();
  for (const album of [...albums].sort((a, b) => albumDate(b).getTime() - albumDate(a).getTime())) {
    const year = albumDate(album).getFullYear();
    groups.set(year, [...(groups.get(year) ?? []), album]);
  }
  return [...groups];
}

/** Sans casse ni accents. */
export function normalizeText(text: string): string {
  return text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
}
