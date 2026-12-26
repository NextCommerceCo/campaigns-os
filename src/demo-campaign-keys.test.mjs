// Starter-template demo campaign keys are refused where a run speaks for a
// merchant campaign (#701): packet-mode doctor, `doctor --built` on built
// merchant pages, and qa run. `doctor --built` on a raw starter family render
// (`_site/<family>/`) is not refused; the certified-family goldens cover that.

import assert from "node:assert/strict";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { CAMPAIGN_IDENTITY_KINDS, evaluateCampaignIdentity } from "./campaign-identity.mjs";
import { DEMO_CAMPAIGN_KEYS_PATH, demoCampaignKeys, isDemoCampaignKey, parseDemoCampaignKeys } from "./demo-campaign-keys.mjs";
import { validateCampaignIdentity } from "./doctor/checks.mjs";
import { doctorBuiltOutput, doctorPacket } from "./doctor/inspect.mjs";
import { demoBoundAssertion, demoExpectedAssertion, expectedBinding, observeBinding, sentDemoKey, sentKeyAssertions } from "./qa-binding-evidence.mjs";
import { __qaNodeTestHooks } from "./qa-node.mjs";

const CONTRACT = JSON.parse(readFileSync(DEMO_CAMPAIGN_KEYS_PATH, "utf8"));
const DEMO_KEYS = CONTRACT.keys.map((entry) => entry.key);
const MERCHANT_KEY = "merchantcampaignkey01";
const SLUG = "example-campaign";

test("the contract lists both starter-template keys, and only those are demo keys", () => {
  assert.equal(CONTRACT.schema_version, "demo-campaign-keys/v0");
  assert.deepEqual(DEMO_KEYS, ["LLbBgtusfE2zopDcjnOY9NbrlN690zSjuedqQ04J", "Fdm0h0Jcm8TfhkBvhIhP0xDQzc5F5Ev8oNHnlv91"]);
  assert.equal(demoCampaignKeys().size, 2);
  for (const key of DEMO_KEYS) assert.equal(isDemoCampaignKey(` ${key} `), true);
  assert.equal(isDemoCampaignKey(MERCHANT_KEY), false);
  assert.equal(isDemoCampaignKey(null), false);
});

test("a malformed contract fails loudly instead of dropping a key", () => {
  const ok = { schema_version: "demo-campaign-keys/v0", keys: [{ key: "abc12345" }] };
  assert.deepEqual([...parseDemoCampaignKeys(ok)], ["abc12345"]);
  assert.throws(() => parseDemoCampaignKeys({ ...ok, keys: ["abc12345"] }), /keys\[0\] must be an object/);
  assert.throws(() => parseDemoCampaignKeys({ ...ok, keys: { key: "abc12345" } }), /keys must be a non-empty array/);
  assert.throws(() => parseDemoCampaignKeys({ ...ok, keys: [] }), /keys must be a non-empty array/);
  assert.throws(() => parseDemoCampaignKeys({ ...ok, schema_version: "other" }), /schema_version/);
});

test("a demo key as the expected key never asks pages to adopt it", () => {
  const gate = evaluateCampaignIdentity({ pages: [builtPage(MERCHANT_KEY)], refuseDemoKeys: true, expectedApiKey: { key: DEMO_KEYS[0], source: "packet.campaign.campaigns_api_key" } });
  assert.equal(gate.status, "pass", JSON.stringify(gate.findings));
});

function builtPage(key) {
  return {
    page_id: "checkout",
    file: `_site/${SLUG}/checkout/index.html`,
    content: `<html><head><script src="/${SLUG}/config.js"></script><meta name="next-page-type" content="checkout"></head></html>`,
    scripts: [{ src: `/${SLUG}/config.js`, file: `_site/${SLUG}/config.js`, content: `window.nextConfig = { apiKey: "${key}" };` }],
  };
}

