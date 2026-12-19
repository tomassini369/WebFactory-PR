import test from 'node:test';
import assert from 'node:assert/strict';
import { scheduleDiagnostics } from './chatgpt-schedule-health.mjs';

const zone = 'America/Puerto_Rico';
const now = Date.parse('2024-03-01T04:00:00Z');
const daily = { kind: 'summary', frequency: 'daily', revision: 2 };
const inspect = (jobs, time = now) => scheduleDiagnostics(jobs, zone, time);

test('uses merchant midnight, leap month and Sunday week boundary', () => {
  const jobs = ['daily','weekly','monthly'].map(frequency => ({ ...daily, frequency }));
  assert.equal(inspect(jobs, now - 1).reports[0].expected.to, '2024-02-28');
  assert.deepEqual(inspect(jobs).reports.map(r => r.expected), [
    { from: '2024-02-29', to: '2024-02-29' },
    { from: '2024-02-18', to: '2024-02-24' },
    { from: '2024-02-01', to: '2024-02-29' },
  ]);
  assert.equal(inspect(jobs, Date.parse('2024-03-03T04:00:00Z')).reports[1].expected.to, '2024-03-02');
});

test('prioritizes failures, keeps pause state and omits removed jobs and report payloads', () => {
  const latest = { from:'2024-02-29', to:'2024-02-29', summary:'private' };
  const result = inspect([
    { ...daily, latest, paused:true, lastRun:{ status:'failed', at:now, reason:'private' } },
    { ...daily, latest }, { ...daily, paused:true }, daily,
    { ...daily, latest:{ to:'2024-02-28' } }, { ...daily, removed:true },
    { ...daily, latest:{ to:'2024-03-02' } },
  ]);
  assert.deepEqual(result.counts, { current:1, pending:1, behind:1, failed:1, paused:1, unknown:1 });
  assert.equal(result.reports.length, 6);
  assert.equal(result.reports[0].paused, true);
  assert.equal(result.reports[0].lastAttemptAt, now);
  assert.ok(!JSON.stringify(result).includes('private'));
});

test('invalid timezone does not hide failed jobs or imply fresh data', () => {
  const result = scheduleDiagnostics([daily, { ...daily, lastRun:{status:'failed'} }], 'invalid', now);
  assert.deepEqual(result.reports.map(r => r.status), ['unknown', 'failed']);
  assert.equal(result.reports[0].expected, null);
});
