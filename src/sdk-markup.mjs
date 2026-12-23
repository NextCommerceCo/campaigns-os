// Static SDK markup checks (#303).
//
// `built_output.upsell_selector_scope` catches one shape of built markup that
// the Campaign Cart SDK binds without complaint and that then does the wrong
// thing to a shopper. This module is the rest of that family: seven more
// shapes, each a static read of built HTML, each producing either a silent
// no-op (the shopper fills a field that never reaches the order; a button
// that never enables) or a double cart write. A partner agency's Campaign
// Cart skill kit listed the first six as stable lint codes; the codes are
// kept so the two vocabularies line up. ORPHANED_UPSELL_ACTION is ours.
//
//   Blockers (not waivable — the markup provably does not do what it says)
//   SWAP_WITH_ADD_TO_CART      a bundle selector in swap mode (explicit, or
//                              the SDK default when the attribute is absent)
//                              AND an add-to-cart button linked to it by
//                              data-next-selector-id. Both write the cart: the
//                              card click swaps the bundle in, the button adds
//                              it again.
//   CHECKOUT_NOT_FORM          data-next-checkout on anything but <form>. The
//                              checkout enhancer binds to a form element;
//                              anything else never submits.
//   WRONG_FIELD_NAME           data-next-checkout-field with a value the SDK
//                              does not map (firstName, lastName, zip …). The
//                              input renders, the value never reaches the
//                              order. first_name, last_name and phone_number
//                              are judged against the page's SDK version
//                              (SDK_CHECKOUT_FIELD_NAMES_SINCE): the page's
//                              own exact loader pin, else the campaign's
//                              campaigns.json sdk_version, else unknown, which
//                              is judged as an earlier SDK.
//   MISSING_SELECTOR_ID_MATCH  an add-to-cart button whose data-next-selector-id
//                              names no selector on the page. The button waits
//                              for a selection that can never arrive.
//   ORPHANED_UPSELL_ACTION     data-next-upsell-action with no ancestor carrying
//                              data-next-upsell (#529). The upsell enhancer
//                              binds only the actions inside its container; an
//                              action outside it is a plain link, so a "No
//                              thanks" goes nowhere and the shopper is stuck.
//                              Every page type, not only upsell pages.
//   SDK_05_MARKUP_ON_04_PIN    on a page pinned to an exact SDK release below
//                              0.5.0, a data-next-* name only 0.5 reads (in
//                              SDK_05_DATA_NEXT_ATTRIBUTES, not in the 0.4.x
//                              index) or the 0.5 acceptUpsell / skipUpsell
//                              action (#820). The pinned SDK never reads it,
//                              so a data-next-field input never reaches the
//                              order and an acceptUpsell button never accepts.
//                              One finding per name (per value, for
//                              data-next-field, data-next-each and the
//                              actions) per page, naming the 0.4.x spelling
//                              where one exists. No pin, a range or @latest
//                              is not judged: the page may run 0.5.
//
//   Warnings (advisory)
//   DOUBLE_SELECTED            more than one data-next-selected="true" card in
//                              one selector; the SDK picks one and the page
//                              shows two.
//   TEMPLATE_DOUBLE_BRACE      `{{` inside an SDK-owned <template>. SDK tokens
//                              are single-brace and conditions are no-brace;
//                              a double brace renders literally.
//   PAGE_TYPE_ATTRIBUTE        data-next-page-type on a page with no
//                              <meta name="next-page-type"> (campaigns-os#683).
//                              The SDK never reads the attribute. The meta tag
//                              is the source every reader uses; a
//                              window.nextConfig.pageType reaches the config
//                              store only, not the upsell page view, so it
//                              does not stand in for the meta here.
//   UPSELL_PAGE_TYPE_MISSING   a data-next-upsell container on a page whose
//                              next-page-type meta is not "upsell". The SDK
//                              records the upsell page view only from that meta
//                              tag, so reports show the purchase with no upsell
//                              view before it.
//   REMOVED_IN_SDK_05          on a page that runs SDK 0.5.0 or later, a 0.4.x
//                              feature 0.5 removed (REMOVED_IN_05 in
//                              campaign-cart-05.mjs): its markup on the page,
//                              or its call or listener in the page's inline or
//                              local scripts. 0.5 ignores it, so the button,
//                              field or listener does nothing. One finding per
//                              feature per page.
//
//   Not a finding: data-next-is-upsell="true" on a checkout order bump. The
//   selected bump is a line item on the checkout order, tagged as an upsell so
//   order reports show it apart from core items. That is the intended default;
//   a bump include opts out with is_upsell: false.
//
//   Info (advisory, one note per campaign, no code)
//   unknown_attributes[]       a data-next-* name the pinned SDK's attribute
//                              index does not list (on a 0.5.0+ page, nor the
//                              0.5 names in campaign-cart-05.mjs). Catches an invented
//                              attribute (data-next-coupon-input) — and, on the
//                              certified templates, a handful of the templates'
//                              own data-next-* hooks, which is why it informs
//                              rather than warns.
//
// Parsed with parse5 rather than regex because five of the seven turn on
// containment (a card inside a selector, a field inside a form, an action
// inside its upsell container, a template's content), and HTML nesting is not
// a regular language. Template content is walked too: the SDK clones it into
// the live DOM.
//
// Pure: callers hand in built HTML. Both doctor entry points drive it.

import { parse } from "parse5";

