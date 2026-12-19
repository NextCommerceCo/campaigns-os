// Campaign Cart SDK 0.5 compatibility facts, for the checks that must
// tolerate a page pinned to 0.5.0 or later without changing how they judge a
// 0.4.x page.
//
// Source: NextCommerceCo/campaign-cart at tag v0.5.3 (rechecked from v0.5.0, v0.5.1 and v0.5.2):
//   docs/guides/migrating-from-0.4.md            (Removed, Deprecated)
//   docs/architecture/parity-0.4.md              (every 0.4.43 name)
//   docs/guides/attribute-reference/setup/loader-script.md, page-state.md
//   docs/guides/attribute-reference/inputs/data-next-field.md
//   src/checkout/form/names.ts                   (PAGE_FIELDS, V2_NAMES)
//
// 0.5 still reads the 0.4.x attributes, nextConfig keys and event names from
// a legacy layer, so a 0.4.x page keeps working on it. What 0.5 adds: the
// data-next-field / data-next-action="acceptUpsell" attribute set, a
// type="module" loader that names the campaign with data-campaign, and
// html[data-next-ready] / html[data-next-error] for page state (html.next-
// display-ready is still set). What it removes is REMOVED_IN_05 below.
//
// The vendored attribute index (sdk-attribute-index.mjs) and the SDK support
// policy stay at 0.4.x until the starter templates are verified on 0.5; this
// module is what lets a 0.5 pin pass meanwhile.

import { isIndexedSdkAttribute, isKnownCheckoutFieldName, sdkVersionAtLeast } from "./sdk-attribute-index.mjs";

export const SDK_05 = "0.5.0";

// Whether `version` is an exact released SDK version at or after 0.5.0. A
// range, a prerelease, @latest or no version is not: such a page is judged
// as 0.4.x, as the version-gated field names are.
export function isSdk05(version) {
  return sdkVersionAtLeast(version, SDK_05);
}

// The 0.4.x checkout field name (data-next-checkout-field) to the API name
// 0.5 prefers. 0.5 maps both ways (names.ts PAGE_FIELDS), and its own
// data-next-address widget still writes the 0.4.x names.
export const SDK_05_API_FIELD_NAMES = Object.freeze({
  fname: "first_name",
  lname: "last_name",
  address1: "line1",
  address2: "line2",
  province: "state",
  postal: "postcode",
  phone: "phone_number",
});

// The data-next-field key for a 0.4.x name, where it differs from the API
// name: the card slots and the payment radios (names.ts V2_NAMES), and phone,
// whose documented data-next-field key is `phone` (toV2). 0.5 reads
// data-next-field="phone_number" as the phone too (fromV2 passes it through).
const SDK_05_FIELD_KEYS = Object.freeze({
  "cc-number": "card.number",
  cvv: "card.cvv",
  "cc-expiry": "card.expiry",
  "payment-method": "payment_method",
  phone: "phone",
});

// Every selector a 0.4.x checkout field name can appear under on a 0.4.x or
// 0.5 page: data-next-checkout-field with the 0.4.x name, and on 0.5 pages
// data-next-checkout-field with the API name and data-next-field with its
// key (and with the API name, where the key differs). A billing- name is
// matched by data-next-field only inside data-next-address="billing", where
// 0.5 reads an address key as billing.
// A data-next-field="…" selector matches nothing on a 0.4.x page. The API
// name on data-next-checkout-field can: a 0.4.x page that writes it before
// the SDK reads it fails doctor's WRONG_FIELD_NAME, which runs before QA.
export function checkoutFieldSelectors(name) {
  const value = String(name);
  const billing = value.startsWith("billing-");
  const base = billing ? value.slice("billing-".length) : value;
  const api = SDK_05_API_FIELD_NAMES[base] || null;
  const keys = unique([SDK_05_FIELD_KEYS[base] || api || base, ...(api ? [api] : [])]);
  const selectors = [`[data-next-checkout-field="${value}"]`];
  if (api) selectors.push(`[data-next-checkout-field="${billing ? `billing-${api}` : api}"]`);
  for (const key of keys) {
    selectors.push(billing ? `[data-next-address="billing"] [data-next-field="${key}"]` : `[data-next-field="${key}"]`);
  }
  return selectors;
}

function unique(values) {
  return [...new Set(values)];
}

export function checkoutFieldSelector(name) {
  return checkoutFieldSelectors(name).join(", ");
}

// The 0.5 upsell actions, on data-next-action. data-next-upsell-action
// ("add|skip", "accept|decline") is unchanged in 0.5.
export const SDK_05_UPSELL_ACTIONS = Object.freeze({ accept: "acceptUpsell", decline: "skipUpsell" });

