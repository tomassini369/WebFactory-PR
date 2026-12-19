// Template photos are positions, never user-supplied URLs or storage keys.
export function pageGallery(uploads, defaults, layout, slug) {
  const fallback = uploads.length ? uploads : defaults;
  if (!layout || layout.template !== (slug || '') || !Array.isArray(layout.slots)) return fallback;
  const slots = layout.slots;
  if (slots.filter(slot => slot === null).length !== uploads.length) return fallback;
  let cursor = 0;
  return slots.map(slot => slot === null ? uploads[cursor++] : defaults[slot]).filter(Boolean);
}
