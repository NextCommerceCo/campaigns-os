// Shared by the browser tests of the cart entry step
// (src/qa-cart-entry*.browser.test.mjs): a local server for the pages under
// fixtures/qa-cart-entry/ with a fake orders API, one run against it, and the
// markup more than one file uses. Imported only by those tests; never
// shipped (src/.npmignore).

import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

import { runBrowserTestOrders } from "./qa-browser.mjs";

const FIXTURES = new URL("../fixtures/qa-cart-entry/", import.meta.url).pathname;

export async function chromiumAvailable() {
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
export const CATALOGUE_PATH = "/campaigns.apps/packages/";

// Serves one fixture under /x/ plus the shim and a fake orders API.
// cardFields "next-payment" serves checkout with SDK 0.4.41's card iframes;
// "both" serves the iFrame v1 and 0.4.41 pairs together. `edit` changes a
// page's HTML before it is served, by page name. `charge` is the quantity the
// orders API charges for a posted line.
export async function serveFixture(name, { cardFields = "iframe-v1", cardBehaviour = null, lateSdk = false, edit = {}, charge = (line) => line.quantity } = {}) {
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

export function topologies(base, { withLanding = true } = {}) {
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
export const ARGS = Object.freeze({
  "test-order": "checkout",
  "step-timeout-ms": 20000,
  "order-timeout-ms": 90000,
  "browser-timeout": 10000,
  "analytics-settle": 250,
});

// beforeRun reads the served pages through the same server the run drives.
// cardReadyTimeoutMs, when given, replaces the card step's 15 s ready wait
// (the runner's in-process seam).
export async function runFixture(name, { withLanding = true, cardFields, cardBehaviour, lateSdk, edit, args = {}, beforeRun = null, cardReadyTimeoutMs } = {}) {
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

export const stepsByName = (steps) => Object.fromEntries(steps.map((entry) => [entry.step, entry]));
export const orderedLines = (server) => server.orders.map((order) => order.lines.map((entry) => [entry.product_title, entry.quantity]));

// Multi-step checkout (campaigns-os#641). The topologies are the shapes
// extractTopologies emits for a v5 spec: page_type is the spec type.
export function selectTopologies(base) {
  return [{ funnel_id: "default", funnel_name: "Default", pages: [
    { page_id: "select", page_type: "select", order: 1, is_entry: true, url: `${base}/x/select/`, expected_next_url: `${base}/x/checkout/` },
    { page_id: "checkout", page_type: "checkout", order: 2, url: `${base}/x/checkout/`, expected_next_url: `${base}/x/receipt/` },
    { page_id: "receipt", page_type: "receipt", order: 3, url: `${base}/x/receipt/` },
  ] }];
}

export function threeStepTopologies(base) {
  return [{ funnel_id: "default", funnel_name: "Default", pages: [
    { page_id: "information", page_type: "checkout_step", order: 1, url: `${base}/x/information/`, expected_next_url: `${base}/x/shipping/` },
    { page_id: "shipping", page_type: "checkout_step", order: 2, url: `${base}/x/shipping/`, expected_next_url: `${base}/x/billing/` },
    { page_id: "billing", page_type: "checkout", order: 3, url: `${base}/x/billing/`, expected_next_url: `${base}/x/receipt/` },
    { page_id: "receipt", page_type: "receipt", order: 4, url: `${base}/x/receipt/` },
  ] }];
}

export async function runMultiStep(name, topologiesFor, args = {}, edit = {}, charge = undefined) {
  const server = await serveFixture(name, { edit, charge });
  try {
    const result = await runBrowserTestOrders(topologiesFor(server.base), { ...ARGS, ...args }, `qa-multi-step-${name}`);
    const order = result.orders[0];
    return { result, order, steps: order?.evidence?.steps || [], server };
  } finally {
    await server.close();
  }
}

// A card of an older select page, as SDK 0.4 reads it.
export const TIER = (id, items) => `<div class="card" data-next-bundle-card data-next-bundle-id="${id}" data-next-bundle-items='${JSON.stringify(items)}'>${id}<b data-next-package-id="2"></b></div>`;

// Landing pages as the SDK 0.5 guide writes them.
export const CONTINUE = '<a href="/x/checkout/">Continue</a>';
export const BUY_PICK = '<button data-next-action="addItem" data-next-selector-id="main" data-next-go="/x/checkout/">Buy now</button>';
export const landingWith = (markup) => ({ landing: (html) => html.replace(/<button type="button" data-next-action="add-to-cart".*<\/button>/, markup) });

// A checkout as the SDK 0.5 guide writes it: a bare data-next-checkout form
// that ends in a plain <button>, which a browser submits the form with.
export const guideCheckout = (html) => html
  .replace("<form data-fixture-checkout>", '<form data-next-checkout data-next-go="/x/receipt/" data-fixture-checkout>')
  .replace('<button type="submit">Complete order</button>', "<button>Complete order</button>");
