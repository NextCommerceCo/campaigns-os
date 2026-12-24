# QA And Test Orders

For packet-based partial builds, QA honors the Assembly Report's recorded
`stages.prepare_build.declared_out_of_scope` declarations together with the
packet's skip mappings. Unbuilt declared pages emit `skipped` evidence with
reason `out_of_build_scope`; HTTP, browser and commercial checks do not request
those routes, and entry URLs come from the remaining pages. A materialized
stock page rejoins QA. Missing in-scope pages still fail normally. A raw skip
mapping without a recorded declaration does not suppress checks.

The public v0 QA runner is Node/npm-based and does not require access to a private runtime repo.

> **Commerce QA requires network; it cannot run in a no-outbound sandbox.** The SDK, product images, fonts, the Netlify preview, and the Playwright typed-card test order all need outbound network. A build environment without it can only validate markup/build/CSS — the commerce runtime and the typed-card test order (the Campaigns OS control) must be deferred to a deployed preview. Always run the QA runner against a `--base-url` preview/production origin (e.g. `npm run campaigns-os -- qa run --packet campaign-runtime.build.json --base-url https://deploy-preview-7--your-site.netlify.app/ --browser --test-order common`); never report commerce-runtime QA as passed from an offline build.

## Polish capture prerequisite

Packet QA consumes package-owned page-load evidence; it never creates that
evidence. Install the package browser, serve the current built output, and run
the producer before marking Polish complete, deploying, or starting QA:

```bash
npm run qa:install-browser
npm run campaigns-os -- polish capture \
  --packet campaign-runtime.build.json \
  --base-url <served-current-build-url>
```

