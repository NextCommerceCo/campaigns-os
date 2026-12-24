// Cart entry for the typed-card runner (campaigns-os#206, runner half).
//
// A checkout page renders its customer form whether or not the SDK cart holds
// anything, so a runner that opens the checkout URL directly cannot tell a
// "select here" checkout (Demeter, Apollo, Olympus: the bundle cards live on
// the checkout page) from a "cart was filled upstream" checkout (the
// shop-single-step family: the landing page adds to the cart and hands off).
// On the second shape the ladder used to run every fill step green and then sit
// in `order_submitted` for the full step budget, because the SDK never posts an
// order for an empty cart and the captured request log had nothing to say.
//
// This module holds the browser-free half of the fix: resolving which page the
// funnel enters the cart from, the DOM probes (as evaluate() bodies) that
// decide whether a checkout carries its own selection surface, the SDK cart
// read used by the pre-submit guard, and the named failure codes the ladder
// reports instead of a timeout. The design half of #206 — authoritative entry
// metadata on the spec — is deliberately NOT decided here: entry is still
// inferred from topology, and the inference is recorded on the ladder step so a
// reader can see which page the runner chose and why.

import { OFFER_PAGE_TYPES, RECEIPT_PAGE_TYPES, canonicalHttpUrl } from "./qa-test-order-topology.mjs";

// Ladder step recorded before `opened_checkout`.
export const CART_ENTRY_STEP = "entered_via_landing";

// Named failure codes. Each one is a pre-submit failure by construction: the
// runner authored the refusal before any reservation and before any click, so
// the creation classifier reads them as `not_created`.
export const CART_ENTRY_CODES = Object.freeze({
  // Checkout carries no selection surface, and no landing/entry page could be
  // resolved from the funnel topology to fill the cart from.
  ENTRY_UNRESOLVED: "cart_entry_unresolved",
  // The resolved entry page rendered no add-to-cart control (or none matching
  // the requested --select-package ref).
  ENTRY_CONTROL_MISSING: "cart_entry_control_missing",
  // The control was clicked but the page never reached the checkout URL.
  ENTRY_NO_NAVIGATION: "cart_entry_no_navigation",
  // A select page's bundle slot shows an empty variant control (size,
  // colour) with no in-stock option to choose, so its Next would refuse.
  // Fired before the checkout control is clicked (campaigns-os#667).
  ENTRY_VARIANT_UNFILLED: "cart_entry_variant_unfilled",
  // The SDK cart held zero items at submit time. Fired before the budget
  // reservation and before the submit click.
  CART_EMPTY_BEFORE_SUBMIT: "cart_empty_before_submit",
});

// The SDK's own activation selector for its add-to-cart feature, and nothing
// else: the SDK instantiates the feature on `data-next-action="add-to-cart"`
// only, so any other attribute spelling is a control the SDK never wires. A
// page carrying one of those must read as "no cart-entry control", not as an
// entry the runner can click, or the ladder claims an activation the SDK
// does not have.
export const CART_ENTRY_CONTROL_SELECTOR = '[data-next-action="add-to-cart"]';

// The SDK 0.5 spelling: an addItem action that opens its data-next-go page once
// the item is in the cart. Without data-next-go it adds something and stays on
// the page, so it is no way into the checkout.
const SDK_05_ENTRY_ACTION = '[data-next-action="addItem"][data-next-go]:not([data-next-go=""])';

// The controls that add a package of their own and move on, in both spellings.
// An addItem that names a selector adds that selector's pick, so it is read
// with the selector's options (CART_ENTRY_CHECKOUT_BUTTON_SELECTOR).
export const CART_ENTRY_ADD_SELECTOR = `${CART_ENTRY_CONTROL_SELECTOR}, ${SDK_05_ENTRY_ACTION}:not([data-next-selector-id])`;

// The attribute an SDK cart-entry control (one matching
// CART_ENTRY_CONTROL_SELECTOR) navigates by: the SDK adds the package and then
// goes to `data-next-url` itself, so such a control carries no href. Only SDK
// controls get this reading — on any other element `data-next-url` has no
// navigation semantics and the href-shaped attributes stay authoritative
// (campaigns-os#321: the primary-CTA recogniser used to read href-shaped
// attributes only, so the SDK's own button on a landing page counted as "no
// CTA to the next route" while a plain cart-bypassing <a href> passed). The
// ladder's entry step and the primary-CTA assertion share this one rule.
export const CART_ENTRY_ROUTE_ATTRIBUTE = "data-next-url";

