# Product variants

One product sold in several sizes, colors or similar, each with its own price, stock, SKU, visibility and optional photo.

## How it is stored

Every variant is a normal catalog row with its own ID. Orders, reservations, refunds, POS, kiosk, restock and accounting keep working by item ID, with no special case. Rows of one product are tied by:

```json
{"id":"item_b","nameEs":"Camiseta · M / Negro","variant":{"of":"item_a","nameEs":"Camiseta","options":[{"name":"Talla","value":"M"},{"name":"Color","value":"Negro"}]}}
```

- `variant.of` is the ID of the original product. Its first variant keeps that ID, price, stock and SKU; new variants start with zero stock when the product tracks stock.
- The server rebuilds the complete name on every save, so receipts always name the exact variant.
- `shared/variants.mjs` holds all the rules. Screens where people choose group the rows with `catalogProducts`; everything else reads plain rows.

## Limits

100 products or services, 400 catalog rows, 50 variants per product and 3 options. Only products can have variants. Combinations cannot repeat and all variants of a product share the same options.

## Where it shows

- Portal, Products and services: create, rename, price, stock, SKU, photo and visibility.
- Business page: one card with "From" when prices differ; nothing is added until every option is chosen. `?item=` links open the exact variant, or its product if it was removed.
- POS and kiosk: one card that opens the choice.
- Marketplace: one entry with the lowest price; search also finds sizes and colors.
- Builder: names and descriptions apply to the whole product; prices and stock are changed in the portal.
- ChatGPT: each variant can be read and priced; renaming one renames the product.

## Checks

`netlify/lib/product-variants.test.mjs` and `scripts/browser-product-variants-smoke.mjs`.
