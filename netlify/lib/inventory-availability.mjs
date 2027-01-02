import crypto from 'node:crypto';
import { lineKey } from '../../shared/modifiers.mjs';

// Payment links and quotes sell lines written by the business; those have no catalog row and move no stock.
const freeLine = id => id.startsWith('plink-');
export const reservationId = reference => crypto.createHash('sha256').update(`reservation:${reference}`).digest('hex');
export function inventoryLines(items) {
  if (!Array.isArray(items) || !items.length || items.length > 100) throw Object.assign(new Error('Invalid inventory items.'), {status:400});
  // The same product may be sold with different extras; its stock is one.
  const seen = new Set(), lines = new Map();
  for (const row of items) {
    const quantity = Number(row.quantity);
    if (typeof row.id !== 'string' || !row.id || seen.has(lineKey(row)) || !Number.isSafeInteger(quantity) || quantity < 1 || quantity > 1000000) throw Object.assign(new Error('Use unique products and whole quantities.'), {status:400});
    seen.add(lineKey(row));
    if (!freeLine(row.id)) lines.set(row.id, (lines.get(row.id) || 0) + quantity);
  }
  return [...lines].map(([id,quantity]) => ({id,quantity})).sort((a,b) => a.id.localeCompare(b.id));
}
export const inventoryFingerprint = items => crypto.createHash('sha256').update(JSON.stringify(inventoryLines(items))).digest('hex');
export function reservedQuantity(site, itemId, exceptReference = '') {
  return Object.values(site.stockReservations || {}).reduce((sum, reservation) => {
    if (reservation.state !== 'held' || reservation.referenceId === exceptReference) return sum;
    return sum + (reservation.lines || []).filter(line => line.id === itemId).reduce((total,line) => total + Number(line.quantity), 0);
  }, 0);
}
export function availableInventory(site, item) {
  if (item.type !== 'product' || !item.trackInventory || item.inventory == null) return item.inventory;
  return Math.max(0, Number(item.inventory) - reservedQuantity(site,item.id));
}
