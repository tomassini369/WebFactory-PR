import { cx } from './cx';

/* Where a panel flies in from when it materializes. */
const FROM = {
  center: { '--fx': '0px', '--fy': '0px' },
  left: { '--fx': '-28px', '--fy': '0px' },
  right: { '--fx': '28px', '--fy': '0px' },
  top: { '--fx': '0px', '--fy': '-20px' },
  bottom: { '--fx': '0px', '--fy': '28px' },
};

/**
 * The glass material. Everything frosted in the kit is built on this.
 *
 * @param tone   'smoke' (default) | 'deep' | 'ink' | 'clear' | 'tint'
 * @param tint   any CSS colour, used when tone="tint"
 * @param flat   skip backdrop-filter (use for glass nested inside glass)
 * @param i      stagger index — when set, the element materializes on mount
 * @param from   'center' | 'left' | 'right' | 'top' | 'bottom'
 * @param radius number (px) or CSS length
 */
export default function Glass({
  as: Tag = 'div',
  tone = 'smoke',
  tint,
  flat = false,
  i,
  from = 'center',
  radius,
  className,
  style,
  children,
  ...rest
}) {
  const animated = i !== undefined && i !== null;
  const vars = {
    ...(animated ? { '--i': i, ...FROM[from] } : null),
    ...(tint ? { '--tint': tint } : null),
    ...(radius !== undefined
      ? { '--radius': typeof radius === 'number' ? `${radius}px` : radius }
      : null),
    ...style,
  };

  return (
    <Tag
      className={cx(
        'g-glass',
        tint && tone === 'smoke' ? 'g-glass--tint' : `g-glass--${tone}`,
        flat && 'g-glass--flat',
        animated && 'g-anim',
        className,
      )}
      style={vars}
      {...rest}
    >
      <span className="g-glass__layer" aria-hidden="true" />
      {children}
    </Tag>
  );
}