// The checkout form selector: 0.4.x starters write data-next-checkout="form",
// 0.5 pages the bare attribute. Both SDKs bind any form[data-next-checkout].
export const CHECKOUT_FORM_SELECTOR = 'form[data-next-checkout="form"], form[data-next-checkout=""]';

// Page state 0.5 sets on <html>: data-next-ready once every value is written,
// data-next-error when the SDK cannot start.
export const SDK_05_READY_ATTRIBUTE = "data-next-ready";
export const SDK_05_ERROR_ATTRIBUTE = "data-next-error";
export const SDK_05_ERROR_VALUES = Object.freeze(["config", "load", "campaign"]);

// The data-next-* names the 0.5.x source reads or writes, by the recipe that
// built SDK_DATA_NEXT_ATTRIBUTES, run at v0.5.1, less the deprecated names
// (accordion, timer, tooltip, the tracking-tag meta) the 0.4.x index already
// lists. v0.5.1 adds data-next-define to the v0.5.0 set; v0.5.2 and v0.5.3 add none. A 0.5 page reads
// these on top of the 0.4.x names its legacy layer keeps.
export const SDK_05_DATA_NEXT_ATTRIBUTES = Object.freeze([
  "data-next-action", "data-next-active", "data-next-address", "data-next-address-field",
  "data-next-address-row", "data-next-address-state", "data-next-bundle-card", "data-next-bundle-display",
  "data-next-bundle-id", "data-next-bundle-items", "data-next-bundle-qty-for", "data-next-bundle-selector",
  "data-next-bundle-selector-id", "data-next-bundle-slot-template", "data-next-bundle-slot-template-id",
  "data-next-bundle-slots-for", "data-next-bundle-vouchers", "data-next-cart-items", "data-next-cart-summary",
  "data-next-checkout", "data-next-checkout-field", "data-next-checkout-review", "data-next-checkout-step",
  "data-next-checkout-submit", "data-next-clear-cart", "data-next-component", "data-next-component-location",
  "data-next-coupon", "data-next-default-property", "data-next-defer", "data-next-define", "data-next-disabled", "data-next-discounts",
  "data-next-display", "data-next-each", "data-next-empty", "data-next-error-for",
  "data-next-exclude-property", "data-next-express", "data-next-express-checkout", "data-next-fallback",
  "data-next-field", "data-next-for", "data-next-format", "data-next-go", "data-next-hide", "data-next-i18n",
  "data-next-id", "data-next-in-cart", "data-next-invalid", "data-next-is-upsell", "data-next-item-properties",
  "data-next-items", "data-next-lead", "data-next-loading", "data-next-max-quantity", "data-next-min-quantity",
  "data-next-next-url", "data-next-option", "data-next-options", "data-next-order-items", "data-next-package-id",
  "data-next-package-sync", "data-next-payment", "data-next-payment-form", "data-next-payment-method",
  "data-next-payment-state", "data-next-phone-country", "data-next-phone-e164", "data-next-product-sync",
  "data-next-promotion", "data-next-promotion-creative", "data-next-promotion-name", "data-next-property",
  "data-next-quantity", "data-next-quantity-decrease", "data-next-quantity-display",
  "data-next-quantity-increase", "data-next-query", "data-next-ready", "data-next-remove-item", "data-next-replace",
  "data-next-required", "data-next-scroll-target", "data-next-scroll-threshold", "data-next-selected",
  "data-next-selection-mode", "data-next-selector", "data-next-selector-id", "data-next-shipping-id",
  "data-next-show", "data-next-slots", "data-next-step", "data-next-step-number", "data-next-toggle-card",
  "data-next-toggle-container", "data-next-toggle-display", "data-next-toggle-image", "data-next-upsell",
  "data-next-upsell-action", "data-next-upsell-context", "data-next-upsell-quantity-toggle", "data-next-url",
  "data-next-value", "data-next-value-raw", "data-next-variant", "data-next-variant-code",
  "data-next-variant-selectors", "data-next-vouchers",
]);

const exact05 = new Set(SDK_05_DATA_NEXT_ATTRIBUTES.filter((name) => !name.endsWith("-")));
const prefixes05 = SDK_05_DATA_NEXT_ATTRIBUTES.filter((name) => name.endsWith("-"));

export function isSdk05Attribute(name) {
  const value = String(name || "").toLowerCase();
  return exact05.has(value) || prefixes05.some((prefix) => value.startsWith(prefix) && value.length > prefix.length);
}

// The 0.5 names the 0.4.x attribute index does not list: on a page pinned
// below 0.5.0 the SDK never reads them, so the element does nothing.
export const SDK_05_ONLY_ATTRIBUTES = Object.freeze(SDK_05_DATA_NEXT_ATTRIBUTES.filter((name) => !isIndexedSdkAttribute(name)));

