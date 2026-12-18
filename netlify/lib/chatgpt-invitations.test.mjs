import test from 'node:test';
import assert from 'node:assert/strict';
import { invitationPage } from './chatgpt-invitations.mjs';

const now = Date.parse('2026-12-18T12:00:00Z');
const base = { kind:'trial', offset:0, limit:1 };
const row = { emailHash:'private', status:'pending', dispatch:'accepted',
  createdAt:new Date(now).toISOString(), expiresAt:new Date(now+1000).toISOString() };
function store(rows) {
  return {
    async *list({prefix}) {
      assert.equal(prefix,'trial-invites/');
      yield { blobs:rows.map((_,i)=>({key:prefix+String(i).padStart(64,'0')+'.json'})) };
    },
    async get(key) { return rows[Number(key.slice(14,-5))]; },
  };
}

test('summary counts filtered invitations without revealing records', async () => {
  const db = store([row, {...row, expiresAt:row.createdAt, dispatch:'rejected'},
    {...row, status:'redeemed', dispatch:null}, {...row, emailHash:'other'},
    {...row, createdAt:new Date(now+1).toISOString()}, {...row, createdAt:null}]);
  const result = await invitationPage(db, {...base, recipient:'private', summaryOnly:true,
    createdFrom:now, createdBefore:now+1}, now);
  assert.deepEqual(result, {pageSummary:{matched:3,
    counts:{pending:1, expired:1, redeemed:1, revoked:0, unknown:0},
    smtpCounts:{accepted:1, rejected:1, unknown:1}}, nextOffset:null});
});

test('empty scan continues to the next page without repeating matches', async () => {
  const db = store([...Array(100).fill(row), {...row,dispatch:'rejected'}]);
  const args = {...base, summaryOnly:true, smtp:'rejected', createdFrom:now};
  const first = await invitationPage(db,args,now);
  assert.equal(first.pageSummary.matched,0);
  assert.equal(first.nextOffset,100);
  const last = await invitationPage(db,{...args,offset:first.nextOffset},now);
  assert.equal(last.pageSummary.matched,1);
  assert.equal(last.nextOffset,null);
});

test('default response preserves row limit and hides recipient', async () => {
  const result = await invitationPage(store([row,row]),base,now);
  assert.equal(result.rows.length,1);
  assert.equal(result.nextOffset,1);
  assert.equal(result.rows[0].delivery,'unknown');
  assert.ok(!JSON.stringify(result).includes('private'));
});
