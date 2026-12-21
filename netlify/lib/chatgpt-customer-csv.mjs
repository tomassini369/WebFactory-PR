// Only serialize fields already returned by the authorized CRM segment.
function cell(value) {
  let text = String(value ?? '').replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/gu, ' ');
  if (/^[\s\p{Cf}]*[=+\-@＝＋－＠]/u.test(text)) text = "'" + text;
  return '"' + text.replaceAll('"', '""') + '"';
}

export function customerPageCsv(customers) {
  const lines = ['customerId,name,lastActivityAt,orderCount,bookingCount'];
  for (const {customerId,name,lastActivityAt,orderCount,bookingCount} of customers) {
    lines.push([customerId,name,lastActivityAt,orderCount,bookingCount].map(cell).join(','));
  }
  return lines.join('\r\n') + '\r\n';
}
