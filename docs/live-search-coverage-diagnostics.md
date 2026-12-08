# Reference-search coverage diagnostics

## Scope and implementation

Phase 2J-7B-2 observes existing PDD and Taobao requests; it does not schedule,
repeat, paginate, or authorize any additional request. Matchers, SKU evidence,
fact policies and Catalog writes are unchanged. No diagnostic endpoint is added.

The implementation plan is test the response/selection/cache/failure boundary
first, instrument the existing adapter and services, then run the full regression
suite. The alternative of re-running searches in a diagnostic route was rejected:
it would add requests and could measure a different result set from the consumer.

`[live-coverage]` is one server-side aggregate report per Taobao Product search,
or one report per PDD query spanning its existing Catalog targets. There are no
queries, Product IDs, listing IDs, titles, URLs, timestamps, credentials, provider
messages or raw envelopes in this report. The optional `coverage` callback gets
the same snapshot. Observer failure cannot change offers or page availability.
The legacy PDD default diagnostic logger also drops provider free text/identifiers.

## Reading the report

- `source`: `platform_response` for the default platform dependency,
  `offline_fixture` only when explicitly selected by a controlled test, and
  `unverified` by default for injected clients/adapters. This is measurement
  attribution, not Offer provenance or authorization to use facts.
- `status`: existing `matched`, `no_match`, `timeout`, `unavailable`,
  `not_configured` outcomes. A successful request is not inferred from offers.
- `requests`: reference search/recommend calls attempted and resolved, plus
  failed/incomplete attempts on failure. Raw/parsed rows are summed over actual
  received responses (including repeats between pages), NOT API estimated total
  hits. These counters exclude separately gated recall/SKU diagnostic requests;
  `requestScope` makes that restriction explicit. No new calls enable those paths.
- A cache hit has zero requests and `null` raw/parse counts: it is not a new
  platform response. PDD reselects from cached goods and can measure selection;
  Taobao stores already selected offers, so its cache-hit upstream funnel is null.
  No cached response is assigned a new fetchedAt.
- `selection.inputPairs`: parsed selection-input rows × Catalog target count.
  Product matched, validation eligible, deduplicated and delivered are in this
  same pair scope. A row may be tested against multiple Products; do not interpret
  that as multiple API rows. Delivered counts include all expandable results,
  `referenceDelivered` counts variantId=null only, and `initiallyVisible` is the
  initial 3-card limit per Product/platform. This is the service-to-page boundary,
  not browser impression telemetry. A separate `live_search_page_coverage` report
  is emitted AFTER final search filtering, counting only the rows actually passed
  to the existing offer components. It reports delivered/reference/initial/expandable
  totals per platform, never Product IDs or the query. PDD matches for filtered-out
  Catalog rows are therefore not mistaken for page-visible coverage. Test-mode page
  execution is labeled offline_fixture. There is no browser tracking or UI change.
- `rejections`: stable exclusive reason codes mapped from existing outcomes.
  Taobao distinguishes category unsupported, accessory, brand, model, multi-model
  and other; its current model reason does not independently distinguish suffix.
  PDD exposes accessory/non-retail/part/model/suffix/query/missing-product-evidence
  plus invalid price/identity. It does NOT independently reject by brand/category.
  Unsupported counters are `null`, never fabricated zero. No second matcher runs.
- `parseObservations` are overlapping required-field failures, not exclusive
  rejects: never sum them. PDD invalid_price means missing/invalid ordinary price,
  matching the existing parser contract. Taobao malformed records are separate.
- `variantObservations` are existing overlapping diagnostic observations, not
  Product rejections. A title-only conflict/ambiguity never grants a Variant;
  retained Product references still have variantId=null.
- `missingOptional` describes missing fields in parsed/selection-input rows.
  PDD does not model a listing URL, so link is null. A missing image/shop/link
  does not itself count as a Product rejection; present but unsafe URLs can also
  be rejected later by the unchanged URL safety policy.
- `losses` gives parse and pool-limit differences in response-row units, and
  Product-match/validation/duplicate/delivery-cap differences in pair units.
  Compare magnitudes only within the same unit/scope; do not sum reports from
  network and cache hits as independent returned candidates. Rejected candidates
  are not proven false negatives. Offline labeled fixtures are needed to establish
  whether an otherwise valid listing was wrongly lost.

## Reproducible offline validation

Run `npm.cmd test -- src/lib/search/live-coverage-diagnostics.test.ts`.
The fixed synthetic fixture has 11 input rows per platform: 6 distinct phones,
1 repeated phone ID, 1 accessory, 1 Pro Max, 1 mixed-model title, 1 invalid price.
It deliberately has no optional image/shop/link facts. It is NOT production data.

| Stage | Taobao | PDD |
| --- | ---: | ---: |
| Reference requests | 1 | 1 |
| Actual response fixture rows | 11 | 11 |
| Parsed | 10 | 10 |
| Product matched / eligible | 7 / 7 | 7 / 7 |
| Independent delivered references | 6 | 6 |
| Initially visible / expandable remainder | 3 / 3 | 3 / 3 |
| Rejections | accessory 1, model 1, multi-model 1 | accessory 1, suffix 2 |
| Largest pair-stage reduction | Product match: 3 | Product match: 3 |
| Other reductions | parse 1 row, duplicate 1 pair | parse 1 row, duplicate 1 pair |

All references stay variantId=null. Tests additionally cover missing raw counters,
disabled/unavailable/timeout vs no-match, paging/recommendation counts, separate
Product reports, 20-item cap, cache hit/expiry, observer failure and secret-free
  payloads, plus final-page counts after Catalog filtering. Existing
  evidence/price/Score/AI tests remain the regression boundary.

## Controlled live validation (NOT performed)

Obtain separate user authorization before any real API invocation. Preconditions:
valid platform credentials configured privately by the operator, official search
permissions and permitted display use, network reachability, and logging limited
to aggregate reports. No database or Storage credentials are needed for a fixture
Catalog target. Do not print credentials, query envelopes or provider messages.

Propose one approved Catalog Product and one platform at a time, a fresh isolated
in-memory cache, default timeout, diagnostics/recall experiments OFF, and explicit
origin `platform_response`. Taobao: at most 1 material-search request. PDD normal
service: at most 5 search requests; if the FIRST search is empty it can use 1
recommend request instead of further paging (maximum total is still 5). Set the
approval budget accordingly or stop before running; do not change request limits
as part of diagnostics. No detail/SKU calls, retries, extra keyword sweeps or
database writes. A second cache-hit invocation should make 0 additional calls.

Capture only the aggregate reports in the controlled runner, confirm count units
and null counters, and compare against the existing strict gates. A timeout or
permission/network failure stops the validation; it does not authorize repeated
calls, relaxed matching, raw-response logging or Mock substitution. No temporary
diagnostic route or runner exists in this change.