// The 0.4.x way to write each SDK_05_ONLY_ATTRIBUTES name, or null where
// 0.4.x has none. Read backwards from campaign-cart v0.5.2
// docs/guides/attribute-reference/legacy/legacy-attributes.md (old → new)
// and migrating-from-0.4.md. data-next-field and data-next-each depend on
// their value (sdk04Spelling).
export const SDK_05_ONLY_SDK_04_SPELLINGS = Object.freeze({
  "data-next-defer": 'data-next-selection-mode="select" on the data-next-bundle-selector',
  "data-next-define": null,
  "data-next-disabled": null,
  "data-next-each": null,
  "data-next-empty": "data-next-fallback",
  "data-next-express": 'data-next-express-checkout="container"',
  "data-next-field": null,
  "data-next-for": "data-next-bundle-qty-for",
  "data-next-go": "data-next-url, or the next-success-url or next-upsell-accept-url meta tag",
  "data-next-invalid": null,
  "data-next-items": "data-next-bundle-items (a JSON array of packageId and quantity)",
  "data-next-lead": "data-prospect-config on the checkout form",
  "data-next-option": "data-next-bundle-card with data-next-bundle-id, or data-next-toggle-card",
  "data-next-options": null,
  "data-next-payment": 'data-next-payment-method="<method>" and data-next-payment-form="<method>"',
  "data-next-promotion": null,
  "data-next-promotion-creative": null,
  "data-next-promotion-name": null,
  "data-next-query": "data-next-display (with the 0.4.x path names)",
  "data-next-ready": "the next-display-ready class on <html>",
  "data-next-replace": "data-next-clear-cart",
  "data-next-selector": "data-next-bundle-selector with data-next-selector-id",
  "data-next-slots": "data-next-bundle-slot-template-id",
  "data-next-step": "data-next-checkout-step",
  "data-next-value": null,
  "data-next-value-raw": null,
  "data-next-variant": null,
  "data-next-vouchers": "data-next-bundle-vouchers (a JSON array)",
});

// The 0.5 data-next-action values 0.4.x does not have, with their 0.4.x
// spelling. data-next-action itself is in both indexes.
export const SDK_05_ONLY_ACTIONS = Object.freeze({
  [SDK_05_UPSELL_ACTIONS.accept]: 'data-next-upsell-action="add" inside the data-next-upsell container',
  [SDK_05_UPSELL_ACTIONS.decline]: 'data-next-upsell-action="skip" inside the data-next-upsell container',
});

const SDK_04_FIELD_NAMES = Object.freeze({
  ...Object.fromEntries(Object.entries(SDK_05_API_FIELD_NAMES).map(([legacy, api]) => [api, legacy])),
  "card.number": "cc-number",
  "card.cvv": "cvv",
  payment_method: "payment-method",
});

const SDK_04_EACH = Object.freeze({
  "cart.lines": "data-next-cart-summary",
  "order.lines": "data-next-order-items",
  discounts: "data-next-discounts",
  slots: 'data-next-bundle-slots-for="<bundle-selector-id>"',
});

// The 0.4.x spelling of a 0.5-only attribute with this value, or null.
// `billing` is whether the element sits inside data-next-address="billing",
// where 0.5 reads an address key as the billing one.
export function sdk04Spelling(name, value, { billing = false } = {}) {
  const key = String(value ?? "").trim();
  if (name === "data-next-each") return SDK_04_EACH[key] || null;
  if (name !== "data-next-field") return SDK_05_ONLY_SDK_04_SPELLINGS[name] ?? null;
  const field = (legacy) => `data-next-checkout-field="${billing ? "billing-" : ""}${legacy}"`;
  if (key === "card.expiry") return 'data-next-checkout-field="exp-month" and data-next-checkout-field="exp-year"';
  if (Object.hasOwn(SDK_04_FIELD_NAMES, key)) return field(SDK_04_FIELD_NAMES[key]);
  if (isKnownCheckoutFieldName(key)) return field(key);
  if (key === "billing_same_as_shipping") return '<input type="checkbox" name="use_shipping_address">';
  if (key === "code") return 'data-next-coupon="input" (and data-next-coupon="apply" on the apply control)';
  if (key.startsWith("properties.")) return `data-next-property="${key.slice("properties.".length)}"`;
  if (key.startsWith("variants.")) return "data-next-variant-selectors";
  return null;
}

