// Real-browser proof for the typed-card runner's cart entry step and
// empty-cart guard (campaigns-os#206, runner half). Each case serves one of
// the fixtures under fixtures/qa-cart-entry/ from a local HTTP server and
// drives the actual `runBrowserTestOrders` entry point through Playwright
// Chromium — the same code path `qa run --test-order` takes, with the SDK
// replaced by the fixture shim.
//
// Chromium is not part of `npm ci --ignore-scripts`, so the whole file skips
// when it cannot launch locally. The browser CI lane requires Chromium. The browser-free halves of the same logic are
// covered unconditionally in qa-cart-entry.test.mjs.

import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

import { __qaBrowserTestHooks, runBrowserTestOrders } from "./qa-browser.mjs";
import { resolveTestOrderTopology } from "./qa-test-order-topology.mjs";

const { classifyTestOrderCreation } = __qaBrowserTestHooks;
const FIXTURES = new URL("../fixtures/qa-cart-entry/", import.meta.url).pathname;

async function chromiumAvailable() {
  try {
    const { chromium } = await import("playwright");
    const browser = await chromium.launch();
    await browser.close();
    return true;
  } catch (error) {
    if (process.env.CAMPAIGNS_OS_REQUIRE_BROWSER === "1") throw error;
    return false;
  }
}

// The card iframes SDK 0.4.41 mounts, in place of the fixtures' iFrame v1
// ones: ids are the Spreedly Checkout SDK's spreedly-hosted-<field>-<suffix>
// and each frame's input carries its own id, as observed live on 0.4.41.
function withNextPaymentCardFields(html) {
  return html
    .replace(/id="spreedly-number-frame-1"/g, 'id="spreedly-hosted-number-k3x9q2"')
    .replace(/id="spreedly-cvv-frame-1"/g, 'id="spreedly-hosted-cvv-k3x9q2"')
    .replace(/&lt;input aria-label=&quot;Card number&quot;&gt;/g, "&lt;input id=&quot;spreedly-hosted-number-input&quot; type=&quot;text&quot;&gt;")
    .replace(/&lt;input aria-label=&quot;CVV&quot;&gt;/g, "&lt;input id=&quot;spreedly-hosted-cvv-input&quot; type=&quot;text&quot;&gt;");
}

// Both generations on one checkout: the iFrame v1 pair stays and the 0.4.41
// pair is added beside it, the page the runner must refuse rather than type
// into whichever frame comes first.
function withBothCardFieldGenerations(html) {
  return html.replace(/(<iframe id="spreedly-cvv-frame-1"[^>]*><\/iframe>)/, (cvv) => `${cvv}
      <iframe id="spreedly-hosted-number-k3x9q2" srcdoc="&lt;input id=&quot;spreedly-hosted-number-input&quot;&gt;"></iframe>
      <iframe id="spreedly-hosted-cvv-k3x9q2" srcdoc="&lt;input id=&quot;spreedly-hosted-cvv-input&quot;&gt;"></iframe>`);
}

const CARD_FIELD_REWRITES = { "next-payment": withNextPaymentCardFields, both: withBothCardFieldGenerations };

// How the card number field misbehaves, injected into checkout. Each acts on
// the number frame's input from the page (srcdoc frames are same-origin):
//   loading         the form carries next-loading-spreedly for 2.5s, and when
//                   it clears the field wipes whatever was typed before, the
//                   way 0.4.41's hosted field drops digits typed before its
//                   script has loaded;
//   drop-once       the first complete number typed is wiped once;
//   always-truncate the field never keeps more than its last four digits;
//   never-ready     the form carries next-loading-spreedly and never drops it,
//                   as when the card script hangs.
const CARD_BEHAVIOURS = {
  loading: `form.classList.add("next-loading-spreedly");
    setTimeout(function () { input.value = ""; form.classList.remove("next-loading-spreedly"); }, 2500);`,
  "drop-once": `var dropped = false;
    input.addEventListener("input", function () {
      if (!dropped && input.value.replace(/\\D/g, "").length >= 16) { dropped = true; setTimeout(function () { input.value = ""; }, 50); }
    });`,
  "never-ready": `form.classList.add("next-loading-spreedly");`,
  "always-truncate": `input.addEventListener("input", function () {
      var digits = input.value.replace(/\\D/g, "");
      if (digits.length > 4) input.value = digits.slice(-4);
    });`,
};

