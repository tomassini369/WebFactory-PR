// Only fixed labels and numeric aggregates enter CSV. Never include review text or aliases.
export function reviewReport(published, args) {
  const rows = published.filter(r => (!args.rating || r.rating === args.rating) &&
    (!args.locationId || r.locationId === args.locationId) &&
    (args.answered === undefined || !!r.reply === args.answered) &&
    (args.resolved === undefined || !!r.resolved === args.resolved) &&
    (!args.from || r.date >= args.from) && (!args.until || r.date < args.until));
  const groups = [1,2,3,4,5].map(rating => {
    const matches = rows.filter(row => row.rating === rating);
    return {rating, count:matches.length, answered:matches.filter(row => row.reply).length,
      resolved:matches.filter(row => row.resolved).length};
  });
  const answered = rows.filter(row => row.reply).length;
  const resolved = rows.filter(row => row.resolved).length;
  const summary = {
    distribution: groups.map(({rating,count}) => ({rating,count})),
    resolved, answered, unanswered: rows.length - answered,
    average: rows.length ? rows.reduce((sum,row) => sum + row.rating,0) / rows.length : null,
  };
  if (args.summaryCsv) {
    const lines = [
      ['rating','count','answered','unanswered','resolved','unresolved'],
      ...groups.map(g => [g.rating,g.count,g.answered,g.count-g.answered,g.resolved,g.count-g.resolved]),
      ['total',rows.length,answered,summary.unanswered,resolved,rows.length-resolved],
    ];
    summary.summaryCsv = lines.map(line => line.join(',')).join('\r\n') + '\r\n';
  }
  return {rows, summary};
}
