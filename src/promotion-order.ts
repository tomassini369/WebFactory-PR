type Candidate = { id: string; sponsored?: boolean; slug?: string; category?: string; municipalities?: string[] }
type Interests = { likedPromotions?: string[]; savedPromotions?: string[] }

// Assign each post a ticket once per visit. Polling can update the post without
// moving it. A weighted random draw leaves room for unfamiliar businesses.
export function createPromotionOrder(random = Math.random, previousLead = '') {
  const tickets = new Map<string, number>()
  let firstDraw = true
  return function order<T extends Candidate>(posts: T[], profile?: Interests | null): T[] {
    const likes = new Set(profile?.likedPromotions)
    const saves = new Set(profile?.savedPromotions)
    const affinities = new Map<string, number>()
    function signals(post: Candidate) {
      return [
        ...(post.slug ? ['business:' + post.slug] : []),
        ...(post.category ? ['category:' + post.category] : []),
        ...new Set((post.municipalities || []).map(town => 'town:' + town)),
      ]
    }
    for (const post of posts) {
      const strength = (likes.has(post.id) ? 1 : 0) + (saves.has(post.id) ? 2 : 0)
      if (strength) for (const key of signals(post)) {
        affinities.set(key, Math.min(6, (affinities.get(key) || 0) + strength))
      }
    }
    for (const post of posts) {
      if (tickets.has(post.id)) continue
      const affinity = post.sponsored ? 0 : signals(post).reduce((sum, key) => sum + (affinities.get(key) || 0), 0)
      tickets.set(post.id, -Math.log(1 - random()) / (1 + Math.min(9, affinity)))
    }
    const ranked = [...posts].sort((a, b) => Number(!!b.sponsored) - Number(!!a.sponsored)
      || tickets.get(a.id)! - tickets.get(b.id)! || a.id.localeCompare(b.id))
    if (firstDraw && ranked.length) {
      firstDraw = false
      const [first, next] = ranked
      if (next && first.id === previousLead && !!first.sponsored === !!next.sponsored) {
        const ticket = tickets.get(first.id)!
        tickets.set(first.id, tickets.get(next.id)!)
        tickets.set(next.id, ticket)
        if (tickets.get(next.id) !== tickets.get(first.id)) {
          ranked[0] = next
          ranked[1] = first
        }
      }
    }
    return ranked
  }
}

/** Keep each advertiser's ranked order and interleave the eligible sponsored posts. */
export function alternateAdvertisers<T extends {id:string;slug?:string;advertiserKey?:string;sponsored?:boolean}>(posts:T[]):T[]{
 const groups=new Map<string,T[]>()
 for(const post of posts){
  if(!post.sponsored)continue
  const key=post.slug||post.advertiserKey||post.id
  const group=groups.get(key)
  if(group)group.push(post)
  else groups.set(key,[post])
 }
 const result:T[]=[]
 while(groups.size){
  for(const [key,group] of groups){
   result.push(group.shift()!)
   if(!group.length)groups.delete(key)
  }
 }
 return result.concat(posts.filter(post=>!post.sponsored))
}

/** The newest first, paid or not, from the businesses a person follows. */
export function followedPosts<T extends {id:string;slug?:string;published?:number}>(posts:T[],following:string[]):T[]{
 return posts.filter(post=>post.slug&&following.includes(post.slug)).sort((a,b)=>(b.published||0)-(a.published||0)||a.id.localeCompare(b.id))
}

/** Open a collection at the tapped card while keeping every eligible card reachable. */
export function startFeedAt<T>(entries:T[],selected:string|undefined,key:(entry:T)=>string):T[]{
 const index=selected?entries.findIndex(entry=>key(entry)===selected):-1
 return index>0?[...entries.slice(index),...entries.slice(0,index)]:entries
}
