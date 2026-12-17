import { z } from 'zod';
import { clientSiteStore, emailHash } from './client-store.mjs';
import { siteEntitlement } from './subscription-billing.mjs';
import { authorizeGrant } from './chatgpt-operations.mjs';
import { oauthError } from './chatgpt-oauth.mjs';

export function registerPlatform({tool,grant,user}) {
  if (!grant.platform) return;
  tool('wf_invitations','Platform admin. Inspect trial or complimentary invitations by state, exact email or SMTP result. expiringWithinDays selects pending invitations only. Follow nextOffset even on empty pages. SMTP accepted is not delivery.',
    z.object({kind:z.enum(['trial','complimentary']),email:z.string().trim().email().max(320).optional(),
      status:z.enum(['pending','redeemed','expired','revoked','unknown']).optional(),
      smtp:z.enum(['accepted','rejected','unknown']).optional(),expiringWithinDays:z.number().int().min(1).max(30).optional(),
      offset:z.number().int().nonnegative().default(0),limit:z.number().int().min(1).max(50).default(20)}).strict(),async args=>{
      await authorizeGrant(grant,user,'','platform',{platform:true});
      if(args.expiringWithinDays&&args.status&&args.status!=='pending')
        throw oauthError('Expiration window requires pending invitations.',400);
      const db=clientSiteStore(),prefix=args.kind+'-invites/',rows=[],now=Date.now();
      const recipient=args.email && emailHash(args.email);
      let index=0;
      for await (const page of db.list({prefix,paginate:true})) for (const blob of page.blobs||[]) {
        if (index<args.offset) {index++;continue;}
        if (rows.length>=args.limit || index>=args.offset+100) return {rows,nextOffset:index};
        index++;
        if (!blob.key.startsWith(prefix) || !/^[a-f0-9]{64}\.json$/.test(blob.key.slice(prefix.length))) continue;
        const row=await db.get(blob.key,{type:'json'});
        if (!row || (recipient && row.emailHash!==recipient)) continue;
        const expires=Date.parse(row.expiresAt);
        let status=['pending','redeemed','revoked','expired'].includes(row.status)?row.status:'unknown';
        if (status==='pending') status=!Number.isFinite(expires)?'unknown':expires<=now?'expired':'pending';
        if (args.status && args.status!==status) continue;
        const smtp=['accepted','rejected'].includes(row.dispatch)?row.dispatch:'unknown';
        if(args.smtp&&args.smtp!==smtp)continue;
        if(args.expiringWithinDays&&(status!=='pending'||expires>now+args.expiringWithinDays*86400000))continue;
        const date=value=>Number.isFinite(Date.parse(value))?new Date(value).toISOString():null;
        rows.push({id:/^(trial-)?invite-[a-f0-9-]{36}$/.test(row.id)?row.id:null,status,
          createdAt:date(row.createdAt),expiresAt:date(row.expiresAt),redeemedAt:date(row.redeemedAt),
          smtp,delivery:'unknown'});
      }
      return {rows,nextOffset:null};
    });
  tool('wf_subscription_status','Platform admin. Read recorded plan and publication entitlement. Does not contact Stripe or verify live public visibility.',
    z.object({siteId:z.string().regex(/^[a-zA-Z0-9_-]{1,160}$/)}).strict(),async ({siteId})=>{
      const {site}=await authorizeGrant(grant,user,siteId,'overview',{platform:true});
      if (!site) throw oauthError('Site unavailable.',404);
      const p=site.servicePlan||{},entitlement=siteEntitlement(site);
      return {siteId,revision:site.revision,status:site.status,tier:p.tier||null,billingModel:p.billingModel||null,
        subscriptionStatus:p.subscriptionStatus||null,trialEndsAt:p.trialEndsAt||null,
        currentPeriodEnd:p.currentPeriodEnd||null,cancelAtPeriodEnd:p.cancelAtPeriodEnd===true,
        entitled:entitlement.public,reason:entitlement.reason,source:'stored_plan'};
    });
}
