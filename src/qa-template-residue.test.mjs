import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { __qaBrowserTestHooks } from "./qa-browser.mjs";
import {
  forbiddenComputedColors,
  loadTemplateBrandContract,
  paymentChromeAssetHashes,
  placeholderTextResidueMatches,
  resolveContractExtendsChain,
} from "./template-brand-contract.mjs";

const {
  templateResidueAssertions,
  computedStyleResidueAssertions,
  logoResidueAssertion,
  methodPaymentArtifacts,
  referencedAssetBasenames,
  referencedAssetUrl,
  assetTextCarriesMethod,
  assetBytesMatchShipped,
  partitionReferencedAssets,
  fetchAssetBytes,
  decodeAssetBase64,
  readBoundedAssetText,
  ASSET_FETCH_TIMEOUT_MS,
  ASSET_FETCH_MAX_BYTES,
  paymentChromeResidueAssertion,
  pricingVisibilityAssertions,
  upsellPriceVisibilityAssertion,
  checkoutPriceVisibilityAssertion,
  checkoutTotalSelectors,
  placeholderTextResidueAssertion,
  demoAssetResidueAssertion,
} = __qaBrowserTestHooks;

const demeter = loadTemplateBrandContract("demeter");
const forbidden = forbiddenComputedColors(demeter);
const checkoutPage = { page_id: "checkout", page_type: "checkout", url: "https://example.test/c/checkout/" };
const upsellPage = { page_id: "upsell-1", page_type: "upsell", url: "https://example.test/c/upsell/" };

test("computed-style residue fails when a commerce surface renders the starter palette", () => {
  // The dogfood escape: checkout submit button shipped --brand--color--primary #3c7dff.
  const results = computedStyleResidueAssertions({
    page: checkoutPage,
    evidence: [{
      id: "checkout_submit_button",
      selector: ".submit-button",
      optional: false,
      found: true,
      properties: { "background-color": "rgb(60, 125, 255)", "border-color": "rgb(10, 38, 92)" },
    }],
    forbidden,
    severity: "blocker",
  });

  assert.equal(results.length, 1);
  const result = results[0];
  assert.equal(result.id, "template-residue:checkout:style:checkout_submit_button");
  assert.equal(result.family, "template_residue");
  assert.equal(result.status, "fail");
  assert.equal(result.severity, "blocker");
  assert.equal(result.expected, "not rgb(60, 125, 255) (starter default --brand--color--primary)");
  assert.equal(result.actual, "rgb(60, 125, 255)");
  assert.equal(result.evidence.selector, ".submit-button");
  assert.equal(result.evidence.property, "background-color");
  assert.equal(result.evidence.page_url, checkoutPage.url);
  // both starter defaults are reported
  assert.equal(result.evidence.matches.length, 2);
});

test("computed-style residue passes branded surfaces; under a waived gate residue is a warn row, not a fail", () => {
  const pass = computedStyleResidueAssertions({
    page: checkoutPage,
    evidence: [{ id: "checkout_submit_button", selector: ".submit-button", optional: false, found: true, properties: { "background-color": "rgb(34, 85, 51)" } }],
    forbidden,
    severity: "blocker",
  })[0];
  assert.equal(pass.status, "pass");
  assert.equal(pass.severity, undefined);

  const waived = computedStyleResidueAssertions({
    page: checkoutPage,
    evidence: [{ id: "checkout_submit_button", selector: ".submit-button", optional: false, found: true, properties: { "background-color": "#3c7dff" } }],
    forbidden,
    severity: "warn",
  })[0];
  // The theme waiver promised "those rows downgrade to warn"; a row that
  // reads `status: fail` under a waiver is the unwaived shape with a tag.
  assert.equal(waived.status, "warn");
  assert.equal(waived.severity, "warn");
  assert.equal(waived.id, "template-residue:checkout:style:checkout_submit_button");
  assert.match(waived.expected, /starter default/);
});

test("missing selectors: optional contract entries skip, required ones warn (contract drift, not a blocker)", () => {
  const results = computedStyleResidueAssertions({
    page: checkoutPage,
    evidence: [
      { id: "announcement_bar", selector: ".announcement", optional: true, found: false, properties: {} },
      { id: "checkout_submit_button", selector: ".submit-button", optional: false, found: false, properties: {} },
    ],
    forbidden,
    severity: "blocker",
  });
  assert.equal(results[0].status, "skipped");
  assert.equal(results[0].severity, undefined);
  assert.equal(results[1].status, "warn");
  assert.equal(results[1].severity, "warn");
  assert.match(results[1].evidence.note, /contract bug/);
});

test("logo residue fails on the starter asset basename, passes branded logos, skips when absent", () => {
  const logo = demeter.default_residue.logo;
  const fail = logoResidueAssertion({ page: checkoutPage, logo, sources: ["/c/images/next-logo.png"], severity: "blocker" });
  assert.equal(fail.id, "template-residue:checkout:logo");
  assert.equal(fail.status, "fail");
  assert.equal(fail.severity, "blocker");

  const pass = logoResidueAssertion({ page: checkoutPage, logo, sources: ["/c/images/acme-logo.svg"], severity: "blocker" });
  assert.equal(pass.status, "pass");
  assert.equal(pass.severity, undefined);

  const skipped = logoResidueAssertion({ page: checkoutPage, logo, sources: [], severity: "blocker" });
  assert.equal(skipped.status, "skipped");

  const waived = logoResidueAssertion({ page: checkoutPage, logo, sources: ["/c/images/next-logo.png"], severity: "warn" });
  assert.equal(waived.status, "warn");
  assert.equal(waived.severity, "warn");
  assert.match(waived.actual, /starter logo asset still referenced/);
});

test("payment chrome artifacts split per method; shared chrome counts for any unsupported method", () => {
  const chrome = demeter.default_residue.payment_chrome;
  const paypal = methodPaymentArtifacts(chrome, "paypal");
  assert.deepEqual(paypal.selectors, [".payment-method__icon--paypal-logo", ".payment-method__icon--paypal-txt"]);
  assert.ok(paypal.assets.includes("images/paypal-logo.svg"));
  assert.ok(paypal.assets.includes("images/upsell-payment-logos.svg"), "shared chrome is implied residue");
  assert.ok(!paypal.assets.includes("images/klarna-logo.svg"));

  const klarna = methodPaymentArtifacts(chrome, "klarna");
  assert.deepEqual(klarna.selectors, [".payment-method__icon--klarna-logo"]);
  assert.ok(klarna.assets.includes("images/klarna-logo.svg"));
  assert.ok(!klarna.assets.includes("images/paypal.svg"));
});

