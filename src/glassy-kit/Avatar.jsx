import { cx } from './cx';

const GRADIENTS = [
  ['#ffc46b', '#f5973b'],
  ['#86b6ff', '#6a6cff'],
  ['#6ee7c8', '#2aa6ff'],
  ['#ff9cb8', '#ff5f7e'],
  ['#c9a7ff', '#7b6cff'],
  ['#ffd97a', '#ff9f43'],
  ['#9ad6ff', '#4f8cff'],
  ['#a4eb98', '#38c47e'],
];

const hash = (s) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);

const initials = (name = '') =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase();

/**
 * Photo avatar with a gradient-initials fallback.
 * @param src    optional image URL
 * @param tone   force a gradient index (otherwise derived from the name)
 * @param status 'online' | 'away' | 'busy' | 'offline'
 */
export default function Avatar({ name = '', src, size = 40, tone, status, ring = false, className, style, ...rest }) {
  const [a, b] = GRADIENTS[(tone ?? hash(name)) % GRADIENTS.length];
  return (
    <span
      className={cx('g-avatar', ring && 'has-ring', className)}
      style={{ '--size': `${size}px`, '--a1': a, '--a2': b, ...style }}
      title={name}
      {...rest}
    >
      {src ? <img src={src} alt={name} /> : <span className="g-avatar__txt">{initials(name)}</span>}
      {status && <i className={cx('g-avatar__status', `is-${status}`)} />}
    </span>
  );
}

/** Overlapping avatars. Extra children (e.g. an add button) render at the end. */
export function AvatarStack({ names, size = 28, max = 3, className, children }) {
  const shown = names.slice(0, max);
  const extra = names.length - shown.length;
  return (
    <div className={cx('g-stack', className)} style={{ '--size': `${size}px` }}>
      {shown.map((n) => (
        <Avatar key={n} name={n} size={size} />
      ))}
      {extra > 0 && <span className="g-stack__more">+{extra}</span>}
      {children}
    </div>
  );
}

const BADGE_TONES = {
  green: 'var(--green)',
  red: 'var(--red)',
  amber: 'var(--amber)',
  blue: 'var(--blue)',
  violet: 'var(--violet)',
  pink: 'var(--pink)',
  neutral: 'rgba(255, 255, 255, 0.85)',
};

/** Status chip ("Online", "Paid"…) or a round counter with `count`. */
export function Badge({ tone = 'neutral', dot = false, count = false, className, children, style, ...rest }) {
  return (
    <span
      className={cx('g-badge', count && 'g-badge--count', className)}
      style={{ '--c': BADGE_TONES[tone] ?? tone, ...style }}
      {...rest}
    >
      {dot && <i className="g-badge__dot" />}
      {children}
    </span>
  );
}
