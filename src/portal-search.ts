/** Normalize search terms only. Display names and identifiers stay unchanged. */
export function portalSearchKey(value: string = '') {
  return value.trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
}
