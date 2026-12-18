// Check calendar dates independently to preserve wall time across DST changes.
export async function previewSeries({date, time, count, intervalWeeks}, timeZone, read) {
  const day = new Date(date + 'T00:00:00Z');
  if (!Number.isFinite(+day) || day.toISOString().slice(0,10) !== date)
    throw Object.assign(new Error('Invalid booking date.'), {status:400});
  const clock = new Intl.DateTimeFormat('en-GB', {
    timeZone, hourCycle:'h23', hour:'2-digit', minute:'2-digit',
  });
  const occurrences = [];
  for (let i = 0; i < count; i++) {
    const localDate = day.toISOString().slice(0,10);
    const slots = await read(localDate);
    const matches = slots.filter(slot => clock.format(new Date(slot.start)) === time);
    occurrences.push({date:localDate, available:matches.length > 0, matches});
    day.setUTCDate(day.getUTCDate() + 7 * intervalWeeks);
  }
  return {timeZone, time, occurrences, allAvailable:occurrences.every(o => o.available), reserved:false};
}
