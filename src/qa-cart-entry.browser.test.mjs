// Real-browser proof for the typed-card runner's cart entry step and
// empty-cart guard (campaigns-os#206, runner half). Each case serves one of
// the fixtures under fixtures/qa-cart-entry/ from a local HTTP server and
// drives the actual `runBrowserTestOrders` entry point through Playwright
// Chromium — the same code path `qa run --test-order` takes, with the SDK
// replaced by the fixture shim.
//
// Chromium is not part of `npm ci --ignore-scripts`, so the whole file skips
// when it cannot launch locally. The browser CI lane requires Chromium. The browser-free halves of the same logic are
// covered unconditionally in qa-cart-entry.test.mjs. Select pages and checkouts
// of several steps are in qa-cart-entry-steps.browser.test.mjs.

import test from "node:test";
import assert from "node:assert/strict";

import { __qaBrowserTestHooks } from "./qa-browser.mjs";
import {
  ARGS,
  BUY_PICK,
  CATALOGUE_PATH,
  chromiumAvailable,
  CONTINUE,
  landingWith,
  runFixture,
  serveFixture,
  stepsByName,
  topologies,
} from "./qa-cart-entry-fixtures.mjs";
import { resolveTestOrderTopology } from "./qa-test-order-topology.mjs";

const { classifyTestOrderCreation } = __qaBrowserTestHooks;

const available = await chromiumAvailable();
const browserTest = available ? test : test.skip;
if (!available) {
  test.skip("Playwright Chromium is unavailable; browser-backed cart-entry proof skipped (run `npm run qa:install-browser`)", () => {});
}

browserTest("landing-entry: the runner enters through the landing page, the SDK lands it on checkout, and it submits a non-empty cart", async () => {
  const { steps, assertion, server } = await runFixture("landing-entry");
  const byName = stepsByName(steps);

  assert.equal(steps[0]?.step, "entered_via_landing", "the entry step is the first rung of the ladder");
  assert.equal(byName.entered_via_landing.status, "ok");
  assert.match(byName.entered_via_landing.detail, /entered via landing page: clicked "Claim your offer" \(package 1\), SDK navigated to checkout/);
  assert.equal(byName.entered_via_landing.evidence.landing_url, `${server.base}/x/landing/`);
  assert.equal(byName.entered_via_landing.evidence.control_text, "Claim your offer");
  assert.equal(byName.entered_via_landing.evidence.package_id, "1");
  assert.equal(byName.entered_via_landing.evidence.control_kind, "add_to_cart");
  assert.equal(byName.entered_via_landing.evidence.landing_resolution, "routes_into_checkout");
  assert.equal(byName.entered_via_landing.evidence.arrived_url, `${server.base}/x/checkout/`);
  assert.equal(byName.entered_via_landing.evidence.checkout_selection_surface.count, 0, "the display-only checkout carries no selection surface");

  assert.equal(byName.opened_checkout.status, "ok");
  assert.match(byName.opened_checkout.detail, /arrived from the entry page via SDK navigation; not re-opened/);
  const { generation, number_frame_id, cvv_frame_id, attempts } = byName.card_fields_filled.evidence;
  assert.deepEqual({ generation, number_frame_id, cvv_frame_id, attempts }, {
    generation: "spreedly-iframe-v1",
    number_frame_id: "spreedly-number-frame-1",
    cvv_frame_id: "spreedly-cvv-frame-1",
    attempts: 1,
  });
  assert.equal(byName.order_submitted.status, "ok");
  assert.deepEqual(byName.order_submitted.evidence.cart_before_submit, {
    empty: false, source: "window.next", count: 1, line_count: 1, package_ids: ["1"],
  });
  assert.equal(server.orders.length, 1, "exactly one order was posted");
  assert.equal(server.pageLoads.checkout, 2, "the selector probe and the SDK's own navigation from the landing page; nothing re-opened it");
  assert.equal(server.pageLoads.landing, 1);
  assert.equal(assertion.status, "pass", assertion.actual);
  assert.equal(assertion.evidence.line_count, 1);
});

browserTest("landing-entry on SDK 0.4.41 card fields: the runner types into the spreedly-hosted iframes and submits the same order", async () => {
  const { steps, assertion, server } = await runFixture("landing-entry", {
    cardFields: "next-payment",
    beforeRun: async ({ base }) => {
      const checkout = await (await fetch(`${base}/x/checkout/`)).text();
      assert.match(checkout, /id="spreedly-hosted-number-k3x9q2"/, "the served checkout carries the 0.4.41 number iframe");
      assert.doesNotMatch(checkout, /spreedly-(number|cvv)-frame/, "and no iFrame v1 frame the old selector could still find");
    },
  });
  const byName = stepsByName(steps);
  assert.equal(byName.card_fields_filled.status, "ok", byName.card_fields_filled.error);
  const { generation, number_frame_id, cvv_frame_id, attempts } = byName.card_fields_filled.evidence;
  assert.deepEqual({ generation, number_frame_id, cvv_frame_id, attempts }, {
    generation: "spreedly-hosted",
    number_frame_id: "spreedly-hosted-number-k3x9q2",
    cvv_frame_id: "spreedly-hosted-cvv-k3x9q2",
    attempts: 1,
  }, "the card step typed into the 0.4.41 frames, not an iFrame v1 fallback");
  assert.equal(byName.order_submitted.status, "ok", byName.order_submitted.detail);
  assert.equal(server.orders.length, 1, "exactly one order was posted");
  assert.equal(assertion.status, "pass", assertion.actual);
});

