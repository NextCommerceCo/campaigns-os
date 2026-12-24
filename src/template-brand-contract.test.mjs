import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

import {
  clearedPaymentChromeAssets,
  demoAssetConfig,
  findForbiddenPriceHides,
  forbiddenComputedColors,
  loadTemplateBrandContract,
  normalizeCssColor,
  paymentChromeArtifacts,
  paymentChromeAssetMethods,
  resolveContractExtendsChain,
  paymentMethodMarkupMatches,
  paymentMethodStaticScanGaps,
  withoutHiddenPaymentLogos,
  placeholderTextResidueConfig,
  placeholderTextResidueMatches,
  referencedDemoAssetBasenames,
  summarizePlaceholderTerms,
  TEMPLATE_BRAND_CONTRACT_SCHEMA,
} from "./template-brand-contract.mjs";

test("demeter contract loads and declares the starter defaults", () => {
  const contract = loadTemplateBrandContract("demeter");
  assert.equal(contract.schema_version, TEMPLATE_BRAND_CONTRACT_SCHEMA);
  assert.equal(contract.family, "demeter");
  assert.equal(contract.extends, undefined);
  assert.equal(contract.brand_tokens.forbidden_default_values["--brand--color--primary"], "#3c7dff");
  assert.equal(contract.brand_tokens.forbidden_default_values["--brand--color--primary-dark"], "#0a265c");
  assert.equal(contract.css_load_order.core_stylesheet, "next-core.css");
  assert.ok(contract.qa_inspection.computed_style_checks.length >= 3);
  assert.deepEqual(contract.pricing_surfaces.modes, ["full_price", "compare_at_current", "unit_price_plus_total", "savings_badge_amount", "code_discounted_post_checkout"]);
  assert.equal(contract.pricing_surfaces.legacy_aliases.discounted, "compare_at_current");
  assert.equal(contract.checkout_fields.initial_hint_state.polish_evidence_key, "checkout_review.field_labels");
  assert.ok(contract.checkout_fields.initial_hint_state.valid_patterns.includes("placeholder_style_hint"));
  assert.match(contract.checkout_fields.initial_hint_state.surface_definitions.payment_hosted_fields, /hosted payment/);
  assert.deepEqual(
    Object.keys(contract.checkout_fields.initial_hint_state.surface_definitions).sort(),
    [...contract.checkout_fields.initial_hint_state.applies_to].sort(),
  );
  assert.equal(contract.family_inventory.bundle_picker.includes("Editorial tier selector"), true);
});

test("every catalog family has a loadable brand/residue/pricing contract and inventory matrix", () => {
  const catalog = JSON.parse(readFileSync(new URL("../contracts/commerce-surface-catalog.json", import.meta.url), "utf8"));
  for (const family of Object.keys(catalog.families).sort()) {
    const contract = loadTemplateBrandContract(family);
    assert.ok(contract, `${family} should have a template brand contract`);
    assert.equal(contract.family, family);
    assert.equal(contract.brand_tokens.forbidden_default_values["--brand--color--primary"], "#3c7dff");
    assert.ok(contract.pricing_surfaces.forbidden_css_hides.includes(".price-wrapper"));
    for (const key of [
      "supported_pages",
      "required_sdk_anchors",
      "theme_insertion_point",
      "default_color_residue",
      "pricing_presentation",
      "bundle_picker",
      "order_bump",
      "upsell_downsell",
      "exit_pop",
      "qa_selectors",
    ]) {
      assert.ok(contract.family_inventory[key], `${family} family_inventory.${key} should be declared`);
    }
  }
});

test("olympus inherits residue and pricing rules", () => {
  const olympus = loadTemplateBrandContract("olympus");
  assert.deepEqual(forbiddenComputedColors(olympus).map((color) => color.rgb), ["rgb(60, 125, 255)", "rgb(10, 38, 92)"]);
  assert.ok(findForbiddenPriceHides(olympus, ".price-display { display:none }").length === 1);
  assert.ok(olympus.exit_pop.residue_literals.includes('data-coupon-code="EXIT10"'));
});

test("unknown family returns null instead of throwing", () => {
  assert.equal(loadTemplateBrandContract("no-such-family"), null);
  assert.equal(loadTemplateBrandContract(null), null);
  assert.equal(loadTemplateBrandContract(""), null);
});

