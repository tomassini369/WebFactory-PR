import test from 'node:test'
import assert from 'node:assert/strict'
import {openStatus} from '../../shared/open-hours.mjs'

const plain=value=>value.replace(/\s/g,' ')
const hours={Wednesday:{enabled:true,open:'10:00',close:'19:00'},Thursday:{enabled:false},Friday:{enabled:true,open:'18:00',close:'02:00'},Saturday:{enabled:true}}
test('today’s hours follow the Puerto Rico clock',()=>{
 assert.equal(plain(openStatus(hours,false,new Date('2026-12-30T13:00:00Z'))),'Opens at 10:00 AM')
 assert.equal(plain(openStatus(hours,false,new Date('2026-12-30T14:00:00Z'))),'Open until 7:00 PM')
 assert.equal(plain(openStatus(hours,false,new Date('2026-12-30T23:00:00Z'))),'Closed at 7:00 PM')
 assert.match(plain(openStatus(hours,true,new Date('2026-12-30T23:00:00Z'))),/^Cerró a las 7:00 p\. ?m\.$/)
 // 03:00 UTC on Thursday is still Wednesday night on the island.
 assert.equal(plain(openStatus(hours,false,new Date('2026-12-31T03:00:00Z'))),'Closed at 7:00 PM')
})
test('closed, overnight and unpublished days',()=>{
 assert.equal(openStatus(hours,true,new Date('2026-12-31T16:00:00Z')),'Hoy: cerrado')
 assert.equal(plain(openStatus(hours,false,new Date('2027-01-02T03:00:00Z'))),'Open until 2:00 AM')
 assert.equal(openStatus(hours,false,new Date('2027-01-02T16:00:00Z')),'')
 assert.equal(openStatus(hours,false,new Date('2027-01-03T16:00:00Z')),'')
 assert.equal(openStatus(undefined,false),'')
})