// cart-placeholders.mjs imports this module's template constants as well;
// both sides read the other's bindings only inside functions, so the cycle
// is safe at load.
import { readLoaderPin } from "./cart-placeholders.mjs";
import {
  REMOVED_IN_05,
  SDK_05,
  SDK_05_API_FIELD_NAMES,
  SDK_05_ONLY_ACTIONS,
  SDK_05_ONLY_ATTRIBUTES,
  SDK_05_UPSELL_ACTIONS,
  isSdk05,
  isSdk05Attribute,
  sdk04Spelling,
  stripJsComments,
} from "./campaign-cart-05.mjs";
import {
  SDK_ATTRIBUTE_INDEX_VERSION,
  checkoutFieldNameSince,
  isIndexedSdkAttribute,
  isKnownCheckoutFieldName,
  sdkVersionAtLeast,
} from "./sdk-attribute-index.mjs";

export const SDK_MARKUP = "built_output.sdk_markup";

export const SDK_MARKUP_CODES = Object.freeze({
  SWAP_WITH_ADD_TO_CART: { code: `${SDK_MARKUP}.swap_with_add_to_cart`, severity: "error" },
  CHECKOUT_NOT_FORM: { code: `${SDK_MARKUP}.checkout_not_form`, severity: "error" },
  WRONG_FIELD_NAME: { code: `${SDK_MARKUP}.wrong_field_name`, severity: "error" },
  MISSING_SELECTOR_ID_MATCH: { code: `${SDK_MARKUP}.missing_selector_id_match`, severity: "error" },
  ORPHANED_UPSELL_ACTION: { code: `${SDK_MARKUP}.orphaned_upsell_action`, severity: "error" },
  RECEIPT_ORDER_ITEMS_CART_VISIBILITY: { code: `${SDK_MARKUP}.receipt_order_items_cart_visibility`, severity: "error" },
  SDK_05_MARKUP_ON_04_PIN: { code: `${SDK_MARKUP}.sdk_05_markup_on_04_pin`, severity: "error" },
  DOUBLE_SELECTED: { code: `${SDK_MARKUP}.double_selected`, severity: "warning" },
  TEMPLATE_DOUBLE_BRACE: { code: `${SDK_MARKUP}.template_double_brace`, severity: "warning" },
  PAGE_TYPE_ATTRIBUTE: { code: `${SDK_MARKUP}.page_type_attribute`, severity: "warning" },
  UPSELL_PAGE_TYPE_MISSING: { code: `${SDK_MARKUP}.upsell_page_type_missing`, severity: "warning" },
  REMOVED_IN_SDK_05: { code: `${SDK_MARKUP}.removed_in_sdk_05`, severity: "warning" },
  // Unknown data-next-* names are not a finding and carry no code: they are
  // information on the gate (unknown_attributes[]) and one advisory ready line.
});

// The page types the SDK has (Campaign Cart v0.4.42 `PageType`), so a remedy
// never proposes a value the SDK does not have.
export const SDK_PAGE_TYPES = Object.freeze(["product", "cart", "checkout", "upsell", "receipt"]);
// Campaign page-type names this repository already reads as one of those, and
// only those; anything else is left for the operator to name. Sources:
// - downsell: a post-purchase page (POST_PURCHASE_PAGE_TYPES in
//   upsell-selector-scope.mjs); the SDK records its page view only as upsell.
// - thank-you, thankyou, confirmation: the receipt role (normalizedPageRole in
//   design-source-package.mjs).
// - presell, landing, advertorial: pre-checkout pages whose SDK page type is
//   product (PRE_CHECKOUT_PAGE_TYPES in doctor/checks.mjs; normalizedPageRole).
export const SDK_PAGE_TYPE_ALIASES = Object.freeze({
  downsell: "upsell",
  "thank-you": "receipt", thankyou: "receipt", confirmation: "receipt",
  presell: "product", landing: "product", advertorial: "product",
});

function sdkPageType(value) {
  const key = String(value || "").trim().toLowerCase();
  return SDK_PAGE_TYPES.includes(key) ? key : SDK_PAGE_TYPE_ALIASES[key] || null;
}

// Attributes whose value names a <template> by id. The SDK reads the template
// they point at, so that template is SDK-owned wherever it sits.
export const TEMPLATE_ID_ATTRIBUTES = /^data-(?:next-)?[a-z0-9-]*template-id$/;

// Containers whose DIRECT <template> child the SDK clones (each does a
// `:scope > template` lookup at v0.4.38: cart-summary and its
// data-summary-lines / data-next-discounts sub-containers; bundle-selector,
// the card-internal data-next-bundle-slots placeholder
// (`[data-next-bundle-slots] > template`, template-state.ts) and the external
// data-next-bundle-slots-for container the enhancer resolves by selector id
// (`externalSlotsEl.querySelector(':scope > template')`); package-selector;
// package-toggle).
// Only the direct child: a vendor template nested deeper inside SDK chrome is
// never read, so it may use any syntax.
export const TEMPLATE_CONTAINER_ATTRIBUTES = [
  "data-next-cart-summary",
  "data-summary-lines",
  "data-next-discounts",
  "data-next-bundle-selector",
  "data-next-bundle-slots",
  "data-next-bundle-slots-for",
  "data-next-package-selector",
  "data-next-package-toggle",
];

// Elements that ARE a selector an add-to-cart button can link to by id.
// The 0.5-only names whose 0.4.x spelling depends on the value.
const SDK_05_ONLY_SET = new Set(SDK_05_ONLY_ATTRIBUTES);
const SDK_05_BY_VALUE = new Set(["data-next-field", "data-next-each"]);