test("normalizeCssColor maps hex and rgb(a) into one comparable form", () => {
  assert.equal(normalizeCssColor("#3c7dff"), "rgb(60, 125, 255)");
  assert.equal(normalizeCssColor("#FFF"), "rgb(255, 255, 255)");
  assert.equal(normalizeCssColor("rgb(60, 125, 255)"), "rgb(60, 125, 255)");
  assert.equal(normalizeCssColor("rgba(60,125,255,0.9)"), "rgb(60, 125, 255)");
  assert.equal(normalizeCssColor("rgba(0,0,0,0)"), null, "fully transparent is not a visible color");
  assert.equal(normalizeCssColor("transparent"), null);
  assert.equal(normalizeCssColor(undefined), null);
});

test("forbiddenComputedColors normalizes the demeter palette", () => {
  const contract = loadTemplateBrandContract("demeter");
  const colors = forbiddenComputedColors(contract);
  assert.deepEqual(colors.map((color) => color.rgb), ["rgb(60, 125, 255)", "rgb(10, 38, 92)"]);
});

test("findForbiddenPriceHides flags the exact CSS hack from the dogfood run", () => {
  const contract = loadTemplateBrandContract("demeter");
  const css = `
.rr-hero { color: red; }
.rr-full-price .price-wrapper:first-child { display: none !important; }
.rr-badge { display: none; }
.price-display { font-weight: 600; }
`;
  const hits = findForbiddenPriceHides(contract, css);
  assert.equal(hits.length, 1);
  assert.equal(hits[0].target, ".price-wrapper");
  assert.match(hits[0].selector, /rr-full-price/);
});

test("findForbiddenPriceHides sees through @media and @supports wrappers", () => {
  const contract = loadTemplateBrandContract("demeter");
  const css = `
@media (max-width: 768px) {
  .rr-mobile .price-wrapper { display: none !important; }
}
@supports (display: grid) {
  @media screen {
    .price-display { display:none }
  }
}
@media print { .rr-hero { color: black; } }
`;
  const hits = findForbiddenPriceHides(contract, css);
  assert.deepEqual(
    hits.map((hit) => hit.target).sort(),
    [".price-display", ".price-wrapper"],
    "at-rule nesting must not bypass the price-hide scan",
  );
});

test("findForbiddenPriceHides handles CSS nesting with parent selector context", () => {
  const contract = loadTemplateBrandContract("demeter");
  const css = `.rr-full-price { color: red; .price-wrapper { display: none; } }`;
  const hits = findForbiddenPriceHides(contract, css);
  assert.equal(hits.length, 1);
  assert.equal(hits[0].target, ".price-wrapper");
  assert.match(hits[0].selector, /rr-full-price/);
});

test("findForbiddenPriceHides ignores comments and declaration-only at-rules", () => {
  const contract = loadTemplateBrandContract("demeter");
  const css = `
/* .price-wrapper { display: none; } */
@font-face { font-family: X; src: url(x.woff2); }
.price-wrapper { font-weight: 700; }
`;
  assert.deepEqual(findForbiddenPriceHides(contract, css), []);
});

test("normalizeCssColor treats near-invisible alpha as no visible color", () => {
  assert.equal(normalizeCssColor("rgba(60,125,255,0.01)"), null, "alpha hack reads as invisible, not as a pass");
  assert.equal(normalizeCssColor("rgba(60,125,255,0.5)"), "rgb(60, 125, 255)", "half-transparent starter blue still ships the palette");
});

test("findForbiddenPriceHides handles statement at-rules before a rule", () => {
  const contract = loadTemplateBrandContract("demeter");
  const css = `@charset "utf-8"; @import url(base.css); .price-wrapper { display: none; }`;
  const hits = findForbiddenPriceHides(contract, css);
  assert.equal(hits.length, 1);
  assert.equal(hits[0].selector, ".price-wrapper");
});

test("findForbiddenPriceHides matches on CSS token boundaries, not substrings", () => {
  const contract = loadTemplateBrandContract("demeter");
  const css = `
.summary_price-row { display: none; }
.summary_price.cc-sm { display: none; }
`;
  const hits = findForbiddenPriceHides(contract, css);
  assert.deepEqual(hits.map((hit) => hit.selector), [".summary_price.cc-sm"], "longer identifiers must not substring-match a target");
});

