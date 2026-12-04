// Real-browser proof that a checkout built from bundle cards is ordered as the
// page shows it. A starter-shaped bundle card declares its package and the
// per-package quantity only in data-next-bundle-items (bundle-2x is package 1
// at quantity 2); its own data-next-bundle-id is not a package. Each case
// serves fixtures/qa-bundle-order/checkout.html from a local HTTP server and
// drives `runBrowserTestOrders`, the path `qa run --test-order` takes, with
// the SDK replaced by the fixture's inline stand-in. The Campaigns API answers
// on campaigns.apps.localhost, which Chromium resolves to loopback, so nothing
// leaves the machine.
//
// Chromium is not part of `npm ci --ignore-scripts`, so the whole file skips
// when it cannot launch locally. The browser CI lane requires Chromium.

import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";

import { runBrowserTestOrders, __qaBrowserTestHooks } from "./qa-browser.mjs";

const FIXTURE = new URL("../fixtures/qa-bundle-order/checkout.html", import.meta.url).pathname;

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

// Package 1 is one purifier, package 3 the same purifier in a two-pack,
// package 2 the filter the order bump adds, and package 4 a stand only a kit
// card carries.
const PACKAGES = [
  { ref_id: 1, qty: 1, price: "20.00", price_total: "20.00", product_sku: "DEMO-PURIFIER", product_id: 101, product_variant_id: 201, product_title: "Demo Purifier" },
  { ref_id: 2, qty: 1, price: "5.00", price_total: "5.00", product_sku: "DEMO-FILTER", product_id: 102, product_variant_id: 202, product_title: "Demo Filter" },
  { ref_id: 3, qty: 2, price: "19.00", price_total: "38.00", product_sku: "DEMO-PURIFIER", product_id: 101, product_variant_id: 201, product_title: "Demo Purifier" },
  { ref_id: 4, qty: 1, price: "7.00", price_total: "7.00", product_sku: "DEMO-STAND", product_id: 104, product_variant_id: 204, product_title: "Demo Stand" },
];

// Adds one more bundle card to the swap-mode selector, after the 3x tier.
const addCard = (html, card) => html.replace(/\n {4}<\/div>\n {2}<\/div>\n {2}<aside/, `\n      ${card}\n    </div>\n  </div>\n  <aside`);

const KIT_CARD = `<div data-next-bundle-card data-next-bundle-id="bundle-kit" data-next-bundle-items='[{"packageId":1,"quantity":2},{"packageId":4,"quantity":1}]' role="button" class="os-card"><div class="os-card__content" data-next-package-id="1">2x Demo Purifier + Stand</div></div>`;

const BUNDLE_SELECTOR = '<div data-next-bundle-selector data-next-selector-id="main" data-next-selection-mode="swap" data-next-include-shipping="true" class="os-option">';

const PLAIN_CARDS = `<div class="os-cards__vertical">
      <div data-next-selector-card data-next-package-id="1" data-next-selected="true" role="button" class="os-card next-selected">1x Demo Purifier</div>
      <div data-next-selector-card data-next-package-id="3" role="button" class="os-card">2x Demo Purifier</div>
    </div>`;

// Plain cards each in their own wrapper, with no selector container at all.
const WRAPPED_PLAIN_CARDS = `<div class="os-cards">
    <div class="os-card-wrap"><div data-next-selector-card data-next-package-id="1" data-next-selected="true" role="button" class="os-card next-selected">1x Demo Purifier</div></div>
    <div class="os-card-wrap"><div data-next-selector-card data-next-package-id="3" role="button" class="os-card">2x Demo Purifier</div></div>
  </div>`;

// After the 2x card is first clicked, the selector re-renders every card
// node and adds the kit card.
const RERENDER_SCRIPT = `<script>
document.addEventListener("click", function (event) {
  if (!event.target.closest('[data-next-bundle-id="bundle-2x"]') || document.querySelector('[data-next-bundle-id="bundle-kit"]')) return;
  var list = document.querySelector(".os-cards__vertical");
  list.innerHTML = list.innerHTML + ${JSON.stringify(KIT_CARD)};
});
</script>`;

const BUMP = '<div data-next-toggle-card data-next-package-id="2" class="bump os-card">Add a spare filter (package 2)</div>';

