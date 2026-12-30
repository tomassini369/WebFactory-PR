// Publish an uncaught browser-check failure as a CI annotation, with the last step that passed. The process still fails as usual.
const phase=process.argv[1]?.split('/').at(-1),log=console.log
let last='none'
console.log=(...args)=>{if(String(args[0]).startsWith('PASS'))last=args.join(' ');log(...args)}
process.on('uncaughtExceptionMonitor',error=>console.error(`::error title=${phase}::`+`Last pass: ${last}\n${String(error?.stack||error).slice(0,3000)}`.replace(/%/g,'%25').replace(/\r?\n/g,'%0A')))