// A script's text with its // and /* */ comments blanked out (each comment
// character becomes a space, newlines kept), so a REMOVED_IN_05 script
// pattern reads code only: a starter config.js that notes "SDK 0.5 removed
// nextConfig.googleMaps: ..." in a comment has no googleMaps key. String and
// template literals are kept as they are, so a quoted event name still
// matches. A regex literal is read as code; the patterns are warnings only.
export function stripJsComments(text) {
  const source = String(text ?? "");
  let out = "";
  let quote = null;
  for (let i = 0; i < source.length; i += 1) {
    const char = source[i];
    if (quote) {
      out += char;
      if (char === "\\" && i + 1 < source.length) { out += source[i + 1]; i += 1; }
      else if (char === quote) quote = null;
      continue;
    }
    if (char === "'" || char === '"' || char === "`") { quote = char; out += char; continue; }
    if (char === "/" && source[i + 1] === "/") {
      while (i < source.length && source[i] !== "\n") { out += " "; i += 1; }
      if (i < source.length) out += "\n";
      continue;
    }
    if (char === "/" && source[i + 1] === "*") {
      const end = source.indexOf("*/", i + 2);
      const stop = end === -1 ? source.length : end + 2;
      out += source.slice(i, stop).replace(/[^\n]/g, " ");
      i = stop - 1;
      continue;
    }
    out += char;
  }
  return out;
}

// What 0.5 removed (migrating-from-0.4.md, "Removed"), each with how a built
// page shows it and what replaces it. `markup` entries are read from element
// attributes; `script` entries from the page's inline and campaign-owned
// script text.
export const REMOVED_IN_05 = Object.freeze([
  Object.freeze({ id: "accept_upsell_action", kind: "markup", attribute: "data-next-action", value: "accept-upsell",
    label: 'data-next-action="accept-upsell"', remedy: 'Use data-next-upsell-action="add" inside the offer, or data-next-action="acceptUpsell".' }),
  Object.freeze({ id: "upsell_option", kind: "markup", attribute: "data-next-upsell-option",
    label: "data-next-upsell-option", remedy: "Put a bundle selector with data-next-upsell-context inside the offer." }),
  Object.freeze({ id: "upsell_select", kind: "markup", attribute: "data-next-upsell-select",
    label: "data-next-upsell-select", remedy: "Put a bundle selector with data-next-upsell-context inside the offer." }),
  Object.freeze({ id: "upsell_quantity", kind: "markup", attribute: "data-next-upsell-quantity",
    label: "data-next-upsell-quantity", remedy: "Put a bundle selector with data-next-upsell-context inside the offer, or data-next-quantity on the offer." }),
  Object.freeze({ id: "prospect_config", kind: "markup", attribute: "data-prospect-config",
    label: "data-prospect-config", remedy: "Set data-next-lead on the checkout form; mark inputs with data-next-checkout-field." }),
  Object.freeze({ id: "email_field", kind: "markup", attribute: "data-email-field",
    label: "data-email-field", remedy: 'Mark the input with data-next-checkout-field="email" and set data-next-lead on the form.' }),
  Object.freeze({ id: "phone_field", kind: "markup", attribute: "data-phone-field",
    label: "data-phone-field", remedy: 'Mark the input with data-next-checkout-field="phone" and set data-next-lead on the form.' }),
  Object.freeze({ id: "min_phone_digits", kind: "markup", attribute: "data-min-phone-digits",
    label: "data-min-phone-digits", remedy: "Remove it: the address service checks the phone." }),
  Object.freeze({ id: "google_maps", kind: "script", pattern: /\bgoogleMaps\s*:/,
    label: "nextConfig.googleMaps", remedy: "Remove it: 0.5 has no Google address autocomplete (addressConfig.enableAutocomplete is the NextCommerce one)." }),
  Object.freeze({ id: "upsell_accepted_event", kind: "script", pattern: /\.on\(\s*(["'`])upsell:accepted\1/,
    label: "a next.on('upsell:accepted') listener", remedy: "Listen for upsell:added." }),
  Object.freeze({ id: "package_swapped_event", kind: "script", pattern: /\.on\(\s*(["'`])cart:package-swapped\1/,
    label: "a next.on('cart:package-swapped') listener", remedy: "Remove the listener." }),
  Object.freeze({ id: "redirect_missing_event", kind: "script", pattern: /\.on\(\s*(["'`])order:redirect-missing\1/,
    label: "a next.on('order:redirect-missing') listener", remedy: "Remove the listener." }),
  Object.freeze({ id: "address_messages_event", kind: "script", pattern: /\.on\(\s*(["'`])address:messages-loaded\1/,
    label: "a next.on('address:messages-loaded') listener", remedy: "Remove the listener." }),
  Object.freeze({ id: "package_swapped_data_layer", kind: "script", pattern: /(["'`])dl_package_swapped\1/,
    label: "the dl_package_swapped event", remedy: "A bundle change now sends dl_remove_from_cart and dl_add_to_cart; read those." }),
  Object.freeze({ id: "fomo", kind: "script", pattern: /\bnext\s*\.\s*fomo\b/,
    label: "next.fomo()", remedy: "Remove the call: FOMO left the SDK in 0.4.37." }),
]);
