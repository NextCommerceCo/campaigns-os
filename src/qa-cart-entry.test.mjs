import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";

import {
  CART_ENTRY_CODES,
  CART_ENTRY_CONTROL_SELECTOR,
  CART_ENTRY_ROUTE_ATTRIBUTE,
  CART_ENTRY_STEP,
  assessCartBeforeSubmit,
  cartEntryHrefFor,
  cartEntryControlsScript,
  cartHoldsItems,
  checkoutSelectionSurfaceScript,
  chooseCartEntryControl,
  codedError,
  isCartEntryCode,
  resolveCartEntryPage,
  sdkCartUnitsScript,
  summarizeSelectionSurface,
  UNDECLARED_ROUTE_ATTRIBUTES,
} from "./qa-cart-entry.mjs";
import { CHECKOUT_FORM_SELECTOR } from "./campaign-cart-05.mjs";
import { __qaBrowserTestHooks } from "./qa-browser.mjs";

const { cartStateBeforeSubmit, classifyTestOrderCreation, createOrderCreationBudget, dispatchTestOrderPlans, TEST_ORDER_STEP_LADDER, PRIMARY_CTA_SELECTOR, COUPON_INPUT_SELECTORS, COUPON_APPLY_CONTROL_SELECTOR, primaryCtaInspectionScript, primaryCtaAssertionFromEvidence, clickCouponApplyControl } = __qaBrowserTestHooks;

const BASE = "https://campaign.example";
const checkout = { page_id: "checkout", page_type: "checkout", order: 3, url: `${BASE}/checkout/`, expected_next_url: `${BASE}/upsell-1/` };

function topology(pages) {
  return [{ funnel_id: "default", pages }];
}

// The cart-entry vocabulary is the SDK's activation selector for its
// add-to-cart feature and nothing more. This pins it without a browser, so a
// spelling the SDK does not instantiate on cannot creep back in as an entry
// the runner would click.
test("the cart-entry control selector is exactly the SDK's add-to-cart activation selector", () => {
  assert.equal(CART_ENTRY_CONTROL_SELECTOR, '[data-next-action="add-to-cart"]');
});

// The SDK declares `data-next-action` and `data-next-coupon` as its control
// activations; `data-next-checkout-action` is not an attribute it reads. A
// selector list that names an undeclared spelling claims an activation the SDK
// does not have, so every list in the runner is pinned to declared spellings.
test("the primary-CTA candidate selector names only attributes the SDK declares", () => {
  const dataNextEntries = PRIMARY_CTA_SELECTOR.split(", ").filter((entry) => entry.includes("data-next-"));
  assert.deepEqual(dataNextEntries, ["[data-next-action]", CART_ENTRY_CONTROL_SELECTOR]);
  assert.ok(!PRIMARY_CTA_SELECTOR.includes("data-next-checkout-action"), PRIMARY_CTA_SELECTOR);
});

test("the coupon locators are the SDK's declared coupon activations, nothing spelled otherwise", () => {
  assert.equal(COUPON_APPLY_CONTROL_SELECTOR, '[data-next-coupon="apply"]');
  const dataNextEntries = COUPON_INPUT_SELECTORS.filter((entry) => entry.includes("data-next-"));
  assert.deepEqual(dataNextEntries, ['[data-next-checkout-field="coupon"]', 'form[data-next-action="applyCoupon"] [data-next-field="code"]', 'input[data-next-coupon="input"]']);
  for (const entry of [COUPON_APPLY_CONTROL_SELECTOR, ...COUPON_INPUT_SELECTORS]) {
    assert.ok(!/data-next-checkout-action|data-next-coupon-apply|data-next-coupon-input|apply-coupon/.test(entry), entry);
  }
});

// --- cartEntryHrefFor: the route rule the primary-CTA recogniser runs in-page,
// exercised here against element-shaped objects so each branch has a
// browser-free case. `matches` answers only for the SDK selector, the way a
// real element would for a control carrying data-next-action="add-to-cart".

const ROUTE_RULE = { cartEntrySelector: CART_ENTRY_CONTROL_SELECTOR, cartEntryRouteAttribute: CART_ENTRY_ROUTE_ATTRIBUTE, origin: "https://campaign.example", baseHref: "https://campaign.example/lp/nested/index.html" };

// `type` is the element's reflected type (a <button> with no type attribute
// reflects "submit"); `selectors` are further selectors the element matches;
// `checkoutForm` puts the wrapping form under the SDK checkout-form selector.
const CHECKOUT_FORM = 'form[data-next-checkout="form"]';
// QA's checkout form selector: the 0.4.x spelling above, or SDK 0.5's bare
// data-next-checkout.
const CHECKOUT_FORMS = CHECKOUT_FORM_SELECTOR;

function element({ tag = "button", attrs = {}, href, form = null, type, selectors = [], checkoutForm = false } = {}) {
  const sdkControl = attrs["data-next-action"] === "add-to-cart";
  return {
    tagName: tag.toUpperCase(),
    href,
    type,
    getAttribute: (name) => (Object.hasOwn(attrs, name) ? attrs[name] : null),
    matches: (selector) => (selector === CART_ENTRY_CONTROL_SELECTOR && sdkControl) || selectors.includes(selector),
    closest: (selector) => (selector === "form" || (checkoutForm && selector === CHECKOUT_FORM) ? form : null),
  };
}

test("cartEntryHrefFor: an SDK control routes by data-next-url resolved against the origin, never by href", () => {
  const withRoute = element({ attrs: { "data-next-action": "add-to-cart", "data-next-url": "checkout/" }, href: "https://campaign.example/lp/nested/stray/" });
  assert.equal(cartEntryHrefFor(withRoute, ROUTE_RULE), "https://campaign.example/checkout/");
  const anchorControl = element({ tag: "a", attrs: { "data-next-action": "add-to-cart", "data-next-url": "/checkout/", href: "/elsewhere/" }, href: "https://campaign.example/elsewhere/" });
  assert.equal(cartEntryHrefFor(anchorControl, ROUTE_RULE), "https://campaign.example/checkout/", "the SDK's own click handler prevents the anchor navigation");
  assert.equal(cartEntryHrefFor(element({ attrs: { "data-next-action": "add-to-cart" }, href: "https://campaign.example/checkout/" }), ROUTE_RULE), null, "no data-next-url: adds to cart and stays put");
  assert.equal(cartEntryHrefFor(element({ attrs: { "data-next-action": "add-to-cart", "data-next-url": "http://[bad" } }), ROUTE_RULE), null, "an unparseable route is no route");
});

test("cartEntryHrefFor: an SDK 0.5 addItem routes by data-next-go read against the page's address, never by href", () => {
  const addItem = (attrs, rest = {}) => element({ ...rest, attrs: { "data-next-action": "addItem", "data-next-package-id": "1", ...attrs } });
  assert.equal(cartEntryHrefFor(addItem({ "data-next-go": "../checkout/" }), ROUTE_RULE), "https://campaign.example/lp/checkout/");
  const anchor = addItem({ "data-next-go": "/checkout/", href: "/elsewhere/" }, { tag: "a", href: "https://campaign.example/elsewhere/" });
  assert.equal(cartEntryHrefFor(anchor, ROUTE_RULE), "https://campaign.example/checkout/", "the SDK stops the click, so the link never opens");
  const stays = addItem({ href: "/checkout/" }, { tag: "a", href: "https://campaign.example/checkout/" });
  assert.equal(cartEntryHrefFor(stays, ROUTE_RULE), null, "no data-next-go: adds to cart and stays put");
  assert.equal(cartEntryHrefFor(addItem({ "data-next-go": "http://[bad" }), ROUTE_RULE), null, "an unparseable route is no route");
});

test("cartEntryHrefFor: an HTML anchor keeps its natively resolved href, and data-next-url on a non-SDK element is a decoy", () => {
  const anchor = element({ tag: "a", attrs: { href: "../checkout/", "data-next-url": "/support/" }, href: "https://campaign.example/lp/checkout/" });
  assert.equal(cartEntryHrefFor(anchor, ROUTE_RULE), "https://campaign.example/lp/checkout/");
  // An SVG <a> exposes href as an object, so the attribute is read against the base instead.
  const svgAnchor = element({ tag: "a", attrs: { href: "../checkout/" }, href: { baseVal: "../checkout/" } });
  assert.equal(cartEntryHrefFor(svgAnchor, ROUTE_RULE), "https://campaign.example/lp/checkout/");
  const decoy = element({ attrs: { "data-next-url": "/checkout/" } });
  assert.equal(cartEntryHrefFor(decoy, ROUTE_RULE), null, "a plain button's data-next-url has no navigation semantics");
});

