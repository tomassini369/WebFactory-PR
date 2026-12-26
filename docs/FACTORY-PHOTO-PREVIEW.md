# Factory AI photo cutout preview

Use a Deploy Preview with Netlify AI Gateway enabled. Sign in on that preview host and open /builder in the same browser. OpenAI edits require a platform administrator or the authenticated owner of an active business membership. The local outline tool also works for guests. Both are restricted to previews. No public template is created by editing a photo.

1. Attach a PNG, JPEG or WebP up to 4 MiB and 25 megapixels. Ask to isolate a visible item. Claude sees up to five small previews. If the requested crop is unclear, name the object and its position.
2. In AI cutout, review the subject. Remove background sends one photo to OpenAI via the gateway. The server applies orientation and limits the longer edge to 2048 pixels. A paid request can finish even after cancellation. No automatic provider retries.
3. Compare the original with the transparent WebP. Reject missing edges, changed details or invented food. Adjust the subject and request another edit only if needed. Add the chosen result to chat and assign it to an existing destination. The source stays available for another cutout.
4. Verify worker status, time and credit usage in Netlify. A background 202 only acknowledges scheduling. Successful completion requires a transparent result visible in the browser. Provider availability, exact billing and quality require a live test.

The signed-in account and a per-edit browser key jointly scope the job. Encrypted input is replaced upon claim. The client requests deletion after completion or cancellation. Jobs expire for reads after ten minutes. Uncollected ciphertext can remain in the deploy store until deployment cleanup. No secrets, prompt text or image bytes are logged by the handlers.

Run npm test and npm run build. With the app served locally on port 5444 run node scripts/browser-factory-photo-smoke.mjs and repeat with QA_ENGINE=webkit. Fixtures simulate provider responses and make no chargeable requests. The UI detector reported 38 existing findings, none in the modified conversation or photo editor files.

## Original pixels and motion

Open the original-pixel tool to inspect the suggested contour. Points use the 0–1000 image coordinate system. Drag handles or use arrow keys, or redraw. The browser clips the source into a PNG. This does not invoke the image model. The vision turn can still incur Claude usage. A suggested contour is approximate. A generated image can alter details.

For Restaurant or Brisa Cocina, choose Try animated restaurant cover. Assign the tray, utensils and up to three dishes from the session images. The five sample images are optimized derivatives from the supplied Restaurant Landing Page ZIP. Its original entrance transforms and timings are scoped to this preview. The native storefront, cart and calls to action remain in place. No animation settings are persisted to a customer website. A reload clears this experiment.

Cost labels are estimates based on reported tokens and known standard prices, not invoices. Missing or incompatible reports have no estimate. They exclude hosting, storage and data transfer. Review Netlify billing for actual consumption.