// The route a candidate CTA leads to, as one pure rule shared by the
// primary-CTA recogniser (which runs it inside the page) and the unit tests
// (which run it against element-shaped objects). Self-contained on purpose:
// the browser half serialises this function's source into the page, so it
// may reference nothing outside its own body.
//
// An SDK cart-entry control (one matching `cartEntrySelector`) navigates by
// `cartEntryRouteAttribute` and nothing else: the SDK's click handler calls
// preventDefault() unconditionally, so its href never navigates, and it
// resolves the attribute against the origin (campaign-cart url-utils), not the
// document base. Without the attribute such a control adds to the cart and
// stays put — no route. A control matching one of `declaredRoutes` (each
// `{ selector, url }`, a route the page declares rather than one the control
// carries: the SDK checkout form's submit button and an upsell's accept /
// decline actions) goes to that url and nothing else, because the SDK
// handles the submission or the click itself, so an href="#" or the form's
// action never navigates. An SDK 0.5 addItem goes to its `data-next-go`, read
// against the page's own address, and without one it stays put like the older
// control. Anywhere else the SDK attribute has no navigation
// semantics: an HTML anchor's own resolved href (native, so a <base href> is
// honoured), then an href attribute, then `data-href`, then a wrapping form's
// action — for that form's submit button only, and never inside a form
// matching `checkoutFormSelector`: the SDK checkout form, which the SDK
// submits itself, or, on a checkout or upsell / downsell page, every form,
// since there the only form-borne route is the one in `declaredRoutes`. Only
// spellings with real navigation semantics count — an attribute the SDK does
// not declare is not a route.
export function cartEntryHrefFor(element, { cartEntrySelector, cartEntryRouteAttribute, declaredRoutes = [], checkoutFormSelector = null, origin, baseHref }) {
  if (!element || typeof element.getAttribute !== "function") return null;
  if (typeof element.matches === "function" && element.matches(cartEntrySelector)) {
    const sdkRoute = String(element.getAttribute(cartEntryRouteAttribute) || "").trim();
    if (!sdkRoute) return null;
    try {
      return new URL(sdkRoute, origin).href;
    } catch {
      // An unparseable route attribute is no route either; do not leak the
      // raw value into evidence as if it were one.
      return null;
    }
  }
  const declared = typeof element.matches === "function"
    ? (declaredRoutes || []).find((route) => route?.selector && element.matches(route.selector))
    : null;
  if (declared) {
    try {
      return new URL(declared.url, baseHref).href;
    } catch {
      return null;
    }
  }
  if (element.getAttribute("data-next-action") === "addItem") {
    const go = String(element.getAttribute("data-next-go") || "").trim();
    try {
      return go ? new URL(go, baseHref).href : null;
    } catch {
      return null;
    }
  }
  // An HTML anchor resolves its own href (an SVG <a> exposes an object, not a
  // string, and falls through to the attribute reading).
  const tag = String(element.tagName || "").toUpperCase();
  if (tag === "A" && typeof element.href === "string" && element.href) return element.href;
  // The reflected type, so a <button> with no type attribute submits too.
  const submits = (tag === "BUTTON" || tag === "INPUT") && String(element.type || "").toLowerCase() === "submit";
  const insideRoutelessForm = Boolean(checkoutFormSelector) && typeof element.closest === "function" && Boolean(element.closest(checkoutFormSelector));
  const attr = element.getAttribute("href")
    || element.getAttribute("data-href")
    || (submits && !insideRoutelessForm && typeof element.closest === "function" ? element.closest("form")?.getAttribute("action") : null);
  if (!attr) return null;
  try {
    return new URL(attr, baseHref).href;
  } catch {
    // Same rule as the SDK branch: an unparseable attribute is not a route,
    // and evidence `href` fields stay parseable URLs or null.
    return null;
  }
}

// A select page (campaigns-os#641) has no add-to-cart control: its swap-mode
// bundle selector writes the cart when a card is chosen, the SDK persists the
// cart between pages, and a checkout button or link moves on. The runner
// treats "bundle cards plus one of these" as a cart-entry control: the SDK's
// checkout action, a plain link into the next page, or an SDK 0.5 addItem that
// names the selector. Matched by this one selector so the chosen control
// replays with nth().
export const CART_ENTRY_CHECKOUT_BUTTON_SELECTOR = `[data-next-action="checkout"], a[href], ${SDK_05_ENTRY_ACTION}[data-next-selector-id]`;

// The bundle cards a select page renders, outside the cart summary, or the
// options of an SDK 0.5 selector. An option outside a selector is an order
// bump, not a pick.
export const CART_ENTRY_BUNDLE_CARD_SELECTOR = "[data-next-bundle-card], [data-next-selector] [data-next-option]";

// A page that writes the cart with its own script (`next.swapCart`: a
// configurator whose package depends on the options chosen, a computed
// surcharge quantity, line properties) and then moves on by a plain link or
// its own navigation has no SDK control the runner can recognise
// (campaigns-os#804). It marks that control with this attribute. The SDK
// reads no `data-qa-*` attribute, so the marker attaches no SDK handler and
// leaves the SDK's query-parameter transfer on the link alone. The runner
// clicks it, the page writes the cart and navigates, and the cart is
// whatever the page wrote: read on arrival, guarded at submit, and
// reconciled against the order from the checkout display, as on every
// other shape.
export const CART_ENTRY_SCRIPT_CONTROL_SELECTOR = "[data-qa-cart-entry]";

// Route-shaped spellings the runner used to consult and no longer does,
// because the SDK never declares them. They are not routes, but a page that
// carries one is reported so an operator can tell "the runner narrowed its
// vocabulary" from "the CTA was removed" when a missing-route verdict flips.
export const UNDECLARED_ROUTE_ATTRIBUTES = Object.freeze(["data-next-href", "data-next-checkout-action"]);

// Page types that, when they route into checkout, are preferred as the cart
// entry. `select` is a real page type since #228; `product` is what the
// shop-single-step landing declares; the rest are the entry-like types
// `deriveEntryUrls` already recognises.
// Pages that can only follow the checkout: the checkout itself plus the
// topology module's own offer and receipt sets, so the two never drift. A
// checkout_step is never a cart entry either: it is a form page of the
// checkout path itself (campaigns-os#641).
const POST_CHECKOUT_PAGE_TYPES = new Set(["checkout", "checkout_step", ...OFFER_PAGE_TYPES, ...RECEIPT_PAGE_TYPES]);
const PREFERRED_ENTRY_PAGE_TYPES = ["select", "landing", "product", "presell", "entry", "lander", "advertorial", "listicle", "review", "opt-in", "optin"];

