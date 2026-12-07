export const CHAT_INACTIVITY_MS = 7 * 24 * 60 * 60 * 1000;

export function chatExpiresAt(row) {
  return row && !row.purged && !row.legalHold && Number.isFinite(row.updatedAt)
    ? row.updatedAt + CHAT_INACTIVITY_MS : null;
}

export function chatExpired(row, now = Date.now()) {
  const expiresAt = chatExpiresAt(row);
  return expiresAt !== null && expiresAt <= now;
}