const SELECTOR_ATTRIBUTES = ["data-next-bundle-selector", "data-next-package-selector", "data-next-cart-selector", "data-next-upsell-selector"];

function cartVisibilityCondition(entry) {
  return ["data-next-hide", "data-next-show"]
    .find((name) => referencesCartState(entry.attrs.get(name))) || null;
}

function referencesCartState(condition) {
  const source = String(condition || "");
  let outside = "";
  let quote = null;
  for (let at = 0; at < source.length; at += 1) {
    const char = source[at];
    if (quote) {
      if (char === "\\") at += 1;
      else if (char === quote) quote = null;
      outside += " ";
    } else if (char === "'" || char === '"' || char === "`") {
      quote = char;
      outside += " ";
    } else {
      outside += char;
    }
  }
  return /(?:^|[^\w.])cart\.[A-Za-z_$][\w$]*/i.test(outside);
}

function attrs(node) {
  const map = new Map();
  for (const attr of node.attrs || []) map.set(attr.name.toLowerCase(), attr.value);
  return map;
}

// Depth-first over element nodes, descending into <template> content. The
// callback receives the element, its attribute map, and the ancestor chain
// (nearest first) so containment questions are a lookup, not a second walk.
function walkElements(root, visit, ancestors = []) {
  const children = root.content ? root.content.childNodes : root.childNodes;
  for (const node of children || []) {
    if (!node.tagName) continue;
    const entry = { node, tag: node.tagName.toLowerCase(), attrs: attrs(node), ancestors };
    visit(entry);
    walkElements(node, visit, [entry, ...ancestors]);
  }
}

function serializeTemplateText(node) {
  // Text content of a template's fragment, attributes included: `{{` can sit
  // in an attribute value (`data-next-format="{{price}}"`) as easily as in a
  // text node.
  const out = [];
  const visit = (n) => {
    if (n.value != null) out.push(n.value);
    for (const attr of n.attrs || []) out.push(attr.value);
    const kids = n.content ? n.content.childNodes : n.childNodes;
    for (const child of kids || []) visit(child);
  };
  visit(node);
  return out.join("\n");
}

function describe(entry) {
  const id = entry.attrs.get("id");
  const selectorId = entry.attrs.get("data-next-selector-id");
  const bits = [`<${entry.tag}`];
  if (id) bits.push(` id="${id}"`);
  if (selectorId) bits.push(` data-next-selector-id="${selectorId}"`);
  return `${bits.join("")}>`;
}

/**
 * Scan one built page. Returns findings with { code_name, code, severity,
 * page_id, file, message, detail } and the set of unknown data-next-* names.
 * `sdk_version` is the campaign's SDK pin, used when the page carries no
 * exact loader pin of its own. `document`, when a function, returns the
 * parse5 tree of `content`. `scripts`, an array or a function returning one,
 * is the page's local scripts ({ src, file, content }); it is read only on a
 * page that runs SDK 0.5.0 or later.
 */