const REVEAL_SCRIPT = `<script>
document.querySelector("[data-checkout-reveal-trigger]").addEventListener("click", function () {
  var form = document.querySelector(".checkout-form--reveal");
  form.classList.add("is-revealed");
  form.querySelector("[data-checkout-reveal-panel]").removeAttribute("inert");
});
</script>`;

// Page rewrites, one per variant the cases need.
const VARIANTS = {
  // The starter bundle-selector partial: package id repeated on an inner node.
  starter: (html) => html,
  // Cards whose package identity is data-next-bundle-items alone.
  "items-only": (html) => html.replace(/ class="os-card__content" data-next-package-id="1"/g, ' class="os-card__content"'),
  // No card carries two units of package 1.
  "no-2x": (html) => html.replace(/\n\s*<div data-next-bundle-card data-next-bundle-id="bundle-2x"[\s\S]*?<\/div>\n\s*<\/div>/, ""),
  // A card for the two-pack package 3 in the same selector.
  pack: (html) => addCard(html, `<div data-next-bundle-card data-next-bundle-id="bundle-pack" data-next-bundle-items='[{"packageId":3,"quantity":1}]' role="button" class="os-card"><div class="os-card__content" data-next-package-id="3">Two-pack</div></div>`),
  // A kit card declaring two items: two purifiers and the stand.
  kit: (html) => addCard(html, KIT_CARD),
  // The kit card appears only once the 2x card has been clicked.
  rerender: (html) => html.replace("</body>", `${RERENDER_SCRIPT}\n</body>`),
  // Only the 2x and 3x tiers, with the 3x tier preselected.
  "2x-3x": (html) => html
    .replace(/\n\s*<div data-next-bundle-card data-next-bundle-id="bundle-1x"[\s\S]*?<\/div>\n\s*<\/div>/, "")
    .replace('data-next-bundle-id="bundle-3x"', 'data-next-bundle-id="bundle-3x" data-next-selected="true"'),
  // A plain package-card checkout: no bundle cards at all, in the SDK's
  // [data-next-cart-selector].
  plain: (html) => html
    .replace(BUNDLE_SELECTOR, '<div data-next-cart-selector data-next-selection-mode="swap" class="os-option">')
    .replace(/<div class="os-cards__vertical">[\s\S]*?\n {4}<\/div>/, PLAIN_CARDS),
  // Plain package cards in separate wrappers and no selector container.
  "plain-wrapped": (html) => html.replace(/<div data-next-bundle-selector[\s\S]*?\n {2}<\/div>\n {2}<aside/, `${WRAPPED_PLAIN_CARDS}\n  <aside`),
  // A checkout reveal, as a starter family ships it: the order bump and the
  // form sit in a panel that is inert and parked off-screen until the
  // "Add to Cart" reveal button is clicked.
  reveal: (html) => html
    .replace(/\n {4}<div data-next-toggle-card[^\n]*<\/div>/, "")
    .replace("<form data-fixture-checkout>", `<div class="checkout-form checkout-form--reveal"><button type="button" data-checkout-reveal-trigger>Add to Cart</button><div class="checkout-reveal__panel" data-checkout-reveal-panel inert>${BUMP}<form data-fixture-checkout>`)
    .replace("</form>", "</form></div></div>")
    .replace("</style>", ".checkout-form--reveal:not(.is-revealed) .checkout-reveal__panel{position:absolute;left:-99999px}</style>")
    .replace("</body>", `${REVEAL_SCRIPT}\n</body>`),
};

const RECEIPT = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Receipt</title></head>
<body><main><h1>Thank you</h1><div data-next-order-items>Order received.</div></main>
<script>
fetch("/api/v1/orders/" + encodeURIComponent(new URLSearchParams(location.search).get("ref_id")) + "/")
  .then(function (response) { return response.json(); })
  .then(function (order) {
    var receipt = document.querySelector("[data-next-order-items]");
    receipt.textContent = "";
    order.lines.forEach(function (line) {
      var row = document.createElement("div");
      row.setAttribute("data-next-order-item", "");
      row.textContent = line.product_title + " x" + line.quantity;
      receipt.appendChild(row);
    });
  });