test("payment chrome residue fails on a visible selector match or a referenced asset filename", () => {
  const chrome = demeter.default_residue.payment_chrome;
  const artifacts = methodPaymentArtifacts(chrome, "paypal");

  const html = '<img src="../images/upsell-payment-logos.svg" alt="payments">';
  const referencedAssets = referencedAssetBasenames(html, artifacts.assets);
  assert.deepEqual(referencedAssets, ["upsell-payment-logos.svg"]);

  const fail = paymentChromeResidueAssertion({
    page: upsellPage,
    method: "paypal",
    artifacts,
    visibleMatches: [],
    referencedAssets,
    severity: "blocker",
  });
  assert.equal(fail.id, "template-residue:upsell-1:payment-chrome:paypal");
  assert.equal(fail.family, "template_residue");
  assert.equal(fail.status, "fail");
  assert.equal(fail.severity, "blocker");
  assert.match(fail.actual, /upsell-payment-logos\.svg/);

  const pass = paymentChromeResidueAssertion({
    page: upsellPage,
    method: "paypal",
    artifacts,
    visibleMatches: [],
    referencedAssets: referencedAssetBasenames("<main>clean page</main>", artifacts.assets),
    severity: "blocker",
  });
  assert.equal(pass.status, "pass");

  const visible = paymentChromeResidueAssertion({
    page: checkoutPage,
    method: "klarna",
    artifacts: methodPaymentArtifacts(chrome, "klarna"),
    visibleMatches: [{ selector: ".payment-method__icon--klarna-logo", visible_count: 1 }],
    referencedAssets: [],
    severity: "warn",
  });
  assert.equal(visible.status, "warn");
  assert.equal(visible.severity, "warn");
  assert.match(visible.actual, /residue found/);
});

test("upsell pricing visibility: zero visible price rows is a blocker, one or more passes with the count", () => {
  const selectors = demeter.pricing_surfaces.surfaces.upsell.price_row_selectors;

  // The dogfood escape: .rr-full-price .price-wrapper:first-child { display:none!important }
  const hidden = upsellPriceVisibilityAssertion({ page: upsellPage, selectors, visibleCount: 0 });
  // page-scoped: a funnel with two upsells emits one row per page, so the id
  // carries the page like template-residue:<page>:* and meta:<page>:* do
  assert.equal(hidden.id, "pricing.upsell_price_visible:upsell-1");
  assert.equal(upsellPriceVisibilityAssertion({ page: { ...upsellPage, page_id: "upsell-2" }, selectors, visibleCount: 1 }).id, "pricing.upsell_price_visible:upsell-2");
  assert.equal(hidden.family, "pricing");
  assert.equal(hidden.status, "fail");
  assert.equal(hidden.severity, "blocker");
  assert.deepEqual(hidden.evidence.selectors, selectors);
  assert.equal(hidden.evidence.visible_count, 0);

  const visible = upsellPriceVisibilityAssertion({ page: upsellPage, selectors, visibleCount: 2 });
  assert.equal(visible.status, "pass");
  assert.equal(visible.severity, undefined);
  assert.equal(visible.evidence.visible_count, 2);
});

test("checkout pricing visibility: zero visible bundle price rows is a warning, not a blocker", () => {
  const selectors = demeter.pricing_surfaces.surfaces.checkout_bundle.price_row_selectors;
  const hidden = checkoutPriceVisibilityAssertion({ page: checkoutPage, selectors, visibleCount: 0 });
  assert.equal(hidden.id, "pricing.checkout_price_visible");
  assert.equal(hidden.status, "fail");
  assert.equal(hidden.severity, "warn");

  const visible = checkoutPriceVisibilityAssertion({ page: checkoutPage, selectors, visibleCount: 3 });
  assert.equal(visible.status, "pass");
});

test("checkout pricing visibility: a visible cart-summary total satisfies the check when no bundle row renders", () => {
  const selectors = demeter.pricing_surfaces.surfaces.checkout_bundle.price_row_selectors;
  const totalSelectors = checkoutTotalSelectors();
  // The cart was seeded upstream (or the checkout was entered directly), so no
  // bundle price row exists on the page — but the shopper sees the order
  // total, the same surface the order-total parity check reads at submit.
  const totalOnly = checkoutPriceVisibilityAssertion({ page: checkoutPage, selectors, visibleCount: 0, totalSelectors, totalVisibleCount: 1 });
  assert.equal(totalOnly.id, "pricing.checkout_price_visible");
  assert.equal(totalOnly.status, "pass");
  assert.equal(totalOnly.severity, undefined);
  assert.equal(totalOnly.actual, "0 visible price row(s); 1 visible cart-summary total(s)");
  assert.deepEqual(totalOnly.evidence.total_selectors, totalSelectors);
  assert.equal(totalOnly.evidence.total_visible_count, 1);
  assert.equal(totalOnly.evidence.visible_count, 0);

  const nothing = checkoutPriceVisibilityAssertion({ page: checkoutPage, selectors, visibleCount: 0, totalSelectors, totalVisibleCount: 0 });
  assert.equal(nothing.status, "fail");
  assert.equal(nothing.severity, "warn");
  assert.match(nothing.expected, /cart-summary total/);
});

test("checkout pricing visibility: the cart-summary total is still checked when the contract declares no bundle price rows", async () => {
  const totalSelectors = checkoutTotalSelectors();
  const evaluated = [];
  // A page whose only price surface is the cart-summary total: the total
  // selectors match one visible element, anything else matches nothing.
  const browserPage = {
    evaluate: async (_fn, { targets }) => {
      evaluated.push(targets);
      return JSON.stringify(targets) === JSON.stringify(totalSelectors) ? 1 : 0;
    },
  };
  const brandContract = { pricing_surfaces: { surfaces: { checkout_bundle: { price_row_selectors: [] } } } };

  const results = await pricingVisibilityAssertions(browserPage, checkoutPage, { brandContract });
  assert.equal(results.length, 1, "a contract with no bundle selectors still emits the checkout pricing row");
  const [row] = results;
  assert.equal(row.id, "pricing.checkout_price_visible");
  assert.equal(row.status, "pass");
  assert.equal(row.actual, "0 visible price row(s); 1 visible cart-summary total(s)");
  assert.deepEqual(row.evidence.selectors, []);
  assert.equal(row.evidence.visible_count, 0);
  assert.deepEqual(row.evidence.total_selectors, totalSelectors);
  assert.equal(row.evidence.total_visible_count, 1);
  // Only the total was read from the page; no query ran for the empty bundle list.
  assert.deepEqual(evaluated, [totalSelectors]);

  const missing = { evaluate: async () => 0 };
  const [absent] = await pricingVisibilityAssertions(missing, checkoutPage, { brandContract });
  assert.equal(absent.status, "fail");
  assert.equal(absent.severity, "warn");
  assert.equal(absent.actual, "0 visible price row(s); 0 visible cart-summary total(s)");
});

