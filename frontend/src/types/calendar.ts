/* Identiques back et front. Toutes les dates sont des « YYYY-MM-DD ». */

export interface CalendarPerson {
  id: string;
  first_name: string;
  last_name: string;
  photo_url: string | null;
}

export interface CalendarBirthday {
  member_id: string;
  first_name: string;
  last_name: string;
  photo_url: string | null;
  /** Occurrence dans la plage. */
  date: string;
  /** Âge atteint ; null si birth_date_display === 'day_month'. */
  age: number | null;
}

export interface CalendarEvent {
  id: string;
  title: string;
  description: string | null;
  location: string | null;
  start_date: string;
  /** Égale à start_date si l'événement dure un seul jour. */
  end_date: string;
  creator: CalendarPerson | null;
  can_manage: boolean;
}

export interface CalendarAlbum {
  id: string;
  title: string;
  cover_url: string | null;
  /** Occurrence dans la plage. */
  date: string;
  /** 0 l'année même de l'album. */
  years_ago: number;
}

export interface CalendarCousinade {
  id: string;
  title: string;
  status: 'planning' | 'confirmed';
  start_date: string;
  end_date: string;
  place_name: string | null;
}

export interface CalendarData {
  birthdays: CalendarBirthday[];
  events: CalendarEvent[];
  albums: CalendarAlbum[];
  cousinades: CalendarCousinade[];
}

export interface EventInput {
  title: string;
  description?: string | null;
  location?: string | null;
  start_date: string;
  end_date?: string | null;
}
