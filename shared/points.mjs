/** Points for one purchase. `cents` is what the customer paid, without sales tax or tip. */
export const pointsFor=(rules,cents)=>rules?.enabled&&cents>0?Math.floor(cents*rules.perDollar/100):0

/** Most whole rewards this customer can use here. A reward never takes off more than the sale. */
export function pointsReward(rules,balance,subtotalCents) {
  if(!rules?.enabled)return {points:0,cents:0}
  const rewards=Math.max(0,Math.min(Math.floor(balance/rules.rewardPoints),Math.floor(subtotalCents/rules.rewardCents)))
  return {points:rewards*rules.rewardPoints,cents:rewards*rules.rewardCents}
}
/** Older points go first. Points spent and later taken back by a refund are owed by the next ones. */
export function pointsLeft(earned,spent,now) {
  const lots=earned.map(({at,points,expiresAt})=>({at:Date.parse(at),left:points,ends:expiresAt?Date.parse(expiresAt):Infinity})).filter(lot=>lot.left>0).sort((a,b)=>a.at-b.at)
  const take=(points,live)=>{for(const lot of lots)if(points>0&&live(lot)){const used=Math.min(points,lot.left);lot.left-=used;points-=used}return points}
  let owed=0
  for(const use of [...spent].sort((a,b)=>Date.parse(a.at)-Date.parse(b.at))) {
    const at=Date.parse(use.at);owed+=take(use.points,lot=>lot.at<=at&&lot.ends>at)
  }
  take(owed,lot=>lot.ends>now)
  const live=lots.filter(lot=>lot.left>0&&lot.ends>now),ends=Math.min(...live.map(lot=>lot.ends))
  return {balance:live.reduce((sum,lot)=>sum+lot.left,0),expires:Number.isFinite(ends)?new Date(ends).toISOString():''}
}
export const pointsBalance=(earned,spent,now)=>pointsLeft(earned,spent,now).balance
