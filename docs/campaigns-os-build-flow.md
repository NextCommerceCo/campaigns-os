# Campaigns OS Build Flow

The happy path is intentionally tight:

1. Use a saved Map export, or have the coding agent author a CampaignSpec from the brief and verified campaign values through the [local-spec entry](build-packet.md#local-spec-entry). Preserve its Map ID or stable `local_spec_id`, plus its public route slug.
2. Run `campaigns-os start` with the CampaignSpec, prepared source files, target page-kit repo, and template family.
3. Treat doctor as the first gate. If its `next` block says `doctor-blocked` or `prepare-build` (the same stage names `campaigns-os next` uses), stop and resolve the named blocker.
4. Run setup when doctor asks for setup; otherwise continue to assembly.
5. Assemble the page-kit campaign from starter-template contracts, not from copied demo commerce values.
6. Run page-kit build plus SDK/template lint and record results in the assembly report.
7. Install the package-owned Playwright browser with `npm run qa:install-browser`.
8. Run polish, serve the current built output, and run `campaigns-os polish capture --packet <packet> --base-url <served-current-build-url>`. Do not mark Polish terminal or begin deploy/QA until this package-owned page-load evidence passes or has an exact finding waiver.
9. Deploy a preview.
10. Run `campaigns-os qa resolve --packet <packet>`, then `campaigns-os qa run --packet <packet> --browser --test-order common` with the tested URL. Saved-Map QA uses the existing consent and publication controls; pass `--no-post-verdict` to keep its verdict local. Local-spec QA always keeps verdicts and progress local, even with `--post-verdict`, and `qa publish` refuses local-spec packets. Run Telemetry retains its consent controls.
11. Global test cards bypass the gateway and create no transactions, but each test order leaves a real store order record. Unless the operator has already said test orders are fine for this campaign, ask once, up front, before placing test orders; then proceed. There is no permission flag; test-order depth controls coverage. Localhost on any port is a Campaigns App Development domain (SDK allowed, analytics suppressed); non-localhost preview/production origins must still be allowlisted for the campaign API key so the SDK loads.
12. Promote, block, or iterate from the recorded build, polish, deploy, QA, and test-order evidence.

Pause only for missing inputs, doctor blockers, blocked deploys, out-of-scope runtime pages that block checkout proof, or merchant-specific uncertainty. The default path should not branch into external browser skills or hand-built backend order creation.

## Live-campaign changes

### After handoff

After any change to a handed-off funnel, build with Page Kit, run
`campaigns-os after-edit --packet <packet>`, and commit the files it lists
with the change. The command records the rebuilt output and reports what
evidence is owed before showing any spec derivation preview. It shows that preview only when the change touched a field the spec derives from the repo (the SDK pin, page routes or analytics ids); a copy, markup or style change shows none, and `spec derive` refreshes the offer and package fields from the live campaign on its own. It never builds or places test orders.

| Kind of change | What the command reports and what to do |
|---|---|
| Copy or markup on a page | When it is [page-only](#what-a-change-owes), QA is owed on the changed pages and Polish is advisory. Add `--run-qa` to check those pages. Checkout or commerce markup changes owe the full stages. |
| Linked stylesheet or image referenced by built pages | QA is owed on the pages that link it. Add `--run-qa`; the command includes browser checks when owed. See [linked assets and their limits](#what-a-change-owes). |
| New page | Spec derivation plans the page and stops for confirmation. Re-run with `--yes`, then author what derive lists as not derived. A new route owes full Polish and QA; follow the reported next step. |
| Offer or package | Full Polish and QA are owed. Full QA places test orders and needs the project manager's go before running it; `after-edit` does not run those stages. |
| SDK version bump | A rebuild after an SDK pin change is commerce-affecting and owes full Polish and QA. Review the derive plan, use `--yes` to accept it, and follow the reported next step with the project manager's go for test orders. See [what a change owes](#what-a-change-owes). |

Page-only QA extends existing proof; see [what a change owes](#what-a-change-owes)
and [accepting a funnel from before 1.62.0](#accepting-a-funnel-from-before-1620)
for its prerequisites. Exit `2` means the command stopped; otherwise it returns
`doctor --ci`'s exit code from the table below. Afterwards,
`record deploy --base-url <live url>` checks that what is served is the build
that was recorded.

### Pull-request CI check

Keep a standing pull-request check after launch: install locked dependencies
with `npm ci`, build the campaign site with
`CPK_ENV=development npx --no-install campaign-build` (the check does not read the build summary),
then run `npx --no-install campaigns-os doctor --packet <packet> --ci --no-live-refs`.
Run these from the Page Kit folder containing the pinned tools and committed
packet, local CampaignSpec, Build Context and Assembly Report. The site build
must produce `_site/<public_route_slug>/`; `campaigns-os build` prepares inputs
and does not build the site. Do not record a new build merely to clear the check.
Match the Assembly Report's build environment: the documented local-proof flow
uses `development`; set `CPK_ENV=production` when the recorded evidence reviewed
a production render instead. Environment differences also change fingerprints.
The check must run after a build: without built output it reads `unknown`, not `current`.

| CI status | Exit code | Meaning |
|---|---|---|
| `current` | `0` | Polish and QA both bind to the build on disk and neither is lifecycle-required, or the only owed stage is advisory Polish for a page-only change. |
| `owed` | `3` | Polish or QA binds to another build or is lifecycle-required; evidence is owed. For a page-only change only QA on the changed pages counts. |
| `unknown` | `4` | Output or assembly fingerprints are missing, a stage fingerprint is missing without a lifecycle requirement, output is unreadable, or inspection throws; debt cannot be determined. |
| `usage` | `2` | The packet is missing, unreadable or invalid JSON. |

Any owed stage returns 3; otherwise an unknown stage returns 4. Normal
doctor errors remain visible but do not determine the CI exit code. Without
`--ci`, doctor retains its usual inspection output and 0/2 result. `--json`
adds a `ci` object containing `status`, `exit_code`, `polish`, `qa`, and
`changes` when assessment completes. Without `--json`, every CI outcome prints
an escaped Markdown report, including a "could not evaluate" report for packet
usage errors (exit 2) or inspection failures (exit 4). Page changes are compared
with the retained assembly manifest, so the page list may be empty if that
manifest was already updated; old Polish/QA bindings still show debt.
Without a usable manifest, page changes are unknown, but matching stage
bindings remain current unless lifecycle-required, and differing bindings remain owed.
The check reads recorded fingerprints, not machine-local capture files.
Because it passes `--no-live-refs`, it never compares the CampaignSpec with the
live campaign. Run `doctor --packet <packet>` without that flag to see the
`spec.campaign_drift` warning when prices, product fields, recurring terms or
offers set in the Campaigns App have moved away from the CampaignSpec; it stays a
warning and does not change the CI status.
Readback's `evidence_debt` uses the same assessment, showing an agent this debt
before it edits; its separate checkout-age assessment is not the CI signal.

After writing, `record build` and `record baseline` return the same `ci` assessment.
Its `status` and `exit_code` belong to `doctor --ci --json`, not to the successful
record command, which exits 0. When either stage has a recorded build fingerprint
or a baseline, the text introduces plain-text evidence lines with
`doctor --ci reads this build as: <status>`, without an exit label, and includes
`Owed stages: none.` when nothing is owed.
`record build`, `after-edit` and `next` print that owed line from one decision:
it names `deploy` when a rebuild made `stages.deploy` required, and, once
every stage is recorded, the currencies the CampaignSpec lists that this build
has no test order in (`Owed stages: QA test orders in EUR. ...`), the runs
`next` returns as `qa_run_currency` actions. `record build` then reports next
stage `qa`, as `next` does, and `after-edit` hands over to `next`. `record
baseline` and `doctor --ci` keep the Polish and QA line alone.
Advisory Polish is reported as advisory even when the report's stored
stage status is `required`. QA names the changed pages or owes a full run.
The stored stage values do not change to match this presentation.
On the first build, before either stage has reviewed a build, the text keeps
the existing stage lines and prints no evidence block.
A dry run has no post-write reading and keeps its existing output.

### What a change owes

Each owed stage carries `change`: what changed since the build that stage
last reviewed. It is read from the rebuilds `record build` keeps
(`stages.assembly.build_changes`) plus the drift on disk, so the changed pages
stay listed after `record build`. A change is one of two kinds:

- **Page-only.** Only the HTML of some pages changed (copy, image references,
  inline styling), and none of them is a checkout page or changed its commerce markup:
  `data-next-*`, `os-checkout-*` and other package, offer, shipping or upsell
  attributes, inline event handlers (`onclick` and the like), `next-*` meta
  tags (the upsell accept and decline routes among them), scripts, link
  targets or form actions. A checkout page is one whose type is checkout,
  checkout step or select, or one that carries checkout or payment markup
  (`data-next-checkout*`, `data-next-payment*`, `data-next-express-checkout*`,
  `os-checkout*`). The campaign's own entry in
  `_data/campaigns.json` (SDK pin, analytics ids, store fields) is unchanged.
  A stylesheet (`.css`) or image file that built pages link directly, by
  `<link rel="stylesheet" href>` or `<img src>` / `srcset`, is a change to
  those pages too (`linked_assets` on the change, naming the file and the
  pages; `<picture>` sources count as `<img>` sources). A checkout or upsell
  page it reaches owes a browser run (`qa.browser_pages`), still without test
  orders, whether or not its own copy changed too: styling can hide or cover a
  buy button. `qa run`, page-scoped or full, then needs `--browser`. `@import`
  and `url()` inside a stylesheet are not followed.
  It owes QA on the changed pages only: `qa.scope` is `pages` and
  `qa.owed_pages` lists them. Polish is advisory (`polish.advisory: true`): it
  is reported, and `next`, the CI check and the QA gate do not require it.
- **Commerce-affecting.** Anything else: a checkout page, commerce markup or
  the config entry changed, a page was added or removed (a route change), or a
  built file other than a page's HTML changed that no page links directly as a
  stylesheet or image (a script, `_data/campaigns.json`, or a file reached
  only through `@import`, `url()` or another file). It owes the full Polish and QA, as
  does a change that cannot be read (a record made before `record build`
  kept a commerce signature, or a rebuild history that no longer reaches the
  reviewed build). A Polish or QA requirement a brief or spec change made is
  always full.

A page-only change extends only a review that completed. Polish is advisory
only when the last Polish completed or was skipped; a blocked Polish owes the
full stage. QA is owed on the changed pages only when the last QA completed,
or when it was a page-scoped run that did not complete, in which case the
pages are counted from the full QA that run extended, so its unpaid pages stay
owed. A blocked or pending full QA owes a full run.

A change is read against the build each stage last checked, counting every
rebuild since, not just the latest. So a copy edit that `record build` calls
`page_only` still owes the full stages when an earlier rebuild since then was
commerce-affecting. The report names that build and that rebuild, and gives a
date for a QA that completed.

Page-only changes start after one full QA on 1.62.0 or later, or after a
baseline. A build recorded before 1.62.0 has no markup hashes to compare with,
so the first change on it reads as commerce-affecting.

### Accepting a funnel from before 1.62.0

A funnel handed off before 1.62.0 owes the full Polish and QA on its first
change, whatever the change. To start from where it is instead, a named person
can accept it:

```bash
campaigns-os record build --packet <packet>
campaigns-os record baseline --packet <packet> --accepted-by "<named person>" --reason "<why>"
```

This needs a completed QA on record. After its existing remedy, `doctor --ci`
adds a sentence offering this named person's sign-off only when `record build`
has recorded the current build, that rebuild owes QA at full scope, and every
change reason is `commerce_signature_unavailable` without a page path, with at
least one reason. Brief or spec changes, page-only QA, unknown QA, mixed reasons
and a rebuild not yet recorded do not receive this sentence. The sign-off
accepts the current build as the starting point and tests nothing.
After acceptance, the record command prints `Owed stages: none.`. If deploy is
still required, it names deploy as the served-URL record that follows. The stage
doctor's picker names is still printed as the next stage unless it is deploy and
the served-URL line already names it. Its JSON
`next_stage` still carries doctor's stage picker result; that field is separate
from the evidence owed in `ci`.

This tests nothing and places no orders. Polish and QA read `baseline_accepted`,
which is never `completed`. What they held moves to history, so its purchase
proof stops counting. After that:

- A page-only change owes QA on that page only. A passing `qa run --page` leaves
  QA at `baseline_accepted`, because it proved those pages and not the funnel.
- A commerce-affecting change owes the full Polish and QA.
- A CampaignSpec change owes the stages again. A brief change owes build and
  Polish (a presentation change) or QA (a `qa_policy` change); the rebuild a
  presentation change leads to owes QA only if it changes the output.
- Doctor warns `qa.baseline_accepted`, and `doctor --ci`, readback and `next` all
  say QA rests on a baseline and no purchase has been tested since.
- A completed full `qa run` ends it. A blocked one leaves the baseline in place.

A funnel gets one baseline. The command refuses a funnel whose last QA was
blocked, one where no QA ever completed, one whose records have markup hashes,
and one where no full QA is owed. For the first two, run a full `qa run`. Once it
passes, page-only changes work without a baseline.

The PR comment opens with the kind it found and what that owes, for example
"Change found: page-only. It owes QA on `upsell1`; Polish is advisory." A
commerce-affecting change names its reasons.

Copy the [workflow example](https://github.com/NextCommerceCo/campaigns-os/blob/main/docs/examples/campaign-repo-evidence-check.yml) into the
campaign repository. It posts or updates one PR
comment using the fixed `<!-- campaign-evidence-check -->` marker. It builds
once, then checks every root Build Packet (`campaign-runtime.build.json` and
`campaign-runtime-<route>.build.json`), with a report block headed by each packet
file name. The combined result is owed before unknown before current. Evidence
reports use stdout only; stderr stays in the job log. If the command produces
no stdout, the comment points to the job log with a fixed fallback message.
If install or build fails before doctor runs, the comment is updated with
"Campaign build failed; evidence not evaluated. See the job log."
Evidence findings are **report-only by default**. Opt in to failing on a nonzero doctor
exit by setting the repository Actions variable
`CAMPAIGNS_OS_EVIDENCE_CHECK` to `fail`. Install/build failures still fail normally.
Fork pull requests may lack comment-write permission; comment failures are
nonfatal and the report remains in the job log. The example uses `pull_request`
and does not run untrusted code with `pull_request_target` privileges.

To repay a page-only change, rebuild, run `record build`, then run
`qa run --packet <packet> --page <page_id>` against that build, repeating
`--page` for each changed page the report names. A page-scoped run checks only
those pages and places no test orders; the QA stage it records keeps the
purchase proof of the full run it extends. It refuses, before checking
anything, when the output on disk is not the recorded build, when the change
is commerce-affecting, when a changed page is left out, when the QA it would
extend did not complete, or when QA's inputs (the brief's `qa_policy` and the
CampaignSpec) changed or cannot be confirmed current. Running Polish for a
page-only change is optional.

To repay fingerprint-drift debt for any other change, rebuild and record the output, re-run `polish capture` against
that served build, record Polish with `record polish --evidence <evidence.json>`,
then run `qa run` to record QA for the current build. For lifecycle-required
stages with matching build bindings, re-run the required stages against the
existing build: `polish capture` and `record polish` when Polish is owed, and
`qa run` when QA is owed. The CI report names each owed stage's cause and
selects the remedy accordingly. The workflow only inspects;
it does not renew evidence or deploy.

## Partial Builds

Partial builds are valid campaign work. A pass may build only new presell pages,
landing pages, upsells, downsells, or another bounded slice that sends traffic
to an existing downstream route. In the Build Packet, map pages being built with
`source_html.pages[].path` and mark intentionally untouched pages with
`source_html.pages[].skip_reason`.

For mapped pages, `source_html.pages[].path` is source provenance. Use
`source_html.pages[].page_kit` for the Page Kit target file, public route, CPK
`page_type`, and frontmatter projection.

`doctor` classifies that as `derived.scope.mode = "partial"`. Mapped pages are
route/visual-testable after deploy. Skipped checkout, upsell, downsell, or
receipt pages keep checkout launch readiness and test-order proof blocked until
those runtime pages are built or explicitly delegated to an existing downstream
URL.

## Commerce Ownership

- CampaignSpec/API own live campaign identity, routes, package refs, offer refs, shipping refs, payment support, tracking intent, footer links, and SEO values.
- Starter template contracts own the SDK attribute contract and protected runtime surfaces: checkout/cart/upsell/receipt/payment/address/totals/submit controls and their required data attributes.
- Designed source owns visual composition, content hierarchy, imagery, and page-level copy.

Packages identify sellable products or variants, and Offers own campaign price changes. The Campaigns App dashboard calls packages **Products** and creates one per variant when an Offer that selects it is saved, so a campaign set up there has one package per variant and a separate Offer for each Buy 1/2/3 tier. Package Retail Price/Quantity fields and multi-unit packages exist on older campaigns that have the legacy **Enable Package Retail Price & Quantity** setting on (see the "Older Campaigns" section of [Campaign Products](https://docs.nextcommerce.com/docs/apps/campaigns-app/build-campaign-packages)), but assembly should not introduce them for new tier pricing.

## Offer Application Surfaces

CampaignSpec may declare checkout-level offer application behavior through
`funnels[].pages[].exit_intent` and `funnels[].pages[].promo_code_input`.
Treat these fields as intent for runtime checkout surfaces, not as separate
pricing models:

- `exit_intent.offer_ref_id` points at the configured campaign Offer.
- `exit_intent.offer_code` is the voucher/promo code the runtime should apply
  when the shopper accepts the pop.
- `promo_code_input.offer_ref_id` points at the configured campaign Offer.
- `promo_code_input.offer_code` is the voucher/promo code the runtime should
  accept through the manual entry surface.
- optional `notes` fields are build/QA implementation notes. Durable popup
  copy, CTA labels, placeholders, success labels, and active labels belong to
  the source design or selected template, not the Spec.

Build should wire the selected starter-template checkout so the accepted offer
is applied through the Campaign Cart SDK/Campaigns API path. Do not hardcode
discount math, mutate static price literals, or treat the pop as an alternate
bundle model. After the code is active, bundle selectors, totals, order summary,
and discount rows should render from SDK/API state.

Code-specific presentation belongs in SDK conditionals, for example:

```html
<span data-next-show='cart.hasCoupon("FREESHIP")'>Free shipping applied</span>
```

A promo-code box accepts a shopper-entered code and asks SDK/API to validate and
apply it; it does not own pricing truth. When `promo_code_input.enabled` is
declared, build should preserve or create the template/source promo-code surface,
wire it to the mapped `offer_code`, and record the implementation decision in
the assembly report.

## Assembly Rules

- Landing and presell pages should preserve prepared HTML when it is a real standalone design. Use page-kit passthrough structure, inject the SDK/config requirements, and repoint CTAs into the CampaignSpec flow.
- **Pre-checkout pages must ship the same SDK bootstrap as the checkout layout.** Presell and landing pages are SDK `page_type: product`; they need `config.js` (before the loader), the `campaign-cart@v{sdk_version}/dist/loader.js` module script, and the `next-funnel` + `next-page-type` meta tags — not just inert `data-next-*` attributes. Without the loader the SDK silently no-ops: `data-next-hide` conditional visibility (`param.banner` / `param.seen`), `utmTransfer` UTM/query carry-through to checkout (top-of-funnel ad attribution), and SDK analytics never fire. Treat `param.banner` / `param.seen` visibility and `utmTransfer` as standard pre-checkout wiring, not per-campaign discoveries. Doctor enforces this with `built_output.pre_checkout_sdk_bootstrap`.
- **Every page names the same campaign.** A page borrowed from another funnel (a copied upsell or receipt) must not keep the other campaign's `next-api-key` / `config.js` API key, `next-funnel` meta, or `setAttribution({ funnel })` call; the SDK reads these per page and reconciles nothing, so the order lands on or attributes to the wrong campaign with no visible error. Doctor blocks this, unwaivably, with `built_output.campaign_identity` (one error per drift, naming both files and both values).
- **SDK markup must do what it says.** `data-next-checkout` goes on the `<form>`; `data-next-checkout-field` values are the SDK's fixed names (`fname`, `lname`, `postal` — never `firstName`, `lastName`, `zip`; on an SDK 0.5 pin the API names `first_name`, `last_name`, `line1`, `line2`, `state`, `postcode`, `phone_number` too); an `add-to-cart` button linked by `data-next-selector-id` needs a selector with that id and that selector in `select` mode (swap mode plus the button writes the cart twice); every `data-next-upsell-action` sits inside its `data-next-upsell` container, on any page type; one default-selected card per selector; single-brace tokens inside SDK templates; the page type in `<meta name="next-page-type">` (`upsell` on every upsell offer page), never only in a `data-next-page-type` attribute. Doctor enforces the first five as blockers and the last three as warnings under `built_output.sdk_markup` (codes `SWAP_WITH_ADD_TO_CART`, `CHECKOUT_NOT_FORM`, `WRONG_FIELD_NAME`, `MISSING_SELECTOR_ID_MATCH`, `ORPHANED_UPSELL_ACTION`, `DOUBLE_SELECTED`, `TEMPLATE_DOUBLE_BRACE`, `PAGE_TYPE_ATTRIBUTE`, `UPSELL_PAGE_TYPE_MISSING`). On an SDK 0.5 pin, a 0.4 feature that 0.5 removed is a warning under the same check (`REMOVED_IN_SDK_05`). On a pin below 0.5.0, 0.5-only markup (`data-next-field`, `data-next-action="acceptUpsell"` and the rest) blocks (`SDK_05_MARKUP_ON_04_PIN`): pin 0.5.x or use the 0.4.x spelling the message names.
- **Campaign scripts must parse.** A hand-edited script with a stray or missing bracket throws a `SyntaxError` on every page that loads it, and nothing in it runs. Doctor parses every campaign-owned `.js` file a built page loads by a local `<script src>` and blocks, unwaivably, with `built_output.script_syntax.parse_failure`, naming the file, line and column.
- Checkout, upsell, downsell, and receipt pages should preserve starter-template SDK contracts while keeping the campaign/source visual language. Treat starter templates as the reference for required `data-next-*` controls and wiring, not as a mandate to carry their visual chrome into the final campaign.
- If source HTML declares SDK-owned zones such as `data-commerce-zone="checkout-form"` or `data-commerce-zone="order-summary"`, keep the selected starter-template family's SDK wiring for that zone (the checkout form, bound fields, payment submit and cart summary). The wrapper and page composition around it stay source-owned; do not add family class names to the campaign's own layout to satisfy QA.
- If `context.theme` names a generated `brand-theme.css`, copy it into campaign assets and load it after `next-core.css` on checkout, upsell, downsell, and receipt pages. When `context.theme.generated.fonts_css_path` names a `brand-fonts.css`, copy it beside the brand layer and load it on the same pages, so headings and body copy use the design's faces (`record theme` refuses a styled page that skips it). Generated brand-theme v0 is root-variable-only; do not use it as permission to edit SDK-owned selectors or runtime structure.
- Buy-more-save-more selectors should use selected quantity plus Offer-aware price displays. Do not swap in stale package-per-tier IDs unless the CampaignSpec explicitly represents an older campaign that still owns separate packages for each option.
- SDK routing meta tags should be emitted as campaign-root paths, for example `/campaign-slug/upsell/`, even when the CampaignSpec source value is slug-relative like `upsell/`.
- One-time prepurchase/order-bump packages outside the main bundle should default to fixed quantity and fixed line total display unless the spec explicitly requires syncing quantity with the main bundle.
- Checkout exit-intent pops and promo-code inputs are protected offer application surfaces. Preserve/apply the selected family's SDK coupon/voucher hooks; skin the shell and copy around them.
- Any source element dropped because the spec does not support it, such as PayPal when `available_payment_methods` excludes PayPal, should be recorded in the assembly report for polish.
- After page-kit build, doctor checks rendered local script references plus rendered package and shipping refs against the CampaignSpec. Missing built scripts, stale package IDs, stale shipping IDs, and unavailable package refs must be fixed or intentionally blocked before QA.
- Browser QA opens SDK-owned runtime pages once as a shopper and once with `?debugger=true`. The debugger pass should prove the Campaign Cart debugger overlay and selector controls mount without changing the normal checkout/test-order flow.
- Browser QA also checks template-family commerce structure when the family contract declares machine-checkable selectors. It checks what the checkout does, not family class names: a missing family shell selector (a wrapper or column class, or the shipping field row marker) is a warning when the checkout form, its bound fields and a visible total all pass, and a failure when any of them does not. On a checkout the build recorded as keeping the campaign's own markup (`commerce_shell_adoption=sdk_surfaces_preserved`, page mapped to a source file), that missing shell is information only: the form, its bound fields, a visible total and the SDK selectors decide the row. A missing SDK selector is always a warning-severity failure. See [QA and test orders](qa-and-test-orders.md).

## Synthetic Campaigns

For AI-generated or synthetic campaigns, the static source page can be used to
exercise the design-to-page-kit path, but SDK checkout still needs a Campaigns
App campaign, store URL, packages, shipping/payment configuration, and an SDK
origin that can load the campaign API key. Localhost on any port is available for
Development-domain SDK checks, but a non-localhost preview/production origin must
be allowlisted. If the evaluator has no natural merchant/store,
reuse a designated test store and record that choice. Otherwise mark checkout,
receipt, and test-order QA as blocked instead of debugging an SDK loading state
as if it were a page-kit build failure.

## Not Full Automation

This repo improves first-run success. It does not yet prove a campaign is live-ready.

Campaigns OS proof is not merchant launch readiness. Before launch, confirm the
production storefront URL, live payment methods, shipping markets, legal/support
URLs, analytics expectations, and merchant-side configuration.
