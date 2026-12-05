// Real-browser proof that QA reads package.price as the shopper does. The pages
// carry a stand-in for the SDK's product display: it writes the price and adds
// `display-visible`, as the SDK does, after a delay. The page's price reaches
// commercial parity through a real `qa run --browser`, against a local server
// and a stubbed calculate endpoint, so nothing leaves the machine.
//
// Chromium is not part of `npm ci --ignore-scripts`, so the whole file skips
// when it cannot launch locally. The browser CI lane requires Chromium.

import test, { after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { __qaBrowserTestHooks } from "./qa-browser.mjs";
import { __qaNodeTestHooks } from "./qa-node.mjs";

const { readRenderedPackagePrices, recordSdkPriceReads } = __qaBrowserTestHooks;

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
});

async function chromiumAvailable() {
  try {
    await sharedBrowser();
    return true;
  } catch (error) {
    if (process.env.CAMPAIGNS_OS_REQUIRE_BROWSER === "1") throw error;
    return false;
  }
}

const browserTest = (name, body) => test(name, async (t) => {
  if (!await chromiumAvailable()) {
    t.skip("Chromium is not available");
    return;
  }
  await body();
});

function fillAfter(ms, text) {
  return `<script>
    setTimeout(() => {
      for (const node of document.querySelectorAll('[data-fill]')) {
        node.textContent = ${JSON.stringify(text)};
        node.classList.add("display-visible");
      }
    }, ${ms});
  </script>`;
}

async function readFrom(html, options) {
  const page = await (await sharedBrowser()).newPage();
  try {
    await page.setContent(html, { waitUntil: "load" });
    return await readRenderedPackagePrices(page, options);
  } finally {
    await page.close();
  }
}

browserTest("a placeholder the SDK has not filled reads as unfilled, with no text, however plausible it looks", async () => {
  assert.deepEqual(await readFrom(`
    <div data-next-package-id="3"><span data-next-display="package.price" data-next-format="currency">$9.99</span></div>
  `, { timeoutMs: 200 }), [{ binding: "package.price", package_id: 3, filled: false, text: null }]);
});

browserTest("the read waits for a slow fill, so a placeholder still on screen at load is not what it reports", async () => {
  assert.deepEqual(await readFrom(`
    <div data-next-package-id="3"><span data-fill data-next-display="package.price" data-next-format="currency">$9.99</span></div>
    ${fillAfter(400, "$49.99")}
  `, { timeoutMs: 5000 }), [{ binding: "package.price", package_id: 3, filled: true, text: "$49.99" }]);
});

// SDK 0.5 marks no node: it sets data-next-ready on <html> after its first
// render. A node reads as written only when its text is not what the source
// authored there, so a money-shaped fallback ($9.99) is never compared.
const SOURCE_05 = `
    <div data-next-package-id="3"><span data-next-display="package.price" data-next-format="currency">$9.99</span></div>
    <div data-next-bundle-selector data-next-selector-id="upsell-bundle">
      <div data-next-bundle-card data-next-selected="true" data-next-bundle-id="upsell-bundle-2x" data-next-bundle-items='[{"packageId":3,"quantity":2}]'></div>
    </div>
    <span data-next-display="bundle.upsell-bundle.price" data-next-format="currency">&mdash;</span>`;
const sdk05 = (writes) => `${SOURCE_05}<script>setTimeout(() => {
    ${writes ? `document.querySelector('[data-next-display="package.price"]').textContent = "$49.99";
    document.querySelector('[data-next-display="bundle.upsell-bundle.price"]').textContent = "$59.98";` : ""}
    document.documentElement.setAttribute("data-next-ready", "");
  }, 300);</script>`;

browserTest("on a 0.5 page a price the SDK wrote reads as filled, and the read waits for it", async () => {
  assert.deepEqual(await readFrom(sdk05(true), { timeoutMs: 5000, sourceHtml: SOURCE_05 }), [
    { binding: "package.price", package_id: 3, filled: true, text: "$49.99" },
    { binding: "bundle.upsell-bundle.price", package_id: 3, quantity: 2, filled: true, text: "$59.98" },
  ]);
});

