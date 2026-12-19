// The Campaign Cart SDK attribute index, vendored for the static SDK markup
// checks (#303).
//
// Source: the SDK's own source in NextCommerceCo/campaign-cart at tag
// v0.4.43; the certified starter families and the SDK support policy still
// name 0.4.42, whose names are the same: every data-next-* name the SDK's non-test TypeScript names as a
// string, plus every `dataset.next*` property it reads or writes, turned back
// into its attribute. Only the data-next-* names are kept: the checks that read this
// list ask "does the SDK read this data-next-* attribute at all", and the
// SDK's other attribute families (data-item-*, data-package-*, plain data-*)
// are not what an agent kit misspells.
//
// This is a hardcoded copy and says so, rather than restating the SDK in
// prose that then drifts (the partner kit's mistake): the list is regenerated
// whole from the source at a named tag, never edited by hand.
//
//   paths=('src/**/*.ts' ':!src/**/*.test.ts' ':!src/**/tests/**' ':!src/docs/**')
//   { git -C ../campaign-cart grep -h -oP 'data-next-[a-z0-9]+(?:-[a-z0-9]+)*-?' v0.4.43 -- "${paths[@]}"
//     git -C ../campaign-cart grep -h -oP 'dataset\.next[A-Z][A-Za-z0-9]*' v0.4.43 -- "${paths[@]}" \
//       | sed 's/^dataset\.//' | perl -pe 's/([A-Z])/-\L$1/g; s/^/data-/'
//   } | sort -u
//
// Up to v0.4.40 the list came from docs/attribute-index.md, which the SDK
// generated from its feature manifests. v0.4.41 removed the manifests and the
// index (campaign-cart 5d81b4eb), and its hand-written attribute docs
// (docs/sdk-attributes.md, docs/guides/reference/data-attributes.md, each
// feature's guide/) leave out names the source still reads, such as
// data-next-package-selector and data-next-remove-item. Run at v0.4.40, the
// source recipe returns every name the v0.4.40 index listed, plus names the
// manifests never did (the address block's, data-next-i18n,
// data-next-bump-section, data-next-button-text, the variant option state).
// At v0.4.41 it returns every name of the v0.4.38 list this replaces, plus
// those and data-next-phone-e164 / data-next-phone-country. At v0.4.42 it
// returns the same 149 names as at v0.4.41, and at v0.4.43 the same again.
//
// A name ending in "-" (data-next-class-) is a prefix the SDK reads with any
// suffix.

import { RELEASED_SDK_VERSION_PATTERN } from "../campaign-spec/dist/index.js";

export const SDK_ATTRIBUTE_INDEX_VERSION = "0.4.43";

