import {useState} from 'react';
import {cx} from './cx';
const daysIn=(y,m)=>new Date(y,m+1,0).getDate();
const firstWeekday=(y,m)=>new Date(y,m,1).getDay();
const sunday = Date.UTC(2024, 0, 7);
/**
 * Month calendar grid.
 * @param variant  'tiles'   – square tiles, number bottom-left (profile card)
 *                 'compact' – small round days with weekday header (popovers)
 *                 'board'   – large cells with custom content (schedule page)
 * @param tones    { [day]: 'red' | 'blue' | 'amber' | 'violet' | 'ink' | 'gray' }
 * @param onSelect (day, cellElement) => void
 * @param renderCell (day) => ReactNode — extra content inside a 'board' cell
 */
export function MonthGrid({
  locale,
  label,
  markedLabel,
  year,
  month,
  variant = 'tiles',
  tones = {},
  selected,
  today,
  onSelect,
  renderCell,
  aligned = true,
  className,
}) {
  const count = daysIn(year, month);
  const offset = aligned ? firstWeekday(year, month) : 0;
  const weekday = new Intl.DateTimeFormat(locale, {weekday: 'short', timeZone: 'UTC'});
  const weekdays = Array.from({length: 7}, (_, i) => weekday.format(sunday + i * 86400000).replace('.', ''));
  const cells = [];
  for (let k = 0; k < offset; k++) cells.push(null);
  for (let d = 1; d <= count; d++) cells.push(d);

  const [focusDay, setFocusDay] = useState(null);
  const tabDay = focusDay ?? selected ?? today ?? 1;
  const dayLabel = new Intl.DateTimeFormat(locale, {dateStyle: 'full'});
  const moveFocus = (event, day) => {
    const weekStart = day - ((offset + day - 1) % 7);
    const target = {
      ArrowLeft: day - 1, ArrowRight: day + 1, ArrowUp: day - 7, ArrowDown: day + 7,
      Home: weekStart, End: weekStart + 6,
    }[event.key];
    if (typeof target !== 'number' || event.altKey || event.metaKey || event.ctrlKey) return;
    event.preventDefault();
    const next = Math.max(1, Math.min(target, count));
    event.currentTarget.closest('[role="grid"]').querySelector(`[data-day="${next}"]`)?.focus();
  };
  const weeks = Array.from({length: Math.ceil(cells.length / 7)}, (_, i) => cells.slice(i * 7, i * 7 + 7));

  return (
    <div className={cx('g-month', `g-month--${variant}`, className)} role="grid" aria-label={label}
      onBlur={event => {
        if (!event.currentTarget.contains(event.relatedTarget)) setFocusDay(null);
      }}
    >
      {aligned && (
        <div role="row" className="g-month__week">
          {weekdays.map(w => (
            <span key={w} className="g-month__wd" role="columnheader">
              {variant === 'compact' ? w[0] : w}
            </span>
          ))}
        </div>
      )}
      {weeks.map((week, i) => (
        <div role="row" key={i} className="g-month__week">
          {week.map((d, k) => {
            if (!d) return <span key={`e${k}`} className="g-month__empty" role="gridcell" aria-disabled="true" />;
            const tone = tones[d];
            const date = dayLabel.format(new Date(year, month, d));
            return (
              <button
                key={d}
                type="button"
                role="gridcell"
                data-day={d}
                tabIndex={tabDay === d ? 0 : -1}
                aria-selected={selected === d}
                aria-current={today === d ? 'date' : undefined}
                aria-label={tone && markedLabel ? `${date}, ${markedLabel}` : date}
                className={cx('g-month__cell', 'g-item', tone && `is-${tone}`,
                  selected === d && 'is-selected', today === d && 'is-today')}
                style={{ '--j': i + k }}
                onFocus={() => setFocusDay(d)}
                onKeyDown={event => moveFocus(event, d)}
                onClick={event => onSelect?.(d, event.currentTarget)}
              >
                <span className="g-month__num">{d}</span>
                {renderCell?.(d)}
              </button>
            );
          })}
        </div>
      ))}
    </div>
  );
}
