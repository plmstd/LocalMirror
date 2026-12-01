# Website crawler analytics

## Server-side crawler requests, 1 December 2026

The website forwards crawler-looking public-page GET requests to own Analytics'
`/api/v1/bots` from its server proxy. This is separate from consented browser
visits and never creates visitors, goals or revenue. The reporter forwards only
a reviewed pathname and bounded user-agent string. Queries, fragments, IPs,
cookies, private routes and resource IDs are excluded. Framework/prefetch and
ordinary browser requests are skipped.

`PALM_ANALYTICS_BOT_KEY` is a production-only server secret holding this site's
existing ingestion key. It must not use a `NEXT_PUBLIC_` prefix or be imported
into browser code. Rotate the site key and update this secret together. The
report is attached to the runtime's `waitUntil`, has a three-second timeout and
cannot reject page delivery. Failed reports are not retried or guessed.

Classification uses user-agent claims, not verified crawler identity. Only requests
that reach the reporter and reviewed route catalog are observed; no old crawler
history is backfilled. Counts have no automatic expiration.

Implementation and release evidence: [Analytics upstream acceptance](https://github.com/bennyqp/minilytics/blob/main/docs/qa/upstream-2026-12-01.md).

Reviewed route catalog: `website/src/lib/analyticsPaths.js`.