browserTest("on a 0.5 page each display is compared with the text authored at that display, not with every text its binding was authored with", async () => {
  // The certified starters author one binding twice with different fallbacks.
  const source = `
    <div data-next-bundle-selector data-next-selector-id="upsell-bundle">
      <div data-next-bundle-card data-next-selected="true" data-next-bundle-id="upsell-bundle-1x" data-next-bundle-items='[{"packageId":3,"quantity":1}]'></div>
    </div>
    <h2><span data-next-display="bundle.upsell-bundle.price" data-next-format="currency">$0.00</span></h2>
    <a><span data-next-display="bundle.upsell-bundle.price" data-next-format="currency">$24.95</span></a>`;
  const claims = await readFrom(`${source}<script>setTimeout(() => {
    document.querySelector("h2 span").textContent = "$24.95";
    document.documentElement.setAttribute("data-next-ready", "");
  }, 300);</script>`, { timeoutMs: 800, sourceHtml: source });
  assert.deepEqual(claims.map((claim) => [claim.filled, claim.text]), [[true, "$24.95"]],
    "the header was written, and the button showing that same value holds the same write, though its source authored it");
  // A binding none of whose displays visibly changed stays unwritten: an
  // unchanged write cannot be told from a skipped node.
  const unchanged = await readFrom(`${source}<script>setTimeout(() => document.documentElement.setAttribute("data-next-ready", ""), 300);</script>`,
    { timeoutMs: 800, sourceHtml: source });
  assert.deepEqual(unchanged.map((claim) => claim.filled), [false]);
  // A display of the binding showing a different text than the write is not covered by it.
  const split = await readFrom(`${source}<script>setTimeout(() => {
    document.querySelector("h2 span").textContent = "$19.99";
    document.documentElement.setAttribute("data-next-ready", "");
  }, 300);</script>`, { timeoutMs: 800, sourceHtml: source });
  assert.deepEqual(split.map((claim) => [claim.filled, claim.text]), [[true, "$19.99"], [false, null]]);
});

browserTest("on a 0.5 page a node still showing its authored fallback is a placeholder, even a money-shaped one", async () => {
  assert.deepEqual((await readFrom(sdk05(false), { timeoutMs: 800, sourceHtml: SOURCE_05 })).map((claim) => [claim.binding, claim.filled, claim.text]), [
    ["package.price", false, null],
    ["bundle.upsell-bundle.price", false, null],
  ]);
  // With no source to compare, nothing on a 0.5 page reads as written.
  assert.deepEqual((await readFrom(sdk05(true), { timeoutMs: 800, sourceHtml: null })).map((claim) => claim.filled), [false, false]);
});

// SDK 0.5 skips a write whose text already matches, so a fallback authored as
// the computed price never changes. Its compare still reads the display's text
// from the Campaign Cart script, and that read marks the display as written.
// Only a read from a /campaign-cart@<ref>/ script counts.
async function readServed(html, sdkUrl, sdkBody, options) {
  const page = await (await sharedBrowser()).newPage();
  try {
    await page.addInitScript(recordSdkPriceReads);
    await page.route("https://funnel.test/**", (route) => route.fulfill({ contentType: "text/html", body: html }));
    await page.route(sdkUrl, (route) => route.fulfill({ contentType: "text/javascript", body: sdkBody }));
    await page.goto("https://funnel.test/upsell/", { waitUntil: "load" });
    return await readRenderedPackagePrices(page, options);
  } finally {
    await page.close();
  }
}

const EQUAL_SOURCE = `
    <div data-next-bundle-selector data-next-selector-id="upsell-bundle">
      <div data-next-bundle-card data-next-selected="true" data-next-bundle-id="upsell-bundle-1x" data-next-bundle-items='[{"packageId":3,"quantity":1}]'></div>
    </div>
    <span data-next-display="bundle.upsell-bundle.price" data-next-format="currency">$29.99</span>
    <div data-next-package-id="4"><span data-next-display="package.price" data-next-format="currency">$9.99</span></div>`;
