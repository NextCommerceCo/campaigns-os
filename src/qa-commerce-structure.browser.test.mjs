// Real-browser proof for the checkout commerce-structure row (campaigns-os#532).
//
// The checkout's wrapper and page composition are source-owned, so a checkout
// without the family shell classes warns instead of failing when it still does
// what a checkout has to: fields bound inside the checkout form and a visible
// total. The behaviour probe reads computed visibility and form membership, so
// the fixture under fixtures/qa-commerce-structure/ is served locally and run
// through `runBrowserChecks`, the same entry point `qa run --browser` uses.
// Each break of one behaviour keeps the row a failure.
//
// The last two tests go through the whole QA run with a packet and Assembly
// Report, because those say whether the checkout was copied from the
// campaign's own design (F-252). There the missing shell is information only.
//
// Chromium is not part of `npm ci --ignore-scripts`, so the file skips when it
// cannot launch locally. The browser CI lane requires Chromium.

import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { runBrowserChecks } from "./qa-browser.mjs";
import { __qaNodeTestHooks } from "./qa-node.mjs";

const FIXTURE = new URL("../fixtures/qa-commerce-structure/design-owned-checkout.html", import.meta.url).pathname;
const catalog = JSON.parse(await readFile(new URL("../contracts/commerce-surface-catalog.json", import.meta.url), "utf8"));
const FAMILY_SHELL_SELECTORS = [
  ".checkout-layout__left",
  ".checkout-layout__right",
  ".checkout-wrapper",
];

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

// Every request gets the HTML the current test set, so the page load and the
// SDK debugger load read the same document. A QA run test sets one per page.
let html = "";
let htmlByPage = {};
let origin = "";
const server = createServer((request, response) => {
  response.writeHead(200, { "content-type": "text/html; charset=utf-8" });
  response.end(htmlByPage[request.url.split("/")[1]] ?? html);
});

before(async () => {
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  origin = `http://127.0.0.1:${server.address().port}`;
});

after(() => new Promise((resolve) => server.close(resolve)));

function replaceOnce(source, from, to) {
  assert.ok(source.includes(from), `fixture carries ${from}`);
  return source.replace(from, to);
}

// The olympus checkout contract reads the wrapper, both layout columns and the
// SDK shipping address block, form, submit and cart summary.
async function structureRow(mutate = (source) => source) {
  // The fixture has no SDK address block: its address inputs are bound one by
  // one, which satisfies the address rule (checked for existence, since a
  // progressive-reveal checkout hides them until a country is chosen).
  html = mutate(await readFile(FIXTURE, "utf8"));
  const page = {
    page_id: "checkout",
    page_type: "checkout",
    url: `${origin}/checkout/`,
    template_family: "olympus",
    commerce_structure_contract: catalog.families.olympus.agentContract.qaStructure.checkout,
    commerce_structure_contract_status: "loaded",
  };
  const assertions = await runBrowserChecks([{ pages: [page] }], {}, {});
  const row = assertions.find((candidate) => candidate.id === "browser-commerce-structure:checkout");
  assert.ok(row, "the checkout emits a commerce-structure row");
  return row;
}

function failedSelectors(row) {
  return row.evidence.checks
    .filter((check) => check.status === "fail")
    .map((check) => check.selectors[0])
    .sort();
}

test("a design-owned checkout that works warns for the missing family shell", async (t) => {
  if (!await chromiumAvailable()) return t.skip("Chromium is unavailable; the browser CI lane runs this test");
  const row = await structureRow();
  assert.deepEqual(failedSelectors(row), FAMILY_SHELL_SELECTORS, "only the family shell is missing");
  assert.equal(row.status, "warn");
  assert.equal(row.severity, "warn");
  assert.equal(row.evidence.behaviour?.status, "pass");
  assert.match(row.actual, /family shell is source-owned/);
});

