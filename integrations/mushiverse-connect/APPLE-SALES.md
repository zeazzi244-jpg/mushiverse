# Apple Sales and Trends download (read-only)

`node scripts/fetch-apple-sales-reports.mjs` requests only Apple's GET /v1/salesReports endpoint. It creates short-lived ES256 tokens using a dedicated **Sales and Reports** team API key. Do not reuse the signing or In-App Purchase keys. No purchase, release, refund, or wallet is changed. No runner, API key, or paid resource is provisioned by this script.

Prerequisites: Node.js 22+, Python 3, an existing App Store Connect team Sales and Reports API key, vendor number (Payments and Proceeds), and the MUSHIVERSE app SKU (App Information, not bundle ID). Provide secrets via an approved private environment; never paste the key into chat or commit it. The local key file must be private and outside the repository.

Environment variables:
- ASC_SALES_KEY_FILE (private key file path), ASC_SALES_KEY_ID, ASC_SALES_ISSUER_ID
- ASC_SALES_VENDOR_NUMBER, ASC_SALES_APP_SKU
- ASC_SALES_DAY, ASC_SALES_WEEK, ASC_SALES_MONTH (ISO YYYY-MM-DD, one or more report dates; request already available Apple reporting periods)

Run only from a trusted local or existing approved runner:
    umask 077
    node scripts/fetch-apple-sales-reports.mjs > /private/path/mv-sales.json

The existing parser filters our seven coin SKUs and app parent SKU; it preserves decimal strings, subtracts refund units, and separates currencies. Apple 404 or no matching rows produces null, not zero. An invalid file, mismatched period, permission error or parser alert fails the job with no data output. Weekly/monthly reports are independent, not summed with daily reports. Review the JSON before replacing the existing private MV_CONNECT_SALES setting; use a secure dashboard/secret mechanism rather than logs, artifacts, GitHub, or chat. The aggregate corresponds to actual Apple report dates, not JST current-day counts or financial payments. A scheduled upload is not enabled; first verify real Apple credentials, dates, prices and report availability, and confirm runner cost restrictions. A 404 may mean Apple has not generated that period or there were no eligible reports.

Tests: `node --test scripts/fetch-apple-sales-reports.test.mjs` (synthetic keys and reports only; no network).

Official Apple docs:
- https://developer.apple.com/documentation/appstoreconnectapi/get-v1-salesreports
- https://developer.apple.com/documentation/appstoreconnectapi/generating-tokens-for-api-requests
- https://developer.apple.com/help/app-store-connect/reference/reporting/sales-and-trends-reports-availability/
