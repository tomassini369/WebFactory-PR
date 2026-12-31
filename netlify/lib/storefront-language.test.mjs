import test from 'node:test';
import assert from 'node:assert/strict';
import {publicClientSite} from './client-store.mjs';

test('the public page knows the language saved by the business',()=>{
  const locale=settings=>publicClientSite({siteId:'s',slug:'shop',status:'active',business:{name:'Shop'},catalog:[],employees:[],settings}).settings.locale;
  assert.deepEqual([locale({locale:'es'}),locale({locale:'en'}),locale({locale:'x'}),locale(undefined)],['es','en','en','en']);
});