// The SDK still booting when the checkout settles: the shipping country select
// is mounted, and data-next-sdk-loading flips to "false", 3 s after load, as on
// a slow local checkout whose address block stays empty until the SDK fills it.
function withLateSdkBoot(html) {
  const script = `<script>
(function () {
  var select = document.querySelector('[data-next-checkout-field="country"]');
  var parent = select.parentNode, next = select.nextSibling;
  select.remove();
  setTimeout(function () { parent.insertBefore(select, next); document.body.setAttribute("data-next-sdk-loading", "false"); }, 3000);
})();
</script>`;
  return html.replace("<body>", '<body data-next-sdk-loading="true">').replace("</body>", `${script}\n</body>`);
}

function withCardBehaviour(html, behaviour) {
  const script = `<script>
(function () {
  var form = document.querySelector("form[data-fixture-checkout]");
  var frame = document.querySelector('iframe[id^="spreedly-hosted-number"], iframe[id^="spreedly-number-frame"]');
  function attach() {
    var input = frame.contentDocument && frame.contentDocument.querySelector("input");
    if (!input) return setTimeout(attach, 10);
    ${CARD_BEHAVIOURS[behaviour]}
  }
  attach();
})();
</script>`;
  return html.replace("</body>", `${script}\n</body>`);
}

// The campaign's packages, for the pages that load them; the runner records
// what a campaigns.apps URL answers.
const CATALOGUE_PATH = "/campaigns.apps/packages/";

