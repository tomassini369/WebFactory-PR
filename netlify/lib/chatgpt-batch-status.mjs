// A matching time describes the current record, not who changed it or whether a
// notification was delivered. This lookup must never replay a booking change.
export async function inspectBatchTimes(siteId, moves, readBooking) {
  return Promise.all(moves.map(async ({transactionId,start}) => {
    const unknown = {transactionId, state:'unavailable'};
    try {
      const row = await readBooking(transactionId);
      if (!row || row.siteId !== siteId || row.kind !== 'booking' ||
          row.transactionId !== transactionId) return unknown;
      if (row.status !== 'confirmed') return {transactionId,state:'not_confirmed'};
      const saved = typeof row.start === 'string' ? Date.parse(row.start) : NaN;
      if (!Number.isFinite(saved) || !Number.isFinite(Date.parse(start))) return unknown;
      return {
        transactionId,
        state:saved === Date.parse(start) ? 'matches_requested_time' : 'different_time',
        calendarPending:Boolean(row.calendarUpdatePending || row.calendarSyncPending),
      };
    } catch {
      return unknown;
    }
  }));
}