for (const demoKey of DEMO_KEYS) {
  test(`the identity gate refuses a page bound to ${demoKey.slice(0, 6)}… only when asked to`, () => {
    const refused = evaluateCampaignIdentity({ pages: [builtPage(demoKey)], refuseDemoKeys: true });
    assert.equal(refused.status, "blocked");
    assert.deepEqual(refused.findings.map((finding) => finding.code), [CAMPAIGN_IDENTITY_KINDS.demo_key_bound]);
    const [finding] = refused.findings;
    assert.match(finding.message, /^_site\/example-campaign\/config\.js is bound to a starter-template demo campaign key/);
    assert.equal(finding.message.split(". ").length, 2, "two sentences");
    // The config file leads: `npm run config` needs an interactive terminal.
    const fix = /Put the merchant campaign's own key in src\/<slug>\/assets\/config\.js \(or run `npm run config` in an interactive terminal\), then rebuild\.$/;
    assert.match(finding.message, fix);
    assert.match(refused.required_actions[0].description, fix);

    // A raw family render (doctor --built) is not refused.
    assert.equal(evaluateCampaignIdentity({ pages: [builtPage(demoKey)] }).status, "pass");

    // With the merchant's key expected, the demo finding replaces the generic mismatch.
    const withExpected = evaluateCampaignIdentity({ pages: [builtPage(demoKey)], refuseDemoKeys: true, expectedApiKey: { key: MERCHANT_KEY, source: "packet.campaign.campaigns_api_key" } });
    assert.deepEqual(withExpected.findings.map((finding) => finding.kind), ["demo_key_bound"]);
  });
}

test("packet-mode doctor blocks a built page bound to a demo key", () => {
  const repo = mkdtempSync(join(tmpdir(), "demo-key-identity-"));
  try {
    mkdirSync(join(repo, "_site", SLUG, "checkout"), { recursive: true });
    writeFileSync(join(repo, "_site", SLUG, "config.js"), `window.nextConfig = {\n  apiKey: "${DEMO_KEYS[1]}",\n};\n`);
    writeFileSync(join(repo, "_site", SLUG, "checkout", "index.html"), `<html><head><script src="/${SLUG}/config.js"></script><meta name="next-page-type" content="checkout"></head><body></body></html>`);
    const errors = [];
    validateCampaignIdentity({ packet: { campaign: { public_route_slug: SLUG, campaigns_api_key: MERCHANT_KEY } }, errors, ready: [], derived: { target_repo: repo, checkpoint_gates: [] } });
    assert.deepEqual(errors.map((issue) => issue.code), [CAMPAIGN_IDENTITY_KINDS.demo_key_bound]);
  } finally {
    rmSync(repo, { recursive: true, force: true });
  }
});

