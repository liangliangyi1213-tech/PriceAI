# Controlled first-page search diagnostic (Phase 2J-7B-3B)

This change is preparation only. It does not authorize, start or schedule any
real request. No API route, Server Action, CLI entrypoint, environment loader,
production-page hook, database access or Storage access is provided.

## Architecture and trust boundary

The runner imports a deterministic local iPhone 16 Pro matching target, removing
all demo Catalog Offers. It uses the official existing Clients with its own
guarded fetch, not the production registry/live services. PDD calls search page 1
only (100 rows); Taobao calls its existing phone search page 1 only (20 rows).
No recommendation, recall, category, detail, retry or pagination code is called.

The existing parsers, Product Match, PDD selection, Taobao mapping/deduplication
and aggregate diagnostics are reused. The Taobao mapper is extracted unchanged
from the existing live service to avoid importing its environment-backed registry
into the runner. All consumer/persistence/evidence/fact policies stay unchanged.

The final application HTTP boundary allows only the two fixed official HTTPS
routers, POST, the respective exact search methods, page 1, fixed limits and the
fixed target query. Duplicate critical parameters are rejected. Each platform
has one reservation and the whole run has two, consumed synchronously BEFORE
forwarding. A failed attempt consumes its slot. Redirects use `error` so they
cannot silently add requests; cookies/Authorization/caller headers are not
forwarded. The body produced by the official Client is used only for the signed
official request and never logged or returned.

`httpRequestsSent` counts dispatches to the live fetch boundary, including attempts
that later fail DNS/TLS. It does NOT prove the remote platform received the request.
`fixtureRequests` counts injected offline transport calls instead; it never
contributes to the real HTTP counter. There are no packet-level/SDK-internal
network-delivery claims.

## Enablement and single-use permit

Real execution requires ALL of:

1. Separate explicit operator approval of the two-request, first-page-only scope
   and confirmation of current platform permissions/use rights/quotas/fees.
2. `liveEnabled` explicitly true on a trusted server-only runner.
3. A freshly issued `platform_response` permit with authorizationConfirmed true.
   Permits are opaque, in-memory, non-serializable and valid for 60 seconds before
   starting. Consumption is synchronous and shared across runner instances in the
   module. The permit cannot authorize another run or another data-source mode.
4. Lazy private credential configuration supplied by the operator in that
   future approved harness. This module never reads environment variables or
   loads `.env.local`. It does not accept caller-constructed clients or a custom
   live transport, so official Client requests use the guarded HTTP boundary.

The acknowledgement is an intentional server-code interlock, not an Auth system
or legal proof of platform rights. Do not expose permit creation/configuration
to a browser, public route, user input or consumer request. Trusted credential
providers must be synchronous configuration-only functions with no network I/O.

Offline mode requires an explicit offline permit AND fixtureFetch stub. Missing
stub or passing global fetch directly fails closed. Test hooks are trusted code:
never supply a wrapper around real network fetch as a fixture. There is no fallback
from fixture mode to live fetch, and real mode ignores the fixture transport.

## Timeout, failure and cached reports

Each platform independently has an 8-second deadline covering its response/body
parsing and selection. Timeout aborts its signal, closes that platform's HTTP
boundary and clears timers. A failed platform never retries or cancels the other.
Known HTTP 401/403 and 429 are classified from the existing safe error classes.
Ambiguous provider errors inside HTTP 200 remain unavailable: no guessing from
provider message text. Missing config is not_configured and sends zero requests.

Repeated/concurrent calls on the same runner return its aggregate-only cached
summary without new requests or re-reading credentials. This is a diagnostic
summary cache, NOT a new search or cached listing display. New-request counters
are zero; raw/parse/rejection counts are null on replay. Historical delivery counts
remain, explicitly marked cache hit. After 10 minutes, the runner returns run_closed;
a new run requires separate approval, a new runner and a new permit.

The report is always `first_page_only`. It contains source, per-platform stable
status, HTTP/fixture counts and safe aggregate funnel/page-eligibility counts.
There are no listings, names, IDs, URLs, signed bodies, provider messages, raw
envelopes or exceptions. The runner does not log output automatically. Its page
summary means eligibility for the one local target without consumer filters,
not production page coverage or browser impressions. No result is written to
Offer/price history, Score, AI, Compare or Catalog images.

## Offline validation and future operator steps

Run `npm.cmd test -- src/lib/search/controlled-search-diagnostic.test.ts`.
All fixtures and credentials in those tests are explicitly synthetic, and tests
exercise the production Clients/guards/parsers without contacting platforms.
Coverage includes disabled/forged/expired/reused permits, concurrent runs, request
budgets, forbidden methods/pages, redirect policy, missing config, HTTP failures,
response-body timeout, cancellation, replay/expiry and aggregate-only output.

Before any future real run: obtain user approval; privately verify both official
account permissions, application/promotion-slot linkage, allowed use and current
quota/fee status; prepare a trusted server-only harness with no public entrypoint;
run the offline suite; configure only approved private credential providers; issue
the short-lived permit after confirmation; run once; retain only the aggregate
report. Stop on timeout, rate limit, denied permission or network failure. Do not
reissue a permit or increase the budget without a new user authorization.

No such real harness invocation or live permit has been used in this phase.
