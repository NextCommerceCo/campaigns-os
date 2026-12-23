# Template Family Contracts

> Deciding whether a design should even *be* a family? See
> [Template Family vs Figma-extraction vs Hybrid](./template-vs-extraction-decision.md).

Campaigns OS treats starter-template family contracts as deterministic build,
doctor, polish, and QA inputs. The commerce structure contract lives in
`contracts/commerce-surface-catalog.json`; the brand/residue/pricing/exit-pop
contract for each promoted family lives in
`contracts/template-brand-contract.<family>.v0.json`.

Every promoted catalog family must declare:

- supported pages and required SDK anchors
- brand-theme insertion point after `next-core.css`
- starter color/logo/payment residue to detect
- pricing presentation modes and forbidden CSS price hiding
- bundle picker, order-bump, upsell/downsell, and exit-pop behavior
- QA selectors and invariants used by browser QA

## Certification freshness

Certified is not the whole story when picking a family: certification evidence
is captured against a specific Campaign Cart SDK release, and **an older
evidence record is not current certification.** The catalog snapshot vendors
each family's last-verified SDK version as a per-family `verification` block —
copied by `scripts/refresh-starter-template-catalog.mjs` from the starter
repository's `template-verification.json` at the same pinned
`_synced_from_sha` commit as the rest of the snapshot, never fetched live.

The surfaces an operator already reads say both halves — which SDK the family
was last verified against, and which SDK is current:

- the certified-template gate in `start`/`prepare-build` prints the family's
  freshness line when it accepts a certified family;
- `doctor` reports current freshness under `ready`, and surfaces a stale or
  unrecorded verification as an `assembly.template_certification.freshness`
  warning;
- the standardization report's identity block carries a
  `Certification freshness:` line per root.

"Current SDK" here is the newest released SDK the vendored contracts record:
the semver maximum over the SDK support policy's
`provenance.latest_known_release`
(`contracts/campaign-cart-sdk-support-policy.v0.json`) and every family
verification record on the catalog snapshot. The campaign's own pinned
`sdk_version` is a separate question, owned by the `page_kit.sdk_version`
checkpoint. A family whose verification lags the current SDK stays buildable —
freshness is exposure, not a new gate — but treat it as pending
re-verification, not as currently certified against the SDK you are shipping.
Families with no verification record on the snapshot (for example
privately-sourced families) report freshness as unknown.

## Private families

A private family is certified the same way as a public one (a catalog entry
plus a brand contract), but its contract does not live in this repository.
`contracts/private-template-sources.json` names only the family, the private
repository, the package name it installs under, and the contract file's path
inside it. The family's description, selectors and rules stay in the private
repository, and campaigns-os reads them at run time without copying them here.

A run finds the contract in the first of these places that has it:

1. `PRIVATE_TEMPLATE_SOURCES_ROOT`, when set: the parent directory of a
   checkout of the private repository. Nothing else is tried.
2. The private repository installed as a package next to campaigns-os, for
   example `npm install --save-dev git+ssh://git@github.com/<org>/<repo>.git`
   in the campaign repository or the workspace that installs campaigns-os.
   campaigns-os looks for `node_modules/<package>/` from the working directory
   upward, then from its own install. The package is used only when its
   `package.json` `repository` names the allowlisted repository and the
   installing lockfile does not record it as fetched from the public npm
   registry; otherwise it is skipped and the not-found error says why. The
   check stops a same-named package from standing in by accident; it is not
   a defence against the repository running campaigns-os, which owns its
   `node_modules` and could write a matching `package.json` by hand. The
   installing lockfile pins the contract version. The private repository's
   `package.json` should pack only its contracts and declare its
   `repository`.
3. A checkout of the private repository beside a source checkout of
   campaigns-os.

When none has it, `start` refuses the family as uncertified and doctor reports
it as unknown, with a message naming all three. Hosted CI without access to the
private repository cannot certify a private family; that is the intended
boundary.

