// Marketplace turns light at 6:00 and dark at 19:00, visitor time. Checks that pick a
// theme run in a zone where it is midday now, so that change never lands inside a run.
const offset=12-new Date().getUTCHours()
export const middayZone=offset?`Etc/GMT${offset>0?'-':'+'}${Math.abs(offset)}`:'UTC'