export function codedError(code, message) {
  const error = new Error(`${code}: ${message}`);
  error.code = code;
  return error;
}

export function isCartEntryCode(code) {
  return Object.values(CART_ENTRY_CODES).includes(code);
}

function pageTypeOf(page) {
  return String(page?.page_type || "").toLowerCase().trim();
}

function sameUrl(left, right) {
  const a = canonicalHttpUrl(left);
  const b = canonicalHttpUrl(right);
  return Boolean(a && b && a === b);
}

// Which page fills the cart before checkout. Resolution order:
//   1. a page (other than checkout) whose `expected_next_url` is the checkout,
//      preferring the entry-like page types above, then the lowest `order`;
//   2. the topology's first entry-like page, else its first page — the same
//      choice `deriveEntryUrls` makes for `entry_urls[0]` — restricted to
//      pages that sit BEFORE the checkout. A receipt or an offer page can
//      never be the cart entry, whatever the fallback order says.
// Returns null when nothing resolves; the caller turns that into a named
// failure only when the checkout also carries no selection surface.
export function resolveCartEntryPage(topologies = [], checkoutPage = null) {
  if (!checkoutPage?.url) return null;
  const list = Array.isArray(topologies) ? topologies : [];
  const owning = list.find((topology) => (topology?.pages || []).some((page) => page === checkoutPage || sameUrl(page?.url, checkoutPage.url)))
    || list[0]
    || null;
  const checkoutOrder = Number(checkoutPage.order);
  const pages = (owning?.pages || []).filter((page) => (
    page?.url
    && !sameUrl(page.url, checkoutPage.url)
    && !POST_CHECKOUT_PAGE_TYPES.has(pageTypeOf(page))
    && (!Number.isFinite(checkoutOrder) || !Number.isFinite(Number(page.order)) || Number(page.order) < checkoutOrder)
  ));
  if (!pages.length) return null;

  const rank = (page) => {
    const index = PREFERRED_ENTRY_PAGE_TYPES.indexOf(pageTypeOf(page));
    return index === -1 ? PREFERRED_ENTRY_PAGE_TYPES.length : index;
  };
  const byPreference = (left, right) => rank(left) - rank(right) || (Number(left.order) || 0) - (Number(right.order) || 0);

  const routesIntoCheckout = pages.filter((page) => sameUrl(page.expected_next_url, checkoutPage.url)).sort(byPreference);
  if (routesIntoCheckout.length) return describe(routesIntoCheckout[0], "routes_into_checkout");

  const entryLike = pages.filter((page) => PREFERRED_ENTRY_PAGE_TYPES.includes(pageTypeOf(page))).sort(byPreference);
  if (entryLike.length) return describe(entryLike[0], "entry_page_fallback");
  return describe(pages[0], "first_page_fallback");
}

function describe(page, resolution) {
  return {
    page_id: page.page_id || null,
    page_type: page.page_type || null,
    url: page.url,
    resolution,
  };
}

// evaluate() body: does this checkout carry a main-cart selection surface?
// Counted: bundle/cart selectors and package cards. Not counted: anything
// inside the rendered cart summary (it displays `cart.*`, it does not select),
// order-bump toggles (an add-on is not the main cart), upsell-context
// selectors, and <template> content the SDK has not rendered.
export function checkoutSelectionSurfaceScript() {
  return () => {
    const EXCLUDED_ANCESTORS = '[data-next-selector][data-next-defer], [data-next-cart-summary], [data-next-each="cart.lines"], [data-next-toggle-card], [data-next-package-toggle], [data-next-bump], [data-next-upsell-context], [data-next-upsell], template';
    const candidates = Array.from(document.querySelectorAll("[data-next-bundle-selector], [data-next-cart-selector], [data-next-package-id], [data-next-selector]:not([data-next-defer])"));
    const counted = candidates.filter((element) => !element.closest(EXCLUDED_ANCESTORS));
    const selector05 = counted.filter((element) => element.hasAttribute("data-next-selector")).length;
    const kinds = {
      bundle_selector: counted.filter((element) => element.hasAttribute("data-next-bundle-selector")).length,
      cart_selector: counted.filter((element) => element.hasAttribute("data-next-cart-selector")).length,
      package_card: counted.filter((element) => element.hasAttribute("data-next-package-id")).length,
      ...(selector05 ? { selector: selector05 } : {}),
    };
    return { count: counted.length, kinds, excluded: candidates.length - counted.length };
  };
}

export function summarizeSelectionSurface(surface) {
  const kinds = surface?.kinds || {};
  const parts = Object.entries(kinds).filter(([, count]) => count > 0).map(([kind, count]) => `${count} ${kind}`);
  return parts.length ? parts.join(", ") : "none";
}

