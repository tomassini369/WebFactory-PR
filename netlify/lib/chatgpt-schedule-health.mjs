import { localDay } from './business-accounting.mjs';

const day = (date) => date.toISOString().slice(0, 10);
export function closedPeriod(now, timezone, frequency) {
  const today = new Date(localDay(new Date(now).toISOString(), timezone) + 'T00:00:00Z');
  if (frequency === 'weekly') today.setUTCDate(today.getUTCDate() - today.getUTCDay());
  if (frequency === 'monthly') today.setUTCDate(1);
  const to = day(new Date(+today - 86400000));
  if (frequency === 'monthly') today.setUTCMonth(today.getUTCMonth() - 1);
  else today.setUTCDate(today.getUTCDate() - (frequency === 'weekly' ? 7 : 1));
  return { from: day(today), to };
}

// Compare coverage, not elapsed time. The next hourly run may still be pending.
export function scheduleDiagnostics(jobs, timezone, now = Date.now()) {
  const counts = { current: 0, pending: 0, behind: 0, failed: 0, paused: 0, unknown: 0 };
  const periods = new Map();
  const reports = [];
  for (const { kind, frequency, revision, removed, paused, lastRun, latest } of jobs) {
    if (removed) continue;
    if (!periods.has(frequency)) {
      try {
        periods.set(frequency, closedPeriod(now, timezone, frequency));
      } catch (error) {
        if (!(error instanceof RangeError)) throw error;
        periods.set(frequency, null);
      }
    }
    const expected = periods.get(frequency);
    let status = 'unknown';
    if (lastRun?.status === 'failed') status = 'failed';
    else if (paused) status = 'paused';
    else if (expected) {
      if (!latest) status = 'pending';
      else if (latest.from === expected.from && latest.to === expected.to) status = 'current';
      else if (latest.to < expected.to) status = 'behind';
    }
    counts[status]++;
    reports.push({
      kind, frequency, revision, paused: !!paused, status, expected,
      lastAttemptAt: lastRun?.at ?? null, latestThrough: latest?.to ?? null,
    });
  }
  return { checkedAt: now, timezone, counts, reports };
}
