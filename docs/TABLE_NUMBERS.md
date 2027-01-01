# Table numbers

A business with table service numbers its tables, and each order can say which one it is for.

## Settings

`site.settings.tables = {"enabled":true,"count":12}`, 1 to 200 tables, one count for every branch. It is off by default. `shared/tables.mjs` holds the rules.

## Orders

Every channel stores one whole number, `tableNumber`. The server checks it against the saved settings and answers 409 when that table does not exist.

- **Business page:** each table has a QR to `/sites/<slug>?mesa=5&sucursal=<branch>`. The page remembers the table for four hours in that tab. The checkout then shows a table selector and asks for no pickup, shipping or delivery. Visitors without the QR see no change.
- **POS:** a selector at the top of the current sale, cleared after each sale.
- **Kiosk:** an optional question on the payment step.
- **ChatGPT:** `record_pos_sale` accepts `tableNumber`, and the kitchen list returns it.

Payment rules do not change. The kitchen receives the order once it is paid, in any kind of business, because someone has to carry it to the table. Turning tables on also shows the kitchen section.

## Where it shows

Kitchen ticket, order details, staff portal, receipt (screen, PDF, email), order emails, order tracking and the customer's account.

## Printed codes

`client-table-codes` returns a Letter PDF with six cards per page. It needs the settings permission and, with several branches, the branch.

## Not included

Open tabs paid at the end, a floor map, table occupancy, named areas and a different count per branch.

## Checks

`netlify/lib/table-numbers.test.mjs`, `netlify/lib/commerce-concurrency.test.mjs` and `scripts/browser-table-number-smoke.mjs`.
