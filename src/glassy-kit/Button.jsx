import { cx } from './cx';
import Icon from './Icon';

const ICON_PX = { xs: 14, sm: 16, md: 19, lg: 21 };

/**
 * Round icon button.
 * @param variant 'soft' | 'outline' | 'ink' | 'solid' | 'glass' | 'ghost' | 'accent' | 'danger'
 * @param size    'xs' | 'sm' | 'md' | 'lg'
 * @param tip     tooltip text (data-tip); tipSide 'bottom' | 'right' | 'top'
 */
export function IconButton({
  icon,
  label,
  size = 'md',
  variant = 'soft',
  active = false,
  badge,
  dot = false,
  filled = false,
  iconSize,
  tip,
  tipSide,
  className,
  children,
  ...rest
}) {
  return (
    <button
      type="button"
      aria-label={label}
      data-tip={tip}
      data-tip-side={tipSide}
      className={cx('g-ibtn', `g-ibtn--${size}`, `g-ibtn--${variant}`, active && 'is-active', className)}
      {...rest}
    >
      {icon && <Icon name={icon} size={iconSize ?? ICON_PX[size]} filled={filled} />}
      {children}
      {badge ? <span className="g-ibtn__badge">{badge}</span> : null}
      {dot && <span className="g-ibtn__dot" />}
    </button>
  );
}

/**
 * Pill-shaped button / chip.
 * @param variant 'soft' | 'outline' | 'ink' | 'solid' | 'glass' | 'ghost' | 'accent'
 * @param size    'sm' | 'md' | 'lg'
 */
export function Pill({
  as: Tag = 'button',
  icon,
  iconRight,
  size = 'md',
  variant = 'soft',
  active = false,
  className,
  children,
  ...rest
}) {
  const isButton = Tag === 'button';
  const px = size === 'sm' ? 14 : size === 'lg' ? 20 : 17;
  return (
    <Tag
      type={isButton ? 'button' : undefined}
      className={cx(
        'g-pill',
        `g-pill--${size}`,
        `g-pill--${variant}`,
        active && 'is-active',
        !isButton && 'is-static',
        className,
      )}
      {...rest}
    >
      {icon && <Icon name={icon} size={px} />}
      {children}
      {iconRight && <Icon name={iconRight} size={px - 2} className="g-pill__end" />}
    </Tag>
  );
}