export const SDK_DATA_NEXT_ATTRIBUTES = Object.freeze([
  "data-next-accordion",
  "data-next-accordion-panel",
  "data-next-accordion-text",
  "data-next-accordion-trigger",
  "data-next-action",
  "data-next-active",
  "data-next-address",
  "data-next-address-api",
  "data-next-address-field",
  "data-next-address-lang",
  "data-next-address-row",
  "data-next-address-state",
  "data-next-await",
  "data-next-bump",
  "data-next-bump-section",
  "data-next-bundle-card",
  "data-next-bundle-display",
  "data-next-bundle-id",
  "data-next-bundle-items",
  "data-next-bundle-name",
  "data-next-bundle-price",
  "data-next-bundle-qty-for",
  "data-next-bundle-selector",
  "data-next-bundle-selector-id",
  "data-next-bundle-slot-template",
  "data-next-bundle-slot-template-id",
  "data-next-bundle-slots",
  "data-next-bundle-slots-for",
  "data-next-bundle-template",
  "data-next-bundle-template-id",
  "data-next-bundle-vouchers",
  "data-next-bundles",
  "data-next-button-text",
  "data-next-cart-item-id",
  "data-next-cart-items",
  "data-next-cart-selector",
  "data-next-cart-summary",
  "data-next-checkout",
  "data-next-checkout-field",
  "data-next-checkout-payment",
  "data-next-checkout-review",
  "data-next-checkout-step",
  "data-next-checkout-submit",
  "data-next-class-",
  "data-next-clear-cart",
  "data-next-component",
  "data-next-component-location",
  "data-next-confirm",
  "data-next-confirm-message",
  "data-next-coupon",
  "data-next-default-property",
  "data-next-discounts",
  "data-next-display",
  "data-next-enhancer",
  "data-next-error-for",
  "data-next-exclude-property",
  "data-next-express-checkout",
  "data-next-fallback",
  "data-next-format",
  "data-next-hide",
  "data-next-i18n",
  "data-next-id",
  "data-next-in-cart",
  "data-next-include-shipping",
  "data-next-is-upsell",
  "data-next-item-properties",
  "data-next-loading",
  "data-next-max-quantity",
  "data-next-min-quantity",
  "data-next-multiply-quantity",
  "data-next-next-url",
  "data-next-order-items",
  "data-next-package",
  "data-next-package-id",
  "data-next-package-price",
  "data-next-package-selector",
  "data-next-package-selector-id",
  "data-next-package-sync",
  "data-next-package-template",
  "data-next-package-template-id",
  "data-next-package-toggle",
  "data-next-packages",
  "data-next-payment-form",
  "data-next-payment-method",
  "data-next-payment-state",
  "data-next-phone-country",
  "data-next-phone-e164",
  "data-next-product-sync",
  "data-next-property",
  "data-next-property-container",
  "data-next-quantity",
  "data-next-quantity-decrease",
  "data-next-quantity-display",
  "data-next-quantity-increase",
  "data-next-quantity-selector-id",
  "data-next-quantity-text",
  "data-next-remove-item",
  "data-next-required",
  "data-next-scroll-target",
  "data-next-scroll-threshold",
  "data-next-sdk-loading",
  "data-next-selected",
  "data-next-selection-mode",
  "data-next-selector-card",
  "data-next-selector-id",
  "data-next-shipping-id",
  "data-next-show",
  "data-next-slot-index",
  "data-next-step-number",
  "data-next-timer",
  "data-next-timer-display",
  "data-next-timer-expired",
  "data-next-toggle",
  "data-next-toggle-card",
  "data-next-toggle-container",
  "data-next-toggle-display",
  "data-next-toggle-image",
  "data-next-toggle-price",
  "data-next-toggle-template",
  "data-next-toggle-template-id",
  "data-next-tooltip",
  "data-next-tooltip-class",
  "data-next-tooltip-delay",
  "data-next-tooltip-max-width",
  "data-next-tooltip-offset",
  "data-next-tooltip-placement",
  "data-next-tracking-tag",
  "data-next-unavailable",
  "data-next-upsell",
  "data-next-upsell-action",
  "data-next-upsell-action-for",
  "data-next-upsell-context",
  "data-next-upsell-item",
  "data-next-upsell-option",
  "data-next-upsell-quantity",
  "data-next-upsell-quantity-toggle",
  "data-next-upsell-section",
  "data-next-upsell-select",
  "data-next-upsell-selector",
  "data-next-url",
  "data-next-validate",
  "data-next-variant-code",
  "data-next-variant-name",
  "data-next-variant-option",
  "data-next-variant-option-template-id",
  "data-next-variant-options",
  "data-next-variant-selector-template-id",
  "data-next-variant-selectors",
  "data-next-variant-value",
]);

