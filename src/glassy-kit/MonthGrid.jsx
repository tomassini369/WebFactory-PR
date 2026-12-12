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

  return (
    <div className={cx('g-month', `g-month--${variant}`, className)} role="grid">
      {aligned &&
        weekdays.map((w) => (
          <span key={w} className="g-month__wd" role="columnheader">
            {variant === 'compact' ? w[0] : w}
          </span>
        ))}
      {cells.map((d, k) => {
        const wave = Math.floor(k / 7) + (k % 7);
        if (!d) return <span key={`e${k}`} className="g-month__empty" />;
        const tone = tones[d];
        return (
          <button
            key={d}
            type="button"
            role="gridcell"
            aria-selected={selected === d}
            aria-label={new Date(year,month,d).toLocaleDateString(locale,{month:"long",day:"numeric"})}
            className={cx(
              'g-month__cell',
              'g-item',
              tone && `is-${tone}`,
              selected === d && 'is-selected',
              today === d && 'is-today',
            )}
            style={{ '--j': wave }}
            onClick={(e) => onSelect?.(d, e.currentTarget)}
          >
            <span className="g-month__num">{d}</span>
            {renderCell?.(d)}
          </button>
        );
      })}
    </div>
  );
}
