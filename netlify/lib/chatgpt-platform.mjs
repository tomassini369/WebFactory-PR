import { invitationPage } from './chatgpt-invitations.mjs';
import { z } from 'zod';
import { clientSiteStore, emailHash } from './client-store.mjs';
import { siteEntitlement } from './subscription-billing.mjs';
import { authorizeGrant } from './chatgpt-operations.mjs';
import { oauthError } from './chatgpt-oauth.mjs';

export function registerPlatform({tool,grant,user}) {
  if (!grant.platform) return;
  tool('wf_invitations','Platform admin. Inspect trial or complimentary invitations by state, exact email or SMTP result. expiringWithinDays selects pending invitations only. Follow nextOffset even on empty pages. SMTP accepted is not delivery. createdFrom inclusive and createdBefore exclusive are epoch milliseconds. summaryOnly returns counts per scan of up to 100 records without IDs, ignoring limit. Sum pages once. Complimentary does not identify pilot enrollment.',
    z.object({kind:z.enum(['trial','complimentary']),email:z.string().trim().email().max(320).optional(),
      status:z.enum(['pending','redeemed','expired','revoked','unknown']).optional(),
      smtp:z.enum(['accepted','rejected','unknown']).optional(),expiringWithinDays:z.number().int().min(1).max(30).optional(),
      summaryOnly:z.boolean().optional(),
      createdFrom:z.number().int().nonnegative().max(8640000000000000).optional(),
      createdBefore:z.number().int().nonnegative().max(8640000000000000).optional(),
      offset:z.number().int().nonnegative().default(0),limit:z.number().int().min(1).max(50).default(20)}).strict(),async args=>{
      await authorizeGrant(grant,user,'','platform',{platform:true});
      if(args.expiringWithinDays&&args.status&&args.status!=='pending')
        throw oauthError('Expiration window requires pending invitations.',400);
      if (args.createdFrom >= args.createdBefore) throw oauthError('Invalid creation interval.',400);
      return invitationPage(clientSiteStore(), {...args, recipient:args.email && emailHash(args.email)});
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