// The fixed data-next-checkout-field names. The SDK maps a field to the order
// by this value, so an unlisted name is a silent no-op: the input renders, the
// shopper fills it, nothing reaches the order. Taken at v0.4.38 and unchanged
// through v0.4.41 (the README's "Standard field names" line is the same; the
// names v0.4.39 and v0.4.41 added are the version-gated aliases below).
// Sources: src/features/checkout/README.md ("Standard field names"), the
// checkout-form enhancer and its validation/persistence tables, the hosted
// payment field slots (cc-number, cvv, cc-month/cc-year and their exp-*
// spellings), payment-method, and accepts_marketing. Billing fields are the
// same names behind a "billing-" prefix and the SDK passes any billing-*
// suffix through (billing-field-routing.ts), so the prefix is accepted with
// any suffix rather than enumerated.
export const SDK_CHECKOUT_FIELD_NAMES = Object.freeze([
  "email",
  "fname",
  "lname",
  "phone",
  "address1",
  "address2",
  "city",
  "province",
  "postal",
  "country",
  "payment-method",
  "accepts_marketing",
  "cc-number",
  "cc-month",
  "cc-year",
  "exp-month",
  "exp-year",
  "cvv",
  // Legacy spellings the README still lists at v0.4.41.
  "card-number",
  "card-expiry",
  "card-cvv",
  "card-name",
]);

export const SDK_CHECKOUT_FIELD_PREFIXES = Object.freeze(["billing-"]);

// Field names a later SDK added, each with the first version that maps it.
// They are the orders API's own names, which the SDK reads as another
// spelling of its older one (src/utils/checkout-field-names.ts, SDK_NAME):
// first_name and last_name from v0.4.39 (v0.4.40 is the same SDK), and
// phone_number from v0.4.41, whose data-attributes reference ("Field names")
// makes these the names to write and says fname/lname/phone still work. The
// older names stay in SDK_CHECKOUT_FIELD_NAMES and are valid on every
// version. A page whose SDK version is unknown is judged as an earlier SDK:
// the older name works on every version, so asking for it is always safe,
// and accepting the newer name there could pass a field that never reaches
// the order. line1, line2, state and postcode are the rest of the API names,
// which 0.5.0 maps (src/checkout/form/names.ts PAGE_FIELDS) and its
// migration guide makes the names to write. Kept in step with
// version_gated_aliases in
// contracts/campaign-cart-checkout-field-contract.v0.json (a test holds the
// two equal).
export const SDK_CHECKOUT_FIELD_NAMES_SINCE = Object.freeze({
  first_name: Object.freeze({ since: "0.4.39", sdk_name: "fname" }),
  last_name: Object.freeze({ since: "0.4.39", sdk_name: "lname" }),
  phone_number: Object.freeze({ since: "0.4.41", sdk_name: "phone" }),
  line1: Object.freeze({ since: "0.5.0", sdk_name: "address1" }),
  line2: Object.freeze({ since: "0.5.0", sdk_name: "address2" }),
  state: Object.freeze({ since: "0.5.0", sdk_name: "province" }),
  postcode: Object.freeze({ since: "0.5.0", sdk_name: "postal" }),
});

// Whether `version` is an exact released SDK version at or after `since`.
// "Exact released" is campaign-spec's RELEASED_SDK_VERSION_PATTERN, the one
// doctor's campaigns.json pin check uses, so doctor and standardize agree.
// Anything else (null, a range, a prerelease, @latest, a v prefix) is not: a
// prerelease sorts before its release, so 0.4.39-beta.1 does not carry
// 0.4.39's names.
export function sdkVersionAtLeast(version, since) {
  const have = typeof version === "string" ? RELEASED_SDK_VERSION_PATTERN.exec(version) : null;
  const need = typeof since === "string" ? RELEASED_SDK_VERSION_PATTERN.exec(since) : null;
  if (!have || !need) return false;
  for (let index = 1; index <= 3; index += 1) {
    const diff = Number(have[index]) - Number(need[index]);
    if (diff !== 0) return diff > 0;
  }
  return true;
}