// Each break leaves the same three shell misses and nothing else, so the
// behaviour probe is the only thing that can keep the row a failure.
test("an unbound required field keeps the missing family shell a failure", async (t) => {
  if (!await chromiumAvailable()) return t.skip("Chromium is unavailable; the browser CI lane runs this test");
  const row = await structureRow((source) => replaceOnce(source, ' data-next-checkout-field="city"', ""));
  assert.deepEqual(failedSelectors(row), FAMILY_SHELL_SELECTORS);
  assert.equal(row.status, "fail");
  assert.equal(row.evidence.behaviour?.status, "fail");
  assert.deepEqual(row.evidence.behaviour?.fields_bound?.missing, ["city"]);
  assert.equal(row.evidence.behaviour?.checkout_form?.status, "pass");
  assert.equal(row.evidence.behaviour?.total_visible?.status, "pass");
});

// A customer cannot fill a hidden input, a disabled or aria-disabled control,
// or a readonly input, so none binds the field even though it carries the
// attribute inside the form.
test("a required field bound only on a hidden input keeps the missing family shell a failure", async (t) => {
  if (!await chromiumAvailable()) return t.skip("Chromium is unavailable; the browser CI lane runs this test");
  const row = await structureRow((source) => replaceOnce(
    source,
    '<input type="text" name="city" data-next-checkout-field="city">',
    '<input type="hidden" name="city" data-next-checkout-field="city">',
  ));
  assert.deepEqual(failedSelectors(row), FAMILY_SHELL_SELECTORS);
  assert.equal(row.status, "fail");
  assert.deepEqual(row.evidence.behaviour?.fields_bound?.missing, ["city"]);
  assert.equal(row.evidence.behaviour?.status, "fail");
});

test("a required field bound only on a disabled control keeps the missing family shell a failure", async (t) => {
  if (!await chromiumAvailable()) return t.skip("Chromium is unavailable; the browser CI lane runs this test");
  const row = await structureRow((source) => replaceOnce(
    source,
    '<select name="province" data-next-checkout-field="province">',
    '<select name="province" data-next-checkout-field="province" disabled>',
  ));
  assert.deepEqual(failedSelectors(row), FAMILY_SHELL_SELECTORS);
  assert.equal(row.status, "fail");
  assert.deepEqual(row.evidence.behaviour?.fields_bound?.missing, ["province"]);
  assert.equal(row.evidence.behaviour?.status, "fail");
});

test("a required field bound only on a readonly input keeps the missing family shell a failure", async (t) => {
  if (!await chromiumAvailable()) return t.skip("Chromium is unavailable; the browser CI lane runs this test");
  const row = await structureRow((source) => replaceOnce(
    source,
    '<input type="text" name="postal" data-next-checkout-field="postal">',
    '<input type="text" name="postal" data-next-checkout-field="postal" readonly>',
  ));
  assert.deepEqual(failedSelectors(row), FAMILY_SHELL_SELECTORS);
  assert.equal(row.status, "fail");
  assert.deepEqual(row.evidence.behaviour?.fields_bound?.missing, ["postal"]);
  assert.equal(row.evidence.behaviour?.status, "fail");
});

test("a required field bound only on an aria-disabled control keeps the missing family shell a failure", async (t) => {
  if (!await chromiumAvailable()) return t.skip("Chromium is unavailable; the browser CI lane runs this test");
  const row = await structureRow((source) => replaceOnce(
    source,
    '<select name="country" data-next-checkout-field="country">',
    '<select name="country" data-next-checkout-field="country" aria-disabled="true">',
  ));
  assert.deepEqual(failedSelectors(row), FAMILY_SHELL_SELECTORS);
  assert.equal(row.status, "fail");
  assert.deepEqual(row.evidence.behaviour?.fields_bound?.missing, ["country"]);
  assert.equal(row.evidence.behaviour?.status, "fail");
});

// Visibility is not part of binding: a progressive-reveal checkout hides the
// address fields until a country is chosen and still works.
test("required fields hidden until a country is chosen still count as bound", async (t) => {
  if (!await chromiumAvailable()) return t.skip("Chromium is unavailable; the browser CI lane runs this test");
  const row = await structureRow((source) => replaceOnce(
    replaceOnce(source, '<label class="field">Address', '<div style="display:none"><label class="field">Address'),
    'data-next-checkout-field="postal"></label>',
    'data-next-checkout-field="postal"></label></div>',
  ));
  assert.deepEqual(failedSelectors(row), FAMILY_SHELL_SELECTORS);
  assert.equal(row.status, "warn");
  assert.equal(row.evidence.behaviour?.fields_bound?.status, "pass");
});