// evaluate() body: the cart-entry controls the entry page renders. Four kinds:
//   add_to_cart     the SDK action controls (CART_ENTRY_ADD_SELECTOR); the SDK
//                   adds the package and navigates via data-next-url, or
//                   data-next-go in SDK 0.5 markup;
//   checkout_link   a plain link into the checkout URL carrying
//                   `?forcePackageId=`, which the SDK reads on the checkout
//                   page to pre-load the cart. This is what the certified
//                   shop-single-step landing renders today;
//   checkout_button on a page with bundle cards only: the SDK checkout action
//                   or a plain link into the checkout URL. The selected card
//                   is the cart; `bundle_package_ids` lists what the cards
//                   carry so --select-package can name one (campaigns-os#641).
//                   The options of an SDK 0.5 selector are such cards, except
//                   that a data-next-defer selector's pick reaches the cart
//                   only through an addItem button that names it;
//   script_cart     a control marked CART_ENTRY_SCRIPT_CONTROL_SELECTOR on a
//                   page whose own script writes the cart before it navigates
//                   (campaigns-os#804). It carries no package: the page decides
//                   the cart, so --select-package cannot name one.
// Each control reports its visibility, text, and the packages it leaves in the
// cart (the ones its next page forces, else its own attributes or nearest
// card), so the caller can prefer a visible SDK control and honour
// --select-package in one round trip.
export function cartEntryControlsScript() {
  return ({ selector, checkoutUrl, checkoutButtonSelector = null, bundleCardSelector = null, scriptControlSelector = null }) => {
    const clean = (value) => String(value || "").replace(/\s+/g, " ").trim();
    // An inline link around a floated or absolute picture has no box of its own.
    const isVisible = (element) => {
      const shown = (node) => getComputedStyle(node).visibility === "visible";
      const nodes = getComputedStyle(element).display === "inline" ? [element, ...element.querySelectorAll("*")] : [element];
      return shown(element) && nodes.some((node) => {
        const box = node.getBoundingClientRect();
        return box.width > 0 && box.height > 0 && shown(node);
      });
    };
    const canonical = (value, base = document.baseURI) => {
      try {
        const url = new URL(value, base);
        url.search = "";
        url.hash = "";
        url.pathname = url.pathname.replace(/\/index\.html$/i, "/").replace(/\/+$/, "") || "/";
        return url.toString();
      } catch {
        return null;
      }
    };
    const label = (element) => clean(element.textContent).slice(0, 80) || clean(element.getAttribute("aria-label")) || clean(element.getAttribute("value")) || null;
    const readPackageId = (element) => {
      const own = element.getAttribute("data-next-package-id");
      if (own && own.trim()) return own.trim();
      const card = element.closest("[data-next-package-id]");
      return card ? clean(card.getAttribute("data-next-package-id")) || null : null;
    };
    const readQuantity = (value) => {
      const parsed = Number.parseInt(String(value || "").trim(), 10);
      return Number.isFinite(parsed) && parsed > 0 ? parsed : 1;
    };
    // SDK 0.5 lines: data-next-items="1x3, 9" is package 1 three times and
    // package 9 once. On a button they win over its package id.
    const readItems = (element) => String(element.getAttribute("data-next-items") || "").split(",").flatMap((part) => {
      const match = /^\s*(\d+)\s*(?:x\s*(\d+))?\s*$/i.exec(part);
      return match ? [{ package_id: String(Number(match[1])), quantity: readQuantity(match[2]) }] : [];
    });
    // The packages a next page's forcePackageId names. The SDK empties the cart
    // for them, so they replace whatever the control itself adds.
    const forcedItems = (href) => {
      try {
        return (new URL(href, document.baseURI).searchParams.get("forcePackageId") || "").split(",").flatMap((part) => {
          const [ref, qty] = part.split(":");
          return clean(ref) ? [{ package_id: clean(ref), quantity: readQuantity(qty) }] : [];
        });
      } catch {
        return [];
      }
    };
    const checkout = canonical(checkoutUrl);
    // Whether a click opens no checkout: an addItem button can open another
    // page, such as a cart page (the SDK reads data-next-go against the page's
    // own address), and the SDK stops the click on a link that is any other
    // action.
    const elsewhere = (element) => {
      const action = element.getAttribute("data-next-action");
      return action === "addItem"
        ? canonical(element.getAttribute("data-next-go"), location.href) !== checkout
        : Boolean(action) && action !== "checkout" && action !== "add-to-cart";
    };
    // `index` is the control's position among the elements its own locator
    // matches (the SDK-control selector, or every `a[href]`), so the caller
    // can replay it with nth() instead of rebuilding a selector from the
    // attribute value.
    const actions = Array.from(document.querySelectorAll(selector)).map((element, index) => {
      const isAddItem = element.getAttribute("data-next-action") === "addItem";
      const nextUrl = clean(element.getAttribute(isAddItem ? "data-next-go" : "data-next-url")) || null;
      const forced = forcedItems(nextUrl);
      const items = forced.length ? forced : readItems(element);
      const [line] = items;
      return {
        kind: "add_to_cart",
        index,
        visible: isVisible(element),
        text: label(element),
        package_id: line?.package_id || readPackageId(element),
        quantity: line?.quantity || readQuantity(element.getAttribute("data-next-quantity")),
        next_url: nextUrl,
        tag: element.tagName.toLowerCase(),
        ...(items.length ? { items } : {}),
        ...(elsewhere(element) ? { elsewhere: true } : {}),
      };
    });
    const links = checkout
      ? Array.from(document.querySelectorAll("a[href]")).flatMap((element, index) => {
        // The SDK adds an item instead of following such a link.
        if (["add-to-cart", "addItem"].includes(element.getAttribute("data-next-action"))) return [];
        const href = element.getAttribute("href");
        const items = canonical(href) === checkout ? forcedItems(href) : [];
        if (!items.length) return [];
        return [{
          kind: "checkout_link",
          index,
          visible: isVisible(element),
          text: label(element),
          package_id: items[0].package_id,
          quantity: items[0].quantity,
          next_url: href,
          tag: "a",
          items,
          ...(elsewhere(element) ? { elsewhere: true } : {}),
        }];
      })
      : [];
    const cards = Array.from(document.querySelectorAll(bundleCardSelector || "[data-next-bundle-card]"))
      .filter((card) => !card.closest("[data-next-cart-summary], [data-next-upsell-context], [data-next-upsell], template"));
    // What an older card lists in data-next-bundle-items, else the package it
    // names.
    const olderCardItems = (card) => {
      try {
        return JSON.parse(card.getAttribute("data-next-bundle-items"))
          .map((entry) => ({ package_id: String(entry?.packageId ?? entry?.package_id ?? ""), quantity: Number(entry?.quantity ?? 1) }))
          .filter((line) => line.package_id && line.quantity > 0);
      } catch {
        const holder = card.hasAttribute("data-next-package-id") ? card : card.querySelector("[data-next-package-id]");
        const named = clean(holder?.getAttribute("data-next-package-id"));
        return named ? [{ package_id: named, quantity: 1 }] : [];
      }
    };
    // What a card sells: its items, each as often as its data-next-quantity
    // says, within its data-next-min-quantity and data-next-max-quantity.
    const cardItems = (card) => {
      const [times, min, max] = ["quantity", "min-quantity", "max-quantity"].map((name) => Number(card.getAttribute(`data-next-${name}`)));
      const units = Math.min(Math.max(Math.round(times || 1), min || 1), max || 999);
      const lines = card.hasAttribute("data-next-option") ? readItems(card) : olderCardItems(card);
      return lines.map((line) => ({ ...line, quantity: line.quantity * units }));
    };
    const packageIdsOf = (list) => [...new Set(list.flatMap((card) => {
      const own = clean(card.getAttribute("data-next-package-id"));
      const nested = Array.from(card.querySelectorAll("[data-next-package-id]")).map((node) => clean(node.getAttribute("data-next-package-id")));
      return [own, ...nested, ...cardItems(card).map((line) => line.package_id)].filter(Boolean);
    }))];
    // A hidden card is no offer, nor is an older one whose pick waits for an
    // add-to-cart button of its own.
    const isOffer = (card) => isVisible(card) && (card.hasAttribute("data-next-option") || !card.closest('[data-next-selection-mode="select"]'));
    // The cards whose pick a button takes to the checkout: for an addItem, the
    // options of the selector it names; for anything else, the cards whose pick
    // is already in the cart, which a data-next-defer selector's is not.
    const cardsFor = (selectorId) => cards.filter((card) => {
      const owner = card.closest("[data-next-selector]");
      return selectorId === null
        ? !owner?.hasAttribute("data-next-defer")
        : owner && (owner.getAttribute("data-next-selector") || "default") === selectorId;
    });
    const buttons = cards.length && checkoutButtonSelector
      ? Array.from(document.querySelectorAll(checkoutButtonSelector)).flatMap((element, index) => {
        const action = element.getAttribute("data-next-action");
        // The SDK adds an item instead of following such a link.
        if (action === "add-to-cart") return [];
        const isAction = action === "checkout" || action === "addItem";
        const selectorId = action === "addItem" ? element.getAttribute("data-next-selector-id") || "" : null;
        const taken = cardsFor(selectorId);
        if (!taken.length) return [];
        const nextUrl = action === "addItem"
          ? element.getAttribute("data-next-go")
          : (isAction && element.getAttribute("data-next-url")) || element.getAttribute("href");
        const forced = forcedItems(nextUrl);
        if (action === "addItem" && !nextUrl) return [];
        if (!isAction && (!checkout || canonical(nextUrl) !== checkout || forced.length)) return [];
        return [{
          kind: "checkout_button",
          index,
          visible: isVisible(element),
          text: label(element),
          package_id: forced[0]?.package_id || null,
          quantity: forced[0]?.quantity || 1,
          // What its next page forces is what it sells, whatever card is picked.
          ...(forced.length ? { items: forced } : {}),
          selector_id: selectorId,
          bundle_package_ids: packageIdsOf(taken),
          bundle_items: taken.filter(isOffer).map(cardItems),
          next_url: nextUrl,
          tag: element.tagName.toLowerCase(),
          ...(elsewhere(element) ? { elsewhere: true } : {}),
        }];
      })
      : [];
    const scripted = scriptControlSelector
      ? Array.from(document.querySelectorAll(scriptControlSelector)).map((element, index) => ({
        kind: "script_cart",
        index,
        visible: isVisible(element),
        text: label(element),
        package_id: null,
        quantity: null,
        next_url: element.getAttribute("href"),
        tag: element.tagName.toLowerCase(),
      }))
      : [];
    // A control that opens no checkout is left out while a visible one does.
    const controls = [...actions, ...links, ...buttons, ...scripted];
    const onward = controls.filter((control) => !control.elsewhere);
    return onward.some((control) => control.visible) ? onward : controls;
  };
}

