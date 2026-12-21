import test from 'node:test';
import assert from 'node:assert/strict';
import { processScheduleQueue } from './chatgpt-schedule-queue.mjs';

function fixture() {
  let cursor = null;
  return {
    async get() { return cursor; },
    async setJSON(key, value) { assert.equal(key, 'chatgpt/job-position.json'); cursor = value; },
    async *list({ prefix }) {
      assert.equal(prefix, 'chatgpt/schedules/');
      yield { blobs: [{key:'a'}, {key:'b'}] };
      yield { blobs: [{key:'c'}] };
    },
  };
}

test('a failed job does not block other pages or expose provider details', async () => {
  const db = fixture(), seen = [];
  await assert.rejects(processScheduleQueue(db, 'chatgpt/schedules/', async key => {
    seen.push(key);
    if (key === 'a') throw new Error('private diagnostic');
  }), { message:'Scheduled jobs with failures: 1' });
  assert.deepEqual(seen, ['a','b','c']);
  assert.equal(await db.get(), null);
});

test('checkpoint survives a failure, resumes and wraps back to failed jobs', async () => {
  const db = fixture(), seen = [];
  let time = 0;
  await assert.rejects(processScheduleQueue(db, 'chatgpt/schedules/', async key => {
    seen.push(key);
    time += 20000;
    throw new Error('storage unavailable');
  }, () => time), /failures: 1/);
  assert.deepEqual(await db.get(), {last:'a'});
  await processScheduleQueue(db, 'chatgpt/schedules/', async key => seen.push(key));
  assert.deepEqual(seen, ['a','b','c']);
  assert.deepEqual(await db.get(), {last:null});
  await processScheduleQueue(db, 'chatgpt/schedules/', async key => seen.push(key));
  assert.deepEqual(seen, ['a','b','c','a','b','c']);
});

test('recorded failures and exceptions are counted together after all pages', async () => {
  const seen = [];
  await assert.rejects(processScheduleQueue(fixture(), 'chatgpt/schedules/', async key => {
    seen.push(key);
    if (key === 'b') throw new Error('private diagnostic');
    return key === 'a' ? 'failed' : 'completed';
  }), { message: 'Scheduled jobs with failures: 2' });
  assert.deepEqual(seen, ['a', 'b', 'c']);
});

test('a recorded failure preserves the checkpoint and benign outcomes resume cleanly', async () => {
  const db = fixture();
  let time = 0;
  await assert.rejects(processScheduleQueue(db, 'chatgpt/schedules/', async () => {
    time += 20000;
    return 'failed';
  }, () => time), { message: 'Scheduled jobs with failures: 1' });
  assert.deepEqual(await db.get(), { last: 'a' });
  const seen = [];
  await processScheduleQueue(db, 'chatgpt/schedules/', async key => {
    seen.push(key);
    return key === 'b' ? 'changed' : 'skipped';
  });
  assert.deepEqual(seen, ['b', 'c']);
  assert.deepEqual(await db.get(), { last: null });
});