test("findForbiddenPriceHides boundary handles compound, Unicode, and attribute selectors", () => {
  const fakeContract = (targets) => ({ pricing_surfaces: { forbidden_css_hides: targets } });
  // Compound selector: the leading "." may follow an ident char.
  assert.equal(findForbiddenPriceHides(fakeContract([".price-wrapper"]), "div.price-wrapper { display: none; }").length, 1);
  // Unicode identifier continuation: ".price" must not match inside ".priceΑ"
  // or ".price-événement" (code points >= U+0080 are CSS ident chars).
  assert.equal(findForbiddenPriceHides(fakeContract([".price"]), ".priceΑ { display: none; }").length, 0);
  assert.equal(findForbiddenPriceHides(fakeContract([".price"]), ".price-événement { display: none; }").length, 0);
  assert.equal(findForbiddenPriceHides(fakeContract([".price"]), ".price { display: none; }").length, 1);
  // Attribute selector targets are self-delimited by their brackets.
  assert.equal(
    findForbiddenPriceHides(fakeContract(["[data-next-display*='price']"]), ".x [data-next-display*='price'] { display: none; }").length,
    1,
  );
});

test("findForbiddenPriceHides ignores price selectors without display:none", () => {
  const contract = loadTemplateBrandContract("demeter");
  assert.deepEqual(findForbiddenPriceHides(contract, ".price-wrapper { color: black; }"), []);
  assert.deepEqual(findForbiddenPriceHides(contract, ""), []);
  assert.deepEqual(findForbiddenPriceHides(contract, null), []);
});

// --- H3.1: placeholder text-residue contract + matcher ---

test("placeholder text-residue terms are inherited by every family from shared-commerce", () => {
  const catalog = JSON.parse(readFileSync(new URL("../contracts/commerce-surface-catalog.json", import.meta.url), "utf8"));
  for (const family of Object.keys(catalog.families)) {
    const config = placeholderTextResidueConfig(loadTemplateBrandContract(family));
    assert.ok(config, `${family} should inherit placeholder_text_residue`);
    for (const term of ["Lorem", "lorem ipsum", "Placeholder", "TODO", "Product Name"]) {
      assert.ok(config.terms.includes(term), `${family} terms should include "${term}"`);
    }
  }
});

test("placeholderTextResidueConfig returns null when no terms are declared", () => {
  assert.equal(placeholderTextResidueConfig(null), null);
  assert.equal(placeholderTextResidueConfig({}), null);
  assert.equal(placeholderTextResidueConfig({ qa_inspection: { placeholder_text_residue: { terms: [] } } }), null);
});

test("placeholderTextResidueConfig dedupes repeated terms", () => {
  const config = placeholderTextResidueConfig({ qa_inspection: { placeholder_text_residue: { terms: ["Lorem", "Lorem", "TODO"] } } });
  assert.deepEqual(config.terms, ["Lorem", "TODO"]);
});

test("placeholderTextResidueMatches matches on word boundaries, case-insensitive, flexible phrase whitespace", () => {
  const terms = ["Lorem", "lorem ipsum", "Placeholder", "TODO", "Product Name"];
  const text = "Buy the Product   Name today. TODO: confirm. Lorem ipsum dolor. Placeholder copy.";
  const found = summarizePlaceholderTerms(placeholderTextResidueMatches(text, terms));
  assert.ok(found.includes("Product Name"), "collapsed multi-space phrase still matches");
  assert.ok(found.includes("TODO"));
  assert.ok(found.includes("Lorem"));
  assert.ok(found.includes("lorem ipsum"));
  assert.ok(found.includes("Placeholder"));
});

test("placeholderTextResidueMatches does not fire inside larger words (Loremaster, todos)", () => {
  assert.deepEqual(placeholderTextResidueMatches("Loremaster Industries makes todos lists", ["Lorem", "TODO"]), []);
  // real visible copy that merely contains the substring is safe
  assert.deepEqual(placeholderTextResidueMatches("Our Placeholders-brand stand mixer", ["Placeholder"]), []);
});

test("placeholderTextResidueMatches handles empty/missing input", () => {
  assert.deepEqual(placeholderTextResidueMatches("", ["Lorem"]), []);
  assert.deepEqual(placeholderTextResidueMatches("Lorem", []), []);
  assert.deepEqual(placeholderTextResidueMatches(null, ["Lorem"]), []);
});

