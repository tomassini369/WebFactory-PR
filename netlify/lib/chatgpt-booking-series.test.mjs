import test from 'node:test';
import assert from 'node:assert/strict';
import {previewSeries} from './chatgpt-booking-series.mjs';

const args = {date:'2026-03-01', time:'09:00', count:3, intervalWeeks:1};
test('weekly checks follow local time across DST and show conflicts', async () => {
  const seen = [];
  const result = await previewSeries(args, 'America/New_York', async date => {
    seen.push(date);
    return [{start:date + (date === '2026-03-08' ? 'T13:00Z' : 'T14:00Z')}];
  });
  assert.deepEqual(seen,['2026-03-01','2026-03-08','2026-03-15']);
  assert.deepEqual(result.occurrences.map(o=>o.available),[true,true,false]);
  assert.equal(result.allAvailable,false);
  assert.equal(result.reserved,false);
});

test('fortnightly Puerto Rico slots cross year and keep the selected employee', async () => {
  const r = await previewSeries({...args,date:'2026-12-25',intervalWeeks:2},'America/Puerto_Rico',
    async date=>[{start:date+'T13:00Z',employeeId:'a'}]);
  assert.equal(r.occurrences[2].date,'2027-01-22');
  assert.equal(r.occurrences[1].matches[0].employeeId,'a');
  assert.equal(r.allAvailable,true);
});

test('repeated local hour preserves both distinct starts',async()=>{
  const r=await previewSeries({...args,date:'2026-11-01',time:'01:30'},'America/New_York',
    async date=>[{start:date+'T05:30Z'},{start:date+'T06:30Z'}]);
  assert.equal(r.occurrences[0].matches.length,2);
  assert.equal(r.occurrences[1].matches.length,1);
});

test('invalid dates and unavailable calendars fail closed',async()=>{
  await assert.rejects(previewSeries({...args,date:'2026-02-30'},'UTC',async()=>[]),/Invalid booking date/);
  await assert.rejects(previewSeries(args,'UTC',async()=>{throw Error('Calendar unavailable')}),/Calendar unavailable/);
});