</script></body></html>`;

async function serve() {
  const html = await readFile(FIXTURE, "utf8");
  const orders = [];
  const carts = [];
  const server = createServer(async (request, response) => {
    const url = new URL(request.url, "http://localhost");
    const send = (status, body, type = "text/html; charset=utf-8") => {
      response.writeHead(status, { "content-type": type, "access-control-allow-origin": "*" });
      response.end(body);
    };
    if (request.method === "GET" && url.pathname === "/api/v1/campaigns/") {
      return send(200, JSON.stringify({ name: "Demo campaign", currency: "USD", packages: PACKAGES }), "application/json");
    }
    if (request.method === "POST" && /^\/api\/v1\/orders\/?$/.test(url.pathname)) {
      let raw = "";
      for await (const chunk of request) raw += chunk;
      const posted = JSON.parse(raw || "{}");
      carts.push((posted.lines || []).map((line) => `${line.packageId}:${line.quantity}`));
      const lines = (posted.lines || []).map((line) => {
        const pkg = PACKAGES.find((candidate) => String(candidate.ref_id) === String(line.packageId));
        return {
          product_title: pkg.product_title,
          product_sku: pkg.product_sku,
          product_id: pkg.product_id,
          variant_id: pkg.product_variant_id,
          quantity: pkg.qty * line.quantity,
          price_incl_tax: (Number(pkg.price_total) * line.quantity).toFixed(2),
          // The platform tags a checkout order bump is_upsell.
          is_upsell: pkg.ref_id === 2,
        };
      });
      const order = {
        ref_id: `ref-${orders.length + 1}`,
        number: `${1000 + orders.length + 1}`,
        is_test: true,
        currency: "USD",
        total_incl_tax: lines.reduce((sum, line) => sum + Number(line.price_incl_tax), 0).toFixed(2),
        lines,
      };
      orders.push(order);
      return send(201, JSON.stringify(order), "application/json");
    }
    if (request.method === "GET" && /^\/api\/v1\/orders\/[^/]+\/?$/.test(url.pathname)) {
      const order = orders.find((candidate) => url.pathname.includes(candidate.ref_id));
      return order ? send(200, JSON.stringify(order), "application/json") : send(404, "{}", "application/json");
    }
    if (url.pathname === "/x/receipt/") return send(200, RECEIPT);
    const checkout = /^\/x\/([a-z0-9-]+)\/checkout\/$/.exec(url.pathname);
    if (checkout && VARIANTS[checkout[1]]) return send(200, VARIANTS[checkout[1]](html));
    return send(404, "not found");
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  return {
    port: server.address().port,
    orders,
    carts,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}

// The Campaigns API is served on the same port under a campaigns.apps host,
// so the runner captures its packages the way it captures the SDK's call.
async function runVariant(variant, flags, { packages } = {}) {
  const server = await serve();
  const base = `http://127.0.0.1:${server.port}`;
  const topologies = [{
    funnel_id: "default",
    funnel_name: "Default",
    pages: [
      { page_id: "checkout", page_type: "checkout", order: 1, url: `${base}/x/${variant}/checkout/`, expected_next_url: `${base}/x/receipt/`, ...(packages ? { packages } : {}) },
      { page_id: "receipt", page_type: "receipt", order: 2, url: `${base}/x/receipt/` },
    ],
  }];
  try {
    const result = await runBrowserTestOrders(topologies, {
      "test-order": "checkout",
      "step-timeout-ms": 20000,
      "order-timeout-ms": 90000,
      "browser-timeout": 10000,
      ...flags,
    }, `qa-bundle-order-${variant}`);
    const order = result.orders[0];
    const steps = Object.fromEntries((order?.evidence?.steps || []).map((entry) => [entry.step, entry]));
    const parity = result.assertions.find((entry) => entry.id.startsWith("browser-order-display-parity:"));
    return { result, order, steps, parity, posted: server.orders.map((entry) => entry.lines), carts: server.carts };
  } finally {
    await server.close();
  }
}

const orderedUnits = (lines, sku) => lines.filter((line) => line.product_sku === sku).reduce((sum, line) => sum + line.quantity, 0);

const available = await chromiumAvailable();
const browserTest = available ? test : test.skip;
if (!available) {
  test.skip("Playwright Chromium is unavailable; browser-backed bundle-order proof skipped (run `npm run qa:install-browser`)", () => {});
}

