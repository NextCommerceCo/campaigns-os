// Real-browser proof for the cart entry step on select pages and in checkouts
// of several steps. The other cases are in qa-cart-entry.browser.test.mjs. A
// file runs its tests one after another, so one file for all of them would
// take twice as long.

import test from "node:test";
import assert from "node:assert/strict";

import { runBrowserTestOrders } from "./qa-browser.mjs";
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

const available = await chromiumAvailable();
const browserTest = available ? test : test.skip;
if (!available) {
  test.skip("Playwright Chromium is unavailable; browser-backed cart-entry proof skipped (run `npm run qa:install-browser`)", () => {});
}

// Multi-step checkout (campaigns-os#641). The topologies are the shapes
// extractTopologies emits for a v5 spec: page_type is the spec type.
function selectTopologies(base) {
  return [{ funnel_id: "default", funnel_name: "Default", pages: [
    { page_id: "select", page_type: "select", order: 1, is_entry: true, url: `${base}/x/select/`, expected_next_url: `${base}/x/checkout/` },
    { page_id: "checkout", page_type: "checkout", order: 2, url: `${base}/x/checkout/`, expected_next_url: `${base}/x/receipt/` },
    { page_id: "receipt", page_type: "receipt", order: 3, url: `${base}/x/receipt/` },
  ] }];
}

function threeStepTopologies(base) {
  return [{ funnel_id: "default", funnel_name: "Default", pages: [
    { page_id: "information", page_type: "checkout_step", order: 1, url: `${base}/x/information/`, expected_next_url: `${base}/x/shipping/` },
    { page_id: "shipping", page_type: "checkout_step", order: 2, url: `${base}/x/shipping/`, expected_next_url: `${base}/x/billing/` },
    { page_id: "billing", page_type: "checkout", order: 3, url: `${base}/x/billing/`, expected_next_url: `${base}/x/receipt/` },
    { page_id: "receipt", page_type: "receipt", order: 4, url: `${base}/x/receipt/` },
  ] }];
}

async function runMultiStep(name, topologiesFor, args = {}, edit = {}, charge = undefined) {
  const server = await serveFixture(name, { edit, charge });
  try {
    const result = await runBrowserTestOrders(topologiesFor(server.base), { ...ARGS, ...args }, `qa-multi-step-${name}`);
    const order = result.orders[0];
    return { result, order, steps: order?.evidence?.steps || [], server };
  } finally {
    await server.close();
  }
}

browserTest("select → checkout: bundle cards plus a checkout button enter the cart, and the order is placed on the Checkout", async () => {
  const { result, steps, server } = await runMultiStep("select-bundle-entry", selectTopologies);
  const byName = stepsByName(steps);
  assert.equal(byName.entered_via_landing.status, "ok", byName.entered_via_landing.error);
  assert.equal(byName.entered_via_landing.evidence.control_kind, "checkout_button");
  assert.equal(byName.entered_via_landing.evidence.landing_page_type, "select");
  assert.equal(byName.entered_via_landing.evidence.package_id, "1", "the pre-selected bundle card is the cart");
  assert.equal(byName.order_submitted.status, "ok", byName.order_submitted.error);
  assert.deepEqual(byName.order_submitted.evidence.cart_before_submit.package_ids, ["1"]);
  assert.equal(server.orders.length, 1);
  assert.equal(result.assertions.find((entry) => entry.id === "browser-test-order:checkout")?.status, "pass");
});

browserTest("select → checkout with --select-package: the runner clicks the matching data-next-bundle-card", async () => {
  const { steps, server } = await runMultiStep("select-bundle-entry", selectTopologies, { "select-package": "2" });
  const byName = stepsByName(steps);
  assert.equal(byName.entered_via_landing.status, "ok", byName.entered_via_landing.error);
  assert.equal(byName.entered_via_landing.evidence.package_id, "2");
  assert.match(byName.entered_via_landing.evidence.bundle_card_selection, /^2:1 via /);
  assert.deepEqual(byName.order_submitted.evidence.cart_before_submit.package_ids, ["2"]);
  assert.equal(server.orders.length, 1);
});

browserTest("select → checkout with --select-package: a checkout button whose next page forces another package is refused by name", async () => {
  const select = (html) => html.replace(/<a href=.*<\/a>/, "").replace('data-next-url="/x/checkout/"', 'data-next-url="/x/checkout/?forcePackageId=2:1"');
  const { steps, server } = await runMultiStep("select-bundle-entry", selectTopologies, { "select-package": "1" }, { select });
  assert.match(stepsByName(steps).entered_via_landing.error, /^cart_entry_control_missing: --select-package 1: .*carries package 1 \(rendered: 2\)/);
  assert.equal(server.orders.length, 0);
});

// An older select page as SDK 0.4 reads it, with another offer beside its cards.
const TIER = (id, items) => `<div class="card" data-next-bundle-card data-next-bundle-id="${id}" data-next-bundle-items='${JSON.stringify(items)}'>${id}<b data-next-package-id="2"></b></div>`;
const TIERS = TIER("one", [{ packageId: 2, quantity: 1 }]) + TIER("two", [{ packageId: 2, quantity: 2 }]).replace('"card"', '"card next-selected"');
const SHUT = ' style="display:none"';
const KIT = '<a href="/x/checkout/?forcePackageId=9:1,2:1">Buy the kit</a>';
const ADD_TWO = '<button data-next-action="add-to-cart" data-next-package-id="2" data-next-quantity="2" data-next-url="/x/checkout/">Buy two</button>';