// Serves one fixture under /x/ plus the shim and a fake orders API.
// cardFields "next-payment" serves checkout with SDK 0.4.41's card iframes;
// "both" serves the iFrame v1 and 0.4.41 pairs together. `edit` changes a
// page's HTML before it is served, by page name. `charge` is the quantity the
// orders API charges for a posted line.
async function serveFixture(name, { cardFields = "iframe-v1", cardBehaviour = null, lateSdk = false, edit = {}, charge = (line) => line.quantity } = {}) {
  const dir = join(FIXTURES, name);
  const orders = [];
  // Page-HTML loads by page name: every checkout load is an SDK boot and a
  // page-view fire, so the tests count them.
  const pageLoads = { landing: 0, select: 0, information: 0, shipping: 0, billing: 0, checkout: 0, receipt: 0 };
  const server = createServer(async (request, response) => {
    const url = new URL(request.url, "http://localhost");
    const send = (status, body, type = "text/html; charset=utf-8") => {
      response.writeHead(status, { "content-type": type });
      response.end(body);
    };
    if (request.method === "POST" && /^\/api\/v1\/orders\/?$/.test(url.pathname)) {
      let raw = "";
      for await (const chunk of request) raw += chunk;
      const posted = JSON.parse(raw || "{}");
      const order = {
        ref_id: `ref-${orders.length + 1}`,
        number: `${1000 + orders.length + 1}`,
        is_test: true,
        currency: "USD",
        total_incl_tax: "19.00",
        lines: (posted.lines || []).map((line) => ({ product_title: `Package ${line.packageId}`, product_sku: `PACKAGE-${line.packageId}`, quantity: charge(line), price_incl_tax: "19.00" })),
      };
      orders.push(order);
      return send(201, JSON.stringify(order), "application/json");
    }
    if (request.method === "GET" && /^\/api\/v1\/orders\/[^/]+\/?$/.test(url.pathname)) {
      const order = orders.find((candidate) => url.pathname.includes(candidate.ref_id));
      return order ? send(200, JSON.stringify(order), "application/json") : send(404, "{}", "application/json");
    }
    if (url.pathname === CATALOGUE_PATH) {
      return send(200, JSON.stringify({ packages: [1, 2].map((ref) => ({ ref_id: ref, qty: 1, product_sku: `PACKAGE-${ref}` })) }), "application/json");
    }
    const script = /^\/(sdk-shim|variant-slots)\.js$/.exec(url.pathname);
    if (script) {
      return send(200, await readFile(join(FIXTURES, `${script[1]}.js`)), "text/javascript");
    }
    const page = /^\/x\/(landing|select|information|shipping|billing|checkout|receipt)\/?$/.exec(url.pathname);
    if (page) {
      pageLoads[page[1]] += 1;
      try {
        const html = (edit[page[1]] || ((x) => x))(await readFile(join(dir, `${page[1]}.html`), "utf8"));
        const rewrite = page[1] === "checkout" ? CARD_FIELD_REWRITES[cardFields] : null;
        const rewritten = (lateSdk && page[1] === "checkout" ? withLateSdkBoot : (x) => x)(rewrite ? rewrite(html) : html);
        return send(200, page[1] === "checkout" && cardBehaviour ? withCardBehaviour(rewritten, cardBehaviour) : rewritten);
      } catch {
        return send(404, "not found");
      }
    }
    return send(404, "not found");
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  return {
    base,
    orders,
    pageLoads,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}

function topologies(base, { withLanding = true } = {}) {
  const pages = [
    ...(withLanding
      ? [{ page_id: "landing", page_type: "landing", order: 1, url: `${base}/x/landing/`, expected_next_url: `${base}/x/checkout/` }]
      : []),
    { page_id: "checkout", page_type: "checkout", order: 2, url: `${base}/x/checkout/`, expected_next_url: `${base}/x/receipt/` },
    { page_id: "receipt", page_type: "receipt", order: 3, url: `${base}/x/receipt/` },
  ];
  return [{ funnel_id: "default", funnel_name: "Default", pages }];
}

// The fixtures fire no analytics tag and push no dl_purchase: at its 5 s
// default, --analytics-settle would wait 5 s after the receipt and up to 5 s
// more for a purchase event that never comes. These cases prove cart entry.
const ARGS = Object.freeze({
  "test-order": "checkout",
  "step-timeout-ms": 20000,
  "order-timeout-ms": 90000,
  "browser-timeout": 10000,
  "analytics-settle": 250,
});

// beforeRun reads the served pages through the same server the run drives.
// cardReadyTimeoutMs, when given, replaces the card step's 15 s ready wait
// (the runner's in-process seam).
async function runFixture(name, { withLanding = true, cardFields, cardBehaviour, lateSdk, edit, args = {}, beforeRun = null, cardReadyTimeoutMs } = {}) {
  const server = await serveFixture(name, { cardFields, cardBehaviour, lateSdk, edit });
  try {
    if (beforeRun) await beforeRun(server);
    const result = await runBrowserTestOrders(topologies(server.base, { withLanding }), { ...ARGS, ...args }, `qa-cart-entry-${name}`, { cardReadyTimeoutMs });
    const order = result.orders[0];
    const attemptAssertion = result.assertions.find((entry) => entry.id === "browser-test-order:checkout");
    return { result, order, steps: order?.evidence?.steps || [], assertion: attemptAssertion, server };
  } finally {
    await server.close();
  }
}

const stepsByName = (steps) => Object.fromEntries(steps.map((entry) => [entry.step, entry]));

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
const CONTINUE = '<a href="/x/checkout/">Continue</a>';
const BUY_PICK = '<button data-next-action="addItem" data-next-selector-id="main" data-next-go="/x/checkout/">Buy now</button>';
const ADD_AND_LEAVE = '<button data-next-action="addItem" data-next-package-id="1" data-next-quantity="2" data-next-go="/x/receipt/">Add to cart</button>';
const landingWith = (markup) => ({ landing: (html) => html.replace(/<button type="button" data-next-action="add-to-cart".*<\/button>/, markup) });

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

browserTest("select → checkout, a pick that takes a link above the button off the page: the button itself is pressed, not the offer below it", async () => {
  const cards = TIER("one", [{ packageId: 1, quantity: 1 }]).replace('"2"', '"1"') + TIER("two", [{ packageId: 2, quantity: 1 }]);
  const select = (html) => html
    .replace(/<div class="card[^]*<\/div>/, `<a id="sizes" href="#sizes">Sizes</a>${cards}`)
    .replace("</main>", `<a href="/x/checkout/?forcePackageId=9">Buy a case</a>
      <script>document.querySelectorAll(".card")[1].addEventListener("click", () => document.getElementById("sizes").remove());</script>$&`);
  const { steps, server } = await runMultiStep("select-bundle-entry", selectTopologies, { "select-package": "2" }, { select });
  assert.equal(stepsByName(steps).entered_via_landing.evidence.control_text, "Checkout now");
  assert.deepEqual(orderedLines(server), [[["Package 2", 1]]]);
});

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
