# Owner wages, costs and accounting

The Employees and Analytics pages include the same private accounting panel. General managers, cashiers and employees cannot read or write this ledger. Platform administrators retain their existing support authority. Google and email integrations are unchanged.

## Workflow

1. Save an employee in the existing team editor, then set their hourly USD rate and effective date.
2. Enter work date, regular hours, separately classified overtime hours and explicit overtime rate, agreed commission and tips payable. This version uses manual time entry, not a time clock or automatic statutory overtime rules.
3. Approve the work calculation. The rate and calculated gross amounts are immutable snapshots. Changing a rate does not recalculate earlier entries.
4. Record payments already made against approved work. Partial payments are supported; these records do not transfer money or calculate deductions, withholding, employer contributions or net payroll.
5. Record operating expenses, inventory purchases and material/inventory consumption with employee, catalog item, quantity and invoice reference when applicable. Cost entries do not mutate physical inventory; use the existing Inventory controls for stock movements. Receipt references are text, not uploaded attachments.
6. Existing booking employee IDs attribute revenue automatically; use Assign sale for other transactions or corrections. Unassigned revenue remains visible. An allocation is a whole-transaction attribution, not a split among multiple employees.
7. Filter dates and employee; export CSV from either panel. Existing Stripe and ATH accounting downloads remain available.

## Report meaning

- Work is grouped by work date, with approved gross accrual and linked payments through the selected end date. Payments in the selected period also appear in the audit section.
- Sales use the recorded payment timestamp (creation timestamp if absent), in the business timezone. Orders and bookings are deduplicated by transaction ID. Receipts are not counted again as sales.
- Tax and customer tips are excluded from estimated revenue. Legacy cumulative refund amounts are allocated proportionally to estimate net revenue; refunds remain grouped under the original payment date. This is explicitly not a period-accurate refund ledger or a tax return. Unpaid transactions and unassigned/refunded sales are flagged for review in the export.
- Estimated result subtracts approved wages and commissions, operations and consumption. Inventory purchases and employee tips are separate to avoid double subtraction.
- Inventory valuation is a current quantity snapshot at the latest recorded purchase cost on/before the end date, not historical stock or a definitive accounting valuation. Missing costs remain unknown rather than zero.
- CSV is UTF-8 with a BOM, quoted cells and formula-injection protection. It is a long-form report with section, record, date, employee, field, value and unit columns. Sections include summary, employee metrics, work, sales, expenses, audit, rate history and current inventory.

## Integrity and operations

`client-business-accounting` uses existing Identity/MFA and owner authorization on every request. Writes enforce same origin and use a conditional ETag write to the tenant-private `${siteId}/accounting/ledger.json` in the existing commerce store. Client IDs make successful retries idempotent. Concurrent stale writes fail with 409. Append-only void records preserve corrections; rates already referenced by work cannot be voided, and work with active payment records cannot be voided.

The ledger is never added to a public employee/site response. Existing full tenant commerce backups include its private key. Production uses the site store and previews use deploy stores, consistent with the current platform.

Limits: 5,000 ledger entries / 2 MiB, 10,000 source commerce records and a bounded read duration. Exceeding a limit fails explicitly; no partial report is represented as complete. Exports are non-transactional snapshots of current records. This release does not archive or purge financial history.

Validation: domain tests cover rates, approvals, partial payments, corrections, duplicate requests, dates, costs and refunds. HTTP boundary tests cover owner-only authorization, origin checks, tenant scope, pagination and conditional writes. The isolated design preview shows explicitly labeled sample wage metrics; preview writes remain disabled.

## Business results · December 30, 2026

`client-analytics` (GET, `analytics` capability, up to 366 days) reads the same full history as accounting and fails instead of returning a partial total. The rules live in `shared/business-analytics.mjs`:

- Net sales are payments less refunds, including taxes and tips, dated by payment in the business time zone. A refund lowers its original sale. Accounting's estimated revenue excludes taxes and tips, so both figures can differ.
- The comparison is the period of equal length just before. When the period includes today, its last day is compared up to the same time.
- Appointments are counted by appointment date. The amount not collected is the appointment price less what was kept. It is an estimate, not a debt.
- Customers are recognized by email, or phone without one, across the full history. Contact details are used on the server only and never returned.
- Split payments appear under each method with their share. Other currencies are left out and reported.
- Each figure opens the records behind it.

## Cash register · December 30, 2026

`client-cash-register` needs the `pos` capability and, for employees, collection permission and an assigned branch. The rules live in `shared/cash-register.mjs`:

- Each branch has one register at `${siteId}/cash-register/${locationId|main}.json`, changed with a conditional write. Closings are kept in `${siteId}/cash-closings/`. The latest one stays in the register and is archived before the next replaces it.
- Expected cash is the starting count, plus cash received during the shift and cash added, less withdrawals, expenses and refunds paid in cash. Closing reads the full payment history or fails.
- Whoever closes sees the expected cash and the difference. Customer names, card and ATH totals and earlier closings are only for the owner.
- In-person payments without a method, cash without a branch and cash taken while the register was closed are reported and never added.
- Requests carry an identifier, so a retry never counts twice. Movements are not edited; write the opposite movement.
- A cash expense written here does not create an accounting expense. Sales never depend on the register being open.

## Customers who have not returned

`client-returning-customers` is for the Owner only and needs the `customers` capability. Rules live in
`shared/returning-customers.mjs`:

- A visit is a paid order on its payment day, or an appointment whose time passed without being cancelled or marked
  as a no-show. Several on one day count once. Full refunds, unpaid orders and appointment balances are not visits.
- People with an appointment ahead, including one waiting for approval, are left out.
- People are matched by email, or by phone when there is no email. A sale with only a phone counts as a visit for
  everyone who gave that phone with an email. Sales without either are ignored.
- The periods are 30, 60, 90 and 180 days. The list returns up to 50 people: not contacted first, then by visits.
- The usual pace is the median gap between visits and needs at least three visits.
- Like the results screen, it reads the whole history or returns an error, never a partial list.

Marking a contact stores a one-way identifier and a date in `${siteId}/customer-contacts.json` with a conditional
write, for one year. WhatsApp, email and phone links open the Owner's own apps; the platform sends nothing. People
who left review emails are marked and get no email link.

## Restock

Products turn stock on in the catalog editor: "Llevar inventario", the quantity, the alert level and whether to keep
selling when it runs out. Before this, the portal had no control for it, so a typed quantity was never lowered by sales.

`client-restock` is read only, for the Owner, with the `catalog` capability and a Standard or Premium plan. Rules live
in `shared/restock-plan.mjs`:

- Pace is the units sold in the last 28 days, or since the first sale of a newer product, never fewer than 7 days.
  Fully refunded and unpaid orders are not demand. Days without stock are not corrected, so a product that was sold
  out can need more than suggested.
- Available stock leaves out units held by a checkout. The order covers 14, 30 or 60 days plus the alert level.
- Order cost uses the last recorded purchase of each product and is left blank without one.
- "Recibí mercancía" uses the audited `adjust_inventory` action. A retry keeps its identifier and never counts twice.
  It does not record an expense; purchases are still entered in accounting.
- The order is sent from the Owner's own apps. The platform sends nothing.

## Income against expenses

`client-money-flow` is read only, for the Owner, with the `analytics` capability. It returns six months ending in the
current one or in `end` (`YYYY-MM`). Rules live in `shared/money-flow.mjs`:

- Money in is payments less refunds by payment date, without tax or tips. Refunds lower the month of the sale, and tax
  and tips drop in proportion.
- Money out is operating expenses, goods bought and recorded payments to the team, by their date. Tips paid to the team
  are left out because they were never money in. Material used from the shelf is reported apart: it was already paid for.
- So "what is left" is a cash view. The estimated result in the accounting reports leaves out inventory purchases and
  uses approved work instead of payments, so both figures can differ.
- Expenses written in the cash register are offered, never added on their own. Adding one uses the identifier
  `cash-<movement>`, so it is written once and is not offered again after a correction.
- Expenses are written and corrected through the append-only ledger. Removing one keeps it in the history with a reason.
- The live portal writes expenses only here. The accounting panel below keeps comparisons, downloads and summaries;
  practice mode keeps its short form.

## Coupons

`client-coupons` stores one document per code (`<site>/coupons/<CODE>.json`) with its rules and uses.

- The Owner sets the discount (percent or amount), minimum purchase, first and last day (business time zone), total
  uses (1 to 2,000) and whether it is once per customer. Nobody else receives the list; the register checks one code.
- Employees may apply a coupon without discount permission, because the Owner already approved its rules.
- Cash, ATH, QR and Tap to Pay sales recalculate the discount on the server. `couponCents` is what the register showed;
  a different result is refused instead of charging another total. A coupon and a manual discount are never combined.
- Each sale holds one use with a conditional write before it is saved, so two registers cannot take the last one. The
  sale record settles it: paid uses stay, cancelled, expired or failed payments give it back. Refunds do not.