// The version-gated entry for a field name, billing- prefix included
// ("billing-first_name" → first_name's entry), or null.
export function checkoutFieldNameSince(value) {
  let name = String(value ?? "");
  const prefix = SDK_CHECKOUT_FIELD_PREFIXES.find((candidate) => name.startsWith(candidate));
  if (prefix) name = name.slice(prefix.length);
  if (!Object.hasOwn(SDK_CHECKOUT_FIELD_NAMES_SINCE, name)) return null;
  const entry = SDK_CHECKOUT_FIELD_NAMES_SINCE[name];
  return { name, since: entry.since, sdk_name: `${prefix || ""}${entry.sdk_name}` };
}

const exact = new Set(SDK_DATA_NEXT_ATTRIBUTES.filter((name) => !name.endsWith("-")));
const prefixes = SDK_DATA_NEXT_ATTRIBUTES.filter((name) => name.endsWith("-"));

export function isIndexedSdkAttribute(name) {
  const value = String(name || "").toLowerCase();
  return exact.has(value) || prefixes.some((prefix) => value.startsWith(prefix) && value.length > prefix.length);
}

// Whether the SDK maps `value`. `sdkVersion` is the page's exact SDK
// version; without one, a version-gated name is not known (see
// SDK_CHECKOUT_FIELD_NAMES_SINCE).
export function isKnownCheckoutFieldName(value, sdkVersion = null) {
  const name = String(value ?? "");
  if (SDK_CHECKOUT_FIELD_NAMES.includes(name)
    || SDK_CHECKOUT_FIELD_PREFIXES.some((prefix) => name.startsWith(prefix) && name.length > prefix.length)) return true;
  const gated = checkoutFieldNameSince(name);
  return Boolean(gated) && sdkVersionAtLeast(sdkVersion, gated.since);
}

// The Campaign Cart template placeholders, for the raw cart placeholder check
// (built_output.cart_placeholders). Generated from the SDK renderers at the
// v0.4.38 (line numbers are at that tag):
//
//   src/features/cart/cart-summary/cart-summary.renderer.ts:46-83 (bare vars)
//   src/features/cart/cart-summary/cart-summary.line-renderer.ts:150-173,
//     228-240,256-314 ({item.*} and its {line.*} alias, {property.*},
//     {discount.*})
//   src/features/cart/package-selector/package-selector.renderer.ts:26
//     ({package.<any key>})
//   src/features/cart/bundle-selector/bundle-selector.renderer.ts:37-42
//     ({bundle.<any key>})
//   src/features/cart/package-toggle/package-toggle.enhancer.ts:59-65
//     ({toggle.<any key>})
//   src/features/cart/quantity-control/quantity-control.renderer.ts:69-70
//     ({quantity}, {step})
//   src/features/cart/remove-item/remove-item.renderer.ts:26 ({quantity})
//   src/features/display/quantity-text/quantity-text.enhancer.ts:124,149
//     ({qty...} and {singular|plural})
//
// Every namespaced renderer replaces any `{<namespace>.<key>}` in its
// template (item.property.<key> and the package, bundle and toggle keys are
// open-ended; an unmapped key renders empty), so the namespace alone makes a
// token known. `{tax}` is not a cart-summary var at this tag. Regenerate the
// lists whole from the renderers when the index pin advances; never edit them
// by hand.
export const SDK_TEMPLATE_PLACEHOLDERS = Object.freeze({
  cart_summary_vars: Object.freeze([
    "subtotal",
    "total",
    "shipping",
    "shippingName",
    "shippingCode",
    "shippingOriginal",
    "shippingDiscountAmount",
    "shippingDiscountPercentage",
    "totalDiscount",
    "totalDiscountPercentage",
    "discounts",
    "currency",
    "isCalculating",
    "isEmpty",
    "itemCount",
    "totalQuantity",
    "isFreeShipping",
    "hasShippingDiscount",
    "hasDiscounts",
  ]),
  namespaces: Object.freeze(["item", "line", "discount", "property", "package", "bundle", "toggle"]),
  // Tokens the SDK substitutes in live markup, and the elements that own them.
  live_tokens: Object.freeze(["quantity", "step", "qty"]),
  // [data-next-quantity="increase|decrease|set"]: {quantity} and {step}.
  quantity_control: Object.freeze({ attribute: "data-next-quantity", values: Object.freeze(["increase", "decrease", "set"]), tokens: Object.freeze(["quantity", "step"]) }),
  // [data-next-remove-item]: {quantity} only.
  remove_item: Object.freeze({ attribute: "data-next-remove-item", tokens: Object.freeze(["quantity"]) }),
  // [data-next-quantity-text]: {qty...} and the singular/plural form.
  // `qty_forms` is the renderer's own {qty} pattern (quantity-text.enhancer.ts:
  // 124, /\{qty([*+\-]?\d*)\}/): {qty}, {qty*2}, {qty+1}, {qty-1}.
  quantity_text: Object.freeze({ attribute: "data-next-quantity-text", tokens: Object.freeze(["qty"]), qty_forms: "qty[*+\\-]?\\d*" }),
  // Item lists whose innerHTML the SDK uses as the row template or replaces
  // (cart-item-list.enhancer.ts:21-35, order-item-list.enhancer.ts:26-36).
  item_list_containers: Object.freeze(["data-next-cart-items", "data-next-order-items"]),
  item_template_selector: "data-item-template-selector",
  item_template: "data-item-template",
});

