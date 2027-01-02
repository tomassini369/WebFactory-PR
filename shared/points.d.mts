export type PointsRules={enabled:boolean;perDollar:number;rewardPoints:number;rewardCents:number;expiryMonths:0|3|6|12|24}
export type PointsSummary={customers:number;points:number;worthCents:number;usedCents:number}
export function pointsFor(rules:PointsRules|null|undefined,cents:number):number
export function pointsReward(rules:PointsRules|null|undefined,balance:number,subtotalCents:number):{points:number;cents:number}
export function pointsBalance(earned:Array<{at:string;points:number;expiresAt?:string}>,spent:Array<{at:string;points:number}>,now:number):number
export function pointsLeft(earned:Array<{at:string;points:number;expiresAt?:string}>,spent:Array<{at:string;points:number}>,now:number):{balance:number;expires:string}