browserTest("--select-package 1:2 selects the two-unit bundle card by its data-next-bundle-items and the order reconciles clean", async () => {
  const { steps, parity, posted } = await runVariant("items-only", { "select-package": "1:2" });

  assert.equal(steps.selected_bundle.status, "ok", steps.selected_bundle.error);
  assert.match(steps.selected_bundle.detail, /1:2 via \[data-next-bundle-id="bundle-2x"\]/);
  assert.equal(posted.length, 1, "exactly one order was posted");
  assert.equal(orderedUnits(posted[0], "DEMO-PURIFIER"), 2);
  assert.equal(parity.status, "pass", parity.actual);
  // The card's bundle id is not a package the order could carry.
  assert.deepEqual(parity.evidence.displayed_package_ids, ["1"]);
  assert.deepEqual(parity.evidence.missing, []);
  assert.equal(parity.evidence.unresolved_lines, undefined);
});

browserTest("--cart 1:2 against bundle cards selects the two-unit card, orders two units and reconciles clean", async () => {
  const { steps, order, parity, posted } = await runVariant("starter", { cart: "1:2" });

  assert.equal(steps.selected_bundle.status, "ok", steps.selected_bundle.error);
  assert.equal(posted.length, 1, "exactly one order was posted");
  assert.equal(orderedUnits(posted[0], "DEMO-PURIFIER"), 2, "the order carries the two units --cart asked for");
  assert.deepEqual(order.cart_state.packages.map((entry) => entry.quantity), [2]);
  assert.equal(parity.status, "pass", parity.actual);
  assert.deepEqual(parity.evidence.displayed_package_ids, ["1"]);
});

browserTest("--cart 1:2 when no card carries two units: the one-unit order fails the display-parity row by quantity", async () => {
  const { parity, posted } = await runVariant("no-2x", { cart: "1:2" });

  assert.equal(posted.length, 1);
  assert.equal(orderedUnits(posted[0], "DEMO-PURIFIER"), 1, "the page could only order one unit");
  assert.equal(parity.status, "fail");
  assert.equal(parity.severity, "blocker");
  assert.match(parity.actual, /package 1 requested 2 unit\(s\) \(1 per package × 2\) but persisted 1/);
  assert.deepEqual(parity.evidence.quantity_mismatches.map((entry) => entry.package_ref_id), ["1"]);
});

browserTest("--cart 1:2,3:1 in a swap-mode selector that keeps only the 3:1 card fails the display-parity row naming 1:2", async () => {
  const { parity, carts } = await runVariant("pack", { cart: "1:2,3:1" });

  assert.deepEqual(carts, [["3:1"]], "the package-3 card replaced the two-unit card");
  assert.equal(parity.status, "fail");
  assert.equal(parity.severity, "blocker");
  assert.match(parity.actual, /package 1 requested 2 unit\(s\) \(1 per package × 2\) but the order carries no line for it/);
  assert.deepEqual(parity.evidence.quantity_mismatches.map((entry) => entry.package_ref_id), ["1"]);
});

browserTest("a bare --cart 1 clicks the first rendered card carrying package 1, as before", async () => {
  const { steps, parity, carts } = await runVariant("2x-3x", { cart: "1" });

  assert.equal(steps.selected_bundle.status, "ok", steps.selected_bundle.error);
  assert.deepEqual(carts, [["1:2"]], "the 2x card, first in document order, replaced the preselected 3x card");
  assert.equal(parity.status, "pass", parity.actual);
});

browserTest("--select-package 1:2 with --cart 1:2,2:1 keeps the selected bundle and adds the bump", async () => {
  const { steps, parity, posted } = await runVariant("starter", { "select-package": "1:2", cart: "1:2,2:1" });

  assert.equal(steps.selected_bundle.status, "ok", steps.selected_bundle.error);
  assert.equal(steps.bump_state.detail, "1 bump toggle(s), 1 active");
  assert.equal(posted.length, 1);
  assert.equal(orderedUnits(posted[0], "DEMO-PURIFIER"), 2, "--cart did not re-select the one-unit card");
  assert.equal(orderedUnits(posted[0], "DEMO-FILTER"), 1);
  assert.equal(parity.status, "pass", parity.actual);
  assert.equal(parity.evidence.order_bump_line_count, 1);
});