// The SDK versions whose renderer files above were verified unchanged from
// v0.4.38 (git blob ids equal at v0.4.38, v0.4.39, v0.4.40, v0.4.41, v0.4.42 and
// v0.4.43, for the eight renderer files cited above plus cart-item-list.enhancer.ts and
// order-item-list.enhancer.ts). A page whose loader pins another version
// cannot pass the placeholder check.
export const SDK_TEMPLATE_PLACEHOLDERS_VERIFIED_PINS = Object.freeze(["0.4.38", "0.4.39", "0.4.40", "0.4.41", "0.4.42", "0.4.43"]);

// The Campaign Cart 0.5 template placeholders, verified separately: 0.5
// rewrote the renderers, so the 0.4 lists above do not describe it. Generated
// from NextCommerceCo/campaign-cart at v0.5.2 (line numbers are at that tag);
// docs/architecture/parity-0.4.md lists what 0.5 removed. Only four bindings
// fill tokens into page markup, each into a template it clones or an item
// list whose innerHTML it replaces:
//
//   src/bindings/cart-summary.ts:31-63 (the [data-next-cart-summary]
//     <template>: the bare vars of src/engine/cart/summary-tokens.ts:6-36,
//     {item.*} and its {line.*} alias of :45-83 in [data-summary-lines], and
//     {property.key} / {property.value} at :52-55), :18-25 ({discount.*},
//     src/engine/display/tokens.ts:6-13, in a [data-next-discounts]
//     <template>)
//   src/bindings/bundle-selector.ts:115 ({discount.*} in a card's
//     [data-next-discounts] <template>)
//   src/bindings/slots.ts:18-29,31-65,158,182-190,286-289 ({slot.*} and
//     {item.*} in the slot template a [data-next-bundle-selector] names by
//     data-next-bundle-slot-template-id or carries in
//     data-next-bundle-slot-template)
//   src/order/receipt.ts:9-15,17-42,45 ({item.*} in the row template of
//     [data-next-order-items], picked as in 0.4.x: data-item-template-id,
//     else data-item-template-selector, else data-item-template, else the
//     list's own innerHTML)
//
// What 0.4.x substituted in live markup, 0.5 does not: quantity controls and
// remove-item buttons only listen for clicks (src/bindings/cart-controls.ts:
// 8-29), and data-next-quantity-text, data-next-cart-items, the package
// selector, bundle templates and toggle templates are removed (parity-0.4.md:
// 132-133,138,182-183,199,222-223,351). So {quantity}, {step}, {qty...}, {package.*},
// {bundle.*} and {toggle.*} are not 0.5 placeholders, and nothing but a
// <template> and the order item list owns a token. 0.5 still reads
// data-next-cart-items, but only to find a scroll-hint target
// (src/compat/widgets.ts:132-138); it renders no rows there and fills no
// token in it. Every token fill in 0.5 reads /\{([\w.]+)\}/
// (src/dom/dom.ts:38), so a namespace takes any key of word characters;
// {item.unit-price} stays raw text. The check does not read keys inside a
// <template> or an order row template: what is there is the SDK's to fill.
//
// Regenerate whole when a new 0.5 release is verified; never edit by hand:
//
//   tag=v0.5.2
//   git -C ../campaign-cart show "${tag}:src/engine/cart/summary-tokens.ts" \
//     | sed -n '/^export function cartTokens/,/^}/p' | grep -oE '^    [A-Za-z]+:' | tr -d ' :'
//   git -C ../campaign-cart grep -h -oE "['\`][a-z]+\.(\$\{k\}|[A-Za-z]+)['\`]\]?:?" "$tag" -- \
//       src/engine/cart/summary-tokens.ts src/engine/display/tokens.ts \
//       src/bindings/cart-summary.ts src/bindings/slots.ts src/order/receipt.ts \
//     | sed -E "s/^['\`]//; s/\..*//" | sort -u
//   git -C ../campaign-cart grep -n -E 'fill\(|fillTokens\(|fillTemplate\(|stamp\(|eachTokenText\(' "$tag" -- \
//       'src/**/*.ts' ':!src/debug/**' ':!src/dom/**'
//
// The first prints the cart-summary vars, the second the namespaces; the
// third must still list only the four bindings above (the other hits fill
// error texts and select options, not page markup).
export const SDK_TEMPLATE_PLACEHOLDERS_05 = Object.freeze({
  cart_summary_vars: Object.freeze([
    "subtotal",
    "total",
    "totalBeforeShipping",
    "shipping",
    "shippingName",
    "shippingCode",
    "shippingOriginal",
    "totalDiscount",
    "discounts",
    "totalDiscountPercentage",
    "currency",
    "isCalculating",
    "isEmpty",
    "itemCount",
    "totalQuantity",
    "isFreeShipping",
    "hasShippingDiscount",
    "hasDiscounts",
  ]),
  namespaces: Object.freeze(["discount", "item", "line", "property", "slot"]),
  live_tokens: Object.freeze([]),
  quantity_control: null,
  remove_item: null,
  quantity_text: null,
  item_list_containers: Object.freeze(["data-next-order-items"]),
  item_template_selector: "data-item-template-selector",
  item_template: "data-item-template",
});

// The 0.5 releases the list above was verified against: the recipe prints the
// same lists at v0.5.1, v0.5.2 and v0.5.3, and summary-tokens.ts, tokens.ts,
// cart-summary.ts, receipt.ts, templates.ts, dom.ts, cart-controls.ts and
// bundle-selector.ts have the same blob ids at all three tags (slots.ts changed
// only in v0.5.2, in how slot properties sync). v0.5.0 has no {totalBeforeShipping}
// (summary-tokens.ts daca3072), so a 0.5.0 page reads unexercised.
export const SDK_TEMPLATE_PLACEHOLDERS_05_VERIFIED_PINS = Object.freeze(["0.5.1", "0.5.2", "0.5.3"]);

// The placeholder set verified for an SDK pin, or null when none is.
export function sdkTemplatePlaceholdersFor(pin) {
  if (SDK_TEMPLATE_PLACEHOLDERS_VERIFIED_PINS.includes(pin)) return SDK_TEMPLATE_PLACEHOLDERS;
  if (SDK_TEMPLATE_PLACEHOLDERS_05_VERIFIED_PINS.includes(pin)) return SDK_TEMPLATE_PLACEHOLDERS_05;
  return null;
}
