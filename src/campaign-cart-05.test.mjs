// Campaign Cart SDK 0.5 tolerance (campaign-cart v0.5.0). A campaign pinned to
// 0.5 writes a type="module" loader with data-campaign, the 0.5 checkout field
// names and data-next-field, and acceptUpsell / skipUpsell actions. Doctor and
// the static QA reads must take that page as it is, and keep judging a 0.4.x
// page exactly as before.

import assert from "node:assert/strict";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { test } from "node:test";

import { AnalyticsContractShape } from "../campaign-spec/dist/rules/analytics-contract-shape.js";
import { REMOVED_IN_05, SDK_05_ONLY_ATTRIBUTES, SDK_05_ONLY_SDK_04_SPELLINGS, checkoutFieldSelector, sdk04Spelling, checkoutFieldSelectors, isSdk05, stripJsComments } from "./campaign-cart-05.mjs";
import { collectPageIdentity, evaluateCampaignIdentity } from "./campaign-identity.mjs";
import { inspectCheckoutFields, loadCheckoutFieldContract } from "./campaign-ecosystem.mjs";
import { validateBuiltSdkMetaTags } from "./doctor/checks.mjs";
import { doctorBuiltOutput } from "./doctor/inspect.mjs";
import { observeBinding } from "./qa-binding-evidence.mjs";
import { UPSELL_ACTION_SPELLINGS } from "./qa-browser.mjs";
import { __qaNodeTestHooks } from "./qa-node.mjs";
import { SDK_MARKUP, scanPageMarkup } from "./sdk-markup.mjs";
import { planSdkRepin } from "./sdk-repin.mjs";

const FIXTURE = resolve(new URL("../fixtures/sdk-05", import.meta.url).pathname);
const SLUG = "example-campaign";
const LOADER_05 = '<script type="module" src="https://cdn.jsdelivr.net/gh/NextCommerceCo/campaign-cart@v0.5.0/dist/loader.js" data-campaign="pk_example_sdk05" data-funnel="example"></script>';
const LOADER_04 = '<script src="https://cdn.jsdelivr.net/gh/NextCommerceCo/campaign-cart@v0.4.43/dist/loader.js"></script>';
const page = (loader, body) => ({ page_id: "p", file: "p.html", content: `<html><head>${loader}</head><body>${body}</body></html>` });
const codeNames = (scan) => scan.findings.map((item) => item.code_name).sort();