// Pick the control to click. A requested --select-package ref must match a
// package the control sells (strict, like selectPackageCard), and one that
// sells it alone goes before one that sells it with others; otherwise a visible
// control the page marked data-qa-cart-entry wins (the page declared it),
// then the first visible SDK control, then the first visible checkout link,
// and a hidden control is only used when nothing visible fits. A marked control
// carries no package, so with --select-package only the other kinds can
// satisfy the ref.
export function chooseCartEntryControl(controls = [], requested = []) {
  const list = Array.isArray(controls) ? controls : [];
  const scripted = list.filter((control) => control.kind === "script_cart");
  if (!scripted.length) return chooseUnmarkedControl(list, requested);
  const wanted = Array.isArray(requested) ? requested.filter((item) => item?.packageId) : [];
  const visibleScripted = scripted.find((control) => control.visible);
  if (visibleScripted && !wanted.length) return { control: visibleScripted, reason: null };
  const others = list.filter((control) => control.kind !== "script_cart");
  if (others.length) {
    const choice = chooseUnmarkedControl(others, requested);
    // Every other kind is hidden: the hidden-only rule then applies across
    // kinds, and the marked control the page declared is the one used.
    if (choice.control && !choice.control.visible && !wanted.length) return { control: scripted[0], reason: null };
    if (choice.control || wanted.length) return choice;
  }
  if (wanted.length) {
    return {
      control: null,
      reason: `--select-package ${wanted[0].packageId}: no cart-entry control on the entry page carries package ${wanted[0].packageId} (the data-qa-cart-entry control's page writes its own cart and carries no package)`,
    };
  }
  return { control: scripted[0], reason: null };
}

