// Real-Chromium proof that browser QA reads a Campaign Cart SDK 0.5 page
// (fixtures/sdk-05): the readiness wait ends on html[data-next-ready] and
// stops on html[data-next-error], the checkout behaviour probe and the
// test-order form fill find data-next-field inputs inside a bare
// form[data-next-checkout], the card expiry is typed into card.expiry, the
// pay button is found as the guide writes it, and the upsell step clicks
// data-next-action="acceptUpsell".
//
// The pages are the committed fixture's built HTML, served from a routed fake
// origin; every other request (the jsDelivr loader among them) is aborted. A
// small inline script stands in for the SDK: it marks the page ready, writes
// the cart total, and posts the order upsell on an acceptUpsell click.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { after, afterEach } from "node:test";

import { browserTest } from "./readability-harness.browser.test.mjs";
import { assertNoNetworkAttempts } from "./qc-test-factories.mjs";
import { __qaBrowserTestHooks as hooks } from "./qa-browser.mjs";

afterEach(() => assertNoNetworkAttempts());

const ORIGIN = "https://sdk05.fixture.test";
const REF = "FIXTUREREF05";
const fixture = (name) => readFileSync(new URL(`../fixtures/sdk-05/_site/example-campaign/${name}/index.html`, import.meta.url), "utf8");

// The fixture page with a stand-in SDK script before </body>.
function withSdk(html, script) {
  return html.replace("</body>", `<script>${script}</script></body>`);
}

const READY = `setTimeout(() => {
  for (const total of document.querySelectorAll('[data-next-query="cart.total"]')) total.textContent = "$39.00";
  document.documentElement.setAttribute("data-next-ready", "");
}, 200);`;

let browser = null;

async function sharedBrowser() {
  if (browser) return browser;
  const { chromium } = await import("playwright");
  browser = await chromium.launch();
  return browser;
}

after(async () => {
  if (browser) await browser.close();
  browser = null;
  assertNoNetworkAttempts();
});

async function open(path, html) {
  const context = await (await sharedBrowser()).newContext({ viewport: { width: 1280, height: 900 } });
  const posts = [];
  await context.route("**/*", (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin !== ORIGIN) return route.abort();
    if (url.pathname === path) return route.fulfill({ status: 200, contentType: "text/html", body: html });
    if (request.method() === "POST" && url.pathname === `/api/v1/orders/${REF}/upsells/`) {
      posts.push(url.pathname);
      return route.fulfill({ status: 201, contentType: "application/json", body: JSON.stringify({ ref_id: REF, lines: [] }) });
    }
    return route.fulfill({ status: 200, contentType: "text/html", body: "<!doctype html><title>Next</title><p>Next</p>" });
  });
  const page = await context.newPage();
  await page.goto(`${ORIGIN}${path}?ref_id=${REF}`, { waitUntil: "load" });
  return { context, page, posts };
}

browserTest("SDK 0.5: the readiness wait ends on html[data-next-ready] with no data-next-sdk-loading or next-display-ready", async () => {
  const { context, page } = await open("/checkout/", withSdk(fixture("checkout"), READY));
  try {
    const wait = await hooks.waitForSdkDisplayReady(page);
    assert.equal(wait.state, "ready");
    assert.ok(wait.ms < 5000, `waited ${wait.ms}ms`);
  } finally {
    await context.close();
  }
});

browserTest("SDK 0.5: the readiness wait stops at once on html[data-next-error] and names the error", async () => {
  const { context, page } = await open("/checkout/", withSdk(fixture("checkout"), 'document.documentElement.setAttribute("data-next-error", "config");'));
  try {
    const wait = await hooks.waitForSdkDisplayReady(page);
    assert.deepEqual([wait.state, wait.error], ["error", "config"]);
    assert.ok(wait.ms < 2000, `waited ${wait.ms}ms; the 15 s cap was not waited out`);
  } finally {
    await context.close();
  }
});

browserTest("SDK 0.5: the checkout behaviour probe finds the bare form[data-next-checkout], every required field by data-next-field, and the data-next-query total", async () => {
  const { context, page } = await open("/checkout/", withSdk(fixture("checkout"), READY));
  try {
    await hooks.waitForSdkDisplayReady(page);
    const behaviour = await hooks.inspectCheckoutBehaviour(page);
    assert.equal(behaviour.status, "pass", JSON.stringify(behaviour));
    assert.equal(behaviour.checkout_form.count, 1);
    assert.deepEqual(behaviour.fields_bound.missing, []);
    assert.equal(behaviour.total_visible.visible_count, 1);
    assert.equal(await hooks.hasVisibleCheckoutFields(page), true);
  } finally {
    await context.close();
  }
});

