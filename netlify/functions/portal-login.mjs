import {resumeTransfer} from '../lib/member-email-change.mjs'
import {consumerKey} from '../lib/marketplace.mjs';
import {clientSiteStore} from '../lib/client-store.mjs';
import { login } from "@netlify/identity";
import { createAuthGateway } from "../lib/auth-gateway.mjs";
import { withHttpOnlyIdentityCookies } from "../lib/http-only-auth.mjs";
import { checkLoginBudget, issuePrimarySession } from "../lib/mfa-security.mjs";

export default async (req, context) => createAuthGateway("login", {
  login: (email, password, marketplace) => withHttpOnlyIdentityCookies(context, async () => {
    await checkLoginBudget(email);
    const user = await login(email, password);
    if(marketplace&&!await clientSiteStore().get(consumerKey(user.id),{type:'json'})){
      throw Object.assign(new Error('Registration required'),{code:'MARKETPLACE_REGISTRATION_REQUIRED'});
    }
    await resumeTransfer(user);
    await issuePrimarySession(user, context);
    return user;
  }),
})(req);
export const config = { rateLimit: { windowLimit: 10, windowSize: 60, aggregateBy: ["ip"] } };
