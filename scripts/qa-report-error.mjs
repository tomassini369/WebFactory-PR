// Publish an uncaught browser-check failure as a CI annotation. The process still fails as usual.
const phase=process.argv[1]?.split('/').at(-1)
process.on('uncaughtExceptionMonitor',error=>console.error(`::error title=${phase}::`+String(error?.stack||error).slice(0,3000).replace(/%/g,'%25').replace(/\r?\n/g,'%0A')))
