import { useId } from 'react';
import { cx } from './cx';

/** Horizontal bar that grows in when it mounts. */
export function ProgressBar({ value, color = 'var(--accent)', height = 8, className }) {
  return (
    <span
      className={cx('g-progress', className)}
      style={{ '--v': Math.max(0, Math.min(100, value)), '--c': color, '--h': `${height}px` }}
      role="progressbar"
      aria-valuenow={value}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <span className="g-progress__fill" />
    </span>
  );
}

/** Circular progress. Children render in the centre. */
export function Ring({ value, size = 72, stroke = 8, color = 'var(--accent)', className, children }) {
  const r = (size - stroke) / 2;
  const len = 2 * Math.PI * r;
  return (
    <div
      className={cx('g-ring', className)}
      style={{ width: size, height: size, '--c': color, '--len': len }}
      role="progressbar"
      aria-valuenow={value}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <svg viewBox={`0 0 ${size} ${size}`} width={size} height={size}>
        <circle className="g-ring__track" cx={size / 2} cy={size / 2} r={r} strokeWidth={stroke} />
        <circle
          className="g-ring__value"
          cx={size / 2}
          cy={size / 2}
          r={r}
          strokeWidth={stroke}
          strokeDasharray={len}
          strokeDashoffset={len * (1 - value / 100)}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </svg>
      {children && <div className="g-ring__label">{children}</div>}
    </div>
  );
}

/** Tiny line chart that draws itself. */
export function Sparkline({ data, width = 120, height = 40, color = 'var(--accent)', className }) {
  const id = `spark${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const min = Math.min(...data);
  const max = Math.max(...data);
  const pts = data.map((v, k) => [
    (k / (data.length - 1)) * width,
    height - 4 - ((v - min) / (max - min || 1)) * (height - 8),
  ]);
  const line = pts.map(([x, y], k) => `${k ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ');
  const area = `${line} L${width} ${height} L0 ${height} Z`;
  return (
    <svg className={cx('g-spark', className)} viewBox={`0 0 ${width} ${height}`} width={width} height={height} style={{ '--c': color }}>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={color} stopOpacity="0.35" />
          <stop offset="1" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path className="g-spark__area" d={area} fill={`url(#${id})`} />
      <path className="g-spark__line" d={line} pathLength="1" />
    </svg>
  );
}
