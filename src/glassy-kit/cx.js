/** Join truthy class names. */
export const cx = (...parts) => parts.filter(Boolean).join(' ');

/** Stagger style for nested `.g-item` elements. */
export const sj = (j, style) => ({ '--j': j, ...style });
