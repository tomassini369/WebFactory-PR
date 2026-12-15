export const csvColumns = ['id','type','nameEn','nameEs','descriptionEn','descriptionEs','sku',
  'price','active','duration','bufferMinutes','requiresAppointment','lowStockThreshold','allowBackorder'];

function csvCell(value) {
  let text = String(value ?? '');
  // Quoting alone does not prevent spreadsheet formula interpretation.
  if (/^[\s\p{Cc}\p{Cf}]*[=+@\-＝＋＠－]/u.test(text)) text = "'" + text;
  return '"' + text.replaceAll('"','""') + '"';
}

export function catalogCsv(items, includeHeader) {
  const lines = includeHeader ? [csvColumns.join(',')] : [];
  for (const item of items) lines.push(csvColumns.map(key => csvCell(item[key])).join(','));
  return lines.length ? lines.join('\r\n') + '\r\n' : '';
}

export function catalogRows(site, {type,lowStockOnly}) {
  return (site.catalog || []).filter(row => (!type || type === row.type) &&
    (!lowStockOnly || (row.type === 'product' && row.trackInventory &&
      Number.isFinite(row.inventory) && row.inventory <= (row.lowStockThreshold ?? 0))));
}

export function catalogItem(row) {
  const item = {
    id:row.id, type:row.type, nameEn:row.nameEn ?? row.name,
    descriptionEn:row.descriptionEn ?? row.description, price:row.price, active:row.active !== false,
  };
  const specific = row.type === 'service'
    ? ['duration','bufferMinutes','requiresAppointment']
    : ['lowStockThreshold','allowBackorder'];
  for (const key of ['nameEs','descriptionEs','sku',...specific]) {
    if (row[key] !== undefined) item[key] = row[key];
  }
  return item;
}