browserTest("SDK 0.5: the test-order form fill types into data-next-field inputs (phone_number among them) and card.expiry", async () => {
  const { context, page } = await open("/checkout/", withSdk(fixture("checkout"), READY));
  try {
    await hooks.waitForSdkDisplayReady(page);
    await hooks.fillCheckoutFields(page, { "test-phone": "4155550100" }, "qa@example.test", { actionTimeoutMs: 5000 });
    await hooks.fillCardExpiry(page, "12", "2030");
    const values = await page.evaluate(() => Object.fromEntries(Array.from(document.querySelectorAll("[data-next-field]"))
      .filter((field) => "value" in field && field.type !== "radio" && field.type !== "checkbox")
      .map((field) => [field.getAttribute("data-next-field"), field.value])));
    assert.deepEqual(values, {
      email: "qa@example.test",
      first_name: "QA",
      last_name: "Playwright",
      line1: "1600 Amphitheatre Pkwy",
      line2: "",
      city: "Mountain View",
      state: "CA",
      postcode: "94043",
      country: "US",
      phone_number: "4155550100",
      "card.expiry": "12 / 30",
    });
  } finally {
    await context.close();
  }
});

// The SDK reports ready, then mounts the country select 1.5 s later (or never).
const LATE_COUNTRY = (mount) => `const country = document.querySelector('[data-next-field="country"]');
const slot = country.parentNode;
const anchor = country.nextSibling;
country.remove();
${mount ? "setTimeout(() => slot.insertBefore(country, anchor), 1500);" : ""}
${READY}`;

browserTest("SDK 0.5: the form fill waits for a required country select the SDK mounts after it reports ready", async () => {
  const { context, page } = await open("/checkout/", withSdk(fixture("checkout"), LATE_COUNTRY(true)));
  try {
    await hooks.waitForSdkDisplayReady(page);
    await hooks.fillCheckoutFields(page, {}, "qa@example.test", { actionTimeoutMs: 5000 });
    assert.equal(await page.locator('[data-next-field="country"]').inputValue(), "US");
  } finally {
    await context.close();
  }
});

browserTest("SDK 0.5: a required country select that never mounts still fails by name", async () => {
  const { context, page } = await open("/checkout/", withSdk(fixture("checkout"), LATE_COUNTRY(false)));
  try {
    await hooks.waitForSdkDisplayReady(page);
    await assert.rejects(
      () => hooks.fillCheckoutFields(page, {}, "qa@example.test", { actionTimeoutMs: 3000 }),
      /^Error: Missing checkout select: country$/,
    );
  } finally {
    await context.close();
  }
});

// Country-dependent state select. The Campaign Cart SDK drops the state select
// for a country without one (GB) and hides it for another (DE); it keeps it
// for US and IT. The stand-in adds the countries and mirrors that on change.
const COUNTRY_STATE = `const country = document.querySelector('[data-next-field="country"]');
const state = document.querySelector('[data-next-field="state"]');
const slot = state.parentNode;
const anchor = state.nextSibling;
for (const [value, label] of [["GB", "United Kingdom"], ["DE", "Germany"], ["IT", "Italy"]]) country.add(new Option(label, value));
state.add(new Option("Milano", "MI"));
country.addEventListener("change", () => {
  state.style.display = country.value === "DE" ? "none" : "";
  if (country.value === "GB") state.remove();
  else if (!state.isConnected) slot.insertBefore(state, anchor);
});
${READY}`;

for (const [country, how] of [["GB", "drops"], ["DE", "hides"]]) {
  browserTest(`SDK 0.5: a ${country} test order skips the state select the SDK ${how} for that country`, async () => {
    const { context, page } = await open("/checkout/", withSdk(fixture("checkout"), COUNTRY_STATE));
    try {
      await hooks.waitForSdkDisplayReady(page);
      const trace = hooks.createFieldTrace();
      const started = Date.now();
      await hooks.fillCheckoutFields(page, { "test-country": country, "test-city": "Town", "test-postal": "10117" }, "qa@example.test", { trace, actionTimeoutMs: 5000 });
      assert.ok(Date.now() - started < 6000, `took ${Date.now() - started}ms`);
      assert.equal(await page.locator('[data-next-field="country"]').inputValue(), country);
      assert.equal(await page.locator('[data-next-field="postcode"]').inputValue(), "10117");
      assert.equal(trace.fields.find((entry) => entry.field === "province").status, "unusable");
    } finally {
      await context.close();
    }
  });
}

