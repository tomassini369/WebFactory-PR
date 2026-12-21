import test from 'node:test';
import assert from 'node:assert/strict';
import {customerPageCsv} from './chatgpt-customer-csv.mjs';

test('CRM CSV only includes segment fields and preserves counts and quoted names',()=>{
  const header='customerId,name,lastActivityAt,orderCount,bookingCount\r\n';
  assert.equal(customerPageCsv([]),header);
  assert.equal(customerPageCsv([{customerId:'a',name:'José, "Pepe"',email:'private',phone:'private',orderCount:0,bookingCount:2}]),
    header+'"a","José, ""Pepe""","","0","2"\r\n');
});

test('CRM CSV neutralizes spreadsheet formulas and embedded newlines',()=>{
  for(const name of ['=1+1','\t+1','  -1','\u200b@sum','＝1','\r\n@value']){
    const csv=customerPageCsv([{customerId:'a',name}]);
    assert.equal(csv.split('\r\n').length,3);
    assert.ok(csv.split('\r\n')[1].startsWith('"a","\''));
  }
});