test("pricing visibility: the SDK's data-next-bundle-display and data-next-query prices count on upsell and checkout bundle surfaces", async () => {
  const bundleDisplay = "[data-next-bundle-display*='price' i]";
  // A page whose only price is the SDK's bundle-display node: the probe finds
  // one visible element only when that selector is among the targets.
  const browserPage = { evaluate: async (_fn, { targets }) => (targets.includes(bundleDisplay) ? 1 : 0) };

  const [upsell] = await pricingVisibilityAssertions(browserPage, upsellPage, { brandContract: demeter });
  assert.equal(upsell.id, "pricing.upsell_price_visible:upsell-1");
  assert.equal(upsell.status, "pass");
  assert.ok(upsell.evidence.selectors.some((selector) => selector.startsWith("[data-next-query]")));

  // A checkout bundle surface that omits the attribute still reads it; the
  // total selectors match nothing here, so only the bundle row can pass it.
  const brandContract = { pricing_surfaces: { surfaces: { checkout_bundle: { price_row_selectors: [".price-wrapper"] } } } };
  const [checkout] = await pricingVisibilityAssertions(browserPage, checkoutPage, { brandContract });
  assert.equal(checkout.status, "pass");
  assert.equal(checkout.evidence.visible_count, 1);
  assert.ok(checkout.evidence.selectors.includes(".price-wrapper"));
  // The shipped surface already lists bundleDisplay once; it is not added twice.
  const [shipped] = await pricingVisibilityAssertions(browserPage, checkoutPage, { brandContract: demeter });
  assert.equal(shipped.evidence.selectors.filter((selector) => selector === bundleDisplay).length, 1);
});

test("checkout pricing visibility: total evidence is omitted when the cart-summary total was not read", () => {
  const selectors = demeter.pricing_surfaces.surfaces.checkout_bundle.price_row_selectors;
  const bundleOnly = checkoutPriceVisibilityAssertion({ page: checkoutPage, selectors, visibleCount: 1 });
  assert.equal(bundleOnly.status, "pass");
  assert.equal(bundleOnly.expected, "at least one visible checkout bundle price row");
  assert.equal(bundleOnly.actual, "1 visible price row(s)");
  assert.equal("total_selectors" in bundleOnly.evidence, false);
  assert.equal("total_visible_count" in bundleOnly.evidence, false);

  const withTotal = checkoutPriceVisibilityAssertion({ page: checkoutPage, selectors, visibleCount: 1, totalSelectors: [], totalVisibleCount: 0 });
  assert.deepEqual(withTotal.evidence.total_selectors, []);
  assert.equal(withTotal.evidence.total_visible_count, 0);
  assert.equal(withTotal.actual, "1 visible price row(s); 0 visible cart-summary total(s)");
});

// --- H3.1: placeholder text-residue is a verdict blocker, like color residue ---

test("placeholder text-residue fails (blocker) when literal template copy renders", () => {
  const terms = ["Lorem", "Product Name", "TODO"];
  const text = "Lorem ipsum dolor sit. Buy the Product Name now.";
  const result = placeholderTextResidueAssertion({
    page: checkoutPage,
    terms,
    matches: placeholderTextResidueMatches(text, terms),
    severity: "blocker",
  });
  assert.equal(result.id, "template-residue:checkout:placeholder-text");
  assert.equal(result.family, "template_residue");
  assert.equal(result.status, "fail");
  assert.equal(result.severity, "blocker");
  assert.match(result.actual, /Lorem/);
  assert.match(result.actual, /Product Name/);
  assert.deepEqual(result.evidence.found, ["Lorem", "Product Name"]);
  assert.equal(result.evidence.page_url, checkoutPage.url);
});

test("placeholder text-residue passes clean visible copy", () => {
  const terms = ["Lorem", "Product Name", "TODO"];
  const result = placeholderTextResidueAssertion({
    page: checkoutPage,
    terms,
    matches: placeholderTextResidueMatches("Premium cold brew concentrate, 32oz.", terms),
    severity: "blocker",
  });
  assert.equal(result.status, "pass");
  assert.equal(result.severity, undefined);
});

// --- H3.2: demo-asset fidelity is a warning that tells the agent to re-skin ---

test("demo-asset residue warns on named demo assets", () => {
  const named = demoAssetResidueAssertion({
    page: checkoutPage,
    namedHits: ["1x1_1.svg"],
  });
  assert.equal(named.id, "template-residue:checkout:demo-asset");
  assert.equal(named.family, "template_residue");
  assert.equal(named.status, "warn");
  assert.equal(named.severity, "warn");
  assert.match(named.actual, /1x1_1\.svg/);
  assert.deepEqual(Object.keys(named.evidence).sort(), ["named_hits", "page_url"], "named hits are the only demo-asset evidence");
});

test("demo-asset residue passes when no demo assets survive", () => {
  const clean = demoAssetResidueAssertion({ page: checkoutPage, namedHits: [] });
  assert.equal(clean.status, "pass");
  assert.equal(clean.severity, undefined);
});

// ── Card 10: an edited-in-place chrome asset must not read as residue ────────
// 2026-09-06: the polish operator removed the PayPal and Klarna marks from
// upsell-payment-logos.svg and credit-card-flags.svg in place. The basenames
// stayed referenced, four blockers fired against assets carrying no chrome, and
// the repair loop deleted a cards-only trust strip that was fine.
//
// UNTOUCHED_STRIP is the starter's own upsell-payment-logos.svg, byte for byte
// (contracts/fixtures/template-residue/, hashed into the shared-commerce
// contract's payment_chrome.asset_sha256). An earlier fixture carried
// id="paypal-logo", which the shipped file does not: its PayPal wordmark is bare
// path data, so a token match reads the untouched starter strip as edited. The
// hash is what tells them apart, and the tests below have to run against the
// real bytes or they prove nothing about that.
// EDITED_STRIP is the same file with one path removed — the smallest edit in
// place a polish pass can make.