function chooseUnmarkedControl(controls = [], requested = []) {
  const list = Array.isArray(controls) ? controls : [];
  if (!list.length) return { control: null, reason: "no add-to-cart control, forcePackageId checkout link, or bundle cards with a checkout button rendered on the entry page, and no control marked data-qa-cart-entry" };
  const wanted = Array.isArray(requested) ? requested.filter((item) => item?.packageId) : [];
  if (wanted.length > 1) {
    return {
      control: null,
      reason: `--select-package requested ${wanted.length} refs, but a landing-page entry can select at most one package before the SDK navigates to checkout`,
    };
  }
  const byKind = (kind) => list.filter((control) => control.kind === kind);
  const buttons = byKind("checkout_button");
  const offers = [...byKind("add_to_cart"), ...byKind("checkout_link"), ...buttons];
  const visible = (pool) => pool.find((control) => control.visible);
  if (!wanted.length) return { control: visible(offers) || offers[0], reason: null };
  const { packageId, quantity = 1, quantityExplicit } = wanted[0];
  // What a control sells: the lines it adds, or for a select page's checkout
  // button, unless its next page forces packages, those of each card it takes.
  const cardButtons = buttons.filter((control) => !control.items);
  const takesCard = (control) => cardButtons.includes(control);
  const linesOf = (control) => control.items || [control];
  const soldBy = (control) => (takesCard(control) ? control.bundle_items || [] : [linesOf(control)]);
  const isAsked = (line) => String(line.package_id) === String(packageId);
  const isExact = (line) => isAsked(line) && Number(line.quantity ?? 1) === Number(quantity);
  // An explicit quantity is a claim about what the click adds, so it is never
  // downgraded. A bare ref is one unit where one is sold, else whatever a
  // control adds, but only a card of one, as selectPackageCard does.
  const fits = (control) => (line) => isExact(line) || (isAsked(line) && !takesCard(control) && !quantityExplicit);
  const selling = offers.filter((control) => soldBy(control).some((lines) => lines.some(fits(control))));
  const aloneAs = (match) => selling.filter((control) => soldBy(control).some((lines) => lines.length === 1 && match(control)(lines[0])));
  const exactAmongOthers = selling.filter((control) => soldBy(control).some((lines) => lines.some(isExact)));
  // Last, a card that is no offer or sells another quantity: selectPackageCard
  // takes or refuses it by name.
  const withCard = cardButtons.filter((control) => (control.bundle_package_ids || []).map(String).includes(String(packageId)));
  const ranked = [aloneAs(() => isExact), aloneAs(fits), exactAmongOthers, selling];
  const control = ranked.map(visible).find(Boolean) || ranked.flat()[0] || visible(withCard) || withCard[0];
  if (control) return { control, ...(takesCard(control) ? { select_card: wanted[0] } : {}), reason: null };

  const carried = list.filter((entry) => !takesCard(entry)).flatMap(linesOf).filter(isAsked);
  if (carried.length) {
    return {
      control: null,
      reason: `--select-package ${packageId}:${quantity}: the entry-page control(s) for package ${packageId} add quantity ${[...new Set(carried.map((line) => line.quantity ?? 1))].join("/")}, not ${quantity}`,
    };
  }
  return {
    control: null,
    reason: cardButtons.length
      ? `--select-package ${packageId}: no bundle card on the entry page carries package ${packageId} (rendered: ${[...new Set(cardButtons.flatMap((entry) => entry.bundle_package_ids || []))].join(", ") || "(none)"})`
      : `--select-package ${packageId}: no cart-entry control on the entry page carries package ${packageId} (rendered: ${list.flatMap(linesOf).map((line) => line.package_id || "(none)").join(", ")})`,
  };
}