test("cartEntryHrefFor: href-shaped attributes and a wrapping form's action resolve against the document base; undeclared spellings do not", () => {
  assert.equal(cartEntryHrefFor(element({ attrs: { "data-href": "/checkout/?forcePackageId=1" } }), ROUTE_RULE), "https://campaign.example/checkout/?forcePackageId=1");
  assert.equal(cartEntryHrefFor(element({ attrs: { href: "checkout/" } }), ROUTE_RULE), "https://campaign.example/lp/nested/checkout/");
  const form = { getAttribute: (name) => (name === "action" ? "/checkout/" : null) };
  assert.equal(cartEntryHrefFor(element({ attrs: {}, type: "submit", form }), ROUTE_RULE), "https://campaign.example/checkout/");
  assert.equal(cartEntryHrefFor(element({ attrs: { "data-next-href": "/checkout/" } }), ROUTE_RULE), null, "data-next-href is not an SDK attribute and not a route");
  assert.equal(cartEntryHrefFor(element({ attrs: { href: "http://[bad" } }), ROUTE_RULE), null, "an unparseable href is not a route, on either branch");
  assert.equal(cartEntryHrefFor(element(), ROUTE_RULE), null);
  assert.equal(cartEntryHrefFor(null, ROUTE_RULE), null);
});

// A form action is where submitting that form goes, so it is the route of the
// form's submit button and of nothing else inside the form; and the SDK
// checkout form is submitted by the SDK, so its action is no route at all.
test("cartEntryHrefFor: a wrapping form's action routes only that form's submit button, and nothing inside the SDK checkout form", () => {
  const form = { getAttribute: (name) => (name === "action" ? "/checkout/" : null) };
  const rule = { ...ROUTE_RULE, checkoutFormSelector: CHECKOUT_FORM };
  assert.equal(cartEntryHrefFor(element({ type: "submit", form }), rule), "https://campaign.example/checkout/", "a submit button (typed or typeless) takes its form's action");
  assert.equal(cartEntryHrefFor(element({ type: "button", form }), rule), null, "a type=\"button\" control does not submit the form");
  assert.equal(cartEntryHrefFor(element({ tag: "div", attrs: { role: "button" }, form }), rule), null, "a role=\"button\" card does not submit the form");
  assert.equal(cartEntryHrefFor(element({ type: "submit", form, checkoutForm: true }), rule), null, "inside the SDK checkout form the action is not a route");
  assert.equal(cartEntryHrefFor(element({ type: "button", attrs: { "data-href": "/upsell/" }, form, checkoutForm: true }), rule), "https://campaign.example/upsell/", "a control's own route attribute still counts inside the checkout form");
});

// The SDK checkout form's submit button and an upsell's accept / decline
// actions go where the page declares, not where the element points: the SDK
// handles the submission or the click itself.
test("cartEntryHrefFor: a control matching a page-declared route goes to that route, never to its own href or its form's action", () => {
  const submit = `${CHECKOUT_FORM} button[type="submit"]`;
  const rule = {
    ...ROUTE_RULE,
    checkoutFormSelector: CHECKOUT_FORM,
    declaredRoutes: [
      { selector: submit, url: "https://campaign.example/upsell/" },
      { selector: '[data-next-upsell-action="add"]', url: "/receipt/" },
    ],
  };
  const form = { getAttribute: (name) => (name === "action" ? "/elsewhere/" : null) };
  assert.equal(cartEntryHrefFor(element({ type: "submit", form, checkoutForm: true, selectors: [submit] }), rule), "https://campaign.example/upsell/");
  const accept = element({ tag: "a", attrs: { href: "#", "data-next-upsell-action": "add" }, href: "https://campaign.example/upsell/#", selectors: ['[data-next-upsell-action="add"]'] });
  assert.equal(cartEntryHrefFor(accept, rule), "https://campaign.example/receipt/", "the href=\"#\" never navigates");
  const decline = element({ tag: "a", attrs: { href: "#", "data-next-upsell-action": "skip" }, href: "https://campaign.example/upsell/#", selectors: ['[data-next-upsell-action="skip"]'] });
  assert.equal(cartEntryHrefFor(decline, rule), "https://campaign.example/upsell/#", "a control with no declared route reads as any other element");
  assert.equal(cartEntryHrefFor(accept, { ...rule, declaredRoutes: [{ selector: '[data-next-upsell-action="add"]', url: "http://[bad" }] }), null, "an unparseable declared route is no route");
});

// Which routes a page declares for its SDK controls: the checkout's success
// route on a checkout page, the accept / decline routes on an upsell or
// downsell page, each read from the topology field the static route-link rows
// read; nothing on any other page.
// The SDK accepts the offer on add or accept and declines it on skip or
// decline, so each route's control is either spelling, and only inside a
// [data-next-upsell] container, where the SDK binds it. The checkout's control
// is any button that submits the checkout form, typeless ones included, but
// not an express-checkout wallet button.
test("primaryCtaDeclaredRoutes: checkout submit -> expected_next_url; upsell / downsell add or accept -> expected_accept_url, skip or decline -> expected_decline_url; nothing elsewhere", () => {
  const { primaryCtaDeclaredRoutes } = __qaBrowserTestHooks;
  const urls = { expected_next_url: `${BASE}/next/`, expected_accept_url: `${BASE}/accept/`, expected_decline_url: `${BASE}/decline/` };
  const ACCEPT = '[data-next-upsell] [data-next-upsell-action="add"], [data-next-upsell] [data-next-upsell-action="accept"], [data-next-action="acceptUpsell"]';
  const DECLINE = '[data-next-upsell] [data-next-upsell-action="skip"], [data-next-upsell] [data-next-upsell-action="decline"], [data-next-action="skipUpsell"]';
  const NOT_WALLET = ":not([data-next-express-checkout], [data-next-express-checkout] *, [data-next-express], [data-next-express] *)";
  const SUBMIT = ['button[type="submit"]', "button:not([type])", 'input[type="submit"]']
    .flatMap((control) => CHECKOUT_FORMS.split(", ").map((form) => `${form} ${control}${NOT_WALLET}`)).join(", ");
  assert.deepEqual(primaryCtaDeclaredRoutes({ page_type: "checkout", ...urls }), [{ selector: SUBMIT, url: `${BASE}/next/` }]);
  for (const pageType of ["upsell", "downsell", "Upsell"]) {
    assert.deepEqual(primaryCtaDeclaredRoutes({ page_type: pageType, ...urls }), [
      { selector: ACCEPT, url: `${BASE}/accept/` },
      { selector: DECLINE, url: `${BASE}/decline/` },
    ], pageType);
  }
  assert.deepEqual(primaryCtaDeclaredRoutes({ page_type: "upsell", expected_next_url: `${BASE}/next/`, expected_decline_url: `${BASE}/decline/` }), [
    { selector: DECLINE, url: `${BASE}/decline/` },
  ], "an undeclared accept route lists no accept control");
  for (const pageType of ["landing", "select", "receipt", "thankyou"]) assert.deepEqual(primaryCtaDeclaredRoutes({ page_type: pageType, ...urls }), [], pageType);
});

// Which forms' actions route nothing on this page, handed to the route rule
// as its checkout-form selector: on a checkout, upsell or downsell every form,
// since there the only form-borne route is the one the page declares for its
// SDK control; elsewhere only the SDK checkout form.
test("primaryCtaRoutelessForms: every form on a checkout, upsell or downsell; only the SDK checkout form elsewhere", () => {
  const { primaryCtaRoutelessForms } = __qaBrowserTestHooks;
  for (const pageType of ["checkout", "upsell", "downsell", "Checkout"]) assert.equal(primaryCtaRoutelessForms({ page_type: pageType }), "form", pageType);
  for (const pageType of ["landing", "presell", "select", "product", "receipt", "thankyou", ""]) assert.equal(primaryCtaRoutelessForms({ page_type: pageType }), CHECKOUT_FORMS, pageType);
  assert.equal(primaryCtaRoutelessForms(null), CHECKOUT_FORMS);
});

