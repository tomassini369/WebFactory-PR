import {test} from 'node:test';
import assert from 'node:assert/strict';
import {navigationDestinations,validPuertoRicoPoint} from '../../shared/navigation-destinations.mjs';
import {publicAdLocations} from './marketplace-ads.mjs';
test('all providers receive the identical explicit point',()=>{
 const point={lat:18.45,lng:-66.1};
 const [google,waze,apple]=navigationDestinations({point});
 assert.equal(new URL(google.url).searchParams.get('destination'),'18.45,-66.1');
 assert.equal(new URL(waze.url).searchParams.get('ll'),'18.45,-66.1');
 assert.equal(new URL(apple.url).searchParams.get('daddr'),'18.45,-66.1');
 assert.equal(new URL(waze.url).searchParams.get('navigate'),'yes');
 assert.equal(validPuertoRicoPoint({lat:'18.45',lng:-66.1}),false);
 assert.equal(validPuertoRicoPoint({lat:40,lng:-74}),false);
 assert.deepEqual(navigationDestinations({point:{lat:40,lng:-74}}),[]);
});
test('address-only locations never fabricate coordinates or unsafe links',()=>{
 assert.deepEqual(navigationDestinations({mapsUrl:'https://maps.app.goo.gl/abc'}),[{provider:'google',url:'https://maps.app.goo.gl/abc'}]);
 assert.equal(navigationDestinations({address:'Arecibo, PR'}).length,1);
 assert.deepEqual(navigationDestinations({mapsUrl:'javascript:alert(1)'}),[]);
 assert.deepEqual(navigationDestinations({mapsUrl:'https://evil.invalid/maps'}),[]);
});
test('only explicitly submitted external commercial locations are projected',()=>{
 const campaign={kind:'external',brand:'QA business',municipality:'Arecibo',publicLocation:{address:'Public business',mapsUrl:'https://maps.google.com/?q=18.45,-66.1'},destination:'https://maps.google.com/?q=18.23,-66.9',customer:{address:'Private'}};
 assert.deepEqual(publicAdLocations(campaign),[{name:'QA business',address:'Public business',mapsUrl:'https://www.google.com/maps/search/?api=1&query=18.45%2C-66.1',municipalities:['Arecibo'],point:{lat:18.45,lng:-66.1}}]);
 assert.deepEqual(publicAdLocations({...campaign,publicLocation:undefined}),[]);
 assert.deepEqual(publicAdLocations({...campaign,kind:'internal'}),[]);
 assert.equal(publicAdLocations({...campaign,publicLocation:{address:'Public business',mapsUrl:'https://www.google.com/maps/@18.45,-66.1,15z'}})[0].point,undefined);
});

test('a pin, a link or both place an ad, and the pin wins',()=>{
 const at=publicLocation=>publicAdLocations({kind:'external',brand:'QA',publicLocation})[0],pin={lat:18.47,lng:-66.72};
 assert.deepEqual(at({address:'',mapsUrl:'',point:pin}).point,pin);
 assert.deepEqual(at({address:'',mapsUrl:'https://maps.google.com/?q=18.2,-65.4',point:pin}).point,pin);
 const short=at({address:'',mapsUrl:'https://maps.app.goo.gl/abc'});
 assert.equal(short.mapsUrl,'https://maps.app.goo.gl/abc');assert.equal(short.point,undefined);
 assert.equal(at({address:'',mapsUrl:'https://evil.invalid/maps',point:{lat:40,lng:-74}}),undefined);
});

test('co-located listings remain individually selectable and retain their exact coordinates',async()=>{
 const {groupPublicPins}=await import('../../shared/navigation-destinations.mjs');
 const points=[{key:'business',lat:18.45,lng:-66.1},{key:'sponsored',lat:18.45,lng:-66.1},{key:'other',lat:18.2,lng:-66.1},{key:'invalid',lat:40,lng:-74}];
 const groups=groupPublicPins(points);
 assert.equal(groups.length,2);
 assert.deepEqual(groups[0].pins,[points[0],points[1]]);
 assert.deepEqual(groups[1].pins,[points[2]]);
});