// --- H3.2: demo-asset fidelity contract + detectors ---

test("demoAssetConfig parses a family's demo-asset set", () => {
  const config = demoAssetConfig({
    demo_assets: {
      assets: ["images/1x1_1.svg", "images/benefit-icon.svg"],
    },
  });
  assert.ok(config);
  assert.ok(config.assetBasenames.includes("1x1_1.svg"));
  assert.ok(config.assetBasenames.includes("benefit-icon.svg"));
  assert.deepEqual(Object.keys(config).sort(), ["assetBasenames", "assets", "pageTypes", "rule"], "the asset list is the whole vocabulary");
});

test("demoAssetConfig is null when no demo assets are declared", () => {
  assert.equal(demoAssetConfig(null), null);
  assert.equal(demoAssetConfig({ demo_assets: { assets: [] } }), null);
  // A key no shipped family contract declares is not a second vocabulary.
  assert.equal(demoAssetConfig({ demo_assets: { repeated_icon: { selector: ".benefit-icon img", min_repeats: 3 } } }), null);
});

test("referencedDemoAssetBasenames reports only basenames present in the HTML", () => {
  const html = '<img src="/c/images/1x1_1.svg"><img src="/c/images/hero.jpg">';
  assert.deepEqual(referencedDemoAssetBasenames(html, ["1x1_1.svg", "1x1_2.svg"]), ["1x1_1.svg"]);
  assert.deepEqual(referencedDemoAssetBasenames("", ["1x1_1.svg"]), []);
});

test("payment-logos.html logos the template keeps hidden are not payment-method markup", () => {
  const chrome = {
    methods: ["paypal", "klarna"],
    selectors: [".payment-method__icon--paypal-logo"],
    assets: ["images/paypal-logo.svg", "images/klarna-logo.svg", "images/upsell-payment-logos.svg"],
  };
  // Server render of the starter partial: cards visible, every other method hidden until the campaign offers it.
  const row = '<div class="payment-logos" data-payment-logos>'
    + '<img loading="lazy" src="/c/images/cc-visa.svg" alt="Visa" class="payment-logos__item" data-payment-logo="bankcard" data-card-brand="visa" data-card-default="true">'
    + '<img loading="lazy" src="/c/images/paypal-logo.svg" alt="PayPal" class="payment-logos__item" data-payment-logo="paypal" hidden>'
    + '<img loading="lazy" src="/c/images/klarna-logo.svg" alt="Klarna" class="payment-logos__item" data-payment-logo="klarna" data-payment-force="hide" hidden>'
    + '</div>';
  assert.deepEqual(paymentMethodMarkupMatches(row, "paypal", chrome), []);
  assert.deepEqual(paymentMethodMarkupMatches(row, "klarna", chrome), []);
  assert.match(withoutHiddenPaymentLogos(row), /cc-visa\.svg/);
  // Live DOM serialises the attribute as hidden="": still gated.
  assert.deepEqual(paymentMethodMarkupMatches('<img src="/c/images/paypal-logo.svg" data-payment-logo="paypal" hidden="">', "paypal", chrome), []);
  // Any value keeps a boolean attribute on: hidden="true", hidden=1, hidden='until-found'.
  for (const attr of ['hidden="true"', "hidden=1", "hidden='until-found'"]) {
    assert.deepEqual(paymentMethodMarkupMatches(`<img src="/c/images/paypal-logo.svg" data-payment-logo="paypal" ${attr}>`, "paypal", chrome), [], attr);
  }
  // Forced on (payment_flags.show_paypal: true) or revealed at runtime: no hidden attribute, so it is judged as chrome.
  assert.deepEqual(
    paymentMethodMarkupMatches('<img src="/c/images/paypal-logo.svg" data-payment-logo="paypal" data-payment-force="show">', "paypal", chrome),
    ["paypal-logo.svg"],
  );
  // `hidden` must be the attribute, not part of another name or value.
  assert.deepEqual(
    paymentMethodMarkupMatches('<img src="/c/images/paypal-logo.svg" data-payment-logo="paypal" data-hidden="1" alt="hidden">', "paypal", chrome),
    ["paypal-logo.svg"],
  );
  // The same basename outside the logo row is still residue.
  assert.deepEqual(paymentMethodMarkupMatches(row + '<img src="/c/images/paypal-logo.svg">', "paypal", chrome), ["paypal-logo.svg"]);
});

