# Changelog

Notable supported-surface changes are recorded here.

## [1.72.3+agent.1] - 2026-12-26

### Fixed

- The demo-key refusal in `doctor` and `qa run` tells you to put the merchant campaign's own key in `src/<slug>/assets/config.js` first, and offers `npm run config` only for an interactive terminal. Without one, that command can exit successfully and leave the demo key in place. What is refused does not change (#701).

## [1.72.3] - 2026-12-24

This release makes doctor, QA and test orders work on funnels written in Campaign Cart SDK 0.5 markup, and publishes the sections on `main` since 1.72.2 (`1.72.2+agent.1` to `agent.11`). No command or flag is added or removed. A funnel nobody changed can get another result than on 1.72.2: `doctor` and `qa run` refuse pages that still carry a starter demo campaign key, `--select-package` picks an older bundle card by the quantity it sells, and a server error on the order create no longer counts as "no order was created". To take it, pin `@nextcommerce/campaigns-os@1.72.3` and refresh the installed skills to `1.72.3+skills.1`.

### Fixed

- Test orders run on landing pages, split checkouts and plain pay buttons written from the SDK 0.5 guide. An accepted offer is compared with what the order was charged for, and a test order goes out only with the packages and quantities that were picked, or not at all (`1.72.2+agent.11`, #854).
- `browser-commerce-structure` judges a checkout copied from the campaign's own design by whether it works, an unedited family script from an earlier starter commit is no longer reported as a campaign edit, and `page-kit sync` clears a starter demo value for a field the CampaignSpec sets to `null` (`1.72.2+agent.10`, #853).
- `start`, `prepare-build` and `build` regenerate a design package that only a design or page change made stale without `--force` (`1.72.2+agent.10`, #853). Their notes in `contracts/effects.v1.json` now say so.
- Doctor and QA read SDK 0.5 selectors, price queries, order bumps and receipt lists. A page whose SDK 0.5 prices were never compared reads `incomplete`, no longer `pass` (`1.72.2+agent.8`, #848).
- QA reads an SDK 0.5 price display as filled when the page was written with the very price the SDK computes (`1.72.2+agent.5`, #842).

### Changed

- `doctor` and `qa run` refuse pages bound to a starter template's demo campaign key: nothing checked on them is proof about the merchant's campaign (`1.72.2+agent.4` and `agent.8`, #841, #848).
- The starter catalog, family script reference and certified fixtures follow the starter templates to Campaign Cart SDK 0.5.3, and `compatibility.json` names it (`1.72.2+agent.9`, #851).
- `spec derive` results carry `record_spec_required`, which `after-edit --yes` reads (`1.72.2+agent.1`, #838). `doctor` and `spec derive` share one live campaign read (`1.72.2+agent.2`, #839).
- The quickstart sets up payments first, then the campaign, then the Map (`1.72.2+agent.3`, #840).
- Browser checks run on Playwright 1.66.0 (#850).

### Removed

- The `contribution-intake` skill is retired with no replacement (`1.72.2+agent.7`, #849).

## [1.72.2+agent.11] - 2026-12-23

### Fixed

- Test orders run on pages written from the SDK 0.5 guide: a landing page with a selector or an `addItem` button, a split checkout with `data-next-step` and `data-next-go`, and a checkout form that ends in a plain pay button, which the `order_submitted` step then names. A checkout where QA finds no pay button is reported as never submitted, no longer as submitted with an unknown outcome (#847).
- A server error (5xx) on the order create no longer counts as "no order was created". The store may have kept the order, so QA does not submit again and asks for a check first. When a re-run fails too, the row reports what the re-run did.
- A test order for two or more units picked before the checkout, on an earlier page or through a `forcePackageId` link, is no longer blocked as "displayed but never charged" when the order charges exactly that quantity. An order that charges the picked product a second time fails, and the row names both quantities. A pick that waits in a `data-next-defer` selector is left out when the clicked button or link does not use it. An order that charges another quantity is judged as before: a single unit is noticed only by the total the checkout shows.
- Doctor and QA accept an SDK 0.5 page that names its next page with `data-next-go`, or with a link when the page takes no order, in place of the routing meta tag. A page that names no next page, or another one, is still reported. When the CampaignSpec leads to another site, the page has to name that full address. QA's main-button check reads the `data-next-go` of an `addItem` button too (F-269, #847).
- On SDK 0.5 pages QA checks that an accepted offer is the one the order was charged for: another item, another quantity or a further paid upsell fails the test order, a free gift does not. The offer is read from the SDK, so a package id that older markup left on the page no longer counts. When the reply to the accept is lost as the page changes, QA reads the order again before it calls the accept unverified. An accept that goes to another order than the one this checkout created fails (#846).
- An offer that the Campaigns API sends with an empty package list no longer makes doctor call a saved CampaignSpec out of date. `spec derive` keeps the offer's packages, and a `--test-order tiers` run still names the quantities it did not order.
- `qa run` starts no test order when it finds a starter demo campaign key, and the demo-key blocker says so. A demo key given by hand to a `--legacy-api-test-order` run stops that order too (#701).
- The starter templates' payment logo strip no longer counts as Klarna: it shows cards and PayPal. A strip edited to name Klarna still does (F-268).
- `--select-package` on a landing page finds a package that a button or a `forcePackageId` link adds beside others, at its own quantity. With several offers on the page it takes the one that sells the package alone, and without a quantity the one that sells a single unit. When a button's next page has a `forcePackageId`, the packages named there count and not the button's own.
- `--select-package` reads an older bundle card by its `data-next-bundle-items`, times its `data-next-quantity`. A card that sells its items twice is picked for two units, no longer for one, and on a landing page a card needs no `data-next-package-id` to be found. A card whose pick waits for an add-to-cart button of its own (`data-next-selection-mode="select"`, on a checkout also `data-next-defer`) is refused by name, on a landing page and on a checkout: the order would hold what was picked before. On a checkout whose own script adds the pick, `--cart` still picks it.
- On a landing page a hidden button or link is used only when nothing visible fits, with or without `--select-package`. A button whose fitting card is hidden comes last too. After a card is picked, the checkout button chosen before is pressed and never another one in its place: a link that comes or goes above it no longer moves the click, and the step fails when the pick takes the button off the page or lays something over it. A control with `visibility: hidden` is no longer clicked by force: that pressed whatever lay in its place, and could order another package.
- A test order no longer takes a `type="submit"` button in a coupon or newsletter form for the checkout's pay button, nor one in a `data-next-coupon` block for the pay button or a checkout step's Continue button, and never presses a wallet button on the way to the checkout form. On SDK 0.5 pages, too, an empty cart is now refused before the pay button is pressed.

## [1.72.2+agent.10] - 2026-12-22

### Fixed

- `browser-commerce-structure` judges a checkout copied from the campaign's own design by whether it works: the checkout form, its bound fields, a visible total and the SDK selectors. A starter family wrapper or column it never had is listed as information only, where it used to read `warn` or `fail`, and a failed row now names what is broken. QA reads a checkout as design-copied when the build recorded `commerce_shell_adoption=sdk_surfaces_preserved` and the packet maps the page to a source file; every other checkout is judged as before (F-252).
- Doctor's family script check no longer reports an unedited script as a campaign edit when the campaign was scaffolded from an earlier starter commit. The bundled family script reference now keeps every version starter main has had of each certified family's scripts, each with the commit that introduced it. A copy of any of them is unedited, and the ready line names the starter commit it matches; any other copy of a script the family still has is diffed against the closest version. The reference stays `family-script-reference/v0` with two added lists, `versions[]` and `retired_scripts[]` (F-253).
- `start`, `prepare-build` and `build` no longer need `--force`, or a hand delete, after a design fix. A plain rerun regenerates a Design Source Package that an earlier run synthesized and nobody has changed since, when only the design source or the CampaignSpec pages moved, or a first template family was chosen. It says so on stderr and reports mode `regenerated`. Replacing the recorded campaign, template family or built-first pages still takes `--force`, and a package that was edited or supplied by a person is never overwritten (F-254).
- `page-kit sync` clears a starter demo value when the CampaignSpec sets that `campaign.store_*` field to `null`, as it already did for `""`. The starter's demo links and phone number used to stay in `_data/campaigns.json` until someone deleted them by hand. A real value is kept and reported in `spec_empty_not_applied[]`, an absent field still means "not provided", and `campaign.store_url` is still required. Doctor names the blank fields as "Empty per the CampaignSpec" (F-256).
- Bundled skills advance to `1.72.2+skills.6`: `next-campaigns-build` says when to record `commerce_shell_adoption=sdk_surfaces_preserved`, and `next-campaigns-qa` explains the information-only result. An agent that loaded an earlier revision should start a fresh session.

## [1.72.2+agent.9] - 2026-12-16

### Changed

- The vendored starter catalog, family script reference and certified fixtures follow the starter templates to Campaign Cart SDK 0.5.3 (`campaign-cart-starter-templates` `45c1ddb`), and the support policy records 0.5.3 as `latest_known_release`.
- Doctor's raw cart placeholder check accepts pages pinned to 0.5.3, whose token renderers are unchanged from 0.5.2.
- `next-campaigns-sdk-bump` gains a 0.5.3 row in its known-changes table; bundled skills advance to `1.72.2+skills.5`.

## [1.72.2+agent.8] - 2026-12-11

### Fixed

- `doctor` `built_output.upsell_selector_scope` inspects Campaign Cart SDK 0.5 `data-next-selector` containers on built upsell and downsell pages alongside 0.4 `data-next-bundle-selector` containers, blocking unscoped 0.5 selectors that omit `data-next-defer` (#844).
- `qa` commercial parity explicitly reports `commercial-parity:incomplete:sdk_05_query_price_not_compared` (`status: "incomplete"`, `coverage_complete: false`) when a matched page binds prices through SDK 0.5 `data-next-query` with zero governed `data-next-display` prices compared, rather than reporting `pass` (#846).
- `qa run` recognizes SDK 0.5 markup across its browser and test-order checks: `[data-next-selector]:not([data-next-defer])` on the checkout selection-surface probe, `data-next-query` price bindings on upsell and checkout price visibility checks, standalone `[data-next-option][data-next-items]` order bumps and selector option cards under `--cart` / `--select-package`, and `[data-next-each="order.lines"]` receipt line lists (#847).
- `doctor --built` refuses built merchant pages bound to a starter-template demo campaign key (`built_output.campaign_identity.demo_key_bound`) while allowing raw starter family renders (`_site/<family>/`) carrying that family's own demo key (#701).
- Bundled skills advance to `1.72.2+skills.4` with `data-next-selector` / `data-next-defer` upsell guidance in `next-campaigns-os`.

## [1.72.2+agent.7] - 2026-12-09

### Removed

- The `contribution-intake` skill is retired with no replacement. It filed proposals about the agent surface on this repository's tracker, which now takes pilot blockers only, so its trigger misled. It leaves `skills.json` and the bundle, `skills.json` records it under `retired_skills`, and `contracts/reserved-skill-names.json` reserves the name. `install-skills` removes this repository's installed copy from each platform directory it is run for (it leaves anything else under that name alone) and reports it as `retired` with no replacement. A bare `install-skills` covers Claude only, so run `tooling status` and use the `install-skills --platform <platform>` command its refresh action names for each platform that still holds a stale copy. `AGENTS.md` no longer routes "the agent surface should…" to it.

### Changed

- `next-campaigns-sdk-bump` asks about test orders once, the same way throughout, as `next-campaigns-qa` does. Its opening, Approval gates, step 1 and the 3-D Secure order all follow an answer the developer already gave for the same live slugs and orders. If there is none, the skill asks once before the first test order, with the full list: live slugs, the orders on each, the vendors that receive them, and the gateway test-mode check when a 3-D Secure order is planned. It asks again only if a slug, order or vendor is added. Pushes and the pull request are still approved one by one.
- Bundled skills carry revision 1.72.2+skills.3: an agent that loaded an earlier revision should start a fresh session.

## [1.72.2+agent.5] - 2026-12-06

### Fixed

- `qa run` reads an SDK 0.5 price display as filled when the page authored the very price the SDK computes. The 0.5 SDK rewrites a display only when its text differs, so such a fallback never changed and read as `package_price_not_filled`, leaving commercial parity incomplete on upsells whose authored bundle price was already correct. QA now records which price displays the Campaign Cart script (`/campaign-cart@<ref>/`) read to compare with its own value, and counts those as written. A display no SDK code read still stays a placeholder, and a read by any other script does not count.

## [1.72.2+agent.4] - 2026-12-04

### Changed

- Packet-mode `doctor` and `qa run` refuse pages bound to a starter-template demo campaign key, listed in the new `contracts/demo-campaign-keys.v0.json`. Such a page runs against NEXT's demo campaign, so nothing checked on it is proof about the merchant's. Doctor blocks with `built_output.campaign_identity.demo_key_bound`, and with `campaign.api_key_demo` when the packet or CampaignSpec names a demo key as the campaign's key. QA blocks with `demo-campaign-key:<page_id>` (the page declares one), `demo-campaign-key-sent:<page_id>` (the SDK sent one) and `demo-campaign-key:expected`. `doctor --built` on a raw family render does not refuse it, so the certified-family checks are unchanged (#701).

## [1.72.2+agent.3] - 2026-12-04

### Changed

- The quickstart states the setup order: the store's payment gateway group, then the campaign, then the Map. A Map is saved only once its campaign has packages, so a funnel plan agreed before payments are set up lives in the campaign brief until then (#712).

## [1.72.2+agent.2] - 2026-12-04

### Changed

- `doctor` and `spec derive` prepare their live campaign read through one helper, `readBuiltCampaignForPacket`: the packet workspace, the built `_site/<route>/` check and the single read with the campaign body kept. Each command keeps its own `--no-live-refs` and applicability checks in its own order. No change in what is read or sent (#772).

## [1.72.2+agent.1] - 2026-12-04

### Changed

- `spec derive` results carry `record_spec_required`: `true` when the planned or applied change leaves the derived spec to bind with `record spec` (a field changed and the Assembly Report was loaded). `after-edit --yes` reads this field, not the wording of `next`, to decide whether to run `record spec`, so a change to that recommendation text can no longer change whether the spec is bound (#771).

## [1.72.2] - 2026-12-04

This release makes QA's checks prove Campaign Cart SDK 0.5.2 funnels instead of reporting them `incomplete`, and publishes the sections on `main` since 1.72.1 (`1.72.1+agent.1` to `agent.4`). On 1.72.1 every certified 0.5.2 funnel's commercial parity read `incomplete`, a euro funnel's test orders were blocked by a misread decimal-comma total, and a checkout written in 0.5 markup skipped the order-display check and failed the structure check. Additive: no command or flag changes. In the verdict, `commercial.unresolved_money_claims` now counts unresolved money claims by kind and reason in place of `unresolved_money_claims_reason`, and the checkout display evidence can carry `cart_lines_unpaired`. To take it, pin `@nextcommerce/campaigns-os@1.72.2` and refresh the installed skills to `1.72.2+skills.1`.

### Fixed

- QA's price check compares `package.price` and selected-tier `bundle.<id>.price` displays on SDK 0.5 pages, which never mark a written display `display-visible`, and prices an upsell's tier cards for quantities the CampaignSpec does not declare, so each tier is compared instead of reading `no_single_exact_row` (`1.72.1+agent.1`, #833).
- QA's order-total check reads a total printed with a decimal comma ("63,98 €"), which blocked every test order on a euro funnel, and matches an ambiguous "1.234" under either reading (`1.72.1+agent.2`, #834).
- QA commercial parity reads each rendered price in the currency it prints, so a funnel built for one of the campaign's non-base currencies proves parity in a run in that currency and stays unresolved, never mismatched, in any other (`1.72.1+agent.3`, #835).
- QA reads a checkout written in SDK 0.5 markup: the order-display check reconciles a `data-next-each="cart.lines"` summary against the SDK's cart lines, and the structure check accepts the bare `data-next-checkout` form, a submit button inside it and the `cart.lines` list (`1.72.1+agent.4`, #818, #836).

## [1.72.1+agent.4] - 2026-12-04

### Fixed

- QA's order-display check reads a Campaign Cart SDK 0.5 order summary written as `data-next-each="cart.lines"` instead of skipping it: each rendered row takes its package from the cart line the SDK rendered it from (`next.query('cart.lines')`), so a charged line the summary never showed is caught. Rows that do not pair one-to-one with the cart's lines stay not comparable, with a reason that names the rendered and cart line counts (#818).
- QA's checkout structure check accepts the SDK 0.5 spellings of its checkout-form, payment-submit and order-summary rules: a bare `form[data-next-checkout=""]`, a submit button inside the `[data-next-checkout]` form, and a `data-next-each="cart.lines"` list. A 0.5-markup checkout no longer fails them for lacking `[data-next-checkout="form"]`, `[os-checkout-payment]` and `[data-next-cart-summary]`.

## [1.72.1+agent.3] - 2026-12-04

### Fixed

- QA commercial parity reads each rendered price in the currency it prints, decimal comma included, so a funnel built for one of the campaign's listed non-base currencies proves parity in a run in that currency and stays unresolved, never mismatched, in any other (#835).

## [1.72.1+agent.2] - 2026-12-04

### Fixed

- QA's order-total check reads a total printed with a decimal comma: "63,98 €" was read as 98 and blocked every test order on a euro funnel with `browser-order-total-parity`. When both marks appear the last is the decimal, and a lone mark before three digits ("1.139 €", "$1,139", "KWD 1.234") matches the order total under either reading, thousands or a three-decimal amount.

## [1.72.1+agent.1] - 2026-12-03

### Fixed

- QA's price check compares prices on Campaign Cart SDK 0.5 pages, where 1.72.1 left every certified 0.5.2 funnel's commercial parity `incomplete`: a `package.price` or selected-tier `bundle.<id>.price` display reads as written once 0.5 sets `data-next-ready` on `<html>` (0.5 never adds `display-visible`), and an upsell's tier cards that offer quantities the CampaignSpec does not declare (a starter 1x/2x/3x upsell on a spec that lists 1x) are priced as extra calculate rows with the page's vouchers, so each tier is compared instead of reading `no_single_exact_row`.

## [1.72.1] - 2026-12-03

This release brings the toolkit up to Campaign Cart SDK 0.5.2, which the certified starter templates now pin, and publishes the sections on `main` since 1.72.0 (`1.72.0+agent.1` to `agent.4`, `agent.6` to `agent.8`). 1.72.0 was never published to npm, so this is also the first published package with the `arjuna-pod` private family and installed-package contract reads described under 1.72.0. Additive: no command or flag changes. Doctor and the raw cart placeholder check read a page with the rules of the SDK its loader pins, so a 0.5.2 starter page passes and 0.5 markup on a 0.4 pin is blocked; `spec derive` removes a page whose file was deleted after the recorded build; local proof compares the loader's campaign between the proven and production builds. To take it, pin `@nextcommerce/campaigns-os@1.72.1` and refresh the installed skills to `1.72.1+skills.1`.

### Added

- Doctor blocks Campaign Cart SDK 0.5 markup on a page pinned below 0.5.0 and names the 0.4.x spelling where there is one (`1.72.0+agent.7`, #820).

### Changed

- The vendored starter contracts, certified-family fixtures and SDK support policy follow the starter templates to Campaign Cart SDK 0.5.2; 0.5.2's `destinations.<x>.blockedEvents` is documented, and the `next-campaigns-sdk-bump` skill's Crossing to 0.5 rules gain what pinning the starters to 0.5.2 found (`1.72.0+agent.2`, #823, #824).
- The raw cart placeholder check reads a 0.5.1 or 0.5.2 page with a verified 0.5 placeholder set, so every certified starter page reads `pass` again; 0.4-only placeholders read as unowned on a 0.5 pin (`1.72.0+agent.3`, #825).

### Fixed

- `providers.<x>.blockedEvents` warnings follow 0.5.1, which reads it again, and the docs cover 0.5.1's Meta `PageView` (`1.72.0+agent.1`, #822).
- Saved commerce-signature comparisons hold across SVG and MathML formatting with the security-patched HTML parser (`1.72.0+agent.4`, #828).
- Local proof fails with `loader_campaign_mismatch` when the proven and production builds load different campaigns (`1.72.0+agent.6`, #819).
- After handoff, `spec derive` removes a page the recorded build wrote whose file is gone, and `after-edit --yes` no longer labels its written `spec_derive` step "DRY RUN" (`1.72.0+agent.8`, F-244, #831).

## [1.72.0+agent.8] - 2026-12-03

### Fixed

- After handoff, `spec derive` removes a page the recorded build wrote whose page file is gone, instead of keeping it with a `page_file_not_found` warning, and `after-edit --yes` no longer labels the `spec_derive` step it wrote "DRY RUN" (F-244, #831).

## [1.72.0+agent.7] - 2026-12-03

### Added

- Doctor blocks Campaign Cart SDK 0.5 markup on a page pinned below 0.5.0 (`built_output.sdk_markup.sdk_05_markup_on_04_pin`): a `data-next-*` name only 0.5 reads, such as `data-next-field`, or `data-next-action="acceptUpsell"` / `"skipUpsell"`, which the pinned SDK ignores. Each finding names the markup and its 0.4.x spelling where there is one, or says to pin 0.5.x (#820).

## [1.72.0+agent.6] - 2026-12-03

### Fixed

- Local proof's production parity compares the Campaign Cart loader's `data-campaign` between the proven and production builds, and fails with `loader_campaign_mismatch` when they differ or only one build carries it (#819).

## [1.72.0+agent.4] - 2026-12-03

### Fixed

- Preserve saved commerce-signature/v1 comparisons across SVG and MathML formatting reconstruction with the security-patched HTML parser.

## [1.72.0+agent.3] - 2026-12-02

### Changed

- The raw cart placeholder check (`built_output.cart_placeholders`) passes on pages pinned to Campaign Cart SDK 0.5.1 or 0.5.2. A separately verified 0.5 placeholder set, generated from the campaign-cart v0.5.2 renderers, sits beside the 0.4 one in `src/sdk-attribute-index.mjs`, and each page is read with the set its loader pin names. On 0.5 the known tokens are the cart-summary vars (now with `{totalBeforeShipping}`, without the shipping-discount vars) and `{item.*}`, `{line.*}`, `{discount.*}`, `{property.*}` and `{slot.*}`; only a `<template>` and the `data-next-order-items` row template own them. `{quantity}`, `{step}`, `{qty}` and its `{qty*2}`/`{qty+1}`/`{qty-1}` forms, `{package.*}`, `{bundle.*}`, `{toggle.*}` and a `data-next-cart-items` row are not substituted by 0.5, so on a 0.5 pin they read as unowned. A 0.5.0 pin still reads `unexercised` (`sdk_pin_unverified`). Every certified starter page, pinned to 0.5.2, reads `pass` again (#825).

## [1.72.0+agent.2] - 2026-12-02

### Changed

- The vendored starter contracts follow the certified starter templates to Campaign Cart SDK 0.5.2 (`campaign-cart-starter-templates` `bc97a08`): `contracts/commerce-surface-catalog.json` records each family's 0.5.2 verification and the `sdk-0.5.2-usd-2026-12-01` Template Reference, and `contracts/family-script-reference.v0.json`, `fixtures/certified-families/` and the catalog's CampaignSpec fixtures are refreshed from the same commit. `contracts/campaign-cart-sdk-support-policy.v0.json` records 0.5.2 as `latest_known_release`, so template freshness reports 0.5.2 as the current SDK (#824).
- Campaign Cart SDK 0.5.2 adds `nextConfig.analytics.destinations.<gtm|ga4|meta|rudderstack>.blockedEvents`, by tracking event name. The `blocked-events-ignored-sdk-05` warning on a 0.5.0 pin, `docs/build-packet.md` and the `next-campaigns-sdk-bump` skill point there instead of saying `destinations` only turns a destination on or off.
- The `next-campaigns-sdk-bump` skill's Crossing to 0.5 section adds the rules found pinning the starter templates to 0.5.2: tier coupons in `data-next-bundle-vouchers` must be a JSON array, every page of a funnel must resolve the same funnel name, `next.swapCart()` drops the card's coupons, `page_location` on `dl_upsell_purchase` is the next page, the coupon helpers changed shape, and an older starter `meta.adapter.js` is replaced. Its storage note is checked to 0.5.2, and a 0.5.2 row joins the known-changes table (#823).
- On a page pinned to 0.5.2, the cart placeholder check reads each certified starter page as `unexercised` (`sdk_pin_unverified`), as it already did for any 0.5 pin: its placeholder lists are verified for SDK 0.4.38 through 0.4.43 only.

### Fixed

- `built_output.sdk_markup.removed_in_sdk_05` reads script code only, so a removed name in a JS comment no longer warns. The 0.5.2 starter `config.js` notes in a comment that 0.5 removed `nextConfig.googleMaps`, and every certified page warned on it (#824).

## [1.72.0+agent.1] - 2026-11-26

### Fixed

- Campaign Cart SDK 0.5.1 reads `providers.<x>.blockedEvents` again, so `AnalyticsContractShape` warns `blocked-events-ignored-sdk-05` on a 0.5.0 pin only, warns `blocked-event-not-sent-sdk-05` when a 0.5.1+ pin blocks `dl_package_swapped`, and the `next-campaigns-sdk-bump` skill and `docs/build-packet.md` stop pointing filtering at `analytics.destinations` and cover 0.5.1's Meta `PageView` (#822).

## [1.72.0] - 2026-11-23

This release certifies the `arjuna-pod` private family and lets a private family's contract reach a run that has no checkout of the private repository beside campaigns-os. A private family's contract is now also read from the private repository installed as a package (`node_modules/<package>/`, found from the working directory upward, then from the campaigns-os install), after `PRIVATE_TEMPLATE_SOURCES_ROOT` and before a sibling checkout, so `start --template-family arjuna` or `arjuna-pod` no longer needs `--allow-uncertified-template` or `PRIVATE_TEMPLATE_SOURCES_ROOT` once the package is installed. A brand contract can declare what a shared payment-chrome asset pictures with `default_residue.payment_chrome.asset_methods`, and residue QA and doctor's static scan attribute the asset to those methods only. The Build Packet schema's `assembly.template_family` gains `arjuna-pod`. Additive: no command or flag changes, and every public family behaves as before. To take it, pin `@nextcommerce/campaigns-os@1.72.0` and refresh the installed skills to `1.72.0+skills.1`.

### Added

- `arjuna-pod` is an allowlisted private family in `contracts/private-template-sources.json` and a Build Packet `assembly.template_family` value.
- `default_residue.payment_chrome.asset_methods` in a template brand contract names the contract methods a chrome asset pictures; a malformed declaration fails the contract load with `payment_chrome_asset_methods_invalid`.

### Changed

- A private family's contract is read from an installed package of its private repository when `PRIVATE_TEMPLATE_SOURCES_ROOT` is unset; the allowlist entry's `package` names it. The package is used only when its `package.json` `repository` names the allowlisted repository and the lockfile does not record it as fetched from the public npm registry. The not-found error names each installed package it skipped and why, then the install command, the environment variable and the sibling checkout.

## [1.71.5] - 2026-11-22

This release packages the six `1.71.4+agent` sections below, the fixes from the ninth simulated build batch. `qa run` no longer blocks on an upsell opened without a `ref_id` whose prices stay hidden until an order exists, flags a promo discount claim above the largest percentage discount the CampaignSpec declares, and names the commercial claims it could not compare (the first 50, with a count of the rest). Voucher codes in `data-next-bundle-vouchers` are read as the SDK reads them. `record build` and `after-edit` print the owed stages `next` would name, including deploy and owed currencies. Deviation telemetry stops comparing a command with a `next` recommendation a later record superseded. A `record brief` save that changes only the presentation sections leaves QA to the rebuild, and the `record brief` row of `contracts/effects.v1.json` and the `next-campaigns-os` skill now say so; the effects contract moves to `contract_version` 1.6.0 because that row's declared effect changed. No breaking changes and no schema or command changes. To take it, pin `@nextcommerce/campaigns-os@1.71.5` and refresh the installed skills to `1.71.5+skills.1`.

### Changed

- The `record brief` row of `contracts/effects.v1.json` (its `notes` and the `saved_with_invalidation` write) and the `record brief` sentence in the `next-campaigns-os` skill and its `references/session-intake.md` state the rule `1.71.4+agent.6` shipped: a presentation change owes build and Polish, and QA only when the rebuild changes the pages; a `qa_policy` change owes QA alone. The effects contract advances to `contract_version` 1.6.0.

### Fixed

- Publishes `1.71.4+agent.1`: `qa run` skips `pricing.upsell_price_visible:<page>` with a named reason when it opens an upsell without a `ref_id` and the offer's price rows are `next-hidden` until an order exists (#807).
- Publishes `1.71.4+agent.2`: `record build` and `after-edit` print their "Owed stages" line from the decision `next` makes, naming a required deploy and the currencies still owed a test order (#811).
- Publishes `1.71.4+agent.3`: commercial parity flags a promo discount claim above the largest percentage discount the CampaignSpec declares as `discount-claim-above-offer` (#808).
- Publishes `1.71.4+agent.4`: deviation telemetry no longer compares a command with a `next` recommendation that a later stage record superseded (#809).
- Publishes `1.71.4+agent.5`: commercial parity reads `data-next-bundle-vouchers` as the SDK does, names why a page went unread, and names uncompared claims (the first 50 in `verdict.commercial.unresolved_claims`, with a count of the rest) (#810).
- Publishes `1.71.4+agent.6`: a `record brief` save that changes only the presentation sections no longer makes QA owed; QA follows the rebuild (#812).

## [1.71.4+agent.6] - 2026-11-22

### Fixed

- A `record brief` save that changes only the brief's presentation sections no longer makes QA owed: QA reads none of them and its verdict is bound to the build it checked, so QA follows the rebuild. A rebuild that changes the pages owes QA as any rebuild does (in full for a commerce-affecting change), and a build the operator keeps unchanged with `record build --deviation-reason` leaves the QA verdict current, with no new test orders. A `record build` over output that has not changed no longer repeats the earlier rebuild's change line as "this rebuild is commerce-affecting". Build and Polish are still owed after a presentation save, and a `qa_policy` change still owes QA (#812).

## [1.71.4+agent.5] - 2026-11-22

### Fixed

- Commercial parity reads `data-next-bundle-vouchers="CODE"` (comma-separated codes) as the SDK does, so an upsell carrying one is no longer reported `commercial_pages_unread`; an unread page now names why, and each uncompared claim is named with its page, binding and text in `verdict.commercial.unresolved_claims` and in the `commercial_claims_unresolved` and `package_price_*` lines (#810).

## [1.71.4+agent.4] - 2026-11-22

### Fixed

- In a run session, deviation telemetry no longer compares a command with a `next` recommendation that a later stage record (`record deploy`, `record polish`, `record build` and the rest) has superseded, so a `qa run` right after `record deploy` printed `Next stage: qa` is no longer logged against the `deploy` recommendation stored before the record. It reads the session's lifecycle journal and writes nothing new; comparison resumes once `next` runs again, and a command that differs from a current recommendation is still logged (#809).


## [1.71.4+agent.3] - 2026-11-22

### Fixed

- `qa run` commercial parity holds each page's promo discount claims ("Save N%", "N% off", "N% discount") against the largest percentage discount the CampaignSpec declares, the maximum doctor's `template_contract.discount_claim_residue` reads, so a landing page claiming "60% Off" against a 44.45% top offer is a `discount-claim-above-offer` finding (a `fail` row, severity warn) and `commercial.status` reads `mismatch` instead of `pass`; claims at or below the maximum still pass (#808).

## [1.71.4+agent.2] - 2026-11-22

### Fixed

- `record build` and `after-edit` print their "Owed stages" line from the decision `next` makes: it names `deploy` when a rebuild made `stages.deploy` required, and the currencies still owed a test order once every stage is recorded, instead of `Owed stages: none.`; `record build` then reports next stage `qa`, and `after-edit` hands over to `next` (#811).

## [1.71.4+agent.1] - 2026-11-22

### Fixed

- `qa run` skips `pricing.upsell_price_visible:<page>` with a named reason, instead of blocking, when it opens an upsell without a `ref_id` and the offer's price rows are `next-hidden` until an order exists; an upsell opened with a `ref_id`, or with prices hidden any other way, still fails (#807).

## [1.71.4] - 2026-11-21

This release packages the five `1.71.3+agent` sections below (there is no `agent.2`), the fixes from the eighth simulated build batch, one reported QA gap and a Playwright patch. For a campaign, `qa run --test-order` can now enter a funnel whose select page writes the cart with its own script, through a control the page marks `data-qa-cart-entry`, including when the configurator and the checkout are one page. QA blocks when a test order's accepted upsell was charged a price other than the CampaignSpec offer's, and counts a charged checkout bump tagged `is_upsell`. While a listed currency still owes a test order, `next --json` reports `stage: "qa"` and the owed runs instead of `done`. On the local preview `record build` records Polish as advisory (`skipped` with a `skip_reason`), so a fresh session's `next` on an unchanged build no longer says Polish is owed. The lockfile moves Playwright to 1.65.1. No breaking changes and no schema or contract changes. To take it, pin `@nextcommerce/campaigns-os@1.71.4` and refresh the installed skills to `1.71.4+skills.1`.

### Added

- Publishes `1.71.3+agent.6`: `qa run` enters a funnel whose select page writes the cart with its own script and then links to checkout, through a control marked `data-qa-cart-entry`, including when the configurator and the checkout are one page (#804, #805).

### Changed

- Publishes `1.71.3+agent.1`: the lockfile moves Playwright from 1.65.0 to 1.65.1, within the declared range; parse5 stays pinned at 8.0.1 (#799).

### Fixed

- Publishes `1.71.3+agent.3`: while the current build has no test order in a listed currency, `next --json` reports `stage: "qa"`, a reason naming the owed currencies and the owed `qa_run_currency` runs as its `next_actions` (#801).
- Publishes `1.71.3+agent.4`: QA blocks when a test order's accepted upsell was charged a price other than the CampaignSpec offer's, and `browser-order-display-parity` counts a charged checkout bump tagged `is_upsell` (#802).
- Publishes `1.71.3+agent.5`: on the local preview `record build` records Polish advisory, `skipped` with a `skip_reason`, so `next` on an unchanged build no longer reports Polish owed; `theme waive` and `record spec` make it required again (#803).

## [1.71.3+agent.6] - 2026-11-21

### Added

- `qa run` enters a funnel whose select page writes the cart with its own script and then links to checkout, through a control the page marks `data-qa-cart-entry`, which the SDK never reads, including when the configurator and the checkout are one page; the cart is whatever the page wrote, and a missing marker still fails by name (#804).


## [1.71.3+agent.5] - 2026-11-20

### Fixed

- On the local preview `record build` records Polish advisory, `skipped` with a `skip_reason` saying so, instead of `required` and carried forward, so a fresh session's `next` on the unchanged build no longer reads "Change found: not classified. It owes the full Polish." or prints "Owed stages: polish." beside "Pipeline complete.", and a `polish capture` after `next` has gone past Polish is not logged as a deviation. `theme waive` makes that Polish required again. A brief or spec change recorded with `record spec` makes it required until the next `record build`, which records it advisory again and keeps the `input_change`. QA still reports the Polish evidence missing, and production QA still requires it.


## [1.71.3+agent.4] - 2026-11-20

### Fixed

- QA blocks when a test order's accepted upsell was charged a price other than the CampaignSpec offer's (its `voucher-not-on-page` and `price-claim-mismatch` rows become blockers; page-only findings stay warnings), and `browser-order-display-parity` counts a charged checkout bump tagged `is_upsell` even when the summary read missed its row (F-250, F-251) (#802).


## [1.71.3+agent.3] - 2026-11-20

### Fixed

- While the current build has no test order in a currency the CampaignSpec lists, `next --json` reports `stage: "qa"` instead of `stage: "done"`, its reason names the owed currencies instead of saying the pipeline is complete, and its `next_actions` are the owed `qa_run_currency` runs; the prose and the JSON read one list of owed runs. The doctor sidecar `next` writes says the same, and the prompt names `run end` only once nothing is owed. With every listed currency covered, `next` reports `done` as before (F-234).


## [1.71.3+agent.1] - 2026-11-20

### Changed

The lockfile moves Playwright from 1.65.0 to 1.65.1 (campaigns-os#799), within the range `package.json` already declares, so an installed toolkit resolves the same version on a fresh install. Playwright drives `qa run --browser` and polish capture. parse5 stays exactly pinned at 8.0.1: 8.1.1 changes a saved `commerce-signature/v1` hash for a page with foreign elements, so moving it needs its own reviewed compatibility decision.

## [1.71.3] - 2026-11-17

This release packages the six `1.71.2+agent` sections below, the fixes from the seventh simulated build batch plus one telemetry change. For a campaign, QA's upsell and checkout price checks wait for the SDK to fill its prices instead of failing a correct page on one run and passing it on the next, and QA test orders to a non-US country fill the province field only when the checkout shows one. `next` no longer says "Pipeline complete." while a currency the CampaignSpec lists has no test order in the current build; on the local preview `next`, `record build` and `record deploy` give one answer on Polish; and `spec derive` and `after-edit` read page frontmatter as YAML, as page-kit does. Five message and noise fixes: `record build` and `next` name the way past `output_unchanged_after_input_change`, `spec derive` drops a removed page, the SDK debugger check waits for its overlay and no longer blames pages a change did not touch (`cause_reason: page_not_in_change`), `low_contrast` names the failing button, and `record deploy` retries a reset request. One breaking change: `telemetry list` no longer takes `--trusted` and its table drops the trusted/anon column. The receiver already refuses a `trusted=` query, so the flag no longer worked; drop it from any `telemetry list` call. No schema or contract changes. To take it, pin `@nextcommerce/campaigns-os@1.71.3` and refresh the installed skills to `1.71.3+skills.1`.

### Removed

- Publishes `1.71.2+agent.1`: `telemetry list` drops `--trusted` and the trusted/anon column, and refuses `--trusted` before any request (#792).

### Fixed

- Publishes `1.71.2+agent.2`: QA's upsell and checkout price checks wait up to the 5-second settle window for the SDK to fill its prices (#793).
- Publishes `1.71.2+agent.3`: QA test orders with a non-US `--test-country` skip the province select where the checkout does not show it, and still require it for a US address (#795).
- Publishes `1.71.2+agent.4`: `next` opens with "Not complete:" and names each owed `--currency` run while the current build lacks a test order in a listed currency, and a `qa run` outside a run session compares against the QA stage's last recorded run when that run is later than the previous Run Record's final attempt, so a row it lacked reads `caused_by_change` rather than `pre_existing` (#794).
- Publishes `1.71.2+agent.5`: on the local preview, `next`, `record build` and `record deploy` carry a missing Polish forward to deploy whether or not an optional `polish capture` ran, `next` names a required deploy on its "Owed stages" line, and `spec derive` and `after-edit` read page frontmatter as YAML (#797).
- Publishes `1.71.2+agent.6`: messages for `output_unchanged_after_input_change`, a removed page in `spec derive`, the SDK debugger overlay wait, SDK debugger findings on pages a page-only change did not touch reading `cause_reason: page_not_in_change`, `low_contrast` naming the failing button, and a `record deploy` retry on a reset request (#796).

## [1.71.2+agent.6] - 2026-11-16

### Fixed

- `record build` and `next` name the way past `output_unchanged_after_input_change`, `spec derive` drops a page a rebuild removed, the SDK debugger check waits for its overlay and stops blaming untouched pages on a change, `low_contrast` names the failing button, and `record deploy` retries a reset request (#796).


## [1.71.2+agent.5] - 2026-11-16

### Fixed

- On the local preview, `next`, `record deploy` and `record build` carry a missing Polish forward to deploy whether or not an optional `polish capture` ran, and `next` names a required deploy on its "Owed stages" line (F-157); `spec derive` and `after-edit` read page frontmatter as YAML, as page-kit does, so an entry page served at the campaign root by its permalink is no longer read as moved and a copy edit there proposes no CampaignSpec rewrite (F-214) (#797).


## [1.71.2+agent.4] - 2026-11-16

### Fixed

- When the current build has no test order in a currency the CampaignSpec lists, `next` at the done stage opens with "Not complete:" and names each owed `--currency` run instead of "Pipeline complete." and "Owed stages: none.", and a `qa run` outside any run session compares its findings with the QA stage's last recorded run when that run is later than the previous Run Record's final attempt, so a row it lacked reads `caused_by_change` rather than `pre_existing` (#794).


## [1.71.2+agent.3] - 2026-11-16

### Fixed

- QA test orders with a non-US `--test-country` fill the province select when the checkout shows it, waiting briefly for the SDK to re-render it after the country change, and skip it where the Campaign Cart SDK drops or hides it (GB, DE) instead of failing with `Missing checkout select: province`, while a US address, read from the checkout's selected country, still requires it (#795).


## [1.71.2+agent.2] - 2026-11-16

### Fixed

- QA's upsell and checkout price checks wait up to the 5-second settle window for the SDK to fill its bundle prices, so a correct page no longer reads "0 visible price row(s)" on one run and passes on the next (#793).

## [1.71.2+agent.1] - 2026-11-16

### Removed

- `telemetry list` drops `--trusted` and the trusted/anon column, because Run Record listings no longer carry a trust stamp; `--trusted` is now refused before any request.

## [1.71.2] - 2026-11-16

This release packages the five `1.71.1+agent` sections below, the fixes from the sixth simulated build batch. For a campaign, what changes is that QA stops blocking a correct upsell whose prices the SDK renders as `unitPrice`, one QA run proves the checkout add-on, and currency coverage is judged across the build, so running once per currency clears it and `next` names the currencies a rebuilt campaign still owes. `record build`, `readback`, doctor and `next` agree that Polish is advisory after a page-only change. `after-edit` no longer proposes a subscription interval for one-time packages or a spec rewrite for a copy edit; a preview URL given at `start` no longer stalls `next`; and doctor's copy checks read the built pages. No command, flag, schema or contract changes. One output change for `next --json` readers: the `qa_run_bump` action and the `currency_commands` field on `qa_run` are gone. The add-on cart is now in `qa_run` itself, and owed currencies are `qa_run_currency` actions. To take it, pin `@nextcommerce/campaigns-os@1.71.2` and refresh the installed skills to `1.71.2+skills.1`.

### Changed

- Publishes `1.71.1+agent.5`: the QA docs say what `browser-test-order:tier-coverage` covers (`--test-order tiers` runs, checkout tiers only) (#787).

### Fixed

- Publishes `1.71.1+agent.1`: the upsell and checkout bundle price checks count the SDK's camelCase price displays (`unitPrice`) (#786).
- Publishes `1.71.1+agent.2`: currency coverage is judged across the build's QA runs, `next` lists the owed `qa_run_currency` runs, and the first proof command carries the checkout add-on (#790).
- Publishes `1.71.1+agent.3`: an advisory Polish is not written `required` after a page-only rebuild, an all-template-stock campaign records Polish skipped, and `after-edit` no longer proposes an `interval` for non-recurring packages or a spec rewrite for a copy edit (#789).
- Publishes `1.71.1+agent.4`: `next` no longer reads a declared preview URL as a deploy, the `store_contact` remedy names the `mailto:` form, and doctor's copy checks read the built output (#788).

## [1.71.1+agent.5] - 2026-11-16

### Changed

- `docs/qa-and-test-orders.md` says what `browser-test-order:tier-coverage` covers: it appears only on a `--test-order tiers` run and names checkout tiers (package rows and offer-only quantity tiers) with no order in that run. A `common` or `full` run never carries it, and upsell tiers are never listed; their prices are checked tier by tier under `--browser` instead. No behaviour changes.

## [1.71.1+agent.4] - 2026-11-16

### Fixed

- `next` no longer opens in a ledger/artifact divergence right after `start --preview-url` (or `qa policy set --preview-url`/`--production-url`). The packet's `deploy.preview_url` and `deploy.production_url` are the operator's declared targets, written before anything is deployed, so `next` no longer reads them as proof that deploy ran; only a URL in the Assembly Report's `stages.deploy.outputs` is. Before, a fresh intake with a preview URL answered with a `divergence_inspect` action as the only next step, and the agent had to hand-edit the Build Packet to get past it (F-236).
- A bare email in `campaign.store_contact` still blocks `page_kit.store_profile` (templates put the field in an `href`), but the remedy now says what the field takes and how to write the value: `store_contact takes an http(s) URL or a mailto: address; write this email as "mailto:<address>"`. `page-kit sync` names the same form (F-237).
- Once `_site/<public_route_slug>/` holds built HTML, doctor's `copy.hardcoded_currency_symbol`, `market_copy.us_specific_claims` and `copy.hardcoded_phone` read only that built output, so starter `_includes` that no page renders no longer warn as if a shopper saw them. Before the build they read the source and target trees as before. `{ code, label }` entries in `available_shipping_countries` now read as their codes: a US-only campaign no longer reports "non-US shipping countries: [object Object]", and doctor's shipping-countries ready line names the codes (F-238).

## [1.71.1+agent.3] - 2026-11-16

### Fixed

- One answer to whether Polish is owed: the evidence debt `after-edit` computes. After a page-only rebuild, `record build` keeps the Polish record that reviewed the earlier build instead of writing `stages.polish.status = required` (a Polish a brief or spec change superseded, or one doctor's Polish gate would block, such as a self-certified record, is still written `required`), so `readback`, doctor, `next` and `record deploy` all read Polish as advisory, and an optional `polish capture` records its evidence without sending `next` back to Polish. On a campaign whose every mapped page is template stock, `record build` records Polish as skipped (`template_stock`) for the build, as `polish capture` does, so doctor and `readback` no longer say Polish is owed while `next` skips it. `readback` says "advisory" on an advisory Polish's evidence-debt line, and on the local preview `record build` says next carries a missing Polish forward beside the required status when `next` does (F-157, F-211).
- `spec derive` and `after-edit` never write an `interval` or `interval_count` for a package the campaign marks `is_recurring: false`; the campaign states a cadence on one-time packages too. `after-edit` shows a CampaignSpec derive preview only when the edit changed a field the spec derives from the repo (the SDK pin, page routes or analytics ids), so a copy, markup or style edit no longer offers a rewrite of the offer and package fields; `spec derive` still refreshes those on its own (F-214).

## [1.71.1+agent.2] - 2026-11-16

### Fixed

- `browser-test-order:currency-coverage` judges the build, not one run. A currency counts as covered when a created test order in it exists for the current build, in this run or in an earlier QA run the QA stage recorded against the same build fingerprint. Before, each `qa run --currency <code>` replaced the stored verdict with a run that warned about every other currency, so following the row's advice never cleared it.
- `next` lists the currency runs still owed as `qa_run_currency` actions, one per currency, each the `qa_run` command plus `--currency <code>`. At the QA stage they cover every listed currency other than `campaign.currency`; once QA is done they name each listed currency this build has no test order in, so a change that rebuilds the campaign no longer ends at `done` with only one currency proved. QA stays done. The `currency_commands` field on `qa_run` is gone; read the actions instead.
- When the checkout QA drives declares an order bump, the first proof command carries `--cart <base>:1,<bump>:1`: `next`'s `qa_run` action, its "Next expected proof" line, the QA stage prompt, and `qa resolve`'s "Next expected proof". One run now proves the charged add-on, so the separate `qa_run_bump` action is gone.

## [1.71.1+agent.1] - 2026-11-16

### Fixed

- QA's upsell and checkout bundle price checks match the SDK's bundle price displays whatever their case: `[data-next-bundle-display*='price' i]`. The SDK names its bundle prices in camelCase (`unitPrice`, `originalUnitPrice`), and the check matched `price` case-sensitively, so an upsell whose tier cards show only `unitPrice` read "0 visible price row(s)" and `pricing.upsell_price_visible:<page>` blocked a correct page with no waiver. The same applies to the remote binding `data-next-display="bundle.<id>.unitPrice"`: the price rows the brand contract lists for the upsell, order bump and checkout bundle surfaces now match `[data-next-display*='price' i]`. The checkout bundle card check already ignored case. A hidden, zero-size or empty bundle-display node still does not count.

## [1.71.1] - 2026-11-15

This release packages the twelve `1.71.0+agent` sections below, the fixes from the fifth simulated build batch. For a campaign, what changes is that QA results stop reading as more proof than they hold and stop failing correct pages: a test order that bought the wrong upsell fails, a correct tiered upsell or an SDK address block no longer reads as a mismatch or a missing field, and new warn rows name the currencies, tiers and add-ons no test order covered. `next`, `after-edit`, `record build` and `record deploy` agree on what an edit owes, a starter used as-is closes Polish and theme with a stated reason, and `record build` writes `adapter_decisions.template_files_copied` itself. Agent wording treats the supplied design and content as final. No command, flag, schema or contract changes, so nothing a consumer reads breaks. To take it, pin `@nextcommerce/campaigns-os@1.71.1` and refresh the installed skills to `1.71.1+skills.1`.

### Changed

- Publishes `1.71.0+agent.10`: agent-facing wording treats the supplied design and content as final; an agent no longer lists claims or proof content for the operator to decide on, and proposes only small corrections, each named in the handoff. No check, question or severity changes (#775).

### Fixed

- Publishes `1.71.0+agent.2`: a test order on a decline-then-accept path waits for the page the path declares, and fails when the order carries an upsell from the declined offer (#776).
- Publishes `1.71.0+agent.3` and `1.71.0+agent.9`: a QA verdict names the proof it lacks. A spec voucher missing from its upsell page is a price mismatch; warn rows `browser-test-order:currency-coverage`, `order-bump-coverage` and `tier-coverage` name what no test order covered; a QA run with fewer paths than the one it replaces carries a warning; and an order total with no displayed total to compare is a `warn` exception (#783, #782).
- Publishes `1.71.0+agent.4`: `next`, `after-edit`, `record build` and `record deploy` agree that a page-only edit owes QA on the changed page (#779).
- Publishes `1.71.0+agent.5`: a funnel built from a starter as-is records Polish as skipped (`template_stock`) and closes the theme and hidden-media checks with a stated reason (#780).
- Publishes `1.71.0+agent.6`: the spec-drift, `ready_with_exceptions` and page-scoped QA messages say what is true (#778).
- Publishes `1.71.0+agent.7`: `record build` records `adapter_decisions.template_files_copied` from the template files on disk; do not edit the field by hand (#781).
- Publishes `1.71.0+agent.8`: under `qa run --browser`, a tiered upsell's price check compares each tier with the price the page renders (#777).
- Publishes `1.71.0+agent.11`: the checkout structure check accepts the SDK address block or a bound address input in place of `shipping-field-row` (#774).
- Publishes `1.71.0+agent.12`: `polish capture` looks once for `[data-next-await]` on the sealed source render instead of waiting 5 seconds per cell; outcomes are unchanged (#784).
- Publishes `1.71.0+agent.1`: Playwright 1.65, with upsell verification kept when response bodies become unavailable on navigation (#745).

## [1.71.0+agent.12] - 2026-11-14

### Fixed

- `polish capture` no longer waits up to 5 seconds per cell for `[data-next-await]` markers on the sealed source render. That render refuses every external origin, so the cart SDK that clears the markers never loads there and the wait always ran to its limit. The source side now looks once after network idle and fonts and records what it sees: markers still present read `timeout` as before, and the comparison and element-parity cells for that route and viewport are still refused as `readiness_incomplete`. The build side keeps its 5 second wait. On a six-page design funnel with commerce pages this removes 8 source-side waits, about 40 seconds per capture, with the same outcomes.

## [1.71.0+agent.11] - 2026-11-14

### Fixed

- The checkout structure check looks for the shipping address itself in every checkout family: the SDK address block (`[data-next-address="shipping"]`) or an address input bound one by one (`[data-next-checkout-field="address1"]`, or its SDK 0.5 spellings). It used to require `[data-next-component="shipping-field-row"]`, a marker that some starter families keep on their name and phone rows and others never had, so a starter checkout whose address is the SDK block reported "7/8 structure check(s) passed; missing shipping field row component" on every QA run while orders went through, and a hand-built checkout with no such marker warned the same way. A checkout with neither form of address now fails the check even when its name and phone rows carry the old marker.

## [1.71.0+agent.10] - 2026-11-14

### Changed

- Agent-facing wording treats the supplied design and content as final. The build prompt, the build and Polish skills, the agent context files, `docs/entry-points.md`, `docs/campaign-build-brief.md` and three doctor remedies no longer tell an agent to list demo-looking or proof content "so the operator can decide", to confirm claims, or to treat a guarantee badge as a Polish defect. An agent builds the design and a starter used as-is as given, does not ask whether to keep a claim, and proposes only small corrections (a typo, a figure that contradicts the campaign's own prices), each named in the handoff. No check, question or severity changes.

## [1.71.0+agent.9] - 2026-11-14

### Fixed

- Three places where a QA result read as more proof than it held now say so. When a QA run with fewer test-order paths replaces a fuller one for the same build, the QA stage carries a warning and `next` repeats it with the command that proves the dropped paths again; it used to read "Pipeline complete". When the checkout shows no cart total to compare the order total with, `browser-order-total-parity` is a `warn` exception ("the order total was not compared with a displayed total"), where it used to be a skipped row that no exception list showed. On a `--test-order tiers` run, a new warn row `browser-test-order:tier-coverage` names the tiers with no test order, including quantity tiers that only an offer declares, which `tiers` does not order because the checkout page lists the package once; coverage is read per checkout.

## [1.71.0+agent.8] - 2026-11-14

### Fixed

- Under `qa run --browser`, the price check compares a tiered upsell tier by tier, using the prices the page renders. It used to read the starter upsell's literal fallback (`$24.95`, `$0.00`) from the source and compare it with the sum of all tier totals, so a correct three-tier upsell read `mismatch` ("claimed 24.95, calculated 179.94"). A tier whose rendered price is wrong still reports `mismatch` against that tier's total, and an upsell whose prices were never filled reads `incomplete`. Without `--browser`, or when no rendered tier price can be read, the comparison is the earlier source-based one. Checkout pages are compared as before.

## [1.71.0+agent.7] - 2026-11-14

### Fixed

- `record build` records `adapter_decisions.template_files_copied` itself, from the template files on disk. The field had no command, so agents wrote it into the Assembly Report by hand or left it `pending` and carried doctor's warning to the handoff. `record build` now records `verified_existing_slice` when the page files declare their page type (YAML or JSON front matter) and every dependency group has files, otherwise `partial` (`not_applicable` for an `undecided` or `custom` template family), and doctor's warning names the groups that are missing. The `pending` warning is gone. Do not edit the field by hand.

## [1.71.0+agent.6] - 2026-11-14

### Fixed

- Four messages now say what is true. The spec-drift warning no longer advises re-saving the Map for a package that is live but left out of the CampaignSpec (that is fine when the funnel does not sell it); the same now holds for a live shipping method the spec does not name, and the re-save advice stays only for a package or shipping method the spec names that is not live. After a QA that passed with exceptions, `next` says `ready_with_exceptions` is a passing proof to report to the operator and offers `checkpoint accept` only for open quality-check rows and says that is what it records, not QA exceptions. After a page-scoped QA, the next full run compares each finding with the last run that evaluated it, so findings the scoped run skipped are no longer labelled "caused by this change". `qa resolve` on a checkout or upsell page that owes a browser run says so under its own name (`qa resolve:`, not `qa run:`) and names the `qa run … --browser` command that pays it; `--browser` on `qa resolve` does not clear the refusal.

## [1.71.0+agent.5] - 2026-11-14

### Fixed

- A funnel built from a starter as-is closes three checks itself, with a stated reason. Polish: when every mapped page is template stock there is no design route to compare, so `polish capture` says so and records the stage as skipped (`excluded`, `template_stock`); `next` moves on, `record deploy` is not refused for Polish and QA no longer warns that Polish evidence is missing. It used to keep Polish required with nothing to capture. The hidden eager-media checkpoint on such a funnel now reports `polish.hidden_eager_media.template_stock` (not applicable) where it reported `polish.hidden_eager_media.no_capturable_routes` (blocked). Theme: with no design source or brand tokens, the starter-palette comparison is reported as `excluded` with the same reason, and browser QA starts without a named theme waiver. Placeholder text: the starter's own literal placeholders warn in both doctor and QA, with one wording; QA used to block on them. A funnel with a designed page, a design source or brand tokens keeps all three checks as they were.

## [1.71.0+agent.4] - 2026-11-14

### Fixed

- `next`, `after-edit`, `record build` and `record deploy` now agree on what a page-only change owes. After an edit that touches only a landing page, `next` used to say Polish was required while `after-edit` and `record build` said QA on the changed page only, and `record deploy` refused or recorded depending on how the preview was carried. `next` now reads the same evidence debt as the other two, names QA on the changed page as the next step, and `record deploy` is not refused for an advisory Polish. On a funnel that has passed QA, `next` starts with the `after-edit` command to run after a source change. `after-edit` prints what is owed before any CampaignSpec derive preview; a preview that holds changes says that applying it with `--yes` will owe Polish and QA again. A change that touches the checkout still owes the full stages.

## [1.71.0+agent.3] - 2026-11-14

### Fixed

- A QA verdict now says which proof it does not hold. A discount code the CampaignSpec binds to an upsell or downsell page that the page does not carry is a price-check finding (`voucher-not-on-page:<page>:<code>`), so the price check reads `mismatch` where it read `pass`. When the spec lists more than one currency, one warn row (`browser-test-order:currency-coverage`) names the currencies with no test order in the run, and `next` prints one `qa run --currency <code>` command for each. When the checkout has an add-on and no test order contained it, one warn row (`browser-test-order:order-bump-coverage`) says so and names the `--cart` to add. A `--cart` package that no selected card carries must reach the order even beside `--select-package`; it used to be dropped silently. On a checkout whose form sits behind an "Add to Cart" reveal, the runner reveals the form before it applies `--cart`, so the add-on can be ordered. `--cart` and its value passed as one argument is refused instead of run with no cart. The three new rows are warnings: `ready_with_exceptions` stays a pass.

## [1.71.0+agent.2] - 2026-11-14

### Fixed

- A test order on the wrong upsell no longer passes. On a path that declines one offer and accepts the next, the browser runner used to treat the current offer's URL as the result of the decline, so a slow decline left it on the first offer and the accept bought that one; `browser-test-order:<path>` still passed. The runner now waits for the page the path declares before it acts, and the path fails when the order carries an upsell line from an offer the path declined ("the order carries upsell package(s) N from the offer this path declined"). A required checkout select that the SDK mounts after it reports ready (`Missing checkout select: country`) is now waited for, within the existing readiness limit; a select that never mounts fails with the same message as before.

## [1.71.0+agent.1] - 2026-11-13

### Fixed

- Upgrade Playwright to 1.65 and preserve upsell verification when response bodies become unavailable on navigation (#745).

## [1.71.0] - 2026-11-13

### Fixed

- `bundle check` reads the records of the funnel its packet names. In a project with more than one funnel it used to read the first funnel's records whatever packet it was given, and refused a later funnel's packet as non-canonical. It now reads the sidecars under the packet's recorded runtime directory, accepts `campaign-runtime-<route>.build.json` for its own route, and names the packet it checked in every remedy. A project with one funnel gets the same result as before (#756).

## [1.70.0] - 2026-11-13

### Added

- `campaigns-os after-edit --packet <packet>`: one command to run after any change to a handed-off funnel. After a Page Kit build it records the rebuilt output, plans spec derivation (stopping for `--yes` when the spec would change), reports what Polish and QA the build owes in `doctor --ci`'s words and exit codes, and lists the files to commit. `--run-qa` runs the page QA that reading names and nothing else. It never builds, runs Polish, or places test orders. The build flow gains an After handoff run sheet, and the pull-request check example now reports every funnel in a project in one comment (#755).

### Fixed

- `doctor --ci`, readback and `after-edit` read a Polish or QA whose last run on the current build was blocked as owed (reason `stage_blocked`, exit `3`). They read it as current, so a pull-request check went green after a blocked QA. A blocked page QA owes its pages again; a blocked full QA or Polish owes the full stage (#755).

## [1.69.0] - 2026-11-12

Hand-built Page Kit funnels can now join the workflow at the route their pages already use, keeping the saved Map's identity and labelling the built pages as their design source: "built first". This never establishes a design match, and the first QA is a full run with test orders, separately authorized by the PM; `record baseline` does not apply. To take it, pin `@nextcommerce/campaigns-os@1.69.0` and refresh installed skills to `1.69.0+skills.1`.

### Added

- Bind a saved Map to an existing route with `prepare-build --route <route> --source <source>` or adopt its pages with `prepare-build --adopt src/<route>`; `start` and `build` accept the same flags. The `Funnel:` line can offer the exact adoption command for this funnel instead of another funnel's rename steps (#754).
- The packet's optional `campaign.map_public_route_slug` records the Map's own slug when it differs from the bound `campaign.public_route_slug`. Spec routes and SDK routing hints project to the bound route, where output and records stay; the Map is not rewritten (#754).
- An adopted funnel's Design Source Package is `built_first`, labelled "built first" in doctor, `next` and readback. `polish capture` uses its build captures as source evidence; build-vs-design checks read `excluded` / `built_first` and cannot be accepted as a design match. The treatment requires recorded adoption and an unchanged recorded package (#754).
- `doctor --built --emit-packet --map-id` fetches the saved Map and emits a minimal packet with its real Map id, local spec path and any differing route binding. Without `--map-id`, the existing stub is unchanged (#754).

### Changed

- Bundled skills advance to `1.69.0+skills.1`, each one patch higher; setup, lifecycle, build, Polish and QA skills explain how to follow a `Funnel:` adoption offer after asking the operator.
- Publishes `1.68.0+agent.15`: doctor warns when prices, product fields, recurring terms or offers the CampaignSpec states have fallen behind the live campaign, with a count by kind and `spec derive` as the fix (#764, #766).
- Publishes `1.68.0+agent.13`: editing a stylesheet or image that built pages link directly now owes QA on those pages only, and a browser run with no test orders on a checkout or upsell page among them, instead of the full Polish and QA (#753, #762).
- Publishes `1.68.0+agent.9`: `standardize --slug <route>` audits only that route's source, lists the routes that share a file a finding sits in, and names the entry point to come back in through (#754, #758).
- Publishes `1.68.0+agent.2`: doctor's shared-input code is smaller and simpler, with the same output and one fewer pass over built files on packet and `--ci` runs (#730, #752).
- Publishes `1.68.0+agent.1`: the release-ledger authoring guide makes new `+agent.N` sections one line and leaves the summary to release sections (#751).

### Fixed

- Publishes `1.68.0+agent.16`: `record build`, `record baseline`, readback and `doctor --ci` agree on what is owed: the record commands print `doctor --ci`'s reading once Polish or QA has reviewed a build, readback shows when the retained doctor reading was marked stale and why, and `doctor --ci` adds a `record baseline` sign-off line for a funnel recorded before 1.62 (#756, #767).
- Publishes `1.68.0+agent.14`: `spec derive` re-points a never-built spec page at the one built page that sells exactly its packages, instead of adding a duplicate page beside it (#756, #765).
- Publishes `1.68.0+agent.12`: `polish capture` plans the pages `spec derive` adds after handoff, lists the pages it leaves out, and takes evidence-only captures of template-stock pages (#756, #761).
- Publishes `1.68.0+agent.11`: `qa run` without `--currency` runs in the CampaignSpec's `campaign.currency`, a declared tag that did not fire on a build recorded as a development build reads not measured instead of blocking, and the private template family error names `PRIVATE_TEMPLATE_SOURCES_ROOT` first (#756, #759).
- Publishes `1.68.0+agent.10`: `record deploy` refuses when doctor's Polish gate is blocked, so a Polish recorded as skipped no longer earns a deploy record (#756, #760).
- Publishes `1.68.0+agent.4`: parse5 and entities are pinned and bundled, so saved commerce-signature/v1 records stay valid across consumer installs (#744).
- Publishes `1.68.0+agent.3`: the pack check and runtime-recipe test support npm 12's pack JSON object and dependency install-script approval behaviour (#757).

## [1.68.0+agent.16] - 2026-11-12

### Fixed

- `record build`, `record baseline`, readback and `doctor --ci` agree on what is owed: the record commands print `doctor --ci`'s reading once Polish or QA has reviewed a build, readback shows when the retained doctor reading was marked stale and why, and `doctor --ci` adds a `record baseline` sign-off line for a funnel recorded before 1.62 (#756).

## [1.68.0+agent.15] - 2026-11-12

### Changed

- Doctor warns when prices, product fields, recurring terms or offers the CampaignSpec states have fallen behind the live campaign, with a count by kind and `spec derive` as the fix; the warning itself does not change what is owed (#764).

## [1.68.0+agent.14] - 2026-11-12

### Fixed

- `spec derive` re-points a never-built spec page at the one built page that sells exactly its packages, instead of adding a duplicate page beside it (#756).

## [1.68.0+agent.13] - 2026-11-11

### Changed

- Editing a stylesheet or image that built pages link directly now owes QA on those pages only, and a browser run with no test orders on a checkout or upsell page among them, instead of the full Polish and QA (#753).

## [1.68.0+agent.12] - 2026-11-11

### Fixed

- `polish capture` plans the pages `spec derive` adds after handoff, lists the pages it leaves out, and takes evidence-only captures of template-stock pages (#756).

## [1.68.0+agent.11] - 2026-11-11

### Fixed

- `qa run` without `--currency` runs in the CampaignSpec's `campaign.currency`, a declared tag that did not fire on a build recorded as a development build reads not measured instead of blocking, and the private template family error names `PRIVATE_TEMPLATE_SOURCES_ROOT` first (#756).

## [1.68.0+agent.10] - 2026-11-11

### Fixed

- `record deploy` refuses when doctor's Polish gate is blocked, so a Polish recorded as skipped no longer earns a deploy record (#756).

## [1.68.0+agent.9] - 2026-11-11

### Changed

- `standardize --slug <route>` audits only that route's source, lists the routes that share a file a finding sits in, and names the entry point to come back in through (#754).

## [1.68.0+agent.4] - 2026-11-11

### Fixed

- Pin and bundle parse5 and entities to preserve saved commerce-signature/v1 records across consumer installs (#744).

## [1.68.0+agent.3] - 2026-11-11

### Fixed

- The pack check and the runtime-recipe test pass under npm 12, which prints `npm pack --json` as an object and runs a dependency's install scripts only once they are approved (#757).

## [1.68.0+agent.2] - 2026-11-11

### Changed

- Doctor's shared-input code is smaller and simpler, with the same output and one fewer pass over the built files on packet and `--ci` runs (#730).

## [1.68.0+agent.1] - 2026-11-10

### Changed

- The release-ledger authoring guide makes each new `+agent.N` section one line and leaves the summary to release sections (#751).

## [1.68.0] - 2026-11-10

This release rotates the release ledger and this changelog at a reviewed baseline for the second time, so the mandatory orientation reads have room to grow again. No limit changed and nothing else in the package changed. To take it, pin `@nextcommerce/campaigns-os@1.68.0` and refresh the installed skills to `1.68.0+skills.1`.

### Changed

- Ledger entries at sequences 125 through 257 (`RL-0125` through `RL-0264`; ids are not contiguous) moved byte-for-byte into `contracts/archive/release-ledger.2026-11-10.json`, keeping their `sequence`, `entry_sha256` and `changelog_sha256`. Every changelog section from `1.58.0+agent.7` down to `1.37.1` moved verbatim and in order into `contracts/archive/CHANGELOG.2026-11-10.md`, including the sections no ledger entry links. This file now ends at `1.59.0`, and the live ledger starts at sequence 258 (`RL-0268`). The 2026-09-30 archive pair is unchanged.
- `baseline_floor` in `contracts/release-ledger.json` lists the new archive pair after the first, and moves the floor to `RL-0264` (sequence 257), first kept entry `RL-0268`, recorded by `RL-0333`. A consumer whose reviewed baseline's newest ledger entry is older than sequence 257 refuses with `baseline_below_floor` and adopts a newer reviewed baseline; every commit from `1.59.0` on qualifies.
- The cut is the last one before `1.59.0`: later amendments tie the `1.59.0` to `1.61.0` entries together, so a cut inside them would split an amendment pair. Cutting there keeps a month of reviewed baselines valid.
- The supported surface names the two new archive files. The authoring guide records the rotation, and the generated orientation reference shows the new floor.
- Bundled skills advance to `1.68.0+skills.1`, each one patch higher. Only the bundle revision lines and each skill's `version:` line change.

## [1.67.0] - 2026-11-10

This release packages the sixteen `1.66.0+agent` sections below; the numbering skips `+agent.7`. For a campaign, what changes is Campaign Cart SDK 0.5 support in doctor and QA, three new doctor advisories that never block (one of them for 0.5 pages), QA waiting for the SDK to render, and a starter used as-is keeping its content. The #730 doctor work changes only how often doctor reads and parses: nothing doctor reports changes. Visual comparison scores from the optional pixelmatch move to v8 and are not comparable with v7 scores. To take it, pin `@nextcommerce/campaigns-os@1.67.0` and refresh the installed skills to `1.67.0+skills.1`.

### Added

- Publishes `1.66.0+agent.13`: campaigns pinned to Campaign Cart SDK 0.5.0 pass doctor and QA without false blockers. On a 0.5 page doctor warns `built_output.sdk_markup.removed_in_sdk_05` for each removed 0.4.x feature, browser QA blocks on `html[data-next-error]`, the `AnalyticsContractShape` rule warns about settings 0.5 ignores, `WRONG_FIELD_NAME` and browser QA accept the 0.5 names and markup, and `sdk repin` refuses a 0.4.x → 0.5 move the pages are not ready for. The `next-campaigns-sdk-bump` skill gains "Crossing to 0.5". The SDK support policy and the vendored attribute index stay at 0.4.43 (#742).
- Publishes `1.66.0+agent.8`: doctor advisory `built_output.family_script_divergence.diverged` compares a campaign's copies of family scripts with the family's own, from the bundled `contracts/family-script-reference.v0.json` (#729, #736).
- Publishes `1.66.0+agent.10`: doctor advisories under `built_output.script_observations.*` for campaign scripts that reach past the SDK's public surface: SDK-prefixed storage keys, a replaced `fetch` or `XMLHttpRequest`, `nextDebug`, and underscore members of the SDK globals (#729, #738).
- Publishes `1.66.0+agent.3`: goldens of doctor's output, commerce-signature vectors and `scripts/performance/doctor-cost.mjs`, the baselines the #730 work is held to (#732).

### Changed

- Publishes `1.66.0+agent.4`: a starter template used as-is keeps its pages, sections and copy, and the guided brief keeps the template's banner and timer by default (`template`) (F-197, #734).
- Publishes `1.66.0+agent.1`: the optional pixelmatch dependency moves from 7.2.0 to 8.0.0, so mismatch scores change for the same image pair (#715).
- Publishes the #730 doctor shared-input work. Nothing doctor reports changes in any of them:
  - `1.66.0+agent.5`: one bounded set of inputs per run (#733).
  - `1.66.0+agent.6`: the script syntax gate reads its script references through the run's shared inputs (#735).
  - `1.66.0+agent.9`: the campaign identity gate and the smoke checks' script reader read through the run's shared inputs (#737).
  - `1.66.0+agent.11`: the script syntax gate parses through the run's shared script programs (#741).
  - `1.66.0+agent.14`: the cart placeholder and smoke checks share one bounded parse per page (#743).
  - `1.66.0+agent.15`: each built page is parsed once for every check that reads its tree (#746).
  - `1.66.0+agent.16`: the evidence-debt pass reads the run's shared pages, and `doctor --ci` assesses evidence debt once (#747).
  - `1.66.0+agent.17`: the built-output validators take the check registry's context directly (#748).
- Publishes `1.66.0+agent.12`: the issue project automation pins `actions/add-to-project` v2.0.1 (#739).
- Bundled skills advance to `1.67.0+skills.1`, each one patch higher. Only the bundle revision lines and each skill's `version:` line change.

### Fixed

- Publishes `1.66.0+agent.2`: QA waits up to 15 s more for the SDK to finish rendering before it reads a page, so a slow SDK boot no longer reads as unmounted card fields, a missing CTA or a missing checkout select. Browser-load evidence gains `observation.sdk_display` and `sdk_display_ms` (#731).

## [1.66.0+agent.17] - 2026-11-10

### Changed

- **Doctor's built-output validators take the check registry's context directly (#730, milestone 4).** Nothing doctor reports changes. Sixteen built-output and gate checks (target root, fingerprint, pages, live-campaign refs, upsell selector scope, campaign identity, SDK markup, script syntax, family-script divergence, cart placeholders, smoke QC, SDK meta tags, build summary, route drift, content residue, proof attestation) were registered through a wrapper that unpacked the context into positional arguments. Each validator now takes the context object itself and is registered as is, so a check's inputs are named the same way at the registry and in the function. The exported ones (`validateBuiltOutputTargetRoot`, `validateBuildOutputFingerprint`, `validateCampaignIdentity`, `validateBuiltSdkMetaTags`, `validateBuiltRouteDrift`, `validateBuiltContentResidue`, `validateProofAttestation`) now take one context object instead of positional arguments, and each reads only the keys its own signature names: `validateCampaignIdentity` reads no `warnings` or `buildState`, and only it, `validateBuiltSdkMetaTags` and `validateBuiltRouteDrift` read `spec`. Spec, packet and source validators keep their signatures.

## [1.66.0+agent.16] - 2026-11-10

### Changed

- **Doctor's evidence-debt pass reads the run's shared pages, and `doctor --ci` assesses evidence debt once (#730, milestone 4).** Nothing doctor reports changes. Drift classification (which pages a rebuild changed, and whether the change touches commerce) read and parsed each changed page itself. It now reads page bytes through the run's input snapshot and takes the shared tree of the whole built page set when the checks already share one. Past the parse budget, or outside doctor (`record build`, readback, QA), it parses per use as before. A page past the nesting bound gets its own unbounded parse, so its classification is unchanged. `doctor --ci` assessed evidence debt during inspection and then again, from scratch, for the CI verdict. The CI verdict now reads the assessment inspection made from the same packet, report and built output. On a 16-page estate where every page changed since the recorded build, `doctor --ci` goes from 48 to 16 parses and runs 14% faster. On real-estate-a it reads 247 fewer files and runs 12% faster. On a 304-page estate where every page changed it goes from 2285 to 1981 parses and runs 7% faster. `record build`'s commerce signature still parses each page itself: it has to read the bytes as they are at record time.

## [1.66.0+agent.15] - 2026-11-10

### Changed

- **Doctor parses each built page once for every check that reads its tree (#730, milestone 4).** Nothing doctor reports changes. Doctor parsed each page up to six times: one tree for the upsell selector and SDK markup gates, a bounded tree for the cart placeholder and smoke checks, the script syntax gate's own tree, one parse in the live-campaign ref check and two in the CampaignSpec commerce-ref check. Within the nesting bound (512), the bounded parser builds the same tree as the others, with source locations the others ignore. So every check now reads the one bounded tree per page, shared only while the whole page set fits the parse budget (about 1.1 MiB of HTML). A page past the bound still reads `page_unreadable` in the cart placeholder and smoke checks. Every other check parses that page as it did before, unbounded, so it still sees every script and ref on it. A page set too large to share as bounded trees falls back to unbounded trees, shared up to about 2.1 MiB as before, and the script syntax gate then parses per use. The live-campaign ref and commerce-ref checks also read page bytes through the run's input snapshot. A certified family's `doctor --built` now parses a third as often (27 to 9 parses on olympus), with 11-15% lower peak RSS and 11-19% less wall time. A 304-page estate is too large to share and parses as before; its packet and CI runs read about 4% more files, because the commerce-ref check now reads the whole page set the live-campaign ref check reads.

## [1.66.0+agent.14] - 2026-11-10

### Changed

- **Doctor's cart placeholder and smoke checks share one bounded parse per built page (#730, milestone 4).** Nothing doctor reports changes. Both checks read the same built pages with the same nesting bound (512), and each parsed every page itself. The page inventory is now resolved once per run through the run's input snapshot. Each check still checks and reads its pages itself, taking the bytes from the snapshot while it holds them, so a failed read is never reused by the other check. Both checks get one bounded tree per page, so a 16-page estate parses each page once for these checks instead of twice. A page past the nesting bound reads `page_unreadable` in both checks, as before. The trees are shared only when the whole page set fits the parse budget, which the bounded trees share with the unbounded trees doctor's other gates already hold for the same pages (estimated at 56 and 30 times the HTML, about 0.74 MiB of HTML together). A larger set, such as a 304-page estate, still parses per check. The smoke checks also take the built-site scope from the run's snapshot instead of resolving it again.

## [1.66.0+agent.13] - 2026-11-09

### Added

- **Campaigns pinned to Campaign Cart SDK 0.5.0 pass doctor and QA without false blockers.** 0.5 keeps 0.4.x pages working through a legacy layer, and adds a `type="module"` loader that names the campaign with `data-campaign`, the API checkout field names, `data-next-field`, `data-next-action="acceptUpsell"` / `"skipUpsell"`, and `html[data-next-ready]` / `html[data-next-error]`. Every change below applies only to a page whose SDK is an exact release at or after 0.5.0 (its own loader pin, else the campaign's `sdk_version`), or matches markup a 0.4.x page never carries, so 0.4.x campaigns are judged as before. The vendored attribute index and the SDK support policy stay at 0.4.43 until the starter templates are verified on 0.5.
- **Doctor advisory `built_output.sdk_markup.removed_in_sdk_05`.** On a 0.5 page, each 0.4.x feature 0.5 removed warns once, naming what replaces it: `data-next-action="accept-upsell"`, `data-next-upsell-option` / `-select` / `-quantity`, `data-prospect-config`, `data-email-field`, `data-phone-field`, `data-min-phone-digits`, and in the page's inline or local scripts `googleMaps:`, `upsell:accepted`, `cart:package-swapped`, `order:redirect-missing` and `address:messages-loaded` listeners, `dl_package_swapped` and `next.fomo`. It never blocks.
- **Browser QA blocks on `html[data-next-error]`.** When 0.5 cannot start (`config`, `load`, `campaign`), the readiness wait stops at once, `observation.sdk_error` records the value, and `browser-sdk-error:<page>` fails as a blocker with the remedy.
- **CampaignSpec rule `AnalyticsContractShape`** warns (`blocked-events-ignored-sdk-05`, `custom-provider-ignored-sdk-05`) that `providers.*.blockedEvents` and `providers.custom` do nothing on a 0.5 pin, and points to `analytics.destinations` and `next.analytics.on('*', …)`.

### Changed

- **`WRONG_FIELD_NAME` accepts 0.5's field names.** `line1`, `line2`, `state` and `postcode` are accepted from 0.5.0, as version-gated names beside `first_name` and `last_name` (from 0.4.39) and `phone_number` (from 0.4.41), here and in `contracts/campaign-cart-checkout-field-contract.v0.json`. On a 0.5 page the hint for an unknown name is the 0.5 name (`zip` → `postcode`). The checkout contract scan reads `data-next-field` on a 0.5 page (`version_gated_binding_attributes`), with the card and payment keys as their own fields.
- **SDK markup's unknown-attribute note** counts the names 0.5 reads as known on a 0.5 page.
- **Campaign identity and QA key binding read `data-campaign`** (and identity reads `data-funnel`) from the Campaign Cart loader tag. QA binding reports it under the `meta` source kind.
- **Browser QA finds 0.5 markup.** The readiness wait, the contrast checks and the content-param reader accept `html[data-next-ready]`. The checkout form is `form[data-next-checkout="form"]` or bare `form[data-next-checkout]`. Checkout fields, the card and CVV mounts, the coupon input, the card radio and the same-as-shipping box also match `data-next-field` (and the API names on `data-next-checkout-field`), and the card expiry is typed into 0.5's single `card.expiry` input when the page has no month select. Upsell controls include `data-next-action="acceptUpsell"` / `"skipUpsell"`, and the checkout total includes `data-next-query="cart.total"`.
- **`sdk repin` refuses a 0.4.x → 0.5 move** (`refused_cross_minor`, exit 2, nothing written) while a loader `<script>` is not `type="module"` or a file references the 0.4 dist layout (`dist/index.js`, `dist/chunks/`), and lists each blocking line.
- **Skills.** `next-campaigns-sdk-bump` gains "Crossing to 0.5" (module loader, removed features, analytics, page state, lost open carts, and `scripts/migrate.mjs` only on built `_site` HTML) and a ready guard that works on 0.5. `next-campaigns-qa` accepts the 0.5 names. Bundle revision `1.66.0+skills.2`; each skill one patch higher.
- A comment in the analytics parity capture no longer says the SDK pushes to `ElevarDataLayer` on 0.5.

## [1.66.0+agent.12] - 2026-11-09

### Changed

- **Issue project automation updates its pinned action (#739).** `actions/add-to-project` moves from v2.0.0 to v2.0.1. An eligible issue already present in the project now skips successfully instead of failing when reopened. The collaborator gate, project destination and token permissions are unchanged. No campaign migration is required.

## [1.66.0+agent.11] - 2026-11-09

### Changed

- **Doctor's script syntax gate parses through the run's shared script programs (#730, milestone 3).** Nothing doctor reports changes. Each local script is now parsed once per run and mode, and the gate and the API/storage observations (#729) read the same program, where before each parsed it separately. The diagnostic is the same: same parser options, same source-free message, same line and column. A run whose scripts exceed the parse budget still parses per use.

## [1.66.0+agent.10] - 2026-11-09

### Added

- **Doctor warns about campaign scripts that reach past the SDK's public surface (#729, #730 milestone 3).** Advisory only: new warnings under `built_output.script_observations.*`, never a blocker, and no new gate, ready line or doctor check entry, so a campaign with nothing to observe reads exactly as before. Doctor reads each local script a built page loads, as a classic script or a module the way the browser does, and names the operation, file, line and column of a storage read, write or removal whose key starts with the SDK's `next-`/`next_` prefix (`sdk_prefixed_storage`), a replaced `fetch` or `XMLHttpRequest.prototype.open`/`send` (`network_global_replaced`), a reference to the SDK's `nextDebug` debugging global (`sdk_debug_surface`), and an underscore member reached from the SDK's `next` or `NextCommerce` global (`sdk_private_member`). A finding needs a verified receiver: a parameter or local variable named `sessionStorage`, `window` or `next` shadows the global unless it is a `const` or destructured alias of that global, and an underscore member on any other receiver is not reported. Among assignments, `=` and `&&=` replace `fetch` (the browser's is always defined, so `&&=` assigns over it); `||=` and `??=` never do and are not reported. In a classic script, assigning a top-level `var fetch` replaces it too, since that `var` is the global object's own property. `Object.defineProperty(window, 'fetch', …)` counts only when its written-out descriptor sets `value`, `get` or `set`. A script that parses but whose analysis does not finish gets one `built_output.script_observations.incomplete` warning instead of reading as clean, and the analysis walks the parse tree without recursion, so deeply chained valid code never stops doctor's report. Messages claim no SDK bypass or SDK ownership: a prefix or a fetch reassignment alone does not establish either. The certified shop-three-step family's billing script now shows three `sdk_prefixed_storage` warnings, for its reads of `next-checkout-store` and `next_funnel_name__<scope>`. This check parses each script once per run and mode, holding the programs on the run's input snapshot (whole set or none, within its parse budget); the script syntax gate still parses the same scripts separately, so each local script is parsed twice per run.

## [1.66.0+agent.9] - 2026-11-09

### Changed

- **Doctor's campaign identity gate and the smoke checks' script reader read through the run's shared inputs (#730, milestone 4).** Nothing doctor reports changes. The campaign identity gate shares the run's built-site scope and page bytes with the upsell selector-scope and SDK markup gates, so packet doctor resolves that scope once less, and it reads the local scripts its pages load through the run's snapshot, which the script syntax gate reads too. Which scripts it reads and how it resolves them are unchanged. The smoke checks' anchor script hint keeps its script cap, size cap, site-root containment and unread reasons, and takes the bytes of a script it may read from the same snapshot.

## [1.66.0+agent.8] - 2026-11-09

### Added

- **Doctor compares a campaign's copies of family scripts with the family's own (#729, #730 milestone 3).** An advisory: it never blocks. When the template family is known (the packet's decided family, or `--family` for `doctor --built`), each local script the built pages load is compared with the family's files. A copy identical to any family file reads as identical. Any other copy is a candidate for the family file at the same built path, or else the one family file with its name, and is diffed against it. An edited copy warns under `built_output.family_script_divergence.diverged` with its line counts and hunks, the family file's upstream path, and the reference used: the starter-templates commit and the SDK version the family pins there. A nomination never claims ancestry, because no build records it. `config.js` is generated configuration and is listed apart, never compared. The record is `derived.family_script_divergence`.
- **A bundled family script reference.** `contracts/family-script-reference.v0.json` holds the bytes, SHA-256, upstream path and SDK applicability of every certified public family's `js/` scripts at the commerce-surface catalog's pin, with one blob per distinct script. It ships in the npm package, and `check:pack` loads it from the packed tarball and verifies every blob. Private families are never bundled, and their comparison reads as unavailable. `npm run check:family-script-reference` fails when the reference is stale, and the catalog refresh workflow regenerates it.

## [1.66.0+agent.6] - 2026-11-09

### Changed

- **Doctor's script syntax gate reads its script references through the run's shared inputs (#730, milestone 3).** Nothing doctor reports changes. Each built page's `<script src>` references are resolved once per run: against the base in effect when the browser prepares each script, under the site root and then the campaign directory, as classic or module, with unclosed scripts and symlinks that leave the site root kept apart. The gate reads page and script bytes through the run's snapshot and shares the run's built-site scope with the upsell selector-scope and SDK markup gates, so packet doctor resolves that scope once less. A script it cannot read is still skipped as before, and missing, outside-site and unclosed scripts still warn.

## [1.66.0+agent.5] - 2026-11-09

### Changed

- **Doctor shares one bounded set of inputs per run (#730, milestone 2).** Nothing doctor reports changes. Within one run, the upsell selector-scope and SDK markup gates resolve the built-site scope once and read each built page once, and they share one HTML parse per page when the run's pages fit the parse budget. Every spec-page route lookup walks the campaign's source pages once per run instead of once per page per check. `doctor --built` now runs in the same read-only snapshot as packet doctor. What a run keeps is capped, and nested runs count against the same caps: 16 MiB of file bytes and their decoded text across 4,096 files (a file counts three times its size), 64 MiB of parsed pages (estimated at 30 times their source size, so pages share one parse while their HTML totals about 2.1 MiB), 256 shared collections, and four levels of nesting below the outermost run. Past a cap, an input is read or parsed each time it is used, as before. A page set too large for the parse budget is never partly kept, because keeping a few parsed pages slows every later parse. Everything a run keeps is dropped when it returns, so `record`'s inspection after its write reads fresh files.

## [1.66.0+agent.4] - 2026-11-08

### Changed

- **A starter template used as-is keeps its content (F-197).** Told to use a starter as-is, a build agent removed the landing page, the stock reviews, the guarantee, the as-seen-in logos, the countdown and the promo banner, and rewrote the upsell copy. The toolkit pointed it there: the brief summary said "template placeholders removed" and, with nothing to fill them, the guided draft set the promo banner and timer to `none`. As-is now means the template is the design: keep its pages, sections and copy, swap what CampaignSpec owns (product names and images, prices and discount figures, promo codes, store name and support details), fill literal placeholder text from the product, and leave anything that looks like demo content in place, listed in the handoff for the operator to decide.
- **The build prompt states that rule** for every page whose authority is the starter template, and for opted-in template-stock pages. Template-stock pages still need the operator's opt-in per page.
- **The guided brief keeps the template's banner and timer.** With no CampaignSpec surface to fill them, `promo_urgency.header_claim_source` and `promo_urgency.timer_label` default to the new value `template` instead of `none`. A promo code the campaign does not have is still emptied. Question `promo_urgency_copy` gains the option to keep them as the template has them; `none` still removes them. A brief that already sets `none` is unchanged.
- **The brief summary says "template placeholders blocked"** instead of "template placeholders removed", which is what the setting it reports, `template_residue_policy.block_placeholders`, means. Browser QA still blocks literal placeholder text.
- **The countdown keeps its one rule.** In a build with a brief payload, doctor still blocks a countdown rendered without `offer.urgency.verified` (`content_residue.unverified_urgency`); the build prompt and docs now say to blank its label there instead of keeping it.
- **docs/entry-points.md** gains "Using a starter template as-is"; docs/campaign-build-brief.md describes the new default.

## [1.66.0+agent.3] - 2026-11-08

### Added

- Pre-refactor characterization for the doctor shared-input work (#730, milestone 1). Nothing doctor reports changes. Goldens of doctor's current output now cover the built, packet and CI entry points: the certified families, the existing doctor fixtures, and pre-build, partial, capped, conflicting-role, waived and failing cases. Literal commerce-signature v1 vectors and saved Assembly Reports pin `buildCommerceSignature`, `classifyDrift` and the recorded build history byte for byte. `scripts/performance/doctor-cost.mjs` measures doctor's file reads, scope walks, parses and memory without changing source. These are compatibility baselines, so a later refactor that changes a golden is a regression to fix, not a file to regenerate.

## [1.66.0+agent.2] - 2026-11-08

### Fixed

- **QA waits for the SDK to finish rendering before it reads a page.** Network idle was the only wait, capped at 5 s. On a slow SDK boot, QA read a local checkout with its card iframes, its shipping country select and its upsell price block still unmounted. It reported 0 px card fields in `browser-payment-geometry`, `sdk_not_ready` or `missing_route_cta` in `browser-primary-cta`, and a test order blocked on `Missing checkout select: country` with no order placed. A rerun of the same files passed. Now a page that loads the SDK gets up to 15 s more to report ready, by the readiness rule of the contrast checks, both in the browser checks and in test-order page loads. The checkout card check also waits for the card iframe and for `next-loading-spreedly` to clear. Inside a test-order step the wait holds back two 5 s settle allowances of that step's remaining time and takes at most half of the rest. Browser-load evidence gains `observation.sdk_display` (`not_declared`, `ready`, `timeout` or `unreadable`) and `sdk_display_ms` (`docs/browser-observation.md`). A page that never reports ready is read after the cap, as before, and adds up to 15 s to its browser checks.

## [1.66.0+agent.1] - 2026-11-08

### Changed

- Upgrade the optional pixelmatch dependency from 7.2.0 to 8.0.0 (#715). Its color comparison now uses OKLab/HyAB instead of YIQ, so mismatch counts, percentages, heatmaps, and worst-section rankings may change for the same image pair. Review comparisons using the recorded dependency version; do not treat scores from v7 and v8 as directly comparable. Visual differences remain reviewer diagnostics and do not change Polish readiness.

## [1.66.0] - 2026-11-07

Funnels handed off before 1.62.0 can now reach small checks without a test order. To take it, pin `@nextcommerce/campaigns-os@1.66.0`. Nothing changes for a funnel unless a named person runs the new command.

### Added

- **`record baseline` (#716).** `campaigns-os record baseline --packet <packet> --accepted-by "<named person>" --reason "<why>"` accepts a handed-off funnel from before markup hashes as the starting point, one time per funnel. It tests nothing and places no orders. After it, a page-only change owes QA on that page alone, and a commerce-affecting change still owes the full Polish and QA. It refuses a funnel whose last QA was blocked, one where no QA ever completed, one whose records have markup hashes, and one where no full QA is owed.
- **The stage status `baseline_accepted`.** Polish and QA take it from `record baseline`. It ends the ladder, so `next` moves on, but it is never `completed` and never hands a campaign off. What those stages held moves to history, so its purchase proof stops counting. A passing `qa run --page` leaves QA at this status, and only a completed full QA ends it. Progress snapshots read it as `unknown`.
- **Reports say what it is.** Doctor warns `qa.baseline_accepted`, and `doctor --ci`, readback and `next` say QA rests on a baseline and no purchase has been tested since. `evidence_debt.qa` gains `baseline`, and the Assembly Report gains a top-level `commerce_baseline`, which keeps the status, warnings and skip reason of what it replaced.

## [1.65.0+agent.1] - 2026-11-07

Commercial parity now checks `package.price` as well as `bundle.*.price`. Starter upsells use `package.price`, so a funnel could pass every calculate scenario with no printed price compared. No pin change is needed to read verdicts; the behavior ships in the next release.

### Changed

- **`package.price` and `package.<ref>.price` are compared as rendered.** Under `qa run --browser`, each visible node the SDK has filled is compared with calculate's `unit_price` for that package's row on the page. The source holds a template placeholder (`$9.99` on a starter upsell), so the source text is never compared. A difference is the existing warn-only `price-claim-mismatch`. That includes a page printing `package.price`, the list price, beside a live offer.
- **What cannot be compared is named.** A run without `--browser`, a rendered page that showed none of the claims, a visible node the SDK never wrote, or a claim with no package id, no single exact row or unreadable text each writes a `commercial-parity:incomplete:<code>` warn row and never a mismatch. A run without `--browser` on a page with these claims now reads `incomplete`, so it stays at `ready_with_exceptions`.
- `verdict.commercial.package_price_claims` counts these claims, and they count toward `extracted_price_claims`, `compared_price_claims` and `unresolved_price_claims`. Journey rows from the `./commercial-journey` export carry `unit_price` when calculate sends it, and captures from `./commercial-parity` carry `package_price_claims`.

## [1.65.0] - 2026-11-07

A QA run whose commercial parity stopped short no longer reads as a clean result. Commercial status `incomplete` now keeps the verdict at `ready_with_exceptions` and names the cause and the fix in `exceptions[]`. It stays warn-only: nothing new blocks, and the exit code does not change. To take it, pin `@nextcommerce/campaigns-os@1.65.0` and refresh the installed skills to `1.65.0+skills.1`.

### Changed

- **Incomplete commercial coverage is an exception.** A spec with no `campaign.campaigns_api_key`, for example, used to run 0 of its calculate scenarios and could still report `ready`, with the gap visible only under `verdict.commercial`. The verdict is now `ready_with_exceptions`, with a warn row `commercial-parity:incomplete:missing_campaigns_api_key` whose `actual` says what was not compared and how to fix it.
  - A cause an earlier one already explains writes no second row, so a missing key does not also report every page as unpriced. Read the row for what to do: the set of codes is not a contract.
  - Not every cause has a repair. A store coupon, two bound prices on one page, a run in a currency other than the Map's and a funnel over the check's limits say what this run did not compare, and these runs stay at `ready_with_exceptions`.
  - The committed sidecar keeps the row's id, which names the cause. The verdict's `commercial` section gains `incomplete_reasons` with the same causes, and `qa run` prints them under its commercial line.
  - A run that was `ready` only because the gap was invisible now records its QA stage as `completed_with_warnings`, and its Run Record lists `pricing` among its gap classes. Both dispositions still end a run session.
- **A crash in the commercial check is reported the same way.** It used to leave status `not_run` and the verdict untouched, with a line on stderr. It now reads `incomplete` with the cause `commercial_runner_error`. Runs a gate blocks keep `not_run`, since those verdicts are already `blocked`.
- The verdict schema's `disposition` and `commercial.status` descriptions say the above, and it documents `commercial.incomplete_reasons`.

## [1.64.0] - 2026-11-07

Developers changing a live funnel from a fresh clone can now get going, and the reports say what they compared. To take it, pin `@nextcommerce/campaigns-os@1.64.0`, run `spec fetch` once on each repository set up from a saved Map, and commit the file it writes. These come from the first post-handoff trial on #716.

### Added

- **`spec fetch` (#716).** `campaigns-os spec fetch --packet <packet>` restores a saved-Map packet's CampaignSpec on a checkout that lacks it, by the same fetch intake makes. It never replaces a copy on disk, because that copy can hold `spec derive` edits the Map doesn't have, and it doesn't write the packet or the records. Its `bound` result says whether the copy matches the spec the records were made against. A doctor `spec.local_path` error for a missing Map copy now names the command.
- **`built_output.absent` doctor warning (#716).** When the build stage is complete and `_site/<route>/` isn't there, doctor says the records were not compared with this checkout, and `next` says so at `done`. A fresh clone used to read as finished however much source had moved.

### Changed

- **The fetched CampaignSpec is committed (#716).** `.campaign-runtime/fetched-specs/` leaves the managed `.gitignore` block, and an existing block loses the line on the next setup command or `spec fetch`. The committed records are bound to this file and `spec derive` writes into it, so another machine can't rebuild it from the Map once it has been derived.
- **`doctor --ci` names what it compared (#716).** Each owed stage's report line gives the build it last checked, with the date when QA completed. When the latest change alone is page-only but an earlier rebuild since that check wasn't, the report names that rebuild, so it no longer seems to contradict `record build`. `evidence_debt.<stage>.change` gains `commerce_rebuild`, and `evidence_debt.qa` gains `reviewed_at` when QA completed, each only when there is a value.
- **Clearer wording for a pre-1.62 build (#716).** `commerce_signature_unavailable` now reads as a build from before the markup hashes existed.

### Fixed

- **The docs on pre-1.62 records (#716).** They said such a change reads as `unknown` until `record build` records a signature. It reads as `commerce_affecting`, and `record build` doesn't clear it. Page-only changes start after one full QA on 1.62.0 or later, and the docs now say so.

## [1.63.0+agent.1] - 2026-11-02

The `PagePackage` type accepts `prices: null`, as the schemas and the `PackageCurrencyPrices` rule already did. No pin change is needed to read specs; TypeScript callers that pass `null` stop failing type checks on the next release.

### Fixed

- `PagePackage.prices` is typed `PackageCurrencyPrice[] | null`, like the package's other nullable fields. Schemas v4 and v5 allow `null`, and the rule treats it as absent, so a spec that validated could fail to type-check. (#714)
- The authoring guide's `prices[]` section says to refresh the Map after any price change: `spec derive` refreshes `price` and `price_retail` but not `prices[]`, so a default-currency change otherwise leaves `price` and that currency's `prices[]` entry disagreeing.

## [1.63.0] - 2026-10-31

CampaignSpec can carry a page package's price in each currency the campaign sells in, and validation warns when a package has no price in one of them. To take it, pin `@nextcommerce/campaigns-os@1.63.0` and refresh the installed skills to `1.63.0+skills.1`; the skill text changes only in its stated revision.

### Added

- **`prices[]` on a page package (#714).** A row in `funnels[].pages[].packages[]` may carry `prices: [{ currency, price, price_retail?, price_recurring? }]`, one entry per currency the Campaigns App prices the package in, read from the Campaigns API in that currency (`GET /campaigns/?currency=<code>`). `price` and `price_retail` stay the default currency's. The field is optional and additive in schemas v4 and v5 and in the `PagePackage` type (with `PackageCurrencyPrice`), and the authoring guide's Campaign Currencies section shows it.
- **`PackageCurrencyPrices` rule (#714).** A warning, tagged `fast` and `spec-only`, so `doctor` and Map Builder both run it. For a row that carries `prices[]`, it reports a currency in `campaign.available_currencies` or `campaign.currency` with no entry, since the Campaigns API leaves an unpriced package out of the campaign in that currency; an entry without an ISO 4217 `currency` and a non-negative decimal `price`, or with a malformed `price_retail` or `price_recurring`; and a currency listed twice. A row without `prices[]` (absent or null) is not checked, and malformed campaign currency codes stay with `CampaignCurrencies`.

## [1.62.0] - 2026-10-30

This release makes the path from a Map to a working campaign shorter to start and cheaper to maintain. CampaignSpec validation catches a checkout nothing sells into and malformed currencies, and it carries the starter templates' analytics vendors. One project can hold several funnels. After handoff, `spec derive` keeps the spec in step with the repo's pages and the live campaign. A change to some pages' copy owes QA on those pages only. `qa run --test-order` holds test purchases back from the analytics vendors it can intercept (all of the template vendors except Northbeam), and `qa run --currency` blocks when the currency did not take. To take it, pin `@nextcommerce/campaigns-os@1.62.0` and refresh the installed skills to `1.62.0+skills.1`.

### Changed

- **Several funnels in one project (#719).** The first funnel set up in a Page Kit project keeps `campaign-runtime.build.json` and `.campaign-runtime/`. Each later funnel gets `campaign-runtime-<route>.build.json` and keeps its Build Context, Assembly Report, doctor output, theme output, inputs, QA verdict sidecar and Run Records under `.campaign-runtime/funnels/<route>/`, which the packet records as `assembly.runtime_dir`. Every `--packet` command reads and writes that funnel's records.
  - `readback` without `--packet` refuses, naming each packet and its route, when the project holds more than one funnel. `tooling status` then reads no packet pin.
  - `prepare-build` no longer replaces another funnel's Build Packet, including one named with `--out`. `--force` replaces it on purpose: `prepare-build --out campaign-runtime.build.json --force` renames the route of a project's first funnel and keeps its records where they are. When a new route is set up beside an existing funnel, prepare-build prints a `Funnel:` line with the rename steps.
  - Two funnels set up at the same moment no longer collide: the run that waited for the target lock stops and asks to be run again.
  - Existing single-funnel projects read their records where they already are, with no setup rerun. The managed `.gitignore` block gains `.campaign-runtime/funnels/*/run-records/`.
- **`spec derive` after handoff (#721, #531).** A campaign is handed off once its deploy or its QA has completed. From then on derive adds a page the page tree builds that no spec page binds (id from the file name, type from its page-kit `page_type`; a checkout file with `next_step` is added as a `checkout_step` when it has a `step_number`, as a `checkout` that forwards to the Checkout in a v4 spec, and as a `select` page when it has none), removes a page whose built file is gone (matched by page id), and sets the routing on the edges that name those pages from the page files' `next_url` / `decline_url` / `next_step` frontmatter, rewriting the matching `sdk_hints.meta_tags` routing hint. A page file that is gone while a new file of the same page-kit `page_type` appears is read as a rename: neither change is applied and derive reports `page_renamed`, so the page's authored packages and offers are kept. Page order is reported as not derived, and so are an added page's packages (`page_packages_not_derived`): they are authored, and doctor blocks on `CheckoutPathHasPackages` or `UpsellHasPackages` until they are set.
  - Once the campaign is built, derive makes the same read-only `GET /api/campaign` doctor makes and refreshes the fields the spec mirrors from the Campaigns App: each page package's name, price, recurring price, product, variant and availability, the offer records, and each page's offer copies. Which packages and offers a page carries stays authored, and a price never comes from the repo. `--no-live-refs` sends nothing; `--proxy-base` names the proxy. The effects contract declares the read on both `spec derive` rows and advances its `contract_version` to 1.3.0, because an existing row's declared effect changed.
  - `record spec` binds a move of page routes: it re-projects every page's page-kit target in the packet and the Build Context and rewrites the Design Source Package's page surfaces and references. On a handed-off campaign it also binds a page added or removed, without intake. A respelling that projects to the same targets keeps the build, Polish and QA. A `record spec` that stopped part way is finished by the next one. It refuses a change that moves the route root or slug, leaves a routing hint stale, puts two pages on one target, or would rewrite a Design Source Package that prepare-build did not synthesize or that was edited since.
  - Doctor blocks when a routing hint (`next-success-url`, `next-upsell-accept-url`, `next-upsell-decline-url`) names a route its page no longer has (`spec.routing_hint_stale`). `spec derive` and `record spec` use the same check.
- **Small changes owe small checks (#720).** After launch, a change that touches only some pages' HTML and leaves checkout pages, commerce markup, routes, scripts and the campaign's Page Kit config entry alone owes QA on those pages only, and Polish is advisory for it. Any other change still owes the full Polish and QA. A page-only change extends only a review that completed and that no brief or spec change has made owed since.
  - `record build` keeps `stages.assembly.commerce_signature` (one hash per page over its commerce-bearing markup, plus the config entry) and `stages.assembly.build_changes`, each rebuild classified `page_only`, `commerce_affecting` or `unknown`.
  - Readback's `evidence_debt` gives each owed stage a `change` object; Polish gains `advisory`, QA gains `scope` and `owed_pages`, and `clean` ignores advisory Polish. `doctor --ci` names the change it found and what each stage owes.
  - New `qa run --packet <packet> --page <page_id>` (repeatable) checks only the named pages and places no test orders. It pays the page-only debt and keeps the purchase proof of the full run it extends. It refuses a commerce-affecting change, an unrecorded rebuild, a changed page left out, a last QA that did not complete, QA that a `qa_policy` or CampaignSpec change owes, and `--test-order` or `--vendor-beacons`.
- **Analytics vendors in the spec (#689).** The CampaignSpec types and both schemas add `analytics.vendors.<vendor>` for the starter templates' adapters (GA4, AppLovin Axon, Taboola, Triple Whale, TikTok, Northbeam, Snapchat, Pinterest) in the shape Map Builder saves: `enabled`, `id`, `platform`, `identityEnabled`, `allowedEvents`, `blockedEvents`. `AnalyticsContractShape` warns on an unknown vendor, an enabled vendor without an id, and event lists that are not arrays. `spec derive` copies each vendor's `_data/campaigns.json` id key (`ga4_id`, `triplewhale_name` and the rest) into `analytics.vendors.<vendor>.id` with the same empty-value and placeholder rules as GTM and Meta. The new advisory doctor check `page_kit.analytics_vendors` warns when the spec and `campaigns.json` disagree about a vendor or its id.
- **Test orders stay out of vendor reporting (#689).** `qa run --test-order` answers requests to the known beacon endpoints of GA4, Meta, TikTok, Snap, Pinterest, Taboola, Triple Whale and AppLovin Axon with a local empty response in every browser context it opens. Loader scripts still load, and those contexts block service workers. The new `browser-test-order:vendor-beacons` row records per vendor how many requests the page sent, whether one named a purchase, and the ids and events, and it lists configured vendors that sent nothing, that it cannot observe, or that are not intercepted (Northbeam, whose beacon host is unconfirmed). The row is evidence that the page sent them, never purchase proof, and it never blocks. `--vendor-beacons live` sends them to the vendors; it is refused without `--test-order`. `qa parity` orders are not intercepted.
- **`qa run --currency` checks the currency took (#713).** Each test order gets a `browser-order-currency:<path>` row that blocks when the order came out in another currency or recorded none. Commercial parity asks for expected totals in the run currency, and a calculate response in another currency is a `commercial-currency:<RUN>:<ANSWERED>` blocker. When the run currency is not the Map's, the fallback prices in the page source are left unresolved instead of compared. Runs without `--currency` are unchanged.
- **Polish layout conventions (#700).** At the mobile width, Polish warns (`layout.conventions`, acceptable with `checkpoint accept`) when a fixed or sticky CTA bar holds more than its one link or button (`floating_cta`), and when a purchase, accept or submit label is under 16px (`cta_label_size`). The thresholds live in a new `layout_conventions` block in the shared commerce brand contract. Readability records captured before this release show the check as not captured until the next `polish capture`.
- Skills: `next-campaigns-qa` covers default beacon interception, the `--currency` blockers and page-scoped QA; `next-campaigns-sdk-bump` the beacon default and the currency blockers; `next-campaigns-os` per-funnel records, `spec derive` after handoff and the page-only exception to full Polish and QA; `next-campaigns-os-setup` and `next-campaigns-build` setting up and building a later funnel; `next-campaigns-polish` the layout warnings. The QA and Polish skills read a later funnel's brief and report under its runtime directory. The installed agent context names the page-scoped QA path. Bundled skills advance to `1.62.0+skills.1`.

### Added

- **A checkout something sells into (#711, #206).** New CampaignSpec rule `CheckoutPathHasPackages`: every path from an entry page to a Checkout must pass a page with a main-cart package entry (one marked neither `is_upsell` nor `is_order_bump`). Bump rows alone, and packages on upsell, downsell or thank-you pages, do not count. Paths follow routing fields, never page order or names. It is an error, or a warning when `build_scope.mode` is `partial`, and doctor reports it as `spec.validation`. The main-cart entry contract is in `docs/template-family-contracts.md`.
- **Currency codes (#714).** New CampaignSpec rule `CampaignCurrencies`: `campaign.currency` and every `campaign.available_currencies` entry must be a three-letter upper-case ISO 4217 code (an error, with the code to write for a near miss such as `"usd"`). A default currency missing from a non-empty `available_currencies` is a warning. The schemas and authoring guide say the spec owns `available_currencies`, listing every currency including the default; the Campaigns App's `additional_currencies` is not a spec field.
- The CampaignSpec schemas and authoring guide say that on an upsell or downsell page every package row is that page's offer, never an order bump, whatever `is_upsell` says (#710). Campaigns OS already read it this way, and tests now hold it.

### Fixed

- Directory locks (#514): a command that finds the target lock or the progress allocation lock held by a live process of another Campaigns OS release refuses at once and names that process (`ELOCKFORMAT`), instead of racing it. Lock owner records carry `lock_format: 2`, so a holder from an earlier release is refused too; dead holders are still recovered. Two releases that start in the same instant are still not detected, so run one release against a target at a time. The holder also removes `.abandoned-<token>` directories left by an interrupted recovery, and an unreadable directory at the lock path is named as such.
- Every command refuses a `--flag=value` token, as it refuses any flag up front, and says to write the flag alone (an on/off flag) or `--flag value`; the message names the flag, never the value. Such a command does nothing first: the stale-session closeout that otherwise precedes argument refusal is skipped, as it is for a valued `--dry-run`, because the token's value (a `--packet`, `--target` or `--proxy-base`) is not read. Under `doctor --ci` the refusal is a usage error (`doctor.ci.usage`, exit 2). The shared parser read the token as an unknown key and dropped it, so `qa run --page=upsell1` ran a full QA and `--test-order=common` placed no orders. `standardize`, `page-kit sync` and `spec derive` already refused it as an unknown flag.
- 1.61.0 residuals (#707): the changed-page list survives `record build`; a reference refused for its location keeps its `location` on a stale-bound row; the readability reader passes an undefined `buildOutput` through unchanged.

## [1.61.0+agent.2] - 2026-10-29

The `next-campaigns-sdk-bump` skill (1.0.7) takes the findings from its third live run, the first on a static repository. Step 3 now has a table of known changes a bump can cross, and step 6 names the 3-D Secure test card. `sdk storage-check` no longer fails on large repositories, and its inventory error now says why. Refresh installed skills with `install-skills` to get it.

### Changed

The `next-campaigns-sdk-bump` skill (1.0.7, bundle `1.61.0+skills.2`) takes the third-run findings on campaigns-os#683:

- Step 3 has a table of known changes by version. 0.4.32: the checkout page no longer emits `order:completed` when it creates an order. The skill prefers the SDK's `dl_purchase`, which fires once per order; a capture that stays hand-wired moves to the first page after checkout, reads the order by the order's `?ref_id=`, and sends once per order, and step 6 reloads that page once with beacons blocked to prove it. 0.4.41: the card fields are Spreedly's hosted fields loaded by NEXT's payment script, so a page's own Spreedly `iframe-v1.min.js` tag, calls on the `Spreedly` global and CSS aimed at the v1 frame ids are removed or ported in the same commit as the pin move, after confirming the campaign has a payment key. 0.4.42 points at the `next:initialized` guard and 0.4.43 at the Shop Pay check. A page with a hand-written `modulepreload` list of SDK files rebuilds it from the target tag's `dist/` or removes it.
- Step 6 names the 3-D Secure test card from `docs/qa-and-test-orders.md`, links the platform's testing page, and asks the developer to confirm the gateway is in test mode before placing the order.
- Step 4 says that the old storage-check failure below means the pinned Campaigns OS is npm 1.61.0 or earlier, to update the pin, and not to run the check on a copied repository, which can lose tracked files.

### Fixed

- `sdk storage-check` lists only the tracked files under `--scope` (`git ls-files -- <scope>`), so a large repository no longer passes Node's 1 MiB default buffer. Before this, a repository with more than about 25,000 tracked paths stopped with `Cannot inventory tracked Git source files.` (#717)
- That error now reads `Cannot inventory tracked Git source files: <reason>`, with Git's first stderr line as the reason, or, when Git printed nothing, how it ended (its exit status, the signal that stopped it, or a spawn error code), or a request to narrow a scope whose list passes 256 MiB. `docs/sdk-storage-compatibility.md` says so.

## [1.61.0+agent.1] - 2026-10-24

### Changed

The vendored starter catalog is re-synced to campaign-cart-starter-templates `5711e22` (was `b38343e`). That range carries:
- campaign-cart-starter-templates#246: tiered offers use one shipping method plus a free-shipping card coupon, in place of a separate free-shipping method. The CampaignSpec fixtures follow.
- campaign-cart-starter-templates#248: the Apollo Template Reference is re-stamped `sdk-0.4.43-shipping-coupon-tiers-2026-10-23`.
- campaign-cart-starter-templates#250: the MV families' `removeWhenUnsupported` names `variant_slots[].vouchers` for the tier coupon, as the bundle families do, in place of the removed free-shipping row.
- #247, #249 and #251: recorded SDK 0.4.43 verification evidence.

The certified-family fixtures are regenerated at the pin with page-kit 0.3.0, which is what the starter repository now pins. They were last rendered at `3987b18` with page-kit 0.2.0. The payment-chrome `asset_pin` moves to `5711e22`. Its five images have the same bytes there, so no hash changed. Two test files no longer depend on starter data that moved: the live-campaign drift tests give their saved Map its own second shipping method, and the Apollo Template Reference test reads the expected stamp from the catalog. The two payment-chrome tests pass again because the pin moved. The SDK pin and the support policy do not change.

## [1.61.0] - 2026-10-23

This release gathers the whole 1.60.0 line into one installable version and adds two things of its own. Intake now records a declared design file as the authority for a page, and Polish reports element-level differences between the source render and the built page as warnings an operator can review. To take it, pin `@nextcommerce/campaigns-os@1.61.0`, refresh the installed skills to `1.61.0+skills.1`, and run `polish capture` again before the next completed Polish record. Doctor cannot open design files yet, so a recorded file reads `unexercised` rather than verified.

### Changed

- Publishes `1.60.0+agent.1`: `qa run --site` requests the campaign's pages under `/<slug>/` instead of joining each route straight onto `--base-url` (campaigns-os#683).
- Publishes `1.60.0+agent.2`: `analytics-correctness:tag:meta` passes when the declared Meta pixel initialises and tracks in the page even if no `facebook.com/tr` request is seen; a replaced `fbq` reads `unmeasured` (campaigns-os#686).
- Publishes `1.60.0+agent.3`: doctor's SDK markup check gains the `PAGE_TYPE_ATTRIBUTE` and `UPSELL_PAGE_TYPE_MISSING` advisories, because the SDK reads the page type only from `<meta name="next-page-type">` (campaigns-os#683).
- Publishes `1.60.0+agent.4`: the `next-campaigns-sdk-bump` skill takes the second-run findings on campaigns-os#683 (per-slug live status, the reload bar, the market pin, vendor beacon disclosure, up-front gate answers), and doctor's SDK attribute index moves to Campaign Cart v0.4.43.
- Publishes `1.60.0+agent.5`: `qa run`'s test customer and shipping address flags are documented and supported, and a non-USD `--currency` with no `--test-country` warns (campaigns-os#683).
- Publishes `1.60.0+agent.6`: `sdk storage-check` names an out-of-range `--target-sdk` up front and marks SDK prefix loops in its report (campaigns-os#683).
- Publishes `1.60.0+agent.7`: installed users receive the quickstart, access, source-adapter and CampaignSpec authoring guides, and the package check verifies documentation links and headings inside the installed package.
- Publishes `1.60.0+agent.8`: readback reports when a changed build requires Polish or QA again, and `doctor --ci` reports that evidence debt for campaign pull requests. Installed agent context describes revising a live campaign and renewing its evidence (campaigns-os#695, campaigns-os#699).
- Publishes `1.60.0+agent.9`: completed Polish requires current package captures, with a captured build screenshot for every planned route; source renders are captured beside them for comparison. The review handoff includes visual reference warnings and image differences for operator review; pixel scores do not decide fidelity (campaigns-os#696).
- Publishes `1.60.0+agent.10`: the brand theme carries the design source's fonts and button radius onto commerce pages. `theme generate` writes `brand-fonts.css` beside `brand-theme.css`, and `record theme` refuses a styled commerce page that doesn't load it (campaigns-os#703).
- Intake records a manifest `design_file` as the page's authority and its HTML export as derived from that file; a Figma spec `design_source` records that lineage only with figma-sections-export provenance that passes doctor's `source_html.producer_provenance` check without a waiver. This version cannot read design files, so `design.access` reports `unexercised` with `design_access_missing` for a recorded file and explains how to continue or compare the export and file by hand; a changed design file or conflicting declaration is listed for review; an absent declaration reports `design_reference_missing`, with recovery by restoring it or rerunning intake with `--force` to drop the recorded file (campaigns-os#697).
- Polish probes the source and built renders and reports element-level differences in geometry, typography, colour and copy as warnings an operator can review and accept; they never block Polish or change readiness (campaigns-os#697).
- The readback schema now describes the optional `evidence_debt` field, its `current`, `owed` and `unknown` stage statuses, reasons and changes against the retained assembly manifest. Any owed Polish or QA stage makes `clean` false; unknown debt still needs review when `clean` is true.
- Bundled skills advance to `1.61.0+skills.1`.

## [1.60.0+agent.10] - 2026-10-23

The generated brand theme now carries the design source's fonts and button radius onto the commerce pages, where before it carried only the colours. `theme generate` writes a second file, `brand-fonts.css`, beside `brand-theme.css`. Copy it into the campaign's `assets/css/` and load it on the same pages, because `record theme` refuses a styled commerce page that does not load it. A source that ships no font files of its own gets the same CSS as before.

### Changed

Brand theme carries the design source's type onto commerce pages, not only its colours:

- `theme inspect` / `theme generate` read the `@font-face` rules the source ships and the families its headings, body copy and buttons use, plus the button `border-radius`. `var()` references resolve through custom properties on `:root`, `html`, `body` and the class a stylesheet scopes itself under (the importer's `.cc-import`). They map to next-core's `--_text---font-family--heading`, `--_text---font-family--primary` and `--radius-size--buttons` (new `typography` block in `contracts/brand-theme-target-tokens.next-core.v0.json`). Each family is followed directly by the generic the source declared for it. A family is mapped only when the source ships a face for it; one that can't ship is a `theme.typography.face_unavailable` warning and is listed in the report's `typography.unavailable`. The radius takes `0` or one to four lengths or percentages, lists any other button radius in `typography.radius_rejected`, and is mapped only alongside a family, so a source without brand faces generates the same CSS as before.
- The font-family tokens are emitted in a `:root, body` block, because next-core re-declares them on `body` at its 991, 767 and 479px breakpoints and a `:root`-only value held on desktop alone. `validateGeneratedCss` accepts that block.
- `theme generate` writes `.campaign-runtime/theme/brand-fonts.css` beside `brand-theme.css`: only `@font-face` rules for the mapped families, always with `font-display: swap`, every format of a face kept, and URLs relative to `assets/css/`. Remote, `data:`, root-relative, missing, or outside-root face files (checked on real paths, so symlinks out are caught) are left out with `theme.typography.face_src_dropped`. The theme report gains `typography`, and `generated.fonts_css_path` names the file.
- `record theme` refuses a styled commerce page that doesn't load a copy of the generated `brand-fonts.css` (found through the Build Context's `theme.generated.fonts_css_path`) from inside the built site, identical to the generated file, naming the page. The theme gate's generate/apply actions, the build guidance, `docs/brand-theme-bridge.md`, and the build (1.0.50) and polish (1.1.50) skills say to copy and load it. Polish now checks font parity at a mobile width as well as desktop.
- The skills bundle revision advances to `1.60.0+skills.5`, and every bundled skill moves one patch version.

## [1.60.0+agent.9] - 2026-10-23

`polish capture` now takes its own screenshots of every mapped page and of its source HTML, at desktop and mobile widths, and compares the pairs section by section as a review aid. A completed Polish record needs those captures, so after upgrading run `polish capture` again before `record polish`; screenshot paths written by hand no longer count. The comparison is a diagnostic only. It never passes, fails or blocks anything, and older Polish records are read as before.

### Changed

`polish capture` now takes its own full-page captures of each mapped page and of the page's source HTML at desktop and mobile widths, verifies the source screenshots recorded in the Design Source Package, and compares compatible pairs section by section as a review diagnostic with a heatmap. `record polish` now requires these package captures for a completed Polish, including at least one rendered build cell with a captured actual shot for every planned route. Agent-written screenshot paths no longer satisfy the screenshot check for a new record, so run `polish capture` again after upgrading. Polish records written before this version are read as before. The source HTML render runs offline: it reaches only a local read-only server, and requests, WebSocket connections and host-name lookups to anything else are blocked. Source screenshots or pages that are the build's own output are reported as self-referential warnings. Width or pixel-ratio mismatches are reported as unsupported, never resized. The comparison never passes, fails or blocks anything. `pngjs` and `pixelmatch` are new optional dependencies; without them captures are still taken and the comparison is listed as unavailable. Capture images are kept out of the repository by a `.gitignore` inside each capture folder.

The Polish skill is 1.1.49, bundle `1.60.0+skills.4`.

## [1.60.0+agent.8] - 2026-10-23

Readback now tells you whether the Polish and QA records still match the build on disk, in a new `evidence_debt` field: `current`, `owed` or `unknown`. `doctor --ci` reports the same debt as Markdown or JSON for a pull request check, with an example workflow under `docs/examples/`, and exits 3 when a stage is owed. Before revising a live campaign, read readback and renew any owed stage; the installed agent context now describes that procedure.

### Added

Readback's additive `evidence_debt` field and text section show whether Polish and QA bind to the build on disk: `current`, `owed`, or `unknown`. Changed pages and other changed files are listed against the retained assembly manifest. An empty page list does not clear an owed stage. Missing or unreadable output or a missing assembly fingerprint leaves stage debt unknown. Otherwise a lifecycle-recorded `required` stage is owed (reason `stage_required_by_build`, `stage_required_by_brief`, or `stage_required_by_spec` from `required_by`, and `stage_required` for an absent or unrecognized source), even without a stage fingerprint; other missing stage fingerprints leave debt unknown. A missing or unusable manifest leaves only page changes unknown; matching stage bindings remain current unless required, and differing bindings remain owed. This build comparison is independent of readback's time-based staleness. Either owed stage makes `clean` false (campaigns-os#699).

`doctor --ci --packet <packet> --no-live-refs` reports the same evidence debt as Markdown for a PR comment, or under `ci` with `--json`. It exits 0 when both stages are current, 3 when either is owed, 4 when debt cannot be determined, and 2 when the packet is missing or unreadable. Other doctor findings remain visible without changing the CI exit code. The check does not renew evidence or deploy (campaigns-os#695).

The workflow example at `docs/examples/campaign-repo-evidence-check.yml` installs locked dependencies, builds the campaign, runs the check and posts or updates one PR comment. Evidence findings are report-only by default; set the repository Actions variable `CAMPAIGNS_OS_EVIDENCE_CHECK` to `fail` to enforce them. Install and build failures still fail normally and replace the comment with a fixed "build failed; evidence not evaluated" message when doctor did not run. A comment-permission failure leaves the report in the job log (campaigns-os#695).

### Changed

The installed agent context for all four supported harnesses gains a live-campaign revision section: read readback and `next` before editing, follow the Design Source Package, rebuild and record the build before capturing and recording Polish, run QA when owed, and show each changed page's design reference beside its preview in the PR. `install-agent-context --dry-run` previews each destination and its full content without writing files; `--json` carries the same preview (campaigns-os#699).

## [1.60.0+agent.7] - 2026-10-22

The npm package now ships the quickstart, access model, entry-point, source-adapter and CampaignSpec authoring guides, so links from the Build Packet and the README resolve inside an installed copy instead of pointing at files that are not there. The package check follows those links and their headings, so a guide missing from the package now fails the check. Runtime behaviour is unchanged.

### Fixed

The installed package now includes the existing quickstart, access model, entry-point, source-adapter and CampaignSpec authoring guides. Links from the Build Packet and README continue inside the package; repository-only evaluation, architecture and case-study references point to GitHub. The authoring guide links the shipped v5 schema and public multi-step examples, which remain repository test data.

The package check follows relative documentation links and checks destination headings against the extracted tarball, so a source-only guide or renamed anchor cannot leave installed users at a dead end. It ignores illustrative code and does not fetch external links. Runtime requirements and campaign behavior are unchanged.

## [1.60.0+agent.6] - 2026-10-22

`sdk storage-check` is clearer about two things. When the `--target-sdk` you ask about is outside the manifest's supported range, the report says so in its first line and the result stays `unknown`, so you know the scan did not speak for that version. Unknown findings inside a loop that scans storage keys by an SDK prefix are marked `[prefix loop: <prefix>]`, with one note explaining why they stay unknown. Exit codes and the commands you run are unchanged.

### Changed

`sdk storage-check` output, from Sam's findings on campaigns-os#683:

- When `--target-sdk` is outside the manifest's supported range, the human report's first line reads `checked against SDK <range>, not the requested target <x.y.z>`, the next line says the report does not speak for that target, and the count line repeats it. The result is still `unknown` and the exit status still 2. `--json` adds `targetCovered`.
- An unknown `dynamic-key`, `unsupported-storage-method` or `storage-object-escape` line inside a loop that matches the keys it reads from storage by a scoped SDK key's prefix (`k.indexOf('next-cart-state') === 0`, `k.startsWith(...)`) ends in `[prefix loop: <prefix>]`, and `--json` adds `prefixScan` to the finding. A key read from storage is a `k = sessionStorage.key(i)` variable, a for-of over `Object.keys(sessionStorage)` or for-in over `sessionStorage`, or the element parameter (the second for `reduce`) of a callback chained on `Object.keys(sessionStorage)`. Only the line where that key came from, or a line that reads that key by name, is marked; other storage use in the loop, such as passing `sessionStorage` to a function, is not. One note under the findings explains them: the loop survives the scope suffix, but on a shared origin the prefix also matches another campaign's copy, so the lines stay unknown. Where the manifest names a public store for the key, the note names it.

## [1.60.0+agent.5] - 2026-10-22

`qa run` has always accepted flags for the test customer and shipping address; they are now in `qa help` and the QA docs. Use `--test-country`, `--test-address1`, `--test-city`, `--test-province` and `--test-postal`, plus the name and phone flags, to place test orders against a non-US market; the default is a US address. A non-USD `--currency` with no `--test-country` now warns on stderr but still runs. A checkout with no province select for the chosen country still fails at that field, so those orders are placed by hand.

### Changed

`qa run`'s test customer and shipping address flags are now documented and supported (campaigns-os#683 review). The order runner has always read them; none was in the usage text or the QA docs. `--test-first-name`, `--test-last-name`, `--test-phone`, `--test-country`, `--test-address1`, `--test-city`, `--test-province` and `--test-postal` are listed in `qa help` with their defaults (a US address in Mountain View, CA), and `docs/qa-and-test-orders.md` gains a "Test customer and shipping address" section with a non-US example. The province select is a required step, so a checkout with no province select for the chosen country fails at that field; those orders are placed by hand.

A non-USD `--currency` on a `qa run` that places orders, with no `--test-country`, now prints a warning on stderr naming the address flags. The run is not refused. Only the missing flag is checked, since a currency such as EUR has many markets.

`qa run --site` lists `--currency <code>` in its usage line, and a test now proves it: the slug's entry page is fetched with `?currency=<CODE>` and the verdict records `evidence.currency` on that page's `http:` row.

The `next-campaigns-sdk-bump` skill (1.0.3, bundle `1.60.0+skills.3`) names the address flags in step 6 as the way to run non-US orders through the runner, with ordering by hand as the fallback.

## [1.60.0+agent.4] - 2026-10-22

The `next-campaigns-sdk-bump` skill (1.0.2) takes the findings from its second live run. It now reads each slug's live or retired status from the target's `CLAUDE.md` and asks when that is unclear, confirms the market before the first order, names the analytics vendors that will receive real purchase events from test orders, and asks its browser and install questions up front. Refresh installed skills with `install-skills` to get it. Doctor's SDK attribute index moves to Campaign Cart 0.4.43, which has the same `data-next-*` names as 0.4.42, so pages pinned to 0.4.43 pass the placeholder check.

### Changed

The `next-campaigns-sdk-bump` skill (1.0.2, bundle `1.60.0+skills.2`) takes the second-run findings on campaigns-os#683 and a review of them:

- Step 1 reads each slug's live or retired status from the target repository's `CLAUDE.md`, root first. A missing or unclear status is never read as live or retired: the skill lists those slugs and asks. Before any order, it shows the developer the live slugs and the orders planned on each, and orders only on the list they confirm.
- The reload bar in step 6 is one fresh load and five cached reloads of every SDK page, upsells included, with the counts in the hand-back. The receipt, and any page with a hand-wired purchase push or `order:completed` listener, is left out of the cached reloads, because upsell pages reload the order and can resend a real purchase on each load; purchase events are counted across the run.
- The first page carries `?currency=<main>&country=<main>`. The SDK picks the market by IP and never reads browser geolocation, so the geolocation step is gone. The skill says `?country=` needs `currencyBehavior: auto`, and that an unsupported value falls back without failing, so the shown market is confirmed before the first order. `qa run` takes `--currency <main>`, which pins only each funnel's entry page.
- `qa run`'s own test orders use a US shipping address by default, so for a non-US main market the orders are placed by hand, with both parameters on the first page of every new tab.
- Test orders send real purchase events to every analytics vendor the campaign configures unless beacons are blocked at the network, and `qa run` does not block them yet. The vendors, read from the slug's `_data/campaigns.json` ids and `config.js` on Page Kit or the page's inline config on a static funnel, are named in the test-order question, with a note that GTM-fired tags, hand-wired pixels and server-side conversions may also receive them, and again in the hand-back. `?ignore=true` is ruled out: it turns off the SDK's analytics, `dl_*` included, for the rest of the session.
- The install-browser, `--browser` and local-only answers are asked up front, so a no-packet bump does not skip the `qa run --browser` pass by default. `doctor --built` runs once per bumped slug and `qa run --site` once per live slug. `--family` must exactly match a template brand contract shipped in the package or a private family in `contracts/private-template-sources.json` (which needs its repository checked out or `PRIVATE_TEMPLATE_SOURCES_ROOT`), and `--slug` a key in `_data/campaigns.json`; otherwise the skill asks.
- Step 3 lists payment and express methods the range adds (0.4.43 adds Shop Pay), and step 6 starts and cancels each one the campaign offers.
- The skill asks before the first project-local install, pins a reviewed version whose bundle revision matches the skill, and says to expect and commit the `devDependencies` and `package-lock.json` change. In a static repo it never installs into the publish root. `tooling status` only reads the pin.

Doctor's SDK attribute index now names Campaign Cart v0.4.43 (`docs/build-packet.md` says so). Regenerated from the source at that tag, it has the same 149 `data-next-*` names as v0.4.42. The cart placeholder renderers are unchanged too, so pages pinned to 0.4.43 pass the placeholder check instead of reading unexercised.

## [1.60.0+agent.3] - 2026-10-21

Doctor now warns when a page sets `data-next-page-type` but has no `<meta name="next-page-type">`, and when an upsell page's meta is missing or is not `upsell`. The SDK reads the page type only from the meta tag, so without it an upsell page runs as a product page and records no upsell page view. Both are warnings and block nothing; add the meta tag the message names. `tooling status` also names which harnesses a skills refresh is for.

### Added

Doctor's SDK markup check gains two advisories about the page type (campaigns-os#683), on both `doctor --built` and packet doctor:

- `PAGE_TYPE_ATTRIBUTE`: a page sets `data-next-page-type` but has no `<meta name="next-page-type">`. The SDK never reads the attribute, so the page runs as the default `product` step, and an upsell page records no upsell page view. The message names the meta value to add, `upsell` on a page with an upsell offer, and never a page type the SDK does not have. Before, the attribute only appeared in the list of `data-next-*` names the SDK does not read.
- `UPSELL_PAGE_TYPE_MISSING`: a page with a `data-next-upsell` offer whose `next-page-type` meta is missing or is not `upsell`. The SDK records the upsell page view only from `<meta name="next-page-type" content="upsell">` and has no `downsell` page type, so reports showed the purchase with no upsell view before it.

Both are warnings; neither blocks. The certified templates raise neither.

### Changed

When `tooling status` asks for a skills refresh on some installed harnesses only, the action now names them (for example "for Codex and Shared agent skills; not needed in a session that uses another harness"), so a session in another harness does not take it as its own step (campaigns-os#683).

## [1.60.0+agent.2] - 2026-10-21

`qa run --browser` no longer fails a working Meta pixel. Headless Chromium can run `fbq('init')` and `fbq('track')` without ever sending the `facebook.com/tr` request, so QA now also watches the `fbq` calls in the page and passes the `analytics-correctness:tag:meta` row when the declared pixel initialises and tracks. If page code replaces `window.fbq` so QA cannot see the calls, the row fails as `unmeasured` instead of reporting a clean absence. A Meta Purchase still needs the real pixel request.

### Fixed

`analytics-correctness:tag:meta` now passes when the declared Meta pixel initialises and tracks in the page, even if the browser never requests `facebook.com/tr` (campaigns-os#686). Headless Chromium can run `fbq('init')` and `fbq('track')` with fbevents.js loaded and still send no pixel request, so `qa run --browser` blocked campaigns whose pixel works in real browsers. QA now also watches `fbq` calls in the page: a pixel id counts once it is initialised and a track call follows on the same page.

If page code replaces `window.fbq` so QA can no longer see its calls, and no matching pixel request was seen, the row still fails but now says `unmeasured` and carries `evidence.reason: fbq_observer_disarmed`, instead of reporting a clean absence.

These are unchanged:
- A pixel that initialises but never tracks, or a different pixel id, still fails the row.
- An in-page `fbq('track', 'Purchase')` is not a Meta Purchase fire and supplies no CAPI dedup key; both still need the pixel request.

## [1.60.0+agent.1] - 2026-10-20

`qa run --site` now requests a campaign's pages under `/<slug>/`, as the deployed site serves them. Before this fix it joined each route straight onto `--base-url`, so every page returned 404. If a site QA run on 1.60.0 showed nothing but 404s, run it again on this version. The flags are unchanged.

### Fixed

`qa run --site <repo> --base-url <site origin> --slug <slug>` now requests the campaign's pages under `/<slug>/` (campaigns-os#683). Before, it joined each page route straight onto `--base-url`, so it requested `/checkout/` rather than `/<slug>/checkout/` and every page returned 404. The slug is added the same way packet QA adds it: a base URL that already ends in the slug is used as given, and a slug found from the single campaign under `_site/` is added too.

## [1.60.0] - 2026-10-20

This release packages the ten `1.59.0+agent` sections below. The largest change for a campaign folder is next-campaign-page-kit 0.3.0: the first build on it can change the build fingerprint with no source change, so run `record build` again and expect Polish, deploy and QA to be owed. `install-skills` now also installs `next-campaigns-sdk-bump`, the procedure for moving a campaign to a later 0.4.x Campaign Cart, and that skill takes the lessons from its first live bump. Pin `@nextcommerce/campaigns-os@1.60.0` and refresh skills to `1.60.0+skills.1`.

### Changed

- Publishes `1.59.0+agent.4`: the build-flow doc and quickstart describe the Campaigns App's offer-first setup.
- Publishes `1.59.0+agent.5`: hosted all-template guidance names `record deploy --base-url <route root>` for both deploy targets.
- Publishes `1.59.0+agent.6`: the progress snapshot binds QA to its build through `qc_build_fingerprint`, and the polish gate reads the recorded build only from `stages.assembly.build_fingerprint` (campaigns-os#672).
- Publishes `1.59.0+agent.7`: `run status` always names `next` as the next command (campaigns-os#673).
- Publishes `1.59.0+agent.8`: Campaigns OS adopts next-campaign-page-kit 0.3.0, keeps 0.2.x targets working, and doctor reports page-kit's `assetWarnings`. The first 0.3.0 build can change the build fingerprint; run `record build` again.
- Publishes `1.59.0+agent.9`: the starter catalog is re-synced to campaign-cart-starter-templates `3987b18` (build-time promo banner, `next_step` prefetch).
- Publishes `1.59.0+agent.10` and `1.59.0+agent.11`: the Playwright 1.64.1 / acorn 8.19.0 lockfile bump and repository workflow action bumps (campaigns-os#675, campaigns-os#679).
- Publishes `1.59.0+agent.12`: `install-skills` installs `next-campaigns-sdk-bump`, the 0.4.x Campaign Cart bump procedure (campaigns-os#677).
- Publishes `1.59.0+agent.13`: a CampaignSpec-only change keeps the Polish review of the kept output (campaigns-os#668).
- The `next-campaigns-sdk-bump` skill takes the feedback from its first live bump (campaigns-os#683). When the release range removes a feature the campaign uses, the skill now looks for a documented replacement and stops to ask rather than deleting the call. It guards every `next:initialized` listener for cached reloads, which 0.4.42 no longer replays, and proves them on fresh and cached loads. It judges a legacy page by what drives its cart and checkout, not by the Campaigns analytics script the 0.4.x SDK loads itself, and it explains a storage manifest whose range stops below the target tag. It also names the QA portal post and `--local-only`, keeps `qa-output/` out of commits, mentions `qa install-browser`, and triggers on bump requests in repositories that have their own BUMP.md.
- Bundled skills advance to `1.60.0+skills.1`.

## [1.59.0+agent.13] - 2026-10-19

A CampaignSpec-only change no longer throws away a Polish review of pages it did not touch. When you re-record the build with `record build --deviation-reason` and the output is identical to what Polish reviewed, the completed Polish record is restored instead of staying owed. QA is still owed, because the spec changed. A presentation change or a different build still owes a new Polish.

### Fixed

A CampaignSpec-only change no longer throws away a Polish review of pages it did not change (campaigns-os#668). Before, `record build --deviation-reason` recorded the build, but Polish stayed owed after the re-intake (or `record spec`). The next `qa run` then stopped on `polish.evidence_missing`, and the agent had to retake the same screenshots and re-record the same findings.

Now `record build --deviation-reason` restores the Polish record that the change moved to history, stamped with the current inputs, when all of the following hold:
- the build records the exact output that Polish reviewed (same build fingerprint and source package);
- the record was a completed Polish;
- only the CampaignSpec changed, not the brief's presentation.

These are unchanged:
- QA stays owed, because the CampaignSpec changed.
- A presentation change, a different build, or a build recorded without the deviation reason still owes a new Polish.
- The build is still recorded with a warning and the operator's reason.

## [1.59.0+agent.12] - 2026-10-19

`install-skills` now installs a new skill, `next-campaigns-sdk-bump`: the procedure for moving a campaign from one 0.4.x Campaign Cart version to a later one, on page-kit and static repos. It finds every pin, reads the release diff against the campaign's code, runs `sdk storage-check` and doctor, and proves the bump on a preview with approved test orders. It stops at a 0.3.x pin or the legacy Campaigns script, because those are migration work. Run `install-skills` to get it; the bundle is `1.59.0+skills.4`.

### Added

`install-skills` now installs `next-campaigns-sdk-bump`, so an agent told "bump this campaign to SDK 0.4.x" has a shipped procedure to follow instead of one written into the ticket (campaigns-os#677). It covers a 0.4.x to later 0.4.x Campaign Cart bump on page-kit and static repos, and it stops at a 0.3.x pin or the legacy Campaigns script, because moving those is migration work. The steps:

- Find every pin: `_data/campaigns.json` and loaders that hard-code their version on page-kit repos, or `sdk repin` scoped to the funnel folder on static repos.
- Read the release diff against the campaign's own code, including where its purchase event comes from.
- Run `sdk storage-check` with the target tag's manifest.
- Run `doctor --built`, or `doctor --packet` when there is a Build Packet.
- Prove the bump on a preview, with the browser pinned to the store's main market and each test order approved.
- Hand back what is not proven, on the ticket or the pull request, never in the served tree.

It adds no write, send or order capability. Bundled skills advance to `1.59.0+skills.4`.

## [1.59.0+agent.11] - 2026-10-19

Repository CI workflows move to newer versions of three GitHub Actions. This changes nothing in the published package, and there is nothing to do.

### Changed

Repository workflows move `actions/create-github-app-token` from 3.2.0 to 3.3.0, `actions/upload-artifact` from 7.0.1 to 7.0.2 and `actions/download-artifact` from 8.0.1 to 8.0.2 (campaigns-os#679). This changes repository CI only, and the published package is unchanged.

## [1.59.0+agent.10] - 2026-10-19

The lockfile moves Playwright to 1.64.1 and acorn to 8.19.0, both inside the ranges `package.json` already declared, so a fresh install resolves the same versions. Playwright drives `qa run --browser` and `polish capture`; acorn parses page scripts for doctor's script-syntax check and now rejects one more malformed async arrow-function shape. There is nothing to do unless doctor newly reports a syntax error in a page script.

### Changed

The lockfile moves Playwright from 1.63.0 to 1.64.1 and acorn from 8.18.0 to 8.19.0 (campaigns-os#675). Both stay within the ranges `package.json` already declares, so an installed toolkit resolves the same versions on a fresh install. Playwright drives `qa run --browser` and polish capture. acorn parses page scripts for doctor's `built_output.script_syntax` check, and 8.19.0 now rejects additional subscripts before the arrow in async arrow functions.

## [1.59.0+agent.9] - 2026-10-19

The vendored starter-template catalog moves to campaign-cart-starter-templates `3987b18`. Step and select pages prefetch `next_step` instead of the post-payment URL, and the promo banner is rendered at build time from frontmatter, so the `<promo-banner>` web component and its layout shift are gone. The SDK pin stays 0.4.42 and the CampaignSpec fixtures do not change.

### Changed

The vendored starter catalog is re-synced to campaign-cart-starter-templates `3987b18` (was `d5ff501`). That range carries:
- campaign-cart-starter-templates#229: step and select pages prefetch `next_step` rather than the post-payment `next_url`.
- campaign-cart-starter-templates#234: every family renders the promo banner at build time from `promo_banner` frontmatter. The `<promo-banner>` web component and `promo-banner.js` are gone, along with the layout shift they caused.
- #228, #230, #235 and #237: the 5.0 multi-step fixture specs and recertified SDK 0.4.42 evidence. Each certified family now records `sdk-0.4.42-2026-10-16.2`.

The certified-family fixtures are regenerated at the pin with page-kit 0.2.0, which is what the starter repository still pins. The payment-chrome `asset_pin` moves to `3987b18`. Its five images have the same bytes there, so no hash changed. The SDK pin (0.4.42), the support policy and the CampaignSpec fixtures do not change.

## [1.59.0+agent.8] - 2026-10-19

Campaigns OS now works with next-campaign-page-kit 0.3.0 and keeps 0.2.x targets working. The setup docs pin `next-campaign-page-kit@0.3.0`, and doctor reads 0.3.0's new `assetWarnings`, so an `.html` file under a campaign's `assets/` that page-kit no longer builds is reported instead of 404ing silently on the built site. The first build on 0.3.0 can change the build fingerprint with unchanged source: run `record build` again afterwards and expect Polish, deploy and QA to be owed.

### Changed

Campaigns OS adopts next-campaign-page-kit 0.3.0 and keeps 0.2.x targets working. The new-folder installs in `docs/local-setup.md`, the quickstart and the README pin `next-campaign-page-kit@0.3.0`; the quickstart and README installed it unpinned, and `docs/local-setup.md` pinned 0.2.0. The example target declares page-kit as a runtime dependency at that pin.

Doctor's build summary check reads the top-level `assetWarnings` array that page-kit 0.3.0 adds to `campaign-build --json`. 0.3.0 neither builds nor copies `.html` files under a campaign's `assets/`, and lists each one there as `ASSET_IGNORED`, never in `pages[].warnings`. Doctor read only `pages`, so such a build printed "no build errors or shape warnings". Each entry for the campaign is now a non-blocking `built_output.build_asset_warning` naming the file, because a link or iframe to it 404s on the built site, and the ready line prints only when there are neither page nor asset warnings. The build prompt and the Campaign Build skill name `assetWarnings` and `ASSET_IGNORED`.

`spec derive` and doctor's built-page lookup follow the target's installed page-kit, read from `node_modules/next-campaign-page-kit/package.json`, when they discover source pages. On 0.3.0 and later they skip `.html` files under the campaign's top-level `assets/`, so a page is no longer bound to a file page-kit does not build. A target on 0.2.x, or with no readable install, keeps the 0.2.x rule. The stray-file text in `docs/build-packet.md` and in the campaign identity gate's message now says that unpruned `_site/` output and an `assets/` `index.html` built as a page are page-kit 0.2.x behaviour; the `stray_files` gate is unchanged. Bundled skills advance to `1.59.0+skills.3`.

### Migration

The first build on page-kit 0.3.0 can change the build fingerprint with unchanged source: 0.3.0 removes `_site/<slug>/` before it builds, so output left by earlier builds disappears, and it no longer copies `.html` files under `assets/` into `_site/`. Run `record build` again after that build and expect polish, deploy and QA to be owed again. That is the fingerprint doing its job.

## [1.59.0+agent.7] - 2026-10-15

`run status` now always points to `next` as the next command, so a finished-looking report no longer sends you to `run end` before `next` has reached done. `next` decides when the campaign is done and names `run end` itself. The output of `next` and doctor is otherwise unchanged.

### Fixed

`run status` now always names `next` as the next command: `progress.next_command` is `campaigns-os next --packet <packet> --json`. Before, once every stage status the Assembly Report records read completed or skipped, it named `run end` even when `next` had not reached done: after a CampaignSpec edit with no `record spec` (`next` answers build), on a report written before input stamps existed, and after a rebuild with no `record build`. `next` decides whether the campaign is done, and once it is, with a run session active, it names `run end` as a required action. `run status` stays read-only, and `progress.incomplete_stages` still lists the recorded statuses (campaigns-os#673).

### Changed

`next` returns a blocked or unavailable prepare-build gate's recovery-only answer from one branch, whether the stage was named or picked; `requested_stage` still appears only when a stage was named. Doctor's status, `next`'s status and doctor's `next` block read one readiness ladder (`blocked`, then `ready_with_waivers`, `ready_with_warnings`, `ready`), each over its own errors and warnings. The output of `next` and doctor is unchanged.

## [1.59.0+agent.6] - 2026-10-15

Two fixes to how the toolkit binds QA and Polish to a build. The progress snapshot now reads the QA record's `qc_build_fingerprint`, so a `qa run` without `--browser` no longer shows `qa.binding: unconfirmed` for a build it did test. The polish gate reads the recorded build only from `stages.assembly.build_fingerprint`, and a report that carries only a legacy fingerprint field now gets a clear `polish.build_fingerprint_missing` from doctor instead of contradictory messages. `npm run smoke:polish-capture` passes again.

### Fixed

The progress snapshot binds a QA record to its build through the field `next`, the QA gate and the Run Record already read: `stages.qa.evidence.qc_build_fingerprint`, falling back to `source_build_fingerprint`. It used to read only `source_build_fingerprint`, which QA writes only when the placeholder-text gate records an outcome. A `qa run` without `--browser`, or with that gate skipped, therefore showed `qa.binding: "unconfirmed"` and a qa stage row with `build_binding: "unconfirmed"` and no fingerprint, although QA was recorded for the current build. Records that bind no build, or a different one, still read `unconfirmed`.

The polish gate reads the recorded build only from `stages.assembly.build_fingerprint`. It no longer falls back to `stages.assembly.artifact_fingerprint`, a top-level `build_fingerprint` or a top-level `artifact_fingerprint`, which no toolkit version writes. A report carrying only one of those used to make doctor print "Build output fingerprint matches stages.assembly.build_fingerprint" and report `polish.evidence_missing`, while `record polish`, `record theme`, `record deploy` and `polish capture` refused the same report as having no recorded build. Doctor now reports `polish.build_fingerprint_missing` for it, as they do.

`npm run smoke:polish-capture` passes again. It wrote its page outside `_site/<slug>/` with a placeholder build fingerprint, which `polish capture` refuses; it now writes `_site/runtime-packet-demo/landing/` and records that tree's real fingerprint. A failed capture prints the underlying error after the smoke's failure message (campaigns-os#672).

## [1.59.0+agent.5] - 2026-10-15

The hosted preview path is now documented the way `next` has run it since 1.59.0: record the hosted deploy with `record deploy --base-url <route root>` before QA, for both deploy targets. The Polish skill, the Build Packet doc and the README no longer say a hosted preview URL satisfies the deploy stage on its own. A forced `next deploy` or `next qa` on a hosted packet whose preview URL is loopback or production now asks for `qa policy set --preview-url` first. Bundled skills advance to `1.59.0+skills.2`.

### Fixed

The hosted all-template guidance now matches what `next` has done since 1.59.0, where a hosted preview records its deploy with `record deploy` before QA. The Campaign Polish skill, `docs/build-packet.md` and the README no longer say that the hosted preview URL satisfies the deploy stage or that `record deploy` takes only a loopback route root; they name `record deploy --base-url <route root>` for both deploy targets and leave the order to `next`. A forced `next deploy` or `next qa` on an all-template hosted packet whose preview URL is loopback or the production page now prompts for `qa policy set --preview-url`, as its next actions and doctor already did and as an unset preview URL already did, instead of the generic deploy prompt or a QA command against that URL; the QA prompt then sends the agent to `next`, which records the deploy before QA. The done prompt names `record deploy` for both deploy targets in place of an instruction to record the hosted URL by hand. Bundled skills advance to `1.59.0+skills.2`.

## [1.59.0+agent.4] - 2026-10-14

The build-flow doc and the quickstart now describe campaign setup in the Campaigns App the way the dashboard does it: create the campaign, then add Offers on its Offers tab. Selecting store products in an Offer creates the campaign's products (packages in the API) at their store price, and the Packages tab is now called Products. Do not create separate `1x`, `2x` and `3x` packages for tier pricing. This is documentation only.

### Changed

The build-flow doc and the quickstart describe the Campaigns App's offer-first setup: Create Campaign, then Add Offer on the campaign's Offers tab. Selecting store products in an Offer creates one campaign product (a package in the API) per variant at its store price when the Offer is saved, and later Offers reuse it. The dashboard's Packages tab is now Products. The rule against separate `1x` / `2x` / `3x` packages for tier pricing is unchanged, and campaigns set up over the Admin API still create packages before Offers.

## [1.59.0] - 2026-10-09

This release publishes the 1.58.0 line and adds hosted deploy recording. `record deploy --base-url <https route root>` now works for a hosted preview: it requests every built page, requires HTTP 200, and checks that every script and stylesheet the pages load is byte-identical to the built output. The hosted all-template path no longer skips the deploy stage; `next` hands you `record deploy` and then QA. Pin `@nextcommerce/campaigns-os@1.59.0` and refresh skills to `1.59.0+skills.1`.

### Changed

- Publishes the untagged `1.58.0` change: multi-step checkout frontmatter follows the starter-template `next_step` contract (campaigns-os#641).
- Publishes `1.58.0+agent.2`: doctor warns `template_contract.select_step_missing` for a two-step family with no select page before checkout, and the phone scan skips comments and `<style>` content (campaigns-os#658, campaigns-os#660).
- Publishes `1.58.0+agent.3`: a stale build fingerprint names the extra, missing and changed files and flags sync conflict copies (campaigns-os#659).
- Publishes `1.58.0+agent.4`: QA verdicts separate planned order paths from retry attempts (campaigns-os#661).
- Publishes `1.58.0+agent.6`: QA cart entry chooses each slot's variant on a select page before Next (campaigns-os#667).
- Publishes `1.58.0+agent.7`: the starter catalog is re-synced to campaign-cart-starter-templates `d5ff501` (campaign-cart-starter-templates#223, SDK 0.4.42).
- Bundled skills advance to `1.59.0+skills.1`.

### Added

`record deploy` records a hosted deploy. On a packet whose `deploy.target` is not `local-serve` it takes an https `--base-url` naming the campaign's route root (plain http only on a loopback host), requests every built page there, and requires each to answer HTTP 200. It then requests every script and stylesheet the built pages load from that origin and compares each one's sha256 with the file in the built output, following redirects only within that origin and reading no more bytes than the built file holds; a missing, larger or different asset refuses the record, naming the URL and the built file. A `record build` of other output between the probe and the write refuses the record, on a `local-serve` packet too. A response with no readable body refuses as a transport failure, not as a byte mismatch. HTML is not compared, because hosts inject toolbars and other markup. A passing probe writes what the loopback path writes: `deploy.preview_url` on the packet, and `stages.deploy` completed with the URL in `outputs`, one evidence line per page and per matched asset, and the build fingerprint it probed, so a later `record build` of other output makes deploy owed again. `local-serve` packets keep the loopback-only rules. The hosted all-template preview no longer skips the deploy stage: `next` hands off `record deploy` for the recorded preview URL and then QA, and the hosted deploy prompt names `record deploy` in place of hand-editing `stages.deploy` (campaigns-os#657).
