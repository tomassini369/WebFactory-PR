export async function invitationPage(db, args, now = Date.now()) {
  const counts = {
    pending: 0, redeemed: 0, expired: 0, revoked: 0, unknown: 0,
  };
  const smtpCounts = { accepted: 0, rejected: 0, unknown: 0 };
  let matched = 0;
  const result = nextOffset => args.summaryOnly
    ? { pageSummary: { matched, counts, smtpCounts }, nextOffset }
    : { rows, nextOffset };
  const prefix=args.kind+'-invites/',rows=[];

  let index=0;
  for await (const page of db.list({prefix,paginate:true})) for (const blob of page.blobs||[]) {
    if (index<args.offset) {index++;continue;}
    if ((!args.summaryOnly && rows.length>=args.limit) || index>=args.offset+100) return result(index);
    index++;
    if (!blob.key.startsWith(prefix) || !/^[a-f0-9]{64}\.json$/.test(blob.key.slice(prefix.length))) continue;
    const row=await db.get(blob.key,{type:'json'});
    if (!row || (args.recipient && row.emailHash!==args.recipient)) continue;
    if (args.createdFrom !== undefined || args.createdBefore !== undefined) {
      const created = Date.parse(row.createdAt);
      if (!Number.isFinite(created) || created < args.createdFrom || created >= args.createdBefore) continue;
    }
    const expires=Date.parse(row.expiresAt);
    let status=['pending','redeemed','revoked','expired'].includes(row.status)?row.status:'unknown';
    if (status==='pending') status=!Number.isFinite(expires)?'unknown':expires<=now?'expired':'pending';
    if (args.status && args.status!==status) continue;
    const smtp=['accepted','rejected'].includes(row.dispatch)?row.dispatch:'unknown';
    if(args.smtp&&args.smtp!==smtp)continue;
    if(args.expiringWithinDays&&(status!=='pending'||expires>now+args.expiringWithinDays*86400000))continue;
    if (args.summaryOnly) {
      matched++;
      counts[status]++;
      smtpCounts[smtp]++;
      continue;
    }
    const date=value=>Number.isFinite(Date.parse(value))?new Date(value).toISOString():null;
    rows.push({id:/^(trial-)?invite-[a-f0-9-]{36}$/.test(row.id)?row.id:null,status,
      createdAt:date(row.createdAt),expiresAt:date(row.expiresAt),redeemedAt:date(row.redeemedAt),
      smtp,delivery:'unknown'});
  }
  return result(null);
}