- Customer contacts are kept only as a hash.
- For appointments (`booking`), online or at the kiosk, the coupon counts on the full service price
  (`shared/booking-charge.mjs`). The deposit and the balance both come from the discounted price: $40 with 10% off is $36,
  a 25% deposit is $9 and $27 remains, plus sales tax. The booking keeps `couponCode` and `bookingDiscountCents`, its line
  already carries the lower price, and the balance payment takes no other coupon. Points do not apply to appointments.
- A refused booking coupon never takes the time slot. Cancelling an unpaid appointment, or leaving its payment, gives the
  use back; one with a payment keeps it.
- The Owner chooses where each coupon works (`places`: POS, online store, kiosk, appointments). Coupons created before that choice stay
  POS only.
- The kiosk checks the coupon before freezing its sale, so a refused one never needs staff. Each device gets ten code
  checks per minute.
- `storefront-coupon` is public and rate limited. It says whether the store has an online coupon ready and checks one
  code; it never lists codes. `create-client-checkout` recalculates and holds the use before Stripe, ATH or pay at business.
- Stripe takes no negative lines, so a discounted order goes as one line that names its products, plus sales tax.
- A customer who returns from an unpaid Stripe checkout in the same tab gets the use back when trying again. An
  abandoned ATH payment gives it back after seven days, when its checkout link stops working,
  and a Stripe checkout that never opened after one day.

## Points

Off by default. Each Owner decides in Marketing whether to turn points on, points per dollar, the reward and the expiry.
`client-points` stores the rules in `<site>/points-rules/current.json` and one ledger per customer in
`<site>/points/<customerId>.json`, with the customer id the customer list already uses.

- A confirmed payment earns once, by transaction ID, on what was paid for the items: no tax, tip or discount. It covers
  every channel that reaches `applyCustomerTransaction` and appointments marked as paid at the business. Without an email or phone nothing is earned.
- Purchases paid before points were turned on, or while they are off, never earn. Turning them off keeps the balances.
- Expiry is fixed when points are earned; a new reward value applies to every balance.
- Points are used in whole rewards that never exceed the sale. The POS finds them by email or phone.
- An email typed in the online store or kiosk does not prove who the buyer is. The customer asks for a six-digit code by
  email (`storefront-points`, or the `points` action of `client-kiosk`) before seeing or using a balance. A code lasts ten
  minutes, works once and stops after five wrong tries; one email gets at most five codes an hour, one per minute. Only
  hashes are stored, in `<site>/points-codes/<customerId>.json`. The answer never says whether an email has points, and
  emails without points receive nothing.
- A right code gives a 30-minute permission for that customer in that business, checked again when the sale is created. A
  signed-in customer with a confirmed email gets it in the online store without a code. Customers with only a phone use
  their points at the POS.
- The server recalculates the reward and holds the points before charging. A sale that ends unpaid returns them. Points,
  a coupon and a manual discount are never combined.
- A refund takes back its share of the points earned; a full refund also returns the points used.
- Employees who charge see only the balance of the customer in the sale.

## Sales by professional

Part of `client-analytics`, returned only to the Owner. Managers and employees receive the same report without it.

- Appointments and their balances count for the professional of the appointment. A shared team agenda is nobody.
- The register asks "¿Quién atendió?" and saves `employeeId` on the sale (cash, ATH, QR and Tap to Pay requests).
  Nobody is assumed for the Owner. Employees with both POS and collection permission may name anyone active in their
  branches and receive only those identifiers and names (`posTeam`). Others may only write their own sales. The server
  checks this on every sale.
- Older and online sales can be assigned with the existing `allocation` ledger entry, which goes before the saved
  professional. Whoever charged is offered when their login is linked to a professional, and never written alone.
- Amounts follow the results screen: payments less refunds, with taxes and tips. People plus "not assigned" always
  add up to net sales. The accounting downloads leave out taxes and tips, so those figures are lower.
- A stale ledger revision is read again and sent once more with the same identifier; the server repeats every check.

## Refunds made by hand

Card refunds are sent by Stripe. For cash and ATH Móvil, `record_refund` writes down money the Owner already gave back;
it never moves money.

- The refund is saved first with the request ID. Repeating the request finishes stock, receipt, points and register, and
  never counts twice. The most that can be recorded is what the business received outside Stripe.
- Cash is written as a refund in the open shift of that branch. With the register closed no shift changes, and the
  portal says so.
- `manualRefunds` keeps cash and ATH apart, so a split sale never lowers its card part for a cash refund.
- For ATH Móvil checkout payments the portal asks ATH for the refunded total and shows whether ATH confirms it. An
  unanswered check never blocks the record.
- A full refund returns the products to stock. An appointment keeps its place in the calendar until it is cancelled.