// Writes like the 0.5 SDK's setText: only when the text differs.
const EQUAL_SDK = `setTimeout(() => {
  const setText = (el, text) => { if (el.textContent !== text) el.textContent = text; };
  setText(document.querySelector('[data-next-display="bundle.upsell-bundle.price"]'), "$29.99");
  document.documentElement.setAttribute("data-next-ready", "");
}, 200);`;

browserTest("on a 0.5 page a fallback the SDK compared and left because it already showed the price reads as filled", async () => {
  const sdkUrl = "https://cdn.jsdelivr.net/gh/NextCommerceCo/campaign-cart@v0.5.2/dist/loader.js";
  const claims = await readServed(`${EQUAL_SOURCE}<script type="module" src="${sdkUrl}"></script>`, sdkUrl, EQUAL_SDK,
    { timeoutMs: 1000, sourceHtml: EQUAL_SOURCE });
  assert.deepEqual(claims.map((claim) => [claim.binding, claim.filled, claim.text]), [
    ["package.price", false, null],
    ["bundle.upsell-bundle.price", true, "$29.99"],
  ], "the bundle price the SDK checked is its value; the package price it never touched stays a placeholder");
});

browserTest("on a 0.5 page a read of a price display by any other script does not mark it filled", async () => {
  const otherUrl = "https://funnel.test/assets/savings.js";
  const claims = await readServed(`${EQUAL_SOURCE}<script type="module" src="${otherUrl}"></script>`, otherUrl, EQUAL_SDK,
    { timeoutMs: 800, sourceHtml: EQUAL_SOURCE });
  assert.deepEqual(claims.map((claim) => claim.filled), [false, false]);
});

browserTest("scope follows the SDK, and repeated prices are one claim", async () => {
  const claims = await readFrom(`
    <div data-next-package-id="3">
      <span class="display-visible" data-next-display="package.price">$49.99</span>
      <span class="display-visible" data-next-display="package.price">$49.99</span>
      <span class="display-visible" data-next-display="package.8.price">$19.99</span>
      <span class="display-visible" data-next-display="package.price" data-next-package-id="4">$29.99</span>
    </div>
    <span class="display-visible" data-next-display="package.price">$1.00</span>
  `, { timeoutMs: 200 });
  assert.deepEqual(claims, [
    { binding: "package.price", package_id: 3, filled: true, text: "$49.99" },
    { binding: "package.8.price", package_id: 8, filled: true, text: "$19.99" },
    { binding: "package.price", package_id: 4, filled: true, text: "$29.99" },
    { binding: "package.price", package_id: null, filled: true, text: "$1.00" },
  ]);
});

browserTest("a price no shopper reads as the price is not a claim, and an empty unfilled one still is", async () => {
  const claims = await readFrom(`
    <div data-next-package-id="3">
      <span style="display:none" data-next-display="package.price">$1.00</span>
      <div style="visibility:hidden"><span data-next-display="package.price">$2.00</span></div>
      <del><span class="display-visible" data-next-display="package.price">$3.00</span></del>
      <span class="display-visible" data-next-display="package.price" data-next-format="number">4</span>
      <span class="display-visible" data-next-display="package.price_retail">$5.00</span>
      <span class="display-visible" data-next-display="package.name">Knife</span>
    </div>
    <div data-next-package-id="6"><span data-next-display="package.price"></span></div>
    <div data-next-package-id="7"><span class="display-visible" data-next-multiply-quantity data-next-display="package.price">$7.00</span></div>
  `, { timeoutMs: 200 });
  assert.deepEqual(claims, [
    { binding: "package.price", package_id: 6, filled: false, text: null },
    { binding: "package.price", package_id: 7, filled: true, text: null },
  ]);
});