browserTest("landing-entry with both card-field generations: the card step fails by name and nothing is submitted", async () => {
  const { steps, assertion, server } = await runFixture("landing-entry", { cardFields: "both" });
  const byName = stepsByName(steps);
  assert.equal(byName.card_fields_filled.status, "failed");
  assert.match(
    byName.card_fields_filled.error,
    /expected one card number iframe and one CVV iframe of one generation; found number=\[spreedly-number-frame-1, spreedly-hosted-number-k3x9q2\]/,
  );
  assert.equal(byName.order_submitted, undefined, "the ladder stops at the card step");
  assert.equal(server.orders.length, 0, "no order was posted");
  assert.notEqual(assertion.status, "pass");
});

browserTest("card fields still loading: the runner waits for next-loading-spreedly to clear before typing, so no digits are lost", async () => {
  const { steps, assertion, server } = await runFixture("landing-entry", { cardFields: "next-payment", cardBehaviour: "loading" });
  const byName = stepsByName(steps);
  assert.equal(byName.card_fields_filled.status, "ok", byName.card_fields_filled.error);
  assert.ok(byName.card_fields_filled.evidence.ready_wait_ms > 0, "the step waited for the fields to report ready");
  assert.equal(byName.card_fields_filled.evidence.attempts, 1, "typed once, after ready");
  assert.equal(byName.order_submitted.status, "ok", byName.order_submitted.detail);
  assert.equal(server.orders.length, 1);
  assert.equal(assertion.status, "pass", assertion.actual);
});

browserTest("card field drops the typed number once: the runner reads it back, retypes, and submits", async () => {
  const { steps, assertion, server } = await runFixture("landing-entry", { cardFields: "next-payment", cardBehaviour: "drop-once" });
  const byName = stepsByName(steps);
  assert.equal(byName.card_fields_filled.status, "ok", byName.card_fields_filled.error);
  assert.equal(byName.card_fields_filled.evidence.attempts, 2, "the read-back caught the wiped number and the second attempt kept it");
  assert.equal(byName.order_submitted.status, "ok", byName.order_submitted.detail);
  assert.equal(server.orders.length, 1);
  assert.equal(assertion.status, "pass", assertion.actual);
});

browserTest("card field never keeps the number: the card step fails by name and nothing is submitted", async () => {
  const { steps, assertion, server } = await runFixture("landing-entry", { cardFields: "next-payment", cardBehaviour: "always-truncate" });
  const byName = stepsByName(steps);
  assert.equal(byName.card_fields_filled.status, "failed");
  assert.match(
    byName.card_fields_filled.error,
    /card fields did not keep the typed card after 3 attempts: number field holds 4 digit\(s\) ending 1117 \(typed 16 ending 1117\), CVV field holds 3 digit\(s\)/,
  );
  assert.equal(byName.order_submitted, undefined, "the ladder stops at the card step instead of timing out at submit");
  assert.equal(server.orders.length, 0);
  assert.notEqual(assertion.status, "pass");
});

// The form never drops next-loading-spreedly, so the step waits out its ready
// wait on each attempt (the first and its one re-run); a 2 s wait in place of
// the 15 s one ends the same way.
browserTest("card fields never report ready: the card step fails by name after its wait and nothing is submitted", async () => {
  const { steps, assertion, server } = await runFixture("landing-entry", { cardFields: "next-payment", cardBehaviour: "never-ready", cardReadyTimeoutMs: 2000 });
  const byName = stepsByName(steps);
  assert.equal(byName.card_fields_filled.status, "failed");
  assert.match(byName.card_fields_filled.error, /card fields did not report ready within 2s: the checkout form still carries next-loading-spreedly/);
  assert.equal(byName.order_submitted, undefined);
  assert.equal(server.orders.length, 0);
  assert.notEqual(assertion.status, "pass");
});

browserTest("landing-link-entry: a forcePackageId link is a cart entry; the visible link is the one clicked, by index, past a decoy and a hidden twin", async () => {
  const { steps, assertion, server } = await runFixture("landing-link-entry");
  const byName = stepsByName(steps);

  assert.equal(byName.entered_via_landing.status, "ok");
  assert.equal(byName.entered_via_landing.evidence.control_kind, "checkout_link");
  assert.equal(byName.entered_via_landing.evidence.control_text, "Claim your 60% discount");
  assert.equal(byName.entered_via_landing.evidence.package_id, "1");
  assert.equal(byName.entered_via_landing.evidence.arrived_url, `${server.base}/x/checkout/`, "query-redacted arrival at the checkout URL");
  assert.equal(byName.order_submitted.status, "ok");
  assert.equal(byName.order_submitted.evidence.cart_before_submit.count, 1, "the SDK pre-loaded the cart from forcePackageId on arrival");
  assert.equal(server.orders.length, 1);
  assert.equal(assertion.status, "pass", assertion.actual);
});

browserTest("checkout-selector on a slow SDK boot: the runner waits for the SDK to report ready, so the late country select is filled and the order submits", async () => {
  const { steps, assertion, server } = await runFixture("checkout-selector", { lateSdk: true });
  const byName = stepsByName(steps);
  const failed = steps.find((entry) => entry.status !== "ok" && entry.status !== "skipped");
  assert.equal(failed, undefined, failed ? `${failed.step}: ${failed.error || failed.detail}` : "");
  assert.equal(byName.order_submitted.status, "ok", byName.order_submitted.detail);
  assert.equal(server.orders.length, 1);
  assert.equal(assertion.status, "pass", assertion.actual);
});