// --cart beside --select-package: the card --select-package chose stays
// selected, a --cart ref it cannot apply without switching cards is named in
// selected_bundle, and an explicit ref for a package the chosen card does not
// sell must reach the order or fail the display-parity row. A ref for the
// package the chosen card sells, at another quantity, is that named conflict:
// the order is the card's. Same package at the same quantity and a package an
// order bump carries are covered by the case above. A bare ref names no
// quantity and is not judged against the order, with or without
// --select-package.
browserTest("--select-package 1:2 with --cart 1:3 keeps the two-unit card and names the unapplied quantity", async () => {
  const { steps, parity, carts } = await runVariant("starter", { "select-package": "1:2", cart: "1:3" });

  assert.equal(steps.selected_bundle.status, "ok", steps.selected_bundle.error);
  assert.deepEqual(carts, [["1:2"]]);
  assert.match(steps.selected_bundle.detail, /--cart 1:3 not applied: the card --select-package chose declares 1:2/);
  assert.equal(parity.status, "pass", parity.actual);
});

browserTest("--select-package 1:2 with --cart 3:1 in a swap-mode selector does not switch to the package-3 card", async () => {
  const { steps, parity, carts } = await runVariant("pack", { "select-package": "1:2", cart: "3:1" });

  assert.equal(steps.selected_bundle.status, "ok", steps.selected_bundle.error);
  assert.deepEqual(carts, [["1:2"]], "the order is the card --select-package chose");
  assert.match(steps.selected_bundle.detail, /1:2 via \[data-next-bundle-id="bundle-2x"\]/);
  assert.match(steps.selected_bundle.detail, /--cart 3:1 not applied: only another card in the selector --select-package chose carries it/);
  assert.equal(parity.status, "fail");
  assert.deepEqual(parity.evidence.quantity_mismatches.map((entry) => entry.package_ref_id), ["3"]);
});

browserTest("plain package cards: --select-package 3 with --cart 1 does not switch to the package-1 card", async () => {
  const { steps, parity, carts } = await runVariant("plain", { "select-package": "3", cart: "1" });

  assert.equal(steps.selected_bundle.status, "ok", steps.selected_bundle.error);
  assert.deepEqual(carts, [["3:1"]]);
  assert.match(steps.selected_bundle.detail, /--cart 1:1 not applied: only another card in the selector --select-package chose carries it/);
  assert.equal(parity.status, "pass", parity.actual);
});

browserTest("plain package cards each in their own wrapper: --select-package 3 with --cart 1 does not switch to the package-1 card", async () => {
  const { steps, parity, carts } = await runVariant("plain-wrapped", { "select-package": "3", cart: "1" });

  assert.equal(steps.selected_bundle.status, "ok", steps.selected_bundle.error);
  assert.deepEqual(carts, [["3:1"]], "the order is the card --select-package chose");
  assert.match(steps.selected_bundle.detail, /3:1 via \[data-next-selector-card\]\[data-next-package-id="3"\]/);
  assert.match(steps.selected_bundle.detail, /--cart 1:1 not applied: only another card in the selector --select-package chose carries it/);
  assert.equal(parity.status, "pass", parity.actual);
});

browserTest("--select-package 1:2 with --cart for a package no card or control carries names it, keeps the selection and fails the order check", async () => {
  const { steps, parity, carts } = await runVariant("starter", { "select-package": "1:2", cart: "9:1" });

  assert.equal(steps.selected_bundle.status, "ok", steps.selected_bundle.error);
  assert.match(steps.selected_bundle.detail, /--cart 9:1 not applied: no rendered card or control carries it/);
  assert.deepEqual(carts, [["1:2"]]);
  assert.equal(parity.status, "fail");
  assert.match(parity.actual, /package 9 requested at quantity 1 but the order carries no line for it/);
});

browserTest("a card declaring two items is selected by either item and reconciles every item it declares", async () => {
  const strict = await runVariant("kit", { "select-package": "4:1" });
  assert.equal(strict.steps.selected_bundle.status, "ok", strict.steps.selected_bundle.error);
  assert.match(strict.steps.selected_bundle.detail, /4:1 via \[data-next-bundle-id="bundle-kit"\]/);
  assert.deepEqual(strict.carts.map((lines) => [...lines].sort()), [["1:2", "4:1"]]);
  assert.equal(strict.parity.status, "pass", strict.parity.actual);
  assert.deepEqual([...strict.parity.evidence.displayed_package_ids].sort(), ["1", "4"]);

  const cart = await runVariant("kit", { cart: "4:1" });
  assert.deepEqual(cart.carts.map((lines) => [...lines].sort()), [["1:2", "4:1"]]);
  assert.equal(cart.parity.status, "pass", cart.parity.actual);
});

