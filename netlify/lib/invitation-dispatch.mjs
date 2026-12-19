import { sendEmail } from './email.mjs';
import { normalizeEmail } from './client-store.mjs';

// SMTP acceptance is not evidence of inbox delivery. Never retain the message,
// provider response or builder URL. A concurrent redemption must win.
export async function dispatchInvitation(store, path, record, message) {
  const created=await store.setJSON(path,record,{onlyIfNew:true});
  if (!created.modified) throw Object.assign(new Error('Invitation conflict.'),{status:409});
  const saved=await store.getWithMetadata(path,{type:'json',consistency:'strong'});
  if (!saved?.etag || saved.data?.id!==record.id || saved.data?.status!=='pending')
    throw Object.assign(new Error('Review invitation before retrying.'),{status:409});
  let dispatch='unknown';
  try {
    const result=await sendEmail(message);
    const matches=entry=>normalizeEmail(typeof entry==='string'?entry:entry?.address)===record.email;
    if (result.rejected?.some(matches)) dispatch='rejected';
    else if (result.accepted?.some(matches)) dispatch='accepted';
  } catch {
    // The connection might have been lost after acceptance. No automatic resend.
  }
  const update=await store.setJSON(path,{...saved.data,dispatch},{onlyIfMatch:saved.etag});
  if (!update.modified) throw Object.assign(new Error('Invitation changed. Check status before resending.'),{status:409});
  const read=await store.get(path,{type:'json',consistency:'strong'});
  if (read?.id!==record.id || read.dispatch!==dispatch || dispatch!=='accepted')
    throw Object.assign(new Error('Sending could not be confirmed. Review the invitation before resending.'),{status:409});
  return dispatch;
}
