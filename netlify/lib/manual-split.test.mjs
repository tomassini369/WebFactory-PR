import test from 'node:test';
import assert from 'node:assert/strict';
import {manualSplit} from './manual-split.mjs';

test('manual split requires two positive amounts matching the server total', () => {
  const split = (cashCents, athCents) => manualSplit({paymentMethod:'cash_ath', cashCents, athCents}, 10000);
  assert.deepEqual(split(5000,5000), {cashCents:5000, athCents:5000});
  assert.deepEqual(split(1,9999), {cashCents:1, athCents:9999});
  for (const amounts of [[0,10000], [5000,4999], [5001,5000], ['5000',5000], [-1,10001], [1.1,9998.9]]) {
    assert.throws(() => split(...amounts), {status:400});
  }
  assert.deepEqual(manualSplit({paymentMethod:'cash'}, 10000), {});
});