browserTest("--cart reads the cards again for each ref, so a card a re-render added is selected", async () => {
  const { steps, parity, carts } = await runVariant("rerender", { cart: "1:2,4:1" });

  assert.equal(steps.selected_bundle.status, "ok", steps.selected_bundle.error);
  assert.deepEqual(carts.map((lines) => [...lines].sort()), [["1:2", "4:1"]], "the kit card the re-render added was clicked");
  assert.equal(parity.status, "pass", parity.actual);
});

browserTest("every selected bundle card's items are collected and reconciled, past the tenth card", async () => {
  const { checkoutDisplayEvidence, reconcileOrderAgainstDisplay } = __qaBrowserTestHooks;
  const refs = Array.from({ length: 11 }, (_, index) => String(index + 1));
  const { chromium } = await import("playwright");
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    // Eleven selectors, each with its one card selected. The summary renders
    // rows for the first ten packages only.
    await page.setContent(`<main>
      ${refs.map((ref) => `<div data-next-bundle-selector><div data-next-bundle-card data-next-bundle-id="bundle-${ref}" data-next-bundle-items='[{"packageId":${ref},"quantity":1}]' data-next-selected="true">Item ${ref}</div></div>`).join("\n")}
      <aside data-next-cart-summary><div data-summary-lines>${refs.slice(0, 10).map((ref) => `<div data-package-id="${ref}">Item ${ref}</div>`).join("")}</div></aside>
    </main>`);
    const display = await checkoutDisplayEvidence(page);
    assert.deepEqual(display.selected_bundle_items.map((card) => card.bundle_id), refs.map((ref) => `bundle-${ref}`));

    const events = { responses: [{ body: { packages: refs.map((ref) => ({ ref_id: Number(ref), qty: 1, product_sku: `DEMO-${ref}` })) } }] };
    const lines = refs.slice(0, 10).map((ref) => ({ title: `Item ${ref}`, quantity: 1, sku: `DEMO-${ref}` }));
    const reconciliation = reconcileOrderAgainstDisplay({ lines, display, events });
    assert.equal(reconciliation.ok, false);
    assert.deepEqual(reconciliation.missing, ["11"], "the eleventh selected card's package was never charged");
  } finally {
    await browser.close();
  }
});

browserTest("control: a plain package-card checkout selects, adds the bump and reconciles as before", async () => {
  const { steps, parity, posted } = await runVariant("plain", { "select-package": "3", cart: "2" });

  assert.equal(steps.selected_bundle.status, "ok", steps.selected_bundle.error);
  assert.equal(
    steps.selected_bundle.detail,
    'selected requested package card(s): 3:1 via [data-next-selector-card][data-next-package-id="3"], [data-next-package-id="3"]',
  );
  assert.equal(steps.bump_state.detail, "1 bump toggle(s), 1 active");
  assert.equal(posted.length, 1);
  assert.equal(orderedUnits(posted[0], "DEMO-PURIFIER"), 2);
  assert.equal(orderedUnits(posted[0], "DEMO-FILTER"), 1);
  assert.equal(parity.status, "pass", parity.actual);
  assert.deepEqual(parity.evidence.displayed_package_ids, ["3", "2"]);
  assert.deepEqual(parity.evidence.matched_quantities, [{ package_ref_id: "3", unit_quantity: 2, purchase_multiplier: 1, persisted_quantity: 2 }]);
});

browserTest("a checkout reveal: --cart orders the bump that sits behind the \"Add to Cart\" reveal, with or without --select-package", async () => {
  for (const flags of [{ cart: "1:1,2:1" }, { "select-package": "1:1", cart: "1:1,2:1" }]) {
    const { steps, parity, carts } = await runVariant("reveal", flags);

    assert.equal(steps.selected_bundle.status, "ok", steps.selected_bundle.error);
    assert.equal(steps.bump_state.detail, "1 bump toggle(s), 1 active", JSON.stringify(flags));
    assert.deepEqual(carts.map((lines) => [...lines].sort()), [["1:1", "2:1"]], JSON.stringify(flags));
    assert.equal(parity.status, "pass", parity.actual);
  }
});