// The variant controls a select page renders per bundle slot: the
// campaign-cart SDK injects a native select into each slot's
// [data-next-variant-selectors] (inside a .next-slot-variant-field). The
// olympus-mv-two-step starter, and pages built from it, hide that select behind
// a visible os-dropdown (a toggle button plus os-dropdown-item rows carrying
// `value`); a row click is what sets the select and dispatches `change`.
export const SLOT_VARIANT_SELECT_SELECTOR = "[data-next-variant-selectors] select, .next-slot-variant-field select";
export const SLOT_VARIANT_FIELD_SELECTOR = ".next-slot-variant-field";
export const SLOT_VARIANT_DROPDOWN_TOGGLE_SELECTOR = "os-dropdown .os-card__variant-dropdown-toggle";
export const SLOT_VARIANT_DROPDOWN_ROW_SELECTOR = "os-dropdown os-dropdown-item";

export const slotVariantKey = ({ bundle_id: bundleId, slot, variant_code: code } = {}) => `${bundleId ?? ""}|${slot}|${code ?? ""}`;

// evaluate() body: the next slot variant action, one per call because a
// choice can re-render its slot. In document order over the visible slot
// variant selects (a select counts as visible when it or its field is):
//   - a field showing a dropdown UI whose key is not in `picked` gets a pick:
//     the row matching the select's current value when that row is in stock
//     (so the cart stays what the SDK chose), else the first in-stock row. The
//     caller clicks the toggle and the row like a shopper, because a page may
//     count a field as chosen only when a row was clicked. Pre-filled selects
//     are picked too. Returned as { pick } with the field's index among
//     SLOT_VARIANT_FIELD_SELECTOR matches and the row's index among the
//     field's SLOT_VARIANT_DROPDOWN_ROW_SELECTOR matches;
//   - a select with no dropdown UI is filled here only when it is empty, with
//     its first in-stock option and input + change dispatched ({ filled });
//     a pre-filled one is left alone.
// In stock: enabled, not hidden, non-empty value; for a row also not
// [disabled], aria-disabled, .next-oos, .next-variant-unavailable or
// data-available="false", and its native option not disabled. Nothing to
// choose returns { unfillable } naming the slot; nothing left returns
// { done: true }.
export function slotVariantStepScript() {
  return ({ selector, fieldSelector, toggleSelector, rowSelector, picked = [] }) => {
    const clean = (value) => String(value || "").replace(/\s+/g, " ").trim();
    const isVisible = (element) => {
      if (!element) return false;
      const rect = element.getBoundingClientRect();
      const style = getComputedStyle(element);
      return rect.width > 0 && rect.height > 0 && style.display !== "none" && style.visibility !== "hidden";
    };
    const holderOf = (select) => select.closest(fieldSelector) || select.closest("[data-next-variant-selectors]");
    const visible = Array.from(new Set(document.querySelectorAll(selector)))
      .filter((select) => !select.disabled && (isVisible(select) || isVisible(holderOf(select))));
    const slotRoots = Array.from(new Set(visible.map((select) => select.closest("[data-next-variant-selectors]") || holderOf(select))));
    const fields = Array.from(document.querySelectorAll(fieldSelector));
    const describe = (select) => {
      const field = select.closest(fieldSelector);
      const index = Number.parseInt(field?.getAttribute("data-next-slot-index") ?? "", 10);
      const root = select.closest("[data-next-variant-selectors]") || holderOf(select);
      return {
        bundle_id: clean(field?.getAttribute("data-next-bundle-id")) || null,
        slot: Number.isFinite(index) ? index + 1 : slotRoots.indexOf(root) + 1,
        variant_code: clean(select.getAttribute("data-next-variant-code") || select.getAttribute("data-variant-code") || field?.getAttribute("data-next-variant-code") || select.name) || null,
      };
    };
    const keyOf = (info) => `${info.bundle_id ?? ""}|${info.slot}|${info.variant_code ?? ""}`;
    const optionInStock = (option) => !option.disabled && !option.hidden && clean(option.value) !== "";
    for (const select of visible) {
      const info = describe(select);
      const field = select.closest(fieldSelector);
      const toggle = field ? Array.from(field.querySelectorAll(toggleSelector)).find(isVisible) : null;
      if (toggle) {
        if (picked.includes(keyOf(info))) continue;
        const rows = Array.from(field.querySelectorAll(rowSelector));
        // One in-stock rule: a row is in stock when its own markup says so and
        // its native option (if any) passes optionInStock.
        const optionsByValue = new Map(Array.from(select.options).map((option) => [clean(option.value), option]));
        const rowInStock = (row) => {
          const value = clean(row.getAttribute("value"));
          if (!value || row.hidden || row.hasAttribute("disabled") || row.getAttribute("aria-disabled") === "true") return false;
          if (row.classList.contains("next-oos") || row.classList.contains("next-variant-unavailable") || row.getAttribute("data-available") === "false") return false;
          const option = optionsByValue.get(value);
          return !option || optionInStock(option);
        };
        const current = clean(select.value);
        const row = (current && rows.find((candidate) => clean(candidate.getAttribute("value")) === current && rowInStock(candidate))) || rows.find(rowInStock);
        if (!row) return { unfillable: { ...info, options: rows.length, via: "dropdown" } };
        const fieldIndex = fields.indexOf(field);
        const rowIndex = rows.indexOf(row);
        if (fieldIndex < 0 || rowIndex < 0) {
          return { unfillable: { ...info, options: rows.length, via: "dropdown", detail: `the dropdown ${fieldIndex < 0 ? "field" : "row"} could not be located` } };
        }
        return { pick: { ...info, value: clean(row.getAttribute("value")), field_index: fieldIndex, row_index: rowIndex } };
      }
      if (clean(select.value) !== "") continue;
      const option = Array.from(select.options).find(optionInStock);
      if (!option) return { unfillable: { ...info, options: select.options.length, via: "select" } };
      select.value = option.value;
      select.dispatchEvent(new Event("input", { bubbles: true }));
      select.dispatchEvent(new Event("change", { bubbles: true }));
      return { filled: { ...info, value: option.value } };
    }
    return { done: true };
  };
}

