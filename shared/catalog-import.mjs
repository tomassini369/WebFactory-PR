import {z} from 'zod';
export const csvColumns = ['id','type','nameEn','nameEs','descriptionEn','descriptionEs','sku',
  'price','active','duration','bufferMinutes','requiresAppointment','lowStockThreshold','allowBackorder'];

export const timing = {
  duration: z.number().int().min(5).max(1440).optional(),
  bufferMinutes: z.number().int().min(0).max(240).optional(),
  requiresAppointment: z.boolean().optional(),
};
export const stock = {
  lowStockThreshold: z.number().int().min(0).max(1000000000).optional(),
  allowBackorder: z.boolean().optional(),
};
export const common = {
  id: z.string().regex(/^[a-zA-Z0-9_-]{1,120}$/),
  nameEn: z.string().trim().min(1).max(220),
  nameEs: z.string().trim().max(220).optional(),
  descriptionEn: z.string().trim().max(6000).optional(),
  descriptionEs: z.string().trim().max(6000).optional(),
  sku: z.string().trim().max(120).optional(),
  price: z.number().nonnegative().max(1000000).multipleOf(0.01),
  active: z.boolean().default(false),
};
const product = z.object({ ...common, type: z.literal('product'), ...stock }).strict();
const service = z.object({ ...common, type: z.literal('service'), ...timing }).strict();
export const revision = z.number().int().nonnegative();
const structuredImport = z.object({
  revision, items: z.array(z.discriminatedUnion('type', [product, service])).min(1).max(100),
}).strict();

function csvValue(key, value) {
  if (['active','requiresAppointment','allowBackorder'].includes(key))
    return value === 'true' ? true : value === 'false' ? false : value;
  if (key === 'price' && /^\d{1,7}(?:\.\d{1,2})?$/.test(value)) return Number(value);
  if (['duration','bufferMinutes','lowStockThreshold'].includes(key) && /^\d{1,10}$/.test(value))
    return Number(value);
  return value;
}

// Accept only the export layout. Never use untrusted headings as object keys.
function readCatalogCsv(source) {
  const text = source.replace(/^\uFEFF/, '');
  const cell = /(?:"((?:[^"]|"")*)"|([^",\r\n]*))(,|\r?\n|$)/y;
  const items = [];
  let header = true, fields = [], offset = 0;
  while (offset < text.length) {
    cell.lastIndex = offset;
    const match = cell.exec(text);
    if (!match || fields.length >= csvColumns.length) return null;
    offset = cell.lastIndex;
    fields.push(match[1] === undefined ? match[2] : match[1].replaceAll('""','"'));
    if (match[3] === ',') {
      if (offset === text.length) fields.push('');
      else continue;
    }
    if (fields.length !== csvColumns.length) return null;
    if (header) {
      if (fields.some((value,i) => value !== csvColumns[i])) return null;
      header = false;
    } else {
      if (items.length >= 100) return null;
      const row = {};
      fields.forEach((value,i) => {
        if (value !== '') row[csvColumns[i]] = csvValue(csvColumns[i], value);
      });
      items.push(row);
    }
    fields = [];
  }
  return items;
}

const csvImport = z.object({
  revision,
  csv: z.string().min(1).max(120000).describe('CSV with exact wf_export_catalog header. Use true/false, decimal point and empty cells for omitted fields.'),
}).strict().transform(({revision,csv},ctx) => {
  const items = readCatalogCsv(csv);
  if (!items) {
    ctx.addIssue({code:'custom', message:'Check CSV header, quoting, field count and 100-row limit.'});
    return z.NEVER;
  }
  return {revision,items};
}).pipe(structuredImport);

export const importFields = z.union([structuredImport, csvImport]);