const UNTOUCHED_STRIP = readFileSync(new URL("../contracts/fixtures/template-residue/upsell-payment-logos.svg", import.meta.url), "utf8");
const EDITED_STRIP = UNTOUCHED_STRIP.replace(/<path\b[^>]*\/>\s*/, "");
const sha256 = (text) => createHash("sha256").update(text, "utf8").digest("hex");
const shippedHashes = paymentChromeAssetHashes(demeter.default_residue.payment_chrome);

// evaluate() receives the bounded-read argument object; the URL is its target.
// The runner asks for raw bytes, which the in-page read returns base64-encoded,
// so the fake serves each body the same way.
const base64 = (body) => Buffer.from(body, "utf8").toString("base64");
function fakePage(bodyByUrl) {
  return {
    evaluate: async (fn, arg) => {
      const body = bodyByUrl[arg.target];
      if (body === undefined) return null;
      if (body instanceof Error) throw body;
      return arg.raw ? base64(body) : body;
    },
  };
}

test("the fixtures are the shipped starter assets, and the contract hashes every chrome asset", () => {
  assert.equal(UNTOUCHED_STRIP.length, 16157);
  assert.equal(sha256(UNTOUCHED_STRIP), "54a8f046ae047a79d1318a98ac808cc61f15ca31cd1a232f7b5577405caa4936");
  assert.notEqual(EDITED_STRIP, UNTOUCHED_STRIP);
  // Every asset the contract names has a shipped hash, keyed by basename, and
  // the committed fixture of each hashes to it: the fixtures and the contract
  // cannot drift from each other.
  const chrome = demeter.default_residue.payment_chrome;
  assert.equal(shippedHashes.size, chrome.assets.length);
  for (const asset of chrome.assets) {
    const basename = asset.split("/").pop();
    const bytes = readFileSync(new URL(`../contracts/fixtures/template-residue/${basename}`, import.meta.url));
    assert.equal(createHash("sha256").update(bytes).digest("hex"), shippedHashes.get(basename), basename);
  }
  assert.match(chrome.asset_pin?.sha || "", /^[0-9a-f]{40}$/);
});

test("a malformed or missing shipped hash fails contract load naming the asset; no hash map at all is allowed", () => {
  const good = "f".repeat(64);
  // Case and surrounding whitespace are normalised, nothing else is.
  assert.deepEqual([...paymentChromeAssetHashes({ assets: ["images/b.svg"], asset_sha256: { "images/b.svg": ` ${good.toUpperCase()} ` } })], [["b.svg", good]]);
  // Absent map: no hashes, every asset uses the token match (a contract that predates the field).
  assert.deepEqual([...paymentChromeAssetHashes({ assets: ["images/a.svg"] })], []);
  assert.deepEqual([...paymentChromeAssetHashes(null)], []);

  const throwsWith = (chrome, code, pattern) => {
    assert.throws(() => paymentChromeAssetHashes(chrome, { label: "contract.json" }), (error) => {
      assert.equal(error.code, code);
      assert.match(error.message, pattern);
      return true;
    });
  };
  // Truncated, non-hex, or non-string digests never fall back to the token match.
  throwsWith({ assets: [], asset_sha256: { "images/a.svg": good.slice(0, 63) } }, "payment_chrome_hash_invalid", /asset_sha256\["images\/a\.svg"\] is not a 64-char hex sha256/);
  throwsWith({ assets: [], asset_sha256: { "images/a.svg": "g".repeat(64) } }, "payment_chrome_hash_invalid", /images\/a\.svg/);
  throwsWith({ assets: [], asset_sha256: { "images/a.svg": 12 } }, "payment_chrome_hash_invalid", /images\/a\.svg/);
  throwsWith({ assets: [], asset_sha256: "abc" }, "payment_chrome_hash_invalid", /must be an object/);
  // A listed asset the map does not cover is the defect this closes; it is named.
  throwsWith({ assets: ["images/a.svg", "images/new-strip.svg"], asset_sha256: { "images/a.svg": good } }, "payment_chrome_hash_missing", /lists "images\/new-strip\.svg" with no asset_sha256 entry/);

  // The loader runs the same validation on the merged contract, so a family
  // override adding an asset without a hash fails at load.
  assert.throws(
    () => resolveContractExtendsChain(
      { schema_version: "template-brand-contract/v0", family: "x", extends: "template-brand-contract.shared-commerce.v0.json", default_residue: { payment_chrome: { assets: ["images/paypal.svg", "images/extra.svg"] } } },
      { dir: new URL("../contracts/", import.meta.url).pathname, label: "family-x" },
    ),
    (error) => error.code === "payment_chrome_hash_missing" && /family-x.*images\/extra\.svg/.test(error.message),
  );
});

test("the shipped strip names no method in its markup, so the token match alone reads it as edited", () => {
  // This is the defect the hash closes: the wordmark is path data, not text.
  assert.equal(assetTextCarriesMethod(UNTOUCHED_STRIP, "paypal"), false);
  assert.equal(assetTextCarriesMethod(UNTOUCHED_STRIP, "klarna"), false);
  assert.equal(assetTextCarriesMethod(EDITED_STRIP, "paypal"), false);
  // The token match still speaks for an asset that does name the method, and
  // compaction matches the contract's own: separators do not hide a mark.
  assert.equal(assetTextCarriesMethod('<svg><g id="paypal-logo"/></svg>', "paypal"), true);
  assert.equal(assetTextCarriesMethod('<svg id="pay_pal-mark"/>', "paypal"), true);
});

