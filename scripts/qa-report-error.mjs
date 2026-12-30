// Publish an uncaught browser-check failure as a CI annotation, with the last line it logged. The process still fails as usual.
import {format} from 'node:util'
const phase=process.argv[1]?.split('/').at(-1),log=console.log
let last='none'
console.log=(...args)=>{last=format(...args).slice(0,300);log(...args)}
process.on('uncaughtExceptionMonitor',error=>console.error(`::error title=${phase}::`+`Last log: ${last}\n${String(error?.stack||error).slice(0,3000)}`.replace(/%/g,'%25').replace(/\r?\n/g,'%0A')))