browserTest("checkout-selector: a checkout that selects for itself skips the entry step and runs the ladder it always ran", async () => {
  const { steps, assertion, server } = await runFixture("checkout-selector");
  const [entry, ...rest] = steps;

  assert.equal(entry.step, "entered_via_landing");
  assert.equal(entry.status, "skipped");
  assert.match(entry.detail, /checkout carries its own package selection surface \(1 bundle_selector, 2 package_card\); cart is entered on checkout/);
  assert.equal(entry.evidence.checkout_selection_surface.excluded, 2, "the summary row and the bump toggle are not counted as a selection surface");

  // The ladder that existed before the entry step, byte-for-byte in step
  // name, status and detail. A change here means an existing family's proof
  // changed shape.
  const shape = rest.map(({ step, status, detail = null }) => ({ step, status, detail }));
  assert.deepEqual(shape, [
    { step: "opened_checkout", status: "ok", detail: "already on checkout from the selector probe; not re-opened" },
    { step: "selected_bundle", status: "ok", detail: "default bundle selection" },
    { step: "bump_state", status: "ok", detail: "1 bump toggle(s), 0 active" },
    { step: "customer_fields_filled", status: "ok", detail: null },
    { step: "coupon_applied", status: "skipped", detail: "no --apply-coupon code requested" },
    { step: "card_fields_filled", status: "ok", detail: null },
    { step: "cart_created", status: "skipped", detail: "no cart API call observed; checkout posts the order directly" },
    { step: "order_submitted", status: "ok", detail: null },
    { step: "hosted_redirect_observed", status: "skipped", detail: "no hosted checkout redirect observed" },
    { step: "upsell_action", status: "skipped", detail: "path has no upsell steps" },
    { step: "receipt_reached", status: "ok", detail: `${server.base}/x/receipt/` },
    { step: "receipt_rendered", status: "ok", detail: "1 buyer-visible rendered item candidate(s) across 1 populated receipt container(s)" },
  ]);
  assert.equal(server.pageLoads.checkout, 1, "the selector probe's load is the path's only checkout load");
  assert.equal(assertion.status, "pass", assertion.actual);
});

browserTest("landing-entry-empty-cart: an empty cart at submit time fails by name, clicks nothing, and spends nothing", async () => {
  const { result, order, steps, assertion, server } = await runFixture("landing-entry-empty-cart");
  const byName = stepsByName(steps);

  assert.equal(byName.entered_via_landing.status, "ok", "the entry step itself succeeded: the control navigated");
  assert.equal(byName.order_submitted.status, "failed");
  assert.match(byName.order_submitted.error, /^cart_empty_before_submit: SDK cart holds 0 item\(s\) at submit time \(read from window\.next\)/);
  assert.equal(byName.order_submitted.evidence.cart_before_submit.empty, true);
  assert.equal(server.orders.length, 0, "no order was posted");

  // Budget semantics from #316: the guard runs before the reservation, so the
  // path is provably not_created and no creation slot was charged to it.
  const attempt = result.assertions.find((entry) => entry.id === "browser-test-order:checkout");
  assert.equal(attempt.status, "fail");
  assert.equal(attempt.evidence.order_creation.classification, "not_created");
  assert.equal(attempt.evidence.order_creation.submissions_reserved, 0);
  assert.equal(attempt.evidence.order_creation.orders_confirmed_created, 0);
  assert.match(attempt.actual, /cart_empty_before_submit/);
  assert.equal(order.ok, false);
  assert.equal(assertion.evidence.order_creation.action, "rerun", "a not_created failure keeps its bounded re-run");
});

// SDK 0.5 has no getCartCount(): its cart is in next.snapshot().
const sdk05Cart = (html) => html.replace("</body>", `<script>
  var read = window.nextDebug.stores.cart.getState;
  window.next = { snapshot: function () { return { cart: { lines: read().items.map(function (item) { return { package_id: Number(item.packageId), quantity: item.quantity }; }) } }; } };
  delete window.nextDebug;
</script></body>`);

browserTest("SDK 0.5: an empty cart at submit time fails by name and clicks nothing, and a filled one is ordered", async () => {
  const edit = { landing: sdk05Cart, checkout: sdk05Cart };
  const empty = await runFixture("landing-entry-empty-cart", { edit });
  assert.match(stepsByName(empty.steps).order_submitted.error, /^cart_empty_before_submit: SDK cart holds 0 item\(s\) at submit time \(read from window\.next\)/);
  assert.equal(empty.server.orders.length, 0, "no order was posted");
  assert.equal(empty.assertion.evidence.order_creation.classification, "not_created");
  assert.equal(empty.assertion.evidence.order_creation.submissions_reserved, 0);

  const filled = await runFixture("landing-entry", { edit });
  const byName = stepsByName(filled.steps);
  assert.equal(byName.entered_via_landing.evidence.sdk_ready, true);
  assert.deepEqual(byName.order_submitted.evidence.cart_before_submit, { empty: false, source: "window.next", count: 1, line_count: 1, package_ids: ["1"] });
  assert.equal(filled.server.orders.length, 1, "exactly one order was posted");
  assert.equal(filled.assertion.status, "pass", filled.assertion.actual);
});