test("served bytes match the shipped hash only when they are the starter's own, byte for byte", () => {
  const shipped = shippedHashes.get("upsell-payment-logos.svg");
  const bytes = (text) => Buffer.from(text, "utf8");
  assert.equal(assetBytesMatchShipped(bytes(UNTOUCHED_STRIP), shipped), true);
  assert.equal(assetBytesMatchShipped(bytes(EDITED_STRIP), shipped), false);
  assert.equal(assetBytesMatchShipped(bytes(`${UNTOUCHED_STRIP}\n`), shipped), false);
  // A BOM is a byte like any other: the digest is over what was served, the
  // same bytes the doctrine check hashes off disk, never a decoded round-trip.
  assert.equal(assetBytesMatchShipped(Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), bytes(UNTOUCHED_STRIP)]), shipped), false);
  // Text is not bytes; a caller that decoded first gets no match, not a guess.
  assert.equal(assetBytesMatchShipped(UNTOUCHED_STRIP, shipped), false);
  assert.equal(assetBytesMatchShipped(null, shipped), false);
  assert.equal(assetBytesMatchShipped(bytes(UNTOUCHED_STRIP), undefined), false);
});

test("the raw read returns the served bytes base64-encoded, BOM and invalid sequences intact", async () => {
  const served = Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from(UNTOUCHED_STRIP, "utf8"), Buffer.from([0xff, 0xfe])]);
  await withFetch(async () => responseWith(streamOf([served.subarray(0, 100), served.subarray(100)])), async () => {
    const encoded = await bounded({ maxBytes: 64 * 1024, raw: true });
    assert.equal(typeof encoded, "string");
    assert.ok(decodeAssetBase64(encoded).equals(served));
  });
  // The text read (no `raw`) still decodes, dropping the BOM as a TextDecoder does.
  await withFetch(async () => responseWith(streamOf([served])), async () => {
    const text = await bounded({ maxBytes: 64 * 1024 });
    assert.ok(text.startsWith("<svg"));
  });
  // Not base64 is not bytes.
  assert.equal(decodeAssetBase64("not base64!"), null);
  assert.equal(decodeAssetBase64(42), null);
  assert.equal(decodeAssetBase64(null), null);
});

test("referenced asset URL resolves against the page, or is null when absent", () => {
  const page = "https://example.test/c/upsell/";
  const resolve = (html) => referencedAssetUrl(html, "upsell-payment-logos.svg", page);

  assert.equal(
    resolve('<img src="../images/upsell-payment-logos.svg" alt="payments">'),
    "https://example.test/c/images/upsell-payment-logos.svg"
  );
  assert.equal(resolve("<main>clean</main>"), null);
});

test("every reference form a deployed page actually uses resolves to the asset", () => {
  // The first cut scooped up whatever non-quote text preceded the basename, so a
  // reference could resolve to something like <page>/src=name.svg — a 404, then
  // residue, then a blocker on a page with no chrome. Each form is anchored on
  // the delimiters it really has, and each keeps any ?query#fragment it carries.
  const page = "https://example.test/c/upsell/";
  const resolve = (html) => referencedAssetUrl(html, "upsell-payment-logos.svg", page);
  const asset = "https://example.test/c/upsell/images/upsell-payment-logos.svg";

  assert.equal(resolve('<img src="images/upsell-payment-logos.svg">'), asset);
  // Cache-busted: the suffix has to survive, or we fetch a URL the site never served.
  assert.equal(resolve('<img src="images/upsell-payment-logos.svg?v=4">'), `${asset}?v=4`);
  // A style attribute is itself a quoted value, so url() has to win first or the
  // whole `background:url(...)` declaration gets resolved as a path.
  assert.equal(resolve('<div style="background:url(images/upsell-payment-logos.svg)">'), asset);
  assert.equal(resolve(`<div style="background:url('images/upsell-payment-logos.svg')">`), asset);
  assert.equal(resolve("<img src=images/upsell-payment-logos.svg>"), asset);
  assert.equal(resolve('<svg><use href="images/upsell-payment-logos.svg#paypal"/></svg>'), `${asset}#paypal`);
});

test("one fetch per URL per page, not one per method", () => {
  // The contract attributes an asset matching no method token to EVERY
  // unsupported method, so the same strip is asked about once per method. Without
  // the shared cache that is N round-trips against the deployed site for one file.
  const html = '<img src="images/upsell-payment-logos.svg">';
  const pageUrl = "https://example.test/c/upsell/";
  const assetUrl = "https://example.test/c/upsell/images/upsell-payment-logos.svg";
  let fetches = 0;
  const counting = {
    evaluate: async (fn, arg) => {
      fetches += 1;
      return arg.target === assetUrl ? base64(EDITED_STRIP) : null;
    },
  };
  const cache = new Map();

  return Promise.all(["paypal", "klarna"].map((method) =>
    partitionReferencedAssets(counting, {
      html, pageUrl, referencedAssets: ["upsell-payment-logos.svg"], method, cache,
    })
  )).then((results) => {
    assert.equal(fetches, 1);
    for (const result of results) assert.deepEqual(result.edited, ["upsell-payment-logos.svg"]);
  });
});

test("the untouched starter strip is residue by its bytes; one path removed is edited; a missing asset is residue", async () => {
  const html = '<img src="images/upsell-payment-logos.svg">';
  const pageUrl = "https://example.test/c/upsell/";
  const assetUrl = "https://example.test/c/upsell/images/upsell-payment-logos.svg";
  const referencedAssets = ["upsell-payment-logos.svg"];

  // The shipped bytes, served as deployed: residue, and named as the starter
  // asset so the verdict can say the strip was never touched. Before the hash
  // this was "edited" — the wordmark is path data, and nothing in the markup
  // says paypal — and the blocker it exists to raise became manual review.
  const untouched = await partitionReferencedAssets(fakePage({ [assetUrl]: UNTOUCHED_STRIP }), {
    html, pageUrl, referencedAssets, method: "paypal", shippedHashes,
  });
  assert.deepEqual(untouched, { residue: ["upsell-payment-logos.svg"], edited: [], starter: ["upsell-payment-logos.svg"] });

  // One path removed: not the shipped bytes, and the markup names no method.
  const edited = await partitionReferencedAssets(fakePage({ [assetUrl]: EDITED_STRIP }), {
    html, pageUrl, referencedAssets, method: "paypal", shippedHashes,
  });
  assert.deepEqual(edited, { residue: [], edited: ["upsell-payment-logos.svg"], starter: [] });

  // Referenced but gone (404 / network): the existing fail-safe path, residue.
  const missing = await partitionReferencedAssets(fakePage({}), {
    html, pageUrl, referencedAssets, method: "paypal", shippedHashes,
  });
  assert.deepEqual(missing, { residue: ["upsell-payment-logos.svg"], edited: [], starter: [] });

  // Edited bytes that still name the method are residue, not an edit: the
  // hash only clears an asset the token match would also clear.
  const stillNamed = await partitionReferencedAssets(fakePage({ [assetUrl]: EDITED_STRIP.replace("<svg", '<svg id="paypal"') }), {
    html, pageUrl, referencedAssets, method: "paypal", shippedHashes,
  });
  assert.deepEqual(stillNamed, { residue: ["upsell-payment-logos.svg"], edited: [], starter: [] });
});

