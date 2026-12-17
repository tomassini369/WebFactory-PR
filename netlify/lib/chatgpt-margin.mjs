// Costs are supplied for this preview only. Never put them in catalog patches.
export function previewMargins(prices, unitCosts) {
  const byId = new Map(prices.map(row => [row.itemId, row]));
  const seen = new Set();
  return unitCosts.map(({itemId, costCents}) => {
    const row = byId.get(itemId);
    if (!row || seen.has(itemId) || !Number.isSafeInteger(costCents) || costCents < 0 || costCents > 100000000) {
      throw Object.assign(new Error('Use one valid unit cost per selected item.'), {status:400});
    }
    seen.add(itemId);
    const at = price => {
      const revenue = Math.round(price * 100);
      const grossProfitCents = revenue - costCents;
      return {
        grossProfitCents,
        grossMarginPercent: revenue === 0 ? null : Math.round(grossProfitCents * 10000 / revenue) / 100,
      };
    };
    return {itemId, previous:at(row.previous), proposed:at(row.price)};
  });
}