test("doctor --built blocks a built merchant site bound to a demo key while allowing a raw starter family render", () => {
  const writeBuilt = (slug, key) => {
    const repo = mkdtempSync(join(tmpdir(), `demo-key-built-${slug}-`));
    mkdirSync(join(repo, "_site", slug, "checkout"), { recursive: true });
    writeFileSync(join(repo, "_site", slug, "config.js"), `window.nextConfig = {\n  apiKey: "${key}",\n};\n`);
    writeFileSync(join(repo, "_site", slug, "checkout", "index.html"), `<html><head><script src="/${slug}/config.js"></script><meta name="next-page-type" content="checkout"></head><body></body></html>`);
    return repo;
  };

  const merchantRepo = writeBuilt(SLUG, DEMO_KEYS[0]);
  const starterRepo = writeBuilt("apollo", DEMO_KEYS[0]);
  try {
    const withoutFamily = doctorBuiltOutput({ built: merchantRepo });
    assert.equal(withoutFamily.ok, false);
    assert.equal(withoutFamily.status, "blocked");
    assert.ok(withoutFamily.errors.some((issue) => issue.code === CAMPAIGN_IDENTITY_KINDS.demo_key_bound));

    const withFamily = doctorBuiltOutput({ built: merchantRepo, family: "apollo" });
    assert.equal(withFamily.ok, false);
    assert.ok(withFamily.errors.some((issue) => issue.code === CAMPAIGN_IDENTITY_KINDS.demo_key_bound));

    const outsideSite = join(merchantRepo, "dist");
    cpSync(join(starterRepo, "_site"), outsideSite, { recursive: true });
    const explicitSlug = doctorBuiltOutput({ built: outsideSite, slug: "apollo" });
    assert.ok(explicitSlug.errors.some((issue) => issue.code === CAMPAIGN_IDENTITY_KINDS.demo_key_bound));

    // A merchant can keep both the family route and its source config layout.
    const assets = join(starterRepo, "src", "apollo", "assets");
    mkdirSync(assets, { recursive: true });
    cpSync(join(starterRepo, "_site", "apollo", "config.js"), join(assets, "config.js"));
    for (const family of [undefined, "apollo"]) {
      const merchant = doctorBuiltOutput({ built: starterRepo, slug: "apollo", family });
      assert.ok(merchant.errors.some((issue) => issue.code === CAMPAIGN_IDENTITY_KINDS.demo_key_bound));
    }

    writeFileSync(join(starterRepo, "template-verification.json"), JSON.stringify({
      schema_version: "template-verification-manifest/v1",
      repository: "NextCommerceCo/campaign-cart-starter-templates",
      families: { apollo: { campaigns_os_status: "certified" } },
    }));
    const rawStarter = doctorBuiltOutput({ built: starterRepo, family: "apollo" });
    assert.equal(rawStarter.errors.some((issue) => issue.code === CAMPAIGN_IDENTITY_KINDS.demo_key_bound), false);
  } finally {
    rmSync(merchantRepo, { recursive: true, force: true });
    rmSync(starterRepo, { recursive: true, force: true });
  }
});

function packetFixture(mutate) {
  const dir = mkdtempSync(join(tmpdir(), "demo-key-packet-"));
  cpSync(new URL("../examples", import.meta.url).pathname, join(dir, "examples"), { recursive: true });
  const packetPath = join(dir, "examples/build-packet.basic.json");
  const packet = JSON.parse(readFileSync(packetPath, "utf8"));
  const specPath = join(dir, "examples", packet.spec.local_path);
  const spec = JSON.parse(readFileSync(specPath, "utf8"));
  mutate(packet, spec);
  writeFileSync(packetPath, JSON.stringify(packet, null, 2));
  writeFileSync(specPath, JSON.stringify(spec, null, 2));
  return { dir, packetPath };
}