browserTest("--test-order tiers with --cart 1:1,2:1: every tier orders its own card plus the bump and reconciles clean", async () => {
  // The checkout declares the three tiers of package 1 and the bump, package 2.
  const packages = [{ ref_id: "1", qty: 1 }, { ref_id: "1", qty: 2 }, { ref_id: "1", qty: 3 }, { ref_id: "2", qty: 1, is_order_bump: true }];
  const { result, carts } = await runVariant("starter", { "test-order": "tiers", cart: "1:1,2:1" }, { packages });

  assert.deepEqual(carts.map((lines) => [...lines].sort()), [["1:1", "2:1"], ["1:2", "2:1"], ["1:3", "2:1"]]);
  const parity = result.assertions.filter((entry) => entry.id.startsWith("browser-order-display-parity:"));
  assert.equal(parity.length, 3);
  for (const row of parity) assert.equal(row.status, "pass", `${row.id}: ${row.actual}`);
});

// SDK 0.5 renders the summary as data-next-each="cart.lines": the <template>
// stays in place and each line's copy follows it, with no package id on the
// copy. The page below is that rendered state, with `next.query` answering
// the cart's lines the way 0.5.2 does.
async function cartLinesDisplay(lines, copies, templateBody = '<div class="line"><span data-next-query="product_title"></span></div>') {
  const { checkoutDisplayEvidence } = __qaBrowserTestHooks;
  const { chromium } = await import("playwright");
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.setContent(`<main>
      <div data-next-each="cart.lines"><template>${templateBody}</template>${copies.join("")}</div>
      <p>Total <span data-next-query="cart.total">$139.00</span></p>
    </main>
    <script>window.next = { query: async (path) => (path === "cart.lines" ? ${JSON.stringify(lines)} : null) };</script>`);
    return await checkoutDisplayEvidence(page);
  } finally {
    await browser.close();
  }
}

browserTest("an SDK 0.5 cart.lines summary takes each row's package from the cart line it renders", async () => {
  const { reconcileOrderAgainstDisplay } = __qaBrowserTestHooks;
  const display = await cartLinesDisplay(
    [{ package_id: 3, quantity: 2 }, { package_id: 2, quantity: 1 }],
    ['<div class="line">Purifier</div>', '<div class="line">Filter</div>'],
  );
  assert.equal(display.summary_present, true);
  assert.deepEqual(display.summary_rows, [{ package_id: "3", text: "Purifier" }, { package_id: "2", text: "Filter" }]);

  const events = { responses: [{ body: { packages: [{ ref_id: 3, qty: 2, product_sku: "DEMO-3" }, { ref_id: 2, qty: 1, product_sku: "DEMO-2" }, { ref_id: 9, qty: 1, product_sku: "DEMO-9" }] } }] };
  const lines = [{ title: "Purifier", quantity: 2, sku: "DEMO-3" }, { title: "Filter", quantity: 1, sku: "DEMO-2" }, { title: "Stray", quantity: 1, sku: "DEMO-9" }];
  const reconciliation = reconcileOrderAgainstDisplay({ lines, display, events });
  assert.equal(reconciliation.comparable, true);
  assert.equal(reconciliation.ok, false, "a charged line the summary never showed is caught");
});

browserTest("an SDK 0.5 cart.lines template with two root nodes pairs each pair of copies with one line", async () => {
  const display = await cartLinesDisplay(
    [{ package_id: 3 }, { package_id: 2 }],
    ["<dt>Purifier</dt>", "<dd>$99</dd>", "<dt>Filter</dt>", "<dd>$40</dd>"],
    "<dt></dt><dd></dd>",
  );
  assert.deepEqual(display.summary_rows.map((row) => row.package_id), ["3", "2"]);
  assert.equal(display.summary_rows[0].text, "Purifier $99");
});

browserTest("SDK 0.5 cart.lines copies that do not match the cart's lines are not guessed at", async () => {
  const { reconcileOrderAgainstDisplay } = __qaBrowserTestHooks;
  const display = await cartLinesDisplay([{ package_id: 3 }], ['<div class="line">Purifier</div>', '<div class="line">Filter</div>']);
  assert.deepEqual(display.summary_rows.map((row) => row.package_id), [null, null]);
  assert.deepEqual(display.cart_lines_unpaired, [{ rendered_nodes: 2, nodes_per_line: 1, sdk_line_count: 1 }]);
  const reconciliation = reconcileOrderAgainstDisplay({ lines: [], display, events: null });
  assert.equal(reconciliation.comparable, false);
  assert.match(reconciliation.reason, /cart\.lines" summary could not be paired with the SDK's cart lines: 2 rendered node\(s\) for 1 cart line\(s\)/);
  assert.doesNotMatch(reconciliation.reason, /per-row data-package-id is required/);
});