const UPSELL_SOURCE = (fill) => `<!doctype html><html><head><title>Upsell</title></head><body>
  <section data-next-upsell="offer" data-next-package-id="3">
    <p>Yours Today <span data-fill data-next-display="package.price" data-next-format="currency">$9.99</span></p>
    <a data-next-upsell-action="add" href="#">Yes, add it for <span data-fill data-next-display="package.price" data-next-format="currency">$9.99</span></a>
  </section>${fill}</body></html>`;

async function qaRunOver(html, { browser: useBrowser = true, packages = [{ ref_id: "3", qty: 1 }], line = null } = {}) {
  const server = createServer((_request, response) => {
    response.writeHead(200, { "Content-Type": "text/html" });
    response.end(html);
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const pageUrl = `${origin}/upsell/`;
  const outputDir = mkdtempSync(join(tmpdir(), "campaigns-os-package-price-"));
  const packetPath = join(outputDir, "campaign-runtime.build.json");
  writeFileSync(packetPath, `${JSON.stringify({ schema_version: "campaign-runtime-build-packet/v0" })}\n`);
  const spec = {
    schema_version: "4.3",
    campaign: { campaigns_api_key: "campaign-secret", currency: "USD" },
    funnels: [{ id: "default", pages: [{ id: "upsell", type: "upsell", order: 1, enabled: true, packages }] }],
  };
  const previous = globalThis.fetch;
  globalThis.fetch = async (input, options = {}) => {
    const url = String(input);
    if (url.endsWith("/api/price-preview")) {
      const { scenario } = JSON.parse(options.body);
      const lines = scenario.lines.map((entry) => ({ package_id: entry.package_id, quantity: entry.quantity, discounts: [], original_unit_price: "59.99", unit_price: "49.99", subtotal: "59.99", original_package_price: "59.99", total_discount: "10.00", total: "49.99", ...line?.(entry) }));
      const sum = (key) => lines.reduce((total, entry) => total + Number(entry[key]), 0).toFixed(2);
      return new Response(JSON.stringify({ ok: true, status: 200, data: { lines, offer_discounts: [], voucher_discounts: [], subtotal: sum("subtotal"), total_discount: sum("total_discount"), total: sum("total"), currency: "USD" }, calculated_at: "2026-11-07T00:00:00.000Z" }), { status: 200 });
    }
    if (url.startsWith(origin)) return previous(input, options);
    return new Response(JSON.stringify({ ok: false, status: 404 }), { status: 404 });
  };
  try {
    return await __qaNodeTestHooks.runResolvedQa({
      _: ["qa", "run"],
      ...(useBrowser ? { browser: true, "browser-timeout": 10000 } : {}),
      "output-dir": outputDir,
      "no-post-verdict": true,
      "no-remit": true,
    }, {
      themeGate: { status: "not_applicable", code: "theme_gate.no_theme_context", reason: "Synthetic fixture." },
      polishGate: { status: "not_applicable", code: "polish.not_applicable", reason: "Synthetic fixture." },
      checkpointGates: [], qaWaivers: {}, analyticsCaptureTarget: { url: null, source: "unresolved" },
      brandContract: null, brandContractStatus: "not_evaluated", packetPath, packet: null,
      mapId: "package-price", publicRouteSlug: "package-price", proxyBase: "https://proxy.example.test",
      baseUrl: `${origin}/`, specPath: null, specSource: "test", portalManaged: false,
      rawSpec: spec, spec, specVersion: "4.3", specHash: "sha256:fixture", templateFamily: null,
      commerceStructureContract: null,
      topologies: [{ funnel_id: "default", funnel_name: "Default", weight: 100, pages: [{ page_id: "upsell", page_type: "upsell", label: "Upsell", url: pageUrl, packages }] }],
    });
  } finally {
    globalThis.fetch = previous;
    await new Promise((resolve) => server.close(resolve));
    rmSync(outputDir, { recursive: true, force: true });
  }
}

browserTest("qa run --browser compares the filled price, never the placeholder in the source", async () => {
  const { verdict } = await qaRunOver(UPSELL_SOURCE(fillAfter(300, "$49.99")));
  assert.equal(verdict.commercial.status, "pass");
  assert.deepEqual(verdict.commercial.package_price_claims, { extracted: 1, compared: 1, unresolved: {} });
  assert.equal(verdict.commercial.finding_count, 0);
  assert.equal(verdict.exceptions.some((entry) => entry.family === "pricing"), false);
});

browserTest("qa run --browser warns when the filled price is not what calculate charges", async () => {
  const { verdict, ok } = await qaRunOver(UPSELL_SOURCE(fillAfter(100, "$59.99")));
  assert.equal(verdict.commercial.status, "mismatch");
  assert.equal(ok, verdict.disposition !== "blocked");
  const row = verdict.exceptions.find((entry) => entry.id === "price-claim-mismatch:upsell:package.3.price");
  assert.deepEqual([row.status, row.severity, row.expected, row.actual], ["warn", "warn", "49.99", "59.99"]);
});

browserTest("qa run --browser names a price the SDK never filled instead of comparing the placeholder", async () => {
  const { verdict } = await qaRunOver(UPSELL_SOURCE(""));
  assert.equal(verdict.commercial.status, "incomplete");
  assert.equal(verdict.commercial.finding_count, 0);
  assert.ok(verdict.exceptions.some((entry) => entry.id === "commercial-parity:incomplete:package_price_not_filled"));
});

// A three-tier upsell built like the starter: each tier card has its own price
// slot, and the offer price row follows the selected card through the remote
// bundle display, with literal fallbacks the SDK overwrites.
const TIER_TOTALS = ["29.99", "59.98", "89.97"];
const tierLine = (entry) => {
  const total = (29.99 * entry.quantity).toFixed(2);
  return { original_unit_price: "29.99", unit_price: "29.99", subtotal: total, original_package_price: total, total_discount: "0.00", total };
};
const TIERED_UPSELL = (fill) => `<!doctype html><html><head><title>Upsell</title></head><body>
  <div data-next-bundle-selector data-next-selector-id="upsell-bundle">
    ${[1, 2, 3].map((qty) => `<div data-next-bundle-card data-next-bundle-id="upsell-bundle-${qty}x"
      data-next-bundle-items='[{"packageId":3,"quantity":${qty}}]'>
      <span data-next-bundle-display="price">—</span>
      <s><span data-next-bundle-display="originalPrice">$99.00</span></s>
    </div>`).join("")}
  </div>
  <del><span data-next-display="bundle.upsell-bundle.originalPrice" data-next-format="currency">$49.99</span></del>
  <div data-next-display="bundle.upsell-bundle.price" data-next-format="currency">$24.95</div>
  <a data-next-upsell-action="add" href="#">Yes, add it for <span data-next-display="bundle.upsell-bundle.price" data-next-format="currency">$0.00</span></a>
  ${fill}</body></html>`;
const fillTiers = (prices) => `<script>
  setTimeout(() => {
    const cards = [...document.querySelectorAll("[data-next-bundle-card]")];
    cards.forEach((card, index) => { card.querySelector('[data-next-bundle-display="price"]').textContent = ${JSON.stringify(prices)}[index]; });
    cards[0].setAttribute("data-next-selected", "true");
    for (const node of document.querySelectorAll('[data-next-display="bundle.upsell-bundle.price"]')) {
      node.textContent = ${JSON.stringify(prices[0])};
      node.classList.add("display-visible");
    }
  }, 300);
</script>`;
const tieredRun = (fill) => qaRunOver(TIERED_UPSELL(fill), {
  packages: [1, 2, 3].map((qty) => ({ ref_id: "3", qty })),
  line: tierLine,
});

browserTest("qa run --browser compares each rendered tier price of a tiered upsell, not its fallback against the sum of tiers", async () => {
  const { verdict } = await tieredRun(fillTiers(TIER_TOTALS.map((total) => `$${total}`)));
  assert.equal(verdict.commercial.status, "pass", JSON.stringify(verdict.exceptions.filter((entry) => entry.family === "pricing")));
  assert.equal(verdict.commercial.compared_price_claims, 4);
  assert.equal(verdict.commercial.unresolved_price_claims, 0);
  assert.equal(verdict.commercial.finding_count, 0);
});

browserTest("qa run --browser prices the tiers an upsell's cards offer when the spec declares only 1x", async () => {
  const { verdict } = await qaRunOver(TIERED_UPSELL(fillTiers(TIER_TOTALS.map((total) => `$${total}`))), {
    packages: [{ ref_id: "3", qty: 1 }],
    line: tierLine,
  });
  assert.equal(verdict.commercial.status, "pass", JSON.stringify(verdict.commercial.unresolved_claims));
  assert.equal(verdict.commercial.unresolved_price_claims, 0);
  assert.ok(verdict.commercial.compared_price_claims >= 3);
});

browserTest("tiers priced from the page do not unsettle the package's own unit price when their unit prices differ", async () => {
  // Volume pricing: 2x and 3x cost less per unit than 1x.
  const unit = (quantity) => (quantity === 1 ? "29.99" : "24.99");
  const volumeLine = (entry) => {
    const total = (Number(unit(entry.quantity)) * entry.quantity).toFixed(2);
    return { original_unit_price: unit(entry.quantity), unit_price: unit(entry.quantity), subtotal: total, original_package_price: total, total_discount: "0.00", total };
  };
  const html = TIERED_UPSELL(fillTiers(["$29.99", "$49.98", "$74.97"])).replace(
    "<a data-next-upsell-action",
    `<div data-next-package-id="3"><span data-next-display="package.price" data-next-format="currency">$9.99</span></div>
  <script>setTimeout(() => { const node = document.querySelector('[data-next-display="package.price"]'); node.textContent = "$29.99"; node.classList.add("display-visible"); }, 300);</script>
  <a data-next-upsell-action`,
  );
  const { verdict } = await qaRunOver(html, { packages: [{ ref_id: "3", qty: 1 }], line: volumeLine });
  assert.equal(verdict.commercial.status, "pass", JSON.stringify(verdict.commercial.unresolved_claims));
  assert.deepEqual(verdict.commercial.package_price_claims, { extracted: 1, compared: 1, unresolved: {} });
});

browserTest("qa run --browser names the tier whose rendered price is not what calculate charges", async () => {
  const { verdict } = await tieredRun(fillTiers(["$29.99", "$60.00", "$89.97"]));
  assert.equal(verdict.commercial.status, "mismatch");
  const rows = verdict.exceptions.filter((entry) => entry.id.startsWith("price-claim-mismatch:"));
  assert.deepEqual(rows.map((row) => [row.id, row.expected, row.actual]), [
    ["price-claim-mismatch:upsell:bundle.upsell-bundle-2x.price", "59.98", "60.00"],
  ]);
});

browserTest("qa run --browser still compares a tier whose card id contains a dot", async () => {
  const html = TIERED_UPSELL(fillTiers(["$29.99", "$60.00", "$89.97"])).replace('data-next-bundle-id="upsell-bundle-2x"', 'data-next-bundle-id="upsell.bundle.2x"');
  const { verdict } = await qaRunOver(html, { packages: [1, 2, 3].map((qty) => ({ ref_id: "3", qty })), line: tierLine });
  assert.equal(verdict.commercial.status, "mismatch", "the dotted tier is compared, not dropped from coverage");
  const rows = verdict.exceptions.filter((entry) => entry.id.startsWith("price-claim-mismatch:"));
  assert.deepEqual(rows.map((row) => [row.id, row.expected, row.actual]), [
    ["price-claim-mismatch:upsell:bundle.upsell-bundle-2x.price", "59.98", "60.00"],
  ]);
});

browserTest("qa run --browser leaves a tiered upsell the SDK never filled incomplete, never a pass", async () => {
  const { verdict } = await tieredRun("");
  assert.equal(verdict.commercial.status, "incomplete");
  assert.equal(verdict.commercial.finding_count, 0);
  assert.equal(verdict.commercial.compared_price_claims, 0);
  assert.equal(verdict.commercial.unresolved_price_claims, 4);
});