// The strip shows card brands and PayPal, no Klarna (F-268). Only the shipped
// file is cleared: a strip edited in place is judged by its own bytes.
test("the starter logo strip is not Klarna residue; one that shows Klarna still is", async () => {
  const strip = "https://example.test/c/upsell/images/upsell-payment-logos.svg";
  const stripHtml = '<img src="images/upsell-payment-logos.svg">';
  const klarnaStrip = UNTOUCHED_STRIP.replace("<svg", '<svg aria-label="Visa, Mastercard, Klarna"');
  const row = async ({ family, method, supported, html = stripHtml, served = {} }) => {
    const page = {
      content: async () => html,
      evaluate: async (fn, arg) => {
        if (arg?.target) return typeof served[arg.target] === "string" ? base64(served[arg.target]) : null;
        // Style checks and visible selectors: nothing found on this page.
        return Array.isArray(arg) && typeof arg[0] === "object" ? arg.map((entry) => ({ ...entry, found: false, properties: {} })) : [];
      },
    };
    const rows = await templateResidueAssertions(page, upsellPage, { brandContract: loadTemplateBrandContract(family), supportedPaymentMethods: supported, residueSeverity: "blocker" });
    return rows.find((entry) => entry.id === `template-residue:upsell-1:payment-chrome:${method}`);
  };
  for (const family of ["olympus", "olympus-mv-two-step", "demeter"]) {
    const cardsAndPaypal = { family, method: "klarna", supported: ["card", "paypal"] };
    const shipped = { [strip]: UNTOUCHED_STRIP };
    assert.equal((await row({ ...cardsAndPaypal, served: shipped })).status, "pass", family);
    // The starter pages name the strip twice, once per screen size, and the
    // second time the path may be spelled another way.
    for (const folder of ["images/", "./images/", "/c/upsell/images/", "https://example.test/c/upsell/images/"]) {
      const html = `${stripHtml}<img srcset="${folder}upsell-payment-logos.svg?v=2 2x">`;
      assert.equal((await row({ ...cardsAndPaypal, html, served: shipped })).status, "pass", `${family}: one file named twice, the second time in ${folder}`);
    }
    // A store that does not take PayPal still has to remove the strip.
    const paypal = await row({ family, method: "paypal", supported: ["card"], served: shipped });
    assert.equal(paypal.severity, "blocker");
    assert.equal(paypal.actual, "residue found: upsell-payment-logos.svg [starter]");

    const named = await row({ ...cardsAndPaypal, served: { [strip]: klarnaStrip } });
    assert.equal(named.status, "fail", `${family}: a strip edited to show Klarna`);
    assert.equal(named.severity, "blocker");
    // Redrawn without naming a method: nobody can tell from the text, so a person looks.
    assert.equal((await row({ ...cardsAndPaypal, served: { [strip]: EDITED_STRIP } })).status, "manual_review");
    assert.equal((await row({ ...cardsAndPaypal })).severity, "blocker", "a strip that cannot be read is not cleared");
    // Only the first of two files with this name is read, so the other may show
    // Klarna, also when the first one is an old line in a comment.
    const second = stripHtml.replace("images/", "custom/");
    const oneFolderUp = stripHtml.replace("images/", "../images/");
    for (const html of [`${stripHtml}${second}`, `<!-- ${stripHtml} -->${second}`, `${stripHtml}${oneFolderUp}`]) {
      const both = await row({ ...cardsAndPaypal, html, served: { ...shipped, "https://example.test/c/upsell/custom/upsell-payment-logos.svg": klarnaStrip } });
      assert.equal(both.actual, "residue found: upsell-payment-logos.svg [starter]", `${family}: ${html}`);
      assert.equal(both.severity, "blocker");
    }
    // Klarna's own logo beside the shipped strip.
    const logo = await row({ ...cardsAndPaypal, html: `${stripHtml}<img src="images/klarna-logo.svg">`, served: { ...shipped, "https://example.test/c/upsell/images/klarna-logo.svg": '<svg id="klarna"/>' } });
    assert.equal(logo.actual, "residue found: klarna-logo.svg");
    assert.equal(logo.severity, "blocker");
  }
  // A photo inlined in the page is one very long word.
  const inlined = `${stripHtml}<img src="data:image/png;base64,${"A".repeat(2 ** 17)}">`;
  const started = performance.now();
  assert.equal((await row({ family: "olympus", method: "klarna", supported: ["card", "paypal"], html: inlined, served: { [strip]: UNTOUCHED_STRIP } })).status, "pass");
  assert.ok(performance.now() - started < 2000, "the page is searched in time that grows with its length, not with its square");
});

test("without a shipped hash on record the token match alone decides", async () => {
  const html = '<img src="images/upsell-payment-logos.svg">';
  const pageUrl = "https://example.test/c/upsell/";
  const assetUrl = "https://example.test/c/upsell/images/upsell-payment-logos.svg";
  const named = '<svg><g id="paypal-logo"><path d="M0 0"/></g></svg>';

  const residue = await partitionReferencedAssets(fakePage({ [assetUrl]: named }), {
    html, pageUrl, referencedAssets: ["upsell-payment-logos.svg"], method: "paypal",
  });
  assert.deepEqual(residue, { residue: ["upsell-payment-logos.svg"], edited: [], starter: [] });

  const edited = await partitionReferencedAssets(fakePage({ [assetUrl]: EDITED_STRIP }), {
    html, pageUrl, referencedAssets: ["upsell-payment-logos.svg"], method: "paypal", shippedHashes: new Map(),
  });
  assert.deepEqual(edited, { residue: [], edited: ["upsell-payment-logos.svg"], starter: [] });
});

