# Quotes

The business writes a price and shares a private link. The customer reads it, accepts or declines it, and pays it on the same page.

## In the portal

Payments → Quotes, for anyone with the payments permission. Each quote has a customer, one to 30 lines, an optional note and a last day for the price. A line is written by hand or taken from the catalog; its price can be changed in both cases. A written line says whether it is taxed; a catalog line follows its product.

Share it by WhatsApp, by copying the link, or by email from the connected business account. A quote is not edited after it is created, so the customer never accepts a price that changed. Duplicate it, change it, and cancel the old one.

An optional deposit, from 1 to 95 percent of the total, splits the quote in two payments. The balance can be paid as soon as the deposit is in; the business asks for it by WhatsApp or email when the work is ready.

**Record payment** writes down money received in cash, by ATH Móvil or by check. It also accepts a quote the customer agreed to in person, creates the order and the receipt, and closes a card page that was left open.

States: no answer yet, accepted, deposit paid, paid, declined, expired, cancelled, refunded.

## Rules

- `shared/quotes.mjs` validates quotes and adds the sales tax with the rules of every other sale. Totals are frozen when the quote is created.
- A quote is stored as a payment link with a `quote` field, in the `payment-links` collection. It uses the same private token, backup and `/pay/<slug>/<token>` page. The payment link list leaves quotes out, and the payment link actions refuse them.
- The link shows the customer's name. Their email and phone stay on the server.
- A quote accepted before its last day keeps its price afterwards.
- Accepting charges nothing. The business gets an email with the answer when its mailbox is connected.
- Each payment is made once, and the deposit and the balance always add up to the total and its sales tax. Opening the payment again returns to the same card or ATH Móvil payment. Another one starts only when the provider confirms that the first was closed unpaid. An ATH Móvil payment holds the quote for 30 minutes.
- Catalog products are reserved and taken from stock when there are enough. If there are not, the payment still goes through and the stock does not move, because the price was promised.
- With a deposit there are two orders and two receipts. The first lists the products without a price and takes them from stock; the second has only the balance.
- After the deposit, a quote is closed by refunding it in Orders, not by cancelling.
- A paid quote appears in orders, receipts and reports, and does not enter the kitchen queue.

## Lines without a catalog row

Payment links and quotes sell lines whose id starts with `plink-`. Inventory skips them. Before this rule, a payment link that was not tied to a product could not open ATH Móvil, and a card payment stayed in inventory review without a receipt.

## Not included

More than two payments, a fixed-amount deposit, discounts, signatures, attachments, reminders and ChatGPT actions.

## Checks

`netlify/lib/quotes.test.mjs` and `scripts/browser-quotes-smoke.mjs`.