test("paymentMethodMarkupMatches reads the SDK attribute, contract class selectors and method-named assets from static HTML", () => {
  const chrome = {
    methods: ["paypal", "klarna"],
    selectors: [".payment-method__icon--paypal-logo", ".payment-method__icon--klarna-logo", "div.checkout .payment-method--klarna"],
    assets: ["images/paypal-logo.svg", "images/klarna-logo.svg", "images/upsell-payment-logos.svg"],
  };
  const html = '<div data-next-payment-method="paypal" class="payment-method"><img class="x payment-method__icon--paypal-logo" src="/c/images/paypal-logo.svg"><img src="/c/images/upsell-payment-logos.svg"></div>';
  assert.deepEqual(paymentMethodMarkupMatches(html, "paypal", chrome), [
    'data-next-payment-method="paypal"',
    ".payment-method__icon--paypal-logo",
    "paypal-logo.svg",
  ]);
  // The shared strip names no method: a static scan cannot attribute it, so it is left to browser QA.
  assert.deepEqual(paymentMethodMarkupMatches(html, "klarna", chrome), []);
  // Legacy hyphen spelling of the SDK attribute still counts.
  assert.deepEqual(paymentMethodMarkupMatches('<div data-next-payment-method="apple-pay">', "apple_pay", chrome), ['data-next-payment-method="apple-pay"']);
  // A radio value, a class suffix or a class prefix is not the method's markup: the
  // class name must follow the opening quote or a space and end at a space or quote.
  assert.deepEqual(paymentMethodMarkupMatches('<input value="paypal" name="payment_method"><i class="payment-method__icon--paypal-logox">', "paypal", chrome), []);
  assert.deepEqual(paymentMethodMarkupMatches('<i class="x-payment-method__icon--paypal-logo">', "paypal", chrome), []);
  assert.deepEqual(paymentMethodMarkupMatches('<i class="a x-payment-method__icon--paypal-logo b">', "paypal", chrome), []);
  assert.deepEqual(paymentMethodMarkupMatches("<i class='a payment-method__icon--paypal-logo'>", "paypal", chrome), [".payment-method__icon--paypal-logo"]);
  assert.deepEqual(paymentMethodMarkupMatches("", "paypal", null), []);
  assert.deepEqual(paymentChromeArtifacts(chrome, "klarna"), {
    selectors: [".payment-method__icon--klarna-logo", "div.checkout .payment-method--klarna"],
    assets: ["images/klarna-logo.svg", "images/upsell-payment-logos.svg"],
  });
  // What the static scan leaves to browser QA: compound selectors and shared chrome assets.
  assert.deepEqual(paymentMethodStaticScanGaps(chrome, "klarna"), {
    compound_selectors: ["div.checkout .payment-method--klarna"],
    shared_assets: ["upsell-payment-logos.svg"],
  });
  assert.deepEqual(paymentMethodStaticScanGaps(null, "klarna"), { compound_selectors: [], shared_assets: [] });
});

test("the starter's own icon-grid placeholders (Benefit one…four) are residue terms every family inherits", () => {
  // The olympus checkouts ship "Benefit one" … "Benefit four" under the icon
  // grid; a campaign that keeps them passed QA with 0 failures.
  const fixture = readFileSync(new URL("../fixtures/certified-families/_site/olympus/checkout/index.html", import.meta.url), "utf8");
  const text = fixture.replace(/<[^>]+>/g, " ");
  const catalog = JSON.parse(readFileSync(new URL("../contracts/commerce-surface-catalog.json", import.meta.url), "utf8"));
  for (const family of Object.keys(catalog.families)) {
    const { terms } = placeholderTextResidueConfig(loadTemplateBrandContract(family));
    assert.deepEqual(
      summarizePlaceholderTerms(placeholderTextResidueMatches(text, terms)).filter((term) => term.startsWith("Benefit")),
      ["Benefit one", "Benefit two", "Benefit three", "Benefit four"],
      family,
    );
  }
  assert.deepEqual(placeholderTextResidueMatches("Benefit once a month from free shipping", ["Benefit one"]), []);
});

