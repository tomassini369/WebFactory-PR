import test from 'node:test';
import assert from 'node:assert/strict';
import {reviewReport} from './chatgpt-review-report.mjs';

const rows = [
  {date:10,locationId:'one',rating:5,reply:'=private',alias:'private',resolved:false},
  {date:11,locationId:'one',rating:1,text:'+private',resolved:true},
  {date:12,locationId:'two',rating:5,resolved:false},
];

test('review CSV is opt-in and aggregates the whole selection before paging', () => {
  const {summary} = reviewReport(rows,{});
  assert.equal('summaryCsv' in summary,false);
  assert.equal(summary.average,11/3);
  const report = reviewReport(rows,{summaryCsv:true,offset:1,limit:1});
  assert.deepEqual(report.rows,rows);
  assert.equal(report.summary.summaryCsv,[
    'rating,count,answered,unanswered,resolved,unresolved',
    '1,1,0,1,1,0','2,0,0,0,0,0','3,0,0,0,0,0','4,0,0,0,0,0',
    '5,2,1,1,0,2','total,3,1,2,1,2','',
  ].join('\r\n'));
});

test('review filters respect location, exact status, stars and half-open update dates', () => {
  for (const args of [{locationId:'one',rating:5},{from:10,until:11},{answered:true,resolved:false}]) {
    const report=reviewReport(rows,{...args,summaryCsv:true});
    assert.deepEqual(report.rows,[rows[0]]);
    assert.ok(report.summary.summaryCsv.endsWith('total,1,1,0,0,1\r\n'));
  }
  assert.deepEqual(reviewReport(rows,{answered:false,resolved:true}).rows,[rows[1]]);
  const empty=reviewReport(rows,{locationId:'none',summaryCsv:true});
  assert.equal(empty.summary.average,null);
  assert.ok(empty.summary.summaryCsv.endsWith('total,0,0,0,0,0\r\n'));
});