A brand contract may declare what a shared payment-chrome asset pictures with
`default_residue.payment_chrome.asset_methods`, keyed by the same paths as
`assets[]`: `{"images/upsell-payment-logos.svg": ["paypal"]}` says the strip
shows PayPal and no other contract method, so residue QA attributes it to
PayPal only. An asset listed with `[]` pictures none of the contract's methods.
Without an entry, an asset whose file name names no method counts as residue
for every unsupported method. The shared commerce contract carries this entry
for the starter strip. An entry describes the file as shipped: where the
contract records its `asset_sha256`, a copy that was edited or cannot be read is
still judged for every unsupported method: a strip edited to name Klarna counts
as Klarna, and one redrawn without the name goes to manual review.

## Page IDs and page types are different namespaces

Two vocabularies in these contracts look identical and are not:

- **Page type** — the authoring `page.type` from CampaignSpec, enumerated in
  `campaign-spec/types.ts` and `schemas/campaign-spec.v5.schema.json`:
  `presell`, `landing`, `select`, `checkout_step`, `checkout`, `upsell`,
  `downsell`, `thankyou`. This is what the `page_types` lists in
  `template-brand-contract.*.json` are matched against at QA time, with two
  projections: `thankyou` is matched as `receipt`, and `checkout_step` as
  `checkout`, whose surface it renders.
- **Page ID / family page slot** — author-chosen page identifiers and the
  family's own page vocabulary. `supported_pages` and
  `required_sdk_anchors` are keyed in this namespace, which is why they legally
  contain entries such as `information`, `shipping`, `billing` and `receipt`
  that are not page types at all. `commerce_owned_pages` in the slot manifests
  is likewise a list of page IDs (`upsell-mv`, `variant-picker`).