export function scanPageMarkup({ page_id, file = null, content = "", sdk_version = null, page_type = null, document: parsed = null, scripts = null }) {
  const document = typeof parsed === "function" ? parsed() : parse(String(content || ""));
  const where = file || page_id;
  const sdk = resolvePageSdkVersion(document, sdk_version);
  const sdk05 = isSdk05(sdk.version);
  // An exact released pin below 0.5.0: 0.5-only markup is dead there.
  const pinnedBelow05 = !sdk05 && sdkVersionAtLeast(sdk.version, "0.0.0");
  const markup05 = new Map(); // markup -> { entry, name, value, spelling }
  const findings = [];
  const unknown = new Set();
  const removed = new Map(); // REMOVED_IN_05 id -> what was seen
  const inlineScripts = [];

  const selectors = []; // { entry, id, mode, upsell, selectedCount }
  const addToCartButtons = []; // { entry, selectorId }
  const selectorIds = new Set(); // ids of elements that are themselves a selector
  const templates = []; // { entry, sdkOwned }
  const referencedTemplateIds = new Set();
  let receiptPage = String(page_type || "").trim().toLowerCase() === "receipt";
  // The page's own next-page-type meta (first one, as querySelector reads it),
  // the first data-next-page-type element and the first upsell container.
  let pageTypeMeta = null;
  let pageTypeAttribute = null;
  let upsellContainer = null;
  walkElements(document, (entry) => {
    const { tag, attrs: a } = entry;
    if (tag === "meta" && a.get("name")?.trim().toLowerCase() === "next-page-type") {
      if (a.get("content")?.trim().toLowerCase() === "receipt") receiptPage = true;
      if (pageTypeMeta === null) pageTypeMeta = (a.get("content") || "").trim();
    }
    if (!pageTypeAttribute && a.has("data-next-page-type")) pageTypeAttribute = entry;
    if (!upsellContainer && a.has("data-next-upsell")) upsellContainer = entry;
  });
  // The meta value the remedy names: a receipt is "receipt" and an upsell
  // offer page "upsell", whatever the attribute says; otherwise the
  // attribute's SDK page type, or none when it has no SDK name.
  let attributeNamesUpsell = false;
  if (pageTypeAttribute && pageTypeMeta === null) {
    const value = (pageTypeAttribute.attrs.get("data-next-page-type") || "").trim();
    const fromValue = sdkPageType(value);
    const mapped = receiptPage ? "receipt" : upsellContainer ? "upsell" : fromValue;
    attributeNamesUpsell = mapped === "upsell";
    const note = !mapped || !value || value.toLowerCase() === mapped
      ? ""
      : fromValue === mapped
        ? ` (the SDK's name for "${value}" is "${mapped}")`
        : ` (this page is ${receiptPage ? "a receipt" : "an upsell offer, with a data-next-upsell container"}, so its SDK page type is "${mapped}")`;
    const remedy = mapped
      ? `Add <meta name="next-page-type" content="${mapped}"> to the page head${note}.`
      : `Add <meta name="next-page-type"> to the page head with the SDK page type this page is: one of ${SDK_PAGE_TYPES.join(", ")}.`;
    findings.push(finding("PAGE_TYPE_ATTRIBUTE", page_id, where,
      `${describe(pageTypeAttribute)} on ${where} carries data-next-page-type="${value}", which the SDK does not read, and the page has no <meta name="next-page-type">. The SDK takes the page type from that meta tag, so this page runs as the default "product" step${attributeNamesUpsell ? " and the upsell page view is never recorded" : ""}. ${remedy}`,
      { value, suggested: mapped, element: pageTypeAttribute.tag }));
  }
  // One finding per root cause: skipped only when the attribute finding
  // above already names the upsell meta.
  if (upsellContainer && !attributeNamesUpsell && (pageTypeMeta || "").toLowerCase() !== "upsell" && !receiptPage) {
    findings.push(finding("UPSELL_PAGE_TYPE_MISSING", page_id, where,
      `${describe(upsellContainer)} on ${where} is an upsell offer (data-next-upsell), but the page's next-page-type meta is ${pageTypeMeta === null ? "missing" : `"${pageTypeMeta}"`}. The SDK records the upsell page view only from <meta name="next-page-type" content="upsell">, so reports show the purchase with no upsell view before it. Add that meta tag to the page head.`,
      { meta_content: pageTypeMeta }));
  }

  walkElements(document, (entry) => {
    const { tag, attrs: a, ancestors } = entry;

    for (const [name] of a) {
      if (name.startsWith("data-next-") && !isIndexedSdkAttribute(name) && !(sdk05 && isSdk05Attribute(name))) unknown.add(name);
      if (pinnedBelow05 && SDK_05_ONLY_SET.has(name)) {
        const value = (a.get(name) ?? "").trim();
        const markup = SDK_05_BY_VALUE.has(name) ? `${name}="${value}"` : name;
        if (!markup05.has(markup)) {
          const billing = ancestors.some((anc) => (anc.attrs.get("data-next-address") ?? "").trim() === "billing");
          markup05.set(markup, { entry, spelling: sdk04Spelling(name, value, { billing }) });
        }
      }
      if (TEMPLATE_ID_ATTRIBUTES.test(name) && a.get(name)) referencedTemplateIds.add(a.get(name).trim());
    }

    if (a.has("data-next-checkout") && tag !== "form") {
      findings.push(finding("CHECKOUT_NOT_FORM", page_id, where,
        `${describe(entry)} on ${where} carries data-next-checkout but is not a <form>. The checkout enhancer binds to a form element; this one never submits. Move the attribute onto the <form> that wraps the fields.`,
        { tag }));
    }

    if (sdk05) {
      for (const feature of REMOVED_IN_05) {
        if (feature.kind !== "markup" || removed.has(feature.id) || !a.has(feature.attribute)) continue;
        if (feature.value && (a.get(feature.attribute) ?? "").trim() !== feature.value) continue;
        removed.set(feature.id, describe(entry));
      }
      // A script inside <template> or <noscript> never runs.
      if (tag === "script" && !a.has("src") && !ancestors.some((anc) => anc.tag === "template" || anc.tag === "noscript")) {
        inlineScripts.push(serializeTemplateText(entry.node));
      }
    }

    if (a.has("data-next-checkout-field")) {
      const value = a.get("data-next-checkout-field") ?? "";
      if (!isKnownCheckoutFieldName(value, sdk.version)) {
        findings.push(wrongFieldName(page_id, where, value, sdk));
      }
    }

    // An ancestor, not the element itself: the enhancer looks for actions
    // inside the container it binds.
    if (a.has("data-next-upsell-action") && !ancestors.some((anc) => anc.attrs.has("data-next-upsell"))) {
      const value = a.get("data-next-upsell-action") ?? "";
      // The SDK reads add/accept as accepting the offer and skip/decline as
      // declining it; any other value does nothing even inside a container.
      const verb = { add: "accept", accept: "accept", skip: "decline", decline: "decline" }[value.trim().toLowerCase()] || "act on";
      findings.push(finding("ORPHANED_UPSELL_ACTION", page_id, where,
        `${describe(entry)} data-next-upsell-action="${value}" on ${where} has no ancestor carrying data-next-upsell. The SDK binds upsell actions only inside that container, so this one never fires and the shopper cannot ${verb} the offer. Move it inside the data-next-upsell container it belongs to.`,
        { tag, action: value }));
    }

    if (receiptPage && a.has("data-next-order-items")) {
      const holder = [entry, ...ancestors].find(cartVisibilityCondition);
      if (holder) {
        const conditionAttribute = cartVisibilityCondition(holder);
        findings.push(finding("RECEIPT_ORDER_ITEMS_CART_VISIBILITY", page_id, where,
          `${describe(entry)} on ${where} ${holder === entry ? "carries" : `is inside ${describe(holder)} with`} ${conditionAttribute}="${holder.attrs.get(conditionAttribute)}". After checkout the cart can be empty, so receipt order lines disappear. Remove the cart-state visibility condition from the order-items element and its ancestors.`,
          { condition_attribute: conditionAttribute, condition: holder.attrs.get(conditionAttribute) }));
      }
    }

    const rawAction = (a.get("data-next-action") || "").trim();
    if (pinnedBelow05 && Object.hasOwn(SDK_05_ONLY_ACTIONS, rawAction)) {
      const markup = `data-next-action="${rawAction}"`;
      if (!markup05.has(markup)) markup05.set(markup, { entry, spelling: SDK_05_ONLY_ACTIONS[rawAction] });
    }

    const action = rawAction.toLowerCase();
    if (action === "add-to-cart") {
      addToCartButtons.push({ entry, selectorId: (a.get("data-next-selector-id") || "").trim() || null });
    } else if (SELECTOR_ATTRIBUTES.some((name) => a.has(name)) && (a.get("data-next-selector-id") || "").trim()) {
      // Only an element that IS a selector satisfies the link. Another element
      // merely echoing the id (a price display, a quantity control) does not
      // drive the button, and counting it would hide the missing selector.
      selectorIds.add(a.get("data-next-selector-id").trim());
    }

    if (a.has("data-next-bundle-selector") || a.has("data-next-package-selector")) {
      const mode = (a.get("data-next-selection-mode") || "").trim().toLowerCase();
      selectors.push({
        entry,
        id: (a.get("data-next-selector-id") || "").trim() || null,
        mode: mode || "swap",
        modeExplicit: Boolean(mode),
        upsell: a.has("data-next-upsell-context"),
        selectedCount: 0,
      });
    }

    if (a.has("data-next-selected") && (a.get("data-next-selected") || "").trim().toLowerCase() === "true") {
      const owner = ancestors.find((anc) => anc.attrs.has("data-next-bundle-selector") || anc.attrs.has("data-next-package-selector"));
      if (owner) {
        const selector = selectors.find((s) => s.entry === owner);
        if (selector) selector.selectedCount += 1;
      }
    }

    if (tag === "template") {
      const parent = ancestors[0];
      templates.push({ entry, sdkOwned: Boolean(parent && TEMPLATE_CONTAINER_ATTRIBUTES.some((name) => parent.attrs.has(name))) });
    }
  });

  // SWAP_WITH_ADD_TO_CART and MISSING_SELECTOR_ID_MATCH need the whole page.
  // One finding per dead id, however many buttons link to it: the root cause
  // is the selector, not each button.
  const missingReported = new Set();
  for (const button of addToCartButtons) {
    if (!button.selectorId) continue;
    const linked = selectors.filter((s) => s.id === button.selectorId);
    if (linked.length === 0 && !selectorIds.has(button.selectorId)) {
      if (missingReported.has(button.selectorId)) continue;
      missingReported.add(button.selectorId);
      const count = addToCartButtons.filter((other) => other.selectorId === button.selectorId).length;
      findings.push(finding("MISSING_SELECTOR_ID_MATCH", page_id, where,
        `${count > 1 ? `${count} add-to-cart buttons` : 'data-next-action="add-to-cart"'} on ${where} ${count > 1 ? "are" : "is"} linked to data-next-selector-id="${button.selectorId}" but no selector on the page carries that id. The button${count > 1 ? "s wait" : " waits"} for a selection that can never arrive and never enable${count > 1 ? "" : "s"}. Give the selector that id, or set data-next-package-id on the button and drop the link.`,
        { selector_id: button.selectorId, buttons: count }));
      continue;
    }
    for (const selector of linked) {
      if (selector.upsell || selector.mode !== "swap") continue;
      findings.push(finding("SWAP_WITH_ADD_TO_CART", page_id, where,
        `Selector data-next-selector-id="${selector.id}" on ${where} is in swap mode (${selector.modeExplicit ? 'data-next-selection-mode="swap"' : "the SDK default; no data-next-selection-mode set"}) and an add-to-cart button is linked to it. Both write the cart: the card click swaps the bundle in, the button adds it again. Set data-next-selection-mode="select" on the selector, or remove the button.`,
        { selector_id: selector.id, selection_mode_explicit: selector.modeExplicit }));
    }
  }

  for (const selector of selectors) {
    if (selector.selectedCount > 1) {
      findings.push(finding("DOUBLE_SELECTED", page_id, where,
        `Selector ${selector.id ? `data-next-selector-id="${selector.id}"` : "(no data-next-selector-id)"} on ${where} has ${selector.selectedCount} cards with data-next-selected="true". The SDK selects one; the page shows ${selector.selectedCount}. Leave exactly one default card selected.`,
        { selector_id: selector.id, selected_count: selector.selectedCount }));
    }
  }

  for (const template of templates) {
    const id = template.entry.attrs.get("id");
    const owned = template.sdkOwned || (id && referencedTemplateIds.has(id.trim()));
    if (!owned) continue;
    const text = serializeTemplateText(template.entry.node);
    const at = text.indexOf("{{");
    if (at === -1) continue;
    const snippet = text.slice(at, at + 40).split("\n")[0];
    const inner = /^\{\{\s*([^}\s]*)/.exec(snippet)?.[1] || "token";
    findings.push(finding("TEMPLATE_DOUBLE_BRACE", page_id, where,
      `SDK template ${id ? `id="${id}"` : "(no id)"} on ${where} contains "${snippet}". SDK template tokens are single-brace ({${inner}}) and conditions are no-brace; a double brace renders literally to the shopper.`,
      { template_id: id || null, snippet }));
  }

  for (const [markup, { entry, spelling }] of markup05) {
    const pin = sdk.source === "loader" ? "its loader pin" : "the campaigns.json sdk_version";
    const remedy = spelling
      ? `Pin the SDK to 0.5.x, or use the 0.4.x spelling: ${spelling}.`
      : "Pin the SDK to 0.5.x; 0.4.x has no spelling for it.";
    findings.push(finding("SDK_05_MARKUP_ON_04_PIN", page_id, where,
      `${markup} (${describe(entry)} on ${where}) is Campaign Cart SDK 0.5 markup, and ${where} runs SDK ${sdk.version} (${pin}), which never reads it, so it does nothing. ${remedy}`,
      { markup, sdk_04_spelling: spelling, element: entry.tag, sdk_version: sdk.version, sdk_version_source: sdk.source }));
  }

  if (sdk05) {
    const pageScripts = typeof scripts === "function" ? scripts() : scripts;
    const sources = [
      ...inlineScripts.map((text) => ({ where: `an inline script on ${where}`, text: stripJsComments(text) })),
      ...(Array.isArray(pageScripts) ? pageScripts : []).map((script) => ({ where: script.file || script.src, text: stripJsComments(script?.content || "") })),
    ];
    for (const feature of REMOVED_IN_05) {
      if (feature.kind !== "script" || removed.has(feature.id)) continue;
      const source = sources.find((candidate) => feature.pattern.test(candidate.text));
      if (source) removed.set(feature.id, source.where);
    }
    for (const feature of REMOVED_IN_05) {
      if (!removed.has(feature.id)) continue;
      const seen = removed.get(feature.id);
      findings.push(finding("REMOVED_IN_SDK_05", page_id, where,
        `${feature.label} (${feature.kind === "markup" ? `${seen} on ${where}` : `in ${seen}`}) is a 0.4.x feature SDK ${SDK_05} removed, and ${where} runs SDK ${sdk.version} (${sdk.source === "loader" ? "its loader pin" : "the campaigns.json sdk_version"}). The SDK ignores it, so it does nothing. ${feature.remedy}`,
        { feature: feature.id, seen, sdk_version: sdk.version, sdk_version_source: sdk.source }));
    }
  }

  return { page_id, file, findings, unknown_attributes: [...unknown].sort() };
}

// The SDK version a page runs: its own exact loader pin, else the campaign
// pin handed in, else null (unknown).
function resolvePageSdkVersion(document, campaignVersion) {
  const page = readLoaderPin(document);
  if (page) return { version: page, source: "loader" };
  const campaign = typeof campaignVersion === "string" && campaignVersion.trim() ? campaignVersion.trim() : null;
  if (campaign) return { version: campaign, source: "campaigns_json" };
  return { version: null, source: null };
}

// The routing tag of each side of an offer: the SDK 0.5 action that replaces
// it, and the older data-next-upsell-action spellings that read it.
const UPSELL_ROUTE_TAGS = new Map([
  ["next-upsell-accept-url", { action: SDK_05_UPSELL_ACTIONS.accept, older: ["add", "accept"] }],
  ["next-upsell-decline-url", { action: SDK_05_UPSELL_ACTIONS.decline, older: ["skip", "decline"] }],
]);
// The CampaignSpec page types that come before the page that takes payment.
const BEFORE_PAYMENT_PAGE_TYPES = new Set(["presell", "landing", "select", "checkout_step"]);
// The actions such a page moves on with, once they succeed.
const ONWARD_ACTIONS = new Set(["addItem", "select"]);

/**
 * The next page a built or served page names in SDK 0.5 markup, for a routing
 * meta tag it does not carry. Doctor and QA both ask here before they report
 * the tag, so neither demands one the other does without. Read from
 * campaign-cart v0.5.3:
 *   - the checkout form's data-next-go wins over next-success-url;
 *   - an acceptUpsell or skipUpsell button follows its own data-next-go and
 *     never reads the upsell tags;
 *   - a page with no checkout form, or with a data-next-step form and no
 *     express buttons, takes no order, so it never reads next-success-url.
 *     It has to lead to the plan's next page: by the step form's or a
 *     button's data-next-go, else by a link.
 * Null means nothing on the page stands in for the tag, which is then missing
 * as before. That includes a page pinned below 0.5.0, and a page that takes
 * no order but has no SDK 0.5 markup, as in the starter templates, or still
 * fills the cart with an older button or selector.
 *
 * `url` is the page's address, `planned_url` the one the plan gives it when a
 * redirect ended elsewhere, `expected` the tag's route, `next` the route of the
 * plan's next page (null when the plan names none), and `samePath` how the
 * caller compares a tag with its route.
 */
export function sdk05NextPage({ content = "", tag, page_type = null, url, planned_url = url, sdk_version = null, expected, next = null, samePath }) {
  const upsell = UPSELL_ROUTE_TAGS.get(tag);
  const here = resolveUrl(url);
  if (!here || !String(expected ?? "").trim() || (!upsell && tag !== "next-success-url")) return null;
  const document = parse(String(content || ""));
  const { version } = resolvePageSdkVersion(document, sdk_version);
  if (sdkVersionAtLeast(version, "0.0.0") && !isSdk05(version)) return null;

  // The host that answered serves the plan's pages, so an address on the host
  // the plan names is one on this site.
  const planned = resolveUrl(planned_url) || here;
  const address = (value, base = here) => {
    const target = resolveUrl(value, base);
    return target?.origin === planned.origin ? resolveUrl(`${here.origin}${target.pathname}${target.search}${target.hash}`) : target;
  };

  const forms = [];
  const buttons = [];
  const links = [];
  let base = null;
  let markup05 = false;
  let express = false;
  let older = false;
  let olderSelector = false;
  walkElements(document, (entry) => {
    const { tag: name, attrs: a, ancestors } = entry;
    const live = !ancestors.some((ancestor) => ancestor.tag === "template");
    const action = a.get("data-next-action");
    const go = a.get("data-next-go");
    if (name === "form" && a.has("data-next-checkout")) forms.push({ go, live, step: a.has("data-next-step") });
    if (action) buttons.push({ go, live, action, entry });
    if (name === "a" && live && a.has("href")) links.push(entry);
    if (name === "base" && live && a.has("href")) base ??= resolveUrl(a.get("href"), here);
    if (a.has("data-next-express") || a.has("data-next-express-checkout")) express = true;
    if (a.has("data-next-checkout-step") || upsell?.older.includes(a.get("data-next-upsell-action"))) older = true;
    if (SELECTOR_ATTRIBUTES.some((key) => a.has(key))) olderSelector = true;
    if (a.has("data-campaign") || Object.hasOwn(SDK_05_ONLY_ACTIONS, action ?? "") || [...a.keys()].some((key) => SDK_05_ONLY_SET.has(key))) markup05 = true;
  });
  if (older) return null;

  const shown = (target) => (target.origin === here.origin ? `${target.pathname}${target.search}${target.hash}` : target.href);
  const sameRoute = (target, route) => target.origin === route.origin && samePath(shown(target), shown(route));
  // Parameters, a section or a closing slash do not change which page opens.
  const pageOf = ({ origin, pathname }) => `${origin}${pathname.replace(/\/$/, "")}`;
  const opensPage = (target, route) => sameRoute(target, route) || (!route.search && pageOf(target) === pageOf(route));
  const answer = (matches, target, route, by) => ({ matches, actual: shown(target), expected: shown(route), note: `no ${tag} tag: ${by}` });
  // Each of `named` has to lead there. One that names no page, or another
  // one, leaves some shoppers in the wrong place.
  const judge = (named, route, by, leadsTo = sameRoute) => {
    const targets = named.map(({ go }) => (go ? address(go) : null));
    if (!route || targets.includes(null) || !named.some(({ live }) => live)) return null;
    const wrong = targets.find((target) => !leadsTo(target, route));
    return answer(!wrong, wrong || targets[0], route, by);
  };

  const tagRoute = address(expected);
  if (upsell) return judge(buttons.filter(({ action }) => action === upsell.action), tagRoute, `SDK 0.5 follows the ${upsell.action} button's data-next-go`);
  const type = String(page_type || "").trim().toLowerCase();
  const steps = forms.filter(({ step }) => step);
  // Without data-next-step the form places the order, which a step must not.
  if (forms.length && !steps.length) return type === "checkout_step" ? null : judge(forms, tagRoute, "SDK 0.5 follows the checkout form's data-next-go");

  if (!BEFORE_PAYMENT_PAGE_TYPES.has(type) || !markup05 || express || steps.length !== forms.length) return null;
  const nextRoute = next ? address(next) : null;
  if (steps.length) return judge(steps, nextRoute, "the page takes no order, so SDK 0.5 follows the step form's data-next-go", opensPage);
  if (buttons.some(({ action }) => action === "add-to-cart")) return null;
  const moving = buttons.filter(({ go }) => go);
  if (moving.length) return moving.some(({ action, live }) => live && ONWARD_ACTIONS.has(action)) ? judge(moving, nextRoute, "the page takes no order, so its button's data-next-go counts", opensPage) : null;
  if (olderSelector) return null;
  // The SDK stops the click on an action, so a link on, in or around one never
  // opens. A form's action waits for its submit instead.
  const stopped = (link) => buttons.some(({ entry }) => entry.tag !== "form" && (entry === link || entry.ancestors.includes(link) || link.ancestors.includes(entry)));
  const link = links.filter((entry) => !stopped(entry)).map(({ attrs: a }) => address(a.get("href"), base || here)).find((target) => target && nextRoute && opensPage(target, nextRoute));
  return link ? answer(true, link, nextRoute, "the page takes no order, so its link counts") : null;
}

function resolveUrl(value, base) {
  try {
    return new URL(String(value).trim(), base);
  } catch {
    return null;
  }
}

function wrongFieldName(page_id, where, value, sdk) {
  const gated = checkoutFieldNameSince(value);
  const versionDetail = { sdk_version: sdk.version, sdk_version_source: sdk.source };
  if (!gated) {
    const sdk05 = isSdk05(sdk.version);
    return finding("WRONG_FIELD_NAME", page_id, where,
      `data-next-checkout-field="${value}" on ${where} is not a field name the SDK ${sdk05 ? sdk.version : SDK_ATTRIBUTE_INDEX_VERSION} maps (${suggestFieldName(value, false, sdk05)}). The input renders and the value never reaches the order.`,
      { value, suggestion: suggestFieldName(value, true, sdk05), ...versionDetail });
  }
  const running = sdk.version
    ? `this page loads SDK ${sdk.version} (${sdk.source === "loader" ? "its loader pin" : "the campaigns.json sdk_version"})`
    : "this page's SDK version could not be read (no exact loader pin on the page and no sdk_version in campaigns.json), so it is judged as an earlier SDK";
  return finding("WRONG_FIELD_NAME", page_id, where,
    `data-next-checkout-field="${value}" on ${where} is a field name the SDK maps only from ${gated.since}, and ${running}. The input renders and the value never reaches the order. Use "${gated.sdk_name}", which every SDK version maps, or pin the SDK to ${gated.since} or later.`,
    { value, suggestion: gated.sdk_name, since: gated.since, ...versionDetail });
}

function finding(codeName, page_id, file, message, detail = {}) {
  const { code, severity } = SDK_MARKUP_CODES[codeName];
  return { code_name: codeName, code, severity, page_id, file, message: `${codeName}: ${message}`, detail };
}

const FIELD_NAME_HINTS = {
  firstname: "fname", first_name: "fname", "first-name": "fname",
  lastname: "lname", last_name: "lname", "last-name": "lname",
  zip: "postal", zipcode: "postal", postcode: "postal", postal_code: "postal",
  state: "province", region: "province",
  address: "address1", street: "address1", apartment: "address2", apt: "address2", suite: "address2",
  tel: "phone", telephone: "phone", mobile: "phone",
  emailaddress: "email", "email-address": "email",
  cardnumber: "cc-number", "card-number": "cc-number", ccnumber: "cc-number",
  expmonth: "exp-month", expyear: "exp-year", cvc: "cvv", "cc-cvv": "cvv",
};

// On a 0.5.0+ page the hint is the API name 0.5 prefers (postal → postcode),
// which that SDK maps; elsewhere the 0.4.x name every SDK maps.
function suggestFieldName(value, bare = false, sdk05 = false) {
  const key = String(value || "").toLowerCase();
  const legacy = FIELD_NAME_HINTS[key] || (isKnownCheckoutFieldName(key) ? key : null);
  const hint = sdk05 && legacy ? SDK_05_API_FIELD_NAMES[legacy] || legacy : legacy;
  if (bare) return hint;
  return hint ? `the SDK spelling is "${hint}"` : "see the SDK checkout-form field names";
}

/**
 * Evaluate the SDK markup family over built pages.
 *
 * @param {{ subject: object, pages: Array<{ page_id: string, file?: string|null, content: string, document?: () => object }>, sdkVersion?: string|null }} input
 *   `sdkVersion` is the campaign's SDK pin (campaigns.json sdk_version), the
 *   fallback for a page with no exact loader pin of its own.
 */
export function evaluateSdkMarkup({ subject, pages = [], sdkVersion = null } = {}) {
  const resolvedSubject = subject && typeof subject === "object" ? subject : {};
  const base = { id: SDK_MARKUP, scope: SDK_MARKUP, waivable: false, subject: resolvedSubject, waiver: null, sdk_attribute_index_version: SDK_ATTRIBUTE_INDEX_VERSION, campaign_sdk_version: typeof sdkVersion === "string" && sdkVersion.trim() ? sdkVersion.trim() : null };
  const list = Array.isArray(pages) ? pages : [];

  if (list.length === 0) {
    return { ...base, status: "not_applicable", code: `${SDK_MARKUP}.not_applicable`, reason: "No built page was available to scan; SDK markup checks become mandatory once pages are built.", findings: [], warned: [], unknown_attributes: [], pages_scanned: 0, required_actions: [] };
  }

  const findings = [];
  const warned = [];
  const unknown = new Map();
  for (const page of list) {
    const scan = scanPageMarkup({ ...page, sdk_version: page?.sdk_version ?? sdkVersion });
    for (const item of scan.findings) (item.severity === "error" ? findings : warned).push(item);
    for (const name of scan.unknown_attributes) {
      if (!unknown.has(name)) unknown.set(name, []);
      unknown.get(name).push(scan.file || scan.page_id);
    }
  }
  const unknown_attributes = [...unknown.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([name, files]) => ({ name, pages: files }));

  if (findings.length === 0) {
    return {
      ...base,
      status: "pass",
      code: warned.length ? `${SDK_MARKUP}.advisories` : `${SDK_MARKUP}.pass`,
      reason: `SDK markup checks passed on ${list.length} built page(s)${warned.length ? ` with ${warned.length} advisory finding(s)` : ""}.`,
      findings: [],
      warned,
      unknown_attributes,
      pages_scanned: list.length,
      required_actions: [],
    };
  }

  // Bounded summaries: a checkout with a dozen misspelled fields is a dozen
  // WRONG_FIELD_NAME findings, each already a doctor error with its full
  // message. The gate names the shape and the first few, not all of them.
  const SHOWN = 5;
  const headline = findings.slice(0, SHOWN).map((item) => `${item.code_name} on ${item.file || item.page_id}`);
  const more = findings.length > SHOWN ? `; plus ${findings.length - SHOWN} more` : "";
  return {
    ...base,
    status: "blocked",
    code: SDK_MARKUP,
    reason: `${findings.length} SDK markup blocker(s) on ${list.length} built page(s) (${headline.join("; ")}${more})${warned.length ? `, and ${warned.length} advisory finding(s) held in warned[] until the blockers clear` : ""}; each blocker is a doctor error with the repair.`,
    findings,
    warned,
    unknown_attributes,
    pages_scanned: list.length,
    required_actions: [
      {
        id: "repair_sdk_markup",
        kind: "edit",
        command: null,
        description: `Repair the markup each finding names (${headline.join("; ")}${more}), rebuild, and re-run doctor. Not waivable: the markup provably does not do what it says.`,
      },
    ],
  };
}