for (const [name, other, args, quantity] of [
  ["a kit link", KIT, { "select-package": "2" }, 1],
  ["a kit link in a closed popup", `<div${SHUT}>${KIT}</div>`, { "select-package": "2" }, 1],
  ["a button that adds two of the package", ADD_TWO, { "select-package": "2" }, 1],
  ["a hidden button that adds as many", ADD_TWO.replace(">", `${SHUT}>`), { "select-package": "2:2" }, 2],
  ["a hidden button and nothing asked for", ADD_TWO.replace('"2"', '"9"').replace(">", `${SHUT}>`), {}, 2],
]) {
  browserTest(`select → checkout, bundle cards beside ${name}: the visible card that sells the package alone is bought`, async () => {
    const select = (html) => html.replace(/<div class="card[^]*<\/div>/, TIERS).replace(/<a href=.*<\/a>/, other);
    const { result, steps, server } = await runMultiStep("select-bundle-entry", selectTopologies, args, { select });
    const byName = stepsByName(steps);
    assert.equal(byName.entered_via_landing.status, "ok", byName.entered_via_landing.error);
    assert.equal(byName.entered_via_landing.evidence.control_text, "Checkout now");
    assert.deepEqual(server.orders.map((order) => order.lines.map((entry) => [entry.product_title, entry.quantity])), [[["Package 2", quantity]]]);
    assert.equal(result.assertions.find((entry) => entry.id === "browser-test-order:checkout")?.status, "pass");
  });
}

const orderedLines = (server) => server.orders.map((order) => order.lines.map((entry) => [entry.product_title, entry.quantity]));

browserTest("select → checkout, a bundle card that sells its items twice (data-next-quantity): it is bought for two units, and the kit link beside it for one", async () => {
  const card = TIER("double", [{ packageId: 2, quantity: 1 }]).replace(" data-next-bundle-id", ' data-next-quantity="2"$&');
  const select = (html) => html.replace(/<div class="card[^]*<\/div>/, card).replace(/<a href=.*<\/a>/, KIT);
  const checkout = (html) => html.replace("</body>", `<script>fetch("${CATALOGUE_PATH}");</script></body>`);
  const two = await runMultiStep("select-bundle-entry", selectTopologies, { "select-package": "2:2" }, { select, checkout });
  assert.deepEqual(orderedLines(two.server), [[["Package 2", 2]]]);
  for (const id of ["browser-test-order:checkout", "browser-order-display-parity:checkout"]) {
    const row = two.result.assertions.find((entry) => entry.id === id);
    assert.equal(row?.status, "pass", row?.actual);
  }
  const one = await runMultiStep("select-bundle-entry", selectTopologies, { "select-package": "2:1" }, { select });
  assert.deepEqual(orderedLines(one.server), [[["Package 9", 1], ["Package 2", 1]]]);
});

// A pick can change the page around the checkout button, and another offer's
// button then lies where it was.
const THREE_CASES = '<button data-next-action="checkout" data-next-url="/x/checkout/" onclick="next.swapCart([{ packageId: 9, quantity: 3 }])">Buy three cases</button>';
for (const [name, onPick, lines] of [
  ["takes a link above the button off the page: the button itself is pressed", "sizes.remove();", [[["Package 2", 1]]]],
  ["hides the button for a moment: it is waited for", "buy.hidden = true; setTimeout(() => { buy.hidden = false; }, 1500);", [[["Package 2", 1]]]],
  ["lays another offer's button over it: the step stops, and no order starts", 'buy.nextElementSibling.style.cssText = "position: fixed; inset: 0";', []],
  ["draws the button anew below another offer's: the step stops, and no order starts", "const old = buy; old.nextElementSibling.after(old.cloneNode(true)); old.remove();", []],
]) {
  browserTest(`select → checkout, a pick that ${name}`, async () => {
    const cards = TIER("one", [{ packageId: 1, quantity: 1 }]).replace('"2"', '"1"') + TIER("two", [{ packageId: 2, quantity: 1 }]);
    const select = (html) => html.replace(/<a href=.*<\/a>/, "")
      .replace(/<div class="card[^]*<\/div>/, `<a id="sizes" href="#sizes">Sizes</a>${cards}`)
      .replace(/<button(.*<\/button>)/, `<button id="buy"$1${THREE_CASES}
        <script>document.querySelectorAll(".card")[1].addEventListener("click", () => { ${onPick} });</script>`);
    const { steps, server } = await runMultiStep("select-bundle-entry", selectTopologies, { "select-package": "2" }, { select });
    const { status, error } = stepsByName(steps).entered_via_landing;
    assert.deepEqual([status, orderedLines(server)], [lines.length ? "ok" : "failed", lines], error);
    if (!lines.length) assert.match(error, /^cart_entry_control_missing: "Checkout now" could not be pressed/);
  });
}

for (const [name, wrap] of [
  ["in a closed popup", (card) => `<div${SHUT}>${card}</div>`],
  ["whose pick waits for its own button", (card) => `<div data-next-bundle-selector data-next-selection-mode="select">${card}</div>`],
]) {
  browserTest(`select → checkout, a card ${name} sells the package alone: the visible kit link that holds it is bought`, async () => {
    const cards = TIER("other", [{ packageId: 1, quantity: 1 }]).replace('"2"', '"1"') + wrap(TIER("apart", [{ packageId: 2, quantity: 1 }]));
    const select = (html) => html.replace(/<div class="card[^]*<\/div>/, cards).replace(/<a href=.*<\/a>/, KIT);
    const { steps, server } = await runMultiStep("select-bundle-entry", selectTopologies, { "select-package": "2" }, { select });
    assert.equal(stepsByName(steps).entered_via_landing.evidence.control_text, "Buy the kit");
    assert.deepEqual(orderedLines(server), [[["Package 9", 1], ["Package 2", 1]]]);
  });
}

// Clicking such a card leaves the cart as it was, so the order would hold
// another package, or the other card's two units.
for (const [name, attrs, [packageId, quantity]] of [
  ["whose pick waits for its own button, beside another package", 'data-next-bundle-selector data-next-selection-mode="select"', [1, 1]],
  ["whose pick waits for its own button, beside two units", 'data-next-bundle-selector data-next-selection-mode="select"', [2, 2]],
  ["of an upsell, beside two units", 'data-next-upsell="offer"', [2, 2]],
]) {
  browserTest(`select → checkout, a card ${name}: --select-package refuses it by name, and no order starts`, async () => {
    const inCart = TIER("in-cart", [{ packageId, quantity }]).replace('"2"', `"${packageId}"`).replace('"card"', '"card next-selected"');
    const waiting = `<div ${attrs}>${TIER("waiting", [{ packageId: 2, quantity: 1 }])}</div>`;
    const select = (html) => html.replace(/<div class="card[^]*<\/div>/, inCart + waiting).replace(/<a href=.*<\/a>/, "");
    const { steps, server } = await runMultiStep("select-bundle-entry", selectTopologies, { "select-package": "2" }, { select });
    assert.equal(stepsByName(steps).entered_via_landing.status, "failed");
    assert.match(stepsByName(steps).entered_via_landing.error, /--select-package 2: the pick of \[data-next-bundle-id="waiting"\] waits for a button of its own/);
    assert.equal(server.orders.length, 0, "no order was posted");
  });
}

const FLOATED = `<div style="height:80px"><a href="/x/checkout/?forcePackageId=2:1"><img alt="Buy one" width="200" height="60" style="float:left" src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg'/%3E"></a></div>`;

// Both are pressed only by a forced click: the link has no box of its own, and
// the button never stands still.
for (const [name, markup] of [
  ["a link around a floated picture, beside a kit link", `${FLOATED}${KIT}`],
  ["a pulsing button that shows after six seconds", '<style>@keyframes pulse { 50% { transform: scale(1.1) } }</style><button id="late" data-next-action="add-to-cart" data-next-package-id="2" data-next-url="/x/checkout/" style="display:none;animation:pulse 1s infinite">Buy one</button><script>setTimeout(() => { document.getElementById("late").style.display = ""; }, 6000);</script>'],
]) {
  browserTest(`landing page with ${name}: it is pressed, and the order carries its package`, async () => {
    const { steps, assertion, server } = await runFixture("landing-entry", { edit: landingWith(markup), args: { "select-package": "2" } });
    const byName = stepsByName(steps);
    assert.equal(byName.entered_via_landing.status, "ok", byName.entered_via_landing.error);
    assert.deepEqual(orderedLines(server), [[["Package 2", 1]]]);
    assert.equal(assertion.status, "pass", assertion.actual);
  });
}

for (const [name, unseen] of [
  ["a link around a floated picture that is not shown", FLOATED.replace("float:left", "$&;visibility:hidden")],
  ["a link that is not shown around a floated picture that is", FLOATED.replace("<a", '$& style="visibility:hidden"').replace("float:left", "$&;visibility:visible")],
]) {
  browserTest(`landing page with ${name}, beside a kit link: the kit is bought`, async () => {
    const { server } = await runFixture("landing-entry", { edit: landingWith(`${unseen}${KIT}`), args: { "select-package": "2" } });
    assert.deepEqual(orderedLines(server), [[["Package 9", 1], ["Package 2", 1]]]);
  });
}

browserTest("a hidden button over another offer's button: neither is pressed, and no order starts", async () => {
  const place = "position:absolute;left:0;top:0;width:220px;height:48px";
  const button = (id, style) => `<button data-next-action="add-to-cart" data-next-package-id="${id}" data-next-url="/x/checkout/" style="${place};${style}">Buy ${id}</button>`;
  const markup = `<div style="position:relative;height:60px">${button("9", "")}${button("2", "visibility:hidden")}</div>`;
  const { steps, assertion, server } = await runFixture("landing-entry", { edit: landingWith(markup), args: { "select-package": "2" } });
  const byName = stepsByName(steps);
  assert.equal(byName.entered_via_landing.status, "failed");
  assert.match(byName.entered_via_landing.error, /element is not visible/);
  assert.equal(server.orders.length, 0, "no order was posted");
  assert.equal(assertion.status, "fail");
});

browserTest("three-step: the runner submits each checkout_step, lands on its declared next page, and pays only on the Checkout", async () => {
  const { result, steps, server } = await runMultiStep("three-step-checkout", threeStepTopologies);
  const byName = stepsByName(steps);
  assert.equal(byName.entered_via_landing.status, "skipped");
  const stepRungs = steps.filter((entry) => entry.step === "checkout_step_submitted");
  assert.equal(stepRungs.length, 2, "one rung per checkout_step");
  assert.deepEqual(stepRungs.map((entry) => entry.status), ["ok", "ok"], stepRungs.map((entry) => entry.error).join("; "));
  assert.deepEqual(stepRungs.map((entry) => entry.evidence.arrived_url), [`${server.base}/x/shipping/`, `${server.base}/x/billing/`]);
  assert.equal(byName.order_submitted.status, "ok", byName.order_submitted.error);
  assert.equal(server.orders.length, 1, "exactly one order, placed from the billing page");
  assert.equal(server.pageLoads.billing, 1);
  assert.equal(result.assertions.find((entry) => entry.id === "browser-test-order:checkout")?.status, "pass");
  assert.match(result.orders[0].checkout_url, /\/x\/billing\/$/, "the order's checkout is the page that takes payment");
});

browserTest("split checkout: a typed Apply button in a step's discount-code block is not taken for Continue", async () => {
  const code = `<div data-next-coupon><input data-next-coupon="input"><button type="submit" data-next-coupon="apply" onclick="event.preventDefault()">Apply</button></div>`;
  const { result, server } = await runMultiStep("three-step-checkout", threeStepTopologies, { "browser-timeout": 3000 }, {
    information: (html) => html.replace('<button type="submit">', `${code}$&`),
  });
  const assertion = result.assertions.find((entry) => entry.id === "browser-test-order:checkout");
  assert.equal(assertion.status, "pass", assertion.actual);
  assert.equal(server.orders.length, 1);
});

// The same steps as the SDK 0.5 guide writes them: data-next-step with the
// next page in data-next-go, and a plain <button>. The wallet button before it
// places an order when clicked, as a real one does.
const WALLET = `<div data-next-express><button data-next-express-checkout="paypal" onclick="event.preventDefault(); fetch('/api/v1/orders/', { method: 'POST', body: '{}' })">PayPal</button></div>`;
const guideStep = (html) => html
  .replace(/data-next-checkout="form" data-next-checkout-step="([^"]*)" data-next-step-number="\d"/, 'data-next-checkout data-next-step data-next-go="$1"')
  .replace('<button type="submit">', `${WALLET}<button>`);
const guidePayment = (html) => html
  .replace('data-next-checkout="form"', 'data-next-checkout data-next-go="/x/receipt/"')
  .replace('<button type="submit">', "<button>");
const guideSteps = { information: guideStep, shipping: guideStep, billing: guidePayment };

browserTest("SDK 0.5 guide split checkout: each data-next-step form leads on, and one order is placed from the payment page", async () => {
  const { result, steps, server } = await runMultiStep("three-step-checkout", threeStepTopologies, {}, guideSteps);
  const stepRungs = steps.filter((entry) => entry.step === "checkout_step_submitted");
  assert.deepEqual(stepRungs.map((entry) => entry.status), ["ok", "ok"], stepRungs.map((entry) => entry.error).join("; "));
  assert.deepEqual(stepRungs.map((entry) => entry.evidence.arrived_url), [`${server.base}/x/shipping/`, `${server.base}/x/billing/`]);
  const byName = stepsByName(steps);
  assert.equal(byName.order_submitted.status, "ok", byName.order_submitted.error);
  assert.equal(server.orders.length, 1, "exactly one order, placed from the payment page");
  assert.equal(result.assertions.find((entry) => entry.id === "browser-test-order:checkout")?.status, "pass");
});

// A page that shows no email box yet: the run presses the first button that
// says checkout or continue to get to the form. Here that is the wallet's box.
browserTest("SDK 0.5 split checkout: a wallet button that says checkout is not pressed to get to the form", async () => {
  const wallet = (html) => guideStep(html).replace("<div data-next-express>", '<div data-next-express class="buttons">').replace(">PayPal</button>", ' style="width:100%">Checkout with PayPal</button>');
  const folded = (html) => wallet(html).replace(/<input data-next-checkout-field="email"[^>]*>/, "<details><summary>Email</summary>$&</details>");
  const ownButton = (html) => folded(html).replace(/ data-next-express-checkout="[^"]*"/g, "");
  for (const [information, ...expected] of [[folded, 0, "fail", "not_created"], [ownButton, 0, "fail", "not_created"], [wallet, 1, "pass", undefined]]) {
    const { result, server } = await runMultiStep("three-step-checkout", threeStepTopologies, {}, { ...guideSteps, information });
    const { status, actual, evidence } = result.assertions.find((entry) => entry.id === "browser-test-order:checkout");
    assert.deepEqual([server.orders.length, status, evidence.order_creation?.classification], expected, actual);
  }
});

const SUMMARY = "<button>Show summary</button>";
const CONTINUE_ON = "<button>Continue to shipping</button>";
const stepWith = (buttons) => ({ ...guideSteps, information: (html) => guideStep(html).replace(CONTINUE_ON, buttons) });

// The plain one only opens the summary, so pressing it leads nowhere.
browserTest("SDK 0.5 split checkout: a typed Continue button is pressed, not the plain one above it", async () => {
  const { result, steps, server } = await runMultiStep("three-step-checkout", threeStepTopologies, { "browser-timeout": 3000 }, stepWith(`${SUMMARY.replace(">", ' onclick="event.preventDefault()">')}${CONTINUE_ON.replace(">", ' type="submit">')}`));
  const stepRungs = steps.filter((entry) => entry.step === "checkout_step_submitted");
  assert.deepEqual(stepRungs.map((entry) => entry.status), ["ok", "ok"], stepRungs.map((entry) => entry.error).join("; "));
  assert.equal(server.orders.length, 1);
  assert.equal(result.assertions.find((entry) => entry.id === "browser-test-order:checkout")?.status, "pass");
});

// A shopper cannot go on from these pages, so pressing the other button that
// submits the form would hide the fault.
for (const [name, buttons, message] of [
  ["a hidden plain Continue button", `${SUMMARY}${CONTINUE_ON.replace(">", ' style="display:none">')}`, /^the checkout step form has 2 buttons that submit it \("Show summary", "Continue to shipping"\) and nothing says which one continues/],
  ["a hidden typed Continue button", `${SUMMARY}${CONTINUE_ON.replace(">", ' type="submit" style="display:none">')}`, /^checkout step page renders no form\[data-next-checkout-step\] with a visible submit control/],
]) {
  browserTest(`SDK 0.5 split checkout: ${name} beside another plain button is reported, and nothing is pressed`, async () => {
    const { result, steps, server } = await runMultiStep("three-step-checkout", threeStepTopologies, { "browser-timeout": 3000 }, stepWith(buttons));
    const rung = steps.find((entry) => entry.step === "checkout_step_submitted");
    assert.equal(rung.status, "failed");
    assert.match(rung.error, message);
    assert.equal(server.pageLoads.shipping, 0, "the step was never submitted");
    assert.equal(server.orders.length, 0, "no order was posted");
    assert.equal(result.assertions.find((entry) => entry.id === "browser-test-order:checkout")?.status, "fail");
  });
}

// Submitting such a form places the order from step one, so it must fail
// before anything is clicked.
browserTest("SDK 0.5 split checkout: a data-next-step form with no next page is reported and never submitted", async () => {
  for (const go of ["", ' data-next-go=""']) {
    const { result, steps, server } = await runMultiStep("three-step-checkout", threeStepTopologies, { "browser-timeout": 3000 }, {
      ...guideSteps,
      information: (html) => guideStep(html).replace(' data-next-go="/x/shipping/"', go),
    });
    const rung = steps.find((entry) => entry.step === "checkout_step_submitted");
    assert.equal(rung.status, "failed");
    assert.match(rung.error, /data-next-step and the next page in data-next-go/);
    assert.equal(server.orders.length, 0, "no order was posted");
    assert.equal(server.pageLoads.shipping ?? 0, 0);
    const assertion = result.assertions.find((entry) => entry.id === "browser-test-order:checkout");
    assert.equal(assertion.status, "fail");
    assert.equal(assertion.evidence.order_creation.classification, "not_created");
  }
});

browserTest("SDK 0.5 split checkout: a step that leads to another page than the declared next one still fails", async () => {
  const { result, steps, server } = await runMultiStep("three-step-checkout", threeStepTopologies, { "browser-timeout": 3000 }, {
    ...guideSteps,
    information: (html) => guideStep(html).replace('data-next-go="/x/shipping/"', 'data-next-go="/x/billing/"'),
  });
  const rung = steps.find((entry) => entry.step === "checkout_step_submitted");
  assert.equal(rung.status, "failed");
  assert.match(rung.error, /did not reach its declared next page .*\/x\/shipping\/ .*now at .*\/x\/billing\//);
  assert.equal(server.orders.length, 0, "no order was posted");
  assert.equal(result.assertions.find((entry) => entry.id === "browser-test-order:checkout")?.status, "fail");
});

browserTest("select → checkout with the checkout button behind a select-variants step: the runner reveals it, then enters", async () => {
  const { steps, server } = await runMultiStep("select-variants-reveal", selectTopologies, { "select-package": "2" });
  const byName = stepsByName(steps);
  assert.equal(byName.entered_via_landing.status, "ok", byName.entered_via_landing.error);
  assert.equal(byName.entered_via_landing.evidence.control_kind, "checkout_button");
  assert.equal(byName.entered_via_landing.evidence.control_text, "Next");
  assert.deepEqual(byName.order_submitted.evidence.cart_before_submit.package_ids, ["2"]);
  assert.equal(server.orders.length, 1);
});

// campaigns-os#667: each bundle slot needs a size before Next, and the page's
// Next handler refuses while any slot is empty.
browserTest("select → checkout with empty slot variant selects: the runner chooses the first in-stock size per slot, then enters", async () => {
  const { steps, server } = await runMultiStep("select-variant-slots", selectTopologies);
  const byName = stepsByName(steps);
  assert.equal(byName.entered_via_landing.status, "ok", byName.entered_via_landing.error);
  assert.deepEqual(byName.entered_via_landing.evidence.variant_selections, [
    { bundle_id: "pairs", slot: 1, variant_code: "size", value: "M", via: "select" },
    { bundle_id: "pairs", slot: 2, variant_code: "size", value: "M", via: "select" },
  ], "one size per slot; the out-of-stock S is skipped");
  // Size M is package 21 in the fixture: the cart holds one 21 per slot.
  assert.deepEqual(byName.order_submitted.evidence.cart_before_submit.package_ids, ["21"]);
  assert.equal(byName.order_submitted.evidence.cart_before_submit.count, 2);
  assert.equal(server.orders.length, 1);
});

browserTest("select → checkout with a slot that has no in-stock size: the attempt fails with cart_entry_variant_unfilled before Next", async () => {
  const { steps, server } = await runMultiStep("select-variant-slots-out-of-stock", selectTopologies);
  const byName = stepsByName(steps);
  assert.equal(byName.entered_via_landing.status, "failed");
  assert.match(byName.entered_via_landing.error, /^cart_entry_variant_unfilled: slot 2 \(bundle "pairs"\) size has no in-stock option/);
  // The one checkout load is the runner's selection-surface probe, before
  // entry; Next never navigated there.
  assert.equal(server.pageLoads.checkout, 1, "Next was never clicked through to checkout");
  assert.equal(server.orders.length, 0);
});

browserTest("select → checkout with pre-filled slot variant selects: nothing is chosen and entry is unchanged", async () => {
  const { steps, server } = await runMultiStep("select-variant-slots-prefilled", selectTopologies);
  const byName = stepsByName(steps);
  assert.equal(byName.entered_via_landing.status, "ok", byName.entered_via_landing.error);
  assert.equal("variant_selections" in byName.entered_via_landing.evidence, false);
  assert.deepEqual(byName.order_submitted.evidence.cart_before_submit.package_ids, ["21"]);
  assert.equal(server.orders.length, 1);
});

// A page whose custom JS wraps each pre-filled slot select in a visible
// os-dropdown and counts a field as chosen only when a row was clicked; a
// native change alone does not count (campaigns-os#667).
browserTest("select → checkout with pre-filled selects behind dropdowns that need a row click: the runner picks each slot's current size like a shopper, then enters", async () => {
  const { steps, server } = await runMultiStep("select-variant-dropdowns", selectTopologies);
  const byName = stepsByName(steps);
  assert.equal(byName.entered_via_landing.status, "ok", byName.entered_via_landing.error);
  assert.deepEqual(byName.entered_via_landing.evidence.variant_selections, [
    { bundle_id: "pairs", slot: 1, variant_code: "size", value: "L", via: "dropdown" },
    { bundle_id: "pairs", slot: 2, variant_code: "size", value: "L", via: "dropdown" },
  ], "the row matching the SDK's pre-filled size is clicked in each slot");
  // Size L is package 22 in the fixture: the cart stays what the SDK chose.
  assert.deepEqual(byName.order_submitted.evidence.cart_before_submit.package_ids, ["22"]);
  assert.equal(byName.order_submitted.evidence.cart_before_submit.count, 2);
  assert.equal(server.orders.length, 1);
});

browserTest("select → checkout with a dropdown menu that opens late and re-renders its rows on toggle: the runner waits for the row and finds it by value", async () => {
  const { steps, server } = await runMultiStep("select-variant-dropdowns-late-menu", selectTopologies);
  const byName = stepsByName(steps);
  assert.equal(byName.entered_via_landing.status, "ok", byName.entered_via_landing.error);
  assert.deepEqual(byName.entered_via_landing.evidence.variant_selections.map((entry) => [entry.slot, entry.value, entry.via]), [[1, "L", "dropdown"], [2, "L", "dropdown"]]);
  assert.deepEqual(byName.order_submitted.evidence.cart_before_submit.package_ids, ["22"]);
  assert.equal(server.orders.length, 1);
});

browserTest("select → checkout with a dropdown menu that never opens: the attempt fails with cart_entry_variant_unfilled naming the slot", async () => {
  const { steps, server } = await runMultiStep("select-variant-dropdowns-dead-menu", selectTopologies);
  const byName = stepsByName(steps);
  assert.equal(byName.entered_via_landing.status, "failed");
  assert.match(byName.entered_via_landing.error, /^cart_entry_variant_unfilled: slot 1 \(bundle "pairs"\) size dropdown row "L" did not show within 2000ms/);
  assert.equal(server.orders.length, 0);
});

// campaigns-os#804: a select page that writes the cart with its own script
// (next.swapCart: an option-dependent package, a surcharge whose quantity is
// computed from a typed width, line properties) and then follows a plain link
// to checkout. The runner-only data-qa-cart-entry marker, which the SDK never
// reads, names the control; the cart is whatever the page wrote, read on
// arrival and checked at submit as on every other shape.
browserTest("select → checkout with a script-written cart: the data-qa-cart-entry link is clicked, the page's own cart reaches the order", async () => {
  const { result, steps, server } = await runMultiStep("select-script-cart", selectTopologies);
  const byName = stepsByName(steps);
  assert.equal(byName.entered_via_landing.status, "ok", byName.entered_via_landing.error);
  assert.equal(byName.entered_via_landing.evidence.control_kind, "script_cart");
  assert.equal(byName.entered_via_landing.evidence.control_text, "Continue");
  assert.equal(byName.entered_via_landing.evidence.package_id, null, "the page decides the cart; the control carries no package");
  assert.match(byName.entered_via_landing.detail, /clicked "Continue", the page's own script wrote the cart and navigated to checkout/);
  assert.deepEqual(byName.entered_via_landing.evidence.cart_after_entry, {
    readable: true, source: "window.next", count: 4, line_count: 2, package_ids: ["31", "32"],
  }, "what the page put in the cart, read on arrival");
  assert.equal(byName.entered_via_landing.evidence.arrived_url, `${server.base}/x/checkout/`, "query-redacted arrival");
  assert.equal(byName.order_submitted.status, "ok", byName.order_submitted.error);
  assert.deepEqual(byName.order_submitted.evidence.cart_before_submit.package_ids, ["31", "32"]);
  assert.equal(server.orders.length, 1);
  assert.deepEqual(server.orders[0].lines.map((line) => [line.product_title, line.quantity]), [["Package 31", 1], ["Package 32", 3]]);
  // The order is reconciled against what checkout displayed, which is the
  // page-written cart. (The fixture serves no campaign package catalogue, so
  // lines do not resolve to refs here on any shape; the comparison is wired.)
  const reconciliation = result.orders[0].verification.display_reconciliation;
  assert.equal(reconciliation.comparable, true);
  assert.deepEqual(reconciliation.displayed_package_ids, ["31", "32"]);
  assert.equal(result.assertions.find((entry) => entry.id === "browser-test-order:checkout")?.status, "pass");
});

browserTest("select → checkout with a script-written cart and --select-package: refused by name, since the page decides the package", async () => {
  const { steps, server } = await runMultiStep("select-script-cart", selectTopologies, { "select-package": "31" });
  const byName = stepsByName(steps);
  assert.equal(byName.entered_via_landing.status, "failed");
  assert.match(byName.entered_via_landing.error, /^cart_entry_control_missing: --select-package 31: no cart-entry control on the entry page carries package 31/);
  assert.equal(server.orders.length, 0);
});

// campaigns-os#804, same page: the configurator and the checkout form are one
// page and no page precedes it. The marker on the checkout itself is the cart
// entry: the runner clicks it there, the page writes the cart and stays, and
// the ladder continues on the same page without re-opening it.
browserTest("same-page script cart: the data-qa-cart-entry control on the checkout is clicked there, and the page's own cart reaches the order", async () => {
  const { steps, assertion, server } = await runFixture("checkout-script-cart", { withLanding: false });
  const byName = stepsByName(steps);
  assert.equal(byName.entered_via_landing.status, "ok", byName.entered_via_landing.error);
  assert.equal(byName.entered_via_landing.evidence.control_kind, "script_cart");
  assert.equal(byName.entered_via_landing.evidence.landing_resolution, "same_page");
  assert.equal(byName.entered_via_landing.evidence.landing_page_type, "checkout");
  assert.equal(byName.entered_via_landing.evidence.package_id, null);
  assert.match(byName.entered_via_landing.detail, /entered on the checkout page itself: clicked "Use this size", the page's own script wrote the cart on the same page/);
  assert.deepEqual(byName.entered_via_landing.evidence.cart_after_entry, {
    readable: true, source: "window.next", count: 4, line_count: 2, package_ids: ["31", "32"],
  });
  assert.equal(byName.opened_checkout.status, "ok");
  assert.match(byName.opened_checkout.detail, /cart written on the checkout page itself; not re-opened/);
  assert.equal(server.pageLoads.checkout, 1, "the probe's load is the only checkout load: nothing re-opened it after the cart was written");
  assert.equal(byName.order_submitted.status, "ok", byName.order_submitted.error);
  assert.deepEqual(byName.order_submitted.evidence.cart_before_submit.package_ids, ["31", "32"]);
  assert.equal(server.orders.length, 1);
  assert.deepEqual(server.orders[0].lines.map((line) => [line.product_title, line.quantity]), [["Package 31", 1], ["Package 32", 3]]);
  assert.equal(assertion.status, "pass", assertion.actual);
});

browserTest("same-page script cart without the marker: still a named failure at the entry step, nothing submitted", async () => {
  const { steps, server } = await runFixture("checkout-script-cart-unmarked", { withLanding: false });
  const byName = stepsByName(steps);
  assert.equal(byName.entered_via_landing.status, "failed");
  assert.match(byName.entered_via_landing.error, /^cart_entry_unresolved: /);
  assert.equal(server.orders.length, 0);
});

// Two units picked on a page before the Checkout, or set by the link into it.
// The Checkout displays the package and renders no card for it, so the
// quantity reaches the order check only from the page it was picked on.
const TWO_UNITS = `<script>window.next.swapCart([{ packageId: "1", quantity: 2 }]);</script>`;
const TWO_UNIT_CARD = `data-next-bundle-items='[{"packageId":1,"quantity":2}]'`;
const beforeBodyEnd = (html, added) => html.replace("</body>", `${added}\n</body>`);
// A selector whose pick waits for an addItem button that names it.
const deferredPick = (id, items) => `<div data-next-selector="${id}" data-next-defer><div data-next-option="pick" data-next-items="${items}" data-next-selected>Our pick</div></div>`;
const twoUnitStep = (html) => beforeBodyEnd(html.replace("<form", `<section data-next-bundle-selector data-next-selector-id="main">
    <div class="card next-selected" data-next-bundle-card ${TWO_UNIT_CARD}>2 bottles</div>
  </section>
  <form`), TWO_UNITS);
const TWO_UNIT_PAGES = {
  "a selected bundle card": {
    fixture: "select-bundle-entry",
    topologiesFor: selectTopologies,
    page: "select",
    rewrite: (html) => beforeBodyEnd(html.replace('data-next-package-id="1"', `data-next-package-id="1" ${TWO_UNIT_CARD}`), TWO_UNITS),
  },
  "a selected SDK 0.5 option": {
    fixture: "landing-entry",
    topologiesFor: topologies,
    page: "landing",
    rewrite: landingWith(`<div data-next-selector="main"><div data-next-option="one" data-next-items="1">1 bottle</div><div data-next-option="two" data-next-items="1x2" data-next-selected>2 bottles</div></div>${CONTINUE}`).landing,
  },
  "an SDK 0.5 addItem button, after its other item": {
    fixture: "landing-entry",
    topologiesFor: topologies,
    page: "landing",
    rewrite: landingWith('<button data-next-action="addItem" data-next-items="2, 1x2" data-next-go="/x/checkout/">Buy now</button>').landing,
    others: [["PACKAGE-2", 1]],
  },
  "an SDK 0.5 addItem button that names its selector, beside a pick nobody added,": {
    fixture: "landing-entry",
    topologiesFor: topologies,
    page: "landing",
    rewrite: landingWith(`${deferredPick("later", "1x3")}${deferredPick("main", "1x2")}${BUY_PICK}`).landing,
  },
  "the page's own script, from a pick no button names,": {
    fixture: "landing-entry",
    topologiesFor: topologies,
    page: "landing",
    rewrite: landingWith(`${deferredPick("main", "1x2")}<a data-qa-cart-entry href="/x/checkout/" onclick="window.next.swapCart([{ packageId: 1, quantity: 2 }])">Buy now</a>`).landing,
  },
  "a forcePackageId link": {
    fixture: "landing-link-entry",
    topologiesFor: topologies,
    page: "landing",
    rewrite: (html) => html.replaceAll("forcePackageId=1:1", "forcePackageId=1:2"),
  },
  "a bundle card on the first checkout step": {
    fixture: "three-step-checkout",
    topologiesFor: threeStepTopologies,
    page: "information",
    rewrite: twoUnitStep,
  },
  "a bundle card on the first checkout step, beside a pick nobody added,": {
    fixture: "three-step-checkout",
    topologiesFor: threeStepTopologies,
    page: "information",
    rewrite: (html) => twoUnitStep(html).replace("<form", `${deferredPick("later", "1x3")}<form`),
  },
};
const CART_SUMMARY = "<aside data-next-cart-summary><div data-summary-lines></div></aside>";
const payment = (html) => {
  const summary = html.includes("data-next-cart-summary") ? html : html.replace("<form", `${CART_SUMMARY}<form`);
  return beforeBodyEnd(summary, `<script>fetch("${CATALOGUE_PATH}");</script>`);
};

browserTest("one unit bought beside a two-unit pick nobody added fails the order check when two are charged", async () => {
  const select = (html) => html.replace("<a href", `${deferredPick("later", "1x2")}<a href`);
  const { result, server } = await runMultiStep("select-bundle-entry", selectTopologies, {}, { select, checkout: payment }, () => 2);
  assert.deepEqual(server.orders.map((entry) => entry.lines.map((line) => [line.product_sku, line.quantity])), [[["PACKAGE-1", 2]]]);
  const parity = result.assertions.find((entry) => entry.id === "browser-order-display-parity:checkout");
  assert.equal(parity.status, "fail", parity.actual);
  assert.match(parity.actual, /displayed but never charged: 1/);
});

browserTest("a one-unit tier is not covered by a landing page that sells two", async () => {
  const oneUnitTier = (base) => topologies(base).map((topology) => ({
    ...topology,
    pages: topology.pages.map((page) => (page.page_type === "checkout" ? { ...page, packages: [{ ref_id: "1", qty: 1, name: "1 bottle" }] } : page)),
  }));
  const { landing } = landingWith('<button data-next-action="addItem" data-next-items="1x2" data-next-go="/x/checkout/">Buy two</button>');
  const { result, server } = await runMultiStep("landing-entry", oneUnitTier, { "test-order": "tiers" }, { landing, checkout: payment });
  assert.deepEqual(server.orders.map((entry) => entry.lines.map((line) => [line.product_sku, line.quantity])), [[["PACKAGE-1", 2]]]);
  const parity = result.assertions.find((entry) => entry.id === "browser-order-display-parity:checkout@tier:1");
  assert.equal(parity?.status, "fail", parity?.actual);
  assert.match(parity.actual, /package 1 requested 1 unit\(s\) .* but persisted 2/);
});

for (const [label, { fixture, topologiesFor, page, rewrite, others = [] }] of Object.entries(TWO_UNIT_PAGES)) {
  browserTest(`two units entered by ${label} pass the order check when two are charged, and fail it when three are`, async () => {
    const run = async (charged) => {
      const { result, order, server } = await runMultiStep(fixture, topologiesFor, {}, { [page]: rewrite, checkout: payment, billing: payment }, (line) => (line.quantity === 2 ? charged : line.quantity));
      const lines = [...others, ["PACKAGE-1", charged]];
      assert.deepEqual(server.orders.map((entry) => entry.lines.map((line) => [line.product_sku, line.quantity])), [lines]);
      assert.deepEqual(order.verification.display_reconciliation.displayed_package_ids, lines.map(([sku]) => sku.replace("PACKAGE-", "")));
      return result.assertions.find((entry) => entry.id === "browser-order-display-parity:checkout");
    };
    const [right, wrong] = await Promise.all([run(2), run(3)]);
    assert.equal(right.status, "pass", right.actual);
    assert.equal(wrong.status, "fail");
    assert.equal(wrong.severity, "blocker");
    assert.match(wrong.actual, /displayed but never charged: 1/);
  });
}
