export type ClientAccount='free'|'active'|'ending'|'trial'|'trial_ended'|'past_due'|'canceled'|'pending'|'paused'|'none'
export type ClientPlan='free'|'basic'|'standard'|'premium'|'general'|'none'
type Row={status:string;billingModel:string;subscriptionStatus:string;tier?:string;trialEndsAt?:string;cancelAtPeriodEnd?:boolean;online?:boolean}
export function clientAccount(row:Row,now?:number):ClientAccount
export function trialDaysLeft(row:Row,now?:number):number|null
export function clientPlan(row:Row,now?:number):ClientPlan
export function clientPage(row:Row):string
export function clientNeedsAttention(row:Row,now?:number):boolean