test("anything we cannot read into stays residue", async () => {
  const pageUrl = "https://example.test/c/upsell/";

  // A fetch that fails, or a non-OK response the helper turns into null.
  const unfetchable = await partitionReferencedAssets(
    fakePage({ "https://example.test/c/upsell/images/upsell-payment-logos.svg": new Error("network") }),
    {
      html: '<img src="images/upsell-payment-logos.svg">',
      pageUrl, referencedAssets: ["upsell-payment-logos.svg"], method: "paypal",
    }
  );
  assert.deepEqual(unfetchable.residue, ["upsell-payment-logos.svg"]);

  // A raster tells us nothing by its bytes, so it is never cleared by this path.
  // The fake serves a readable body that does not mention the method: without
  // the textual-asset guard this would be cleared, so the guard is what the
  // assertion is actually testing.
  const raster = await partitionReferencedAssets(
    fakePage({ "https://example.test/c/upsell/images/paypal.png": "\u0089PNG not-really-binary" }),
    {
      html: '<img src="images/paypal.png">',
      pageUrl, referencedAssets: ["paypal.png"], method: "paypal",
    }
  );
  assert.deepEqual(raster.residue, ["paypal.png"]);
  assert.deepEqual(raster.edited, []);

  // Named in prose rather than in a src: the basename still resolves to a URL,
  // the fetch then finds nothing there, and the fail-safe answer is residue.
  const prose = await partitionReferencedAssets(fakePage({}), {
    html: "<main>mentions upsell-payment-logos.svg in prose only</main>",
    pageUrl, referencedAssets: ["upsell-payment-logos.svg"], method: "paypal",
  });
  assert.deepEqual(prose.residue, ["upsell-payment-logos.svg"]);
  assert.deepEqual(prose.edited, []);
});

test("the roadflare shape: an edited asset is manual_review, not a blocker", () => {
  const artifacts = methodPaymentArtifacts(demeter.default_residue.payment_chrome, "paypal");
  const result = paymentChromeResidueAssertion({
    page: upsellPage,
    method: "paypal",
    artifacts,
    visibleMatches: [],
    referencedAssets: [],
    editedAssets: ["upsell-payment-logos.svg"],
    severity: "blocker",
  });

  assert.equal(result.status, "manual_review");
  // No severity: manual_review lands the verdict on ready_with_exceptions, and a
  // blocker severity here is what dispatched the repair that deleted the strip.
  assert.equal(result.severity, undefined);
  assert.match(result.actual, /edited in place/);
  assert.match(result.actual, /remove or rename/);
  assert.deepEqual(result.evidence.edited_assets, ["upsell-payment-logos.svg"]);
});

test("an unedited template strip still blocks, and visible chrome outranks an edit", () => {
  const artifacts = methodPaymentArtifacts(demeter.default_residue.payment_chrome, "paypal");

  const stillResidue = paymentChromeResidueAssertion({
    page: upsellPage,
    method: "paypal",
    artifacts,
    visibleMatches: [],
    referencedAssets: ["upsell-payment-logos.svg"],
    editedAssets: [],
    starterAssets: ["upsell-payment-logos.svg"],
    severity: "blocker",
  });
  assert.equal(stillResidue.status, "fail");
  assert.equal(stillResidue.severity, "blocker");
  // The operator reading the line learns the strip was never touched, not
  // merely that its basename is referenced.
  assert.equal(stillResidue.actual, "residue found: upsell-payment-logos.svg [starter]");
  assert.deepEqual(stillResidue.evidence.starter_assets, ["upsell-payment-logos.svg"]);

  // Starter assets lead and carry the tag inline; other assets and the visible
  // selectors follow untagged, so nothing has to be matched back to a clause.
  const mixedRow = paymentChromeResidueAssertion({
    page: upsellPage,
    method: "paypal",
    artifacts,
    visibleMatches: [{ selector: ".payment-method__icon--paypal-logo", visible_count: 1 }],
    referencedAssets: ["paypal-logo.svg", "upsell-payment-logos.svg"],
    editedAssets: [],
    starterAssets: ["upsell-payment-logos.svg"],
    severity: "blocker",
  });
  assert.equal(mixedRow.actual, "residue found: upsell-payment-logos.svg [starter], paypal-logo.svg, .payment-method__icon--paypal-logo");

  // One asset edited, another still carrying the mark: the blocker wins. The
  // downgrade is for a page with nothing left to remove, not a partial cleanup.
  const mixed = paymentChromeResidueAssertion({
    page: upsellPage,
    method: "paypal",
    artifacts,
    visibleMatches: [],
    referencedAssets: ["paypal-logo.svg"],
    editedAssets: ["upsell-payment-logos.svg"],
    severity: "blocker",
  });
  assert.equal(mixed.status, "fail");
  assert.equal(mixed.severity, "blocker");

  // Rendered chrome is never downgraded by what the file says.
  const visible = paymentChromeResidueAssertion({
    page: checkoutPage,
    method: "klarna",
    artifacts: methodPaymentArtifacts(demeter.default_residue.payment_chrome, "klarna"),
    visibleMatches: [{ selector: ".payment-method__icon--klarna-logo", visible_count: 1 }],
    referencedAssets: [],
    editedAssets: ["upsell-payment-logos.svg"],
    severity: "blocker",
  });
  assert.equal(visible.status, "fail");
});

// --- Bounded asset reads (review finding A3, 2026-09-07) ---
// fetchAssetText ran fetch()+text() in the page with no deadline and no size
// ceiling of its own; the browser navigation timeout does not cover it. Every
// case below runs the same page-side function under Node with fetch stubbed.

function withFetch(stub, run) {
  const original = globalThis.fetch;
  globalThis.fetch = stub;
  return Promise.resolve().then(run).finally(() => { globalThis.fetch = original; });
}

function streamOf(chunks, { stall = false } = {}) {
  const encoder = new TextEncoder();
  return new ReadableStream({
    pull(controller) {
      if (chunks.length > 0) {
        const chunk = chunks.shift();
        controller.enqueue(chunk instanceof Uint8Array ? chunk : encoder.encode(chunk));
        return undefined;
      }
      if (stall) return new Promise(() => {});
      controller.close();
      return undefined;
    },
  });
}

function responseWith(body, { ok = true, contentLength } = {}) {
  const headers = new Headers();
  if (contentLength !== undefined) headers.set("content-length", String(contentLength));
  return { ok, headers, body, text: async () => "unused" };
}

