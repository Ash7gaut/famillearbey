import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../../services/api';
import { addMonths, lastDayOfMonth } from '../../lib/calendarUtils';
import type { CalendarData } from '../../types/calendar';

interface Range {
  from: string;
  to: string;
}

export type CalendarStatus = 'loading' | 'ready' | 'error';

/** Charge une large plage autour du mois affiché ; état local à la page (droits propres au compte). */
export function useCalendarData(shownMonth: string, currentMonth: string) {
  const [loaded, setLoaded] = useState<{ data: CalendarData; range: Range } | null>(null);
  const [status, setStatus] = useState<CalendarStatus>('loading');
  const [initial] = useState<Range>(() => {
    const [first, last] = [shownMonth, currentMonth].sort();
    return { from: `${addMonths(first, -1)}-01`, to: lastDayOfMonth(addMonths(last, 12)) };
  });
  const wanted = useRef(initial);
  const request = useRef(0);

  const reload = useCallback(async () => {
    const id = ++request.current;
    const range = wanted.current;
    setStatus('loading');
    try {
      const data = await api.get<CalendarData>(`/calendar?from=${range.from}&to=${range.to}`);
      if (id !== request.current) return;
      setLoaded({ data, range });
      setStatus('ready');
    } catch {
      if (id === request.current) setStatus('error');
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  const ensure = useCallback(
    (from: string, to: string) => {
      const range = wanted.current;
      if (from >= range.from && to <= range.to) return;
      wanted.current = {
        from: from < range.from ? `${addMonths(from.slice(0, 7), -12)}-01` : range.from,
        to: to > range.to ? lastDayOfMonth(addMonths(to.slice(0, 7), 12)) : range.to,
      };
      void reload();
    },
    [reload],
  );

  const covers = (from: string, to: string) =>
    !!loaded && loaded.range.from <= from && to <= loaded.range.to;

  return { data: loaded?.data ?? null, status, covers, ensure, reload };
}
