import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {createServer} from 'vite'

const server=await createServer({server:{host:'127.0.0.1',port:5619,strictPort:true}})
await server.listen()
const browser=await chromium.launch({executablePath:process.env.QA_CHROMIUM_PATH})
try {
 const page=await browser.newPage({hasTouch:true})
 page.setDefaultTimeout(4500)
 const body=await server.transformIndexHtml('/qa-motion.html',`<meta name="viewport" content="width=device-width"><div id="root"></div>
 <script type="module">
   import React,{useState} from 'react'
   import {createRoot} from 'react-dom/client'
   import Inbox from '/src/BusinessMessageInbox.tsx'
   import {HoldClear} from '/src/InboxGestures.tsx'
   import '/src/marketplace-chat.css'
   import '/src/microinteractions.css'
   const threads=Array.from({length:20},(_,i)=>({id:String(i),name:'Contacto '+i,updatedAt:Date.now()}))
   const h=React.createElement
   function Test(){
     const [pinned,set]=useState([])
     return h('section',{id:'mensajes',className:'wf-private-chat wf-inbox',style:{height:'100vh'}},
       h(HoldClear,{es:true,clear:held=>document.title=held?'held':'tap'}),
       h(Inbox,{threads,pinned,es:true,loaded:true,recipients:[],open:()=>document.title='opened',
         togglePin:id=>set(p=>p.includes(id)?p.filter(k=>k!==id):[...p,id])}))
   }
   createRoot(document.querySelector('#root')).render(h(Test))
 </script>`)
 await page.route('**/qa-motion.html',r=>r.fulfill({contentType:'text/html',body}))
 await page.goto('http://127.0.0.1:5619/qa-motion.html')

 const hold=page.locator('.wf-hold')
 await hold.press('Enter')
 assert.equal(await page.title(),'tap')
 await hold.click({delay:1000})
 assert.equal(await page.title(),'held')
 await page.getByText('Editar',{exact:true}).click()
 const rows=page.locator('.wf-inbox-row')
 await rows.first().click()
 await rows.nth(1).click()
 assert.equal(await page.locator('.wf-pin-stack span').count(),2)
 for(const width of [320,375,390,430,768,1024,1440]){
   await page.setViewportSize({width,height:820})
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),String(width))
 }
 await page.setViewportSize({width:390,height:820})
 await page.getByText('Listo',{exact:true}).click()
 const session=await page.context().newCDPSession(page)
 await rows.first().scrollIntoViewIfNeeded()
 const box=await rows.first().boundingBox()
 for(const x of [260,235,180,150,0]){
   await session.send('Input.dispatchTouchEvent',{type:x===260?'touchStart':x?'touchMove':'touchEnd',touchPoints:x?[{x,y:box.y+25}]:[]})
 }
 await page.locator('.wf-inbox-row').first().filter({hasText:'Contacto 1'}).waitFor()
 assert.equal(await page.title(),'held')
 await page.emulateMedia({reducedMotion:'reduce'})
 await page.getByText('Editar',{exact:true}).click()
 assert.equal(await page.locator('.wf-pin-stack span').evaluate(el=>getComputedStyle(el).animationName),'none')
 console.log('PASS hold, keyboard, pin stack, touch swipe, widths and reduced motion')
}finally{await browser.close();await server.close()}
