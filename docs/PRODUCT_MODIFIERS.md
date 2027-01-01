# Extras and choices (menu modifiers)

What a customer adds to or changes in one product: a required side, paid extras, "No onion".

## How it is stored

Extras live in the catalog row and every variant of a product shares them:

```json
{"modifiers":[{"id":"grp_a","nameEs":"Acompañante","nameEn":"Side","min":1,"max":1,"options":[{"id":"opt_a","nameEs":"Mofongo","nameEn":"Mofongo","price":3}]}]}
```

- `min` above zero makes the group required. `max` 0 means any number.
- An option with `active:false` is not offered or required, and past orders keep it.
- Limits: 10 groups per product, 20 options per group, 15 choices per line. Extras have no stock of their own. Services booked by appointment have none.
- `shared/modifiers.mjs` holds all the rules.

## Orders

A cart line sends only `{"id","quantity","modifiers":["opt_a"]}`. The server checks the choices, then names and prices them from the saved catalog. The same product with other extras is another line; its units add up for stock.

A saved line has the full `name` ("Steak (Mofongo, Cheese)") and `unitAmount` with extras, so receipts, kitchen, email, tracking and refunds need no special case. `baseName` and `modifiers` keep the parts; sales reports group by `baseName`.

## Where it shows

- Portal, Products and services: create, price, require, limit, hide, or copy from another product.
- Business page, POS and kiosk: the card opens the choices, one closed drop-down per group that shows what was chosen. Nothing is added while a required one is missing.
- Customer screen, kitchen, receipts, order tracking and payment pages: the choices follow the product name.
- ChatGPT: `wf_export_catalog` in JSON lists them and `record_pos_sale` accepts them. They are edited in the portal.

## Checks

`netlify/lib/product-modifiers.test.mjs`, `netlify/lib/commerce-concurrency.test.mjs` and `scripts/browser-product-modifiers-smoke.mjs`.