const bounded = (overrides = {}) => readBoundedAssetText({ target: "https://example.test/a.svg", timeoutMs: 50, maxBytes: 64, ...overrides });

test("bounded read: a normal small asset comes back whole, edited or unedited", async () => {
  // The real strip is ~16 KiB; the cap here is generous for it and still far
  // under the production ceiling, so a whole read is what is being asserted.
  await withFetch(async () => responseWith(streamOf([EDITED_STRIP.slice(0, 20), EDITED_STRIP.slice(20)])), async () => {
    assert.equal(await bounded({ maxBytes: 64 * 1024 }), EDITED_STRIP);
  });
  await withFetch(async () => responseWith(streamOf([UNTOUCHED_STRIP])), async () => {
    assert.equal(await bounded({ maxBytes: 64 * 1024 }), UNTOUCHED_STRIP);
  });
});

test("bounded read: headers that never arrive time out to null and release the timer", async () => {
  let abortedSignal = null;
  const stub = (_url, { signal }) => new Promise((_, reject) => {
    abortedSignal = signal;
    signal.addEventListener("abort", () => reject(new Error("aborted")));
  });
  const started = Date.now();
  await withFetch(stub, async () => {
    assert.equal(await bounded(), null);
  });
  assert.ok(abortedSignal?.aborted, "the fetch was aborted by the deadline");
  assert.ok(Date.now() - started < 1000, "returned on the deadline, not much later");
});

test("bounded read: a body that stalls after the first chunk times out to null", async () => {
  await withFetch(async () => responseWith(streamOf(["<svg>"], { stall: true })), async () => {
    const started = Date.now();
    assert.equal(await bounded(), null);
    assert.ok(Date.now() - started < 1000);
  });
});

test("bounded read: a fetch that does not honour abort is still bounded by the raced read", async () => {
  // A fetch stub that ignores the signal entirely and never settles.
  await withFetch(() => new Promise(() => {}), async () => {
    assert.equal(await bounded(), null);
  });
});

test("bounded read: Content-Length past the cap is refused without reading the body", async () => {
  let readerTaken = false;
  const body = { getReader() { readerTaken = true; return { read: () => new Promise(() => {}), cancel: async () => {} }; } };
  await withFetch(async () => responseWith(body, { contentLength: 65 }), async () => {
    assert.equal(await bounded(), null);
  });
  assert.equal(readerTaken, false);
});

test("bounded read: a missing or understated Content-Length does not let an oversized body through", async () => {
  const big = "x".repeat(65);
  await withFetch(async () => responseWith(streamOf([big.slice(0, 30), big.slice(30)])), async () => {
    assert.equal(await bounded(), null);
  });
  await withFetch(async () => responseWith(streamOf([big.slice(0, 30), big.slice(30)]), { contentLength: 10 }), async () => {
    assert.equal(await bounded(), null);
  });
});

test("bounded read: one oversized chunk is refused on arrival", async () => {
  await withFetch(async () => responseWith(streamOf([new Uint8Array(65)])), async () => {
    assert.equal(await bounded(), null);
  });
});

test("bounded read: a non-OK response and a network error are both null", async () => {
  await withFetch(async () => responseWith(streamOf(["<svg/>"]), { ok: false }), async () => {
    assert.equal(await bounded(), null);
  });
  await withFetch(async () => { throw new TypeError("network down"); }, async () => {
    assert.equal(await bounded(), null);
  });
});

test("bounded read: a response without a streamable body is refused, never read through text()", async () => {
  // Response.text() takes no signal and allocates the whole body before any cap
  // could be checked, so a body that cannot be streamed cannot be bounded.
  let textCalled = false;
  await withFetch(async () => ({ ok: true, headers: new Headers(), body: null, text: async () => { textCalled = true; return "<svg/>"; } }), async () => {
    assert.equal(await bounded(), null);
  });
  assert.equal(textCalled, false);
});

test("bounded read: a slow reader.cancel() does not hold the read past the deadline", async () => {
  const body = { getReader() { return { read: () => new Promise(() => {}), cancel: () => new Promise(() => {}) }; } };
  const started = Date.now();
  await withFetch(async () => responseWith(body), async () => {
    assert.equal(await bounded(), null);
  });
  assert.ok(Date.now() - started < 1000, "settled on the deadline even though cancel() never settles");
});

test("fetchAssetBytes: an evaluate() that never settles cannot hold the QA call open", async () => {
  const hung = { evaluate: () => new Promise(() => {}) };
  const started = Date.now();
  assert.equal(await fetchAssetBytes(hung, "https://example.test/a.svg", { timeoutMs: 20 }), null);
  // The outer race is the in-page deadline plus one second of headroom.
  assert.ok(Date.now() - started < 3000);
});

test("fetchAssetBytes: asks the page for raw bytes within the bounds and treats a non-base64 result as unreadable", async () => {
  let seen = null;
  const page = { evaluate: async (fn, arg) => { seen = { fn, arg }; return 42; } };
  assert.equal(await fetchAssetBytes(page, "https://example.test/a.svg"), null);
  assert.equal(seen.fn, readBoundedAssetText);
  assert.deepEqual(seen.arg, { target: "https://example.test/a.svg", timeoutMs: ASSET_FETCH_TIMEOUT_MS, maxBytes: ASSET_FETCH_MAX_BYTES, raw: true });
  const bytes = await fetchAssetBytes({ evaluate: async () => base64("<svg/>") }, "https://example.test/a.svg");
  assert.equal(bytes.toString("utf8"), "<svg/>");
});

test("a timed-out asset stays residue, and the cache still dedupes the URL across methods", async () => {
  const html = '<img src="images/upsell-payment-logos.svg">';
  const pageUrl = "https://example.test/c/upsell/";
  let calls = 0;
  const hung = { evaluate: () => { calls += 1; return new Promise(() => {}); } };
  const cache = new Map();
  const results = await Promise.all(["paypal", "klarna"].map((method) =>
    partitionReferencedAssets(hung, { html, pageUrl, referencedAssets: ["upsell-payment-logos.svg"], method, cache, assetBounds: { timeoutMs: 20 } })
  ));
  // The hung page is cut by the outer race, and the cut read is residue, not a pass.
  for (const result of results) assert.deepEqual(result, { residue: ["upsell-payment-logos.svg"], edited: [], starter: [] });
  assert.equal(calls, 1);
});