browserTest("SDK 0.5: a non-US test order still fills a visible state select, by name", async () => {
  const { context, page } = await open("/checkout/", withSdk(fixture("checkout"), COUNTRY_STATE));
  try {
    await hooks.waitForSdkDisplayReady(page);
    await hooks.fillCheckoutFields(page, { "test-country": "IT", "test-province": "MI" }, "qa@example.test", { actionTimeoutMs: 5000 });
    assert.equal(await page.locator('[data-next-field="state"]').inputValue(), "MI");
  } finally {
    await context.close();
  }
});

// The SDK re-renders the state select after a country change: hidden and
// disabled for a moment, then shown again. The fill waits for it.
browserTest("SDK 0.5: a non-US test order fills a state select the SDK shows a moment after the country change", async () => {
  const LATE_STATE = `const country = document.querySelector('[data-next-field="country"]');
const state = document.querySelector('[data-next-field="state"]');
country.add(new Option("Italy", "IT"));
state.add(new Option("Milano", "MI"));
country.addEventListener("change", () => {
  state.style.display = "none";
  state.disabled = true;
  setTimeout(() => { state.style.display = ""; state.disabled = false; }, 1500);
});
${READY}`;
  const { context, page } = await open("/checkout/", withSdk(fixture("checkout"), LATE_STATE));
  try {
    await hooks.waitForSdkDisplayReady(page);
    await hooks.fillCheckoutFields(page, { "test-country": "IT", "test-province": "MI" }, "qa@example.test", { actionTimeoutMs: 5000 });
    assert.equal(await page.locator('[data-next-field="state"]').inputValue(), "MI");
  } finally {
    await context.close();
  }
});

for (const testCountry of [undefined, "United States"]) {
  browserTest(`SDK 0.5: a US test order (--test-country ${testCountry ?? "default"}) still fails by name when the state select is missing`, async () => {
    const { context, page } = await open("/checkout/", withSdk(fixture("checkout"), `document.querySelector('[data-next-field="state"]').remove();\n${READY}`));
    try {
      await hooks.waitForSdkDisplayReady(page);
      await assert.rejects(
        () => hooks.fillCheckoutFields(page, testCountry ? { "test-country": testCountry } : {}, "qa@example.test", { actionTimeoutMs: 3000 }),
        /^Error: Missing checkout select: province$/,
      );
    } finally {
      await context.close();
    }
  });
}

// The pay button. The guide ends the checkout form with a plain
// <button>Complete order</button>. Everything here that is not the pay button
// also submits, applies or adds something when clicked, so picking it would
// place an order from the wrong control.
const COUPON_BOX = '<input name="promo_code" placeholder="Discount code"><button>Apply</button>';
const OTHER_BUTTONS = `<div data-next-coupon><input name="coupon"><button>Apply coupon</button></div>
  <div data-next-express><button>Wallet</button></div>
  <button data-next-express-checkout="paypal">PayPal</button>
  <button data-next-action="removeItem">Remove</button>
  <button data-next-option="two" data-next-items="1x2">2 bottles</button>
  <button data-next-toggle-card data-next-package-id="9">Add protection</button>
  <button type="button">Details</button>
  <button form="newsletter">Subscribe</button>
  <button style="display:none">Complete order</button>`;
const PAY = "<button>Complete order</button>";
const OUTSIDE = `<form data-next-action="applyCoupon"><input data-next-field="code"><button>Apply</button></form><form id="newsletter"></form><button>Menu</button>`;

// `later` runs in the page once the button is found, before it is read.
async function payButtonOn(payBlock, { edit = (html) => html, timeout = 500, later = null } = {}) {
  const html = edit(fixture("checkout")
    .replace("<form data-next-checkout", `${OUTSIDE}<form data-next-checkout`)
    .replace('<button type="submit">Complete order</button>', payBlock));
  const { context, page } = await open("/checkout/", html);
  try {
    page.setDefaultTimeout(timeout);
    const { button } = await hooks.findPayButton(page);
    if (later) await page.evaluate(later);
    return await button.evaluate((element) => element.textContent || element.value);
  } finally {
    await context.close();
  }
}

// A typed button in another form, open or closed, is no pay button.
const TYPED_APPLY = (html) => html.replace("<button>Apply</button>", '<button type="submit">Apply</button>');
const CLOSED_POPUP = (html) => html.replace('<form id="newsletter">', '<form id="newsletter" style="display:none"><button type="submit">Subscribe</button>');
const PAY_NOW = '<button type="submit">Pay now</button>';