function withTempDir(run) {
  const dir = mkdtempSync(join(tmpdir(), "campaigns-os-sdk-05-"));
  try {
    return run(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

// --- The 0.5 fixture through `doctor --built` --------------------------------

test("a 0.5 funnel (module loader, data-campaign, v2 fields, acceptUpsell) passes built doctor's SDK markup and identity gates", () => {
  const result = doctorBuiltOutput({ built: FIXTURE, slug: SLUG });
  assert.equal(result.ok, true, JSON.stringify(result.errors));
  const sdkIssues = [...result.errors, ...result.warnings].filter((issue) => issue.code.startsWith(SDK_MARKUP) || issue.code.startsWith("built_output.campaign_identity"));
  assert.deepEqual(sdkIssues, []);
  const gate = result.derived.checkpoint_gates.find((entry) => entry.id === SDK_MARKUP);
  assert.equal(gate.status, "pass");
  assert.deepEqual(gate.unknown_attributes, [], "every 0.5 attribute the fixture writes is one 0.5 reads");
  assert.ok(result.ready.some((line) => /agree on campaign identity \(next-funnel "example", API key consistent\)/.test(line)), result.ready.join("\n"));
});

test("the fixture's checkout binds every field the checkout contract reads, as supported, on its 0.5 pin", () => {
  const contract = loadCheckoutFieldContract();
  const findings = [];
  const file = join(FIXTURE, "_site", SLUG, "checkout", "index.html");
  const result = inspectCheckoutFields(FIXTURE, [file], contract, findings, { sdkVersionForFile: () => ({ version: "0.5.0", source: "loader" }) });
  assert.deepEqual(findings, []);
  const values = result.bindings.map((entry) => entry.value).sort();
  assert.deepEqual(values, ["billing_same_as_shipping", "card.cvv", "card.expiry", "card.number", "city", "country", "email", "first_name", "last_name", "line1", "line2", "payment_method", "phone_number", "postcode", "state"]);
  assert.ok(result.bindings.every((entry) => entry.supported && entry.attribute === "data-next-field"));

  // The same file judged on a 0.4.x pin: data-next-field is not scanned.
  const legacy = inspectCheckoutFields(FIXTURE, [file], contract, [], { sdkVersionForFile: () => ({ version: "0.4.43", source: "loader" }) });
  assert.deepEqual(legacy.bindings, []);
});

// --- The next page: data-next-go for the routing meta tags ----------------------

// One plan for the fixture's pages plus a step before the checkout. Every hint
// is the page an order leads to, which a page that takes no order never opens.
const ROUTED_PAGES = [
  { id: "presell", type: "presell", next_page: "https://elsewhere.example.test/checkout/?package=1", hints: { "next-success-url": "upsell/" } },
  { id: "landing", type: "landing", next_page: "checkout", hints: { "next-success-url": "upsell/" } },
  { id: "details", type: "checkout_step", next_page: "checkout", hints: { "next-success-url": "upsell/" } },
  { id: "checkout", type: "checkout", success_url: "upsell", hints: { "next-success-url": "upsell/" } },
  { id: "upsell", type: "upsell", on_accept: "extra", on_decline: "receipt", hints: { "next-upsell-accept-url": "extra/", "next-upsell-decline-url": "receipt/" } },
  { id: "extra", type: "upsell", on_accept: "receipt", on_decline: "receipt" },
  { id: "receipt", type: "thankyou" },
];

// What QA (served page) and doctor (built page) say of one page's routing
// tags: per tag QA's status and the page it read, then doctor's codes. `plan`
// changes the page's entry in the plan, `final_url` is where a redirect ended.
async function routingChecks(id, html, plan = {}, final_url = undefined) {
  const pages = ROUTED_PAGES.map((entry) => (entry.id === id ? { ...entry, ...plan } : entry))
    .map(({ hints, ...entry }) => ({ ...entry, page_url: `${entry.id}/`, ...(hints && entry.id === id ? { sdk_hints: { meta_tags: hints } } : {}) }));
  const spec = { schema_version: "5.0", campaign: {}, funnels: [{ id: "main", pages }] };
  const [topology] = __qaNodeTestHooks.extractTopologies(spec, { baseUrl: `https://fixture.example.test/${SLUG}/`, publicRouteSlug: SLUG });
  const { assertions } = await __qaNodeTestHooks.runPageChecks(topology.pages.find((entry) => entry.page_id === id), {}, {
    bindingScriptLoader: async () => null,
    sourceLoader: async () => ({ ok: true, status: 200, status_text: "OK", html, final_url }),
  });
  const qa = assertions.filter((row) => row.family === "meta-tags").map((row) => [row.status, row.actual]);
  const doctor = withTempDir((dir) => {
    mkdirSync(join(dir, "_site", SLUG, id), { recursive: true });
    writeFileSync(join(dir, "_site", SLUG, id, "index.html"), html);
    const errors = [];
    validateBuiltSdkMetaTags({ spec, packet: { campaign: { public_route_slug: SLUG } }, errors, warnings: [], ready: [], derived: { target_repo: dir }, buildState: { report: { stages: { assembly: { status: "completed" } } } } });
    return errors.map((issue) => issue.code.replace("sdk_hints.meta_tags.", ""));
  });
  return { qa, doctor };
}

const at = (route) => `/${SLUG}/${route}`;
const fixturePage = (id) => readFileSync(join(FIXTURE, "_site", SLUG, id, "index.html"), "utf8");
const html05 = (body, loader = LOADER_05) => page(loader, body).content;
const form = (attributes, inner = "") => `<form data-next-checkout ${attributes}>${inner}<button>Continue</button></form>`;
const offer = (accept, decline) => `<button data-next-action="acceptUpsell" ${accept}>Yes</button><button data-next-action="skipUpsell" ${decline}>No</button>`;
const buy = (go) => `<button data-next-action="addItem" data-next-package-id="1" data-next-go="${go}">Buy now</button>`;

test("a 0.5 page that names its next page itself does not owe the routing tag, in QA or doctor", async () => {
  const cases = [
    ["the fixture's checkout form", "checkout", fixturePage("checkout"), [at("upsell/")]],
    ["the fixture's landing link", "landing", fixturePage("landing"), [at("checkout/")]],
    ["a landing link with parameters", "landing", html05('<a href="../checkout?forcePackageId=1:3#pay">Continue</a>'), [at("checkout?forcePackageId=1:3#pay")]],
    ["a presell link to the plan's full address", "presell", html05('<a href="https://elsewhere.example.test/checkout/?package=1">Continue</a>'), ["https://elsewhere.example.test/checkout/?package=1"]],
    ["a landing's add button", "landing", html05(buy("../checkout/")), [at("checkout/")]],
    ["a link beside another that is an add button", "landing", html05(`<a href="../checkout/" data-next-action="addItem" data-next-package-id="9">Add a case</a><a href="../checkout/">Continue</a>`), [at("checkout/")]],
    ["a link in a discount-code form", "landing", html05('<form data-next-action="applyCoupon"><input data-next-field="code"><a href="../checkout/">Continue</a></form>'), [at("checkout/")]],
    ["an add button for an older selector's pick", "landing", html05(`<div data-next-bundle-selector data-next-selector-id="main"></div>${buy("../checkout/")}`), [at("checkout/")]],
    ["a step form", "details", html05(form('data-next-step data-next-go="../checkout/"')), [at("checkout/")]],
    ["both offer buttons", "upsell", html05(offer('data-next-go="../extra/"', `data-next-go="${at("receipt/")}"`)), [at("extra/"), at("receipt/")]],
  ];
  for (const [label, id, html, named] of cases) {
    assert.doesNotMatch(html, /next-success-url|next-upsell-/, `${label}: the page has no routing tag`);
    assert.deepEqual(await routingChecks(id, html), { qa: named.map((route) => ["pass", route]), doctor: [] }, label);
  }
});

test("a 0.5 page that names the wrong next page, or none, is still reported by QA and doctor", async () => {
  const missing = { qa: [["fail", null]], doctor: ["missing"] };
  const wrong = (route) => ({ qa: [["fail", route]], doctor: ["route_mismatch"] });
  const cases = [
    ["a checkout form that names no page", "checkout", form(""), missing],
    ["a checkout form that names another page", "checkout", form('data-next-go="../receipt/"'), wrong(at("receipt/"))],
    ["the right path on another host", "checkout", form(`data-next-go="https://elsewhere.example.test${at("upsell/")}"`), wrong(`https://elsewhere.example.test${at("upsell/")}`)],
    // Held to the route as strictly as the tag it replaces.
    ["a checkout form that adds parameters", "checkout", form('data-next-go="../upsell/?offer=2"'), wrong(at("upsell/?offer=2"))],
    // The SDK checks a step's fields and moves on: this checkout takes no payment.
    ["a checkout whose form is a step", "checkout", form('data-next-step data-next-go="../upsell/"'), missing],
    ["a checkout with a link and no form", "checkout", '<a href="../upsell/">Continue</a>', missing],
    ["a landing with no way on", "landing", '<div data-next-selector="main"></div>', missing],
    ["a landing that links past the checkout", "landing", '<a href="../upsell/">Continue</a>', missing],
    ["a presell link without the parameters the plan names", "presell", '<a href="https://elsewhere.example.test/checkout/">Continue</a>', missing],
    ["a landing whose link sits in a template", "landing", '<template><a href="../checkout/">Continue</a></template>', missing],
    // The SDK stops the click on an action, adds the item and opens no page.
    ["a landing link that is an add button and names no page", "landing", '<a href="../checkout/" data-next-action="addItem" data-next-package-id="1">Buy now</a>', missing],
    ["a landing link around an add button that names no page", "landing", '<a href="../checkout/"><button data-next-action="addItem" data-next-package-id="1">Buy now</button></a>', missing],
    ["a landing link inside an add button that names no page", "landing", '<div data-next-action="addItem" data-next-package-id="1"><a href="../checkout/">Buy now</a></div>', missing],
    ["a landing with one button to another page", "landing", `${buy("../checkout/")}${buy("../receipt/")}`, wrong(at("receipt/"))],
    ["a button whose action the SDK does not have", "landing", buy("../checkout/").replace("addItem", "additem"), missing],
    ["a step form that names another page", "details", form('data-next-step data-next-go="../upsell/"'), wrong(at("upsell/"))],
    // Express buttons place the order on the step, and that order needs the tag.
    ["a step form with express buttons", "details", form('data-next-step data-next-go="../checkout/"', "<div data-next-express></div>"), missing],
  ];
  for (const [label, id, body, expected] of cases) assert.deepEqual(await routingChecks(id, html05(body)), expected, label);

  // A plan can name the step's next page in the tag. Without data-next-step
  // the form places the order instead of leading there.
  assert.deepEqual(await routingChecks("details", html05(form('data-next-go="../checkout/"')), { hints: { "next-success-url": "checkout/" } }), missing);
  // With no next page in the plan, a link past the checkout proves nothing.
  assert.deepEqual(await routingChecks("landing", html05('<a href="../upsell/">Continue</a>'), { next_page: undefined }), missing);

  const swapped = await routingChecks("upsell", html05(offer('data-next-go="../receipt/"', 'data-next-go="../extra/"')));
  assert.deepEqual(swapped, { qa: [["fail", at("receipt/")], ["fail", at("extra/")]], doctor: ["route_mismatch", "route_mismatch"] });
  // One accept button that names no page, or an older one that reads the tag,
  // leaves the accept side open; the decline side is named.
  for (const extra of ['<button data-next-action="acceptUpsell">Yes</button>', '<button data-next-upsell-action="add">Yes</button>']) {
    const half = await routingChecks("upsell", html05(offer('data-next-go="../extra/"', 'data-next-go="../receipt/"') + extra));
    assert.deepEqual(half, { qa: [["fail", null], ["pass", at("receipt/")]], doctor: ["missing"] }, extra);
  }
});

test("a plan that leads to another site is held to that site, in QA as in doctor", async () => {
  const shop = "https://shop.example.test/thanks/";
  const checkout = { hints: { "next-success-url": shop } };
  assert.deepEqual(await routingChecks("checkout", html05(form(`data-next-go="${shop}"`)), checkout), { qa: [["pass", shop]], doctor: [] });
  assert.deepEqual(await routingChecks("checkout", html05(form('data-next-go="/thanks/"')), checkout), { qa: [["fail", "/thanks/"]], doctor: ["route_mismatch"] });

  const upsell = { hints: { "next-upsell-decline-url": shop } };
  assert.deepEqual(await routingChecks("upsell", html05(offer("", `data-next-go="${shop}"`)), upsell), { qa: [["pass", shop]], doctor: [] });
  assert.deepEqual(await routingChecks("upsell", html05(offer("", 'data-next-go="/thanks/"')), upsell), { qa: [["fail", "/thanks/"]], doctor: ["route_mismatch"] });

  // The tag itself is judged as before.
  const tagged = `${LOADER_05}<meta name="next-success-url" content="${shop}">`;
  assert.deepEqual(await routingChecks("checkout", html05(form(""), tagged), checkout), { qa: [["pass", shop]], doctor: [] });
  // The campaign's own site written out in full is still this site.
  const own = { hints: { "next-success-url": `https://fixture.example.test${at("upsell/")}` } };
  assert.deepEqual((await routingChecks("checkout", html05(form('data-next-go="../upsell/"')), own)).qa, [["pass", at("upsell/")]]);

  // A checkout on another site has to name the way back in full.
  const back = `https://fixture.example.test${at("upsell/")}`;
  const away = { url: "https://pay.example.test/checkout/", hints: { "next-success-url": back } };
  assert.deepEqual((await routingChecks("checkout", html05(form(`data-next-go="${back}"`)), away)).qa, [["pass", back]]);
  assert.deepEqual((await routingChecks("checkout", html05(form(`data-next-go="${at("upsell/")}"`)), away)).qa, [["fail", at("upsell/")]]);
});

test("a page that a redirect serves from another host is judged on that host", async () => {
  const served = (id) => `https://www.fixture.example.test${at(`${id}/`)}`;
  const landing = [
    ["a relative link", '<a href="../checkout/">Continue</a>'],
    ["a link from the root", `<a href="${at("checkout/")}">Continue</a>`],
    ["an add button", buy("../checkout/")],
    ["a link to the host the plan names", `<a href="https://fixture.example.test${at("checkout/")}">Continue</a>`],
    ["a link to the host that answered", `<a href="https://www.fixture.example.test${at("checkout/")}">Continue</a>`],
  ];
  for (const [label, body] of landing) {
    assert.deepEqual((await routingChecks("landing", html05(body), {}, served("landing"))).qa, [["pass", at("checkout/")]], label);
  }
  for (const go of ["../upsell/", `https://fixture.example.test${at("upsell/")}`]) {
    assert.deepEqual((await routingChecks("checkout", html05(form(`data-next-go="${go}"`)), {}, served("checkout"))).qa, [["pass", at("upsell/")]], go);
  }
  // A third host is still another site.
  const elsewhere = `https://elsewhere.example.test${at("upsell/")}`;
  assert.deepEqual((await routingChecks("checkout", html05(form(`data-next-go="${elsewhere}"`)), {}, served("checkout"))).qa, [["fail", elsewhere]]);
});

test("a page in 0.4.x markup, or pinned below 0.5.0, still owes the routing tag", async () => {
  const missing = { qa: [["fail", null]], doctor: ["missing"] };
  const starterLoader = LOADER_04.replace("0.4.43", "0.5.3");
  const landing = '<div data-next-bundle-selector></div><a href="../checkout/">Continue</a>';
  const olderButton = (url) => `<button data-next-action="add-to-cart" data-next-package-id="1"${url}>Buy now</button><a href="../checkout/">Continue</a>`;
  const cases = [
    ["a starter-style landing on 0.5.3", "landing", html05(landing, starterLoader)],
    // The same markup once the 0.5 loader names the campaign, as an upgrade writes it.
    ["an upgraded landing with an older selector", "landing", html05(landing)],
    ["an upgraded landing whose add button names another page", "landing", html05(olderButton(' data-next-url="../receipt/"'))],
    ["an upgraded landing whose add button names no page", "landing", html05(olderButton(""))],
    ["a 0.4.43 landing", "landing", html05(landing, LOADER_04)],
    ["a starter-style checkout on 0.5.3", "checkout", html05('<form data-next-checkout="form"></form>', starterLoader)],
    ["data-next-go on 0.4.43, which never reads it", "checkout", html05(form('data-next-go="../upsell/"'), LOADER_04)],
  ];
  for (const [label, id, html] of cases) assert.deepEqual(await routingChecks(id, html), missing, label);
  // A blank tag in the plan asks for nothing, whatever the form names.
  assert.deepEqual((await routingChecks("checkout", fixturePage("checkout"), { hints: { "next-success-url": " " } })).qa, [["pass", null]]);
  // A tag on the page is judged as before, whatever the markup names.
  const tag = (route) => `${LOADER_05}<meta name="next-success-url" content="${at(route)}">`;
  assert.deepEqual(await routingChecks("checkout", html05(form('data-next-go="../upsell/"'), tag("upsell/"))), { qa: [["pass", at("upsell/")]], doctor: [] });
  assert.deepEqual(await routingChecks("checkout", html05(form('data-next-go="../upsell/"'), tag("receipt/"))), { qa: [["fail", at("receipt/")]], doctor: ["route_mismatch"] });
});

// --- WRONG_FIELD_NAME ----------------------------------------------------------

const API_FIELDS = '<form data-next-checkout><input data-next-checkout-field="first_name"><input data-next-checkout-field="line1"><input data-next-checkout-field="line2"><input data-next-checkout-field="state"><input data-next-checkout-field="postcode"><input data-next-checkout-field="billing-postcode"></form>';

test("WRONG_FIELD_NAME: 0.5's API field names pass on a 0.5 pin and still block, naming the 0.4 name, on 0.4.43", () => {
  assert.deepEqual(codeNames(scanPageMarkup(page(LOADER_05, API_FIELDS))), []);
  const legacy = scanPageMarkup(page(LOADER_04, API_FIELDS));
  const wrong = legacy.findings.filter((item) => item.code_name === "WRONG_FIELD_NAME");
  assert.deepEqual(wrong.map((item) => [item.detail.value, item.detail.suggestion, item.detail.since]), [
    ["line1", "address1", "0.5.0"],
    ["line2", "address2", "0.5.0"],
    ["state", "province", "0.5.0"],
    ["postcode", "postal", "0.5.0"],
  ]);
  // Any billing- suffix passes on every version, as before.
  // The campaigns.json pin stands in when the page has no exact loader pin.
  assert.deepEqual(codeNames(scanPageMarkup({ ...page("", API_FIELDS), sdk_version: "0.5.0" })), []);
  assert.ok(isSdk05("0.5.0") && isSdk05("0.6.1") && !isSdk05("0.4.43") && !isSdk05("0.5.0-beta.1") && !isSdk05(null));
});

test("WRONG_FIELD_NAME: the hint for an unknown name is the 0.5 name on a 0.5 pin and the 0.4 name below it", () => {
  const zip = '<form data-next-checkout><input data-next-checkout-field="zip"></form>';
  const on05 = scanPageMarkup(page(LOADER_05, zip)).findings[0];
  assert.equal(on05.detail.suggestion, "postcode");
  assert.match(on05.message, /the SDK 0\.5\.0 maps \(the SDK spelling is "postcode"\)/);
  assert.equal(scanPageMarkup(page(LOADER_04, zip)).findings[0].detail.suggestion, "postal");
});

// --- REMOVED_IN_SDK_05 ----------------------------------------------------------

const REMOVED_MARKUP = `
<div data-next-upsell="offer"><button data-next-action="accept-upsell">Yes</button><select data-next-upsell-select></select><div data-next-upsell-option></div><input data-next-upsell-quantity></div>
<form data-next-checkout data-prospect-config="{}" data-min-phone-digits="7"><input data-email-field><input data-phone-field></form>
<script>window.nextConfig = { apiKey: "pk_x", googleMaps: { apiKey: "" } };
next.on("upsell:accepted", () => {}); next.on('cart:package-swapped', () => {}); next.on("order:redirect-missing", () => {});
next.on("address:messages-loaded", () => {}); push({ event: "dl_package_swapped" }); next.fomo();</script>`;

test("REMOVED_IN_SDK_05: every removed 0.4 feature warns once on a 0.5 pin, and never on 0.4.43", () => {
  const on05 = scanPageMarkup(page(LOADER_05, REMOVED_MARKUP));
  const removed = on05.findings.filter((item) => item.code_name === "REMOVED_IN_SDK_05");
  assert.deepEqual(removed.map((item) => item.detail.feature).sort(), REMOVED_IN_05.map((feature) => feature.id).sort());
  assert.ok(removed.every((item) => item.severity === "warning" && item.code === `${SDK_MARKUP}.removed_in_sdk_05`));
  assert.match(removed.find((item) => item.detail.feature === "accept_upsell_action").message, /data-next-action="accept-upsell" \(<button> on p\.html\) is a 0\.4\.x feature SDK 0\.5\.0 removed, and p\.html runs SDK 0\.5\.0 \(its loader pin\)/);

  const on04 = scanPageMarkup(page(LOADER_04, REMOVED_MARKUP));
  assert.deepEqual(on04.findings.filter((item) => item.code_name === "REMOVED_IN_SDK_05"), []);
});

test("REMOVED_IN_SDK_05: a script inside <template> never runs, so its removed calls do not warn", () => {
  const inert = scanPageMarkup(page(LOADER_05, "<template><script>next.fomo(); window.nextConfig = { googleMaps: {} };</script></template>"));
  assert.deepEqual(inert.findings.filter((item) => item.code_name === "REMOVED_IN_SDK_05"), []);
});

test("REMOVED_IN_SDK_05: a removed name in a script comment does not warn; the same name in code or a string does", () => {
  const comments = "// SDK 0.5 removed nextConfig.googleMaps: a Google key set there is ignored.\n/* next.fomo() and next.on('upsell:accepted', fn) are gone */\nwindow.nextConfig = { apiKey: 'pk_x', url: 'https://example.test/a//b' };";
  const quiet = scanPageMarkup({ ...page(LOADER_05, "<p>hi</p>"), scripts: () => [{ src: "config.js", file: "config.js", content: comments }] });
  assert.deepEqual(quiet.findings.filter((item) => item.code_name === "REMOVED_IN_SDK_05"), []);
  const inline = scanPageMarkup(page(LOADER_05, "<script>// googleMaps: {}\npush({ event: 'dl_package_swapped' });</script>"));
  assert.deepEqual(inline.findings.filter((item) => item.code_name === "REMOVED_IN_SDK_05").map((item) => item.detail.feature), ["package_swapped_data_layer"]);
  assert.equal(stripJsComments("a // b\nc /* d\ne */ f 'g // h'"), "a     \nc     \n     f 'g // h'");
});

test("REMOVED_IN_SDK_05: a removed call in a local script the page loads is found, and the scripts are read only on a 0.5 pin", () => {
  let reads = 0;
  const scripts = () => {
    reads += 1;
    return [{ src: "config.js", file: "_site/example-campaign/config.js", content: "window.nextConfig = { googleMaps: { apiKey: '' } };" }];
  };
  const on05 = scanPageMarkup({ ...page(LOADER_05, "<p>hi</p>"), scripts });
  assert.deepEqual(on05.findings.map((item) => [item.detail.feature, item.detail.seen]), [["google_maps", "_site/example-campaign/config.js"]]);
  assert.equal(reads, 1);
  scanPageMarkup({ ...page(LOADER_04, "<p>hi</p>"), scripts });
  assert.equal(reads, 1, "a 0.4.x page's scripts are never read");
});

test("doctor --built warns REMOVED_IN_SDK_05 for a googleMaps key in the campaign's config.js, without blocking", () => withTempDir((dir) => {
  cpSync(FIXTURE, dir, { recursive: true });
  const landing = join(dir, "_site", SLUG, "landing", "index.html");
  writeFileSync(landing, readFileSync(landing, "utf8").replace("<style>", '<script src="../config.js"></script><style>'));
  writeFileSync(join(dir, "_site", SLUG, "config.js"), "window.nextConfig = { googleMaps: { apiKey: '' } };\n");
  const result = doctorBuiltOutput({ built: dir, slug: SLUG });
  assert.equal(result.ok, true);
  const removed = result.warnings.filter((issue) => issue.code === `${SDK_MARKUP}.removed_in_sdk_05`);
  assert.equal(removed.length, 1);
  assert.match(removed[0].message, /nextConfig\.googleMaps \(in \.\/_site\/example-campaign\/config\.js\)/);
}));

// --- SDK_05_MARKUP_ON_04_PIN ----------------------------------------------------

const MARKUP_05 = `
<form data-next-checkout><input data-next-field="first_name"><input data-next-field="email"><input data-next-field="card.expiry">
<div data-next-address="billing"><input data-next-field="postcode"></div><span data-next-query="cart.total"></span></form>
<div data-next-upsell="offer"><button data-next-action="acceptUpsell">Yes</button><a data-next-action="skipUpsell">No</a><button data-next-action="add-to-cart">Add</button></div>
<div data-next-option="three" data-next-items="1x3" data-next-promotion="spring"></div>`;

test("SDK_05_MARKUP_ON_04_PIN: 0.5-only markup blocks on a 0.4.x pin, naming each name and its 0.4.x spelling", () => {
  const scan = scanPageMarkup(page(LOADER_04, MARKUP_05));
  const found = scan.findings.filter((item) => item.code_name === "SDK_05_MARKUP_ON_04_PIN");
  assert.ok(found.every((item) => item.severity === "error" && item.code === `${SDK_MARKUP}.sdk_05_markup_on_04_pin`));
  assert.deepEqual(found.map((item) => [item.detail.markup, item.detail.sdk_04_spelling]), [
    ['data-next-field="first_name"', 'data-next-checkout-field="fname"'],
    ['data-next-field="email"', 'data-next-checkout-field="email"'],
    ['data-next-field="card.expiry"', 'data-next-checkout-field="exp-month" and data-next-checkout-field="exp-year"'],
    ['data-next-field="postcode"', 'data-next-checkout-field="billing-postal"'],
    ["data-next-query", "data-next-display (with the 0.4.x path names)"],
    ['data-next-action="acceptUpsell"', 'data-next-upsell-action="add" inside the data-next-upsell container'],
    ['data-next-action="skipUpsell"', 'data-next-upsell-action="skip" inside the data-next-upsell container'],
    ["data-next-option", "data-next-bundle-card with data-next-bundle-id, or data-next-toggle-card"],
    ["data-next-items", "data-next-bundle-items (a JSON array of packageId and quantity)"],
    ["data-next-promotion", null],
  ]);
  const accept = found.find((item) => item.detail.markup === 'data-next-action="acceptUpsell"');
  assert.match(accept.message, /data-next-action="acceptUpsell" \(<button> on p\.html\) is Campaign Cart SDK 0\.5 markup, and p\.html runs SDK 0\.4\.43 \(its loader pin\), which never reads it/);
  assert.match(accept.message, /Pin the SDK to 0\.5\.x, or use the 0\.4\.x spelling: data-next-upsell-action="add"/);
  assert.match(found.at(-1).message, /Pin the SDK to 0\.5\.x; 0\.4\.x has no spelling for it\.$/);
  // The campaigns.json pin stands in for a page with no exact loader pin.
  const campaign = scanPageMarkup({ ...page("", '<input data-next-field="line1">'), sdk_version: "0.4.42" }).findings;
  assert.deepEqual(campaign.map((item) => [item.code_name, item.detail.sdk_04_spelling, item.detail.sdk_version_source]), [["SDK_05_MARKUP_ON_04_PIN", 'data-next-checkout-field="address1"', "campaigns_json"]]);
});

test("SDK_05_MARKUP_ON_04_PIN: never raised on a 0.5 pin or a page with no exact released pin, nor for names 0.4.x reads", () => {
  const on04Pin = (scan) => scan.findings.filter((item) => item.code_name === "SDK_05_MARKUP_ON_04_PIN");
  assert.deepEqual(on04Pin(scanPageMarkup(page(LOADER_05, MARKUP_05))), []);
  for (const sdk_version of [null, "^0.4.43", "latest", "0.5.0-beta.1"]) {
    assert.deepEqual(on04Pin(scanPageMarkup({ ...page("", MARKUP_05), sdk_version })), [], String(sdk_version));
  }
  // data-next-action, data-next-checkout and data-next-cart-summary are names both index; only the 0.5 action values are flagged.
  const shared = '<form data-next-checkout="form"><input data-next-checkout-field="fname"></form><div data-next-cart-summary></div><button data-next-action="add-to-cart" data-next-package-id="1">Add</button>';
  assert.deepEqual(codeNames(scanPageMarkup(page(LOADER_04, shared))), []);
});

test("every 0.5-only data-next-* name has a recorded 0.4.x spelling entry (null where 0.4.x has none)", () => {
  assert.deepEqual(SDK_05_ONLY_ATTRIBUTES.filter((name) => !Object.hasOwn(SDK_05_ONLY_SDK_04_SPELLINGS, name)), []);
  assert.deepEqual(Object.keys(SDK_05_ONLY_SDK_04_SPELLINGS).filter((name) => !SDK_05_ONLY_ATTRIBUTES.includes(name)), []);
  assert.ok(SDK_05_ONLY_ATTRIBUTES.includes("data-next-field") && !SDK_05_ONLY_ATTRIBUTES.includes("data-next-action"));
});

// --- Campaign identity and QA binding: data-campaign ----------------------------

test("campaign identity reads the 0.5 loader's data-campaign and data-funnel, and blocks a page whose data-campaign drifts", () => {
  const identity = collectPageIdentity(page(LOADER_05, ""));
  assert.deepEqual(identity.api_keys.map((key) => [key.source, key.value]), [["loader data-campaign", "pk_example_sdk05"]]);
  assert.equal(identity.funnel, "example");
  // A 0.4 loader carries neither; the meta stays the funnel source.
  const legacy = collectPageIdentity(page(`${LOADER_04}<meta name="next-funnel" content="legacy">`, ""));
  assert.deepEqual(legacy.api_keys, []);
  assert.equal(legacy.funnel, "legacy");

  const borrowed = { page_id: "upsell", file: "upsell.html", content: `<html><head>${LOADER_05.replace("pk_example_sdk05", "pk_other_campaign")}</head><body></body></html>` };
  const gate = evaluateCampaignIdentity({ subject: {}, pages: [{ ...page(LOADER_05, ""), page_id: "checkout", file: "checkout.html" }, borrowed] });
  assert.equal(gate.status, "blocked");
  assert.deepEqual(gate.findings.map((finding) => finding.code), ["built_output.campaign_identity.api_key_drift"]);
});

test("QA binding evidence takes the 0.5 loader's data-campaign as the page's key", async () => {
  const html = `<!doctype html><html><head>${LOADER_05}</head><body></body></html>`;
  const observe = (value) => observeBinding({
    source: { ok: true, html },
    page: { url: "https://shop.example.test/example-campaign/checkout/" },
    expected: { value },
    scriptLoader: async () => ({ ok: false }),
  });
  const match = await observe("pk_example_sdk05");
  assert.equal(match.outcome, "match");
  assert.deepEqual(match.source_kinds, ["meta"]);
  assert.equal((await observe("pk_other")).outcome, "mismatch");
});

test("QA binding evidence reads an empty data-campaign as no source, not a mismatch", async () => {
  const html = `<!doctype html><html><head>${LOADER_05.replace('data-campaign="pk_example_sdk05"', 'data-campaign=" "')}</head><body></body></html>`;
  const observed = await observeBinding({
    source: { ok: true, html },
    page: { url: "https://shop.example.test/example-campaign/checkout/" },
    expected: { value: "pk_example_sdk05" },
    scriptLoader: async () => ({ ok: false }),
  });
  assert.equal(observed.outcome, "unknown");
});

// --- QA selectors ----------------------------------------------------------------

test("QA's checkout field selectors take the 0.4 name, the API name and the 0.5 data-next-field key", () => {
  assert.deepEqual(checkoutFieldSelectors("address1"), [
    '[data-next-checkout-field="address1"]',
    '[data-next-checkout-field="line1"]',
    '[data-next-field="line1"]',
  ]);
  assert.deepEqual(checkoutFieldSelectors("cc-number"), ['[data-next-checkout-field="cc-number"]', '[data-next-field="card.number"]']);
  assert.deepEqual(checkoutFieldSelectors("phone"), ['[data-next-checkout-field="phone"]', '[data-next-checkout-field="phone_number"]', '[data-next-field="phone"]', '[data-next-field="phone_number"]']);
  assert.deepEqual(checkoutFieldSelectors("cc-expiry"), ['[data-next-checkout-field="cc-expiry"]', '[data-next-field="card.expiry"]']);
  assert.equal(checkoutFieldSelector("billing-postal"), '[data-next-checkout-field="billing-postal"], [data-next-checkout-field="billing-postcode"], [data-next-address="billing"] [data-next-field="postcode"]');
  assert.equal(checkoutFieldSelector("email"), '[data-next-checkout-field="email"], [data-next-field="email"]');
});

test("QA's upsell spellings add 0.5's acceptUpsell and skipUpsell after the 0.4 spellings", () => {
  assert.deepEqual(UPSELL_ACTION_SPELLINGS, { accept: ["add", "accept", "acceptUpsell"], decline: ["skip", "decline", "skipUpsell"] });
});

// --- sdk repin: 0.4 → 0.5 --------------------------------------------------------

function staticRepo(dir, { loader, extra = "" }) {
  mkdirSync(join(dir, "funnel"), { recursive: true });
  writeFileSync(join(dir, "funnel", "index.html"), `<!doctype html><html><head>${loader}${extra}</head><body></body></html>\n`);
}

test("sdk repin refuses a 0.4 → 0.5 move while a loader is classic or a 0.4 dist file is referenced, and allows it once both are fixed", () => withTempDir((dir) => {
  staticRepo(dir, { loader: LOADER_04, extra: '<link rel="modulepreload" href="https://cdn.jsdelivr.net/gh/NextCommerceCo/campaign-cart@v0.4.43/dist/chunks/cart-abc.js">' });
  const refused = planSdkRepin({ targetRepo: dir, targetSdk: "0.5.0" });
  assert.equal(refused.ok, false);
  assert.equal(refused.status, "refused_cross_minor");
  assert.deepEqual(refused.rewrites, []);
  assert.deepEqual(refused.blockers.map((blocker) => blocker.reason.split(":")[0]), ['loader <script> is not type="module"', "0.4 dist layout reference"]);

  // Within 0.4 nothing changes.
  assert.equal(planSdkRepin({ targetRepo: dir, targetSdk: "0.4.44" }).status, "changes");

  staticRepo(dir, { loader: LOADER_04.replace("<script ", '<script type="module" ') });
  const allowed = planSdkRepin({ targetRepo: dir, targetSdk: "0.5.0" });
  assert.equal(allowed.status, "changes");
  assert.equal(allowed.rewrites.length, 1);
}));

test("sdk repin treats a classic loader.min.js and a data-type=\"module\" loader as classic, ignores an unterminated comment's tail, and keeps left_alone on a refusal", () => withTempDir((dir) => {
  const min = LOADER_04.replace("loader.js", "loader.min.js");
  staticRepo(dir, { loader: min, extra: '<script src="https://cdn.jsdelivr.net/gh/NextCommerceCo/campaign-cart@main/dist/loader.js" type="module"></script>' });
  const refusedMin = planSdkRepin({ targetRepo: dir, targetSdk: "0.5.0" });
  assert.equal(refusedMin.status, "refused_cross_minor");
  assert.equal(refusedMin.blockers.length, 1);
  assert.match(refusedMin.blockers[0].reason, /loader\.min\.js$/);
  assert.deepEqual(refusedMin.left_alone.not_semver.map((entry) => entry.ref), ["main"]);

  staticRepo(dir, { loader: min.replace("<script ", '<script data-type="module" ') });
  assert.equal(planSdkRepin({ targetRepo: dir, targetSdk: "0.5.0" }).status, "refused_cross_minor");

  staticRepo(dir, { loader: min.replace("<script ", '<script type="module" '), extra: `<!-- ${LOADER_04}` });
  assert.equal(planSdkRepin({ targetRepo: dir, targetSdk: "0.5.0" }).status, "changes");
}));

// --- CampaignSpec analytics -------------------------------------------------------

test("AnalyticsContractShape warns that blockedEvents does nothing on 0.5.0 only, and the custom provider on any 0.5 pin", () => {
  const spec = (sdkVersion, blockedEvents = ["dl_purchase"]) => ({
    runtime: { sdk_version: sdkVersion },
    analytics: { providers: { gtm: { enabled: true, containerId: "GTM-ABC", blockedEvents }, custom: { enabled: true, endpoint: "https://collect.example.test" } } },
  });
  const violations = (version, blocked) => AnalyticsContractShape.check(spec(version, blocked));
  const checks = (version, blocked) => violations(version, blocked).map((violation) => violation.data.check).sort();
  assert.deepEqual(checks("0.5.0"), ["blocked-events-ignored-sdk-05", "custom-provider-ignored-sdk-05"]);
  const ignored = violations("0.5.0").find((violation) => violation.data.check === "blocked-events-ignored-sdk-05");
  // 0.5.2 filters per destination by tracking event name; the advice names both ways out.
  assert.match(ignored.message, /Pin 0\.5\.1 or later/);
  assert.match(ignored.message, /destinations\.<gtm\|ga4\|meta\|rudderstack>\.blockedEvents/);
  assert.doesNotMatch(ignored.message, /own tag|only turns a destination on or off/);
  // 0.5.1 reads blockedEvents again (deprecated); custom stays unsupported.
  assert.deepEqual(checks("0.5.1"), ["custom-provider-ignored-sdk-05"]);
  assert.deepEqual(checks("0.6.0"), ["custom-provider-ignored-sdk-05"]);
  assert.deepEqual(checks("0.4.43"), []);
  // dl_package_swapped is never sent on 0.5, so blocking it blocks nothing.
  assert.deepEqual(checks("0.5.1", ["dl_package_swapped"]), ["blocked-event-not-sent-sdk-05", "custom-provider-ignored-sdk-05"]);
  assert.deepEqual(checks("0.5.0", ["dl_package_swapped"]), ["blocked-events-ignored-sdk-05", "custom-provider-ignored-sdk-05"]);
  assert.deepEqual(checks("0.4.43", ["dl_package_swapped"]), []);
});

// Each 0.4 spelling a blocker names must be one the 0.4 SDK wires when copied
// as written: the certified checkouts carry these values.
test("sdk04Spelling names the value a wired 0.4 control needs", () => {
  assert.equal(sdk04Spelling("data-next-field", "code"), 'data-next-coupon="input" (and data-next-coupon="apply" on the apply control)');
  assert.equal(sdk04Spelling("data-next-field", "billing_same_as_shipping"), '<input type="checkbox" name="use_shipping_address">');
  assert.equal(sdk04Spelling("data-next-payment"), 'data-next-payment-method="<method>" and data-next-payment-form="<method>"');
  assert.equal(sdk04Spelling("data-next-each", "slots"), 'data-next-bundle-slots-for="<bundle-selector-id>"');
});