for (const [where, mutate, source] of [
  ["packet", (packet) => { packet.campaign.campaigns_api_key = DEMO_KEYS[0]; }, "packet.campaign.campaigns_api_key"],
  ["CampaignSpec", (_packet, spec) => { spec.campaign.campaigns_api_key = DEMO_KEYS[1]; }, "the packet-local CampaignSpec campaign.campaigns_api_key"],
]) {
  test(`doctor blocks a ${where} that names a demo key as the campaign's key`, () => {
    const { dir, packetPath } = packetFixture(mutate);
    try {
      const result = doctorPacket(packetPath);
      const demo = result.errors.find((issue) => issue.code === "campaign.api_key_demo");
      assert.ok(demo, JSON.stringify(result.errors.map((issue) => issue.code)));
      assert.equal(demo.message, `The Campaigns API key in ${source} is a starter-template demo campaign key, so every check and record would describe NEXT's demo campaign, not the merchant's. Put the merchant campaign's own key there.`);
      assert.deepEqual(demo.detail, { source });
      assert.equal(result.ready.some((line) => line.startsWith("Campaigns API key available")), false);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
}

test("qa refuses a demo key named as the expected key, and one sent by the SDK", () => {
  assert.equal(demoExpectedAssertion({ value: MERCHANT_KEY }), null);
  assert.equal(demoExpectedAssertion({ value: null }), null);
  const expected = demoExpectedAssertion({ value: DEMO_KEYS[0], source: "packet" });
  assert.equal(expected.severity, "blocker");
  assert.equal(expected.status, "fail");
  assert.equal(JSON.stringify(expected).includes(DEMO_KEYS[0]), false, "the key is not recorded");
  assert.match(expected.actual, /^The campaign's key \(from the Build Packet\)/);
  const fromEnv = demoExpectedAssertion(expectedBinding({ packet: { campaign: { api_key_source: "env:CAMPAIGNS_API_KEY" } } }, { CAMPAIGNS_API_KEY: DEMO_KEYS[1] }));
  assert.match(fromEnv.actual, /^The campaign's key \(env:CAMPAIGNS_API_KEY\)/);
  assert.equal(fromEnv.evidence.source, "env:CAMPAIGNS_API_KEY");
  assert.equal(sentDemoKey([MERCHANT_KEY]), false);
  assert.equal(sentDemoKey([MERCHANT_KEY, DEMO_KEYS[1]]), true);
});

const qaPage = { page_id: "checkout", page_type: "checkout", url: "https://fixture.example.test/checkout" };

test("the browser pass emits demo-campaign-key-sent when the SDK sent a demo key", () => {
  const rows = sentKeyAssertions(qaPage, [DEMO_KEYS[0]], { value: MERCHANT_KEY });
  assert.deepEqual(rows.map((row) => [row.id, row.status, row.severity ?? null]), [
    ["page-binding:checkout", "fail", "blocker"],
    ["demo-campaign-key-sent:checkout", "fail", "blocker"],
  ]);
  assert.deepEqual(rows[1].evidence.source_kinds, ["sdk_request"]);
  assert.equal(JSON.stringify(rows).includes(DEMO_KEYS[0]), false);
  assert.deepEqual(sentKeyAssertions(qaPage, [MERCHANT_KEY], { value: MERCHANT_KEY }).map((row) => row.id), ["page-binding:checkout"]);
});

test("demo source kinds name only the source that declared the demo key", async () => {
  const demoBound = [];
  await observeBinding({
    source: { ok: true, html: `<meta name="next-api-key" content="${MERCHANT_KEY}"><script>window.nextConfig = {apiKey: ${JSON.stringify(DEMO_KEYS[0])}};</script>` },
    page: qaPage, expected: { value: MERCHANT_KEY }, scriptLoader: async () => ({ ok: false }), demoBound,
  });
  assert.deepEqual(demoBound, ["inline"]);
});

for (const demoKey of DEMO_KEYS) {
  test(`qa page checks block a served page bound to ${demoKey.slice(0, 6)}…`, async () => {
    const { assertions } = await __qaNodeTestHooks.runPageChecks(qaPage, {}, {
      sourceLoader: async () => ({ ok: true, status: 200, status_text: "OK", html: `<script>window.nextConfig = {apiKey: ${JSON.stringify(demoKey)}};</script>` }),
      bindingExpected: { value: MERCHANT_KEY },
      bindingScriptLoader: async () => ({ ok: false }),
    });
    const demo = assertions.find((item) => item.id === "demo-campaign-key:checkout");
    assert.ok(demo, JSON.stringify(assertions.map((item) => item.id)));
    assert.equal(demo.family, "api-metadata");
    assert.equal(demo.status, "fail");
    assert.equal(demo.severity, "blocker");
    assert.deepEqual(demo.evidence, { observation: "static_declaration", source_kinds: ["inline"], contract: "contracts/demo-campaign-keys.v0.json" });
    assert.match(demo.actual, /^This page is bound to a starter-template demo campaign key/);
    assert.equal(JSON.stringify(demo).includes(demoKey), false);
  });
}

const resolvedRun = (spec) => ({
  themeGate: { status: "not_applicable", code: "theme_gate.no_theme_context", reason: "Synthetic fixture." },
  polishGate: { status: "not_applicable", code: "polish.not_applicable", reason: "Synthetic fixture." },
  checkpointGates: [], qaWaivers: {}, analyticsCaptureTarget: { url: null, source: "unresolved" },
  brandContract: null, brandContractStatus: "not_evaluated", packetPath: null, packet: null,
  mapId: "demo-fixture", publicRouteSlug: "demo-fixture", proxyBase: "https://fixture.example.test",
  baseUrl: "https://fixture.example.test/", specPath: null, specSource: "test", portalManaged: false,
  rawSpec: spec, spec, specVersion: "4.3", specHash: "sha256:fixture", templateFamily: null,
  commerceStructureContract: null, topologies: [{ funnel_id: "default", pages: [qaPage] }],
});

test("qa run against a demo-bound page is blocked (exit 4), never a completed QA", async () => {
  const outputDir = mkdtempSync(join(tmpdir(), "demo-key-qa-run-"));
  const previous = globalThis.fetch;
  globalThis.fetch = async (url) => {
    if (new URL(String(url)).pathname === "/api/campaign") return new Response(JSON.stringify({ ok: false, status: 404, upstream_shape: "array", error: "No campaign found for this key" }), { status: 404 });
    return new Response(`<script>window.nextConfig = {apiKey: ${JSON.stringify(DEMO_KEYS[0])}};</script>`);
  };
  const spec = { schema_version: "4.3", campaign: { slug: "demo-fixture", campaigns_api_key: DEMO_KEYS[0] }, funnels: [] };
  try {
    const result = await __qaNodeTestHooks.runResolvedQa({ _: ["qa", "run"], "output-dir": outputDir, "no-post-verdict": true, "no-remit": true }, resolvedRun(spec));
    const ids = result.verdict.assertions.filter((item) => item.severity === "blocker").map((item) => item.id);
    assert.ok(ids.includes("demo-campaign-key:expected"), JSON.stringify(ids));
    assert.ok(ids.includes("demo-campaign-key:checkout"), JSON.stringify(ids));
    assert.equal(result.verdict.disposition, "blocked");
  } finally {
    globalThis.fetch = previous;
    rmSync(outputDir, { recursive: true, force: true });
  }
});

// A direct API order for a page that declares `pageKey`, sent with the key the
// operator passes. Every request is answered here, so a sent order is counted.
async function runDirectApiOrder(pageKey, keyArgs = { "api-key": MERCHANT_KEY }) {
  const outputDir = mkdtempSync(join(tmpdir(), "demo-key-qa-order-"));
  const previous = globalThis.fetch;
  const orders = [];
  globalThis.fetch = async (url, init = {}) => {
    const { pathname } = new URL(String(url));
    if (pathname === "/api/campaign") return new Response(JSON.stringify({ ok: false, status: 404, upstream_shape: "array", error: "No campaign found for this key" }), { status: 404 });
    if (init.method === "POST") {
      orders.push(pathname);
      return new Response(JSON.stringify({ number: 1001, ref_id: "ref-1001", lines: [{}] }), { status: 201 });
    }
    return new Response(`<script>window.nextConfig = {apiKey: ${JSON.stringify(pageKey)}};</script>`);
  };
  const spec = { schema_version: "4.3", campaign: { slug: "demo-fixture", campaigns_api_key: MERCHANT_KEY }, funnels: [] };
  try {
    const { verdict } = await __qaNodeTestHooks.runResolvedQa({
      _: ["qa", "run"], "output-dir": outputDir, "no-post-verdict": true, "no-remit": true,
      "legacy-api-test-order": "accept", cart: "1:1", ...keyArgs, "campaigns-api-base": "https://fixture.example.test/api/v1",
    }, resolvedRun(spec));
    return { orders, verdict, demo: verdict.assertions.find((item) => item.id === "demo-campaign-key:checkout") };
  } finally {
    globalThis.fetch = previous;
    rmSync(outputDir, { recursive: true, force: true });
  }
}

test("qa run sends no test order while a served page is bound to a demo key, and sends it once the key is the merchant's", async () => {
  const stopped = await runDirectApiOrder(DEMO_KEYS[0]);
  assert.deepEqual(stopped.orders, []);
  assert.deepEqual(stopped.verdict.test_orders, []);
  assert.equal(stopped.verdict.disposition, "blocked");
  assert.match(stopped.demo.actual, /No test order was started, because the demo key is still in place\.$/);

  const placed = await runDirectApiOrder(MERCHANT_KEY);
  assert.deepEqual(placed.orders, ["/api/v1/orders/"]);
  assert.equal(placed.verdict.test_orders.length, 1);
  assert.equal(placed.demo, undefined);
});

test("a demo key given by hand for the direct API order stops that order, on a page bound to the merchant's key", async () => {
  const previous = process.env.QA_CAMPAIGNS_API_KEY;
  process.env.QA_CAMPAIGNS_API_KEY = DEMO_KEYS[1];
  try {
    for (const [keyArgs, named] of [[{ "api-key": DEMO_KEYS[0] }, /^The key in --api-key is/], [{}, /^The key in QA_CAMPAIGNS_API_KEY is/]]) {
      const { orders, verdict } = await runDirectApiOrder(MERCHANT_KEY, keyArgs);
      assert.deepEqual(orders, []);
      assert.deepEqual(verdict.test_orders, []);
      assert.equal(verdict.disposition, "blocked");
      const row = verdict.assertions.find((item) => item.id === "demo-campaign-key:legacy-api-test-order");
      assert.deepEqual([row?.status, row?.severity], ["fail", "blocker"]);
      assert.match(row.actual, named);
      assert.match(row.actual, /No test order was started\.$/);
      assert.ok(!DEMO_KEYS.some((key) => JSON.stringify(row).includes(key)), "the row does not print the key");
    }
    // The flag decides, not the environment.
    assert.equal((await runDirectApiOrder(MERCHANT_KEY)).orders.length, 1);
  } finally {
    if (previous === undefined) delete process.env.QA_CAMPAIGNS_API_KEY;
    else process.env.QA_CAMPAIGNS_API_KEY = previous;
  }
});

test("each demo-key blocker keeps the browser order run from starting; other blockers do not", async () => {
  const topologies = [{ funnel_id: "default", pages: [
    { ...qaPage, packages: [{ ref_id: 1, qty: 1 }], expected_next_url: "https://fixture.example.test/upsell" },
    { page_id: "upsell", page_type: "upsell", url: "https://fixture.example.test/upsell" },
  ] }];
  const run = async (rows, mode) => {
    const assertions = structuredClone(rows);
    let started = 0;
    const result = await __qaNodeTestHooks.maybeRunTestOrders({ args: { "test-order": mode }, resolved: { topologies, spec: {} }, runId: "demo-key", assertions }, {
      async runBrowser() { started += 1; return { orders: [{ ref_id: "ref-1" }], assertions: [] }; },
    });
    return { started, result, row: (id) => assertions.find((item) => item.id === id) };
  };
  const sent = (key) => sentKeyAssertions(qaPage, [key], { value: MERCHANT_KEY });
  for (const blocker of [demoExpectedAssertion({ value: DEMO_KEYS[0], source: "packet" }), demoBoundAssertion(qaPage, "static_declaration", ["inline"]), sent(DEMO_KEYS[0])[1]]) {
    const { started, result, row } = await run([blocker], "tiers");
    assert.equal(started, 0, blocker.id);
    assert.deepEqual(result.orders, []);
    assert.deepEqual(result.receiptAnalytics, { plannedPlanIds: [], attempts: [] });
    assert.equal(row(blocker.id).severity, "blocker");
    assert.match(row(blocker.id).actual, /No test order was started/);
    // What went untested is still named, never left out.
    assert.equal(row("browser-test-order:upsell-action-coverage").status, "manual_review");
    assert.match(row("browser-test-order:upsell-action-coverage").actual, /^the demo campaign key stopped the test orders: no test order was placed.*upsell/);
    assert.deepEqual(row("browser-test-order:tier-coverage").evidence.not_ordered, ["1"]);
  }
  // A run that asked for no order says nothing about orders on the blocker.
  const off = await run([demoBoundAssertion(qaPage, "static_declaration", ["inline"])], "off");
  assert.doesNotMatch(off.row("demo-campaign-key:checkout").actual, /test order/);
  // Another campaign's own key is a page-binding blocker, which stops no order run.
  assert.equal((await run(sent("another-campaign-key"), "common")).started, 1);
  assert.equal((await run([], "common")).started, 1);
});
