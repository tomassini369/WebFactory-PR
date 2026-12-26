import test from 'node:test';
import assert from 'node:assert/strict';
import {publicBusinessPoint} from '../../shared/public-business-point.mjs';
test('only explicit public Puerto Rico map destinations become pins',()=>{
 assert.deepEqual(publicBusinessPoint('https://www.google.com/maps/place/Test/@18.1,-66.1,15z/data=!3d18.45!4d-66.1'),{lat:18.45,lng:-66.1});
 assert.deepEqual(publicBusinessPoint('https://maps.google.com/?q=18.2%2C-65.4'),{lat:18.2,lng:-65.4});
 assert.equal(publicBusinessPoint('https://www.google.com/maps/@18.45,-66.1,15z'),null);
 assert.equal(publicBusinessPoint('https://maps.app.goo.gl/abc'),null);
 assert.equal(publicBusinessPoint('https://maps.google.com/?q=San+Juan'),null);
 assert.equal(publicBusinessPoint('https://maps.google.com/?q=40.7,-74'),null);
 assert.equal(publicBusinessPoint('https://evil.invalid/maps?q=18.2,-65.4'),null);
 assert.equal(publicBusinessPoint('https://www.google.com/search?q=18.2,-65.4'),null);
});
