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