The operator-provided URL must serve the current build. Its value is not a
cryptographic attestation of the served bytes. See
[Polish evidence](./polish-evidence.md#durable-page_load-field-map) for the
generated field map, completeness rules, and attachment race boundary.

## Local proof mode (`deploy.target: local-serve`)

Campaign development proves on localhost first and commits second; the PR
preview is the second check, not the first. Under `deploy.target: local-serve`
the toolkit runs that loop in a fixed order:

1. **Build in development.** The build stage runs page-kit in the development
   environment — `CPK_ENV=development npx campaign-build --json >
   .campaign-runtime/page-kit-build-summary.json` — into the target's normal
   `_site/`, and `campaigns-os record build --packet <packet>
   --build-environment development` records
   `stages.assembly.evidence.build_environment: "development"` on the Assembly
   Report. `next build` names the command as
   the `build_local_proof` action and in the build prompt; doctor warns
   (`local_proof.build_environment`) on a completed build that is not recorded
   as a development render. The starter templates gate every vendor loader on
   `{% unless environment == "development" %}`, several of those loaders are
   protocol-relative (`//host/...`), and over a plain-HTTP local serve they
   resolve to `http://host/...` and fail — which voids polish capture
   unwaivably. The SDK's `dl_*` events still fire in development, so browser
   QA and typed-card orders prove the same runtime. The development render
   goes into `_site/` rather than a sibling directory because polish capture,
   `qa run`, and every `built_output.*` doctor check root at
   `_site/<public_route_slug>/`; the production build never needs to coexist
   with it locally (the parity step renders it to a temp dir, and the deploy
   host renders it from the committed source).
2. **Serve and prove.** Serve `_site/` on localhost (the `next deploy` handoff
   names the directory and any root-route rewrite) and run `polish capture`
   against it. Once polish is recorded, `record deploy --packet <p> --base-url
   <url>` records the URL on `deploy.preview_url` and the deploy stage, bound
   to the build it probed (a `record build` of different output makes it owed
   again and keeps the old record in the deploy stage's history); then run `qa run --browser` and the typed-card order paths against
   it.
3. **Prove the pin on the production output.** Before committing, run

   ```bash
   npm run campaigns-os -- page-kit parity --packet campaign-runtime.build.json
   ```

   It renders the current source in development and in production through
   the target's own page-kit into temp directories (nothing is written under
   the target except the result on the Assembly Report) and asserts, per page,
   that the served `_site/` is byte-identical to the current development
   render, that the page set and route slugs agree across all three, and that
   the Campaign Cart loader pin, the loader's `data-campaign` (SDK 0.5) and
   the `next-api-key` meta are the same in the proven output and the
   production render (and match
   `_data/campaigns.json[<slug>].sdk_version` when it is readable). What
   "environment-gated" means is derived from the templates' rendered output —
   the difference between the development and production renders of the same
   source — never from a vendor list; the pass summary lists the gated line
   counts and loader hosts per page. The result lands on
   `stages.assembly.evidence.local_proof.production_parity`; doctor reports it
   as `local_proof.production_parity` (ready line on pass; an error naming the
   first non-gated difference — `sdk_pin_mismatch`, `sdk_pin_drift`,
   `loader_campaign_mismatch`, `api_key_meta_mismatch`,
   `sdk_loader_missing`, `proven_output_is_production`,
   `proven_output_stale`, a page-set kind — on fail; a warning while
   unrecorded or recorded for another build fingerprint). Exit 2 on fail, and
   on a pass that could not be recorded (`status: record_failed`), so the
   command never claims what doctor cannot read.
4. **Commit, then open the PR.** The preview deploy is the second check.

The toolkit never proposes editing a generated include (`analytics-head.html`,
`analytics-body.html`, or any `_includes/` file marked GENERATED) to make a
local capture pass. A polish capture over plain HTTP whose ledger shows a
failed cross-origin `http:` dependency is that signature exactly, and the
checkpoint's first required action becomes
`polish.hidden_eager_media.local_proof_rebuild`: rebuild in development and
recapture. A hosted target (`netlify`, `cloudflare-pages`, …) is unaffected:
its build stage renders production as before and `page-kit parity` refuses the
packet (`local_proof.parity.not_local_serve`).

### Missing evidence carried forward on previews

On a `local-serve` packet served from a loopback host (`localhost`,
`127.0.0.1`, `[::1]`, for both `deploy.preview_url` and `--base-url`), some
missing evidence is carried forward as a warning instead of blocking the
loop. The campaign must still prove its commerce there: store and campaign
binding, routes, SDK loading, prices and a typed-card order. Only these
checks are carried forward:

| Check | Local loopback preview | Hosted preview |
| --- | --- | --- |
| `polish.evidence_missing`, `polish.report_missing` | Carried when Polish was never recorded for a design route. | Blocked. |
| `polish.hidden_eager_media.capture_malformed` | Carried only when no page-load capture was recorded at all. | Blocked. |
| Template-residue severity | With `theme_gate.nothing_generatable`, residue findings warn. | Unchanged. |

A carried-forward gate has status `carried_forward`. Doctor reports it as a
warning starting "Carried forward on the local preview" or "Carried forward on the hosted preview"; `next` moves past
polish to deploy and QA; QA records it as a `warn` row, so the verdict is at
best `ready_with_exceptions`. The evidence is reported as missing, never as
passed. A `local-serve` packet served from any other host gets strict gates.

When every mapped page is template stock (`skip_reason`), Polish is not
applicable on any target. `polish capture` closes it with status `skipped`,
evidence `result: "excluded"`, `reason_code: "template_stock"` and the reason
that there is no design route to compare. `next` and `record deploy` move on;
QA does not report a missing-Polish warning. Run
`campaigns-os next --packet <packet>` for the next stage. A mapped design page
keeps the existing Polish requirements.

Progress snapshots record a carried-forward gate as `not_applicable`, because their
schema has no carried-forward state.

### Polish advisory for a page-only change

After launch, a change that touches only some pages' HTML and leaves checkout,
commerce markup, routes, scripts and the campaign's Page Kit config alone is a
page-only change ([what a change owes](campaigns-os-build-flow.md#what-a-change-owes)).
On any target, its stale Polish evidence (`polish.evidence_missing` after
`record build`, `polish.stale`, `polish.output_drift`, and the
`polish.hidden_eager_media.capture_stale` checkpoint) is carried forward with
the `page_only_change` policy. Doctor reports it as a warning starting
"Advisory for a page-only change"; `next` and `record deploy` move past Polish;
QA records it as a `skipped` row, so it does not hold the verdict to
`ready_with_exceptions`. A Polish recorded as blocked, incomplete or
self-certified stays blocking, and so does a stage a brief or spec change
requires.

## Resolve

Use resolve before a full run:

```bash
npm run campaigns-os -- qa resolve --packet campaign-runtime.build.json
```

Resolve reads the packet, loads the local CampaignSpec when available, derives deployed page URLs from the packet deploy URL or `--base-url`, probes the entry URLs it derived, and prints the funnel topology. It does not create a verdict.

Local-spec QA requires `--packet` and matching `local_spec_id` values in the
packet, CampaignSpec and Assembly Report, with a current report material hash.
A Map ID override is refused. See the [local-spec entry](build-packet.md#local-spec-entry)
for preparation and identity rules.

### Route reachability

A route set derived from the packet is not evidence that the deployment serves
it. Resolve therefore probes the entry URLs it just printed — one `HEAD` per
entry URL, retried as `GET` only when a host answers `405`/`501` about the
method — and its status reports what was verified rather than what was derived:

| Status | Meaning |
| --- | --- |
| `blocked` | A checkpoint gate blocks. The routes are not probed. |
| `routes_unresolved` | The routes were probed and at least one did not resolve. `ok: false`. |
| `ready_unprobed` | There were routes to probe and none produced a response. `ok: true`. |
| `ready_with_exceptions` | Checkpoint warnings, over routes that resolved. |
| `ready` | Clean, over routes that resolved. |

The ladder is ordered by how much of the deployment the run actually verified,
which is why `ready_unprobed` outranks `ready_with_exceptions`: a checkpoint
warning is a named exception an operator can read, while an unprobed route set
means the deployment half was never checked. Checkpoint warnings stay fully
visible in `checkpoint_gates[]` at every rung.

`routes_unresolved` names the first URL that failed and suppresses the
`qa run --browser --test-order common` suggestion, because that command cannot
succeed against a route set that does not resolve. The `route_probe` block
carries the per-URL results and one of `route_probe.all_resolved`,
`route_probe.routes_unresolved`, `route_probe.unreachable`,
`route_probe.disabled`, or `route_probe.no_routes`.

`route_probe.first_failure` is the first result that did not cleanly resolve,
**in the order the entry URLs were derived** — the order they are printed under
`Entry URLs:` — not the order the responses happened to land. It is populated on
every status where something failed, `route_probe.all_resolved` included: a pass
reached over some unreachable URLs is partial reachability, and both the reason
line and the printed per-URL rows say which URLs those were rather than leaving
an operator to infer it from `counts.unreachable`. It is `null` only when every
probed URL resolved, or when nothing was probed at all.

Resolve appends `campaign.public_route_slug` to the preview base for `base_url`
and page URLs, including when `campaign.route_root` is `/`. A subpath on
`--base-url` stays ahead of the slug. When
every derived route is dead, one extra probe of the host without that slug
separates the two causes and says which it found:
`route_probe.route_root_mismatch` (the host serves the campaign under a
different route root, so correct `campaign.public_route_slug` or declare
`campaign.route_root` in the packet) or `route_probe.host_also_dead` (the
preview itself is down).

**Offline and CI.** An HTTP response saying `404` is evidence about the
deployment; a transport error is evidence about this machine's network. Only
the first fails the probe. A run with no outbound network degrades to
`ready_unprobed` and stays usable — no flag required. `--no-probe` exists for
hermetic runs that must make no outbound request at all, and
`--probe-timeout-ms` (default `5000`) bounds each probe. Probing is capped at
25 entry URLs; anything past the cap is reported as `skipped` rather than
silently dropped.

An empty Entry URL list keeps its own pre-existing guidance — a dead preview or
a missing `--base-url` — and reports `route_probe.no_routes` without moving the
status.

### Packet-local checkpoint preflight

Packet QA reads one local packet, CampaignSpec, target `_data/campaigns.json`
entry, and Assembly Report snapshot. It evaluates four registered checkpoints
from those objects: `page_kit.store_profile`, `page_kit.sdk_version`,
`polish.hidden_eager_media`, and `built_output.upsell_selector_scope`. The same packet/spec snapshot supplies runtime
identity and topology, while the same Assembly Report supplies checkpoint
decisions, theme/polish state, package-owned page-load evidence, and QA waiver
history. QA does not re-read those artifacts after the gates. A packet without
a valid local spec cannot fetch around the missing evidence. Packet QA always
uses `packet.spec.local_path`; combining `--packet` with `--spec` is rejected
before either artifact is read.

Any non-waived checkpoint blocker finalizes a blocked local verdict before HTTP,
Playwright, analytics capture, or typed-card orders run. All checkpoint
assertions remain visible when gates disagree, so waiving or correcting one
never suppresses another. Store Profile and SDK use the `api-metadata` family;
the hidden eager-media assertion uses `polish_gate`.

A gate's `status` is the blocking axis only, not a cleanliness signal. A gate
can report `status: pass` and still carry non-blocking findings: when the target
`_data/campaigns.json` entry declares a governed Store Profile field the
CampaignSpec leaves empty, `page_kit.store_profile` passes with
`code: page_kit.store_profile.target_only` and names those fields in
`warning_fields[]`. `qa resolve` reads `warning_fields[]` (and an active
waiver), not `status`, when it chooses between `ready` and
`ready_with_exceptions`, and packet QA turns the same array into a WARN
assertion. So read a gate's `code` and `warning_fields[]` rather than treating
`pass` as clean.

A blocked gate downgrades a requested browser pass visibly. When `--browser` was
passed and a blocked checkpoint, polish, or theme gate finalized the run before
any page was rendered, the verdict carries
`browser: { requested: true, status: "skipped_gate_blocked", blocked_by: [<gate
codes>], reason }` and the run prints that reason once on stderr, naming the
gate and quoting that gate's own `required_actions` for what clears it (so a
stale-assembly polish blocker asks for a fresh Build, and a waive command
appears only where the gate is waivable). The gate decision and the exit code are unchanged (`4`, blocked);
only the silence is. The field is emitted for that case alone, so its absence
means the verdict makes no claim about a browser pass — read the
`browser-runtime` assertions and `tested_urls` to tell whether one ran. It is
not part of the committed sidecar's allowlist projection, and `--json` runs get
the stamp in the emitted verdict instead of the stderr line.

`qa resolve` remains a diagnostic command and always exits 0: it reports
`ok: false` and `status: blocked`, prints all four gates and their safe
repair/waiver projections, and suppresses the runtime
`qa run --browser --test-order common` suggestion until every checkpoint
blocker is clear. `routes_unresolved` behaves the same way — `ok: false`,
suggestion suppressed, exit 0.

The SDK gate reads the canonical `global_config.sdk_version` first and accepts
`runtime.sdk_version` as an alias. Pins must be released,
canonical `MAJOR.MINOR.PATCH` versions. Equal dual declarations are valid;
conflicting declarations, missing declarations, prereleases, empty values, and
non-string values are non-waivable blockers. Once both sides are valid, only an
exact expected/observed mismatch has a waiver lane.

The hidden eager-media gate reads only the recorded package capture; QA never
launches `campaigns-os polish capture` or another browser producer. Missing,
malformed, stale, integrity-invalid, route-mismatched, or incomplete page-load
evidence is nonwaivable and blocks before runtime. A complete finding for a
computed-hidden media element strictly over `1,048,576` bytes is waivable only
for its exact build, slug, route plan, fixed viewports, and finding state. A
packetless QA run has no packet-owned authority and reports this checkpoint as
not applicable.

A current exact checkpoint waiver remains attached to that gate's warning and
lets runtime QA proceed only when every other checkpoint is clear. The QA
disposition is `ready_with_exceptions`; waived is never clean. Doctor/`next` use
the checkpoint readiness term `ready_with_waivers`. Record a bounded decision
before QA with the relevant gate ID:

```bash
campaigns-os checkpoint waive \
  --packet campaign-runtime.build.json \
  --gate <page_kit.store_profile|page_kit.sdk_version|polish.hidden_eager_media|built_output.upsell_selector_scope|source_html.producer_provenance> \
  [--page <page_id>] \
  --reason "<why>" \
  --waived-by "<named human>" \
  --review-condition "<specific re-evaluation trigger>"
```

`--page` is required for `source_html.producer_provenance`, which is waived one
Figma-typed page at a time (see the
[Design Source Package](./design-source-package.md) hand-written HTML route),
and refused for the other gates.

Legacy source/theme/QA waiver commands and artifact lanes remain in place until
those gates are registered. Store Profile evidence includes only the governed
nine-field matrix plus status, normalized slug, relative target path,
fingerprint, and attribution. SDK evidence includes only strict expected and
observed versions, declaration source, status, subject, fingerprint, and the
same bounded attribution. Arbitrary target campaign configuration must not be
serialized into the verdict. Active waiver evidence is a fixed whitelist of
attribution/bound fields, and inactive waiver history is count-only; raw report
records and their unknown fields never enter resolve output or the verdict.

Use the printed `Entry URLs` for preview probes and proof notes. The campaign
root is only the URL-joining base; some funnels enter through a more specific
route such as `/shield/presell-running/`, and the root path may legitimately
404. Treat a root 404 as legitimate only when `qa resolve` prints at least one
Entry URL and the follow-up `qa run` records a passing `http:<page_id>` assertion
for that entry URL. If Entry URLs are empty, still point at a deleted preview, or
fail their own HTTP assertion, fix `--base-url` or the packet deploy URL before
continuing.

For an `is_entry` page with `page_url` empty, `/`, `/<slug>/`, or `<slug>`, `qa resolve` uses that page's
explicit Page Kit permalink first, then the campaign root when
`_site/<slug>/index.html` exists. If neither applies and Page Kit emitted the
entry at its recorded page-file route, the printed Entry URL uses that locally
emitted route. Doctor warns that the Map still points at the unserved root;
add a redirect from the root to the emitted route or set `permalink: /<slug>/`
on the entry page. A non-root permalink also gets the warning when root output
is absent; QA keeps that permalink as its Entry URL. A present root output
suppresses the warning. The default
probe checks the printed URL on the host. For either `campaign.route_root: "/"`
or the default route root, the file route is joined under `base_url` as
`/<slug>/<file-route>/` (after any preview subpath). The root output, when
present, uses `base_url` itself. The route-root declaration still determines
the public route named in doctor's unserved-root warning.

`--base-url` can be either the deploy host or the campaign root. If the Build Packet says `campaign.public_route_slug = "roadside-ready"`, both of these resolve pages under `/roadside-ready/`:

```bash
npm run campaigns-os -- qa resolve --packet campaign-runtime.build.json --base-url https://deploy-preview.example.netlify.app
npm run campaigns-os -- qa resolve --packet campaign-runtime.build.json --base-url https://deploy-preview.example.netlify.app/roadside-ready/
```

## Run

Install the package-owned Playwright browser once before Polish capture,
rendered QA, or test-order proof:

```bash
npm run qa:install-browser
```

This installs the Chromium binary used by `polish capture`, `--browser`, and
`--test-order`. It is part of the normal Campaigns OS proof path after `npm
install` or package updates. The QA flow must not depend on external browser
skills or local agent tooling.

`npm run smoke:polish-capture` is an optional real-browser package smoke after
that installation. It requires permission to bind a loopback HTTP listener and
is deliberately excluded from `npm run check` and CI.

```bash
npm run campaigns-os -- qa run \
  --packet campaign-runtime.build.json \
  --base-url https://preview.example.com/campaign/
```

The runner fetches deployed pages, checks route availability, verifies CampaignSpec `sdk_hints.meta_tags` (a key the Campaign Cart SDK does not read, `next-currency` or `next-predictive-address` from `src/sdk-meta-tags.mjs`, is a `warn` row at severity `warn` carrying the shared note, never `manual_review` and never a blocker, whether or not the tag rendered; doctor reports the same key as `sdk_hints.meta_tags.ignored_by_sdk`), writes a local verdict JSON under `<target-repo>/qa-output/<qa-storage-key>/<run-id>.json` (the packet's `assembly.target_repo`, else the packet's directory; `--output-dir` overrides it, and a packet-less run uses `qa-output/` under the current directory), and returns exit code `4` when the verdict is blocked. The storage key is the Map ID for saved-Map QA and `local-spec-<local_spec_id>` for local-spec packet QA. The target's managed ignore block lists `qa-output/`, because full verdicts carry live storefront URLs; the committed form is the `.campaign-runtime/qa-verdict.json` projection.

`qa run` defaults to the CampaignSpec's `campaign.currency` when `--currency`
is omitted and the spec value is a three-letter code. An explicit
`--currency <code>` overrides it. Both use the same entry URL, order-currency
and calculate-currency checks described below. The
entry page's `http:<page_id>` row records `evidence.currency` and, when the
currency was defaulted from the spec, `evidence.currency_defaulted_from_spec:
true`. A spec with no currency or a malformed currency value, or `qa run --site`
with no spec, leaves the run unpinned. Doctor's CampaignCurrencies rule reports
malformed spec values; only an explicit malformed `--currency` is refused here.
A run using legacy API test orders also stays unpinned without the
flag: the direct API request cannot carry a currency. Passing an explicit
`--currency` on that legacy path is still refused.

The run proves one currency at a time: the runner adds
`?currency=<CODE>` to each funnel's entry URL (the HTTP fetch, the browser load
and `entry_urls`) and to the first page load of each test-order path (the
checkout probe, or the entry page or checkout when that load comes first),
keeping any query or tracking params already there. Campaign Cart keeps the URL
currency for the rest of that tab's session, so the runner adds it to no other
load (upsell pages and the receipt reload in recovery go without it); a later
load of the entry URL still carries it, because that URL is tagged. The flag takes one code per run (the
shared parser keeps the last one if it is given twice). The code must be three
letters (upper-cased: `gbp` runs as `GBP`); anything else is refused before any
request. A campaign set up for three currencies takes three runs. `qa parity`
refuses `--currency`, and so does a run whose orders come from
`--legacy-api-test-order`, since a direct API order would be placed in the
default currency. The persisted verdict redacts every URL query, so the
currency is recorded as `evidence.currency` on the entry page's
`http:<page_id>` assertion; an entry URL that does not parse gets no currency,
and its row records `evidence.currency_not_applied` with the reason instead.

The run also checks that the currency took. Campaign Cart falls back to the
campaign's default currency when the requested one is not available, so a page
can load with `?currency=GBP` and still take a USD order:

- Each test order gets a `browser-order-currency:<path>` row comparing the
  created order's `currency` (read from the order API response) with the run
  currency. An order in any other currency fails as a blocker, and so does a
  verified order whose currency was not recorded. The row's evidence is
  `{ requested, order_currency }`.
- Automatic commercial parity (below) asks the calculate endpoint for expected
  totals in the run currency, in place of the Map's `campaign.currency`. When
  the endpoint answers in another currency, the campaign does not price in the
  run currency: a `commercial-currency:<RUN>:<ANSWERED>` row (family `pricing`)
  fails as a blocker, and the commercial report lists the
  `calculate_currency_mismatch` issue, so its status reads `incomplete`. The
  row's id names the answered code upper-cased, one row per answered currency,
  and it is written even when the verdict's assertion budget is used up.
- Commercial parity compares each money claim only in the currency it is
  printed in. A claim read from a page's source HTML, such as
  `data-next-display="bundle.main.price"` or a recurring price, holds the
  authored fallback text in the Map's `campaign.currency` (Campaign Cart
  replaces it at runtime), so in a run in another currency, or on a Map with
  no `campaign.currency`, it is not compared and counts as unresolved with
  reason `static_source_not_in_run_currency`. A price read from the rendered
  page is read in the currency its symbol or code names: a symbol several
  currencies share, such as `$`, is narrowed to the Map's `campaign.currency`
  and `campaign.available_currencies`, a price with no symbol or code is taken
  as `campaign.currency`, and a currency sign QA does not recognize names an
  unknown currency. Once the currency is known, a decimal comma is read
  ("68,99 €", "1.068,99 €"). A rendered price printed in the run currency is
  compared; one printed in any other currency, the Map's included, or in one
  QA cannot tell, is never compared as the run currency's and counts as
  unresolved with reason `claim_currency_not_run_currency`. So a funnel built
  for one of the campaign's listed currencies proves parity in a run in that
  currency, and stays `incomplete`, never mismatched, in a run in any other.
  The commercial report counts these claims under `unresolved_money_claims`
  (`price` and `recurring`, by reason), and one
  `commercial-parity:incomplete:<reason>` warn row per reason says what was
  not compared.

Either blocker makes the verdict `blocked` and the command exit `4`. When no
run currency is available (or the legacy API path leaves it unpinned), neither
currency-check row is written and expected totals use `campaign.currency`, as
before.

`--currency` sets the currency only. Test orders still ship to the address the
`--test-*` flags give, a US address by default (see
[Test customer and shipping address](#test-customer-and-shipping-address)). A
non-USD run currency, explicit or defaulted from the spec, on a run that places
orders with no `--test-country`,
prints a warning on stderr and the run goes ahead. Only the missing flag is
checked: a currency such as EUR covers many countries, so an explicit
`--test-country` is taken as meant. `qa run --site` takes `--currency` the same
way and tags the slug's entry page.

`--page <page_id>` (repeatable) checks only the named pages. It pays the QA a
page-only change owes: `doctor --ci` and `next` name the changed pages by
their route ids (`upsell1` for `upsell1/index.html`), and the CampaignSpec page
id is accepted too. It needs `--packet`, places no test orders (it refuses
`--test-order` and `--legacy-api-test-order` other than `off`, and
`--vendor-beacons`), and refuses before checking anything when the
output on disk is not the recorded build (run `record build` first), when the
change since the build QA reviewed touches commerce, when a changed page is
left out, when the QA it would extend did not complete (a blocked full run
owes a full run), or when QA's inputs (the brief's `qa_policy` and the
CampaignSpec) changed or cannot be confirmed current. Every other page gets a
`page-scope:<page_id>` row, `skipped` with `outside_page_scope`. The QA stage
it records carries `evidence.page_scope` (`pages`, `owed_pages`,
`base_build_fingerprint`) and keeps the `purchase_proof` of the full run it
extends. Its `evidence.qc_results` holds the rows for the scoped pages only,
so until the next full run the QC handoff coverage reports the earlier full
run's other QA checks (order paths and tracking among them) as not captured.
QA already recorded in full for the current build is re-run without `--page`.

### Automatic commercial parity

When the CampaignSpec has enabled pages with package rows, the same `qa run`
automatically plans calculate scenarios from the packet's raw CampaignSpec and
executes them through the existing proxy `POST /api/price-preview` contract.
The runner uses the established credential precedence: a direct packet
`campaign.campaigns_api_key`/`api_key`, then CampaignSpec key fields, then the
single trusted packet fallback `campaign.api_key_source = "env:CAMPAIGNS_API_KEY"`.
Other environment-variable names are rejected so an untrusted packet cannot
forward unrelated process credentials to an overridden proxy. The resolved value is supplied
only as the `X-Campaign-Key` request header and is never serialized into the verdict.
No private runtime import, commercial sidecar, duplicated price calculation, or
extra catalog flag is involved. Recurring package facts come from the authored
page rows carried into each portable descriptor.

The deployed source response is fetched once per distinct URL and shared by
the normal static checks and commercial extractor. Limits are deliberately
hard: 2 MiB per HTML response, 16 MiB of retained HTML across the run, 50,000 parsed elements, nesting depth 128, 500
claims per document, 256 claims across the run, 1 MiB per price-preview
response, 256 calculate scenarios, four concurrent proxy requests, and 20
seconds per request. A limit, missing key, malformed response,
or unavailable page records incomplete commercial evidence; it never invents
a mismatch. QA dispositions remain `ready`, `ready_with_exceptions`, or
`blocked` — `ready_with_waivers` is the doctor/`next` checkpoint-readiness term.

`commercial.status = "incomplete"` makes the verdict at least
`ready_with_exceptions`. It stays warn-only: it never makes a run `blocked` and
never changes the exit code. Each cause writes one warn row in family `pricing`,
`commercial-parity:incomplete:<code>`, for example
`commercial-parity:incomplete:missing_campaigns_api_key`. The row's `actual` says
what was not compared and how to fix it, so an agent reading only `exceptions[]`
sees the gap. The committed sidecar keeps the id, which names the cause. The report
repeats the causes as `commercial.incomplete_reasons`, and `qa run` prints them under
its commercial line. A cause an earlier one explains writes no second row, so a
missing key does not also report every page as unpriced.

Read the row for what to do, not the code: the set of codes is not a contract and
can change. Not every cause has a repair. A store coupon, two bound prices on one
page, a run in another currency and a funnel over the check's limits only say what
this run did not compare. A `commercial-currency:<RUN>:<ANSWERED>` blocker and a
`commercial_parity.recurring_claim_absent` warning are their own rows and add no
`commercial-parity:incomplete:` row.

Bound prices are read two ways, because the two bindings mean different things in
the source. `bundle.<id>.price` is compared as authored in the source HTML, against
the page's calculated total. `package.price` and `package.<ref>.price` are compared
as rendered, because what the source holds there is the template's placeholder (a
starter upsell ships `$9.99`). Under `qa run --browser`, QA reads each visible node
once the SDK has written it, which it knows by the `display-visible` class the SDK
adds, and compares it with calculate's `unit_price` for that package's row on the
page: one unit, after offers. So a page printing `package.price`, which is the list
price, beside a live offer gets a `price-claim-mismatch` warning. The package is the
id in the path, or else the nearest `data-next-package-id`, `data-next-package` or
`data-package-id`, which is how the SDK scopes it. The source is only read to learn
that these claims exist, so a run without `--browser` reports them as
`package_price_not_rendered`. `verdict.commercial.package_price_claims` counts them.
Under a `--currency` that is not the Map's they stay unresolved, like the source
prices above, because the browser pass does not load pages in the run currency.
Pages that bind prices through SDK 0.5 `data-next-query` (such as
`package.<ref>.price`, `cart.total`, or `data-next-format="currency"`) without
governed `data-next-display` price bindings on the page report incomplete
coverage (`commercial-parity:incomplete:sdk_05_query_price_not_compared`,
`coverage_complete: false`) rather than passing with zero prices compared.

Only contract-governed claims are compared, and only against `Exact` normalized
truth. Proven differences emit warn-severity `pricing` assertions named
`price-claim-mismatch`, `cadence-disclosure-mismatch`, or
`voucher-not-applied`. A voucher the CampaignSpec binds to an upsell or
downsell page that the page does not carry (no `data-next-bundle-vouchers`,
`data-next-bundles` bundle `vouchers` or `data-next-vouchers` naming it) is a
`voucher-not-on-page` finding naming the page and the code: an order placed
there will not get that offer. When a test order in the same run accepted
that upsell or downsell and its order line was charged a price other than the
CampaignSpec offer's calculated price for that package, the page's
`voucher-not-on-page` and `price-claim-mismatch` rows become `fail` blockers
naming the order and both prices, and the verdict is `blocked`. Without such an
order they stay warnings. On upsell and downsell pages all three
attributes are read as voucher claims; other pages read only
`data-next-bundle-vouchers`, as before. `data-next-bundle-vouchers` is read as
the SDK reads it: a JSON list when the value starts with `[`, otherwise
comma-separated codes (`data-next-bundle-vouchers="FIRE"`). Decorative claims are ignored, and ambiguous, stale,
unresolved, or malformed claims never read as a mismatch: they leave the proof
incomplete, as above. Each claim left uncompared is named in
`verdict.commercial.unresolved_claims` (first 50) with its page, kind, binding
(the `data-next-display` path that locates its node), package and quantity when
known, the text it showed, and a reason code; the `commercial_claims_unresolved`
and `package_price_*` rows keep their whole count, list the first ten in their
line, and carry in `evidence.claims` those among the verdict's first 50; a line
says how many it could not name. A `commercial_pages_unread` row names each page
with why it was not read (a fetch failure, a named malformed attribute, a size,
element, depth or claim limit, or no served page read for it), and `invalid_captures[].reason` carries the code. A page showing a voucher the normalized plan cannot price
(no calculated pair for its code, for example a live voucher on an upsell)
leaves that page's price claims unresolved: the plan's only Exact truth for
the page is then the list price, which a voucher-priced page is expected to
differ from. The verdict's top-level `commercial` section records
coverage, sanitized missing/unmatched/invalid capture evidence, proxy issues,
and findings; the same findings are serialized deterministically into the flat
`assertions` array consumed by existing QA tooling. A proven mismatch keeps the
verdict at `ready_with_exceptions` even when the flat assertion budget retains
the finding only under `verdict.commercial`.

Promo discount copy is checked too. Each page's source is read for "Save N%",
"N% off" and "N% discount" claims, the same reading doctor's
`template_contract.discount_claim_residue` uses, and each distinct percentage
above the largest percentage discount the CampaignSpec declares (offer and
voucher benefits, discount-percent fields) is a `discount-claim-above-offer`
finding. Its `pricing` row, `discount-claim-above-offer:<page>:<percent>`, has
status `fail` and severity `warn`: it names the claim, how often the page repeats
it and the maximum, and makes `commercial.status` a `mismatch`. A claim at or
below that maximum passes, and a CampaignSpec with no percentage discount checks
no claim.

### Committed verdict sidecar (`.campaign-runtime/qa-verdict.json`)

Packet-based `qa run` also writes a committed sidecar beside the Build Packet
at `.campaign-runtime/qa-verdict.json` — the artifact campaigns-agent's
readback consumes. It is written for every finalized disposition, blocked
included: the sidecar records what QA concluded, it is not a pass mark. A run
that dies before verdict finalization or fails local validation never touches
an existing sidecar. Packet-less runs (`--site`, raw map-id) have no packet
home and write no sidecar. For a project's second and later funnels the sidecar
is `.campaign-runtime/funnels/<route>/qa-verdict.json` beside that funnel's
packet, the runtime directory its `assembly.runtime_dir` names (see
[Several funnels in one project](build-packet.md#several-funnels-in-one-project));
`qa promote` and `qa publish` read and write the same file.

The sidecar is an allowlist **projection** of the full verdict, same schema
(`1.0`), stamped with its own `generated_at` at promotion time. Full verdicts
under `qa-output/` are gitignored because they carry live storefront URLs,
request evidence, and order references; the projection keeps identity,
disposition, per-assertion `id`/`family`/`page`/`status`/`severity`/
`blocked_by`, and trimmed exceptions, and empties every URL-bearing field. Do
not commit a full verdict, and do not hand-author the sidecar.

To backfill from an existing full verdict, name the exact source explicitly —
nothing is ever selected by mtime or "latest":

```bash
campaigns-os qa promote \
  --packet campaign-runtime.build.json \
  --verdict qa-output/<qa-storage-key>/<run-id>.json \
  --json
```

`qa promote` validates the source before writing, replaces the sidecar
atomically, refuses the destination sidecar as its own source, and leaves the
source verdict byte-identical.

### Verdict schema and trust semantics

The verdict shape is contracted as `campaigns-os-qa-verdict/v0`
([`schemas/campaigns-os-qa-verdict.v0.schema.json`](../schemas/campaigns-os-qa-verdict.v0.schema.json)),
with the committed sidecar projection's guarantees pinned separately in
[`schemas/campaigns-os-qa-verdict-sidecar.v0.schema.json`](../schemas/campaigns-os-qa-verdict-sidecar.v0.schema.json).
Both describe the same emitted `schema_version` literal `"1.0"` — one contract,
projected two ways, never a second lineage. The emitted literal predates the
slash-versioned naming convention and the portal receiver validates the same
literal, so changing it is a breaking shape change. Additions to v0 are
expected; consumers must tolerate unknown fields.

Two identity fields are easy to misread. `spec_hash` on the verdict is the
CampaignSpec **material** hash — the canonical semantic identity that ignores
formatting and the declared volatile metadata — and pairs with the Assembly
Report's `identity.spec_material_hash` and the Build Context's
`spec.material_hash`, not with the report's `identity.spec_hash`, which is the
raw-byte digest of the spec file (the two meanings are deliberate; see
[docs/migration-sidecar-bundle.md](./migration-sidecar-bundle.md)).
`campaign_ref_id` is copied from the CampaignSpec's `campaign.ref_id` and
identifies the configured platform campaign, not this build: two specs for one
platform campaign share it by design, and it is `null` when the spec carries
none. `campaign_slug` carries the Map ID for saved-Map verdicts. Local-spec
verdicts carry explicit `local_spec_id` and use
`campaign_slug: "local-spec-<local_spec_id>"`; both survive sidecar projection.
`public_route_slug` is the route, not a substitute for either stable identity.

**Trust is stamped by the receiver, never by this CLI.** The QA portal
receiver accepts verdict posts publicly (after shape/size/rate checks) and
classifies each submission at ingest: a post carrying the ingest credential is
stored with `trusted: true` / `trust_level: "shared_secret"` / a `verified_at`
instant; a post without it — an **anonymous submission** — is stored with
`trusted: false` / `trust_level: "anonymous"` / `verified_at: null`. Those
three fields therefore appear only on records read back from the receiver;
verdicts this runner writes locally never carry them.

`trusted: false` means exactly this: **the record is shape-valid but
unattributed — anyone on the internet could have submitted it.** Schema
validity is not trust; a forged verdict passes every shape check by design.
Consequently:

- **Every downstream consumer of verdict readback MUST filter on `trusted` or
  segregate untrusted records** (render them in a visibly separate, untrusted
  lane — never mixed into launch evidence, QA history, or agent readback as
  peers of verified runs).
- Campaigns OS itself enforces this at its own readback chokepoints:
  `qa promote` (and any sidecar projection) refuses a source verdict stamped
  `trusted: false` — an untrusted record can never be laundered into the
  committed `.campaign-runtime/qa-verdict.json` — and `run-record`'s automatic
  QA-verdict inference excludes untrusted records from the run's QA evidence.
  The test suite carries a forged, shape-valid, untrusted verdict as a
  negative control for both.

Endpoint authentication and attribution hardening are deliberately separate
work that lands with the receiver's connection contract. This section
documents the semantics of the stamps the receiver already applies.

Add `--browser --test-order common` for the normal proof pass: first-party
Playwright browser checks plus the default `common` typed-card orders
(described under "Test Orders" below). If the
browser binary is missing, the CLI will prompt you to run
`npm run qa:install-browser`:

```bash
npm run campaigns-os -- qa run \
  --packet campaign-runtime.build.json \
  --base-url https://preview.example.com/campaign/ \
  --browser \
  --test-order common
```

The browser pass renders each live page in Chromium, captures browser console
errors, page errors, and failed requests, verifies rendered upsell controls, and
inspects checkout payment field mounts. For checkout pages with a locked
template family, it also runs `browser-commerce-structure` against any
machine-checkable `agentContract.qaStructure` selectors in the commerce surface
catalog. If the family contract is silent, the assertion returns
`manual_review`, not `pass`; if declared required structure is missing, it
soft-fails with warning severity so the verdict becomes `ready_with_exceptions`.
The checkout wrapper and page composition are source-owned, so QA checks what
the checkout does rather than family class names. Family shell is a fixed list:
`.checkout-wrapper`, `.checkout-layout__left`, `.checkout-layout__right`,
`.checkout__layout`, `.checkout__column--left`, `.checkout__column--right` and
the family include's `[data-next-component="shipping-field-row"]` marker in
older catalog snapshots. The current address rule passes when the checkout
has either the SDK's `[data-next-address="shipping"]` block or an address
input bound one by one (`[data-next-checkout-field="address1"]`, or its SDK
0.5 spellings). It checks that one exists, not that it is visible, because a
progressive-reveal checkout hides its address inputs until a country is
chosen. Name and phone row markers do not satisfy it. On any checkout that is
not design-copied (below), when
family shell is all that is missing, the row is `warn` if the checkout also
passes three behaviour checks: a `<form data-next-checkout="form">` exists;
`email`, `fname`, `lname`, `country`, `address1`, `city`, `province` and
`postal` are each an input, select or textarea carrying that
`data-next-checkout-field` inside the form, not a `type="hidden"` input or a
disabled control (visibility is not required, so a field hidden until a country
is chosen still counts); and a cart-summary total
(`[data-next-display="cart.total"]` or
`[data-next-cart-summary] .order-totals__value--total`) is visible with text.
If any behaviour check fails, or no checkout form is found, the row stays
`fail`. Any other missing selector is always `fail`: the SDK selectors
(`[data-next-checkout="form"]` or the SDK 0.5 bare `form[data-next-checkout=""]`,
the address rule above, `[os-checkout-payment]`
or a submit button inside the SDK 0.5 `[data-next-checkout]` form,
`[data-next-cart-summary]` or the SDK 0.5 `[data-next-each="cart.lines"]`
list, `[data-next-bundle-slots-for]`) and any class the
list does not name, such as a hosted payment field class. `evidence.behaviour` records
the three checks and each `evidence.checks[]` entry carries `kind`
(`family_shell` or `sdk_wiring`).
On a design-copied checkout, one whose markup came from the campaign's own
design, missing family shell is information only. The row is `pass` with
severity `info` when the three behaviour checks and the SDK selectors pass, and
`actual` lists the shell the page does not have. A failed behaviour check or a
missing SDK selector is still `fail`, and `actual` names that first. QA reads a
checkout as design-copied when the build recorded
`commerce_shell_adoption=sdk_surfaces_preserved`
(`record build --adapter-decision`) and the packet maps the page to a source
file (`source_html.pages[].path`, no `skip_reason`). The mapping is not enough
alone, because a starter's own pages can be mapped the same way: until the
decision is recorded, the starter rules above apply.
The upsell and checkout bundle price checks count the SDK's
`[data-next-bundle-display*='price' i]` alongside the contract's price rows; a
hidden, zero-size or empty bundle-display node does not count. The SDK fills
those prices a moment after it reports ready, so both counts are re-read
until each is non-zero and steady, for up to the 5-second settle window (the
checkout's only when no cart-summary total shows, since a visible total already
passes); an upsell that shows no price still fails when the window ends. A checkout that
shows no price because QA opened it directly, with an empty SDK cart and no
package selection of its own, is `skipped` rather than failed:
`pricing.checkout_price_visible` records `cart_count` and
`checkout_selection_surface` and says so. That checkout's cart is filled on
an earlier page, for example by a landing link carrying `forcePackageId`, and
the test order enters it from there. A checkout with its own package
selection, or a filled cart, still fails when no price shows. If the cart
probe itself fails, the row stays failed and records `empty_cart_probe_error`.
The upsell row follows the same rule for a missing order. QA opens an upsell
URL without the `ref_id` a buyer always arrives with, and the SDK keeps an
upsell offer `next-hidden` until an order exists. When no price row is
visible, the opened URL has no `ref_id`, and every price row sits inside a
`next-hidden` container, `pricing.upsell_price_visible:<page>` is `skipped`,
records `next_hidden_price_rows` and says so. An upsell opened with a `ref_id`,
or with any price row hidden another way, still fails; an upsell that shows
its prices without an order is still checked. If that probe fails, the row
stays failed and records `orderless_probe_error`.
Promoted template families must also have
`contracts/template-brand-contract.<family>.v0.json`; QA emits a blocker if the
selected family is missing its brand/residue/pricing contract instead of
silently skipping starter-palette and pricing checks.
It is owned by this package through the `playwright` dependency; QA must not
rely on external browser skills or local agent tooling.

Payment-chrome residue (`template-residue:<page>:payment-chrome:<method>`) is
keyed on the contract's `default_residue.payment_chrome` selectors and asset
basenames for every method the CampaignSpec does not list. A visible selector is
residue. A referenced `.svg` asset is fetched as the page serves it and the raw
bytes are hashed against the shipped starter hash the shared-commerce contract
records (`payment_chrome.asset_sha256`, taken from the starter-templates commit
in `asset_pin.sha`): the shipped bytes are the untouched starter strip and count
as residue, listed first in the row and tagged inline
(`residue found: upsell-payment-logos.svg [starter], .payment-method__icon--paypal-logo`;
`evidence.starter_assets` carries the same basenames). Different bytes that no
longer name the method are an asset edited in place, reported as `manual_review`
(`edited in place: ... confirm the removal was intended, and remove or rename the
asset`) so no repair deletes an asset already dealt with. An asset that cannot
be read (a raster, a 404, a timed-out or oversized read) stays residue. Every
asset the contract lists must carry a hash — a missing or malformed entry fails
contract load naming the asset — so the markup test only decides for a contract
that carries no `asset_sha256` map at all; the shipped
`upsell-payment-logos.svg` draws its marks as bare path data and names no method
in its markup, which is why the bytes decide. That strip shows card brands and
PayPal, and the contract says so (`payment_chrome.asset_methods`): its shipped
bytes are residue for PayPal and never for Klarna, while a copy that was edited
or cannot be read is judged for both. A page that names a second file of that
name in another folder keeps the Klarna row, because QA reads only the first.

Fresh Build Packets record the proof contract in `qa.proof_policy`, and
Assembly Reports mirror it at `report.proof_policy`. The important fields are
`browser_qa_required`, `typed_card_depth`, `order_path_depth`,
`localhost_development_domain_allowed`,
`non_localhost_origin_allowlist_required`, and `operator_approval_state`.
Agents should update proof state in artifacts instead of renegotiating browser
QA or typed-card depth in chat.

Campaign Build Brief `qa_policy` is business expectation metadata, not a
direct runner gate. Normalized briefs mark it as
`documented_expectation`; the enforced proof contract remains
`qa.proof_policy` and `report.proof_policy`.

For SDK-owned runtime pages such as checkout, upsell, downsell, and receipt,
the browser pass also opens a separate instrumented view with `?debugger=true`
and verifies that the Campaign Cart debugger overlay and selector controls
mount. This debugger check is separate from the normal user-flow page load and
test-order path so shopper behavior is not altered by QA instrumentation.

Routing meta tags are evaluated in runtime-resolved form. If the spec carries `next-success-url: upsell/`, the deployed page should emit a campaign-root path such as `/roadside-ready/upsell/` so the SDK does not resolve the redirect from the site root.

A page in Campaign Cart SDK 0.5 markup can name its next page without the tag, and QA and doctor both accept that by one rule (`sdk05NextPage` in `src/sdk-markup.mjs`):

- `data-next-go` on the checkout form replaces `next-success-url`; on the `acceptUpsell` and `skipUpsell` buttons it replaces `next-upsell-accept-url` and `next-upsell-decline-url`. Every such button has to name the page.
- A `presell`, `landing`, `select` or `checkout_step` page that takes no order (no checkout form, or a `data-next-step` form with no express buttons) never needs `next-success-url`. It has to lead to the page the CampaignSpec names next, by the `data-next-go` of its step form or button, or by a link; when the CampaignSpec names none, the tag is still needed. That address may carry parameters. A link that is a `data-next-action`, holds one or sits in one does not count, because the SDK stops the click. The check finds that a right link exists, not that the page's main button uses it.
- When the CampaignSpec leads to another site, the page has to name that full address: the same path on the campaign's own site is a wrong page. A redirect that serves the page from another host (a bare domain sent to its `www`) does not make it another site.

The row then passes with a note that says what named the page. A page that names no next page, or another one, still fails, and so does a page without the tag that is pinned below 0.5.0. So does a `checkout_step` page whose checkout form lacks `data-next-step`: that form places the order. A page in 0.4.x markup, which the starter templates use, still needs the tag, also when an upgrade to SDK 0.5 kept its older selector or `add-to-cart` button. A tag that is on the page is judged as before.

Upsell accept/decline route checks accept rendered SDK controls as static evidence when there is no `<a href>`: `data-next-upsell-action="add"` for accept and `data-next-upsell-action="skip"` for decline. The browser walkthrough still needs to click the actual controls.

## Why a finding is there: the cause label

A run that surfaces eleven findings, none of them caused by the change under
test, reads on the report exactly like a run that broke eleven things. So every
finding carries a **cause class**, and the report leads with the tally.

| Class | Means |
|---|---|
| `caused_by_change` | This finding was not in the previous run for this campaign, or it was there with a different status. |
| `pre_existing` | The identical finding, with the identical status, was in the previous run. The change under test did not introduce it. |
| `test_environment` | The runner itself classified this as an environment outcome, not a campaign defect: the order-creation budget safety stop, or a `<leg>:runner` capture failure. |
| `upstream_drift` | An already-detected disagreement between the SDK version the CampaignSpec pins and the version the target carries (`page_kit.sdk_version`, `page_kit.sdk_version.repo_newer`, `page_kit.sdk_version.waived`, `page_kit.sdk_version.spec_conflict`). |
| `unknown` | No class could be assigned from recorded data. `cause_reason` says why. |

Two fields ride each finding: `cause` (one of the five) and `cause_reason` (a
short machine-readable reason). Both are additive and optional — verdicts and
doctor output emitted before this existed carry neither, and absence must never
be read as "nothing was caused by the change".

### The comparison rule

Compare each finding with its last recorded evaluation:

1. **Find the previous run.** The most recent Run Record under the Build
   Packet's `.campaign-runtime/run-records/` whose `identity.map_id` matches
   this saved Map, or whose `identity.local_spec_id` matches this local spec
   with no Map ID. Start with this record. Missing or unreadable QA evidence
   stays unknown; it is not a reason to skip to an older run.
2. **Read that run's findings.** For QA, through that Run Record's **last**
   `qa_verdict` artifact reference. A run session that needed repair and
   re-test carries one reference per attempt in session order, so the first is
   typically the blocked attempt that triggered the repair; comparing against
   it would report a defect that was fixed before that run closed, and
   reintroduced now, as pre-existing. The last reference is the verdict the
   run actually closed on. If that attempt skipped a finding, or omitted it
   during a page-scoped run, walk recorded QA attempts backwards, within that
   run and then earlier matching runs, to the last attempt that evaluated it.
   Each finding uses one attempt; findings can use different attempts. If no
   earlier evaluation can be read, its reason is `no_prior_evaluation`.
   A `qa run` outside any run session lands in no Run Record. When such a run
   starts, the verdict the QA stage last recorded is compared first if it
   completed after that record's last attempt: a QA run outside a session
   before it is the previous evaluation, so a row it did not carry is
   `caused_by_change`. The summary then reads `last_evaluation`.
   When that reference is `external:qa_verdict` — the record's spelling for a
   verdict written outside the packet directory, the ordinary case whenever
   `assembly.target_repo` is not the packet's own directory — the verdict is
   located by its recorded digest under the target repo's `qa-output/`. The
   committed `.campaign-runtime/qa-verdict.json` sidecar is not a stand-in:
   it is a projection, so its digest cannot match, and the record stores no
   verdict run id to tie it to the referenced attempt — comparing against a
   projection of some other attempt would report a reintroduced finding as
   pre-existing.
   For doctor, from the Run Record's `observations.doctor.error_codes` /
   `warning_codes`.
3. **Classify.** Environment and upstream drift are decided first, from the
   finding itself, and win outright — a Chromium capture failure that also
   happened last time is still not the campaign's fault. Everything else is
   compared by fingerprint against its last evaluation: same fingerprint and
   same status is `pre_existing`; absent from a full run, or present with a
   different status, is `caused_by_change`. A skipped row or one omitted from
   a page-scoped run uses the per-finding fallback above. Without an earlier
   evaluation, it is `unknown` with reason `no_prior_evaluation`.

The fingerprint is the identity the artifact already uses. For a QA assertion
that is `family | id | page` — the same identity the exceptions projection
carries, deliberately **without** the URL, so a campaign QA'd locally and then
against its published deploy is compared like for like. For a doctor issue it
is the `code`, because the code is what the Run Record stores; two distinct
violations sharing a code are one finding to this comparison.

### When the answer is `unknown`

`cause_reason` names the gap, and never guesses past it:

| `cause_reason` | What happened |
|---|---|
| `no_prior_run` | No Run Record for this campaign under the packet directory — including every packet-less run (`--site`, a raw map id), which has no Run Record home. |
| `prior_run_without_qa_verdict` | The previous Run Record carries no QA verdict artifact reference at all. |
| `prior_run_verdict_unreadable` | It references one by path, but the file is gone or unparseable. |
| `prior_run_verdict_unlocated` | It references one as `external:qa_verdict`, but no verdict matching that reference could be located under the target repo's `qa-output/` — nothing there hashes to the recorded digest, the reference carries no digest, or no target repo was known to search. |
| `prior_run_without_doctor_observations` | The previous Run Record carries no doctor observations. |
| `no_prior_evaluation` | The previous QA run did not evaluate this row (a page-scoped run, or a skipped row), and no earlier recorded QA verdict that did evaluate it could be read. When one can be read, the row is compared with that verdict instead of the previous run. |
| `page_not_in_change` | QA is owed for a page-only change to the build, and this finding, new or changed since its last evaluation, is on a page that change did not touch, so the change did not cause it. |

Only the first of those means "run again and it will improve". The others
say a previous Run Record **does** exist and its evidence is missing or
unreadable, which a second run will not fix on its own — so the report names
that record rather than telling you to wait for one.

The practical consequence: **the first run on a campaign labels everything
`unknown`.** There is nothing to compare against, and that is the honest
answer. The comparison starts working on the second run, once a Run Record
exists — so `campaigns-os run-record` is what makes the next run's labels
meaningful.

### Where the labels appear

- `qa run` — `cause` / `cause_reason` on every finding assertion and on every
  derived exception; `cause_summary` (`{schema_version, surface, total, counts,
  prior_run_id, prior_qa_attempt_run_id, comparison}`) on the verdict; a summary line plus a
  per-finding list on the human report. Passing assertions carry no cause: a
  pass has no cause to explain.
  `prior_run_id` is the previous **Run Record's** id on both surfaces, so the
  two agree on which run was compared; the QA summary also carries
  `prior_qa_attempt_run_id`, the attempt it compared first (that record's
  final attempt, or a later QA run outside any session), and its summary line
  says so.
- The committed QA verdict sidecar — both fields survive the projection, and
  so does `cause_summary`. They are a short enum and a reason code: no URL, no
  order reference, no capture body.
- Every doctor result — `cause` / `cause_reason` on every error and warning and
  a `cause_summary` on the output, applied where the doctor result is produced
  rather than in one command. Four producers persist
  `.campaign-runtime/doctor-output.json` (`doctor --write`, `next`, `start` /
  `build`, and the QA stage refresh), so the retained artifact keeps its labels
  whichever one wrote it last: running QA after doctor no longer strips them.
  Each of them stamps the sidecar `generated_by` with its own name (`doctor`,
  `next`, `start`, `build`, `qa run`), beside `generated_at`, so a retained
  sidecar always says which command wrote it — the way a stale stamp already
  names its command in `stale_marked_by`.
  The `doctor` human report adds the summary line and a cause tag after each
  issue line; the existing `[code] message` shape is unchanged.
  Non-packet doctor (`--built` / `--site`) has no Run Record home and is not
  annotated.

## Offer Application QA

When a checkout page declares `exit_intent.enabled`, QA should exercise the
accept path as a checkout runtime behavior:

- trigger or open the exit-intent surface in the rendered checkout
- accept the mapped offer
- verify the mapped code becomes active in cart state
- verify bundle selectors, totals, order summary, and discount rows reprice from
  SDK/API state
- verify any code-specific labels gated by `cart.hasCoupon("CODE")` render only
  after the code is active

When a checkout page declares `promo_code_input.enabled`, QA should enter the
mapped `offer_code` and verify the same active-code, repricing, discount row,
and conditional presentation evidence. Missing promo-code input is a blocker
when CampaignSpec, the source design, or the user explicitly declared it as part
of the build.

QA evidence redacts checkout request bodies and generated QA emails. Verdict artifacts
keep method, URL, response summaries, order refs, line-item summaries, and card last4,
but they should not contain full customer address/payment payloads.

Saved-Map QA runs **publish to the QA portal by default** — they appear in the Campaign Map
QA tab and the run picker, and the command prints the portal link. No flag needed.
Pass `--no-post-verdict` (or `--local-only`) for offline / dev / CI runs that should
stay local-only; publishing never fails the QA run if the portal is unreachable.

The default rides the telemetry consent seam: with consent off
(`CAMPAIGNS_OS_TELEMETRY=off` or `campaigns-os telemetry off`), a run whose spec
came from a **local file** (client projects, fixtures, local shakeouts) stays
local-only, and the output names the destination plus the opt-in
(`--post-verdict`, or `campaigns-os telemetry on`). Portal-managed campaigns —
spec resolved from the portal for the run — keep publish-by-default regardless
of consent: those verdicts are the QA tab's product surface, not telemetry.
Explicit flags always win in both directions for saved-Map QA.

A run whose base URL is a local address (`localhost` or any `*.localhost`
name, any `127.x.x.x` address, `0.0.0.0`, `[::1]` or an IPv4-mapped loopback,
from `--base-url` or the packet's `deploy.preview_url`) keeps its verdict local
by default, whatever the spec source. Those runs are checks on your own
machine, and people watching the Map's QA tab should not see them. The output
names the destination and how to publish: `qa publish` for the stored verdict,
or `--post-verdict` on the next run. `--post-verdict` publishes a local-address
run, and `publish_decision.reason` reads `loopback_base_url` when the default
kept it local.

A packet with `local_spec_id` always keeps its verdict and progress local.
`qa run` suppresses portal publication even with `--post-verdict`; the flag
does not turn a local ID into a Map destination. `qa publish` refuses such a
packet with `refusal.code: local_spec`, including under `--dry-run` or
`--republish`. Commerce reads, served-page probes and requested typed-card
orders still run; Run Telemetry follows its existing consent controls.

```bash
npm run campaigns-os -- qa run \
  --packet campaign-runtime.build.json \
  --base-url https://preview.example.com/campaign/
```

### Publish a stored verdict (`qa publish`)

For saved-Map packets, "run local, publish when clean" is one command, not a rerun. A run kept local
with `--no-post-verdict` writes the same full verdict under `qa-output/` and
the same committed sidecar as a publishing run; `qa publish` posts that stored
verdict to the QA portal through the rail `qa run` uses, without re-running
QA — and so without placing another typed-card order set (the case in #328
placed the whole set twice).

```bash
# 1. local first: the full run, kept off the portal
npm run campaigns-os -- qa run \
  --packet campaign-runtime.build.json \
  --base-url https://preview.example.com/campaign/ \
  --browser --test-order common --no-post-verdict

# 2. clean: publish the verdict that run wrote — no re-run, no orders
npm run campaigns-os -- qa publish --packet campaign-runtime.build.json
```

Which verdict goes out: `--verdict <path>` names a file and is honoured as
given. Without it, the committed `.campaign-runtime/qa-verdict.json` names the
run, and the full verdict that run wrote at
`<target-repo>/qa-output/<map-id>/<run-id>.json` is preferred (it carries the
evidence the portal shows); a run that wrote under `--output-dir <dir>` is
found by passing the same `--output-dir` to `qa publish`. When only the
projection is on disk, the projection is what is published and the output
says so (`source_kind: sidecar_projection`).

Before anything is sent, the command refuses — exit `2`, nothing posted, no
order placed — with a named `refusal.code`:

| `refusal.code` | What it means |
|---|---|
| `local_spec` | The packet has `local_spec_id` and no saved Map destination. Keep the verdict local; moving to a saved Map requires fresh preparation and evidence. |
| `spec_hash_mismatch` | The verdict's `spec_hash` is not the packet's current spec (`spec.local_path`, hashed the way every spec-identity check hashes it, so `sha256:` prefix and case do not matter). A verdict for a spec that has since changed is not evidence about the current one: re-run `qa run`, which publishes by default. The result carries both hashes. |
| `spec_hash_absent` | The verdict carries no `spec_hash`. Re-run `qa run`. |
| `already_published` | The run's Run Record records this verdict's `run_id` as published (by the run itself, or by an earlier `qa publish`). Pass `--republish` to post it again; the existing portal link is in the output either way. |
| `verdict_untrusted` | The verdict is stamped `trusted: false` (a receiver-classified anonymous submission); the same chokepoint `qa promote` holds. |
| `campaign_mismatch` | The verdict's `campaign_slug` is neither the packet's map id nor its public route slug. |
| `verdict_missing` / `verdict_unreadable` / `verdict_invalid` | No stored verdict, unreadable JSON, or one that fails local validation. |
| `order_flags_refused` | `--test-order`, `--browser`, `--max-order-creations` or another order-run flag was given. `qa publish` never places orders, and it says so rather than silently ignoring the flag. |

The post is classified by what the portal answered, exactly as a Run Record
remit is: a parsed 2xx is `stored`, a 409 is `already_stored` (an ok — the
portal already holds the run id), a 2xx with a non-JSON body is
`ok_unparsed_ack`; any other non-2xx is `refused` and no answer is
`transport_error`, both exit `1` with the local verdict untouched. Exit `0`
prints the portal link.

The outcome lands on the run's Run Record as the `qa_verdict_publish` block —
`verdict_run_id`, `publisher` (`qa run` or `qa publish`), `state`
(`skipped` / `ok` / `failed`), `result` in the remit vocabulary, `base_kind`,
`published_at`, and the nullable publish decision `reason` — on the record whose `qa_verdict` artifact references the
verdict under the packet's campaign. `qa run` records its own publish (or
its `--no-post-verdict` skip) the same way when the run session closes, which
is what `already_published` reads. A stored `ok` is never downgraded: a
`--republish` whose send fails leaves the block as written and reports the
failure on the command's envelope only. When no record references the
verdict, the publish still happens and the output says the outcome is
unrecorded. Nothing under `--json` or in the text output names an order: the
result carries `orders_placed: 0` by construction.

## What a published anonymous record is

A published verdict and a remitted Run Record are durable, but they are not
attributed. The public runner carries no ingest credential, so the receiver
stamps what it gets as `trusted: false` / `trust_level: "anonymous"` /
`verified_at: null`, and a remitted Run Record lands in tenant scope without
naming who produced it. Read the stamps before you rely on the record.

**An anonymous published record is an unverified submitted claim.** It records
what the submitter reported — not that a run happened, and not that the
artifacts in it reflect real observations. The receiver accepts posts publicly
after shape, size, and rate checks; it does not execute anything, witness
anything, or verify anything it is told. Its contents — the step ladder and its
per-step statuses, the assertions and their severities, order refs and
line-item summaries, console and request evidence, timestamps — are claims in
the submission, and they are exactly as good as the submitter.

Nothing in such a record establishes even that it was produced by the toolkit.
Anyone on the internet can post a shape-valid verdict, and a fabricated one
passes every check the schema makes; `src/qa-verdict-schema.test.mjs` carries a
forged, shape-valid, untrusted verdict as a standing negative control precisely
to keep that fact from being forgotten.

**So: any launch decision needs independent execution evidence.** The
attributed local artifacts of the run itself — the emitted verdict in the
operator's own checkout, the committed `.campaign-runtime/qa-verdict.json`, the
local Run Record, CI or session logs — are what establish that a run happened
and what it saw. A published anonymous record points at those; it does not
substitute for them, and it is not verified launch evidence by the portal's
standard. Do not present one as such — not in a handoff, not in a launch
readiness claim, not to a merchant. Campaigns OS holds the same line at its own
readback chokepoints: `qa promote` refuses an untrusted source verdict, and
`run-record`'s QA-verdict inference excludes untrusted records.

Attributed publishing — an ingest credential a named operator's runner can
carry, so the receiver can stamp `trusted: true` — is tracked as
campaigns-os#329 and is not available today.

## Cart-state verification: do not trust `cartLines`

When QA needs to confirm the cart actually holds the expected items, **do not read
`next.getCartData().cartLines`**. Before SDK 0.4.37 that field is always an empty
array regardless of cart contents — `getCartData()` returns `cartStore.enrichedItems`,
which is initialized `[]` and never populated; the real line items live in the
store's `items` / `summary.lines`. See
[NextCommerceCo/campaign-cart#36](https://github.com/NextCommerceCo/campaign-cart/issues/36).
Verified live on deployed checkouts (SDK 0.4.18 and 0.4.24): a correctly committed
bundle shows populated internal `items` while `cartLines` stays `[]`. An assertion
like `cartLines.length > 0` therefore **calls a filled cart empty** there.

Use the signals this runner already relies on instead:

- **Committed cart (truth):** the typed-card test-order order read-back — the
  persisted order's receipt line items (`/api/v1/orders` response). This is the
  proof path the test-order flow uses. For an in-page check, read the
  `cart:updated` event payload (`items` / `summary.lines`).
- **In-flight selection (pre-commit):** rendered DOM evidence —
  `[data-next-bundle-card]` or SDK 0.5 `[data-next-option]` selected state and
  visible prices (`data-next-display` or `data-next-query`) — or the bundle
  selector's `_getSelectedBundleItems()`. Subtotal/totals reflect the previewed
  selection and are not proof that a line committed.

This is enforced by `scripts/check-cart-readiness-contract.mjs` (part of
`npm run check`), which fails if QA source reaches for `cartLines`. One read is
allowed there: `--select-package` looks for a pick that waits for a button of its
own, and takes an empty list for "cannot be read" while the cart holds something.
Relax or retire the guard once no campaign runs an SDK before 0.4.37.

## Analytics correctness (inventory, then receipt Purchase)

Analytics correctness has two deliberately separate evidence phases in one QA
run:

1. The inventory visit inventories declared providers, containers, pixels,
   and other observable tags on one page: the campaign root, or a built entry
   when the root cannot be captured (see
   [Which page the inventory captures](#which-page-the-inventory-captures)).
   It does not prove or disprove Purchase, even if a stray Purchase-shaped
   event appears there.
2. The existing canonical typed-card order run supplies Purchase evidence. For
   each planned order, the topology classifier must recognize the final URL as
   that plan's receipt, then the runner waits the full `--analytics-settle`
   window (default `5000` ms) within the order deadline and assesses the events
   and tag fires emitted across every document the path loaded, checkout
   through receipt. It does not replay the browser path or place a second
   order.

The receipt is the qualification point, not the measurement point. The SDK
raises `dl_purchase`, and the outbound Purchase it drives, on the **first page
opened with `?ref_id=`** that fetches the order back — the upsell page on a
funnel that has one, the receipt only when nothing sits between checkout and
receipt — and then remembers the transaction id so the receipt does not report
it again (#392). So a receipt-qualified order passes when Purchase reached the
dataLayer, an outbound Meta Purchase, or an outbound GA4 Purchase on **any**
page of its post-checkout journey; a receipt-only rule is a structural false
negative on every funnel with an offer page. Every planned receipt-qualified
order must emit an effective Purchase for a pass. Each `evidence.receipts[]`
entry records `scope` (`journey`; `receipt` when only the receipt document
was captured; `null` on an unmeasured entry, where `signals`, `receipt_signals`
and `fired_on` are null too), the judged `signals`, the receipt document's own
`receipt_signals` (journey scope only — a receipt-scoped judgement has no
second reading, so it is `null` there), and `fired_on` (`receipt` or
`earlier-page`, `null` when nothing fired), so a reader can tell which
document fired without the raw capture. Migration parity reads
the same journey capture through its own leg.

- A missing attempt or topology-unrecognized final page is
  `MANUAL_REVIEW`/`WARN`.
- A recognized receipt with no effective Purchase is `FAIL`/`BLOCKER`.
- A capture, unreadable-page, or settle-deadline error on a recognized receipt
  is an explicit, non-waivable `FAIL`/`BLOCKER`; it is never normalized to a
  zero-signal capture.
- The `analytics-correctness:purchase-fires` waiver applies only to a genuine
  recognized-receipt/no-signal failure. It is inert for passes, manual-review
  paths, and capture/settle errors.
- Analytics-off and legacy API-only order paths emit no receipt Purchase proof.

`purchase-fires` answers "did a Purchase reach a provider" and needs a declared
analytics block to gate. The SDK's own data layer is a separate, always-on
reading taken on the same order — see [Purchase data layer](#purchase-data-layer-dl_purchase)
under Test Orders.

### Which page the inventory captures

The inventory starts at the campaign root composed from the campaign identity
(`public_route_slug` plus `route_root`). A partial build (a topology with a
partial build scope, or pages excluded from the build) may have no page there:
the root is then whatever the host answers, such as a directory index or a
generic fallback. So the root is visited only when it is in scope. On a full
build it always is; on a partial build it is in scope only when a built,
in-scope topology page is served at the root. When the root is out of scope,
answers non-2xx, or fails to load (a timeout, a refused connection), the leg
tries each funnel's built entry in turn: the first in-scope page on a partial
build (the same entry the partial-scope planner selects), otherwise the first
entry-like page. It captures the first page that answers 2xx. A response with no
HTTP status counts as an answer. A closed page or a disconnected browser is not
a per-page failure: it is the `analytics-correctness:runner` blocker.

`analytics-correctness:capture` records the page it used:
`evidence.capture_page` holds `url` (the URL requested, query redacted),
`source` (`campaign_root` or `built_entry`), `page_id`, `funnel_id` and
`http_status`. `evidence.final_url` is the page URL after redirects and
settling. When a built entry was used, `evidence.root_fallback` says why the
root was not: `reason` is `out_of_built_scope`, `non_2xx` (with the root's
`http_status`), or `navigation_error` (with its `error_code`).

When no page is captured, the leg emits `analytics-correctness:capture` alone,
with no per-vendor assertion measured against an empty page. There are two
outcomes, and `evidence.attempts` lists each page tried:

| `evidence.reason` | When | Result |
|---|---|---|
| `no_in_scope_page_captured` | The root is out of the built scope and no built entry other than the root is left to try, so nothing was loaded | `skipped`: there is no page whose tags could be measured |
| `no_capture_page_answered` | At least one page was tried, and every one answered non-2xx or failed to load | `FAIL`/`BLOCKER`: the declared analytics went unmeasured, so a later passing order cannot report the run ready |

Step routing is path-based in every certified family. Page-kit builds each
page to its own `<route>/index.html`, and QA strips the query string from a
CampaignSpec route. So `/campaign`, `/campaign/` and `/campaign/index.html` are
one page, and a query string does not name a different page. A topology page
whose own URL declares a query (for example `/campaign/?step=checkout`) is
still never merged into the root on its path alone. Unless its query is
exactly the root's own (parameter order aside), it does not put the root in
scope, it is captured as its own entry, and its `capture_page` carries
`query_routed: true`, since the redacted URL alone would read as the root. An
entry on a different path is never marked `query_routed`, whatever query it
carries. A URL with no query of its own names the page at that path whatever
query the other URL carries.

### Declared tags on a development build (`manual_review`)

When the Assembly Report records `stages.assembly.evidence.build_environment:
development`, a declared `analytics-correctness:tag:*` that did not fire becomes
`manual_review` at severity `warn`. Its text starts `not measured: development
build gates vendor loaders`, and its evidence carries `reason:
development_build_gates_vendor_loaders`, the recorded build environment and a
`follow_up` to check the tag on a production build. This applies to hosted
previews as well as loopback captures. When a local-serve record exists, the
tag rule applies only if the same loopback measurement check used by local-serve
review passes; a remote built-entry fallback or redirect keeps its blocker
without `development_build_gates_vendor_loaders`. On a qualifying local-serve run, this
tag row carries `development_build_gates_vendor_loaders` instead of
`local_serve_development_render` and does not carry `local_serve_status`. A tag
that fired still passes. A production build or a build with no recorded
environment keeps the missing-tag
blocker. Capture and runner errors remain blockers. A disarmed Meta observer
(`fbq_observer_disarmed`) does not use this development-build tag rule: it
keeps its blocker on a hosted development build, a production build or a build
with no recorded environment, and reaches the existing local-serve rule below
on a qualifying loopback development run.

This rule covers only `tag:*`. Out-of-band pixels, Purchase and data-layer
Purchase retain their existing rules below.

### Local-serve review (`manual_review`)

A local proof run renders the development environment on purpose (see
[Local proof mode](#local-proof-mode-deploytarget-local-serve)), and the
starter templates gate every vendor loader out of that render. A pixel that
did not fire there is the render's design, not a campaign defect. So on a
local-serve run, the remaining failing fire-dependent checks become
`manual_review` at `warn` instead of blockers. These checks are
`analytics-correctness:tag:meta` when its observer is disarmed,
`analytics-correctness:oob:*` and
`analytics-correctness:purchase-fires`.

The run qualifies only when all of these hold:

- the packet's `deploy.target` is `local-serve`;
- the analytics capture target (else the base URL) is a loopback URL;
- the Assembly Report records the development render:
  `stages.assembly.evidence.build_environment` is `development`. A production
  build served on localhost, or a build whose environment was never recorded,
  keeps its blockers.

Each failing check is then downgraded only when the page it measured is on
record as loopback. For `oob:*` and a disarmed `tag:meta`, the check's own URL, the passing
capture's `capture_page.url` and its `final_url` must all be loopback, so a
built-entry fallback on a remote host, or a localhost root that redirected to
a production host, keeps the blocker. For `purchase-fires`, there must be at
least one judged receipt, and every one needs a loopback `receipt_url` and
`receipt_document_url` (the page URL read after the receipt analytics
settled). A missing or unparseable URL keeps the blocker.

What always stays a blocker:

- `analytics-correctness:data-layer-purchase:<path>`. It counts the SDK's own
  `dl_purchase`, which the development render still pushes, so a miss on
  localhost can be a real defect.
- A capture or runner failure: `analytics-correctness:runner`, a check whose
  evidence carries an `error_code`, and a `purchase-fires` reading whose
  `capture_error_plan_ids` is missing or not empty. The environment explains a
  silent pixel, not an unmeasured one.

A downgraded check keeps its evidence and adds `reason:
local_serve_development_render`, `local_serve_status: fail`, the recorded
`build_environment`, the recorded `production_parity` (`status:
not_recorded` when none is on the report, with a note unless it passed), and a
`follow_up`: re-run `qa run` against the PR preview (a production render) with
`--base-url <preview-url>`. That run gates these checks.

## Analytics parity (dataLayer / GTM)

The analytics-parity leg proves the live **dataLayer event stream + GTM/pixel
tag-fires** match after a migration cutover — the leg repo scans can't cover,
because runtime-injected GTM and remote `campaign.js` pushes are invisible to a
static scan. Migration doctrine: **no cutover on a non-zero analytics diff.**

It is opt-in. Supply a **baseline** (the legacy live funnel) and a **candidate**
(the migrated preview); the runner captures both with Playwright and diffs them:

```bash
npm run campaigns-os -- qa run \
  --packet campaign-runtime.build.json \
  --base-url https://preview.example.com/campaign/thank-you/ \
  --analytics-candidate https://preview.example.com/campaign/thank-you/ \
  --analytics-baseline https://legacy.example.com/campaign/thank-you/
```

This receipt-to-receipt parity example names `--analytics-candidate`
explicitly, and that URL is captured as given. When that flag is omitted, the
candidate is chosen the same way as the correctness inventory (see
[Which page the inventory captures](#which-page-the-inventory-captures)): the
campaign identity's composed root (`public_route_slug` plus `route_root`), not
the raw `--base-url` value, when it is in scope and answers 2xx, else the first
built entry that does. `analytics-parity:capture` then records the same
`capture_page` and `root_fallback` evidence. The candidate is captured before
the baseline, and when no candidate page is captured the leg emits
`analytics-parity:capture` alone, without loading the baseline:
`no_in_scope_page_captured` (skipped) or `no_capture_page_answered`
(`FAIL`/`BLOCKER`).

The automatic candidate is never a receipt page: the campaign root is not one,
and a built entry counts as one only when its topology `page_type` is `receipt`
or `thankyou`. The leg does not substitute the topology's receipt step, because
a receipt loaded without an order fires no Purchase. So when the automatic
candidate is not a receipt and fires no Purchase, `purchase-present` is
`MANUAL_REVIEW`/`WARN` instead of a blocker, and its `evidence.page_mismatch`
names the mismatch: `reason` (`receipt_baseline_non_receipt_candidate` when the
baseline fired a Purchase, else `candidate_not_receipt`),
`baseline_fired_purchase`, `candidate_receipt: false`, `candidate_source`
(`campaign_root` or `built_entry`) and `candidate_page_type`. To compare
Purchase, pass the candidate receipt with `--analytics-candidate`. An explicit
candidate, or an automatic one whose page type is a receipt, still blocks on a
missing Purchase, and a non-receipt candidate that does fire a Purchase gets the
full set of Purchase checks, with its page recorded in `evidence.candidate_page`
on `purchase-present`.

| Flag | Meaning |
|---|---|
| `--analytics-baseline <url>` | Legacy funnel URL to capture as the parity baseline (enables the leg) |
| `--analytics-candidate <url>` | Migrated URL to capture as given; defaults to the identity-composed campaign root, or the first built entry when that root is out of the built scope or does not answer |
| `--analytics-hosts a,b` | Extra host substrings to treat as analytics tag-fires (Everflow is built in) |
| `--analytics-settle <ms>` | Wait after analytics page loads and after a recognized typed-order receipt for async tags to fire (default 5000); receipt settling must fit inside the order deadline |

> The analytics legs drive a headless **Playwright** browser (like `--test-order`),
> so they need the package-owned browser installed (`npm run qa:install-browser`)
> and outbound network — they cannot run in a no-outbound sandbox.

Point both at the **thank-you / receipt page** for the highest-value `dl_purchase`
check, or drive the same offer through each funnel so client-fired values line up.

What the diff asserts (BLOCKER unless noted):
- `purchase-present` — candidate fires a purchase event (`MANUAL_REVIEW`
  naming the page mismatch when the automatic candidate is not a receipt and
  fires none; see above).
- `purchase-value` / `purchase-currency` — match the baseline's **client-fired**
  value (compared client-vs-client; never vs a backend total, since tax is
  computed backend and is not in the client value on headless checkouts).
- `purchase-transaction-id` — present (not equal — different orders have different ids).
- `capi-dedup` — the Meta `Purchase` fire carries an `eventID` keyed on the order id.
- `carryover:<provider>:<id>` — **WARN** when a container/pixel that fired on the
  baseline (GTM, Meta, Everflow, GA4, …) is **absent on the candidate** — a likely
  attribution regression flagged for human review, not an auto-block.

For a real SDK 0.4 migration example that required typed-card post-purchase
traversal, persisted-order price verification, receipt-context analytics, and
independent order readback, see
[SDK 0.4 Migration Proof Case Study](https://github.com/NextCommerceCo/campaigns-os/blob/main/docs/sdk04-migration-proof-case-study.md).

## Parity capture (fixture-driven migration proof)

Parity capture codifies the migration **PARITY-QA** leg: one declared offer is
driven through the candidate funnel by a typed-card test order while analytics
are captured across the checkout and post-purchase navigation. The persisted
order and client event stream are then assessed against a versioned fixture
corpus.

Run the live candidate traversal with a fixture scenario. A legacy analytics
baseline is optional; add `--baseline` when the migration cell requires a
candidate-vs-baseline diff:

```bash
npm run campaigns-os -- qa parity \
  --fixture fixtures/parity/example-sdk04-offers.json \
  --scenario root-accessory-oto50 \
  --base-url https://preview.example.com/campaign/ \
  --baseline https://legacy.example.com/campaign/ \
  --no-post-verdict
```

Every live run writes
`qa-output/<campaign-slug>/<runId>.parity-bundle.json` beside the verdict. The
bundle contains the order readback, candidate analytics capture, and optional
baseline capture. Replay that exact evidence without Playwright:

```bash
npm run campaigns-os -- qa parity \
  --fixture fixtures/parity/example-sdk04-offers.json \
  --scenario root-accessory-oto50 \
  --parity-order-json qa-output/example-sdk04-offers/<runId>.parity-bundle.json \
  --no-post-verdict
```

The required negative control is a copy of the bundle doctored to restore the
dropped-voucher line total. It must fail the persisted-line blocker:

```bash
npm run campaigns-os -- qa parity \
  --fixture fixtures/parity/example-sdk04-offers.json \
  --scenario root-accessory-oto50 \
  --parity-order-json qa-output/example-sdk04-offers/<runId>.dropped-voucher.parity-bundle.json \
  --no-post-verdict
```

**A harness that cannot fail the bug it guards is not proven.** Preserve the
passing replay and the dropped-voucher failing replay as paired migration
evidence.

Fixture essentials:

- `scenarios` declares the selectable regression cases; live capture accepts a
  `funnel_offer` scenario.
- `checkout_path` and `upsell_route` bind the typed-card traversal to the exact
  candidate surfaces.
- `expected_order_readback.line_item.price_field` names the persisted field to
  assess; do not infer a different price field at runtime.
- `expected_purchase.value` may be `null`: the named client event must still
  carry a finite value, while the offer amount is proven by persisted-line
  readback.
- `analytics_contract` declares the expected providers and events so missing
  analytics gate at blocker severity instead of the no-contract INFO path.
- Credentials are never fixture data. Credential lint permits environment-name
  indirection such as `api_key_env: "QA_CAMPAIGNS_API_KEY"`; literal keys,
  tokens, passwords, and other credential values are rejected.
- `campaign.slug` is a single path-safe segment (`a-z`, `0-9`, dot, dash,
  underscore). It names the output subdirectory, so separators and `..` are
  rejected at load and the writer refuses any slug that would escape
  `--output-dir`.
- `baseline_url` is optional and must be an `http(s)` URL. A fixture-supplied
  baseline only receives `--auth-cookie` when it is same-origin with the
  candidate; name the baseline with `--baseline` to authorize sending the
  preview credential to another host.

## Test Orders

Test Orders use **global test cards** that work on any live store and integration.
They **bypass the payment gateway and create no transactions** (and no fulfillment),
but each creates a real order record on the store. Unless the operator has already said test orders are fine for this campaign, ask once, up front, before placing test orders; then proceed. No permission flag,
packet policy, or merchant sandbox routing is required. They leave a small,
easy-to-clean footprint: Test orders are deletable in bulk, and the resulting
Customer record is reused (see the test email note below) rather than multiplied.

Canonical proof is typed-card, browser-driven checkout automation. The QA runner
opens the deployed campaign checkout with Playwright, selects the intended cart
with rendered campaign controls, fills the customer/shipping form, types the test
card into the active hosted payment iframes, and clicks the real checkout submit
button. A hand-built backend API order does not prove the deployed
checkout/upsell surfaces.

Order-creation proof is read-back tolerant: the live order-create network
observation is best-effort (a fast post-submit navigation can drop the capture),
so when the create request was missed but the page redirected with a `ref_id`
and the order read-back returns the persisted order, the path passes and the
verdict records an `order_create_observation` note — mirroring the
accepted-upsell rule. An observed create with a non-2xx status still fails.

```bash
npm run campaigns-os -- qa run \
  --packet campaign-runtime.build.json \
  --base-url https://preview.example.com/campaign/ \
  --test-order common
```

The default mode is **`common`** (also what bare `--test-order` runs). It
starts from the selected checkout's declared topology:

- When every actual terminal path (the `full` set, checkout baseline included)
  fits under the flood cap (`--max-test-orders`, default `6`), `common` runs
  them all. The run says so on stderr, and on a funnel with offer pages the
  coverage row below records
  `order_path_depth_effective: "full"` with `order_path_depth_reason:
  "under_cap"`.
- Above the cap, or when the topology cannot be walked exhaustively, `common`
  runs the sample: the checkout baseline, first-offer `accept` and `decline`
  when `expected_next_url` reaches an upsell/downsell, and the shortest
  declared path that actually reaches a receipt/thank-you page (deduplicated
  when it is already `accept` or `decline`; Campaigns OS never invents a
  receipt path from offer count alone). It then adds, for each offer or
  downsell page whose decline no planned path clicks yet, the shortest actual
  terminal path that clicks it, until the plan reaches the cap. Pages still
  left out are named on stderr and in the coverage row. The sample itself is
  never trimmed, so a `--max-test-orders` below it is refused before launch as
  before.

A page counts as covered only when a path clicks its **decline** control.
Reaching a page, or clicking only its accept, does not count: a broken decline
link strands the shopper even when accept works.

Every browser test-order run whose funnels include offer pages records
`browser-test-order:upsell-action-coverage`, read from the clicks the runner
actually made in orders it placed, not from the plan. It lists the offer pages
of every funnel in the run, including funnels the orders do not drive, and a
click credits only the funnel whose order made it, never another funnel's page
at the same URL. The row is conservative: it is `pass` or `warn` only when
coverage is certain, and `manual_review` in every other case.

Coverage is certain when all of these hold: at least one order was placed;
every funnel lists its pages; every page is either a known non-offer type
(checkout, landing, thank-you and the like) or an upsell/downsell page with its
own absolute http(s) URL that no other page shares; every planned order belongs
to exactly one funnel (its checkout is that funnel's checkout and it was
planned over that funnel's page list); and every click an order recorded lands
on a declared offer page of that order's own funnel. Then the row is `warn`
(severity `warn`) naming each page whose decline no order of its funnel
clicked, and each funnel no order ran through, or `pass` when every page's
decline was clicked.

Otherwise the row is `manual_review` (severity `warn`) naming the pages not
proved clicked through, with `evidence.reason`: `test_orders_off` for a
`--test-order off` run, `no_order_recorded` when no order was placed (an
attempt that failed before an order reference counts as none), `no_topology`
when no funnel topology reached the check, or `not_assessable` for the rest.
`evidence.not_assessable[]` names each page that cannot be matched to a click,
with a reason: `no_url` or `unresolvable_url`, `shared_url` (the URL belongs to
another page too), `unknown_page_type` (neither an offer type nor a known
non-offer type), or `no_pages` (a funnel with no page list).
`evidence.uncertainty[]` lists the run-level reasons: `unattributed_plan` (a
plan that does not match exactly one funnel's checkout and page list),
`unattributed_click` (a click with no usable URL, or from such a plan's order)
and `undeclared_click` (an order clicked a page its funnel does not declare).
`evidence.pages[]` gives `accept_clicked` / `decline_clicked` per page.

Other modes: `checkout` (base order redirect only), `accept`/`decline` (click the
rendered control on the first upsell page), `both` (two fresh orders for those
first-page paths), explicit accept/decline paths such as `accept-decline-accept`
for a targeted matrix, and **`full`** — every actual terminal path found by
walking the selected checkout's `expected_next_url` and each reachable offer's
`expected_accept_url` / `expected_decline_url`. A branch stops at a receipt,
thank-you page, or genuine cross-origin handoff, so shortcut and uneven branches
keep their real lengths. The walk is deterministic and cycle-safe. `full`
refuses to start the browser if a reachable branch cycles, omits a route, points
at an undeclared same-origin page, or otherwise has no recognized terminal.
Use `full` when you explicitly want exhaustive topology proof. Bundle/quantity
and bump coverage come from `--cart` and `--select-package`, or spec-driven from
**`tiers`** (below).

At runtime, a planned path may stop early only after the browser reaches a
terminal URL recognized in that selected topology. Missing accept/decline
controls on an ordinary or unknown page remain blockers; they are not treated
as evidence that a receipt was reached. Cross-origin handoffs count as terminal
navigation, but not as Campaigns OS receipt rendering or persisted-receipt proof.

### Analytics vendor beacons (`--vendor-beacons live`)

A test order is a real purchase on the page, so the page reports it to every
analytics vendor the campaign loads. To keep test orders out of vendor data, a
`qa run --test-order` run answers the vendors' beacon requests locally. A
beacon is the request a vendor script sends to report a page view or an event,
as opposed to the loader, the request that downloads the vendor script. Every
browser context the run opens (page checks, analytics capture and the orders)
answers a request to a listed beacon endpoint with an empty `204` response, so
nothing reaches the vendor. Those contexts also block service workers, because
a request a page's service worker makes on the page's behalf would bypass the
local answer. Loader scripts load normally: a blocked loader would leave the
vendor script undefined, and the page would send nothing to observe.

| Vendor | Beacon endpoints answered locally | Loaders that still load |
|---|---|---|
| GA4 (`ga4`) | `*.google-analytics.com/g/…`, `analytics.google.com/g/…`, `stats.g.doubleclick.net/g/…`, `www.google.com/g/collect` | `www.googletagmanager.com/gtag/js` |
| Meta (`meta`) | `www.facebook.com/tr`, `www.facebook.com/privacy_sandbox/…` | `connect.facebook.net` |
| TikTok (`tiktok`) | `analytics.tiktok.com/api/v2/…`, `analytics-ipv6.tiktokw.us` | `analytics.tiktok.com/i18n/pixel/…` |
| Snap (`snap`) | `tr.snapchat.com`, `tr6.snapchat.com`, `tr-shadow.snapchat.com` | `sc-static.net` |
| Pinterest (`pinterest`) | `ct.pinterest.com/v3/…`, `/user/…`, `/stats/…` | `s.pinimg.com`, `ct.pinterest.com/static/…` and `/ct.html` |
| Taboola (`taboola`) | `trc.taboola.com` | `cdn.taboola.com` |
| Triple Whale (`triplewhale`) | `api.config-security.com` (all but `/first`), `api.whaledb.io/keep-alive` | `api.config-security.com/first`, `conf.config-security.com` |
| AppLovin Axon (`axon`) | `b.applovin.com/v1/pixel` | `s.axon.ai`, `c.albss.com`, `res4.applovin.com` |

Each endpoint was read from the vendor's public loader script or public
documentation; the source is recorded per vendor in
`src/qa-vendor-endpoints.mjs`. Two vendor keys are not intercepted, and the
verdict names them:

- `northbeam`: its beacon host could not be confirmed (the loader is per client
  and the public docs name no beacon host), so Northbeam still receives what
  the page sends it, test purchases included.
- `gtm`: Google Tag Manager sends nothing of its own. The tags it loads send to
  their own vendors, held back only when that vendor is in the table. A GTM tag
  for any other vendor (Google Ads, an affiliate pixel) still sends.

`qa parity` orders are not intercepted.

Every request to a listed endpoint is recorded, and the verdict carries one
informational row, `browser-test-order:vendor-beacons` (status `pass`, severity
`info`). Its `evidence` gives, per vendor seen, the request count, whether one
of the requests named a purchase event (`purchase_seen`; `null` for Axon, whose
event field could not be confirmed), and the ids, event names and endpoints
(origin and path only, never a query string); `configured_not_seen` lists the
vendors the CampaignSpec analytics block declares that sent nothing to a listed
endpoint; `configured_not_observable` lists the declared vendors with no listed
endpoint (GTM, Northbeam), which the row cannot see either way; and
`not_intercepted` lists the two vendors above with the reason for each (with
`live`, every vendor). The row is evidence only. A
request the page sent proves the page sent it, not that the vendor received it,
so it never counts as vendor purchase proof and never blocks the run. Purchase
proof stays with `analytics-correctness:purchase-fires` (the dataLayer
purchase, a Meta Purchase pixel request, or a GA4 purchase hit); with
interception on, the Meta and GA4 requests behind it are still observed, just
answered locally. The same requests feed the analytics inventory and parity
legs as tag fires.

To send the beacons to the vendors, pass `--vendor-beacons live`. `live` is
the only value; any other value is refused before anything runs, and so is the
flag on a run without `--test-order`, where it would change nothing. The row
then records the requests as sent.

```bash
npm run campaigns-os -- qa run \
  --packet campaign-runtime.build.json \
  --test-order common \
  --vendor-beacons live
```

Do not hold beacons back with `?ignore=true` on the campaign URL: from SDK
0.4.42 it stops the SDK's `dl_*` events entirely, so the run would prove no
purchase event at all.

### Purchase-proof coverage (`--test-order off` is a diagnostic)

A QA run finalizes a verdict and records a terminal stage status whether or not
any order path ran. That made `--test-order off` indistinguishable, downstream,
from proof that a purchase worked: the report showed a completed QA stage, and
`next` advanced to `done` on the status alone.

So every QA run now writes a **purchase-proof coverage summary** onto the
Assembly Report's `stages.qa`:

```json
"purchase_proof": {
  "declared_order_path_depth": "common",
  "declared_typed_card_depth": "common",
  "order_paths_executed": 3,
  "test_order_attempts": 3,
  "orders_created": 3,
  "orders_verified": 3,
  "all_orders_test_mode": true
}
```

**Counts only, by design.** No order id, ref id, customer email, or checkout URL
appears in it. This summary rides into the committed Assembly Report and the
readback bundle, where the verdict's own order arrays are deliberately emptied
(see the committed verdict sidecar above) — so the signal that a purchase
happened has to be numbers, not the orders themselves. `all_orders_test_mode` is
`null`, not `false`, when nothing ran: "no order left test mode" and "no order
ran" are different facts. `order_paths_executed` counts planned paths and
`test_order_attempts` counts every attempt, so a re-run adds an attempt and not a
path.

Beside it, `stages.qa.evidence` carries the build the verdict judged and the
outcome of the gates doctor's static scan can only approximate:

```json
"evidence": {
  "source_build_fingerprint": "sha256:…",
  "gates": { "placeholder_text_residue": { "status": "pass", "pages_checked": 2, "pages_failed": 0 } }
}
```

A gate that did not run on that verdict is absent, never `pass`. Doctor reads
`gates.placeholder_text_residue` back while `stages.assembly.build_fingerprint`
still matches `source_build_fingerprint`: except on an all-template, as-is build,
a recorded pass demotes the
`template_contract.placeholder_text_residue` warning to a ready line and drops
the matching `next` action; a rebuild or a failed gate brings the warning back
(see `docs/template-family-contracts.md`). On an all-template, as-is build,
starter placeholder warnings remain visible even after a recorded pass.
`evidence` is a QA-owned field, so
the next QA record replaces it wholesale.

`next` compares the declared depth against what was exercised:

| Declared `order_path_depth` | `order_paths_executed` | `next` |
|---|---|---|
| absent, or `off`/`none` | anything | unaffected — intentional no-order diagnostics are preserved |
| `common`, `full`, `tiers`, … | ≥ 1 | proceeds |
| `common`, `full`, `tiers`, … | `0` | returns stage `qa`, not `done`, and says why in `picked_reason` |
| `common`, `full`, `tiers`, … | **summary absent** | proceeds, with a non-required `purchase_proof_unknown` advisory |

That last row is load-bearing. Every report written before this summary existed
has no `purchase_proof`, and an unknown must never retroactively un-finish a
campaign that was already complete. Unknown is advisory; only an explicit zero
holds the pipeline at `qa`.

If a no-order run is what you intend, declare it:
`qa policy set --packet <packet> --order-path-depth off` (or
`prepare-build`/`start ... --order-path-depth off` when the packet is first
written). The setter accepts `off`, `common` or `full`, writes
`qa.proof_policy.order_path_depth`, and — when the target already carries an
assembly report — refreshes the report's `proof_policy` mirror in the same run.
That is a deliberate, inspectable statement rather than a silent gap, and with
`off` on both sides a `qa run --test-order off` pass reaches `next: done`.

Do not hand-edit the packet's depth: the assembly report mirrors
`qa.proof_policy` from prepare-build, and when the two disagree `next` reads
the depth as unknown and cannot reach `done`. Doctor warns
(`qa.proof_policy.order_path_depth_drift`, advisory, never a blocker) and the
`next` `purchase_proof_unknown` action becomes a runnable command, both naming
the same fix: `qa policy set --packet <packet> --order-path-depth <packet
value>`, which re-states the packet's value into the mirror.

### Purchase data layer (`dl_purchase`)

Every typed-card path that places an order also records what the SDK's own
data layer said about that order, on the order as `test_orders[].data_layer`,
judged by one assertion per path,
`analytics-correctness:data-layer-purchase:<path>`. The question is the one the
current-SDK bump lane exists to prove and that used to live only in
hand-authored evidence files (#325): **exactly one `dl_purchase` in
`window.NextDataLayer` after the order, and it names the order the run just
placed.**

Where the event fires matters. The SDK raises `dl_purchase` from
`order:completed`, on the **first page opened with `?ref_id=`** that fetches the
order back — the upsell page on a funnel that has one, the receipt only when
nothing sits between checkout and receipt — and then remembers the transaction
id per browser and drops the event on every later page of the same order (a
reload, a new tab, the receipt after an upsell). So the reading is the whole
post-checkout journey: the runner's data-layer hook (the same one the analytics
leg uses) records every push on every document the path visits, and the count
is taken across all of them, with a per-document breakdown in evidence. The
runner waits for the event to arrive (bounded by `--analytics-settle`, default
`5000` ms, and the order deadline), then a one-second grace so a second push has
time to land before the count is taken. It needs no CampaignSpec analytics
block: the SDK writes this array whether or not any provider is declared.

| `outcome` | What was read | Assertion |
|---|---|---|
| `pass` | one `dl_purchase`; its `ecommerce.transaction_id` is the placed order's number or ref id | `pass` |
| `absent` | no `dl_purchase` on any page after the order | `fail` / blocker |
| `duplicate` | more than one `dl_purchase` — on one page (double bootstrap) or across pages (the dedupe failed); a funnel that reports the purchase twice double-counts revenue, and is a FAIL the same as one with none (#302) | `fail` / blocker |
| `mismatch` | one `dl_purchase`, but it names a different order, or none | `fail` / blocker |
| `order_ref_unknown` | one `dl_purchase`, but the run recorded no order number or ref id to match it against | `manual_review` / warn |
| `unmeasured` | the hook could not attach or mirror pushes out of the page — recorded with `measured: false` and null counts, never as a zero reading | `fail` / blocker |

The record carries `count`, `expected_order_refs`, `observed_transaction_ids`
(in push order), `order_ref_match`, `outcome`, `ok` and `reason`; the raw probe
(`event_counts` per event name, `documents` with each page's event and purchase
counts, and each `dl_purchase`'s page, `transaction_id`, `value`, `currency`)
sits under `evidence.data_layer` on the order and on the assertion. Like every
order field it stays in the full verdict and is stripped from the committed
sidecar.

Three things the count deliberately does not do. It reads
`window.NextDataLayer` only — a GTM adapter legitimately re-pushes the same
event to `window.dataLayer`, and that mirror is not a duplicate. It never counts
`dl_upsell_purchase`, a different event that an accepted upsell legitimately
adds. And it is not re-taken on a recovery pass: a fresh reading of a receipt
the SDK has already reported would say `absent` for an order that reported
correctly the first time. A failure here is its own blocker, not a
`browser-test-order` failure: the order was created; what is wrong is what the
funnel told analytics about it.

### Step-ladder evidence

Every typed-card path executes as an ordered ladder of named, individually timed
steps, and each step appends to the ladder the moment it finishes — a crash or
timeout still leaves the ladder up to the point of failure. Ladder entries carry
`step`, `status`, `started_at`, `duration_ms`, an optional human-readable
`detail`, and, where the step has something structured to say, an `evidence`
object. Evidence is resolved even when the step fails or times out, because the
failing path is the one worth reading.

Five steps write structured evidence today.

**Multi-step checkout paths (campaigns-os#641).** The ladder drives the
Checkout — the page that takes payment (`type: "checkout"`) — on the tested
path, never the first page typed checkout. When `checkout_step` pages lead
into it, the runner lands on the first step: through a `select` page ahead of
it when there is one (`entered_via_landing` with `control_kind:
checkout_button`), otherwise the step fills the cart itself.
`customer_fields_filled` fills only the fields that step renders, one
`checkout_step_submitted` rung per step follows, and the order is submitted
only on the Checkout. With
split-test paths in one campaign, each Checkout reached from an entry page is
its own path; `tiers` plans read declared tiers and bumps from every page of
that path (the select page or first step declares the cart), and coupons from
its steps and Checkout.

**`entered_via_landing` — cart entry.** The first rung of the ladder, before
`opened_checkout`. A checkout renders its customer form whether or not the SDK
cart holds anything, so the runner cannot tell, from the checkout alone, a
funnel that selects the package *on* the checkout (bundle cards on the checkout
page) from one that filled the cart *upstream* and only displays it — the
`shop-single-step` shape, where the landing page adds to the cart and hands
off. Opening the checkout URL directly on the second shape used to run every
fill step green and then sit in `order_submitted` for the full step budget,
because the SDK never posts an order for an empty cart.

The step runs the **selector probe**: it loads the checkout once and reads it
for a main-cart selection surface —
`[data-next-bundle-selector]`, `[data-next-cart-selector]`,
`[data-next-selector]:not([data-next-defer])`, or a
`[data-next-package-id]` card, **not** counting anything inside the rendered
`[data-next-cart-summary]` or `[data-next-each="cart.lines"]`, order-bump
toggles, upsell-context or deferred selectors, or
unrendered `<template>` content. That load is the checkout's only load before
the entry page, and the run remembers the answer per checkout URL: a
`tiers:*` plan that drives the same checkout once per tier probes it on the
first path only, and every later path reads the stored answer
(`selection_surface_probe: reused` in the step evidence, `loaded` on the path
that ran the probe). A probe whose page-side read failed is tagged
`selection_surface_probe: failed` with the error in
`selection_surface_probe_error`; the path proceeds to the entry page as
before, but the evidence says the read broke rather than that the checkout
carries nothing, and the failure is never stored for later paths. When a
surface is present the step is `skipped` with that reason and
`opened_checkout` keeps the page the probe left on the checkout
(`already on checkout from the selector probe; not re-opened`), opening the
checkout itself only when no prior path ran the probe and left the page on
the checkout; the rest of the ladder is unchanged — existing families run exactly as they
did, with the checkout loaded once per path rather than twice. That matters
because every checkout load boots the SDK and fires its page-view events into
the same capture the analytics legs and the receipt capture read, so a second
load of the same URL was counted as the campaign's own traffic. When no
surface is present the runner resolves the funnel's entry page from the
same topology the rest of the ladder uses (the page whose `expected_next_url`
is the checkout, preferring a `select`/`landing`/`product` page and then the
lowest `order`; failing that, the topology's first entry-like page before the
checkout — never a receipt or an offer page), navigates there, waits for the
SDK, and clicks the cart-entry control: an SDK add-to-cart control
(`[data-next-action="add-to-cart"]`, the only attribute the SDK activates the
feature on), or a link into the checkout URL carrying `?forcePackageId=`,
which is what the certified `shop-single-step` landing renders, or, on a
page with bundle cards (`[data-next-bundle-card]`, a `select` page), a checkout
button: the SDK's `[data-next-action="checkout"]` or a plain link into the
checkout URL. There the swap-mode selector already wrote the cart and the SDK
persists it, so the runner keeps the pre-selected card, or with
`--select-package <ref>` clicks the bundle card carrying that ref first,
strictly, before the button. SDK 0.5 markup is read the same way: an
`[data-next-action="addItem"]` button with its own package and a `data-next-go`
page is an add-to-cart control, and the `[data-next-option]`s of a
`[data-next-selector]` are the cards, with a plain link into the checkout URL as
their button. With `data-next-defer` the pick is not in the cart yet, so only an
`addItem` button that names the selector (`data-next-selector-id`) and has a
`data-next-go` page is one. An `addItem` without `data-next-go`, and an option
outside a selector (an order bump), are no way into the checkout. One whose
`data-next-go` opens another page, such as a cart page, is left alone while a
visible control leads to the checkout. So is a link to the checkout that is
another `data-next-action`, such as `removeItem`: the SDK stops its click.
A page that writes the cart with its own
script (`next.swapCart`, as a made-to-measure configurator does when the
package depends on the options, a surcharge quantity is computed, and lines
carry properties) and then follows a plain link or its own navigation marks
that control `data-qa-cart-entry`. The SDK reads no `data-qa-*` attribute, so
the marker attaches no SDK handler and leaves the SDK's query-parameter
transfer on the link intact; a page should not carry
`data-next-action="add-to-cart"` and then neutralise it for QA. When no
package is requested, a visible marked control is chosen ahead of every other
kind (a hidden one only when no control of any kind is visible); the runner clicks it, lets the
page write the cart and navigate, and reads the SDK cart on arrival
(`cart_after_entry`). The cart is whatever the page wrote: the empty-cart guard
checks it before submit and the order is reconciled against the checkout
display, as on every other shape. Such a control carries no package, so
under `--select-package` only another control carrying that ref can be used,
and a page offering none is refused by name. When the configurator and the
checkout are one page, the marked control sits on the checkout itself: the
probe that found no selection surface also reads the checkout's
`data-qa-cart-entry` controls, and when there is one the runner clicks it there
(visible first, by the same rule), lets the page write the cart, and stays on
the checkout (a navigation the click causes is followed while it stays on the
checkout URL; leaving it is `cart_entry_no_navigation`). The step is recorded
as a `script_cart` entry with `landing_resolution: same_page` and the same
`cart_after_entry` read, `opened_checkout` keeps the page (`cart written on the
checkout page itself; not re-opened`), and the empty-cart guard and display
reconciliation check the cart as before. The checkout's own marker is used
ahead of an upstream entry page, except under `--select-package` when an
upstream page exists, since a marked control carries no package. Without a
marker, a selector-less checkout with no page before it still fails with
`cart_entry_unresolved`. A control
spelled any other way is not a cart entry, so a page that offers nothing else
fails the step by name (`cart_entry_control_missing`) rather than clicking a
control the SDK never wired and waiting out the navigation budget. Among
controls that fit equally well, a visible add-to-cart control goes before a
visible `forcePackageId` link, and that before a checkout button. A hidden
control is used only when nothing visible fits. The page is read once the SDK is
ready, so a button that shows later counts as hidden, and the click waits up to
8 seconds for it. `--select-package <ref>` is strict
here as it is on checkout: the control must carry that package id (own
attribute, nearest card, or the `forcePackageId` ref) or the step fails by
name; an explicit quantity (`--select-package 1:2`) must match what the
control adds (`data-next-quantity`, `data-next-items`, or the link's `ref:qty`) and is never
downgraded; and only one ref can be selected before the SDK navigates away.
Every item a control adds counts, each at its own quantity. When the page it
opens has a `forcePackageId`, only those packages count, because the SDK empties
the cart for them. With several offers on the page, the control or selector that
sells the package alone goes before one that sells it with others, and for a ref
without a quantity one that sells a single unit goes first. An older card counts
by its `data-next-bundle-items`, times its `data-next-quantity`. A button whose
fitting card is hidden comes last. The card is looked for only among those the
clicked button takes to the checkout, and an older one that waits for an
add-to-cart button of its own (`data-next-selection-mode="select"`) is refused by
name, because its pick is not in the cart. A pick or a variant choice can redraw
the page around the checkout button. The runner presses the button it chose, never
whatever lies in its old place. While that button is switched off (`disabled`), hidden
or off the page, it waits for it for up to 8 seconds. When the page has taken it away and
drawn it anew, with the same text or picture and the same address (`data-next-action`,
`data-next-selector-id`, `data-next-url`, `data-next-go`, `href`), the new one is pressed
at once, also when the pick loads the entry page again. When the new one says something
else, such as a price, it is pressed once the time is up, and so is a button that was
hidden before and says the same. Any other button with that address can be another offer's
and is not pressed. The step fails when none comes, also when the page then opens the
checkout or another page by itself, and when several come and their number, their order
and what they say do not settle which one it is. The runner then
**waits for the page to reach the checkout URL** — the SDK owns
that navigation through `data-next-url`, or `data-next-go` in SDK 0.5 markup;
the runner never opens the checkout itself after the click, because a fresh
navigation is what would throw the cart away. `opened_checkout` then records
the arrival instead of re-opening.

Evidence: `landing_url`, `landing_page_id`, `landing_page_type`,
`landing_resolution` (`routes_into_checkout`, `entry_page_fallback`,
`first_page_fallback`, or `same_page` for a marked control on the checkout itself), `control_text`, `control_kind` (`add_to_cart`,
`checkout_link`, `checkout_button`, or `script_cart`), `package_id`, `bundle_card_selection`
when `--select-package` clicked a bundle card, `variant_selections` when the
runner chose slot variants (below), `cart_after_entry` for a `script_cart` entry (the SDK cart read on
arrival, after waiting for the SDK: `readable`, `source`, `count`,
`line_count`, `package_ids`; before SDK 0.5, `line_count` and `package_ids` are
filled only when the debugger cart store is present, and an unreadable read is
`readable: false`, with `error` when the read itself threw), `sdk_ready`, `arrived_url`, the
`checkout_selection_surface` probe result, `selection_surface_probe`
(`loaded`, `reused`, or `failed`), and `selection_surface_probe_error` when it
failed. The failure codes are
`cart_entry_unresolved` (no selection surface on checkout and no entry page
resolves from the topology), `cart_entry_control_missing` (the entry page
renders no control, or none carrying the requested ref, or its checkout button
is gone, hidden or disabled after the pick), and
`cart_entry_no_navigation` (the click did not reach the checkout URL), and
`cart_entry_variant_unfilled` (a bundle slot's variant control has no in-stock
option or row, or its row could not be clicked, named by slot). Each fails the path inside the step budget with the
code as the first word of the error, never as a step timeout.

On a select page whose bundle slots each need a variant (size, colour) before
Next, the runner chooses one per slot after any bundle card click and before
the checkout control, one field at a time. It looks at every visible, enabled
slot variant select (`[data-next-variant-selectors] select` or
`.next-slot-variant-field select`, the native select the SDK renders, counted
visible when its field is):

- When the field shows a dropdown UI (an `os-dropdown` with a
  `.os-card__variant-dropdown-toggle` and `os-dropdown-item` rows, as the
  olympus-mv-two-step starter renders), the runner clicks the toggle and then a
  row, like a shopper, even when the select is already filled. A page may count
  a field as chosen only when a row was clicked. It clicks the row matching the
  select's current value when that row is in stock, so the cart stays what the
  SDK chose, and otherwise the first in-stock row. After the toggle click it
  finds the field again by slot identity and the row again by its value, and
  waits up to 2 s for that row to show, so a menu that opens late or re-renders
  its rows is handled.
- With no dropdown UI, an empty select gets its first in-stock option, with
  `input` and `change` dispatched. A filled native select is left alone.

In stock means enabled, not hidden, and with a non-empty value. For a row it
also means not `[disabled]`, `aria-disabled`, `.next-oos`,
`.next-variant-unavailable` or `data-available="false"`, and that the row's
native option is not disabled. Each choice is recorded in
`variant_selections` as `{ bundle_id, slot, variant_code, value, via }`, where
`via` is `dropdown` or `select`, so the ordered variants can be checked against
the cart lines. A field with nothing to choose, or a row that does not show
or cannot be clicked, fails the path with `cart_entry_variant_unfilled` before Next is
clicked. A page whose filled selects have no dropdown UI is left untouched and
`variant_selections` is omitted.

Which page a funnel enters the cart from is still inferred from topology and
the rendered checkout. Recording it authoritatively on the spec is the open
design half of campaigns-os#206; the `landing_resolution` evidence exists so a
reader can see which inference the runner made.

**`customer_fields_filled` — customer/address-field trace.** Each field is
recorded before its action runs and updated after, as
`{ field, action, status, optional, duration_ms }`. Statuses are `ok`,
`unusable` (an optional field that reported visible but would not accept input —
best-effort, not a failure), `failed`, and `pending`. `pending` is the useful
one: a step that hangs mid-field leaves that field pending, so the verdict names
the field instead of reporting an anonymous step timeout. The summary lifts the
first failed-or-pending field to `blocking_field` / `blocking_status`.

Coverage is `customer_and_address_fields` and the name is literal: this trace
covers the customer and shipping/billing fields reached through
`[data-next-checkout-field]`. It does **not** cover payment entry — the card
number and CVV are typed into cross-origin hosted iframes that no page-side
trace can observe.

Required field actions are bounded by the step budget, capped at Playwright's
own 30s default, so a caller-supplied budget only ever tightens the ceiling. A
stuck required field fails as that field rather than as an anonymous step
timeout; a slow-but-working funnel waits no longer than it did before.

**`checkout_step_submitted` — one rung per `checkout_step`.** On a path whose
Checkout is preceded by `checkout_step` pages, each step's rung checks the page
is on that step, clicks the submit control of its
`form[data-next-checkout-step]`, or in SDK 0.5 markup of its
`form[data-next-checkout][data-next-step]` whose `data-next-go` names the next
page (the SDK validates the step's fields, keeps the answers and navigates),
and waits for the page to land on the step's declared next page
(`expected_next_url`). It then fills whatever fields the arrived page renders.
A step whose form carries neither, or whose submit never reaches the declared
next page (usually a required field the step validates), fails the rung by
name; nothing is reserved or submitted, so the creation classifier reads it as
`not_created`. A `data-next-step` form without `data-next-go` is never
submitted: the SDK would place the order from it. In a `data-next-step` form a
typed `submit` button goes before a plain one, and when buttons with different
labels are left, hidden ones included, the rung fails by name and nothing is
clicked. Evidence: `step_page_id`, `step_number`, `expected_next_url`,
`arrived_url` and the arrived page's `fields` trace. A path that starts on its
first step, with no page routing into it, skips `entered_via_landing`: the step
page fills the cart and the guard before submit checks it.

When the arrived page keeps an address form in its markup but hidden, as the
payment page of the `shop-three-step` starter does, QA waits about a minute for
that form. The default limit for a step is 45 seconds, so the path ends there
with `step checkout_step_submitted timed out after 45000ms`, before anything is
submitted. Run such a checkout with `--step-timeout-ms 120000`.

**`cart_created` — cart-API observation.** The step reports what the cart API
actually returned: the most recent `POST /api/v1/carts/` response's `status`, an
`ok` flag, `line_count` when the response body exposes lines, `response_count`,
and the query-redacted `url`. Matching is anchored like the order-create
patterns, so a querystring still matches while `/api/v1/carts/calculate/`
repricing calls do not — a repricing call is not evidence that a cart was
created. A campaign whose checkout posts the order directly, with no cart call
at all, still records the step as `skipped` with that reason; a create that
responds non-2xx is reported as `ok: false` rather than hidden. A response body
whose line shape is unreadable omits `line_count` rather than reporting zero.

**`order_submitted` — empty-cart guard.** Immediately before the creation
reservation and the submit click, the runner reads the cart the page holds:
the SDK's public API first (`window.next.getCartCount()`, the store's own
`totalQuantity`, or in SDK 0.5, which has no such function,
`window.next.snapshot().cart` with its line items), the debugger's cart store
second (`window.nextDebug.stores.cart`, present with `?debugger=true`, and
before SDK 0.4.37 the only public place with the line items and package ids), and
the observed cart-API create response third. This guard never reads the enriched
line list on `getCartData()`, for the reason the cart-state verification
section above gives. A cart that reads as zero items fails
the step with `cart_empty_before_submit` — no submit click is made and no
creation slot is reserved, so the failure classifies as `not_created` under the
#316 budget semantics and keeps its bounded re-run. The step's evidence carries
`cart_before_submit` (`empty`, `source`, `count`, `line_count`,
`package_ids`) on success and failure alike. A cart that cannot be read at all
(`unreadable: true`, no SDK global and no cart call observed) is **not** treated
as empty: the runner has no proof either way, the submit proceeds, and the
platform decides. The read waits briefly for the SDK global before concluding
it is absent, and the cart-API fallback only considers responses captured
after the checkout was reached — a cart call the entry page made before the
hand-off says nothing about the checkout's cart. There is no flag to skip the
guard.

**`order_submitted` — the pay button.** The runner clicks the page's
`button[os-checkout-payment="combo"]` or its first `button[type="submit"]`. When
the page has a `form[data-next-checkout]`, a typed button in another form, such
as a coupon or newsletter one, does not count, and on any page neither does a
`data-next-coupon` button or one inside such a block. On a page with neither, whose
checkout form is in SDK 0.5 markup (`data-next-go` or
`data-next-field`), it clicks the plain `<button>` the SDK 0.5 guide ends that
form with (a browser submits the form with such a button), when it is the only
one that can be the pay button. A hidden plain button with another label counts
too: it may be the pay button. Express wallets, SDK actions, package cards and
options, and discount-code buttons are set aside, and a button outside the form
is never considered. Markup does not say whether a form's only plain button is
meant to pay, so the step's detail names the one that was clicked. The
lookup comes before the creation reservation: a checkout with no visible pay
button, or with several plain ones and none marked, fails by name as
`not_created` and is never reported as submitted. Adding `type="submit"` to a
visible pay button settles either. A button that turns up after the step has
ended is not clicked.

### Package/bundle card selection and coupons

Two flags target funnels the default-tier drive cannot prove:

- `--select-package <ref[:qty],...>` — **strict** package/bundle card selection.
  Each ref is matched against rendered selector/bundle cards
  (`[data-next-package-id]`, `[data-next-bundle-card][data-next-bundle-id]`,
  SDK 0.5 `[data-next-option][data-next-items]`, and
  the package a card's `data-next-bundle-items` or `data-next-items` declares, so
  `--select-package 1:2` finds the card declaring
  `[{"packageId":1,"quantity":2}]` or `data-next-items="1x2"` whether or not an inner node repeats the
  package id) and clicked. An explicit quantity requires one unambiguous rendered card whose
  `data-next-bundle-items` or `data-next-items` composition contains exactly that package and
  quantity; package identity alone is not enough. A card's `data-next-quantity`
  multiplies its items, as in the SDK. A card declaring several
  items matches by any one of them (`4:1` finds a kit declaring
  `[{"packageId":1,"quantity":2},{"packageId":4,"quantity":1}]`); a card
  declaring the item alone is preferred over one declaring it among others. The card must then expose a
  selected-state marker (`data-next-selected="true"`, bare `data-next-selected`, or `.next-selected`) after
  the click. A missing card, ambiguous composition, wrong quantity, or
  unverifiable/refused selection **fails the `selected_bundle` step** instead
  of silently driving the pre-selected default tier. The click does not put a card
  in the cart that is in a `data-next-selection-mode="select"` or `data-next-defer`
  selector, or in an upsell block: a button of its own or the page's script has to.
  When one of the picked cards is such a card, the runner reads the cart right before
  it presses the pay button. When the cart does not hold all picked cards at the same
  time, each package at the cards' quantity, within 5 seconds, `order_submitted` fails
  and no order starts. A page whose script turns two picks into one other package (a
  scent and a plan, say) therefore fails: leave the flag out there and pick in the
  page's address, when it takes one. A card that names no package fails as well. The
  runner reads `next.snapshot()` (SDK 0.5) or `next.getCartData()` (0.4.37 and
  later); an SDK before that lists the cart only in its debugger, so there such a
  card fails unless the page turns the debugger on. A bundle ref remains an
  authoritative identity when exactly one rendered card declares it. Use this
  flag to traverse non-default tiers of a multi-tier selector. `--cart` remains
  the best-effort variant. For a package that bundle cards declare, `--cart
  <ref:qty>` clicks the card whose items carry that package at that quantity,
  and clicks nothing when the selected card already does; refs no bundle card
  declares (an order bump) are clicked as before. The cards are read again
  before each ref, so a selector that re-renders after a click is clicked as
  it now stands. Beside `--select-package`,
  `--cart` never clicks another card in the chosen card's selector group, and
  a card in no recognised selector container
  (`[data-next-bundle-selector]`, `[data-next-selector-id]`,
  `[data-next-cart-selector]`) counts as in that group: a
  ref the chosen card carries is left as it is, a ref an order bump or a card
  in another selector group carries is applied through that control, and any
  other ref is left unapplied and named in the `selected_bundle` detail
  (`--cart 3:1 not applied: ...`). The display-parity row reconciles the order
  against the packages and quantities every selected bundle card declares, not
  its `data-next-bundle-id`. With or without `--select-package` it also fails
  when an explicit `--cart <ref:qty>` is not in the order at that quantity: a
  different quantity (`--cart 1:2` that ordered one unit) or no line for the
  package at all (`--cart 1:2,3:1` on a swap-mode selector that kept only the
  `3:1` card, or an order bump `--cart` ref beside `--select-package` that
  never reached the order). Beside `--select-package`, a `--cart` ref for a
  package the selected card sells is not judged against the order: that
  conflict is named in `selected_bundle`, and the order is the card's. On a checkout with an "Add to Cart" reveal
  (`.checkout-form--reveal`), the runner clicks the reveal before it applies
  `--cart`, so an order bump inside the revealed panel can be toggled.
- `--apply-coupon <code>` — types the code into the rendered coupon/promo input
  (the SDK's `[data-next-checkout-field="coupon"]` or
  `input[data-next-coupon="input"]`, then hand-rolled `coupon`/`voucher`/`promo`
  inputs by name or placeholder, revealing a collapsed "Have a coupon?"
  disclosure when needed) and clicks the apply control before card entry, as a
  new `coupon_applied` ladder step. The apply control is the SDK's own
  `[data-next-coupon="apply"]` when the page renders one; otherwise a visible
  "Apply" control inside the form, else Enter in the input. No other
  `data-next-*` spelling is a coupon control the SDK wires, so none is looked
  for. Funnels
  with **no shopper-typable coupon surface** (the code is applied by page JS,
  e.g. an exit-intent overlay calling `window.next.applyCoupon("CODE")`) fall
  back to the SDK `applyCoupon` API — the step detail records that the
  shopper-facing trigger was not exercised, so verify that trigger separately.
  The apply mechanics never pass the proof on their own: the path passes only
  on **persisted-order read-back evidence**, checked in this order — the
  requested voucher code itemized on the order (authoritative); a positive
  discount total when no voucher entries exist (weak); or, on platforms that
  **net the voucher into line prices and itemize nothing** (no voucher keys,
  empty `discounts`, zero `total_discounts`), a line-price delta: the charged
  line total must sit below the campaign package list total captured from the
  campaign API during the run (weak, `basis: "line_price_delta"`; charged ==
  list fails as "coupon did not apply"). A mismatched voucher or no discount
  evidence on any basis fails the path.

### Spec-driven tier and coupon iteration (`--test-order tiers`)

`--select-package` and `--apply-coupon` are operator-passed and apply globally
to every path in a run, so exercising a multi-tier selector one flag at a time
takes one run per tier. **`--test-order tiers`** derives the order matrix from
the CampaignSpec instead:

- one strict-selection **checkout baseline per selector tier** the spec declares
  in the checkout page's `packages` (refs read from `ref_id`/`package_id`/`id`,
  deduplicated by ref and purchase quantity, in declaration order) — each tier
  goes through the same strict `--select-package` machinery, so a tier whose
  card is missing, ambiguous, quantity-mismatched, or refuses selection fails
  its path. Repeated declarations of the same ref at distinct quantities are
  purchase multipliers (`ref` and `ref:2`). A uniquely referenced catalog
  package with its own `qty: 3` composition is still bought once (`ref`), not
  multiplied by three. **Order-bump rows — `packages[]` entries marked
  `is_order_bump: true` or `is_upsell: true` — are add-ons offered beside the selected tier, not tiers**:
  they never become a plan (a three-tier checkout with one bump plans three
  tiers, so `tiers:common` on a two-upsell funnel is 12 orders, not 16), and
  the runner prints a `[qa:test-order]` line naming the bump ref(s) it left
  out. Bump coverage comes from `--cart`;
- plus one **checkout order per declared coupon code** — checkout
  `exit_intent.offer_code` and `promo_code_input.offer_code`, counted only when
  the surface has `enabled: true` (the same rule build/doctor use for offer
  surfaces), deduplicated case-insensitively across the two surfaces. Coupon
  orders run on the default tier selection and are proven by the same
  persisted-order read-back ladder as `--apply-coupon` (voucher itemization,
  then discount-total, then the `line_price_delta` weak-evidence basis for
  platforms that net vouchers into line prices; SDK `applyCoupon` fallback when
  no shopper-typable input exists).

Two variants cross tiers with path shapes in a single run:

- `tiers:common` — every declared tier × that checkout's common path shapes
  (checkout/accept/decline plus a deduplicated shortest real receipt path);
- `tiers:full` — every declared tier × that checkout's full set of actual
  terminal paths. This is single-run tier×path coverage; expect the expanded
  count to exceed the default `--max-test-orders` and raise the cap deliberately.

The persisted order read-back must reconcile the selected package's unit
composition multiplied by the requested purchase quantity. For example,
selecting `1:2` for a one-unit package proves only when the persisted line has
quantity two. A line with the right SKU but the wrong quantity fails; duplicate
same-SKU package candidates remain ambiguous unless rendered or requested
package identity resolves them. Checkout total parity reads the standard
`data-next-display="cart.total"` surface and the maintained Demeter
`[data-next-cart-summary] .order-totals__value--total` surface. If neither is
readable, the total parity row is `warn`, says why the order total was not
compared, and is listed with the verdict's exceptions rather than passed.

Two or more units picked before the checkout (on an entry page, on a checkout
step or through a `forcePackageId` link) are matched at that quantity too,
though the checkout has no card for them. A `--select-package` ref without a
quantity takes the picked one; a tier plan's ref without a quantity is one unit.
Each picked item takes one order line at its quantity, and lines of one unit that
add up to it are no second charge. When the
order charges money for more of a picked product than that, on one line or on
several, the row fails and names both quantities, unless a line is another package
the checkout shows (one line for each); a free gift does not count. Without a
pick, lines of one unit still match and
any other quantity reads "displayed but never charged". The pick of a
`data-next-defer` selector counts only when the clicked `addItem` button names
that selector, or when a `data-qa-cart-entry` control ran the page's own script.

Coupon plans stay single checkout orders in every variant: coupon proof is
persisted-order read-back and does not need upsell traversal. Each planned
order is labeled in assertions and evidence as `checkout@tier:<ref>`,
`accept@tier:<ref>`, `checkout@coupon:<code>`, and the verdict records the
plan (tier ref or coupon code plus its declaring surface) on the order.

`--select-package <ref[:qty],...>` **narrows** a tiers run to the listed
declared tiers, matched by exact identity (`1` or `1:1` is ref 1 at purchase
quantity one; `1:2` is the two-unit multiplier), so `--test-order tiers:common
--select-package 1:2,1:3` proves two of three tiers without the full flood.
Coupon plans are not tiers and are planned regardless. Every listed identity
must be a declared tier: any that is not is refused by name, listing the
declared tiers, so a partly declared list never runs the matched tiers and
silently skips the rest.
`tiers` is incompatible with explicit `--apply-coupon` (the mode derives
coupons from the spec; combining would be ambiguous), and it errors when the
spec declares neither selector tiers nor an enabled offer code — use
`common`/`full` or the explicit flags there. Because tiers come from the
CampaignSpec, `tiers` needs a packet/spec-driven run; non-packet `--site`
runs have no declared tiers to iterate.

The warn row `browser-test-order:tier-coverage` belongs to this mode. It
appears only on a `--test-order tiers`, `tiers:common` or `tiers:full` run, and
it names the checkout tiers that run placed no order for: package rows on the
checkout, plus quantity tiers that only an offer declares. An offer whose
`packages` list is empty (the Campaigns API can leave it out) is still named,
and the row says that it lists no packages. A `common` or `full`
run orders the default tier and never carries the row, so its absence there
says nothing about the other tiers. Upsell and downsell tiers (an upsell's 1x,
2x and 3x bundle cards) are not checkout tiers: no mode plans one order per
upsell tier, and the row never lists them. Under `qa run --browser` the price
check compares each rendered upsell tier with what calculate charges for that
tier, so a wrong tier price still reads `mismatch` without an order; ordering a
tier other than the one the accept path takes is a manual step.

**Multi-funnel specs are covered in one run**: every funnel's checkout page
contributes plans, and each plan is driven against the checkout page that
declares its tier or coupon (strict-selecting a ref on a checkout that does
not render it would fail for the wrong reason). Plans from the primary (first)
checkout keep bare ids; other funnels' plans are qualified by page id —
`checkout@tier:8#checkout-b` — so the same ref or code declared on two
checkouts cannot collide, and `tiers:common`/`tiers:full` cross each funnel's
tiers with **that funnel's own isolated topology graph and terminals**. A non-primary checkout that
declares tiers/coupons but has no resolvable URL cannot be driven; the runner
prints a `[qa:test-order]` warning naming it instead of silently dropping the
declarations.

```bash
npm run campaigns-os -- qa run \
  --packet campaign-runtime.build.json \
  --base-url https://preview.example.com/campaign/ \
  --browser \
  --test-order tiers

# exhaustive tier×path proof, cap raised deliberately
npm run campaigns-os -- qa run \
  --packet campaign-runtime.build.json \
  --base-url https://preview.example.com/campaign/ \
  --browser \
  --test-order tiers:full --max-test-orders 15
```

`--max-test-orders` (default `6`) is an **accidental-flood guard, not a permission
gate**. A single checkout's `common` plan always keeps its checkout,
first-offer accept/decline and shortest-receipt sample. If that sample alone
exceeds the cap (a `--max-test-orders` below it), the run is refused before
browser launch, as before. Otherwise the added decline paths stop at the cap.
Tier expansion can exceed it. If `full` expands past the cap, the command stops before
browser launch, prints the planned count, lists the planned paths (up to 40 ids;
past that the remainder is counted, never cut silently, and `--select-package
<ref[:qty]>` lists one tier's paths), and names the exact `--max-test-orders <count>` raise. For example, a linear three-offer graph has
eight terminal paths plus the checkout baseline, so it requires
`--max-test-orders 9`. Unless the operator has already said test orders are fine for this campaign, ask once, up front, before placing these real store order records; then proceed. The command has no permission flag.

`--max-test-orders` bounds **planned paths**, which is not the same as real
purchases. `--max-order-creations` bounds **actual order creations**, defaults to
the planned path count, and is reserved immediately before each submit click —
before the purchase, never reconciled after it. An exhausted budget stops that
path with its own assertion text and its own `order_creation_budget` evidence, so
a safety stop the runner chose can never be read as a broken checkout. Nothing
was submitted for that path, so it is recorded as `manual_review` at `warn`
severity — the same "a human decides this one" vocabulary a hosted-checkout
redirect uses — and never as a blocker-severity `fail`, which belongs to a
checkout the runner watched fail. A run that spends its budget therefore
finalizes `ready_with_exceptions`, not `blocked`: the unexercised path is listed
in `exceptions[]` so it can never pass for a clean `ready`, but no supervisor is
sent after a checkout repair that has nothing to repair. The value
is validated on the budget itself, which every browser path builds — `qa run`
and `qa parity` alike: a non-numeric, fractional, negative, or zero
`--max-order-creations` is an error naming the flag, never a silent fall back to
the default budget.

### What happens when a path fails

A failed path is not one thing, and the runner does not treat it as one. Before
deciding what to do next, it classifies what the attempt did to the store:

| Classification | What it means | What the runner does |
|---|---|---|
| `not_created` | The path failed before the checkout was submitted (including the runner's own named refusals: `cart_entry_unresolved`, `cart_entry_control_missing`, `cart_entry_no_navigation`, `cart_entry_variant_unfilled`, `cart_empty_before_submit`, or a checkout with no pay button), or the platform refused every order create that was sent with a 4xx reply. No order reached the store. | Re-runs the path once, if the creation budget has a slot no still-unrun planned path needs. This is the bounded retry for a transient miss; the re-run decides the assertion. |
| `created` | An order exists and was read back — the failure happened after the purchase (most often a receipt that did not render its line items). | Runs a **read-only recovery pass**: reloads the receipt the order already produced, re-reads the persisted order, and re-checks the buyer-visible receipt surface and the voucher read-back. It clicks nothing, applies nothing, and submits nothing. |
| `ambiguous` | The submit may have created an order this runner cannot see: a ref id with an unusable read-back, a lost create response, a server error (5xx) on the create, a network-failed create, or a 4xx that follows an earlier 2xx on the same endpoint. | Stops. It never resubmits, and the assertion names the check an operator should run — look for an existing order against the run's QA email or the observed ref id. |

The classification fails closed: anything not provably not-created is ambiguous,
and ambiguous is never resubmitted. When a re-run fails too, the assertion
carries the outcome of the re-run, with the same check for an existing order
when that one is ambiguous. A `manual_review` (a hosted-checkout
redirect) is still never re-run, and it charges the creation budget, because the
platform may have created an order behind the redirect.

Whether an order create succeeded is decided from the **whole** event log,
counted once while the runner still holds it. The log that travels in the
evidence payload keeps only the last 20 entries per stream, and on a multi-offer
path the upsell and cart traffic that follows a successful create pushes that
create out of that window. A classifier reading the truncated copy would see a
bare rejection, call the path `not_created`, and submit again against a store
that already holds the order.

A re-run is bounded twice over: once per path per run, and never with budget a
planned path still needs. Under the default budget — one creation per planned
path — a path whose submit was **rejected** has already spent its own slot, so it
is not re-run and its assertion records why under
`evidence.order_creation.rerun_skipped`. Raise `--max-order-creations` to buy
re-runs for those paths. A re-run that stops on the budget never becomes the
deciding result: it proved nothing, so the first attempt's real failure stands.

Every attempt is its own `test_orders[]` entry, because a re-run can place its
own real order. Each entry carries `plan_id`, the planned path it belongs to,
and `attempt`, 1 for the first try and 2 for the re-run, so a run with five
planned paths that each re-ran once holds ten entries for five paths. The
`qa run` summary prints the three counts apart, for example
`Test orders: 5 paths, 10 attempts, 0 orders created`.

Recovery may only clear a failure on evidence it actually re-read. If the
receipt reload's persisted-order read-back fails or never happens, the pass stops
honestly: the read-back failure is itself a remaining failure, and the receipt
rendering and voucher checks are recorded as not re-assessed rather than
re-decided against the original attempt's numbers. A `tiers` run's coupon lives
on its plan, not on the run-level flags, and recovery re-checks it from there.

A pass that only came back after recovery is never presented as a first-attempt
pass. The assertion carries `evidence.order_creation` (classification, reason,
action, and two separate counts) and, where a recovery
pass ran, `evidence.recovery` with the original failure, the checks that were
re-run, and whether it cleared. An upsell-action failure cannot be cleared by
recovery — re-clicking the offer would mutate the order under inspection — so it
is reported as having survived the pass.

The two counts answer two different questions, and neither is a substitute for
the other. `submissions_reserved` is what the run **spent**: the platform-side creation
slots charged to this path. Most are reserved immediately before a submit click;
a hosted-checkout `manual_review` charges one for a redirect where no submit
click happens at all. A slot stands whether or not the create that followed
succeeded. `orders_confirmed_created` is what the platform was
**observed to accept** on that path, counted from the whole event log. They agree
on the ordinary path and diverge exactly where it matters — a spent slot with no
confirmed order is the ambiguous case, a path to check against the store rather
than an order to reconcile.

The default card is the Discover test card `6011 1111 1111 1117`, CVV `123`,
expiration `12/2030` (success path; `6011 0009 9013 9424` exercises 3DS). Override
with `--test-card`, `--test-cvv`, `--test-exp-month`, and `--test-exp-year`.

### Test customer email

All test orders should reuse **one** customer, because the Customer/user record
is not deletable — minting a fresh email per run litters the customer list. Set
the address with `--test-email <email>` or `CAMPAIGNS_OS_QA_TEST_EMAIL`. Prefer a
**real, monitored inbox** so the ESP delivers order/receipt notifications instead
of accumulating bounces to an unroutable address (this is why internal runs use a
shared real inbox rather than a synthetic one). When neither is set, the runner
falls back to a single stable synthetic address — still one reused customer, but
not deliverable.

Reusing one customer has one cost. The platform refuses an order whose customer,
items and total match one it accepted or is still processing in the last 30
minutes ("Duplicate order detected, order not created"). A successful test order
does not hold that window, so the paths of one run do not collide. Two QA runs
against the same campaign at once do, and so can a rerun soon after an attempt
that died mid-submit. QA reports it on the path's `browser-test-order` row as
`order create rejected: HTTP 400: Duplicate order detected …` followed by
`duplicate_order` and the remedy: re-run with a different `--test-email-prefix`
(or `--test-email`), or wait. The shipping address is not part of the match, so
changing `--test-address1` does not help.

### Test customer and shipping address

The runner fills the checkout as one test customer. Every field has a default,
and each has a flag:

| Flag | Default | Field |
|---|---|---|
| `--test-first-name` | `QA` | first name (shipping and billing) |
| `--test-last-name` | `Playwright` | last name |
| `--test-phone` | empty | phone, filled only when the checkout has the field |
| `--test-email` | see above | email |
| `--test-country` | `US` | country select (value or label, such as `GB`) |
| `--test-address1` | `1600 Amphitheatre Pkwy` | street address |
| `--test-city` | `Mountain View` | city |
| `--test-province` | `CA` | state, province or region select (value or label) |
| `--test-postal` | `94043` | postal code |

The billing fields get the same values when the checkout shows them. To order
in another market, pass `--test-country` and the address flags the checkout
asks for in that country, for a real address there, since the address defaults
are a US one, and pass
`--currency` for that market's currency: the country flag does not change the
currency. A UK run looks like this:

```bash
npm run campaigns-os -- qa run --packet campaign-runtime.build.json \
  --currency GBP --browser --test-order common \
  --test-country GB --test-address1 "<street>" --test-city "<city>" \
  --test-postal "<postcode>"
```

For a US address the province select is a required step: a checkout that
does not show one fails the path at that field
(`Missing checkout select: province`). For any other country the runner fills
the province select only when the checkout shows it, enabled, once the country
is chosen; the Campaign Cart SDK drops or hides it for countries without one,
such as GB and DE, and the runner then skips it (field status `unusable`) and
needs no `--test-province`.

The browser driver intentionally behaves like a user:

- package selection uses rendered `[data-next-package-id]` controls when
  `--cart <package-ref:qty,...>` is supplied (best-effort) or
  `--select-package <ref[:qty],...>` (strict — misses fail the path)
- coupon codes from `--apply-coupon` are typed into the rendered promo input and
  proven against the persisted-order voucher read-back
- checkout is advanced through the visible cart/checkout button
- address autocomplete is settled or closed before submit
- the card and CVV iframes are filled with sequential keystrokes: Spreedly's
  iFrame fields on SDK 0.4.40 and earlier, and on 0.4.41 and later the
  Spreedly-hosted fields that NEXT's `payments.29next.com` script mounts.
  Typing starts once the checkout form drops `next-loading-spreedly` (the
  fields are ready), and both fields are read back and retyped, up to three
  attempts in all, before `card_fields_filled` passes
- the real submit button is clicked without fabricating SDK state

The intended QA order matrix is:

1. Checkout path with the target bundle/cart selected and typed card accepted.
2. Upsell-decline path by clicking the rendered SDK decline/skip control.
3. Upsell-accept path by clicking the rendered SDK accept/add control.
4. Receipt/order verification from the resulting `ref_id`, including line items,
   selected packages, quantities, shipping method, vouchers/promo codes, discounts,
   and upsell result.

For multi-market campaigns, add at least one non-default currency/country path
to the QA pass. Verify currency display, shipping method names and prices,
available payment methods, and market-specific copy such as delivery promises,
warehouse origin, carrier names, free-shipping claims, and manufacturing claims.
Doctor also warns on two adjacent copy risks before QA: hardcoded `$XX.XX`
amounts outside SDK-bound display regions for multi-currency/non-USD campaigns,
and hardcoded phone numbers that differ from CampaignSpec `campaign.store_phone`.
If a static claim is intentionally preserved, wrap it in an element with
`data-skip-market-lint="true"` and record why in the assembly report.

Test orders need no allowlist and no permission flag; unless the operator has already said test orders are fine for this campaign, ask once, up front, before the first one (each is a real order record). A separate concern is the
**SDK origin allowlist**: the Campaign Cart SDK must be allowed to load on the
tested origin for the campaign API key, or runtime checks (and the live page
itself) may not initialize. Localhost on any port is globally available as a
Campaigns App **Development domain**; SDK calls are allowed there and Campaigns
analytics events are suppressed. Non-localhost preview/production origins still
need SDK origin allowlist confirmation. `qa policy set` records that origin
confirmation in the Build Packet:

```bash
npm run campaigns-os -- qa policy set \
  --packet campaign-runtime.build.json \
  --allowed-domains-confirmed true
```

There is no permission flag for test orders; unless the operator has already said test orders are fine for this campaign, ask once, up front, before placing these real store order records, then run `--test-order
<mode>`. The former `--test-orders-allowed` /
`--sandbox-test-card-confirmed` flags and the `qa.test_orders_allowed` /
`qa.sandbox_test_card_confirmed` packet fields they set were removed in
supported surface 1.28.0: nothing had read their values since the gate itself
was retired, so they only ever recorded an intention no command honoured.
`qa policy set` now refuses the two flags by name; doctor warns
(`qa.removed_policy_fields`) on a packet that still carries a field and asks
for it to be deleted. The remaining `qa policy set` flags are
`--allowed-domains-confirmed`, `--deploy-target`, `--preview-url` and
`--production-url`.

For QA against a locally served build, set `--deploy-target local-serve` and
record the served localhost URL as `--preview-url`; see the deploy target
table in [build-packet.md](./build-packet.md#deploy-target) and
[Local proof mode](#local-proof-mode-deploytarget-local-serve) above for the
development build, the parity check, and the order they run in.

### Tracking parameters

**Tracking parameters.** During a browser test order, QA adds synthetic tracking values (`utm_*`, `affid`, `sub1`, `subaffiliate2`, and up to eight names from `analytics.params.tracking.preserve`) to the pages it loads before the campaign's own navigation starts. It reports two results:

- **URL preservation:** whether each value is still in the address after each page navigation it observed, through to the navigation after the order. A failing step is named only when QA observed both sides of it. A reload by QA itself, an unobserved step, or an attempt that ended early ends the measurement without a pass.
- **Order attribution:** whether the matching attribution field reached the request of an order the store accepted.

Values from `<meta name="os-tracking-tag">` tags are checked against order metadata. When page script sets attribution itself, differences are review results. Only synthetic values and equality results are stored, and order URLs in QA evidence are now stored without their query. Click ids and `funnel` are not seeded, even when listed in `tracking.preserve`, and are listed as not tested.

Every string QA stores in its verdict is cut at its first query (a `?`, written literally or percent-encoded), every URL in it is also cut at its fragment, and a string longer than 16 KiB is truncated.

## Content parameters

**Content parameters.** For each `analytics.params.content` entry, QA loads each applicable page twice in separate fresh browser contexts: once without the parameter and once with `?<name>=n`. It waits for the SDK to finish its display pass, then checks that the same elements whose `data-next-hide` or `data-next-show` refers to `param.<name>` are visible without the parameter and hidden with it. A parameter whose only handlers cannot hide anything with `n` is a warning. Compound conditions, conditions the SDK parses unreliably, content already hidden without the parameter, elements that change between the two loads, pages that fail to load, and pages where the SDK did not finish produce review or unexercised results, never a pass. Runs without `--browser` list these checks as not requested. No orders are placed.

## Policy links

**Policy links.** For each configured `store_terms`, `store_privacy`, `store_returns`, `store_shipping`, and `store_contact` URL, QA checks two things:

- **Presence:** whether any visited page links to that exact destination, with trailing slashes and default ports normalized and query parameters kept. Presence is decided only when QA read the links on every page it visits; otherwise it is unexercised.
- **Availability:** whether the URL reaches an HTML page within 5 redirects, using bounded GET requests that read headers only.

A redirect to the right page is fine. Missing links, links whose query differs, links whose declared footer label points elsewhere, 404s, server errors and redirects to the store's home page are warnings. Authentication, rate limiting, loops, non-HTML responses, unexpected statuses, configured values that are not absolute URLs, and redirects to other destinations are review results. Network failures are unexercised. A 200 response proves only that the page is reachable. `mailto:` contacts are checked for presence only. Runs without `--browser` list these checks as not requested. Link wording is used only as an English review hint.

## Operator accepts (`checkpoint accept`)

**Accepting a warning.** `campaigns-os checkpoint accept` records an operator's decision about a warning that a Campaigns OS check measured. It does not change readiness, does not remove the warning, does not change the status `next` reports, and cannot be used on review, unexercised, or excluded results. The warning must already be on record (in the doctor snapshot `next` writes, the Polish capture, or the full QA verdict) before it can be accepted. The accept is bound to the exact measured state and lapses when that state changes, or when its evidence is stale or cannot be reproduced. An optional expiry or review condition adds a second bound. Run it only with the operator's explicit decision, made after the warning was shown to them. A plausible name is not authorization. The command refuses placeholder and automation identities. Results are re-derived from the package's raw captures on every read, and a result whose capture is missing or does not match is listed as unexercised. These checks are tamper evidence, not proof of authorship: a hand-written record that copies every value and recomputes the checksum, or a hand-written result written together with a matching capture, is not detected.

A readability warning is keyed by its colour pair and text size class on each page and width. The QC handoff lists each pair once with every page and width that uses it. Accepting it, with one `checkpoint accept` naming every listed ref, records the operator's decision for those pages. The accept states whether it covers normal text, large text, or both, by which size-class refs are named. When either colour changes, the pair becomes a new warning, and the old accept no longer matches any result (it is listed as orphaned). An accept lapses when the exact colours, ratio, font size or font weight of any text using the pair on that page change, when its capture is stale — including built output that changed since the build was recorded — or when it cannot be reproduced, including a missing crop. A page that starts using the same pair later is a new warning. An accept never hides review, unexercised or excluded results.

## Launch Readiness Note

Campaigns OS can prove the campaign build, SDK wiring, browser behavior, and
typed-card order paths. It does not prove the merchant is ready for real
shoppers. Before launch, confirm the production storefront URL, live payment
methods, shipping markets, legal/support URLs, analytics expectations, and
merchant-side configuration. Treat these as real-shopper readiness items, not
Campaigns OS build blockers.

The accepted-upsell path passes only after the browser clicks the rendered SDK
accept/add control, observes the order upsell API mutation, and the final order
evidence contains the selected upsell package. A pre-purchase bump line marked
`is_upsell` is not enough to satisfy accepted-upsell proof. An accept that goes to
another order than the one this checkout created fails the step and says so: the
offer page still holds an older order. The path ends there, because the next offer
would charge that order too.

On an SDK 0.5 page the offer is the option that was picked, as the SDK itself
lists it, or as the accept asked for it when the SDK lists none. A package id
that older markup leaves on the page does not count. The order has to gain every
package of that offer at its quantity and no other upsell line that costs money,
so an upsell the shopper did not accept, or the offer charged twice, fails the
step. A free gift is fine, and a line that may belong to an earlier accept
nothing has verified is not held against a later one. An offer with a package
the campaign's own list does not have is judged only by the packages QA knows.

The price an accepted offer is charged is not part of this proof, on any page. QA
does not compare it with the price the offer page showed. On a page in older
markup a wrong charge only turns a `voucher-not-on-page` or `price-claim-mismatch`
row that is already there into a blocker. So an offer that is charged without its
discount can pass: compare the final order total with the prices on the pages.

For launch-grade proof on funnels with a checkout bump and post-checkout offers,
use the declared topology instead of a single happy path:

1. Checkout-only with the base cart.
2. Checkout-only with the base cart plus bump when the bump is in scope.
3. Base cart through `--test-order common`: every actual terminal path when
   they fit under the cap, otherwise the checkout/first-action sample, the
   shortest real receipt path and one decline path per uncovered offer page.
4. Base plus bump cart through the same sample matrix when bump behavior is
   launch-relevant.
5. Use `full` when you want every actual terminal path, raising the flood cap to
   the exact planned count when necessary.

`next` folds step 4 into the first QA command. When the checkout page the
default run drives declares an order bump (`is_order_bump: true` or
`is_upsell: true` rows), the `qa_run` command is the `--test-order common` run
with `--cart <base>:1,<bump>:1`, where the base is the first selector tier the
checkout declares, so one run proves the charged add-on. `qa resolve` prints
the same `--cart` in its "Next expected proof" command, and the QA stage prompt
and the human `next` output carry it too.

When `campaign.available_currencies` lists more than one currency, `next`
lists one `qa_run_currency` action per currency still owed: the `qa_run`
command with `--currency <code>`. A currency is owed until a created test order
in it exists for the current build, whichever recorded QA run placed it (the
QA stage's record and its history, each naming the build it judged and its
verdict). At the QA stage the list leaves out `campaign.currency`, which
`qa_run` proves; once QA is done it names every listed currency this build
still has no order in. The recorded QA stage stays done either way, but while
any is owed `next` does not report done: `next --json` returns `stage: "qa"`,
a reason naming the owed currencies, and those `qa_run_currency` actions as its
only `next_actions`. Its prompt opens with "Not complete:" and names each owed
run, and its "Owed stages" line names the currencies, as the same line from
`record build` and `after-edit` does. Once every listed
currency has an order for this build, `next` reports `stage: "done"`.

A run that created test orders also says what they did not cover, as warn
rows: `browser-test-order:currency-coverage` names the listed currencies no
order for this build was placed in (this run's orders plus those of the
build's earlier recorded runs), and `browser-test-order:order-bump-coverage`
names a checkout order bump no order of this run was shown to contain (an
order whose display-parity row passed with the bump in its summary contains
it; a run with no comparable cart summary gets no row). Each row says what to
run: one run per missing currency, and the `--cart` to add (the bump alone on a
run that selects its own package or tiers). The QA stage history keeps the last
five replaced records, so a build re-run more often than that can owe a
currency again.

Record order numbers, `ref_id` values, and expected line-item shapes in the
handoff. If the browser console shows an SDK module-load error but the SDK
fallback loads and checkout/order proof passes, keep it as platform warning
evidence for the Campaign Cart owner instead of patching campaign source around
it.

The older direct backend mode is available only as
`--legacy-api-test-order <accept|decline|both>`. It is diagnostic behavior, not
canonical launch proof, because it bypasses the deployed campaign page and the
SDK checkout/upsell surfaces.

## Non-packet QA against a built `_site/` (no Build Packet)

A `campaign-build`'d page-kit campaign produces a built `_site/` but no full
Build Packet. Doctor and QA can still run against it: scope (pages + funnel
types) is resolved from the built output, and the residue / placeholder-text /
demo-asset gates run against the chosen family's brand contract.

```bash
# Doctor a built campaign with no packet; optionally auto-emit a minimal packet.
npm run campaigns-os -- doctor --built ../my-campaign-repo --family arjuna --emit-packet

# QA a built, served campaign with no packet/spec.
npm run campaigns-os -- qa run --site ../my-campaign-repo --base-url http://localhost:8080 --family arjuna --browser

# The same, entering the slug's first page in GBP.
npm run campaigns-os -- qa run --site ../my-campaign-repo --base-url http://localhost:8080 --family arjuna --slug my-slug --currency GBP
```

`--family` is required (the residue gates need the family's brand contract).
`--slug` selects the campaign when `_site/` holds more than one. `--base-url`
can be the served site origin or the campaign root: QA adds the campaign's slug
when the URL does not already end in it, so pages resolve under `/<slug>/`. With no theme
artifacts the theme gate resolves to `not_applicable` (non-blocking), so the
placeholder-text blocker and the other residue gates still run. The emitted
minimal packet is marked `_synthesized` — it points doctor/QA at the built
output and family, and is not a substitute for a real Build Packet.

`doctor --built` reads the local built files only. `--base-url` is not
fetched: it fills `deploy.preview_url` in the minimal packet, and the output
says so (`derived.base_url.fetched: false` in JSON). A clean `doctor --built`
run with a preview URL says nothing about the preview. To check the served
pages, run `qa run --site <repo> --base-url <url> --family <family> --browser`.
The emitted minimal packet does not drive packet QA: `qa resolve` and
`qa run --packet` block on it, because it carries no local CampaignSpec.

**Trade-off — non-packet QA is narrower than packet-driven QA.** It runs the
built-output gates (residue, placeholder text, demo-asset, pricing-CSS, brand
contract) but **skips the CampaignSpec/source-HTML-driven checks** a packet
enables: page-coverage and route parity against the spec, SDK meta-tag
expectations, and commerce-ref validation. A doctor-clean non-packet run means
"the built output carries no template residue", **not** "the commerce wiring
matches a spec". Treat it as a residue/visual gate, not equivalent to a
packet-driven QA pass.

### Per-page credential binding

Canonical `qa run` emits `page-binding:<page_id>` in the existing `api-metadata`
family, with `campaigns-os-page-binding/v0` evidence (typed in the verdict schema).
`match` means the page's credential equals the expected credential;
`mismatch` is a blocker. `unknown` requires manual review. All three carry
`identity: not_verified`: credential equality never proves a unique Campaign App
ID, and no App ID is inferred from `campaignId` or `next-campaign-id`.

Expected data reuses the commercial QA resolver (packet, then spec, then an
explicit supported environment source). Conflicting authored values are unknown.

With `--browser`, the row comes from the key the Campaign Cart SDK actually
sent. The SDK sends it as `Authorization` on every Campaigns API request, and
the browser pass reads that header on each page it loads. The values are
compared in memory and dropped: the evidence records
`observation: sdk_request`, `source_kinds: ["sdk_request"]`, and `match` when
every request carried the expected credential or `mismatch` when any carried
another. This works whatever the
page's scripts look like. A page that sent no Campaigns API request, or a run
with no single expected credential, keeps the static row described below.

Without `--browser`, or for such a page, the row is a static read of what the
page declares (`observation: static_declaration`). The SDK loads
`window.nextConfig.apiKey` before `next-api-key` at boot, so meta wins at
runtime; the static read deliberately reports differing declarations as a
conflict rather than certifying one. It does not observe SDK execution.

The bounded HTML loader is reused. HTML is parsed without execution; JavaScript
is parsed with Acorn, accepting only unconditional literal `window.nextConfig`
object or `.apiKey` assignments. Getters, spreads, computed values, branches,
other executable statements, modules, async/nomodule scripts, event handlers and a base element require
review. Nested Google Maps/payment keys and inert HTML do not count as campaign
credentials. This small static grammar deliberately leaves many real pages
unknown; a literal inside arbitrary code is not proof of effective configuration.

A page script that does not parse is not treated as dynamic. The browser throws
a `SyntaxError` on it and nothing in it runs, so the binding reads its
declarations as unavailable (`script_unavailable_or_limit`) and QA adds a
separate `script-parse:<page_id>` blocker in the same `api-metadata` family.
Its `actual` names each script by path (inline scripts as `inline script`)
with the line and column, and its evidence lists a fixed diagnostic category
per script, never text from the script. Classic scripts are parsed as scripts
and `type="module"` scripts as modules, with the type stripped of surrounding
ASCII whitespace and compared case-insensitively as the browser does; classic
`nomodule` scripts are not fetched or parsed (a module script ignores
`nomodule` and is parsed), and script srcs resolve against the page's first `<base href>`. Doctor runs the same parse over the built output before deploy; see
`built_output.script_syntax` in [the Build Packet doc](build-packet.md).

A page bound to a starter-template demo campaign key (listed in
`contracts/demo-campaign-keys.v0.json`) runs against NEXT's demo campaign, so
QA adds a `demo-campaign-key:<page_id>` blocker when the page declares one, and
`demo-campaign-key-sent:<page_id>` when the browser pass sees the SDK send one.
A packet or CampaignSpec that names a demo key as the expected key adds a
campaign-level `demo-campaign-key:expected` blocker that names where the key
came from (packet, CampaignSpec or env source). None of these record the key.
The page rows say to bind the merchant's campaign with `npm run config`.
While any of them stands, `--test-order` and `--legacy-api-test-order` start no
order run, and the blocker says so; with `--test-order` the upsell coverage row
says it too. A key that a page script puts together is only seen with
`--browser`. A demo key in `--api-key` or `QA_CAMPAIGNS_API_KEY` stops the
`--legacy-api-test-order` run that would send it, with a
`demo-campaign-key:legacy-api-test-order` blocker that names which of the two
holds it.

External executable scripts other than the recognized jsDelivr Campaign Cart
loader or index are inspected only on the page's origin. Three Campaign Cart
paths count as the SDK and are never fetched: `dist/loader.js` (the one the
starter templates load), `dist/index.js` and `public/loader.js`. Each page admits at most
6 such references; each run fetches at most 24 distinct URLs (deduplicated),
256 KiB per response and 6 MiB aggregate, 5 seconds per request including body
read (at most 30 seconds of sequential config requests per page). Redirects,
credential-bearing URL authority, cross-origin URLs, missing/unreadable scripts,
and limits all produce unknown. Config requests never forward cookies or auth.
Page redirects within the origin resolve relative config paths against the final URL; a changed origin is unknown. There are no recursive imports or API lookups. Keys are transient comparison
inputs: no raw value, masked fragment, digest, config URL, or exception text is
included in this evidence. Credential meta hints are excluded from ordinary
meta assertions to avoid duplicating their values into the verdict.

Older verdicts lacking this assertion were not checked. Consumers must retain
run/time/spec-hash context and segregate server-stamped untrusted submissions;
a trusted submission attests the runner, not execution or resource identity.

### Playwright updates and consumer installs

After installing or updating Campaigns OS, run
`npx --no-install campaigns-os qa install-browser` from the campaign project
(or `campaigns-os qa install-browser` for a global installation). This resolves the same Playwright package as QA and polish capture.
A project's own `npx playwright install` can resolve a different version and install
a different Chromium build. Campaigns OS is an optional-dependency owner, not a
Playwright peer dependency: npm may share a compatible copy or install a nested one.
The consumer project's lockfile determines its installed version; this repository's
lockfile only controls checkout builds.

CI reports independent types, unit, contracts, and browser lanes under the existing
required `check` status. `npm run check:browser` requires working Chromium and fails
on launch errors. `npm run check:consumer` installs the packed package into fresh
projects with a shared Playwright, an older conflicting version, and `latest`, then
installs and launches Campaigns OS's Chromium. These checks use local fixture pages;
they do not place merchant orders. `npm run check` remains the browser-free contributor
check; run the browser commands separately after installing Chromium.

Dependency PRs must include any required release-ledger entries. If the set of
install-script dependencies changes, update the runtime recipe's exact expectation,
advance its revision and the supported-surface/package patch version, and regenerate
the runtime-readiness guide and fixtures. The v1 recipe still uses exact agreement:
removing a dependency does not authorize silently reinterpreting that field as an
allowlist. Dependabot groups minor/patch updates; major API upgrades remain separate.