// A contract can say what a shared strip pictures. The starter
// upsell-payment-logos.svg shows Visa, Mastercard, Amex, Discover and PayPal:
// with asset_methods it is PayPal residue only, never Klarna residue, which
// the file-name match alone could not tell.
test("payment_chrome.asset_methods attributes a shared chrome asset to the methods it pictures", () => {
  const { asset_methods: _declared, ...shared } = JSON.parse(readFileSync(new URL("../contracts/template-brand-contract.shared-commerce.v0.json", import.meta.url), "utf8")).default_residue.payment_chrome;
  const strip = "images/upsell-payment-logos.svg";
  assert.ok(paymentChromeArtifacts(shared, "klarna").assets.includes(strip), "undeclared: the strip is implied Klarna residue");
  const declared = { ...shared, asset_methods: { [strip]: ["paypal"] } };
  assert.ok(!paymentChromeArtifacts(declared, "klarna").assets.includes(strip), "declared PayPal-only: not Klarna residue");
  assert.ok(paymentChromeArtifacts(declared, "paypal").assets.includes(strip), "declared PayPal: still PayPal residue");
  const html = `<img src="/r/images/upsell-payment-logos.svg" alt="">`;
  assert.deepEqual(paymentMethodMarkupMatches(html, "klarna", declared), []);
  assert.deepEqual(paymentMethodMarkupMatches(html, "paypal", declared), ["upsell-payment-logos.svg"]);
  assert.deepEqual(paymentMethodStaticScanGaps(declared, "paypal").shared_assets, []);
  const none = { ...shared, asset_methods: { "upsell-payment-logos.svg": [] } };
  assert.ok(!paymentChromeArtifacts(none, "paypal").assets.includes(strip), "an empty list pictures no contract method; keyed by basename");
});

test("every public family reads the starter logo strip as PayPal and not as Klarna (F-268)", () => {
  const strip = "images/upsell-payment-logos.svg";
  const catalog = JSON.parse(readFileSync(new URL("../contracts/commerce-surface-catalog.json", import.meta.url), "utf8"));
  for (const family of Object.keys(catalog.families)) {
    const chrome = loadTemplateBrandContract(family).default_residue.payment_chrome;
    assert.deepEqual(paymentChromeArtifacts(chrome, "klarna").assets, ["images/klarna-logo.svg"], family);
    assert.ok(paymentChromeArtifacts(chrome, "paypal").assets.includes(strip), family);
    // The entry speaks for the shipped file. An edited copy can show Klarna, so
    // doctor's scan leaves the strip to browser QA, which reads its bytes.
    assert.deepEqual(clearedPaymentChromeAssets(chrome, "klarna"), [strip], family);
    assert.deepEqual(clearedPaymentChromeAssets(chrome, "paypal"), [], family);
    assert.deepEqual(paymentMethodStaticScanGaps(chrome, "klarna").shared_assets, ["upsell-payment-logos.svg"], family);
    // With no shipped hashes there is nothing to compare the bytes with.
    assert.deepEqual(clearedPaymentChromeAssets({ ...chrome, asset_sha256: undefined }, "klarna"), [], family);
  }
});

test("payment_chrome.asset_methods is validated when a contract loads", () => {
  const dir = join(fileURLToPath(new URL("..", import.meta.url)), "contracts");
  const leaf = (asset_methods) => ({
    schema_version: TEMPLATE_BRAND_CONTRACT_SCHEMA,
    family: "fixture",
    extends: "template-brand-contract.shared-commerce.v0.json",
    default_residue: { payment_chrome: { asset_methods } },
  });
  const merged = resolveContractExtendsChain(leaf({ "images/upsell-payment-logos.svg": ["paypal"] }), { dir, label: "fixture" });
  assert.deepEqual(paymentChromeAssetMethods(merged.default_residue.payment_chrome), { "images/upsell-payment-logos.svg": ["paypal"] });
  assert.ok(merged.default_residue.payment_chrome.assets.length > 1, "the shared chrome list survives the merge");
  for (const bad of [{ "images/not-listed.svg": ["paypal"] }, { "images/upsell-payment-logos.svg": ["visa"] }, { "images/upsell-payment-logos.svg": "paypal" }, ["paypal"]]) {
    assert.throws(() => resolveContractExtendsChain(leaf(bad), { dir, label: "fixture" }), (error) => error.code === "payment_chrome_asset_methods_invalid");
  }
});
