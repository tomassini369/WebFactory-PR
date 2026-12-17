// Advance past individual storage failures so one job cannot starve other merchants.
// A full pass resets the cursor and makes failed jobs eligible on the next pass.
export async function processScheduleQueue(db, prefix, runJob, now = Date.now) {
  const deadline = now() + 20000;
  const cursorKey = 'chatgpt/job-position.json';
  const cursor = await db.get(cursorKey, { type: 'json' });
  let failures = 0;
  let resumeAfter = null;
  scan: for await (const page of db.list({ prefix, paginate: true })) {
    for (const { key } of page.blobs) {
      if (cursor?.last && key <= cursor.last) continue;
      try {
        // runJob records report failures on the row. Storage errors throw instead.
        if ((await runJob(key)) === 'failed') failures++;
      } catch {
        // Do not include tenant keys or provider responses in platform logs.
        failures++;
      }
      if (now() >= deadline) {
        resumeAfter = key;
        break scan;
      }
    }
  }
  if (resumeAfter || cursor?.last) await db.setJSON(cursorKey, { last: resumeAfter });
  if (failures) throw new Error('Scheduled jobs with failures: ' + failures);
}
