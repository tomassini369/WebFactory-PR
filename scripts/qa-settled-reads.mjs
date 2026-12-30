import assert from 'node:assert/strict'
/** WebKit reports a read cut off by a navigation as a page error, so leave only once reads have settled. */
export function settledReads(page) {
 const reads=new Set(),isRead=request=>request.url().includes('/.netlify/functions/');let changed=Date.now()
 page.on('request',request=>{if(isRead(request)){reads.add(request);changed=Date.now()}})
 for(const event of ['requestfinished','requestfailed'])page.on(event,request=>{if(reads.delete(request))changed=Date.now()})
 return async()=>{const end=Date.now()+15000;while(reads.size||Date.now()-changed<250){assert(Date.now()<end,'Portal reads never settled: '+[...reads].map(request=>request.url()).join());await page.waitForTimeout(50)}}
}