for (const [name, payBlock, expected, edit] of [
  ["the guide's plain button", PAY, "Complete order"],
  ["the plain button among a checkout's other buttons", `${OTHER_BUTTONS}${COUPON_BOX}${PAY}`, "Complete order"],
  ["a plain button after a consent checkbox named like a promo code", `<label><input type="checkbox" name="promo_emails"> Offers</label>${PAY}`, "Complete order"],
  ["a typed pay button, before any plain one", '<button>Show summary</button><button type="submit">Pay now</button>', "Pay now"],
  ["a marked pay button, before any plain one", '<button>Show summary</button><button os-checkout-payment="combo">Pay now</button>', "Pay now"],
  ["the plain button, below a coupon form with a typed one", PAY, "Complete order", TYPED_APPLY],
  ["the plain button, below a closed popup with a typed one", PAY, "Complete order", CLOSED_POPUP],
  ["the plain button, below the typed button of a discount-code pair", `<input data-next-coupon="input"><button type="submit" data-next-coupon="apply">Apply</button>${PAY}`, "Complete order"],
  ["the plain button, below a typed one in the checkout's own discount-code block", `<div data-next-coupon><input name="coupon"><button type="submit">Apply</button></div>${PAY}`, "Complete order"],
  ["a typed pay button, below a coupon form with a typed one", PAY_NOW, "Pay now", TYPED_APPLY],
  ["a marked pay button, below a coupon form with a typed one", PAY.replace(">", ' os-checkout-payment="combo">'), "Complete order", TYPED_APPLY],
  ["a typed pay button outside every form", "", "Pay now", (html) => html.replace("<button>Menu</button>", PAY_NOW)],
  ["a typed pay button on a page that marks no form as the checkout", PAY_NOW, "Pay now", (html) => html.replace("<form data-next-checkout", "<form")],
]) {
  browserTest(`SDK 0.5 pay button: ${name} is the one`, async () => {
    assert.equal(await payButtonOn(payBlock, { edit }), expected);
  });
}

for (const [name, payBlock, message] of [
  ["a checkout with none of its own", "", /^Error: no visible pay button on the checkout: .*\. The checkout was not submitted$/],
  ["wallets, actions, options and a coupon block alone", OTHER_BUTTONS, /^Error: no visible pay button/],
  ["a discount-code box's button alone, in any language", COUPON_BOX.replace("Apply", "Anwenden"), /^Error: no visible pay button/],
  ["an Apply button alone, after a code box with no telling name", '<input placeholder="Enter code"><p>One code per order</p><button>Apply</button>', /^Error: no visible pay button/],
  ["a discount-code form nested in the checkout form, which leaves the pay button outside it", `<form data-next-action="applyCoupon"><input data-next-field="code"><button>Apply</button></form>${PAY}`, /^Error: no visible pay button/],
  ["a button that does not submit", '<button type="button">Complete order</button>', /^Error: no visible pay button/],
  ["a hidden plain button", '<button style="display:none">Complete order</button>', /^Error: no visible pay button/],
  ["a hidden typed pay button beside another plain button", '<button>Show summary</button><button type="submit" style="display:none">Pay now</button>', /^Error: no visible pay button/],
  ["a hidden plain pay button beside another plain button", '<button>Show summary</button><button style="display:none">Complete order</button>', /^Error: the checkout form has 2 plain buttons \("Show summary", "Complete order"\) and nothing says which one pays/],
  ["two plain buttons", `<button>Show summary</button>${PAY}`, /^Error: the checkout form has 2 plain buttons \("Show summary", "Complete order"\) and nothing says which one pays; add type="submit" to the pay button\. The checkout was not submitted$/],
]) {
  browserTest(`SDK 0.5 pay button: ${name} is refused by name`, async () => {
    await assert.rejects(() => payButtonOn(payBlock), message);
  });
}

// The page can change before the click, as when a cart bar appears on scroll.
browserTest("SDK 0.5 pay button: a button that turns up above it later does not take its place", async () => {
  const bar = '<div id="bar" hidden><button data-next-action="removeItem">Remove</button></div>';
  assert.equal(await payButtonOn(`${bar}${PAY}`, { later: () => { document.querySelector("#bar").hidden = false; } }), "Complete order");
  assert.equal(await payButtonOn(`<div id="bar"></div>${PAY}`, { later: () => { document.querySelector("#bar").innerHTML = '<button data-next-action="removeItem">Remove</button>'; } }), "Complete order");
});

