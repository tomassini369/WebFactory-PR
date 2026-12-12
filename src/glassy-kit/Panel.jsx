import { cx } from './cx';
import Glass from './Glass';
import Icon from './Icon';

/**
 * Dashboard card: Glass + padding + optional header row.
 * Accepts every Glass prop (i, from, tone, tint…).
 */
export default function Panel({ title, subtitle, titleAddon, actions, className, children, ...glassProps }) {
  const hasHead = title || actions || titleAddon;
  return (
    <Glass className={cx('g-panel', className)} {...glassProps}>
      {hasHead && (
        <header className="g-panel__head">
          <div className="g-panel__title">
            {typeof title === 'string' ? (
              <div>
                <h2>{title}</h2>
                {subtitle && <p>{subtitle}</p>}
              </div>
            ) : (
              title
            )}
            {titleAddon}
          </div>
          {actions && <div className="g-panel__actions">{actions}</div>}
        </header>
      )}
      {children}
    </Glass>
  );
}

export function EmptyState({ icon = 'sparkles', title, text, action }) {
  return (
    <div className="g-empty g-item">
      <span className="g-empty__icon">
        <Icon name={icon} size={24} />
      </span>
      <h3>{title}</h3>
      {text && <p>{text}</p>}
      {action}
    </div>
  );
}
