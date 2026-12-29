# LedgerLens

A single-analyst workbench for comparing Apple and Microsoft annual filings. Trace seven metrics across three fiscal years, triage unusual movements and save a decision with its evidence. Research and workflow demonstration only. No recommendations, external writes, generative model or macro feed.

![Comparison](desktop.png)

[Mobile layout](mobile.png) · [Decision history](brief.png) · [Test evidence](TESTS.txt)

## Run locally

Unzip, enter LedgerLens and run `python3 server.py` with Python 3.12. Open http://127.0.0.1:8040/ in a modern browser. The runtime uses only the Python standard library and local assets. Stop with Ctrl+C.

Every page load starts from real, normalized FY2023–25 SEC snapshots in AAPL.json and MSFT.json. These are static fixtures, independent of network access. Each includes the source URLs, HTTP status and UTC retrieval times from the execution host. A retrieval timestamp does not establish source freshness. The snapshot cutoff is intentional.

For current data set SEC_USER_AGENT in the server environment to your organization, app identifier and monitored email address. Replace the example before use.

```sh
export SEC_USER_AGENT='Your Organization LedgerLens/1.0 contact@example.org'
python3 server.py
```

Click **Refresh SEC**. The server retrieves recent submissions and company facts, then computes the latest three original 10-Ks available in both feeds or reports a failure. Reload restores the fixture. No API key is required. Follow [EDGAR API documentation](https://www.sec.gov/search-filings/edgar-application-programming-interfaces) and [fair access guidance](https://www.sec.gov/about/developer-resources).

## Data contract and controls

- GET /api/AAPL or /api/MSFT reads the fixture. Append ?refresh=1 for the server cache. Fixed CIKs and paths, checked against submissions identity, prevent arbitrary URL and ticker input. The source links in each metric show the two exact API requests and original filing documents.
- Select USD whole-dollar facts matching the accession, FY, form and report end. Require an inclusive 351–380 day window, one shared start, contiguous years and agreement across any matching revenue aliases. Reject missing or conflicting facts. No currency conversion, annualizing quarters, 10-K/A amendments or later comparative restatements. The annual periods end on different dates. This is a fiscal comparison without calendar alignment.
- Free cash flow equals operating cash flow less purchases of property, plant and equipment. This analytical convention excludes other investing flows. Operating margin equals operating income divided by positive revenue times 100. YoY uses absolute prior value as denominator. Zero baseline or absolute change ≥20% triggers review. Margin uses a 3 percentage point threshold. These are illustrative review rules. Full values feed comparisons and exports before display rounding.
- Server serializes pulls at least 550 ms apart per process, caps response reads at 30 MB and uses a 12 second socket timeout. Success is cached for one hour in memory. On failure, return the last good result as stale or the fixture with a warning, then back off for 60 seconds. The server logs HTTP access, source status, retrieval time and failure type to stderr. A stopped server leaves the last rendered view with a load warning. Restart clears cache. Check the status and reload before reviewing after a transport failure.
- Approval requires acknowledgment and a rationale. Refresh errors, mixed modes or different year labels disable approval. The local decision log is keyed by the full data snapshot including source times. Export audit JSON before refreshing. CSV contains 42 metric rows without free-text notes. JSON includes review events, source records and exceptions. Offline approvals apply only to the fixture.
- Use on a trusted workstation. Loopback binding, host checks, restricted asset routes and same-origin policy limit exposure. Keep the server private. Local storage can be edited or cleared and is specific to the browser origin. Use one tab at a time. There is no authentication, independent approver verification or tamper-proof history. Avoid sensitive notes. A shared deployment would require authenticated roles and persistent protected audit storage.

## Reproduce verification

Run `python3 -m unittest -v`. For the UI use Node 24, npm and Chromium. Run `npm ci` and then `npm run browser` with the unconfigured server running in another terminal. Set CHROME to the browser executable if different from /usr/bin/chromium. Repeat with a configured server and `LIVE=1 npm run browser`. Tests overwrite the three screenshot files with a fresh browser profile.

TESTS.txt records six passing tests including a simulated timeout (expected warning), conflicting values, incorrect currency and duration, invalid ticker and KPI reconstruction. Chromium exercised the root page at 1440 px, metric drill-down, approval validation and persistence, JSON and CSV downloads, 390 px layout, both refresh modes, separate decision histories and return for revision. The configured run logged four HTTP 200 responses. Separate GET checks returned HTTP 200 for [Apple FY25](https://www.sec.gov/Archives/edgar/data/320193/000032019325000079/aapl-20250927.htm) and [Microsoft FY25](https://www.sec.gov/Archives/edgar/data/789019/000095017025100235/msft-20250630.htm). Other archive documents, other browsers and real SEC outage behavior were not independently tested.

## 90-second demo

**0–20 seconds** — Open the comparison. “This is a reproducible FY2025 snapshot. Apple closes in September and Microsoft in June. Each column links directly to the original annual report.”

**20–40 seconds** — Select Capital expenditures. “Both companies crossed the 20% threshold. Apple increased spending by 34.6% and Microsoft by 45.1%. The flag asks for review. It doesn’t determine the cause.”

**40–60 seconds** — Select Free cash flow and open the source panel. “Apple reported $111.482 billion in operating cash flow. Subtract $12.715 billion of capital expenditures and we get $98.767 billion. Here are the exact periods, accession and retrieval times.”

**60–80 seconds** — Open the brief. “I can request a reconciliation of spending against the cash-flow notes, or approve after checking evidence.” Enter a rationale, confirm review, return for revision and download the audit JSON.

**80–90 seconds** — Export CSV and refresh. “The source status tells me whether this is a cached SEC result or a fallback. A different snapshot starts its own review history.”