test("a checkout with neither the SDK address block nor a bound address input fails the address rule", async (t) => {
  if (!await chromiumAvailable()) return t.skip("Chromium is unavailable; the browser CI lane runs this test");
  const row = await structureRow((source) => source.replace(/data-next-checkout-field="address1"/g, 'data-unbound="address1"'));
  assert.equal(row.status, "fail");
  assert.ok(failedSelectors(row).includes('[data-next-address="shipping"]'), JSON.stringify(failedSelectors(row)));
});

test("the SDK address block alone satisfies the address rule", async (t) => {
  if (!await chromiumAvailable()) return t.skip("Chromium is unavailable; the browser CI lane runs this test");
  const row = await structureRow((source) => source
    .replace(/data-next-checkout-field="address1"/g, 'data-unbound="address1"')
    .replace('<form data-next-checkout="form">', '<form data-next-checkout="form"><div data-next-address="shipping"></div>'));
  assert.ok(!failedSelectors(row).includes('[data-next-address="shipping"]'), JSON.stringify(failedSelectors(row)));
});

test("a form without data-next-checkout keeps the missing family shell a failure", async (t) => {
  if (!await chromiumAvailable()) return t.skip("Chromium is unavailable; the browser CI lane runs this test");
  // The catalog's own form rule reads any visible `[data-next-checkout="form"]`,
  // so the attribute moves from the <form> to a wrapper <div>: that rule still
  // passes, but the fields sit in a form the SDK does not submit.
  const row = await structureRow((source) => replaceOnce(
    replaceOnce(source, '<form data-next-checkout="form">', '<div data-next-checkout="form"><form>'),
    "</form>",
    "</form></div>",
  ));
  assert.deepEqual(failedSelectors(row), FAMILY_SHELL_SELECTORS);
  assert.equal(row.status, "fail");
  // No checkout form found is a behaviour failure, never a pass.
  assert.equal(row.evidence.behaviour?.checkout_form?.count, 0);
  assert.equal(row.evidence.behaviour?.checkout_form?.status, "fail");
  assert.equal(row.evidence.behaviour?.fields_bound?.status, "fail");
  assert.equal(row.evidence.behaviour?.status, "fail");
});

test("a checkout with no visible total keeps the missing family shell a failure", async (t) => {
  if (!await chromiumAvailable()) return t.skip("Chromium is unavailable; the browser CI lane runs this test");
  const row = await structureRow((source) => replaceOnce(
    source,
    '<span data-next-display="cart.total">',
    '<span data-next-display="cart.total" style="display:none">',
  ));
  assert.deepEqual(failedSelectors(row), FAMILY_SHELL_SELECTORS);
  assert.equal(row.status, "fail");
  assert.equal(row.evidence.behaviour?.total_visible?.count, 1);
  assert.equal(row.evidence.behaviour?.total_visible?.visible_count, 0);
  assert.equal(row.evidence.behaviour?.total_visible?.status, "fail");
  assert.equal(row.evidence.behaviour?.fields_bound?.status, "pass");
  assert.equal(row.evidence.behaviour?.status, "fail");
});

