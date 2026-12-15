export function manualSplit(payload, total) {
  if (payload.paymentMethod !== 'cash_ath') return {};
  const {cashCents, athCents} = payload;
  if (!Number.isSafeInteger(cashCents) || cashCents <= 0 ||
      !Number.isSafeInteger(athCents) || athCents <= 0 ||
      !Number.isSafeInteger(total) || athCents !== total - cashCents) {
    throw Object.assign(new Error('Revisa los importes de efectivo y ATH Móvil. / Check the cash and ATH Móvil amounts.'), {status: 400});
  }
  return {cashCents, athCents};
}

export function qrSplit(input, total) {
  if (input.splitMethod === undefined) return {};
  const {splitMethod, manualCents, stripeCents} = input;
  if (!['cash', 'manual_ath'].includes(splitMethod) ||
      !Number.isSafeInteger(total) || !Number.isSafeInteger(manualCents) || manualCents <= 0 ||
      !Number.isSafeInteger(stripeCents) || stripeCents < 50 || stripeCents !== total - manualCents) {
    throw Object.assign(new Error('Revisa el saldo QR / Check the QR balance.'), {status:400});
  }
  return {splitMethod, manualCents, stripeCents, paymentMethod: splitMethod + '_qr'};
}