test("cartEntryHrefFor: with every form routeless, an unrelated form's submit button takes no route from its action; a declared route and the control's own href still count", () => {
  const form = { getAttribute: (name) => (name === "action" ? "/upsell/" : null) };
  const submit = `${CHECKOUT_FORM} button[type="submit"]`;
  const rule = { ...ROUTE_RULE, checkoutFormSelector: "form", declaredRoutes: [{ selector: submit, url: "/upsell/" }] };
  const closestAny = (el) => ({ ...el, closest: (selector) => (selector === "form" || selector === CHECKOUT_FORM ? form : null) });
  assert.equal(cartEntryHrefFor(element({ type: "submit", form }), rule), null, "a newsletter form's submit button is not a route");
  assert.equal(cartEntryHrefFor(closestAny(element({ type: "submit", form, selectors: [submit] })), rule), "https://campaign.example/upsell/", "the SDK checkout submit goes to the declared route");
  assert.equal(cartEntryHrefFor(element({ tag: "a", attrs: { href: "/upsell/" }, href: "https://campaign.example/upsell/", form }), rule), "https://campaign.example/upsell/", "a link inside a form keeps its own href");
});

// The primary-CTA inspection is serialised into the page as source text:
// `inspectPrimaryCtaScript`, `cartEntryHrefFor` and `contrastToolkit` all
// travel by `Function.prototype.toString`, so none may reference a module-scope
// identifier — an import or a top-level constant compiles and unit-tests fine
// here and then throws ReferenceError inside the page. This evaluates the
// exact text the runner sends, in a fresh vm context that holds only the
// browser globals the script reads (no module scope, no Node globals), so a
// leaked identifier fails this test instead of the next QA run.
function pageContext({ base, elements }) {
  const attrMatches = (element, selector) => selector.split(",").map((part) => part.trim()).some((part) => {
    const attr = part.match(/^([a-z]*)\[([^=\]]+)(?:=(?:"([^"]*)"|'([^']*)'))?\]$/i);
    if (attr) {
      const [, tag, name, dq, sq] = attr;
      if (tag && element.tagName.toLowerCase() !== tag.toLowerCase()) return false;
      const value = dq ?? sq;
      return value === undefined ? element.hasAttribute(name) : element.getAttribute(name) === value;
    }
    return element.tagName.toLowerCase() === part.toLowerCase();
  });
  // The document the shared contrast helper reads: no SDK, no stylesheets,
  // fonts loaded, a light canvas.
  const document = {
    documentElement: { classList: { contains: () => false }, hasAttribute: () => false },
    body: null,
    fonts: { status: "loaded" },
  };
  const make = ({ tag = "button", attrs = {}, text = "", href }) => {
    const element = {
      tagName: tag.toUpperCase(),
      localName: tag,
      nodeType: 1,
      id: "",
      className: attrs.class || "",
      innerText: text,
      textContent: text,
      childNodes: text ? [{ nodeType: 3, nodeValue: text }] : [],
      parentElement: null,
      shadowRoot: null,
      assignedSlot: null,
      ownerDocument: document,
      getAttribute: (name) => (name in attrs ? attrs[name] : null),
      hasAttribute: (name) => name in attrs,
      matches: (selector) => attrMatches(element, selector),
      closest: () => null,
      querySelectorAll: () => [],
      checkVisibility: () => true,
      getBoundingClientRect: () => ({ width: 200, height: 48, left: 0, top: 0, right: 200, bottom: 48 }),
    };
    if (tag === "a" && href !== undefined) element.href = href;
    return element;
  };
  const nodes = elements.map(make);
  document.querySelectorAll = (selector) => nodes.filter((node) => attrMatches(node, selector));
  // Computed styles, as properties and through getPropertyValue.
  const computed = {
    display: "block",
    visibility: "visible",
    opacity: "1",
    color: "rgb(255, 255, 255)",
    "-webkit-text-fill-color": "rgb(255, 255, 255)",
    "background-color": "rgb(17, 51, 34)",
    "background-image": "none",
    "background-clip": "border-box",
    "-webkit-background-clip": "border-box",
    filter: "none",
    "backdrop-filter": "none",
    "mix-blend-mode": "normal",
    "mask-image": "none",
    "-webkit-mask-image": "none",
    position: "static",
    "font-size": "16px",
    "font-weight": "400",
    "color-scheme": "normal",
    content: "none",
  };
  const context = {
    URL,
    Node: { ELEMENT_NODE: 1 },
    location: { href: base, origin: new URL(base).origin },
    document,
    getComputedStyle: () => ({ ...computed, backgroundColor: computed["background-color"], getPropertyValue: (name) => computed[name] ?? "" }),
  };
  context.window = context;
  return vm.createContext(context);
}

// What the runner receives: the page boundary serialises the return value,
// so the cross-realm arrays and objects come back as plain host values.
function evaluateInPage(script, context) {
  return JSON.parse(JSON.stringify(vm.runInContext(script, context)));
}

test("primary-CTA inspection script is self-contained: it evaluates in a fresh context with only browser globals", () => {
  const base = "https://campaign.example/lp/";
  const script = primaryCtaInspectionScript("https://campaign.example/checkout/");
  assert.equal(typeof script, "string");
  assert.match(script, /^\(function inspectPrimaryCtaScript\(/);
  assert.match(script, /function cartEntryHrefFor\(/);
  assert.match(script, /function contrastToolkit\(/);

  const context = pageContext({
    base,
    elements: [
      { tag: "button", attrs: { "data-next-action": "add-to-cart", "data-next-url": "/checkout/" }, text: "Buy now" },
      { tag: "a", attrs: { href: "../support/" }, text: "Help", href: "https://campaign.example/support/" },
      { tag: "button", attrs: { "data-next-href": "/checkout/", "data-next-url": "/checkout/" }, text: "Continue" },
    ],
  });
  const evidence = evaluateInPage(script, context);

  assert.equal(evidence.ok, true);
  assert.equal(evidence.reason, "ok");
  assert.equal(evidence.expected_url, "https://campaign.example/checkout/");
  assert.deepEqual(Object.keys(evidence).sort(), ["candidates", "expected_url", "ignored_attributes", "ok", "primary", "reason"]);
  assert.equal(evidence.candidates.length, 3);
  for (const candidate of evidence.candidates) {
    assert.deepEqual(Object.keys(candidate).sort(), ["contrast_ratio", "control_loading", "disabled", "elements", "height", "href", "ignored_attributes", "route_matches", "selector", "size_ok", "text", "text_rendered", "width"]);
    assert.ok(candidate.href === null || typeof candidate.href === "string", "href is a resolved URL or null");
  }
  const [sdkControl, anchor, undeclared] = evidence.candidates;
  assert.equal(sdkControl.href, "https://campaign.example/checkout/", "the SDK control routes by data-next-url against the origin");
  assert.equal(sdkControl.route_matches, true);
  assert.deepEqual(sdkControl.ignored_attributes, []);
  assert.equal(anchor.href, "https://campaign.example/support/");
  assert.equal(anchor.route_matches, false);
  assert.equal(undeclared.href, null, "an undeclared spelling is not a route");
  assert.deepEqual(undeclared.ignored_attributes, ["data-next-href", "data-next-url"], "seen, reported, not consulted");
  assert.deepEqual(evidence.ignored_attributes, ["data-next-href", "data-next-url"]);
  assert.equal(evidence.primary.selector, "button");
  assert.equal(sdkControl.elements.length, 1, "the route candidate's label is measured through the shared helper");
  assert.deepEqual(Object.keys(sdkControl.elements[0]).sort(), ["contrast_ratio_exact", "required_ratio", "selector_path", "size_class", "review_reason"].sort());
  assert.equal(anchor.elements, null, "a candidate off the route is not measured");
});

test("primary-CTA inspection script carries the page's declared routes: an upsell's href=\"#\" accept action is the route candidate", () => {
  const script = primaryCtaInspectionScript("https://campaign.example/receipt/", [{ selector: '[data-next-upsell-action="add"]', url: "https://campaign.example/receipt/" }]);
  const context = pageContext({
    base: "https://campaign.example/upsell/",
    elements: [
      { tag: "a", attrs: { href: "#", "data-next-upsell-action": "add" }, text: "Yes, add to my order", href: "https://campaign.example/upsell/#" },
      { tag: "a", attrs: { href: "#", "data-next-upsell-action": "skip" }, text: "No thanks", href: "https://campaign.example/upsell/#" },
    ],
  });
  const evidence = evaluateInPage(script, context);
  assert.equal(evidence.reason, "ok");
  const [accept, decline] = evidence.candidates;
  assert.deepEqual([accept.href, accept.route_matches], ["https://campaign.example/receipt/", true]);
  assert.deepEqual([decline.href, decline.route_matches], ["https://campaign.example/upsell/#", false]);
});

test("a page whose only route-shaped spelling is undeclared reads as a vocabulary gap in the verdict, not as a removed CTA", () => {
  const script = primaryCtaInspectionScript("https://campaign.example/checkout/");
  const context = pageContext({
    base: "https://campaign.example/lp/",
    elements: [{ tag: "button", attrs: { "data-next-href": "/checkout/" }, text: "Continue" }],
  });
  const evidence = evaluateInPage(script, context);
  assert.equal(evidence.ok, false);
  assert.equal(evidence.reason, "missing_route_cta");
  assert.deepEqual(evidence.ignored_attributes, ["data-next-href"]);
  assert.ok(UNDECLARED_ROUTE_ATTRIBUTES.includes("data-next-href"));

  const result = primaryCtaAssertionFromEvidence({ page_id: "landing", page_type: "landing" }, evidence);
  assert.equal(result.status, "fail");
  assert.equal(result.actual, "missing_route_cta (page carries route-shaped attributes the runner does not consult: data-next-href)");

  // A page with no such spelling keeps the bare reason.
  const bare = primaryCtaAssertionFromEvidence({ page_id: "landing", page_type: "landing" }, { ok: false, reason: "missing_route_cta", candidates: [], ignored_attributes: [] });
  assert.equal(bare.actual, "missing_route_cta");

  // A passing page spelled that way still names the spelling.
  const passing = primaryCtaAssertionFromEvidence({ page_id: "landing", page_type: "landing" }, {
    ok: true,
    reason: "ok",
    primary: { width: 180, height: 52, contrast_ratio: 12, readable: true, size_ok: true },
    candidates: [],
    ignored_attributes: ["data-next-checkout-action"],
  });
  assert.equal(passing.status, "pass");
  assert.equal(passing.actual, "CTA visible (180x52, contrast 12) (page carries route-shaped attributes the runner does not consult: data-next-checkout-action)");
});

test("the page-level ignored_attributes union covers visible CTA-shaped elements the candidate rows do not list", () => {
  const script = primaryCtaInspectionScript("https://campaign.example/checkout/");
  // An element with an undeclared spelling and neither text nor a route is
  // dropped from candidates[] (nothing to report about it as a CTA), and the
  // ninth-and-later candidates fall past the cap; both still count on the page.
  const filler = Array.from({ length: 8 }, (_, index) => ({ tag: "a", attrs: { href: `/other-${index}/` }, text: `Other ${index}`, href: `https://campaign.example/other-${index}/` }));
  const context = pageContext({
    base: "https://campaign.example/lp/",
    elements: [
      { tag: "div", attrs: { role: "button", "data-next-href": "/checkout/" }, text: "" },
      ...filler,
      { tag: "button", attrs: { "data-next-checkout-action": "go" }, text: "Continue" },
    ],
  });
  const evidence = evaluateInPage(script, context);
  assert.equal(evidence.reason, "missing_route_cta");
  assert.equal(evidence.candidates.length, 8, "candidate rows are capped");
  assert.ok(evidence.candidates.every((candidate) => candidate.ignored_attributes.length === 0), "no listed row carries the spellings");
  assert.deepEqual(evidence.ignored_attributes, ["data-next-checkout-action", "data-next-href"]);
});

// A fake page for the coupon apply-control chooser: the SDK apply control
// (count/visible/click outcome), one visible text control inside the form,
// and the input whose Enter is the last resort.
function couponPage({ explicit, applyText = null }) {
  const calls = [];
  const explicitLocator = {
    count: async () => (explicit ? 1 : 0),
    isVisible: async () => Boolean(explicit?.visible),
    click: async () => {
      calls.push("explicit.click");
      if (explicit?.clickFails) throw new Error("locator.click: Timeout 5000ms exceeded");
    },
  };
  const textControls = applyText ? [{
    innerText: async () => applyText,
    getAttribute: async () => null,
    scrollIntoViewIfNeeded: async () => {},
    click: async () => { calls.push("text.click"); },
  }] : [];
  const root = { locator: () => ({ count: async () => textControls.length, nth: (index) => textControls[index] }) };
  const page = { locator: (selector) => (selector === "form" ? root : { first: () => explicitLocator }) };
  const input = { press: async (key) => { calls.push(`input.press:${key}`); } };
  return { page, input, calls };
}

test("the SDK apply control is clicked only when visible and the click lands; otherwise the page's own fallbacks run", async () => {
  const visible = couponPage({ explicit: { visible: true }, applyText: "Apply" });
  assert.equal(await clickCouponApplyControl(visible.page, visible.input), "clicked explicit apply control");
  assert.deepEqual(visible.calls, ["explicit.click"]);

  // Rendered but hidden (a collapsed disclosure): not clicked, not claimed.
  const hidden = couponPage({ explicit: { visible: false }, applyText: "Apply" });
  assert.equal(await clickCouponApplyControl(hidden.page, hidden.input), "clicked visible apply control");
  assert.deepEqual(hidden.calls, ["text.click"]);

  // Visible but the click times out: fall through instead of reporting a click.
  const stuck = couponPage({ explicit: { visible: true, clickFails: true } });
  assert.equal(await clickCouponApplyControl(stuck.page, stuck.input), "pressed Enter in the coupon input");
  assert.deepEqual(stuck.calls, ["explicit.click", "input.press:Enter"]);

  // No SDK control at all: the fallbacks as before.
  const none = couponPage({ explicit: null });
  assert.equal(await clickCouponApplyControl(none.page, none.input), "pressed Enter in the coupon input");
  assert.deepEqual(none.calls, ["input.press:Enter"]);
});

test("the entry step is the first rung of the ladder", () => {
  assert.equal(TEST_ORDER_STEP_LADDER[0], CART_ENTRY_STEP);
  assert.equal(TEST_ORDER_STEP_LADDER[1], "opened_checkout");
});

test("entry resolves to the page that routes into checkout, preferring the selector page over a presell", () => {
  const presell = { page_id: "presell", page_type: "presell", order: 1, url: `${BASE}/presell/`, expected_next_url: `${BASE}/checkout/` };
  const select = { page_id: "select", page_type: "select", order: 2, url: `${BASE}/select/`, expected_next_url: `${BASE}/checkout/` };
  const entry = resolveCartEntryPage(topology([presell, select, checkout]), checkout);
  assert.deepEqual(entry, { page_id: "select", page_type: "select", url: `${BASE}/select/`, resolution: "routes_into_checkout" });
});

test("entry falls back to the entry-like page when nothing declares the checkout as its next page", () => {
  const landing = { page_id: "landing", page_type: "landing", order: 1, url: `${BASE}/`, expected_next_url: null };
  const entry = resolveCartEntryPage(topology([landing, checkout]), checkout);
  assert.equal(entry.page_id, "landing");
  assert.equal(entry.resolution, "entry_page_fallback");
});

test("a receipt or an offer page is never the cart entry, whatever the fallback order says", () => {
  const upsell = { page_id: "upsell-1", page_type: "upsell", order: 4, url: `${BASE}/upsell-1/` };
  const receipt = { page_id: "receipt", page_type: "receipt", order: 5, url: `${BASE}/receipt/` };
  assert.equal(resolveCartEntryPage(topology([checkout, upsell, receipt]), checkout), null);
  assert.equal(resolveCartEntryPage(topology([checkout]), checkout), null);
  assert.equal(resolveCartEntryPage([], checkout), null);
  assert.equal(resolveCartEntryPage(topology([checkout]), null), null);
});

test("a page after the checkout is not an entry even when typed like one", () => {
  const late = { page_id: "landing-2", page_type: "landing", order: 9, url: `${BASE}/landing-2/` };
  assert.equal(resolveCartEntryPage(topology([checkout, late]), checkout), null);
});

test("multi-funnel: the checkout's own funnel supplies the entry page", () => {
  const otherLanding = { page_id: "b-landing", page_type: "landing", order: 1, url: `${BASE}/b/`, expected_next_url: `${BASE}/b/checkout/` };
  const otherCheckout = { page_id: "b-checkout", page_type: "checkout", order: 2, url: `${BASE}/b/checkout/` };
  const landing = { page_id: "a-landing", page_type: "landing", order: 1, url: `${BASE}/a/`, expected_next_url: `${BASE}/checkout/` };
  const entry = resolveCartEntryPage([
    { funnel_id: "b", pages: [otherLanding, otherCheckout] },
    { funnel_id: "a", pages: [landing, checkout] },
  ], checkout);
  assert.equal(entry.page_id, "a-landing");
});

const visibleAction = { index: 0, kind: "add_to_cart", visible: true, text: "Claim", package_id: "1", quantity: 1, next_url: "/checkout/" };
const hiddenAction = { index: 1, kind: "add_to_cart", visible: false, text: "Hidden", package_id: "2", quantity: 1, next_url: "/checkout/" };
const link = { index: 0, kind: "checkout_link", visible: true, text: "Buy", package_id: "3", quantity: 1, next_url: "/checkout/?forcePackageId=3:1" };
const twoPack = { index: 2, kind: "add_to_cart", visible: true, text: "Two", package_id: "1", quantity: 2, next_url: "/checkout/" };

test("control choice prefers a visible SDK control, then a visible checkout link, then anything", () => {
  assert.equal(chooseCartEntryControl([hiddenAction, link, visibleAction]).control, visibleAction);
  assert.equal(chooseCartEntryControl([hiddenAction, link]).control, link);
  assert.equal(chooseCartEntryControl([hiddenAction]).control, hiddenAction);
  assert.match(chooseCartEntryControl([]).reason, /no add-to-cart control, forcePackageId checkout link, or bundle cards with a checkout button/);
});

// campaigns-os#804: a control the page marked data-qa-cart-entry, on a page
// whose own script writes the cart. It is the page's declaration, so it wins
// over every other kind; it carries no package, so --select-package is
// refused rather than satisfied by some other control.
const scriptControl = { index: 0, kind: "script_cart", visible: true, text: "Continue", package_id: null, quantity: null, next_url: "/checkout/" };

test("a data-qa-cart-entry control wins when no package is requested, and --select-package is refused on it", () => {
  assert.equal(chooseCartEntryControl([visibleAction, link, scriptControl]).control, scriptControl);
  const hiddenScript = { ...scriptControl, index: 1, visible: false };
  assert.equal(chooseCartEntryControl([hiddenScript, scriptControl]).control, scriptControl);
  const refused = chooseCartEntryControl([scriptControl], [{ packageId: "31", quantity: 1 }]);
  assert.equal(refused.control, null);
  assert.match(refused.reason, /--select-package 31: no cart-entry control on the entry page carries package 31/);
  assert.match(chooseCartEntryControl([]).reason, /no control marked data-qa-cart-entry/);
});

test("a hidden data-qa-cart-entry control never outranks a visible control, and --select-package goes to a control carrying the ref", () => {
  const hiddenScript = { ...scriptControl, visible: false };
  assert.equal(chooseCartEntryControl([hiddenScript, visibleAction]).control, visibleAction);
  assert.equal(chooseCartEntryControl([hiddenScript, checkoutButton]).control, checkoutButton);
  // Nothing visible of any kind: the hidden-only rule picks the declared marker.
  assert.equal(chooseCartEntryControl([hiddenAction, hiddenScript]).control, hiddenScript);
  assert.equal(chooseCartEntryControl([hiddenScript]).control, hiddenScript);
  // The marker carries no package; a control carrying the requested ref is used.
  assert.equal(chooseCartEntryControl([scriptControl, link], [{ packageId: "3", quantity: 1 }]).control, link);
  assert.match(chooseCartEntryControl([scriptControl, link], [{ packageId: "9", quantity: 1 }]).reason, /--select-package 9: no cart-entry control on the entry page carries package 9/);
});

// A select page (#641): bundle cards plus a checkout button. The button carries
// no package; --select-package names the bundle card the runner clicks first.
const checkoutButton = { kind: "checkout_button", index: 0, visible: true, text: "Checkout", package_id: null, bundle_package_ids: ["10", "11"], quantity: 1 };

test("a select page's checkout button is a cart-entry control, after any add-to-cart or forcePackageId control", () => {
  assert.equal(chooseCartEntryControl([checkoutButton]).control, checkoutButton);
  assert.equal(chooseCartEntryControl([checkoutButton, link]).control, link);
  const chosen = chooseCartEntryControl([checkoutButton], [{ packageId: "11", quantity: 1 }]);
  assert.equal(chosen.control, checkoutButton);
  assert.deepEqual(chosen.select_card, { packageId: "11", quantity: 1 });
  const miss = chooseCartEntryControl([checkoutButton], [{ packageId: "7", quantity: 1 }]);
  assert.equal(miss.control, null);
  assert.match(miss.reason, /--select-package 7: no bundle card on the entry page carries package 7 \(rendered: 10, 11\)/);
});

test("--select-package is strict on the entry page: the control must carry the ref", () => {
  const wanted = [{ packageId: "2", quantity: 1 }];
  assert.equal(chooseCartEntryControl([visibleAction, hiddenAction], wanted).control, hiddenAction);
  const miss = chooseCartEntryControl([visibleAction], [{ packageId: "7", quantity: 1 }]);
  assert.equal(miss.control, null);
  assert.match(miss.reason, /--select-package 7: no cart-entry control on the entry page carries package 7 \(rendered: 1\)/);
  const two = chooseCartEntryControl([visibleAction, hiddenAction], [{ packageId: "1" }, { packageId: "2" }]);
  assert.equal(two.control, null);
  assert.match(two.reason, /at most one package/);
});

test("an explicit --select-package quantity must match what the control adds; it is never downgraded", () => {
  const explicit = [{ packageId: "1", quantity: 2, quantityExplicit: true }];
  assert.equal(chooseCartEntryControl([visibleAction, twoPack], explicit).control, twoPack);
  const miss = chooseCartEntryControl([visibleAction], explicit);
  assert.equal(miss.control, null);
  assert.match(miss.reason, /--select-package 1:2: the entry-page control\(s\) for package 1 add quantity 1, not 2/);
  // A bare ref (no explicit quantity) still takes whatever the control adds.
  assert.equal(chooseCartEntryControl([twoPack], [{ packageId: "1", quantity: 1, quantityExplicit: false }]).control, twoPack);
});

// What an SDK 0.5 control sells: the lines it adds, or one card of its selector.
const line = (package_id, quantity = 1) => ({ package_id, quantity });
const adds = (...items) => ({ ...visibleAction, ...items[0], items });
const takes = (...cards) => ({ ...checkoutButton, bundle_package_ids: cards.flat().map((entry) => entry.package_id), bundle_items: cards });

test("--select-package reads every item a control adds, each at its own quantity", () => {
  const ask = (quantity, quantityExplicit = true) => [{ packageId: "1", quantity, quantityExplicit }];
  for (const kit of [adds(line("9"), line("1", 3)), { ...link, ...line("9"), items: [line("9"), line("1", 3)] }]) {
    assert.equal(chooseCartEntryControl([kit], ask(3)).control, kit);
    assert.equal(chooseCartEntryControl([kit], ask(1, false)).control, kit, "a bare ref takes the quantity the control adds");
    assert.match(chooseCartEntryControl([kit], ask(1)).reason, /--select-package 1:1: the entry-page control\(s\) for package 1 add quantity 3, not 1/);
    assert.match(chooseCartEntryControl([kit], [{ packageId: "7", quantity: 1 }]).reason, /carries package 7 \(rendered: 9, 1\)/);
  }
});

test("--select-package takes the control or selector that sells the package alone, then one that sells it with others", () => {
  const ask = (packageId, quantity) => [{ packageId, quantity: quantity || 1, quantityExplicit: Boolean(quantity) }];
  const [kitButton, single] = [adds(line("1"), line("9")), adds(line("1"))];
  const [kitCards, singleCards] = [takes([line("1"), line("9")], [line("1", 2), line("9")]), takes([line("1", 2)], [line("1")])];
  for (const [controls, wanted, expected] of [
    [[kitButton, single], ask("1"), single],
    [[kitButton, single], ask("9"), kitButton],
    [[kitButton, singleCards], ask("1", 1), singleCards],
    [[kitCards, singleCards], ask("1"), singleCards],
    [[kitCards, singleCards], ask("1", 2), singleCards],
    [[kitCards, singleCards], ask("9"), kitCards],
    [[single, singleCards], ask("1", 2), singleCards],
    [[takes([line("1", 2), line("9")]), kitCards], ask("1", 1), kitCards],
    [[kitButton, { ...single, visible: false }], ask("1"), kitButton],
    [[kitCards, { ...singleCards, visible: false }], ask("1"), kitCards],
    // Without a quantity: the one that sells a single unit, if there is one.
    [[twoPack, single], ask("1"), single],
    [[twoPack, singleCards], ask("1"), singleCards],
    [[twoPack, kitButton], ask("1"), twoPack],
    [[adds(line("1", 2), line("9")), kitButton], ask("1"), kitButton],
    [[takes([line("1", 2), line("9")], [line("1", 3), line("9")]), kitCards], ask("1"), kitCards],
  ]) {
    const { control, select_card: card } = chooseCartEntryControl(controls, wanted);
    assert.equal(control, expected);
    assert.equal(card, control.kind === "checkout_button" ? wanted[0] : undefined);
  }
});

test("a hidden control is used only when nothing visible fits, with and without --select-package", () => {
  const ask = (packageId, quantity) => [{ packageId, quantity: quantity || 1, quantityExplicit: Boolean(quantity) }];
  const cards = takes([line("2")], [line("9", 2)]);
  const hidden = (...items) => ({ ...adds(...items), visible: false });
  assert.equal(chooseCartEntryControl([hiddenAction, checkoutButton]).control, checkoutButton);
  assert.equal(chooseCartEntryControl([hiddenAction, { ...checkoutButton, visible: false }]).control, hiddenAction);
  for (const [controls, wanted, expected] of [
    [[hidden(line("2")), cards], ask("2"), cards],
    [[hidden(line("9"), line("2")), cards], ask("2"), cards],
    // Nothing sells it so: selectPackageCard refuses the card by name.
    [[hidden(line("2")), cards], ask("9", 3), cards],
  ]) {
    assert.deepEqual(chooseCartEntryControl(controls, wanted), { control: expected, select_card: wanted[0], reason: null });
  }
  // The visible card sells two units, not three; the hidden button may show.
  const unseen = hidden(line("9", 3));
  assert.deepEqual(chooseCartEntryControl([unseen, cards], ask("9", 3)), { control: unseen, reason: null });
  assert.equal(chooseCartEntryControl([unseen, { ...cards, visible: false }], ask("9", 3)).control, unseen);
});

test("--select-package is held to the packages a selector button's next page forces, and picks no card for them", () => {
  const forced = { ...checkoutButton, ...line("1", 2), items: [line("1", 2)], bundle_package_ids: ["9"], bundle_items: [[line("9")]] };
  const ask = (packageId, quantity) => chooseCartEntryControl([forced], [{ packageId, quantity, quantityExplicit: true }]);
  assert.deepEqual(ask("1", 2), { control: forced, reason: null });
  assert.match(ask("1", 3).reason, /--select-package 1:3: the entry-page control\(s\) for package 1 add quantity 2, not 3/);
  assert.match(ask("9", 1).reason, /carries package 9 \(rendered: 1\)/);
  assert.deepEqual(chooseCartEntryControl([forced]), { control: forced, reason: null });
});

test("the pre-submit guard trusts the SDK read first, the cart API second, and never guesses", () => {
  assert.deepEqual(assessCartBeforeSubmit({ readable: true, source: "window.next", count: 0, line_count: 0, package_ids: [] }), {
    empty: true, source: "window.next", count: 0, line_count: 0, package_ids: [],
  });
  assert.equal(assessCartBeforeSubmit({ readable: true, source: "window.next", count: 2, line_count: 1, package_ids: ["1"] }).empty, false);
  assert.deepEqual(assessCartBeforeSubmit({ readable: true, source: "window.next", count: 1, line_count: null, package_ids: [] }), {
    empty: false, source: "window.next", count: 1, line_count: null, package_ids: [],
  }, "without the debugger the unit count decides on its own");
  assert.deepEqual(assessCartBeforeSubmit({ readable: false }, { line_count: 0 }), {
    empty: true, source: "cart_api_response", count: null, line_count: 0, package_ids: [],
  });
  assert.equal(assessCartBeforeSubmit({ readable: false }, { line_count: 2 }).empty, false);
  const unknown = assessCartBeforeSubmit({ readable: false }, null);
  assert.equal(unknown.empty, false, "an unreadable cart is not proof of an empty one; the submit proceeds and the platform decides");
  assert.equal(unknown.unreadable, true);
});

test("the cart's packages are read from the SDK's own lines, and a list an older SDK leaves empty is not taken for an empty cart", () => {
  const unitsIn = (window) => JSON.stringify(vm.runInNewContext(`(${sdkCartUnitsScript()})()`, { window }));
  const current = (lines) => ({ next: { snapshot: () => ({ cart: { lines } }) } });
  const older = (cartLines, count) => ({ next: { getCartCount: () => count, getCartData: () => ({ cartLines }) } });
  assert.equal(unitsIn(current([{ package_id: 1, quantity: 2 }, { package_id: 1, quantity: 1, is_upsell: true }])), '{"1":3}');
  assert.equal(unitsIn(current([])), "{}");
  assert.equal(unitsIn(older([{ packageId: 46, quantity: 1 }], 1)), '{"46":1}');
  assert.equal(unitsIn(older([], 0)), "{}");
  assert.equal(unitsIn(older([], 2)), "null");
  const debug = { stores: { cart: { getState: () => ({ items: [{ packageId: 7, quantity: 2 }] }) } } };
  assert.equal(unitsIn({ ...older([], 2), nextDebug: debug }), '{"7":2}');
  assert.equal(unitsIn({ ...older([], 2), nextDebug: { stores: { cart: debug.stores.cart.getState() } } }), '{"7":2}');
  assert.equal(unitsIn({ ...current([]), nextDebug: debug }), "{}");
  assert.equal(unitsIn({}), "null");
});

test("a cart holds a card's pick when it has each of its packages at the card's quantity", () => {
  const card = [{ package_id: "1", quantity: 1 }, { package_id: "2", quantity: 1 }, { package_id: "1", quantity: 1 }];
  assert.equal(cartHoldsItems({ 1: 2, 2: 1, 9: 1 }, card), true);
  for (const units of [{ 1: 1, 2: 1 }, { 1: 3, 2: 1 }, { 1: 2 }, {}, null]) assert.equal(cartHoldsItems(units, card), false);
});

test("the guard's cart-API fallback reads only responses captured after the checkout was reached", async () => {
  // A page with no SDK global at all: readable: false, and the runner's
  // bounded SDK-ready wait times out rather than resolving.
  const page = {
    waitForFunction: async () => { throw new Error("timeout"); },
    evaluate: async () => ({ readable: false }),
  };
  const cartCreate = (lineCount) => ({ status: 201, url: "https://api.example/api/v1/carts/", body: { lines: Array.from({ length: lineCount }, () => ({})) } });
  const events = { requests: [], responses: [cartCreate(1), cartCreate(0)], failed: [] };
  const stale = await cartStateBeforeSubmit(page, { ...events, responses: [cartCreate(1)] }, { responseOffset: 1, budget: () => 10 });
  assert.equal(stale.unreadable, true, "the entry page's cart call is not evidence about the checkout's cart");
  const fresh = await cartStateBeforeSubmit(page, events, { responseOffset: 1, budget: () => 10 });
  assert.deepEqual({ empty: fresh.empty, source: fresh.source }, { empty: true, source: "cart_api_response" });
});

test("selection-surface summary names what was found", () => {
  assert.equal(summarizeSelectionSurface({ kinds: { bundle_selector: 1, cart_selector: 0, package_card: 3 } }), "1 bundle_selector, 3 package_card");
  assert.equal(summarizeSelectionSurface({ kinds: {} }), "none");
});

test("coded errors carry the code on the error and in the message", () => {
  const error = codedError(CART_ENTRY_CODES.CART_EMPTY_BEFORE_SUBMIT, "SDK cart holds 0 item(s)");
  assert.equal(error.code, "cart_empty_before_submit");
  assert.match(error.message, /^cart_empty_before_submit: SDK cart holds 0 item\(s\)$/);
  assert.equal(isCartEntryCode("cart_empty_before_submit"), true);
  assert.equal(isCartEntryCode("step_timeout"), false);
});

// --- Budget semantics (#316) for the new refusals ---------------------------

function guardedAttempt(code, steps) {
  return {
    ok: false,
    error: `${code}: refused`,
    failure_code: code,
    submit: { reserved: false },
    order: {
      path: "checkout",
      ok: false,
      ref_id: null,
      final_url: `${BASE}/checkout/`,
      verification: { verified: false, error: `${code}: refused` },
      evidence: { steps },
    },
    events: { requests: [], responses: [], failed: [], console: [], pageErrors: [] },
  };
}

const step = (name, status, error = null) => ({ step: name, status, started_at: "2026-09-11T00:00:00.000Z", duration_ms: 1, ...(error ? { error } : {}) });

test("an empty-cart refusal classifies as not_created: no submit was recorded", () => {
  const attempt = guardedAttempt(CART_ENTRY_CODES.CART_EMPTY_BEFORE_SUBMIT, [
    step("entered_via_landing", "ok"),
    step("opened_checkout", "ok"),
    step("order_submitted", "failed", "cart_empty_before_submit: refused"),
  ]);
  const classification = classifyTestOrderCreation(attempt);
  assert.equal(classification.creation, "not_created");
  assert.equal(classification.signals.submitted, false, "the order_submitted step STARTED, but the submit seam says it never reserved");
});

test("an entry refusal classifies as not_created", () => {
  const attempt = guardedAttempt(CART_ENTRY_CODES.ENTRY_UNRESOLVED, [step("entered_via_landing", "failed", "cart_entry_unresolved: refused")]);
  assert.equal(classifyTestOrderCreation(attempt).creation, "not_created");
});

test("a guard refusal consumes no reservation and keeps the bounded re-run", async () => {
  const attempts = [];
  const runSingleTestOrder = async (context, checkoutPage, plan, args, runId, options) => {
    // The real runner reserves immediately before the submit click; the guard
    // throws before that line is reached, so a scripted attempt never calls
    // reserve() — that is the property under test.
    attempts.push(plan);
    return guardedAttempt(CART_ENTRY_CODES.CART_EMPTY_BEFORE_SUBMIT, [step("order_submitted", "failed", "cart_empty_before_submit: refused")]);
  };
  const creationBudget = createOrderCreationBudget({ plans: ["checkout"], args: {} });
  const dispatched = await dispatchTestOrderPlans({
    context: {},
    plans: ["checkout"],
    checkoutPage: checkout,
    args: {},
    options: { runSingleTestOrder, creationBudget },
  });
  assert.equal(attempts.length, 2, "not_created earns exactly one re-run");
  assert.equal(creationBudget.reserved, 0, "no creation slot was spent");
  const assertion = dispatched.assertions.find((entry) => entry.id === "browser-test-order:checkout");
  assert.equal(assertion.status, "fail");
  assert.equal(assertion.evidence.order_creation.classification, "not_created");
  assert.equal(assertion.evidence.order_creation.submissions_reserved, 0);
  assert.equal(assertion.evidence.order_creation.action, "rerun");
  assert.match(assertion.actual, /cart_empty_before_submit/);
});

// ---------------------------------------------------------------------------
// Checkout loads per path. The selector probe is the checkout's first load;
// nothing else on the path may load the same URL again, because every load
// fires the SDK's page-view events into the capture the analytics leg reads.
// A fake page counts `goto` calls per URL and moves its `url()` the way a real
// page would; the SDK hand-off from the entry page is simulated by the click.

const { enterCartViaLanding, openCheckoutForPath, createSelectorProbeCache } = __qaBrowserTestHooks;
const landing = { page_id: "landing", page_type: "landing", order: 1, url: `${BASE}/`, expected_next_url: checkout.url, resolution: "routes_into_checkout" };
const LOAD_ARGS = Object.freeze({ "browser-timeout": 1000 });

// `evaluate` picks by script identity: the two page-side scripts the entry
// step runs come from the exported factories (fresh closures per call, so the
// fake keys on their source text) rather than sniffing the params shape. `waitForURL` rejects asynchronously
// like Playwright does, so the production catch is the one that fires.
function fakePage({ surface, controls = [], navigates = true }) {
  const loads = [];
  let current = "about:blank";
  const noop = async () => {};
  const locator = () => ({
    nth: () => ({
      scrollIntoViewIfNeeded: noop,
      click: async () => { if (navigates) current = checkout.url; },
    }),
  });
  const scripts = new Map([
    [String(checkoutSelectionSurfaceScript()), () => surface],
    [String(cartEntryControlsScript()), () => controls],
  ]);
  return {
    loads,
    loadsOf: (url) => loads.filter((entry) => entry === url).length,
    url: () => current,
    goto: async (url) => { loads.push(url); current = url; },
    waitForLoadState: noop,
    waitForTimeout: noop,
    waitForFunction: async () => true,
    waitForURL: (predicate) => new Promise((resolve, reject) => {
      setImmediate(() => (predicate(current) ? resolve() : reject(new Error("Timeout 1000ms exceeded."))));
    }),
    locator,
    evaluate: (script) => {
      const answer = scripts.get(String(script));
      return answer ? Promise.resolve(answer()) : Promise.reject(new Error(`unexpected page script: ${String(script).slice(0, 40)}`));
    },
  };
}

const budget = () => 5000;
const SELECTOR_SURFACE = { count: 1, kinds: { bundle_selector: 1 }, excluded: 0 };
const NO_SURFACE = { count: 0, kinds: {}, excluded: 0 };
const ADD_TO_CART = [{ kind: "add_to_cart", index: 0, text: "Claim", package_id: "1", visible: true, quantity: null }];

async function runEntryAndOpen(page, { entryPage = landing, selectorProbeCache = null } = {}) {
  const entry = await enterCartViaLanding({ page, checkoutPage: checkout, entryPage, selectedPackages: [], args: LOAD_ARGS, budget, selectorProbeCache });
  const opened = await openCheckoutForPath({ page, checkoutPage: checkout, entry, args: LOAD_ARGS });
  return { entry, opened };
}

test("a checkout that selects for itself is loaded exactly once per path: the probe's load is the one the ladder keeps", async () => {
  const page = fakePage({ surface: SELECTOR_SURFACE });
  const { entry, opened } = await runEntryAndOpen(page);
  assert.equal(typeof entry.skip, "string");
  assert.equal(entry.evidence.selection_surface_probe, "loaded");
  assert.equal(opened, "already on checkout from the selector probe; not re-opened");
  assert.equal(page.loadsOf(checkout.url), 1, "one checkout load for the whole path");
  assert.equal(page.url(), checkout.url);
});

test("a checkout without a selection surface is loaded once by the probe, then the path goes landing -> SDK arrival with no further checkout load", async () => {
  const page = fakePage({ surface: NO_SURFACE, controls: ADD_TO_CART });
  const { entry, opened } = await runEntryAndOpen(page);
  assert.equal(entry.entered, true);
  assert.equal(entry.evidence.selection_surface_probe, "loaded");
  assert.equal(opened, "arrived from the entry page via SDK navigation; not re-opened");
  assert.deepEqual(page.loads, [checkout.url, landing.url], "probe load, landing load, and the SDK's navigation is not a goto");
  assert.equal(page.url(), checkout.url);
});

test("a multi-path plan probes the checkout once per run: later paths reuse the answer and load the checkout only when they open it", async () => {
  const selectorProbeCache = createSelectorProbeCache();
  const first = fakePage({ surface: SELECTOR_SURFACE });
  const second = fakePage({ surface: { count: 99, kinds: { stale: 99 }, excluded: 0 } });
  const firstRun = await runEntryAndOpen(first, { selectorProbeCache });
  const secondRun = await runEntryAndOpen(second, { selectorProbeCache });
  assert.equal(firstRun.entry.evidence.selection_surface_probe, "loaded");
  assert.equal(secondRun.entry.evidence.selection_surface_probe, "reused");
  assert.deepEqual(secondRun.entry.evidence.checkout_selection_surface, SELECTOR_SURFACE, "the second path did not re-evaluate the page");
  assert.match(secondRun.entry.skip, /probe answer reused from an earlier path of this run/);
  assert.equal(secondRun.opened, null, "the second path opened the checkout itself, once");
  assert.equal(first.loadsOf(checkout.url), 1);
  assert.equal(second.loadsOf(checkout.url), 1);
});

test("a multi-path plan on a landing-entry family probes once; later paths go straight to the landing page", async () => {
  const selectorProbeCache = createSelectorProbeCache();
  const first = fakePage({ surface: NO_SURFACE, controls: ADD_TO_CART });
  const second = fakePage({ surface: NO_SURFACE, controls: ADD_TO_CART });
  await runEntryAndOpen(first, { selectorProbeCache });
  const secondRun = await runEntryAndOpen(second, { selectorProbeCache });
  assert.equal(secondRun.entry.entered, true);
  assert.equal(secondRun.entry.evidence.selection_surface_probe, "reused");
  assert.deepEqual(first.loads, [checkout.url, landing.url]);
  assert.deepEqual(second.loads, [landing.url], "no checkout load at all on the second path");
});

// campaigns-os#804, same page: a selector-less checkout that carries its own
// data-qa-cart-entry control is entered there. The probe's load is the only
// checkout load on the first path; a later path that reuses the probe answer
// opens the checkout once, for entry, and opened_checkout keeps it.
test("a same-page script-cart checkout is entered where it is loaded, once per path, and never re-opened", async () => {
  const MARKED = [{ kind: "script_cart", index: 0, text: "Use this size", package_id: null, visible: true, quantity: null }];
  const selectorProbeCache = createSelectorProbeCache();
  const first = fakePage({ surface: NO_SURFACE, controls: MARKED });
  const second = fakePage({ surface: NO_SURFACE, controls: MARKED });
  const firstRun = await runEntryAndOpen(first, { entryPage: null, selectorProbeCache });
  const secondRun = await runEntryAndOpen(second, { entryPage: null, selectorProbeCache });
  for (const run of [firstRun, secondRun]) {
    assert.equal(run.entry.entered, true);
    assert.equal(run.entry.same_page, true);
    assert.equal(run.entry.evidence.landing_resolution, "same_page");
    assert.equal(run.opened, "cart written on the checkout page itself; not re-opened");
  }
  assert.equal(secondRun.entry.evidence.selection_surface_probe, "reused");
  assert.deepEqual(first.loads, [checkout.url]);
  assert.deepEqual(second.loads, [checkout.url]);
});

test("a probe whose page-side read failed is tagged as failed, not read as an empty checkout, and is not remembered", async () => {
  const selectorProbeCache = createSelectorProbeCache();
  const broken = fakePage({ surface: NO_SURFACE, controls: ADD_TO_CART });
  const evaluate = broken.evaluate;
  broken.evaluate = (script) => (String(script) === String(checkoutSelectionSurfaceScript()) ? Promise.reject(new Error("Execution context was destroyed")) : evaluate(script));
  const brokenRun = await runEntryAndOpen(broken, { selectorProbeCache });
  assert.equal(brokenRun.entry.entered, true, "the path still proceeds to the entry page");
  assert.equal(brokenRun.entry.evidence.selection_surface_probe, "failed");
  assert.equal(brokenRun.entry.evidence.selection_surface_probe_error, "Execution context was destroyed");
  assert.equal(selectorProbeCache.get(checkout.url), null);
  const next = fakePage({ surface: SELECTOR_SURFACE });
  const nextRun = await runEntryAndOpen(next, { selectorProbeCache });
  assert.equal(nextRun.entry.evidence.selection_surface_probe, "loaded");
  assert.equal(next.loadsOf(checkout.url), 1);
});

test("a click that never reaches the checkout fails by name through the production navigation wait, not as a bare timeout", async () => {
  const page = fakePage({ surface: NO_SURFACE, controls: ADD_TO_CART, navigates: false });
  await assert.rejects(
    enterCartViaLanding({ page, checkoutPage: checkout, entryPage: landing, selectedPackages: [], args: LOAD_ARGS, budget, selectorProbeCache: null }),
    (error) => {
      assert.equal(error.code, CART_ENTRY_CODES.ENTRY_NO_NAVIGATION);
      assert.match(error.message, /^cart_entry_no_navigation: clicked "Claim" on the entry page but the page did not reach/);
      assert.match(error.message, /now at https:\/\/campaign\.example\/\)/);
      return true;
    },
  );
  assert.deepEqual(page.loads, [checkout.url, landing.url]);
});

test("the probe cache keys on the canonical checkout URL, so a trailing-slash or query spelling is the same checkout", async () => {
  const selectorProbeCache = createSelectorProbeCache();
  selectorProbeCache.set(`${BASE}/checkout`, SELECTOR_SURFACE);
  assert.deepEqual(selectorProbeCache.get(`${BASE}/checkout/`), SELECTOR_SURFACE);
  assert.deepEqual(selectorProbeCache.get(`${BASE}/checkout/?utm=x`), SELECTOR_SURFACE);
  assert.equal(selectorProbeCache.get(`${BASE}/other/`), null);
});

// F2.4-B17 (contract 2.4 Surfaces "QA verdict"): the primary-CTA script in
// a fresh vm page, beside the self-containment test above. The page is the
// in-memory DOM of src/readability-harness.test.mjs (only browser globals;
// computed styles as given). The label is white on #0080aa, 16px/400:
// 4.4986:1 unrounded, below 4.5.
//
// API assumptions: the runner sends primaryCtaInspectionScript's text (its
// value may be a promise); the assertion keeps its status, and the outcome's
// reason code is evidence.reason, the field that carries it at BASE_SHA.
test("F2.4-B17 QA CTA vm: white on #0080aa: browser-primary-cta status fail (low_contrast)", async () => {
  const { hexToSrgb, ratioOf, vmPage } = await import("./readability-harness.test.mjs");
  const ratio = ratioOf(hexToSrgb("#ffffff"), hexToSrgb("#0080aa"));
  assert.ok(ratio > 4.498 && ratio < 4.5, `setup: white on #0080aa is 4.4986:1 unrounded (${ratio})`);
  const page = vmPage({
    url: "https://campaign.example/lp/",
    body: [{ tag: "a", key: "cta", attrs: { href: "/checkout/" }, text: "Buy now", rect: { x: 16, y: 16, width: 200, height: 48 }, style: { display: "inline-block", color: "rgb(255, 255, 255)", backgroundColor: "rgb(0, 128, 170)", fontSize: "16px", fontWeight: "400" } }],
  });
  const style = page.window.getComputedStyle(page.byKey.cta);
  assert.deepEqual([style.color, style.backgroundColor], ["rgb(255, 255, 255)", "rgb(0, 128, 170)"], "setup: the page reports the label's colours");
  const evidence = JSON.parse(JSON.stringify(await page.run(primaryCtaInspectionScript("https://campaign.example/checkout/"))));
  const entry = primaryCtaAssertionFromEvidence({ page_id: "landing", page_type: "product", url: "https://campaign.example/lp/", expected_next_url: "https://campaign.example/checkout/" }, evidence);
  assert.equal(entry.id, "browser-primary-cta:landing", "setup: the browser-primary-cta assertion");
  assert.deepEqual({ status: entry.status, reason: entry.evidence?.reason }, { status: "fail", reason: "low_contrast" }, `browser-primary-cta status fail (low_contrast) (${entry.actual})`);
});

// An inspection the page could not complete is an incomplete observation:
// manual review at severity warn, never a pass and never a contrast failure.
// Only the three outcomes the page actually earned (no route CTA, a measured
// element below its requirement, no candidate at least 40x20) read fail.
test("a primary-CTA inspection the page rejects reads manual_review at severity warn", async () => {
  const { inspectPrimaryCta } = __qaBrowserTestHooks;
  const page = { page_id: "landing", page_type: "product", expected_next_url: "https://campaign.example/checkout/" };
  const rejecting = { evaluate: async () => { throw new Error("Execution context was destroyed"); } };
  const evidence = await inspectPrimaryCta(rejecting, page.expected_next_url);
  assert.equal(evidence.reason, "inspection_error", "setup: the runner's own rejection evidence");
  const entry = primaryCtaAssertionFromEvidence(page, evidence);
  assert.deepEqual([entry.status, entry.severity], ["manual_review", "warn"], entry.actual);

  for (const missing of [undefined, null, {}, { ok: false }]) {
    const unread = primaryCtaAssertionFromEvidence(page, missing);
    assert.deepEqual([unread.status, unread.severity], ["manual_review", "warn"], `no reason recorded (${JSON.stringify(missing)})`);
  }
  for (const reason of ["missing_route_cta", "low_contrast", "cta_too_small"]) {
    const failed = primaryCtaAssertionFromEvidence(page, { ok: false, reason, candidates: [], ignored_attributes: [] });
    assert.deepEqual([failed.status, failed.severity], ["fail", "warn"], reason);
  }
});

test("checkoutSelectionSurfaceScript counts SDK 0.5 data-next-selector unless deferred or inside cart.lines (#847)", async () => {
  const { vmPage } = await import("./readability-harness.test.mjs");
  const probe = checkoutSelectionSurfaceScript();

  const liveSelector = vmPage({
    url: "https://campaign.example/checkout/",
    body: [{ tag: "div", attrs: { "data-next-selector": "" }, children: [{ tag: "div", attrs: { "data-next-option": "", "data-next-items": "101x1" } }] }],
  });
  const liveResult = JSON.parse(JSON.stringify(await liveSelector.run(`(${probe})()`)));
  assert.equal(liveResult.count, 1);
  assert.equal(liveResult.kinds.selector, 1);

  const excludedSelector = vmPage({
    url: "https://campaign.example/checkout/",
    body: [
      { tag: "div", attrs: { "data-next-selector": "", "data-next-defer": "" }, children: [{ tag: "div", attrs: { "data-next-package-id": "102" } }] },
      { tag: "div", attrs: { "data-next-each": "cart.lines" }, children: [{ tag: "div", attrs: { "data-next-package-id": "101" } }] },
    ],
  });
  const excludedResult = JSON.parse(JSON.stringify(await excludedSelector.run(`(${probe})()`)));
  assert.equal(excludedResult.count, 0);
  assert.equal(excludedResult.excluded, 2);
});