// `qa run --browser` over checkouts on a build that recorded
// commerce_shell_adoption=sdk_surfaces_preserved. Each page is the fixture
// with one change; `mapping` is its packet source_html.pages[] entry.
async function qaRunRows(pages) {
  const source = await readFile(FIXTURE, "utf8");
  htmlByPage = Object.fromEntries(pages.map(({ id, mutate = (value) => value }) => [id, mutate(source)]));
  const outputDir = await mkdtemp(join(tmpdir(), "campaigns-os-structure-"));
  const spec = { schema_version: "4.3", campaign: { slug: "structure" }, funnels: [] };
  try {
    const { verdict } = await __qaNodeTestHooks.runResolvedQa({
      _: ["qa", "run"], browser: true, "output-dir": outputDir, "no-post-verdict": true, "no-remit": true, "no-live-refs": true,
    }, {
      themeGate: { status: "not_applicable", code: "theme_gate.no_theme_context", reason: "Synthetic fixture." },
      polishGate: { status: "not_applicable", code: "polish.not_applicable", reason: "Synthetic fixture." },
      checkpointGates: [], qaWaivers: {}, analyticsCaptureTarget: { url: null, source: "unresolved" },
      brandContract: null, brandContractStatus: "not_evaluated", packetPath: null,
      packet: { source_html: { pages: pages.map(({ id, mapping }) => ({ page_id: id, ...mapping })) } },
      runtimeReport: { adapter_decisions: { commerce_shell_adoption: "sdk_surfaces_preserved" } },
      mapId: "structure", publicRouteSlug: "structure", proxyBase: origin, baseUrl: `${origin}/`,
      specPath: null, specSource: "test", portalManaged: false, rawSpec: spec, spec,
      specVersion: "4.3", specHash: "sha256:fixture", templateFamily: "olympus",
      topologies: [{
        funnel_id: "default",
        pages: pages.map(({ id }) => ({
          page_id: id,
          page_type: "checkout",
          url: `${origin}/${id}/`,
          template_family: "olympus",
          commerce_structure_contract: catalog.families.olympus.agentContract.qaStructure.checkout,
          commerce_structure_contract_status: "loaded",
        })),
      }],
    });
    return {
      row: (id) => verdict.assertions.find((entry) => entry.id === `browser-commerce-structure:${id}`),
      excepted: verdict.exceptions.map((entry) => entry.id).filter((id) => id.startsWith("browser-commerce-structure:")),
    };
  } finally {
    htmlByPage = {};
    await rm(outputDir, { recursive: true, force: true });
  }
}

const DESIGN = { path: "checkout.html" };
const STOCK = { skip_reason: "Template stock." };
const SHELL_NAMES = "Olympus checkout wrapper, left checkout column, right checkout column";
const unbindCity = (source) => replaceOnce(source, ' data-next-checkout-field="city"', "");

test("a design-copied checkout that works passes; a starter checkout without its wrapper is judged as before (F-252)", async (t) => {
  if (!await chromiumAvailable()) return t.skip("Chromium is unavailable; the browser CI lane runs this test");
  const { row, excepted } = await qaRunRows([
    { id: "design", mapping: DESIGN },
    { id: "stock", mapping: STOCK },
    { id: "stock-unbound", mapping: STOCK, mutate: unbindCity },
  ]);
  const design = row("design");
  assert.deepEqual([design.status, design.severity], ["pass", "info"], design.actual);
  assert.ok(design.actual.endsWith(`information only on a design-copied checkout: no ${SHELL_NAMES}`), design.actual);
  assert.deepEqual(failedSelectors(design), FAMILY_SHELL_SELECTORS, "the shell results stay in the evidence");
  assert.deepEqual(excepted, ["browser-commerce-structure:stock", "browser-commerce-structure:stock-unbound"]);

  const missing = `5/8 structure check(s) passed; missing ${SHELL_NAMES}`;
  assert.deepEqual([row("stock").status, row("stock").severity], ["warn", "warn"]);
  assert.equal(row("stock").actual, `${missing}; the checkout form, bound fields and visible total pass, so the missing family shell is source-owned`);
  assert.deepEqual([row("stock-unbound").status, row("stock-unbound").severity], ["fail", "warn"]);
  assert.equal(row("stock-unbound").actual, missing);
});

test("a design-copied checkout with no form, an unbound field or no visible total fails for that reason, not for the wrapper (F-252)", async (t) => {
  if (!await chromiumAvailable()) return t.skip("Chromium is unavailable; the browser CI lane runs this test");
  const { row } = await qaRunRows([
    { id: "no-form", mapping: DESIGN, mutate: (source) => replaceOnce(source, '<form data-next-checkout="form">', "<form>") },
    { id: "unbound", mapping: DESIGN, mutate: unbindCity },
    { id: "no-total", mapping: DESIGN, mutate: (source) => replaceOnce(source, '<span data-next-display="cart.total">', '<span data-next-display="cart.total" style="display:none">') },
  ]);
  for (const [id, reason] of [
    ["no-form", "no checkout form; missing SDK selector(s) checkout form"],
    ["unbound", "unbound required field(s) city"],
    ["no-total", "no visible total"],
  ]) {
    assert.deepEqual([row(id).status, row(id).severity], ["fail", "warn"], row(id).actual);
    assert.equal(row(id).actual, `${reason}; information only on a design-copied checkout: no ${SHELL_NAMES}`);
  }
});