// Landing pages as the SDK 0.5 guide writes them. A selector's pick is the
// cart, so a plain link moves on; with data-next-defer it is only remembered
// until an addItem button names the selector. The add-on button and the order
// bump put something in the cart and stay on the page.
const OPTIONS = '<div data-next-option="one" data-next-items="1">1 bottle</div><div data-next-option="three" data-next-items="1x3" data-next-selected>3 bottles</div>';
const PICKER = `<div data-next-selector="main">${OPTIONS}</div>`;
const DEFERRED_PICKER = `<div data-next-selector="main" data-next-defer>${OPTIONS}</div>`;
const ADD_ON = '<button data-next-action="addItem" data-next-package-id="9">Add a case</button>';
const BUMP = '<div data-next-option="protect" data-next-items="9">Add protection</div>';
const BUMP_IN_CART = BUMP.replace(">", " data-next-selected>");
const ADD_AND_LEAVE = '<button data-next-action="addItem" data-next-package-id="1" data-next-quantity="2" data-next-go="/x/receipt/">Add to cart</button>';

for (const [name, markup, args, kind, ...lines] of [
  ["a selector and a plain link", `${ADD_ON}${BUMP}${PICKER}${CONTINUE}`, {}, "checkout_button", ["Package 1", 3]],
  ["a selector's other option, asked for with --select-package,", `${PICKER}${CONTINUE}`, { "select-package": "1:1" }, "checkout_button", ["Package 1", 1]],
  ["an addItem button with its own package", '<button data-next-action="addItem" data-next-package-id="1" data-next-quantity="2" data-next-replace data-next-go="/x/checkout/">Buy now</button>', {}, "add_to_cart", ["Package 1", 2]],
  ["a link beside an addItem button that opens another page", `${ADD_AND_LEAVE}<a href="/x/checkout/?forcePackageId=1">Buy now</a>`, {}, "checkout_link", ["Package 1", 1]],
  ["a picked option's plain link beside a button that opens another page", `${PICKER}${ADD_AND_LEAVE.replace('data-next-package-id="1"', 'data-next-selector-id="main"')}${CONTINUE}`, {}, "checkout_button", ["Package 1", 3]],
  ["an addItem button that names a deferred selector", `<div data-next-selector="other" data-next-defer><div data-next-option="case" data-next-items="9">1 case</div></div>${CONTINUE}${DEFERRED_PICKER}${BUY_PICK}`, {}, "checkout_button", ["Package 1", 3]],
  ["a selector with an older page's attributes left on it, asked for beside a kit with --select-package,", `<a href="/x/checkout/?forcePackageId=9:1,1:2">Buy the kit</a><section data-next-selection-mode="select">${DEFERRED_PICKER.replace("defer", 'defer data-next-selection-mode="select"').replace('"1x3"', `"1" data-next-quantity="2" data-next-bundle-items='[{"packageId":1,"quantity":2}]'`)}</section>${BUY_PICK}`, { "select-package": "1:2" }, "checkout_button", ["Package 1", 2]],
  ["a selector and a plain link, below a deferred selector the link does not use,", `${CONTINUE}<div data-next-selector="other" data-next-defer><div data-next-option="case" data-next-items="9">1 case</div></div>${PICKER}`, {}, "checkout_button", ["Package 1", 3]],
  ["a plain link below one whose click the SDK stops for another action", `${PICKER}<a href="/x/checkout/" data-next-action="removeItem" data-next-package-id="9" onclick="event.preventDefault()">Remove</a>${CONTINUE}`, {}, "checkout_button", ["Package 1", 3]],
  ["a picked option's plain link, below a link that adds another package,", `${PICKER}<a href="/x/checkout/" data-next-action="add-to-cart" data-next-package-id="9" data-next-url="/x/checkout/">Add a case</a>${CONTINUE}`, { "select-package": "1:3" }, "checkout_button", ["Package 1", 3]],
  ["a selector's option, asked for with --select-package below an order bump of the same package,", `${BUMP.replace('"9"', '"1"')}${PICKER}${CONTINUE}`, { "select-package": "1:1" }, "checkout_button", ["Package 1", 1]],
  ["the second of two options that differ in their quantity alone, asked for with --select-package,", `<div data-next-selector="main"><div data-next-option data-next-items="1">1 bottle</div><div data-next-option data-next-items="1" data-next-min-quantity="2">2 bottles</div></div>${CONTINUE}`, { "select-package": "1:2" }, "checkout_button", ["Package 1", 2]],
  ["an addItem button whose second item is asked for with --select-package", '<button data-next-action="addItem" data-next-items="9, 1x3" data-next-go="/x/checkout/">Buy the kit</button>', { "select-package": "1:3" }, "add_to_cart", ["Package 9", 1], ["Package 1", 3]],
  ["a forcePackageId link whose second package is asked for with --select-package", '<a href="/x/checkout/?forcePackageId=9:1,1:3">Buy the kit</a>', { "select-package": "1:3" }, "checkout_link", ["Package 9", 1], ["Package 1", 3]],
  ["an addItem link whose href, which the SDK does not follow, forces another package", '<a data-next-action="addItem" data-next-package-id="1" data-next-quantity="2" data-next-go="/x/checkout/" href="/x/checkout/?forcePackageId=9">Buy two</a>', { "select-package": "1:2" }, "add_to_cart", ["Package 1", 2]],
  ["an addItem button with an older page's data-next-url left on it", '<button data-next-action="addItem" data-next-package-id="1" data-next-go="/x/checkout/" data-next-url="/x/checkout/?forcePackageId=9">Buy now</button>', { "select-package": "1:1" }, "add_to_cart", ["Package 1", 1]],
  ["an addItem button that names a selector, when its next page forces the package --select-package asks for,", `<div data-next-selector="main" data-next-defer><div data-next-option="case" data-next-items="9">1 case</div></div>${BUY_PICK.replace("/x/checkout/", "/x/checkout/?forcePackageId=1:2")}`, { "select-package": "1:2" }, "checkout_button", ["Package 1", 2]],
  ["an addItem button whose next page forces the package --select-package asks for", '<button data-next-action="addItem" data-next-package-id="9" data-next-go="/x/checkout/?forcePackageId=1:2">Buy now</button>', { "select-package": "1:2" }, "add_to_cart", ["Package 1", 2]],
]) {
  browserTest(`SDK 0.5 guide landing page: ${name} fills the cart, and the order carries the pick`, async () => {
    const { steps, assertion, server } = await runFixture("landing-entry", { edit: landingWith(markup), args });
    const byName = stepsByName(steps);
    assert.equal(byName.entered_via_landing.status, "ok", byName.entered_via_landing.error);
    assert.equal(byName.entered_via_landing.evidence.control_kind, kind);
    assert.equal(byName.entered_via_landing.evidence.package_id, "1");
    assert.equal(byName.order_submitted.status, "ok", byName.order_submitted.error);
    assert.deepEqual(server.orders.map((order) => order.lines.map((entry) => [entry.product_title, entry.quantity])), [lines]);
    assert.equal(assertion.status, "pass", assertion.actual);
  });
}