The distinction matters because a `page_types` entry naming something outside
the authoring enum does not error — it silently never matches. That is exactly
how the selector step lost its residue coverage before `select` became a real
page type (#207). The drift gate is the page-type enum test in
`campaign-spec/test/schema-conformance.test.ts`.

### The `select` page type

`select` is the bundle-selection step of a two-step family: a template-owned
commerce page where the shopper picks a package before checkout. It is
deliberately not `landing`. A landing page is design-source-owned and carries no
SDK cart selection, so commerce gates — brand-theme load order, logo and
computed-style residue, bump pricing — apply to `select` and not to `landing`.
Its forward link resolves like every other page's, from whichever routing
field it declares (`campaign-spec/routing.ts`) — page type does not gate
routing for any type.

### The `checkout_step` page type

From CampaignSpec 5.0, `checkout` means the page that takes payment. A page
with a checkout form that collects details and moves on without placing an
order is `checkout_step`: `shop-three-step`'s `information` and `shipping`
pages, ahead of `billing`, the Checkout. Its form carries
`data-next-checkout-step` (its next page, from frontmatter `next_step`) and
`data-next-step-number`, and its `next-success-url` (from frontmatter
`next_url`) is the Checkout's post-payment destination, so an express order
placed on a step lands on the first upsell. QA submits each step and
asserts it lands on the step's declared next page before paying on the
Checkout. A 4.2/4.3 spec that typed every step `checkout` is retyped on read.

## Main-cart entry

A shopper can only place an order if something is in the cart when they reach
the Checkout. The spec says what goes in the cart through the package entries
on each page (`page.packages[]`), and three booleans on an entry set its role.
There is no `role` field.

- **Main-cart package**: an entry with neither `is_upsell: true` nor
  `is_order_bump: true`. This is the package the shopper buys.
- **Bump**: an entry with `is_order_bump: true`, or `is_upsell: true` on a
  checkout page, which is how real exports mark bumps. The two flags are read
  as one signal. A bump is added on top of a main-cart package and never
  fills the cart by itself.
- **`default_selected`** says which main-cart entry a selector starts on. It
  never changes an entry's role.

Every path from an entry page to a Checkout must pass at least one page that
carries a main-cart entry. Any page on the path up to and including the
Checkout counts: a `select` page's bundle picker, a landing page's package
cards (`shop-single-step` populates the cart this way), a `checkout_step`, or
the Checkout's own selector. Entries on upsell, downsell and thank-you pages
are post-purchase offers and never count. The check follows the spec's
routing fields; it never reads page order or page names.

The CampaignSpec rule `CheckoutPathHasPackages`
(`campaign-spec/rules/checkout-path-has-packages.ts`) enforces this at spec
validation, so Map Builder, `start` and `doctor` all report it. It is an error,
or a warning when `build_scope.mode` is `partial` (a page outside the build may
fill the cart). The canonical CampaignSpec fixture of every certified family
passes it; `campaign-spec/test/rules/checkout-path-has-packages.test.ts` proves
that. `qa resolve` is unchanged: `resolvePayload.ok` stays unconditional.

## Inventory Matrix

| Family | Pages | Bundle Picker | Order Bump | Upsell/Downsell | Exit Pop | Key QA Invariants |
| --- | --- | --- | --- | --- | --- | --- |
| `apollo` | landing, presell, checkout, upsell, receipt | Tiered selector with `data-next-bundle-selector` / `data-next-bundle-card` and product/classic/tile card dispatch | Selector-area `bump-check03.html` plus form-section bump variants; remove without prepurchase packages | Bundle stepper, tier pills, and tier cards; visible price above accept CTA | Include exists but is not default; strip unless CampaignSpec maps `exit_intent` / `promo_code_input` | Apollo checkout shell, selected bundle card/tile, visible prices, branded logo |
| `apollo-mv-single-step` | landing, presell, checkout, upsell, receipt | Single-page configurable MV selector with `variant_slots` and slot personalization support | Optional selector-area/form-section bumps; sync through the declared MV package/product contract | MV and bundle upsells; visible price rows | Include exists but is not default; strip unless CampaignSpec maps an offer/code | Apollo MV checkout shell, slot anchors, selected card state, visible prices, branded logo |
| `olympus` | landing, presell, checkout, upsell, receipt | Tiered cards with `data-next-bundle-selector` / `data-next-bundle-card` | `bump-check01.html` / `bump-switch01.html`; valid only with prepurchase packages | Bundle stepper, tier pills, and tier cards; visible price above accept CTA | Include exists but is not default; strip unless CampaignSpec maps `exit_intent` / `promo_code_input` | `.checkout-wrapper`, `.submit-button`, `.os-card.next-selected`, visible `.price-wrapper`, branded `.brand-logo` |
| `limos` | landing, presell, checkout, upsell, receipt | Quantity-stepper single offer with `data-next-bundle-qty-for` | Optional bump variants; remove without prepurchase packages | Offer and bundle-tier includes; visible price above accept CTA | Default checkout include; strip or wire SDK coupon path when CampaignSpec has no offer surface | Limos checkout shell, `.submit-button`, visible `.price-wrapper`, branded `.brand-logo`, no ungoverned `.exit-intent-popup` |
| `demeter` | landing, presell, checkout, upsell, receipt | Editorial tier cards with `data-next-bundle-card` | Side-summary bump variants; remove without prepurchase packages | Offer and bundle-tier includes; visible price above accept CTA | Include exists but is not default; strip unless CampaignSpec maps an offer/code | Demeter checkout shell, `.submit-button`, selected card color, visible prices, branded logo |
| `shop-single-step` | landing, presell, checkout, upsell, receipt | No default tier picker; cart summary/payment shell is protected | `bump-check02.html`; remove without a bump package | Shop upsell includes; visible price above accept CTA | Include exists but is not default; strip unless CampaignSpec maps an offer/code | Shop checkout shell, payment geometry, `.cart-price`, visible upsell price, branded logo |
| `olympus-mv-single-step` | landing, presell, checkout, upsell, receipt | Single-page configurable MV selector with `variant_slots` | Optional bump variants; no line-total sync unless specified | MV and bundle upsells; visible price rows | Include exists but is not default; strip unless CampaignSpec maps an offer/code | MV checkout shell, slot anchors, selected card state, visible prices, branded logo |
| `olympus-mv-two-step` | landing, presell, select, checkout, upsell, receipt | Select page chooses cart/package; checkout resolves MV slots | Optional bump variants; no line-total sync unless specified | MV and bundle upsells; visible price rows | Include exists but is not default; strip unless CampaignSpec maps an offer/code | Select + checkout structure, slot anchors, selected state, visible prices, branded logo |
| `shop-three-step` | landing, presell, information, shipping, billing, upsell, receipt | No checkout bundle picker; multi-step shop flow | No promoted order-bump contract yet | Inline refs plus mapping hints until fully promoted; replace both | No promoted include; copied exit widgets are residue unless CampaignSpec maps an offer/code | Dynamic shipping via `window.next.getShippingMethods()`, billing payment shell, visible upsell price, branded logo |

## Pricing Rules

Declared pricing modes are `full_price`, `compare_at_current`,
`unit_price_plus_total`, `savings_badge_amount`, and
`code_discounted_post_checkout`. Legacy aliases in older templates map to these
contract modes.

If no offer, voucher, compare-at value, or code-discounted post-checkout state
governs an order bump, upsell, or downsell, render `full_price` only. Do not
show identical struck-through/current prices, and do not hide unwanted price
rows with campaign CSS.

## Placeholder Text & Demo-Asset Residue

Two residue surfaces keep a build from silently shipping template placeholders:

- **`qa_inspection.placeholder_text_residue`** (declared in
  `shared-commerce`, inherited by every family): literal placeholder copy —
  `Lorem`, `lorem ipsum`, `Placeholder`, `TODO`, `Product Name`, and the
  starter's own icon-grid placeholders `Benefit one` … `Benefit four` — matched on
  word boundaries, case-insensitive. Doctor warns on the **visible text** of
  built HTML (tags, attribute values, `<script>`/`<style>` bodies and comments
  stripped, `alt` text kept), the same surface the browser gate reads — so an
  `<input placeholder="…">` hint or a `data-*` hook never trips it. Browser QA
  **fails (blocker)** on any match in rendered page text, and this blocker is
  fixed — a theme-gate waiver that softens color residue does **not** excuse
  placeholder text. On an all-template, as-is build, matches are warnings in
  both doctor and QA: "Starter placeholder text remains because this build uses
  every mapped page as-is. Review the demo content before publishing." The QA
  row remains `fail` with severity `warn`, so the recorded gate reports the
  finding and the verdict is `ready_with_exceptions`. A family may override the term set.

  The browser verdict outranks the static scan on the build it judged. `qa
  run` records the gate outcome on the Assembly Report's `stages.qa.evidence`
  (`gates.placeholder_text_residue` beside `source_build_fingerprint`); while
  `stages.assembly.build_fingerprint` still equals that fingerprint, doctor
  reports any remaining static hit as a ready line ("browser residue gate
  passed on this build") instead of a warning, and `next` drops the
  replace-placeholder-text action. A rebuild moves the fingerprint and the
  warning returns until QA runs again; a failed or never-run gate never
  demotes anything. An all-template, as-is build keeps the warning even after
  a recorded pass.
- **`demo_assets`** (declared per family; arrays replace on `extends`): the
  template's own demo placeholder assets. `assets` lists demo-asset paths (e.g.
  `images/1x1_1.svg`); a real asset reference to one of them surfaces as a
  **warning** that tells the agent to re-skin rather than ship placeholders —
  not a blocker. The asset list is the whole vocabulary of this key.

## Exit-Pop Rules

Exit-pop and promo-code widgets apply offers; they do not own pricing truth. If
CampaignSpec checkout pages do not declare `exit_intent.enabled` or
`promo_code_input.enabled`, default or copied exit-pop widgets must be stripped
or reported as residue. If CampaignSpec does declare the surface, the widget
must apply the mapped code through the SDK/API coupon path and render applied
state through SDK conditionals such as `cart.hasCoupon("CODE")`.