export function slotVariantLabel({ bundle_id: bundleId, slot, variant_code: code } = {}) {
  return `slot ${slot}${bundleId ? ` (bundle "${bundleId}")` : ""}${code ? ` ${code}` : " variant"}`;
}

// evaluate() body: the SDK cart as the page sees it. Reads the public API
// first: `window.next.getCartCount()`, SDK 0.4.x's `totalQuantity`, or
// `window.next.snapshot().cart` in 0.5, which lists the lines too. The
// debugger's cart store comes second (`window.nextDebug.stores.cart`, present
// with `?debugger=true`), before SDK 0.4.37 the only public place with the line
// items and their package ids.
// The enriched line list on `getCartData()` is deliberately NOT read: it is
// always empty before SDK 0.4.37 (campaign-cart#36; see the cart-state
// verification section of docs/qa-and-test-orders.md), so it would call every
// cart empty there. Reports `readable: false` when neither source is present so the
// guard can say "could not read" instead of guessing.
export function sdkCartSnapshotScript() {
  return () => {
    const asArray = (value) => (Array.isArray(value) ? value : []);
    const packageIds = (items) => asArray(items).map((item) => item?.packageId ?? item?.package_id ?? null).filter((id) => id !== null && id !== undefined).map(String);
    const cartOf = (source, items) => ({
      readable: true,
      source,
      count: items.reduce((sum, item) => sum + (Number(item?.quantity) || 0), 0),
      line_count: items.length,
      package_ids: packageIds(items),
    });
    let debugItems = null;
    try {
      const store = window.nextDebug?.stores?.cart;
      const state = typeof store?.getState === "function" ? store.getState() : store;
      if (state && Array.isArray(state.items)) debugItems = state.items;
    } catch {
      debugItems = null;
    }
    try {
      const sdk = window.next;
      if (sdk && typeof sdk.getCartCount === "function") {
        const count = Number(sdk.getCartCount());
        return {
          readable: true,
          source: "window.next",
          count: Number.isFinite(count) ? count : 0,
          line_count: debugItems ? debugItems.length : null,
          package_ids: packageIds(debugItems),
        };
      }
      const lines = sdk?.snapshot?.().cart?.lines;
      if (Array.isArray(lines)) return cartOf("window.next", lines);
    } catch {
      // Fall through to the debug store alone.
    }
    if (debugItems) return cartOf("nextDebug.stores.cart", debugItems);
    return { readable: false, source: null, count: null, line_count: null, package_ids: [] };
  };
}

// evaluate() body: the units of each package in the SDK cart, or null when they
// cannot be read. SDK 0.5 lists its lines in snapshot(), 0.4.37 and later in
// getCartData(). Before that getCartData() lists none, whatever the cart holds
// (campaign-cart#36), so an empty list there is no proof of an empty cart, and
// only the debugger's cart store tells.
export function sdkCartUnitsScript() {
  return () => {
    const attempt = (read) => {
      try {
        return read();
      } catch {
        return undefined;
      }
    };
    const current = attempt(() => window.next.snapshot().cart.lines);
    const lines = Array.isArray(current) ? current : [
      attempt(() => window.next.getCartData().cartLines), // cart-readiness-contract:allow
      attempt(() => {
        const store = window.nextDebug.stores.cart;
        return (typeof store.getState === "function" ? store.getState() : store).items;
      }),
    ].find((list) => Array.isArray(list) && list.length);
    if (!lines && attempt(() => window.next.getCartCount()) !== 0) return null;
    const units = {};
    for (const line of lines || []) {
      const id = String(line.package_id ?? line.packageId);
      units[id] = (units[id] || 0) + (Number(line.quantity) || 0);
    }
    return units;
  };
}

// Whether the cart holds each package of a card at the card's quantity. Other
// packages may stand beside them.
export function cartHoldsItems(units, items) {
  const wanted = {};
  for (const { package_id: id, quantity } of items) wanted[id] = (wanted[id] || 0) + quantity;
  return Boolean(units) && Object.entries(wanted).every(([id, quantity]) => units[id] === quantity);
}

// The guard's decision. `cartApi` is the cart-create observation
// (`cartCreationEvidence`) — the third source the guard may fall back to when
// the page exposes no SDK global at all.
export function assessCartBeforeSubmit(snapshot, cartApi = null) {
  if (snapshot?.readable) {
    // Decided on the unit count alone: `totalQuantity` is the store's own
    // number, and the line list is only present under the debugger.
    const empty = Number(snapshot.count) === 0;
    return { empty, source: snapshot.source, count: snapshot.count, line_count: snapshot.line_count ?? null, package_ids: snapshot.package_ids || [] };
  }
  if (cartApi && typeof cartApi.line_count === "number") {
    return { empty: cartApi.line_count === 0, source: "cart_api_response", count: null, line_count: cartApi.line_count, package_ids: [] };
  }
  return { empty: false, source: null, count: null, line_count: null, package_ids: [], unreadable: true };
}

export function cartEmptyMessage(assessment) {
  return `SDK cart holds 0 item(s) at submit time (read from ${assessment.source}); the checkout would never post an order, so the submit click was not made`;
}