// Two offers on one landing page, each with a button of its own. The order
// must hold only what the pressed button sells, and be checked only by that.
const offer = (id, ...options) => `<div data-next-selector="${id}" data-next-defer>${options.map((items, index) => `<div data-next-option="${index}" data-next-items="${items}">${items}</div>`).join("")}</div><button data-next-action="addItem" data-next-selector-id="${id}" data-next-go="/x/checkout/">Buy ${id}</button>`;

for (const [name, markup, args, button, lines] of [
  ["a kit first, and the package asked for alone", offer("kit", "1, 2") + offer("single", "1x2", "1"), { "select-package": "1:1" }, "Buy single", [["Package 1", 1]]],
  ["a kit with two of it first, and the package asked for alone", offer("kit", "1x2, 2") + offer("single", "1x2", "1"), { "select-package": "1:1" }, "Buy single", [["Package 1", 1]]],
  ["the package asked for alone in both", offer("first", "1x2", "1") + offer("second", "1x3", "1"), { "select-package": "1:1" }, "Buy first", [["Package 1", 1]]],
  ["a kit first, a single whose option starts at two, and two asked for", offer("kit", "1x2, 2") + offer("single", "1").replace('data-next-items', 'data-next-min-quantity="2" data-next-items'), { "select-package": "1:2" }, "Buy single", [["Package 1", 2]]],
  ["a kit first, and older markup left in the options", (offer("kit", "1x2", "1, 2") + offer("single", "1x2", "1")).replace(/">([^<]*)<\/div>/g, '"><b data-next-package-id="1">$1</b></div>'), { "select-package": "1:1" }, "Buy single", [["Package 1", 1]]],
  ["the kit asked for by its own package", offer("single", "1") + offer("kit", "1, 2"), { "select-package": "2" }, "Buy kit", [["Package 1", 1], ["Package 2", 1]]],
  ["the same package at another quantity in the other, and nothing asked for", offer("first", "1x2", "1") + offer("second", "1x3", "1"), {}, "Buy first", [["Package 1", 2]]],
]) {
  browserTest(`SDK 0.5 landing page with two offers, ${name}: the right one is bought, and the order check passes`, async () => {
    const catalogue = (html) => html.replace("</body>", `<script>fetch("${CATALOGUE_PATH}");</script></body>`);
    const { result, steps, assertion, server } = await runFixture("landing-entry", { edit: { ...landingWith(markup), checkout: catalogue }, args });
    const byName = stepsByName(steps);
    assert.equal(byName.entered_via_landing.status, "ok", byName.entered_via_landing.error);
    assert.equal(byName.entered_via_landing.evidence.control_text, button);
    assert.deepEqual(server.orders.map((order) => order.lines.map((entry) => [entry.product_title, entry.quantity])), [lines]);
    assert.equal(assertion.status, "pass", assertion.actual);
    const parity = result.assertions.find((entry) => entry.id === "browser-order-display-parity:checkout");
    assert.equal(parity.status, "pass", parity.actual);
  });
}

// The bump in the cart is what makes the first two dangerous: following the
// link would place an order for the bump alone.
for (const [name, markup, args, message] of [
  ["a deferred selector with a plain link", `${DEFERRED_PICKER}${BUMP_IN_CART}${CONTINUE}`, {}, /no add-to-cart control/],
  ["an order bump with a plain link", `${BUMP_IN_CART}${CONTINUE}`, {}, /no add-to-cart control/],
  ["an addItem button that opens no page", ADD_ON, {}, /no add-to-cart control/],
  ["an addItem link that names a selector and opens no page", `${DEFERRED_PICKER}<a data-next-action="addItem" data-next-selector-id="main" href="/x/checkout/">Buy now</a>`, {}, /no add-to-cart control/],
  ["an addItem button that names a selector the page does not have", `${DEFERRED_PICKER}${BUY_PICK.replace('"main"', '"mian"')}`, {}, /no add-to-cart control/],
  ["an addItem button that adds another quantity than --select-package asks for", '<button data-next-action="addItem" data-next-items="1x3" data-next-go="/x/checkout/">Buy 3</button>', { "select-package": "1:1" }, /add quantity 3, not 1/],
  ["an addItem button whose next page forces another package than --select-package asks for", '<button data-next-action="addItem" data-next-package-id="1" data-next-go="/x/checkout/?forcePackageId=9">Buy now</button>', { "select-package": "1" }, /carries package 1 \(rendered: 9\)/],
  ["an addItem link whose href forces the package --select-package asks for", '<a data-next-action="addItem" data-next-package-id="1" data-next-go="/x/checkout/" href="/x/checkout/?forcePackageId=9">Buy now</a>', { "select-package": "9:1" }, /carries package 9 \(rendered: 1\)/],
  ["an addItem button that names a selector, when its next page forces another package than --select-package asks for,", `${DEFERRED_PICKER}${BUY_PICK.replace("/x/checkout/", "/x/checkout/?forcePackageId=9")}`, { "select-package": "1:1" }, /carries package 1 \(rendered: 9\)/],
]) {
  browserTest(`SDK 0.5 landing page: ${name} is no way into the checkout, and no order starts`, async () => {
    const { steps, assertion, server } = await runFixture("landing-entry", { edit: landingWith(markup), args });
    const byName = stepsByName(steps);
    assert.equal(byName.entered_via_landing.status, "failed");
    assert.match(byName.entered_via_landing.error, /^cart_entry_control_missing: /);
    assert.match(byName.entered_via_landing.error, message);
    assert.equal(server.orders.length, 0, "no order was posted");
    assert.equal(assertion.status, "fail");
    assert.equal(assertion.evidence.order_creation.classification, "not_created");
  });
}

browserTest("SDK 0.5 landing page: an addItem button that opens another page, with no other way on, is pressed and reported", async () => {
  const { steps, assertion, server } = await runFixture("landing-entry", { edit: landingWith(ADD_AND_LEAVE), args: { "browser-timeout": 3000 } });
  const byName = stepsByName(steps);
  assert.equal(byName.entered_via_landing.status, "failed");
  assert.match(byName.entered_via_landing.error, /^cart_entry_no_navigation: clicked "Add to cart"/);
  assert.equal(server.orders.length, 0, "no order was posted");
  assert.equal(assertion.status, "fail");
});

// A checkout as the SDK 0.5 guide writes it: a bare data-next-checkout form
// that ends in a plain <button>, which a browser submits the form with.
const guideCheckout = (html) => html
  .replace("<form data-fixture-checkout>", '<form data-next-checkout data-next-go="/x/receipt/" data-fixture-checkout>')
  .replace('<button type="submit">Complete order</button>', "<button>Complete order</button>");

browserTest("SDK 0.5 guide checkout: the plain pay button places the order", async () => {
  const { steps, assertion, server } = await runFixture("landing-entry", { edit: { checkout: guideCheckout } });
  const byName = stepsByName(steps);
  assert.equal(byName.order_submitted.status, "ok", byName.order_submitted.error);
  assert.equal(byName.order_submitted.detail, 'clicked "Complete order", taken as the pay button');
  assert.equal(server.orders.length, 1, "exactly one order was posted");
  assert.equal(assertion.status, "pass", assertion.actual);
});

// Another form's button does something else, whatever its type says.
browserTest("SDK 0.5 guide landing page and checkout, with a typed Apply button in a coupon form above: the pay button places the order", async () => {
  const coupon = '<form data-next-action="applyCoupon" onsubmit="return false"><input data-next-field="code"><button type="submit">Apply</button></form>';
  const { steps, assertion, server } = await runFixture("landing-entry", {
    edit: { ...landingWith(`${PICKER}${CONTINUE}`), checkout: (html) => guideCheckout(html).replace("<form data-next-checkout", `${coupon}$&`) },
  });
  const byName = stepsByName(steps);
  assert.equal(byName.order_submitted.status, "ok", byName.order_submitted.error);
  assert.equal(byName.order_submitted.detail, 'clicked "Complete order", taken as the pay button');
  assert.equal(server.orders.length, 1, "exactly one order was posted");
  assert.equal(assertion.status, "pass", assertion.actual);
});

browserTest("SDK 0.5 guide checkout whose pay button is hidden: another plain button is not pressed in its place", async () => {
  const { steps, assertion, server } = await runFixture("landing-entry", {
    edit: { checkout: (html) => guideCheckout(html).replace("<button>Complete order</button>", '<button>Show summary</button><button style="display:none">Complete order</button>') },
  });
  const byName = stepsByName(steps);
  assert.equal(byName.order_submitted.status, "failed");
  assert.match(byName.order_submitted.error, /^the checkout form has 2 plain buttons \("Show summary", "Complete order"\)/);
  assert.equal(server.orders.length, 0, "no order was posted");
  assert.equal(assertion.status, "fail");
  assert.equal(assertion.evidence.order_creation.classification, "not_created");
});

// Before, the pay button was looked for after the order was reserved, so a
// checkout without one was reported as submitted with an unknown outcome.
browserTest("SDK 0.5 guide checkout with no pay button: the run says so, and never that the checkout was submitted", async () => {
  const { steps, assertion, server } = await runFixture("landing-entry", {
    edit: { checkout: (html) => guideCheckout(html).replace("<button>Complete order</button>", '<input name="promo_code"><button>Apply</button>') },
    args: { "browser-timeout": 3000 },
  });
  const byName = stepsByName(steps);
  assert.equal(byName.order_submitted.status, "failed");
  assert.match(byName.order_submitted.error, /^no visible pay button on the checkout/);
  assert.equal(server.orders.length, 0, "no order was posted");
  assert.equal(assertion.status, "fail");
  assert.match(assertion.actual, /no visible pay button on the checkout/);
  assert.doesNotMatch(assertion.actual, /the checkout was submitted/);
  assert.equal(assertion.evidence.order_creation.classification, "not_created");
  assert.equal(assertion.evidence.order_creation.submissions_reserved, 0);
});

// The step's time limit does not stop the look for the button, and the page
// stays open a moment longer. An order placed then is one the run says does not
// exist, so it places a second.
browserTest("a pay button that turns up after the submit step has ended is not pressed, and no order starts", async (t) => {
  const { chromium } = await import("playwright");
  const browser = await chromium.launch();
  const pages = Object.getPrototypeOf(await browser.newPage());
  await browser.close();
  const { close } = pages;
  t.mock.method(pages, "close", async function (...options) {
    await this.evaluate(() => { document.querySelector("form button").style.display = ""; });
    await this.waitForTimeout(1500);
    return close.apply(this, options);
  });
  const { steps, assertion, server } = await runFixture("checkout-selector", {
    edit: { checkout: (html) => html.replace('<button type="submit">', '<button type="submit" style="display:none">') },
    args: { "step-timeout-ms": 8000, "max-order-creations": 2 },
  });
  assert.equal(stepsByName(steps).order_submitted.status, "timeout");
  assert.equal(server.orders.length, 0, "no order was posted");
  assert.equal(assertion.evidence.order_creation.classification, "not_created");
  assert.equal(assertion.evidence.order_creation.submissions_reserved, 0);
});

// Clicking such a card leaves the cart as it was, with package 1 in it.
for (const [name, markup] of [
  ["an older selector", `<section data-next-bundle-selector data-next-selection-mode="select"><div class="card" data-next-bundle-card data-next-bundle-id="extra" data-next-bundle-items='[{"packageId":3,"quantity":1}]'>Add one</div></section>`],
  ["an SDK 0.5 selector", '<div data-next-selector="extra" data-next-defer><div data-next-option="none" data-next-items="9">None</div><div data-next-option="extra" data-next-items="3">Add one</div></div>'],
]) {
  browserTest(`checkout-selector with --select-package, a card of ${name} whose pick waits for its own button: it is refused by name, and no order starts`, async () => {
    const checkout = (html) => html.replace("<aside", `${markup}$&`);
    const { steps, assertion, server } = await runFixture("checkout-selector", { edit: { checkout }, args: { "select-package": "3" } });
    assert.match(stepsByName(steps).selected_bundle.error, /^--select-package 3: the pick of .+ waits for a button of its own/);
    assert.equal(server.orders.length, 0, "no order was posted");
    assert.equal(assertion.evidence.order_creation.classification, "not_created");
  });
}

browserTest("no-entry-resolvable: no selector on checkout and no entry page is a named failure at the entry step, not a step timeout", async () => {
  const started = Date.now();
  const { result, steps, server } = await runFixture("no-entry-resolvable", { withLanding: false });
  const byName = stepsByName(steps);

  assert.equal(steps[0].step, "entered_via_landing");
  assert.equal(byName.entered_via_landing.status, "failed");
  assert.match(byName.entered_via_landing.error, /^cart_entry_unresolved: checkout carries no package selection surface and no landing\/entry page resolves/);
  assert.equal(byName.order_submitted, undefined, "the ladder stopped at the entry step");
  assert.ok(Date.now() - started < ARGS["step-timeout-ms"], "failed well inside one step budget, not by timing out");
  assert.equal(server.orders.length, 0);

  const attempt = result.assertions.find((entry) => entry.id === "browser-test-order:checkout");
  assert.equal(attempt.status, "fail");
  assert.equal(attempt.evidence.order_creation.classification, "not_created");
  assert.equal(attempt.evidence.order_creation.submissions_reserved, 0);
  assert.equal(classifyTestOrderCreation(result.orders.length ? { ok: false, submit: { reserved: false }, order: result.orders[0], events: {} } : null).creation, "not_created");
});

// The negative of landing-entry: a page whose only "add-to-cart" controls are
// spelled with attributes the SDK never activates on. The runner must not
// click one and then wait out the navigation budget for a hand-off the SDK
// will never make; it fails by name at the entry step, before any click.
browserTest("landing-unwired-controls: a control the SDK never wires is not a cart entry, and the step fails by name before any click", async () => {
  const started = Date.now();
  const { result, steps, server } = await runFixture("landing-unwired-controls");
  const byName = stepsByName(steps);

  assert.equal(steps[0].step, "entered_via_landing");
  assert.equal(byName.entered_via_landing.status, "failed");
  assert.match(byName.entered_via_landing.error, /^cart_entry_control_missing: no add-to-cart control, forcePackageId checkout link, or bundle cards with a checkout button/);
  assert.equal(byName.opened_checkout, undefined, "the ladder stopped at the entry step");
  assert.ok(Date.now() - started < ARGS["browser-timeout"], "refused before any click: no navigation wait was spent");
  assert.equal(server.orders.length, 0);

  const attempt = result.assertions.find((entry) => entry.id === "browser-test-order:checkout");
  assert.equal(attempt.status, "fail");
  assert.equal(attempt.evidence.order_creation.classification, "not_created");
  assert.equal(attempt.evidence.order_creation.submissions_reserved, 0);
});

// The same vocabulary drives the primary-CTA recogniser: an unwired control
// is a plain button, so its data-next-url has no navigation semantics and it
// routes nowhere.
browserTest("primary-cta: a control the SDK never wires gets no route from its data-next-url", async () => {
  const { inspectPrimaryCta } = __qaBrowserTestHooks;
  const { chromium } = await import("playwright");
  const browser = await chromium.launch();
  const server = await serveFixture("landing-unwired-controls");
  try {
    const page = await browser.newPage();
    await page.goto(`${server.base}/x/landing/`, { waitUntil: "load" });
    const evidence = await inspectPrimaryCta(page, `${server.base}/x/checkout/`);
    assert.equal(evidence.candidates.length, 2, JSON.stringify(evidence.candidates));
    for (const candidate of evidence.candidates) {
      assert.equal(candidate.href, null, `${candidate.text}: a plain button has no href`);
      assert.equal(candidate.route_matches, false, candidate.text);
    }
    assert.equal(evidence.reason, "missing_route_cta");
    await page.close();
  } finally {
    await server.close();
    await browser.close();
  }
});

// Keep the topology helper honest: the runner reads entry from the same
// resolved topology the rest of the ladder uses.
// campaigns-os#321: the primary-CTA recogniser and the ladder's entry step
// read the same cart-entry vocabulary, so the SDK's own add-to-cart button
// (data-next-url, no href) is a route CTA — and a plain forcePackageId link
// still is.
browserTest("primary-cta: the SDK add-to-cart button and the forcePackageId link are both recognised as the route CTA", async () => {
  const { inspectPrimaryCta } = __qaBrowserTestHooks;
  const { chromium } = await import("playwright");
  const browser = await chromium.launch();
  try {
    for (const [fixture, expectedText] of [["landing-entry", "Claim your offer"], ["landing-link-entry", "Claim your 60% discount"]]) {
      const server = await serveFixture(fixture);
      try {
        const page = await browser.newPage();
        await page.goto(`${server.base}/x/landing/`, { waitUntil: "load" });
        const evidence = await inspectPrimaryCta(page, `${server.base}/x/checkout/`);
        // Route recognition is what #321 is about; the unstyled fixture
        // anchor legitimately trips the size rule, so assert on the route
        // candidate rather than the overall verdict.
        assert.notEqual(evidence.reason, "missing_route_cta", `${fixture}: ${JSON.stringify(evidence.candidates)}`);
        assert.equal(evidence.primary?.route_matches, true, fixture);
        assert.equal(evidence.primary.text, expectedText, fixture);
        assert.equal(new URL(evidence.primary.href).pathname, "/x/checkout/", fixture);
        await page.close();
      } finally {
        await server.close();
      }
    }
  } finally {
    await browser.close();
  }
});

// The two ways the shared rule can go wrong: honouring data-next-url on an
// element the SDK does not drive, and losing the browser's own anchor
// resolution (a <base href>) by re-parsing href attributes.
browserTest("primary-cta: data-next-url counts only on SDK controls, and a relative anchor resolves against <base href>", async () => {
  const { inspectPrimaryCta } = __qaBrowserTestHooks;
  const { chromium } = await import("playwright");
  const browser = await chromium.launch();
  const server = await serveFixture("primary-cta-conflicts");
  try {
    const page = await browser.newPage();
    await page.goto(`${server.base}/x/landing/`, { waitUntil: "load" });
    const evidence = await inspectPrimaryCta(page, `${server.base}/x/checkout/`);
    const texts = evidence.candidates.map((candidate) => candidate.text);
    assert.equal(new Set(texts).size, texts.length, `fixture CTA texts must be unique for a by-text lookup: ${texts.join(" | ")}`);
    const byText = Object.fromEntries(evidence.candidates.map((candidate) => [candidate.text, candidate]));
    assert.equal(new URL(byText["Relative anchor to checkout"].href).pathname, "/x/checkout/", "native <base href> resolution");
    assert.equal(byText["Relative anchor to checkout"].route_matches, true);
    assert.equal(new URL(byText["Support (decoy data-next-url)"].href).pathname, "/support/", "a plain anchor's href wins over a decoy data-next-url");
    assert.equal(byText["Support (decoy data-next-url)"].route_matches, false);
    assert.equal(new URL(byText["SDK control with stray href"].href).pathname, "/x/checkout/", "an SDK control routes by data-next-url");
    assert.equal(byText["SDK control with stray href"].route_matches, true);
    assert.equal(byText["SDK control without data-next-url"].href, null, "an SDK control never navigates by href");
    assert.equal(byText["SDK control without data-next-url"].route_matches, false);
    assert.equal(new URL(byText["SDK control with origin-relative data-next-url"].href).pathname, "/checkout/", "data-next-url resolves against the origin, as the SDK does");
    assert.equal(byText["SDK control with origin-relative data-next-url"].route_matches, false);
    assert.equal(evidence.reason, "ok");
    await page.close();
  } finally {
    await server.close();
    await browser.close();
  }
});

test("fixture topology resolves a checkout the runner can drive", () => {
  const plan = resolveTestOrderTopology(topologies("http://127.0.0.1:1")[0]);
  assert.equal(plan.checkout_url, "http://127.0.0.1:1/x/checkout/");
});
