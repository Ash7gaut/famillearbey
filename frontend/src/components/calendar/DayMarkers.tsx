import { Images } from 'lucide-react';
import { KINDS } from './kinds';
import { itemsOn, layoutWeek, type CalendarItem, type WeekSegment } from '../../lib/calendarUtils';

interface WeekMarkersProps {
  week: string[];
  month: string;
  items: CalendarItem[];
}

const dimmed = (week: string[], month: string, start: number, end = start) =>
  week.slice(start, end + 1).every((iso) => !iso.startsWith(month)) ? 'opacity-50' : '';

const segmentStyle = ({ startCol, endCol, lane }: WeekSegment) => ({
  gridColumn: `${startCol + 1} / ${endCol + 2}`,
  gridRow: lane + 1,
});

function Face({ item, testId }: { item: CalendarItem & { kind: 'birthday' }; testId?: string }) {
  const { photo_url, first_name } = item.data;
  return photo_url ? (
    <img src={photo_url} alt="" loading="lazy" className="h-4 w-4 shrink-0 rounded-full object-cover" data-testid={testId} />
  ) : (
    <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-warm-200 text-[10px] font-bold leading-none text-warm-800" data-testid={testId}>
      {first_name.charAt(0)}
    </span>
  );
}

/** Petites cases : visages (anniversaires puis album) et traits (événements, cousinades). */
export function CompactMarkers({ week, month, items }: WeekMarkersProps) {
  const strips = layoutWeek(
    week,
    items.filter((item) => item.kind === 'event' || item.kind === 'cousinade'),
  ).filter((segment) => segment.lane < 2);

  return (
    <>
      <div className="absolute inset-x-0 top-[27px] grid grid-cols-7">
        {week.map((iso, col) => {
          const dayItems = itemsOn(items, iso);
          const faces = [
            ...dayItems.filter((item) => item.kind === 'birthday'),
            ...dayItems.filter((item) => item.kind === 'album').slice(0, 1),
          ].slice(0, 2);
          return (
            <div key={iso} className={`flex h-4 justify-center gap-0.5 ${dimmed(week, month, col)}`}>
              {faces.map((item) =>
                item.kind === 'birthday' ? (
                  <Face key={item.key} item={item} testId={`calendar-item-${iso}-${item.key}`} />
                ) : (
                  <span key={item.key} className="flex h-4 items-center" data-testid={`calendar-item-${iso}-${item.key}`}>
                    <Images className="h-3 w-3 text-ink-500" />
                  </span>
                ),
              )}
            </div>
          );
        })}
      </div>
      <div className="absolute inset-x-0 top-[44px] grid grid-cols-7 gap-y-px">
        {strips.map((segment) => (
          <span
            key={`${segment.item.key}-${segment.item.start}`}
            style={segmentStyle(segment)}
            data-testid={`calendar-item-${week[segment.startCol]}-${segment.item.key}`}
            className={`h-[3px] ${KINDS[segment.item.kind].strip} ${segment.continuesBefore ? '' : 'ml-1 rounded-l-full'} ${
              segment.continuesAfter ? '' : 'mr-1 rounded-r-full'
            } ${dimmed(week, month, segment.startCol, segment.endCol)}`}
          />
        ))}
      </div>
    </>
  );
}

/** Grandes cases : trois lignes de pastilles, puis « +N ». */
export function DetailedMarkers({ week, month, items }: WeekMarkersProps) {
  const segments = layoutWeek(week, items);

  return (
    <>
      <div className="absolute inset-x-0 top-[34px] grid auto-rows-[20px] grid-cols-7 gap-y-0.5">
        {segments
          .filter((segment) => segment.lane < 3)
          .map((segment) => {
            const { item } = segment;
            const { icon: Icon, pill } = KINDS[item.kind];
            return (
              <span
                key={`${item.key}-${item.start}`}
                style={segmentStyle(segment)}
                data-testid={`calendar-item-${week[segment.startCol]}-${item.key}`}
                className={`flex h-5 min-w-0 items-center gap-1 px-1.5 text-xs font-medium ${pill} ${
                  segment.continuesBefore ? '' : 'ml-1 rounded-l-md'
                } ${segment.continuesAfter ? '' : 'mr-1 rounded-r-md'} ${dimmed(week, month, segment.startCol, segment.endCol)}`}
              >
                {item.kind === 'birthday' ? <Face item={item} /> : <Icon className="h-3 w-3 shrink-0" />}
                <span className="truncate">{item.label}</span>
              </span>
            );
          })}
      </div>
      <div className="absolute inset-x-0 top-[99px] grid grid-cols-7">
        {week.map((iso, col) => {
          const hidden = segments.filter((s) => s.lane >= 3 && s.startCol <= col && col <= s.endCol).length;
          return hidden ? (
            <span
              key={iso}
              style={{ gridColumn: col + 1 }}
              className={`px-2 text-xs leading-4 text-ink-600 ${dimmed(week, month, col)}`}
              data-testid={`calendar-day-more-${iso}`}
            >
              +{hidden}
            </span>
          ) : null;
        })}
      </div>
    </>
  );
}