// 0.4.x markup keeps the old rule: only a typed or marked button pays, and one
// the page adds late is waited for.
browserTest("a checkout form in 0.4.x markup never pays with a plain button", async () => {
  const older = (html) => html.replace(/ data-next-go="[^"]*"/, "").replaceAll("data-next-field=", "data-next-checkout-field=");
  await assert.rejects(() => payButtonOn(PAY, { edit: older }), /^Error: no visible pay button/);
  const late = `<button>Show summary</button><div id="late"></div><script>setTimeout(() => { document.querySelector("#late").innerHTML = '<button type="submit">Pay now</button>'; }, 400);</script>`;
  assert.equal(await payButtonOn(late, { edit: older, timeout: 5000 }), "Pay now");
});

const UPSELL_SDK = `document.documentElement.setAttribute("data-next-ready", "");
document.querySelector('[data-next-action="acceptUpsell"]').addEventListener("click", async () => {
  await fetch("/api/v1/orders/${REF}/upsells/", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
  location.href = "/receipt/?ref_id=${REF}";
});
document.querySelector('[data-next-action="skipUpsell"]').addEventListener("click", () => { location.href = "/receipt/?ref_id=${REF}"; });`;

browserTest("SDK 0.5: the upsell step clicks data-next-action=\"acceptUpsell\" and sees the order upsell posted", async () => {
  const { context, page, posts } = await open("/upsell/", withSdk(fixture("upsell"), UPSELL_SDK));
  try {
    const step = await hooks.clickUpsellPath(page, "accept");
    assert.equal(step.error, undefined);
    assert.equal(step.clicked, true);
    assert.equal(posts.length, 1);
    assert.equal(step.api_response_seen, true);
    assert.match(step.final_url, /\/receipt\/\?ref_id=/);
  } finally {
    await context.close();
  }
});

// The stand-in's model lists the offer as `model`; its accept posts `posted`.
browserTest("SDK 0.5: the offer an accept is judged by is read from the SDK's model, or from the accept when the model leaves a package unnamed", async () => {
  const PICKED = [{ package_id: "7", quantity: 2 }];
  for (const [name, model, posted, expected, edit = (html) => html] of [
    ["the model, spelled as the SDK does", [{ package_id: 7, quantity: 2 }], [{ package_id: 9, quantity: 1 }], PICKED],
    ["the model, when the button keeps its older action too", [{ package_id: 7, quantity: 2 }], [{ package_id: 9, quantity: 1 }], PICKED, (html) => html
      .replace('data-next-action="acceptUpsell"', 'data-next-upsell-action="add" data-next-action="acceptUpsell"')
      .replace("<body", '<body data-next-upsell="offer" data-next-package-id="3"')],
    ["the model, spelled packageId", [{ packageId: 7, quantity: 2 }], [{ package_id: 9, quantity: 1 }], PICKED],
    ["a line without an id", [{ quantity: 1 }], [{ package_id: 7, quantity: 2 }], PICKED],
    ["one line of two without an id", [{ package_id: 7, quantity: 2 }, { quantity: 1 }], [{ packageId: 7, quantity: 2 }, { packageId: 9 }], [...PICKED, { package_id: "9", quantity: 1 }]],
    ["no id anywhere", [{ quantity: 1 }], [{ quantity: 1 }], []],
  ]) {
    const sdk = `window.next = { query: async () => (${JSON.stringify(model)}) };${UPSELL_SDK.replace('body: "{}"', () => `body: '${JSON.stringify({ lines: posted })}'`)}`;
    const { context, page } = await open("/upsell/", edit(withSdk(fixture("upsell"), sdk)));
    try {
      const step = await hooks.clickUpsellPath(page, "accept");
      assert.deepEqual(step[hooks.SDK_OFFER_LINES], expected, name);
      assert.deepEqual(step.expected_items, [], name);
    } finally {
      await context.close();
    }
  }
});

browserTest("SDK 0.5: acceptUpsell and skipUpsell count as the rendered upsell controls", async () => {
  const { context, page } = await open("/upsell/", withSdk(fixture("upsell"), UPSELL_SDK));
  try {
    const rows = await hooks.renderedUpsellControlAssertions(page, {
      page_id: "upsell",
      page_type: "upsell",
      url: `${ORIGIN}/upsell/`,
      expected_accept_url: `${ORIGIN}/receipt/`,
      expected_decline_url: `${ORIGIN}/receipt/`,
    });
    assert.deepEqual(rows.map((row) => [row.status, row.evidence.selector]), [
      ["pass", '[data-next-action="acceptUpsell"]'],
      ["pass", '[data-next-action="skipUpsell"]'],
    ]);
  } finally {
    await context.close();
  }
});
