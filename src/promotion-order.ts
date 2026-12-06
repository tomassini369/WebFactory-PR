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
