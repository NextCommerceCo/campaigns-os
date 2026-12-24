import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { __qaBrowserTestHooks } from "./qa-browser.mjs";

test("receipt evidence preserves raw declared price fields", () => {
  const { extractReceiptLines } = __qaBrowserTestHooks;
  const [line] = extractReceiptLines({ lines: [{
    product_title: "Fixture",
    quantity: 1,
    price_incl_tax: 45,
    price_excl_tax: 40,
  }] });

  assert.equal(line.price_incl_tax, 45);
  assert.equal(line.price_excl_tax, 40);
  assert.equal(line.price, 45);

  const [missing] = extractReceiptLines({ lines: [{ product_title: "Fixture", quantity: 1, price: 45 }] });
  assert.equal(missing.price_incl_tax, null);
  assert.equal(missing.price_excl_tax, null);
  assert.equal(missing.price, 45);
});

test("order upsell response matcher accepts query strings", () => {
  const { isOrderUpsellsUrl } = __qaBrowserTestHooks;

  assert.equal(isOrderUpsellsUrl("https://api.example.com/api/v1/orders/123/upsells"), true);
  assert.equal(isOrderUpsellsUrl("https://api.example.com/api/v1/orders/123/upsells/"), true);
  assert.equal(isOrderUpsellsUrl("https://api.example.com/api/v1/orders/123/upsells?source=checkout"), true);
  assert.equal(isOrderUpsellsUrl("https://api.example.com/api/v1/orders/123/upsells/?source=checkout"), true);
  assert.equal(isOrderUpsellsUrl("https://api.example.com/api/v1/orders/123/upsells-extra?source=checkout"), false);
});

test("rendered receipt passes only when persisted lines have a visible populated surface", () => {
  const { assessReceiptRendering } = __qaBrowserTestHooks;
  const result = assessReceiptRendering(2, {
    container_count: 2,
    visible_container_count: 1,
    populated_container_count: 2,
    visible_populated_container_count: 1,
    rendered_item_count: 4,
    visible_rendered_item_count: 2,
  });

  assert.equal(result.required, true);
  assert.equal(result.ok, true);
  assert.equal(result.persisted_line_count, 2);
  assert.equal(result.visible_rendered_item_count, 2);
});

test("rendered receipt fails when populated order-item containers are hidden", () => {
  const { assessReceiptRendering, receiptRenderingAssertion } = __qaBrowserTestHooks;
  const rendering = {
    selector: "[data-next-order-items]",
    container_count: 1,
    visible_container_count: 0,
    populated_container_count: 1,
    visible_populated_container_count: 0,
    rendered_item_count: 2,
    visible_rendered_item_count: 0,
    containers: [{ index: 0, visible: false, child_element_count: 2, populated: true, buyer_visible_content: false }],
  };
  const assessment = assessReceiptRendering(2, rendering);
  const assertionResult = receiptRenderingAssertion(
    { page_id: "checkout", url: "https://example.test/checkout/" },
    "checkout",
    {
      final_url: "https://example.test/receipt/?ref_id=redacted",
      receipt_line_items: [{}, {}],
      receipt_rendering: rendering,
      verification: { order_read_status: 200, receipt_rendering: assessment },
    },
  );

  assert.equal(assessment.ok, false);
  assert.match(assessment.reason, /every .* container is hidden/);
  assert.equal(assertionResult.status, "fail");
  assert.equal(assertionResult.severity, "blocker");
  assert.equal(assertionResult.url, "https://example.test/receipt/");
  assert.equal(assertionResult.evidence.persisted_order.line_count, 2);
  assert.equal(assertionResult.evidence.buyer_visible_rendering.rendered_item_count, 2);
});

test("rendered receipt fails when the order-item container is missing", () => {
  const { assessReceiptRendering } = __qaBrowserTestHooks;
  const result = assessReceiptRendering(1, {
    container_count: 0,
    visible_container_count: 0,
    populated_container_count: 0,
    visible_populated_container_count: 0,
    rendered_item_count: 0,
    visible_rendered_item_count: 0,
  });

  assert.equal(result.required, true);
  assert.equal(result.ok, false);
  assert.match(result.reason, /is missing/);
});

test("rendered receipt fails when a visible order-item container has no line items", () => {
  const { assessReceiptRendering } = __qaBrowserTestHooks;
  const result = assessReceiptRendering(1, {
    container_count: 1,
    visible_container_count: 1,
    populated_container_count: 0,
    visible_populated_container_count: 0,
    rendered_item_count: 0,
    visible_rendered_item_count: 0,
  });

  assert.equal(result.required, true);
  assert.equal(result.ok, false);
  assert.match(result.reason, /no buyer-visible line items/);
});

test("rendered receipt fails when loading or empty copy is the only visible content", () => {
  const { assessReceiptRendering } = __qaBrowserTestHooks;
  const result = assessReceiptRendering(1, {
    container_count: 1,
    visible_container_count: 1,
    populated_container_count: 1,
    visible_populated_container_count: 0,
    rendered_item_count: 0,
    visible_rendered_item_count: 0,
    visible_text_length: 22,
    containers: [{
      index: 0,
      visible: true,
      child_element_count: 1,
      item_candidate_count: 0,
      visible_item_count: 0,
      has_items_state: false,
      populated: true,
      buyer_visible_content: false,
    }],
  });

  assert.equal(result.required, true);
  assert.equal(result.ok, false);
  assert.match(result.reason, /no buyer-visible line items/);
});

test("rendered receipt fails when fewer lines render than persisted", () => {
  const { assessReceiptRendering } = __qaBrowserTestHooks;
  const result = assessReceiptRendering(5, {
    container_count: 2,
    visible_container_count: 2,
    populated_container_count: 2,
    visible_populated_container_count: 2,
    rendered_item_count: 5,
    visible_rendered_item_count: 5,
    max_visible_rendered_item_count: 3,
  });

  assert.equal(result.required, true);
  assert.equal(result.ok, false);
  assert.match(result.reason, /persisted order has 5 line\(s\) but only 3/);
});

test("rendered receipt check is skipped when order read-back has no lines", () => {
  const { assessReceiptRendering } = __qaBrowserTestHooks;
  const result = assessReceiptRendering(0, {
    container_count: 0,
    visible_container_count: 0,
    visible_populated_container_count: 0,
    visible_rendered_item_count: 0,
  });

  assert.equal(result.required, false);
  assert.equal(result.ok, null);
});

test("accepted upsell proof requires exact expected quantity", () => {
  const { acceptedUpsellProof } = __qaBrowserTestHooks;
  const expected = [{ package_id: "pkg-oto", quantity: 1, display_name: "OTO" }];
  const events = { responses: [] };

  const tooMany = acceptedUpsellProof([
    { is_upsell: true, quantity: 2, ref_id: "pkg-oto", title: "OTO" },
  ], [], expected, events);
  assert.equal(tooMany.ok, false);

  const exact = acceptedUpsellProof([
    { is_upsell: true, quantity: 1, ref_id: "pkg-oto", title: "OTO" },
  ], [], expected, events);
  assert.equal(exact.ok, true);
});

// An SDK 0.5 accept is judged by the lines its offer adds (the last argument);
// expected_items is what older markup declares, and is empty there.
function sdkAcceptProof(accepted, gained, { before = [{ product_title: "Bottle", quantity: 1, product_sku: "BOTTLE" }], packages, ...options } = {}) {
  const { acceptedUpsellProof, extractReceiptLines } = __qaBrowserTestHooks;
  const catalogue = packages || [
    { ref_id: 5, qty: 1, name: "Serum L", product_sku: "SERUM-L", product_id: 70, product_variant_id: 705 },
    { ref_id: 7, qty: 1, name: "Serum", product_sku: "SERUM", product_id: 70, product_variant_id: 707 },
    { ref_id: 8, qty: 3, name: "Serum 3-pack", product_sku: "SERUM", product_id: 70, product_variant_id: 707 },
    { ref_id: 9, qty: 1, name: "Protection", product_sku: "PLAN", product_id: 90, product_variant_id: 909 },
  ];
  const upsell = ([title, product_sku, quantity, price_incl_tax]) => ({ product_title: title, product_sku, quantity, price_incl_tax, is_upsell: true });
  return acceptedUpsellProof(
    extractReceiptLines({ lines: [...before, ...gained.map(upsell)] }),
    extractReceiptLines({ lines: before }),
    [],
    { responses: [{ body: { packages: catalogue } }] },
    accepted.map(([package_id, quantity]) => ({ package_id: String(package_id), quantity })),
    options,
  );
}

test("an SDK 0.5 accept passes when the order gained the accepted packages at their quantity", () => {
  for (const [accepted, gained] of [
    [[[7, 1]], [["Serum", "SERUM", 1]]],
    [[[7, 2]], [["Serum", "SERUM", 2]]],
    [[[7, 1], [9, 1]], [["Protection", "PLAN", 1], ["Serum", "SERUM", 1]]],
    // An order line counts units: one or two three-unit packages.
    [[[8, 1]], [["Serum", "SERUM", 3]]],
    [[[8, 2]], [["Serum", "SERUM", 6]]],
  ]) {
    const proof = sdkAcceptProof(accepted, gained);
    assert.equal(proof.ok, true, proof.reason);
    assert.equal(proof.reason, null);
    assert.equal(proof.matched_lines.length, gained.length);
  }
});

test("an SDK 0.5 accept fails when the order gained another item or another quantity", () => {
  const cases = [
    [[[7, 2]], [["Protection", "PLAN", 1]], "7 x2", "Protection x1"],
    [[[7, 2]], [["Serum", "SERUM", 1]], "7 x2", "Serum x1"],
    [[[7, 1]], [["Serum", "SERUM", 2]], "7 x1", "Serum x2"],
    // Another variant of the same product.
    [[[7, 1]], [["Serum L", "SERUM-L", 1]], "7 x1", "Serum L x1"],
    [[[8, 1]], [["Serum", "SERUM", 1]], "8 x1", "Serum x1"],
    // One of two items charged, and one line for the same package added twice.
    [[[7, 1], [9, 1]], [["Serum", "SERUM", 1]], "9 x1", "Serum x1"],
    [[[7, 1], [7, 1]], [["Serum", "SERUM", 1]], "7 x1", "Serum x1"],
  ];
  for (const [accepted, gained, missing, charged] of cases) {
    const proof = sdkAcceptProof(accepted, gained);
    assert.equal(proof.ok, false, JSON.stringify([accepted, gained]));
    assert.equal(proof.reason, `accepted upsell package(s) ${missing} not found in the upsell line(s) the order gained: ${charged}`);
    assert.deepEqual(proof.matched_lines, []);
  }
});

const SERUM_X2 = ["Serum", "SERUM", 2, "24.00"];

test("an SDK 0.5 accept fails when the order was charged for more than the offer", () => {
  for (const [accepted, gained, extra] of [
    [[[7, 2]], [SERUM_X2, ["Protection", "PLAN", 1, "5.00"]], "Protection x1"],
    // The offer itself, charged twice.
    [[[7, 2]], [SERUM_X2, SERUM_X2], "Serum x2"],
    [[[7, 2], [9, 1]], [["Protection", "PLAN", 1, "5.00"], ["Bottle", "BOTTLE", 1, "19.00"], SERUM_X2], "Bottle x1"],
  ]) {
    const proof = sdkAcceptProof(accepted, gained);
    assert.equal(proof.ok, false, JSON.stringify([accepted, gained]));
    assert.equal(proof.reason, `the order also gained ${extra}, which the accepted offer does not list`);
    assert.deepEqual(proof.matched_lines, []);
  }
});

test("an SDK 0.5 accept is not blamed for a free line, or for one that may be another accept's or an unknown package's", () => {
  const protection = ["Protection", "PLAN", 1, "5.00"];
  // A gift costs nothing; a line without a price says nothing about a charge.
  for (const price of ["0.00", 0, undefined]) {
    assert.equal(sdkAcceptProof([[7, 2]], [SERUM_X2, ["Gift", "GIFT", 1, price]]).ok, true, String(price));
  }
  // The gift can be the offer's own item, and stand before it.
  assert.equal(sdkAcceptProof([[7, 2]], [["Serum", "SERUM", 2, "0.00"], SERUM_X2]).ok, true);
  assert.equal(sdkAcceptProof([[7, 2]], [SERUM_X2, protection], { allowOtherLines: true }).ok, true);
  assert.equal(sdkAcceptProof([[7, 2]], [protection], { allowOtherLines: true }).ok, false);
  assert.equal(sdkAcceptProof([[4, 1], [7, 2]], [SERUM_X2, protection]).ok, true);
  assert.equal(sdkAcceptProof([], [SERUM_X2, protection]).ok, true);
});

test("an SDK 0.5 accept is judged by its packages however the package list spells their id", () => {
  for (const key of ["ref_id", "package_id", "id"]) {
    const packages = [
      { [key]: 7, qty: 1, name: "Serum", product_sku: "SERUM" },
      { [key]: 9, qty: 1, name: "Protection", product_sku: "PLAN" },
    ];
    assert.equal(sdkAcceptProof([[7, 2]], [SERUM_X2], { packages }).ok, true, key);
    assert.match(sdkAcceptProof([[7, 2]], [["Protection", "PLAN", 1]], { packages }).reason || "", /package\(s\) 7 x2 not found/, key);
  }
});

test("an SDK 0.5 accept is not proven by an upsell line the order had before it", () => {
  const before = [
    { product_title: "Bottle", quantity: 1, product_sku: "BOTTLE" },
    { product_title: "Serum", quantity: 1, product_sku: "SERUM", is_upsell: true },
  ];
  assert.equal(sdkAcceptProof([[7, 1]], [], { before }).reason, "no new upsell line appeared after accept");
  assert.equal(sdkAcceptProof([[7, 1]], [["Protection", "PLAN", 1]], { before }).ok, false);
  assert.equal(sdkAcceptProof([[7, 1]], [["Serum", "SERUM", 1]], { before }).ok, true);
});

test("an SDK 0.5 accept whose package or offer is unknown is judged as before, by any new upsell line", () => {
  assert.equal(sdkAcceptProof([[7, 2]], [["Serum", "SERUM", 2]], { packages: [] }).ok, true);
  // The unknown package does not stand in for the known one beside it.
  const both = [[4, 1], [7, 1]];
  assert.equal(sdkAcceptProof(both, [["Serum", "SERUM", 1], ["Gift", "GIFT", 1]]).ok, true);
  assert.match(sdkAcceptProof(both, [["Protection", "PLAN", 1], ["Gift", "GIFT", 1]]).reason, /package\(s\) 7 x1 not found/);
  assert.equal(sdkAcceptProof([], [["Protection", "PLAN", 1]]).ok, true);
  assert.equal(sdkAcceptProof([], []).ok, false);
});

test("an order carrying a declined offer's upsell fails the path unless an accept on another offer explains it", () => {
  const { declinedUpsellLineFailures } = __qaBrowserTestHooks;
  const events = { responses: [{ body: { packages: [
    { ref_id: "7", product_id: 70 },
    { ref_id: "8", product_id: 80 },
    { ref_id: "9", product_id: 70 },
  ] } }] };
  const offerA = "https://shop.example.com/upsell-a/?ref_id=R1";
  const offerB = "https://shop.example.com/upsell-b/?ref_id=R1";
  const lines = (productId) => [
    { is_upsell: false, quantity: 1, product_id: 10, title: "Main" },
    { is_upsell: true, quantity: 1, product_id: productId, title: "Add-on" },
  ];

  // decline-accept whose accept landed on the declined offer: it bought A's package.
  const wrongPage = [
    { path: "decline", offer_url: offerA, expected_items: [{ package_id: "7", quantity: 1 }] },
    { path: "accept", offer_url: offerA, expected_items: [{ package_id: "7", quantity: 1 }] },
  ];
  assert.deepEqual(declinedUpsellLineFailures(wrongPage, lines(70), events), [
    "step 1: the order carries upsell package(s) 7 from the offer this path declined (https://shop.example.com/upsell-a/)",
  ]);

  // The same path on the declared pages: offer B's package only.
  const rightPage = [wrongPage[0], { path: "accept", offer_url: offerB, expected_items: [{ package_id: "8", quantity: 1 }] }];
  assert.deepEqual(declinedUpsellLineFailures(rightPage, lines(80), events), []);

  // A downsell on another page selling the declined product explains the line.
  const downsell = [wrongPage[0], { path: "accept", offer_url: offerB, expected_items: [{ package_id: "9", quantity: 1 }] }];
  assert.deepEqual(declinedUpsellLineFailures(downsell, lines(70), events), []);
});

test("the declined-offer check never matches by title across different product ids, nor an empty title", () => {
  const { declinedUpsellLineFailures } = __qaBrowserTestHooks;
  const events = { responses: [{ body: { packages: [{ ref_id: "7", product_id: 70, name: "Protection" }] } }] };
  const steps = [
    { path: "decline", offer_url: "https://shop.example.com/upsell-a/", expected_items: [{ package_id: "7", quantity: 1 }] },
  ];
  assert.deepEqual(declinedUpsellLineFailures(steps, [{ is_upsell: true, quantity: 1, product_id: 99, title: "Shipping Protection" }], events), []);
  assert.deepEqual(declinedUpsellLineFailures(steps, [{ is_upsell: true, quantity: 1, title: "" }], events), []);
});

test("an accept on another offer page whose items are unknown may explain a declined offer's product", () => {
  const { declinedUpsellLineFailures } = __qaBrowserTestHooks;
  const events = { responses: [{ body: { packages: [{ ref_id: "7", product_id: 70 }] } }] };
  const steps = [
    { path: "accept", offer_url: "https://shop.example.com/upsell-a/", expected_items: [] },
    { path: "decline", offer_url: "https://shop.example.com/upsell-b/", expected_items: [{ package_id: "7", quantity: 1 }] },
  ];
  assert.deepEqual(declinedUpsellLineFailures(steps, [{ is_upsell: true, quantity: 1, product_id: 70, title: "Add-on" }], events), []);
});

test("an accept explains a declined offer's line only at the accepted item's quantity", () => {
  const { declinedUpsellLineFailures } = __qaBrowserTestHooks;
  const events = { responses: [{ body: { packages: [{ ref_id: "7", product_id: 70 }, { ref_id: "9", product_id: 70 }] } }] };
  const steps = [
    { path: "decline", offer_url: "https://shop.example.com/upsell-a/", expected_items: [{ package_id: "7", quantity: 1 }] },
    { path: "accept", offer_url: "https://shop.example.com/upsell-b/", expected_items: [{ package_id: "9", quantity: 3 }] },
  ];
  const lines = [
    { is_upsell: true, quantity: 1, product_id: 70, title: "Add-on" },
    { is_upsell: true, quantity: 3, product_id: 70, title: "Add-on" },
  ];
  assert.deepEqual(declinedUpsellLineFailures(steps, lines, events), [
    "step 1: the order carries upsell package(s) 7 from the offer this path declined (https://shop.example.com/upsell-a/)",
  ]);
  assert.deepEqual(declinedUpsellLineFailures(steps, lines.slice(1), events), []);
});

test("an SDK 0.5 accept explains a declined offer's line only when its own offer lists it", () => {
  const { declinedUpsellLineFailures, SDK_OFFER_LINES } = __qaBrowserTestHooks;
  const events = { responses: [{ body: { packages: [
    { ref_id: "7", qty: 1, product_id: 70 },
    { ref_id: "8", qty: 1, product_id: 80 },
    { ref_id: "9", qty: 1, product_id: 70 },
  ] } }] };
  const steps = (...offerLines) => [
    { path: "decline", offer_url: "https://shop.example.com/upsell-a/", expected_items: [{ package_id: "7", quantity: 1 }] },
    { path: "accept", offer_url: "https://shop.example.com/upsell-b/", expected_items: [], [SDK_OFFER_LINES]: offerLines },
  ];
  const line = (product_id, quantity = 1) => ({ is_upsell: true, quantity, product_id, title: "Add-on" });
  const carried = ["step 1: the order carries upsell package(s) 7 from the offer this path declined (https://shop.example.com/upsell-a/)"];
  assert.deepEqual(declinedUpsellLineFailures(steps({ package_id: "8", quantity: 1 }), [line(80), line(70)], events), carried);
  assert.deepEqual(declinedUpsellLineFailures(steps({ package_id: "9", quantity: 2 }), [line(70)], events), carried);
  assert.deepEqual(declinedUpsellLineFailures(steps({ package_id: "8", quantity: 1 }), [line(80)], events), []);
  // The same product, sold by the accepted offer.
  assert.deepEqual(declinedUpsellLineFailures(steps({ package_id: "9", quantity: 2 }), [line(70, 2)], events), []);
  // An offer nothing is known of, whole or in part, may have sold anything.
  assert.deepEqual(declinedUpsellLineFailures(steps(), [line(70)], events), []);
  assert.deepEqual(declinedUpsellLineFailures(steps({ package_id: "4", quantity: 1 }), [line(70)], events), []);
});

test("upsell accept step: order read-back is authoritative over the live API observation", () => {
  const { upsellAcceptStepFailures } = __qaBrowserTestHooks;
  const proofOk = { ok: true, reason: null };
  const proofMissing = { ok: false, reason: "expected upsell package(s) not found in final order lines: 3" };

  // Upsell line present in the persisted order → no failure, even if the live request was missed.
  assert.deepEqual(upsellAcceptStepFailures(0, proofOk, false), []);
  assert.deepEqual(upsellAcceptStepFailures(0, proofOk, true), []);

  // Line genuinely absent → real failure; the missed live request is reported alongside it.
  assert.deepEqual(upsellAcceptStepFailures(0, proofMissing, false), [
    "step 1: expected upsell package(s) not found in final order lines: 3",
    "step 1: upsell accept did not call order upsell API",
  ]);

  // Line absent but the request WAS seen → just the read-back proof failure.
  assert.deepEqual(upsellAcceptStepFailures(0, proofMissing, true), [
    "step 1: expected upsell package(s) not found in final order lines: 3",
  ]);
});

test("a missing nonterminal upsell control blocks both accept and a proof-clean decline", () => {
  const { upsellActionStepFailures } = __qaBrowserTestHooks;
  const missingControl = (path) => ({
    path,
    clicked: false,
    error: `Missing upsell control for ${path}`,
    api_response_seen: false,
  });

  assert.deepEqual(
    upsellActionStepFailures(0, "accept", missingControl("accept"), { ok: true, reason: null }),
    ["step 1: Missing upsell control for accept"],
  );
  assert.deepEqual(
    upsellActionStepFailures(1, "decline", missingControl("decline"), { ok: true, reason: null }),
    ["step 2: Missing upsell control for decline"],
  );
  assert.deepEqual(
    upsellActionStepFailures(1, "decline", { path: "decline", clicked: true }, { ok: true, reason: null }),
    [],
  );
});

test("test order email resolves to ONE stable address (reused customer, not per-run)", () => {
  const { testEmail } = __qaBrowserTestHooks;
  const previous = process.env.CAMPAIGNS_OS_QA_TEST_EMAIL;

  try {
    // explicit flag wins
    delete process.env.CAMPAIGNS_OS_QA_TEST_EMAIL;
    assert.equal(testEmail({ "test-email": "buyer@example.test" }), "buyer@example.test");

    // env var (the real monitored inbox in internal runs) wins over the fallback
    process.env.CAMPAIGNS_OS_QA_TEST_EMAIL = "shared@example.test";
    assert.equal(testEmail({}), "shared@example.test");

    // fallback is a SINGLE stable address — identical across calls, no runId/timestamp
    delete process.env.CAMPAIGNS_OS_QA_TEST_EMAIL;
    const a = testEmail({});
    const b = testEmail({});
    assert.equal(a, b);
    assert.match(a, /^[^@\s]+@[^@\s]+$/);
    assert.doesNotMatch(a, /\d{10,}/); // no epoch-ms suffix

    // prefix override is also stable (no unique suffix)
    assert.equal(testEmail({ "test-email-prefix": "qa+custom" }), "qa+custom@campaigns-os.test");
    assert.equal(testEmail({ "test-email-prefix": "qa+custom@my.test" }), "qa+custom@my.test");
  } finally {
    if (previous === undefined) {
      delete process.env.CAMPAIGNS_OS_QA_TEST_EMAIL;
    } else {
      process.env.CAMPAIGNS_OS_QA_TEST_EMAIL = previous;
    }
  }
});

test("test-order 'common' preset = checkout + accept/decline sample, or every terminal path when that fits the cap", () => {
  const { testOrderPaths } = __qaBrowserTestHooks;
  const base = "https://campaign.example/";
  const route = (name) => new URL(name, base).toString();
  const topo = (upsells) => {
    const receipt = { page_id: "receipt", page_type: "thankyou", url: route("receipt/") };
    const pages = [{
      page_id: "checkout",
      page_type: "checkout",
      url: route("checkout/"),
      ...(upsells ? { expected_next_url: route("upsell-1/") } : {}),
    }];
    for (let index = 1; index <= upsells; index += 1) {
      const nextUrl = index === upsells ? receipt.url : route(`upsell-${index + 1}/`);
      pages.push({
        page_id: `upsell-${index}`,
        page_type: "upsell",
        url: route(`upsell-${index}/`),
        expected_accept_url: nextUrl,
        expected_decline_url: nextUrl,
      });
    }
    pages.push(receipt);
    return [{ funnel_id: `depth-${upsells}`, pages }];
  };

  // no upsells → checkout baseline only
  assert.deepEqual(testOrderPaths("common", topo(0)), ["checkout"]);
  // one upsell → checkout + first-upsell accept + decline (3 shapes)
  assert.deepEqual(testOrderPaths("common", topo(1)), ["checkout", "accept", "decline"]);
  // Two offers plan 5 terminal paths, under the flood cap of 6: common runs them
  // all, the sample's surviving path first.
  assert.deepEqual(testOrderPaths("common", topo(2)), ["checkout", "accept-decline", "decline-decline", "decline-accept", "accept-accept"]);
  // bare `--test-order` parses to boolean true → same default preset
  assert.deepEqual(testOrderPaths(true, topo(1)), ["checkout", "accept", "decline"]);
});

test("test-order 'full' emits only actual terminal paths for shortcutting branches", () => {
  const { testOrderPaths } = __qaBrowserTestHooks;
  const base = "https://campaign.example/";
  const route = (name) => new URL(name, base).toString();
  const topology = [{ funnel_id: "shortcut", pages: [
    { page_id: "checkout", page_type: "checkout", url: route("checkout/"), expected_next_url: route("upsell-1/") },
    { page_id: "upsell-1", page_type: "upsell", url: route("upsell-1/"), expected_accept_url: route("upsell-2/"), expected_decline_url: route("upsell-2/") },
    { page_id: "upsell-2", page_type: "upsell", url: route("upsell-2/"), expected_accept_url: route("receipt/"), expected_decline_url: route("downsell/") },
    { page_id: "downsell", page_type: "downsell", url: route("downsell/"), expected_accept_url: route("receipt/"), expected_decline_url: route("receipt/") },
    { page_id: "receipt", page_type: "thankyou", url: route("receipt/") },
  ] }];

  assert.deepEqual(testOrderPaths("full", topology), [
    "checkout",
    "decline-decline-decline",
    "decline-decline-accept",
    "decline-accept",
    "accept-decline-decline",
    "accept-decline-accept",
    "accept-accept",
  ]);
});

test("test-order 'common' over the cap keeps the sample and adds the decline path through the uncovered offers", () => {
  const { testOrderPaths } = __qaBrowserTestHooks;
  const base = "https://campaign.example/";
  const route = (name) => new URL(name, base).toString();
  const topology = [{ funnel_id: "shortcut", pages: [
    { page_id: "checkout", page_type: "checkout", url: route("checkout/"), expected_next_url: route("upsell-1/") },
    { page_id: "upsell-1", page_type: "upsell", url: route("upsell-1/"), expected_accept_url: route("upsell-2/"), expected_decline_url: route("upsell-2/") },
    { page_id: "upsell-2", page_type: "upsell", url: route("upsell-2/"), expected_accept_url: route("receipt/"), expected_decline_url: route("downsell/") },
    { page_id: "downsell", page_type: "downsell", url: route("downsell/"), expected_accept_url: route("receipt/"), expected_decline_url: route("receipt/") },
    { page_id: "receipt", page_type: "thankyou", url: route("receipt/") },
  ] }];

  // full plans 7, above the cap of 6. The sample declines upsell-1 only; one
  // shortest path declines upsell-2 and the downsell together.
  assert.deepEqual(testOrderPaths("common", topology), [
    "checkout",
    "accept",
    "decline",
    "accept-accept",
    "accept-decline-decline",
  ]);
});

test("operator plans carry only the primary checkout's terminal graph for runtime safety", () => {
  const { testOrderPlans } = __qaBrowserTestHooks;
  const base = "https://campaign.example/";
  const route = (name) => new URL(name, base).toString();
  const primary = {
    funnel_id: "primary",
    pages: [
      { page_id: "checkout-a", page_type: "checkout", url: route("a/checkout/"), expected_next_url: route("a/upsell/") },
      { page_id: "upsell-a", page_type: "upsell", url: route("a/upsell/"), expected_accept_url: route("a/receipt/"), expected_decline_url: route("a/receipt/") },
      { page_id: "receipt-a", page_type: "thankyou", url: route("a/receipt/") },
    ],
  };
  const unrelated = {
    funnel_id: "unrelated",
    pages: [
      { page_id: "checkout-b", page_type: "checkout", url: route("b/checkout/"), expected_next_url: route("b/receipt/") },
      { page_id: "receipt-b", page_type: "thankyou", url: route("b/receipt/") },
    ],
  };

  const plans = testOrderPlans("full", [primary, unrelated], {});

  assert.ok(plans.every((plan) => plan.topology_plan?.topology_id === "primary"));
  assert.ok(plans.every((plan) => plan.topology_plan.recognized_terminals.every((terminal) => !terminal.url.includes("/b/"))));
});

test("operator test-order modes plan one order per path carrying the run-global selection/coupon flags", () => {
  const { testOrderPlans, planId } = __qaBrowserTestHooks;
  const base = "https://campaign.example/";
  const route = (name) => new URL(name, base).toString();
  const topo = [{ pages: [
    { page_type: "checkout", url: route("checkout/"), expected_next_url: route("upsell/") },
    { page_type: "upsell", url: route("upsell/"), expected_accept_url: route("receipt/"), expected_decline_url: route("receipt/") },
    { page_type: "thankyou", url: route("receipt/") },
  ] }];

  const plans = testOrderPlans("common", topo, { "select-package": "7:2", "apply-coupon": "SAVE10" });
  assert.deepEqual(plans.map((plan) => plan.path), ["checkout", "accept", "decline"]);
  // plan ids for operator modes stay the bare path — assertion ids are unchanged
  assert.deepEqual(plans.map((plan) => planId(plan)), ["checkout", "accept", "decline"]);
  for (const plan of plans) {
    assert.equal(plan.select_package, "7:2");
    assert.equal(plan.apply_coupon, "SAVE10");
    assert.equal(plan.source, undefined);
  }
});

test("test-order 'tiers' plans one strict-selection baseline per declared tier plus one order per declared coupon", () => {
  const { testOrderPlans, planId } = __qaBrowserTestHooks;
  const topo = [{ pages: [
    {
      page_type: "checkout",
      packages: [
        { ref_id: "1", qty: 1, name: "1x Bottle" },
        { ref_id: "1", qty: 2, name: "2x Bottle" },
        { package_id: 2, qty: 3, title: "3x Bottle" },
        { id: "2", qty: 3 }, // duplicate ref + quantity under an alias key → deduped
        { name: "no ref at all" }, // ref-less entries are skipped
      ],
      exit_intent: { enabled: true, offer_code: "EXIT10" },
      promo_code_input: { enabled: true, offer_code: "exit10" }, // same code, case-insensitive → one plan, both surfaces
    },
    { page_type: "upsell" },
  ] }];

  const plans = testOrderPlans("tiers", topo, {});
  assert.deepEqual(plans.map((plan) => planId(plan)), [
    "checkout@tier:1",
    "checkout@tier:1x2",
    "checkout@tier:2",
    "checkout@coupon:EXIT10",
  ]);
  assert.deepEqual(plans[0].source, { type: "selector_tier", ref: "1", declared_by: "1x Bottle" });
  assert.deepEqual(plans[1].source, { type: "selector_tier", ref: "1", quantity: 2, declared_by: "2x Bottle" });
  assert.equal(plans[0].select_package, "1");
  assert.equal(plans[1].select_package, "1:2");
  assert.equal(plans[2].select_package, "2", "a unique 3x catalog package is one package purchase, not multiplier 3");
  assert.equal(plans[0].apply_coupon, null);
  assert.equal(plans[3].select_package, null);
  assert.equal(plans[3].apply_coupon, "EXIT10");
  assert.deepEqual(plans[3].source.surfaces, ["exit_intent", "promo_code_input"]);
});

test("tiers:common and tiers:full cross every declared tier with the path shapes; coupons stay single checkout orders", () => {
  const { testOrderPlans, planId } = __qaBrowserTestHooks;
  const base = "https://campaign.example/";
  const route = (name) => new URL(name, base).toString();
  const topo = [{ pages: [
    {
      page_id: "checkout",
      page_type: "checkout",
      url: route("checkout/"),
      expected_next_url: route("upsell/"),
      packages: [{ ref_id: "1" }, { ref_id: "2" }],
      promo_code_input: { enabled: true, offer_code: "SAVE10" },
    },
    { page_id: "upsell", page_type: "upsell", url: route("upsell/"), expected_accept_url: route("receipt/"), expected_decline_url: route("receipt/") },
    { page_id: "receipt", page_type: "thankyou", url: route("receipt/") },
  ] }];

  assert.deepEqual(testOrderPlans("tiers:common", topo, {}).map((plan) => planId(plan)), [
    "checkout@tier:1", "accept@tier:1", "decline@tier:1",
    "checkout@tier:2", "accept@tier:2", "decline@tier:2",
    "checkout@coupon:SAVE10",
  ]);
  assert.deepEqual(testOrderPlans("tiers:full", topo, {}).map((plan) => planId(plan)), [
    "checkout@tier:1", "decline@tier:1", "accept@tier:1",
    "checkout@tier:2", "decline@tier:2", "accept@tier:2",
    "checkout@coupon:SAVE10",
  ]);
});

test("tiers mode gates: disabled/blank offer surfaces are skipped, --apply-coupon is rejected, empty specs error", () => {
  const { testOrderPlans, planId } = __qaBrowserTestHooks;
  const checkout = (extra) => [{ pages: [{ page_type: "checkout", ...extra }] }];

  // enabled !== true, or a missing offer_code, declares no coupon surface
  const plans = testOrderPlans("tiers", checkout({
    packages: [{ ref_id: "9" }],
    exit_intent: { offer_code: "NOPE" },
    promo_code_input: { enabled: false, offer_code: "ALSONOPE" },
  }), {});
  assert.deepEqual(plans.map((plan) => planId(plan)), ["checkout@tier:9"]);

  // tiers derives coupons from the spec — an explicit coupon is ambiguous
  assert.throws(
    () => testOrderPlans("tiers", checkout({ packages: [{ ref_id: "9" }] }), { "apply-coupon": "X" }),
    /drop --apply-coupon/,
  );

  // nothing declared → explicit error instead of a silent zero-order "pass"
  assert.throws(() => testOrderPlans("tiers", checkout({}), {}), /nothing to iterate/);

  // no checkout page at all is a different failure than a bare checkout page
  assert.throws(
    () => testOrderPlans("tiers", [{ pages: [{ page_type: "landing" }] }], {}),
    /no checkout page to derive/,
  );
});

test("selector tiers exclude is_upsell order-bump rows: 3 tiers + 1 bump plan 12 tiers:common paths, not 16", () => {
  const { testOrderPlans, planId, declaredSelectorTiers, enforceTestOrderLimit } = __qaBrowserTestHooks;
  const base = "https://campaign.example/";
  const route = (name) => new URL(name, base).toString();
  const checkoutPage = {
    page_id: "checkout",
    page_type: "checkout",
    url: route("checkout/"),
    expected_next_url: route("upsell-1/"),
    packages: [
      { ref_id: "1", qty: 1, name: "1x Patch" },
      { ref_id: "1", qty: 2, name: "2x Patch" },
      { ref_id: "1", qty: 3, name: "3x Patch" },
      { ref_id: "2", qty: 1, name: "Sleeve", is_upsell: true }, // order bump, not a tier
    ],
  };
  const topo = [{ pages: [
    checkoutPage,
    { page_id: "upsell-1", page_type: "upsell", url: route("upsell-1/"), expected_accept_url: route("upsell-2/"), expected_decline_url: route("upsell-2/") },
    { page_id: "upsell-2", page_type: "upsell", url: route("upsell-2/"), expected_accept_url: route("receipt/"), expected_decline_url: route("receipt/") },
    { page_id: "receipt", page_type: "thankyou", url: route("receipt/") },
  ] }];

  assert.deepEqual(declaredSelectorTiers(checkoutPage).map((tier) => `${tier.ref}:${tier.quantity}`), ["1:1", "1:2", "1:3"]);

  const warnings = [];
  const plans = testOrderPlans("tiers:common", topo, {}, { warn: (line) => warnings.push(line) });
  assert.equal(plans.length, 12); // 3 tiers × 4 common shapes; the bump adds none
  assert.ok(!plans.some((plan) => plan.select_package === "2"), "the bump ref is never strict-selected as a tier");
  assert.deepEqual(plans.map((plan) => planId(plan)), [
    "checkout@tier:1", "accept@tier:1", "decline@tier:1", "accept-decline@tier:1",
    "checkout@tier:1x2", "accept@tier:1x2", "decline@tier:1x2", "accept-decline@tier:1x2",
    "checkout@tier:1x3", "accept@tier:1x3", "decline@tier:1x3", "accept-decline@tier:1x3",
  ]);
  assert.equal(warnings.length, 1);
  assert.match(warnings[0], /declares order bump package\(s\) 2 \(is_order_bump or is_upsell\) — not planned as selector tiers/);

  // the same spec under the default cap names the real 12-path raise
  assert.throws(
    () => enforceTestOrderLimit(plans, { "test-order": "tiers:common", "max-test-orders": "6" }),
    /expands to 12 typed-card order\(s\).*--max-test-orders 12/s,
  );
  enforceTestOrderLimit(plans, { "test-order": "tiers:common", "max-test-orders": "12" });

  // bare tiers plans one baseline per real tier — the bump never adds a fourth order
  assert.deepEqual(testOrderPlans("tiers", topo, {}, { warn: () => {} }).map((plan) => planId(plan)), [
    "checkout@tier:1", "checkout@tier:1x2", "checkout@tier:1x3",
  ]);
});

test("--select-package narrows a tiers run to the listed declared tiers; coupon plans are unaffected", () => {
  const { testOrderPlans, planId } = __qaBrowserTestHooks;
  const base = "https://campaign.example/";
  const route = (name) => new URL(name, base).toString();
  const topo = [{ pages: [
    {
      page_id: "checkout",
      page_type: "checkout",
      url: route("checkout/"),
      expected_next_url: route("upsell/"),
      packages: [{ ref_id: "1", qty: 1 }, { ref_id: "1", qty: 2 }, { ref_id: "1", qty: 3 }],
      promo_code_input: { enabled: true, offer_code: "SAVE10" },
    },
    { page_id: "upsell", page_type: "upsell", url: route("upsell/"), expected_accept_url: route("receipt/"), expected_decline_url: route("receipt/") },
    { page_id: "receipt", page_type: "thankyou", url: route("receipt/") },
  ] }];

  const narrowed = testOrderPlans("tiers:common", topo, { "select-package": "1:2" });
  assert.deepEqual(narrowed.map((plan) => planId(plan)), [
    "checkout@tier:1x2", "accept@tier:1x2", "decline@tier:1x2",
    "checkout@coupon:SAVE10",
  ]);
  for (const plan of narrowed.filter((entry) => entry.source.type === "selector_tier")) {
    assert.equal(plan.select_package, "1:2");
  }

  // a comma list keeps several tiers; `ref:1` and bare `ref` name the same tier
  assert.deepEqual(testOrderPlans("tiers", topo, { "select-package": "1:1,1:3" }).map((plan) => planId(plan)), [
    "checkout@tier:1", "checkout@tier:1x3", "checkout@coupon:SAVE10",
  ]);
  assert.deepEqual(testOrderPlans("tiers", topo, { "select-package": "1" }).map((plan) => planId(plan)), [
    "checkout@tier:1", "checkout@coupon:SAVE10",
  ]);

  // a ref the spec does not declare as a tier is a named refusal, not a silent zero-tier run
  assert.throws(
    () => testOrderPlans("tiers", topo, { "select-package": "7" }),
    /--select-package 7: is not a selector tier the CampaignSpec declares \(declared tiers: 1, 1:2, 1:3\)\./,
  );
  // ...and a list that is only partly declared is refused too, naming the
  // unmatched identities — never a run of the matched tiers with the rest skipped
  assert.throws(
    () => testOrderPlans("tiers", topo, { "select-package": "1:2,7,1:9" }),
    /--select-package 7,1:9: are not selector tiers the CampaignSpec declares \(declared tiers: 1, 1:2, 1:3\)\./,
  );
  assert.throws(
    () => testOrderPlans("tiers", topo, { "select-package": "1:zero" }),
    /--select-package 1:zero: expected <ref\[:qty\]>/,
  );

  // each segment is trimmed and a blank qty slot is the default quantity, so
  // `1: `, ` 1 : 2 ` and `1:1` name the same tiers as `1`, `1:2`, `1`
  const ids = (selectPackage) => testOrderPlans("tiers", topo, { "select-package": selectPackage }).map((plan) => planId(plan));
  assert.deepEqual(ids("1: "), ids("1"));
  assert.deepEqual(ids(" 1 : 2 "), ids("1:2"));
  assert.deepEqual(ids("1 :1"), ids("1"));
  // a third segment is malformed, never silently dropped
  assert.throws(
    () => testOrderPlans("tiers", topo, { "select-package": "1:2:3" }),
    /--select-package 1:2:3: expected <ref\[:qty\]>/,
  );
});

test("a row marked is_order_bump alone is an order bump, not a selector tier", () => {
  // The schema and the authoring guide mark a checkout add-on with
  // is_order_bump, and the certified fixtures use it alone.
  const { testOrderPlans, declaredSelectorTiers } = __qaBrowserTestHooks;
  const base = "https://campaign.example/";
  const route = (name) => new URL(name, base).toString();
  const checkoutPage = {
    page_id: "checkout",
    page_type: "checkout",
    url: route("checkout/"),
    expected_next_url: route("receipt/"),
    packages: [
      { ref_id: "1", qty: 1 },
      { ref_id: "1", qty: 2 },
      { ref_id: "2", qty: 1, is_order_bump: true },
    ],
  };
  assert.deepEqual(declaredSelectorTiers(checkoutPage).map((tier) => `${tier.ref}:${tier.quantity}`), ["1:1", "1:2"]);
  const warnings = [];
  const plans = testOrderPlans("tiers", [{ pages: [checkoutPage, { page_id: "receipt", page_type: "thankyou", url: route("receipt/") }] }], {}, { warn: (line) => warnings.push(line) });
  assert.ok(!plans.some((plan) => plan.select_package === "2"), "the bump ref is never strict-selected as a tier");
  assert.match(warnings[0], /declares order bump package\(s\) 2 \(is_order_bump or is_upsell\)/);
});

test("--select-package naming a bump ref or a tier on a URL-less secondary checkout is refused by cause", () => {
  const { testOrderPlans, planId } = __qaBrowserTestHooks;
  const base = "https://campaign.example/";
  const route = (name) => new URL(name, base).toString();
  const primary = {
    page_id: "checkout",
    page_type: "checkout",
    url: route("checkout/"),
    packages: [{ ref_id: "1", qty: 1 }, { ref_id: "1", qty: 2 }, { ref_id: "2", is_upsell: true }],
  };
  const secondary = { page_id: "checkout-b", page_type: "checkout", packages: [{ ref_id: "8" }] }; // no url
  const topo = [{ pages: [primary] }, { pages: [secondary] }];
  const quiet = { warn: () => {} };

  // the bump ref is the name the bump warning just printed: the refusal says
  // it is a bump, lists it beside the tiers, and points at --cart
  assert.throws(
    () => testOrderPlans("tiers", topo, { "select-package": "2" }, quiet),
    /--select-package 2: is not a selector tier the CampaignSpec declares \(declared tiers: 1, 1:2, 8; order bump ref\(s\) excluded from tiers: 2\)\. 2 is an order bump \(is_order_bump or is_upsell\), an add-on to a selected tier, not a tier; bump coverage comes from --cart\./,
  );
  // an unknown ref on a spec with bumps still lists the bumps, but is not called one
  let message = null;
  try { testOrderPlans("tiers", topo, { "select-package": "7" }, quiet); } catch (error) { message = error.message; }
  assert.match(message, /\(declared tiers: 1, 1:2, 8; order bump ref\(s\) excluded from tiers: 2\)\. Name declared tiers only/);
  assert.ok(!message.includes("is an order bump"));

  // a tier declared only on a secondary checkout with no URL passes the
  // declared check but cannot be driven: the refusal names the page and the
  // cause instead of the generic "nothing to iterate"
  const warnings = [];
  assert.throws(
    () => testOrderPlans("tiers", topo, { "select-package": "8" }, { warn: (line) => warnings.push(line) }),
    /--select-package 8: names a tier declared only on checkout page "checkout-b", which has no resolvable URL — nothing this run can drive\. Fix that page's URL\/base-url/,
  );
  assert.ok(warnings.some((line) => /checkout page "checkout-b" declares tier\(s\) 8 but has no resolvable URL/.test(line)));
  // ...while a list that also names a driveable tier runs that tier and warns about the other
  const mixed = testOrderPlans("tiers", topo, { "select-package": "1,8" }, quiet);
  assert.deepEqual(mixed.map((plan) => planId(plan)), ["checkout@tier:1"]);
});

test("a refused cap lists every planned path, not a truncated preview", () => {
  const { testOrderPlans, enforceTestOrderLimit, planId } = __qaBrowserTestHooks;
  const base = "https://campaign.example/";
  const route = (name) => new URL(name, base).toString();
  const topo = [{ pages: [
    { page_id: "checkout", page_type: "checkout", url: route("checkout/"), expected_next_url: route("upsell-1/"), packages: [{ ref_id: "1" }, { ref_id: "2" }, { ref_id: "3" }] },
    { page_id: "upsell-1", page_type: "upsell", url: route("upsell-1/"), expected_accept_url: route("upsell-2/"), expected_decline_url: route("upsell-2/") },
    { page_id: "upsell-2", page_type: "upsell", url: route("upsell-2/"), expected_accept_url: route("receipt/"), expected_decline_url: route("receipt/") },
    { page_id: "receipt", page_type: "thankyou", url: route("receipt/") },
  ] }];
  const plans = testOrderPlans("tiers:full", topo, {});
  assert.equal(plans.length, 15);
  let message = null;
  try {
    enforceTestOrderLimit(plans, { "test-order": "tiers:full", "max-test-orders": "6" });
  } catch (error) {
    message = error.message;
  }
  assert.ok(message, "the cap must refuse 15 plans at 6");
  assert.match(message, new RegExp(`Planned paths: ${plans.map((plan) => planId(plan)).join(", ").replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\.`));
  assert.ok(!message.includes("..."), "no plan is hidden behind an ellipsis");
  assert.ok(!message.includes(" more ("), "nothing is counted as unlisted when everything fits");

  // beyond the listing bound the remainder is counted, not silently cut, and
  // every unlisted plan is reachable by narrowing to its tier
  const wide = [{ pages: [
    { ...topo[0].pages[0], packages: Array.from({ length: 11 }, (_, index) => ({ ref_id: String(index + 1) })) },
    ...topo[0].pages.slice(1),
  ] }];
  const widePlans = testOrderPlans("tiers:common", wide, {});
  assert.equal(widePlans.length, 44);
  let wideMessage = null;
  try {
    enforceTestOrderLimit(widePlans, { "test-order": "tiers:common", "max-test-orders": "6" });
  } catch (error) {
    wideMessage = error.message;
  }
  const wideIds = widePlans.map((plan) => planId(plan));
  assert.ok(wideMessage.includes(`Planned paths: ${wideIds.slice(0, 40).join(", ")}, and 4 more (first 40 of 44 listed; narrow with --select-package <ref[:qty]> to list one tier's paths).`), wideMessage);
  assert.match(wideMessage, /rerun with --max-test-orders 44 for this exhaustive proof/);
  for (const id of wideIds.slice(40)) assert.ok(!wideMessage.includes(`${id},`) && !wideMessage.includes(`${id}.`), `${id} is counted, not listed`);
  assert.deepEqual(testOrderPlans("tiers:common", wide, { "select-package": "11" }).map((plan) => planId(plan)), wideIds.slice(40));
});

test("multi-funnel specs plan every funnel's checkout declarations, each against its own checkout page", () => {
  const { testOrderPlans, planId } = __qaBrowserTestHooks;
  const checkoutA = { page_type: "checkout", page_id: "checkout-a", url: "https://x.test/a/checkout/", packages: [{ ref_id: "1" }] };
  const checkoutB = {
    page_type: "checkout",
    page_id: "checkout-b",
    url: "https://x.test/b/checkout/",
    packages: [{ ref_id: "1" }, { ref_id: "8" }],
    promo_code_input: { enabled: true, offer_code: "OTHER10" },
  };
  const topo = [
    { pages: [checkoutA] },
    { pages: [checkoutB, { page_type: "upsell" }] },
  ];

  const warnings = [];
  const plans = testOrderPlans("tiers", topo, {}, { warn: (line) => warnings.push(line) });
  // primary-checkout plans keep bare ids; funnel B's plans are qualified by
  // page id, so ref "1" declared on BOTH checkouts cannot collide
  assert.deepEqual(plans.map((plan) => planId(plan)), [
    "checkout@tier:1",
    "checkout@tier:1#checkout-b",
    "checkout@tier:8#checkout-b",
    "checkout@coupon:OTHER10#checkout-b",
  ]);
  // each plan names the checkout page that declares it — the runner drives that page
  assert.equal(plans[0].checkout_page, checkoutA);
  assert.equal(plans[1].checkout_page, checkoutB);
  assert.equal(plans[3].source.checkout_page_id, "checkout-b");
  assert.equal(warnings.length, 0);
});

test("tiers:common crosses each funnel's tiers with that funnel's own reachable graph", () => {
  const { testOrderPlans, planId } = __qaBrowserTestHooks;
  const topo = [
    // funnel A: no upsells → checkout baseline only
    { funnel_id: "a", pages: [{ page_type: "checkout", page_id: "checkout-a", url: "https://x.test/a/", packages: [{ ref_id: "1" }] }] },
    // funnel B: one upsell → checkout + accept + decline
    { funnel_id: "b", pages: [
      {
        page_type: "checkout",
        page_id: "checkout-b",
        url: "https://x.test/b/",
        expected_next_url: "https://x.test/b/upsell/",
        packages: [{ ref_id: "8" }],
      },
      {
        page_type: "upsell",
        page_id: "upsell-b",
        url: "https://x.test/b/upsell/",
        expected_accept_url: "https://x.test/b/receipt/",
        expected_decline_url: "https://x.test/b/receipt/",
      },
      { page_type: "thankyou", page_id: "receipt-b", url: "https://x.test/b/receipt/" },
    ] },
  ];

  assert.deepEqual(testOrderPlans("tiers:common", topo, {}).map((plan) => planId(plan)), [
    "checkout@tier:1",
    "checkout@tier:8#checkout-b",
    "accept@tier:8#checkout-b",
    "decline@tier:8#checkout-b",
  ]);
});

test("tiers:full walks each tier's own funnel graph without over-running shortcut branches", () => {
  const { testOrderPlans, planId } = __qaBrowserTestHooks;
  const base = "https://campaign.example/";
  const route = (name) => new URL(name, base).toString();
  const checkout = { page_id: "checkout", page_type: "checkout", url: route("checkout/"), expected_next_url: route("upsell/"), packages: [{ ref_id: "1" }] };
  const topology = [{ funnel_id: "shortcut-tier", pages: [
    checkout,
    { page_id: "upsell", page_type: "upsell", url: route("upsell/"), expected_accept_url: route("receipt/"), expected_decline_url: route("downsell/") },
    { page_id: "downsell", page_type: "downsell", url: route("downsell/"), expected_accept_url: route("receipt/"), expected_decline_url: route("receipt/") },
    { page_id: "receipt", page_type: "thankyou", url: route("receipt/") },
  ] }];

  assert.deepEqual(testOrderPlans("tiers:full", topology, {}).map((plan) => planId(plan)), [
    "checkout@tier:1",
    "decline-decline@tier:1",
    "decline-accept@tier:1",
    "accept@tier:1",
  ]);
});

test("a non-primary checkout with declarations but no URL cannot be driven — warned, never silently dropped", () => {
  const { testOrderPlans, planId } = __qaBrowserTestHooks;
  const topo = [
    { pages: [{ page_type: "checkout", page_id: "checkout-a", url: "https://x.test/a/", packages: [{ ref_id: "1" }] }] },
    { pages: [{ page_type: "checkout", page_id: "checkout-b", packages: [{ ref_id: "8" }], promo_code_input: { enabled: true, offer_code: "OTHER10" } }] },
  ];

  const warnings = [];
  const plans = testOrderPlans("tiers", topo, {}, { warn: (line) => warnings.push(line) });
  assert.deepEqual(plans.map((plan) => planId(plan)), ["checkout@tier:1"]);
  assert.equal(warnings.length, 1);
  assert.match(warnings[0], /checkout-b/);
  assert.match(warnings[0], /tier\(s\) 8/);
  assert.match(warnings[0], /coupon\(s\) OTHER10/);
  assert.match(warnings[0], /no resolvable URL/);
});

test("the flood guard counts expanded tier plans and previews plan ids", () => {
  const { testOrderPlans, enforceTestOrderLimit } = __qaBrowserTestHooks;
  const base = "https://campaign.example/";
  const route = (name) => new URL(name, base).toString();
  const topo = [{ pages: [
    { page_id: "checkout", page_type: "checkout", url: route("checkout/"), expected_next_url: route("upsell-1/"), packages: [{ ref_id: "1" }, { ref_id: "2" }, { ref_id: "3" }] },
    { page_id: "upsell-1", page_type: "upsell", url: route("upsell-1/"), expected_accept_url: route("upsell-2/"), expected_decline_url: route("upsell-2/") },
    { page_id: "upsell-2", page_type: "upsell", url: route("upsell-2/"), expected_accept_url: route("receipt/"), expected_decline_url: route("receipt/") },
    { page_id: "receipt", page_type: "thankyou", url: route("receipt/") },
  ] }];

  const plans = testOrderPlans("tiers:full", topo, {});
  assert.equal(plans.length, 15); // 3 tiers × (checkout + 4 permutations)
  assert.throws(
    () => enforceTestOrderLimit(plans, { "test-order": "tiers:full", "max-test-orders": "6" }),
    /expands to 15 typed-card order\(s\).*checkout@tier:1/s,
  );
  // raising the cap clears the guard — it is a flood guard, not a permission gate
  enforceTestOrderLimit(plans, { "test-order": "tiers:full", "max-test-orders": "15" });
});

test("a depth-three full matrix keeps the default cap and names the exact explicit raise", () => {
  const { testOrderPlans, enforceTestOrderLimit } = __qaBrowserTestHooks;
  const base = "https://campaign.example/";
  const route = (name) => new URL(name, base).toString();
  const topology = [{ funnel_id: "depth-three", pages: [
    { page_id: "checkout", page_type: "checkout", url: route("checkout/"), expected_next_url: route("upsell-1/") },
    { page_id: "upsell-1", page_type: "upsell", url: route("upsell-1/"), expected_accept_url: route("upsell-2/"), expected_decline_url: route("upsell-2/") },
    { page_id: "upsell-2", page_type: "upsell", url: route("upsell-2/"), expected_accept_url: route("upsell-3/"), expected_decline_url: route("upsell-3/") },
    { page_id: "upsell-3", page_type: "upsell", url: route("upsell-3/"), expected_accept_url: route("receipt/"), expected_decline_url: route("receipt/") },
    { page_id: "receipt", page_type: "thankyou", url: route("receipt/") },
  ] }];
  const plans = testOrderPlans("full", topology, {});

  assert.equal(plans.length, 9);
  assert.throws(
    () => enforceTestOrderLimit(plans, { "test-order": "full" }),
    /--max-test-orders 9/,
  );
  enforceTestOrderLimit(plans, { "test-order": "full", "max-test-orders": "9" });
});

test("argsForPlan overrides the run-global selection/coupon flags with the plan's per-order values", () => {
  const { argsForPlan } = __qaBrowserTestHooks;
  const args = { "base-url": "https://x.test/", "select-package": "global", "apply-coupon": "GLOBAL" };
  assert.deepEqual(
    argsForPlan(args, { path: "checkout", select_package: "2", apply_coupon: null }),
    { "base-url": "https://x.test/", "select-package": "2" },
  );
  assert.deepEqual(
    argsForPlan(args, { path: "checkout", select_package: null, apply_coupon: "EXIT10" }),
    { "base-url": "https://x.test/", "apply-coupon": "EXIT10" },
  );
});

test("commerce structure assertion soft-fails when a required family shell selector is missing", () => {
  const { commerceStructureAssertionFromEvidence } = __qaBrowserTestHooks;
  const page = { page_id: "checkout", page_type: "checkout", url: "https://example.test/checkout/" };
  const result = commerceStructureAssertionFromEvidence(page, {
    template_family: "olympus",
    contract_status: "loaded",
    checks: [
      { name: "Olympus checkout wrapper", status: "fail", selectors: [".checkout-wrapper"], count: 0, visible_count: 0 },
      { name: "rendered order summary", status: "pass", selectors: ["[data-next-cart-summary]"], count: 1, visible_count: 1 },
    ],
  });

  assert.equal(result.id, "browser-commerce-structure:checkout");
  assert.equal(result.status, "fail");
  assert.equal(result.severity, "warn");
  assert.match(result.actual, /missing Olympus checkout wrapper/);
});

test("commerce structure assertion passes when contract checks pass", () => {
  const { commerceStructureAssertionFromEvidence } = __qaBrowserTestHooks;
  const page = { page_id: "checkout", page_type: "checkout" };
  const result = commerceStructureAssertionFromEvidence(page, {
    template_family: "olympus",
    contract_status: "loaded",
    checks: [
      { name: "Olympus checkout wrapper", status: "pass", selectors: [".checkout-wrapper"], count: 1, visible_count: 1 },
      { name: "rendered order summary", status: "pass", selectors: ["[data-next-cart-summary]"], count: 1, visible_count: 1 },
    ],
  });

  assert.equal(result.status, "pass");
  assert.equal(result.severity, undefined);
});

function checkoutStructureWithAddressSelectors(addressSelectors, wiringSelectors = ['[data-next-checkout="form"]', "[os-checkout-payment]", "[data-next-cart-summary]"]) {
  const catalog = JSON.parse(readFileSync(new URL("../contracts/commerce-surface-catalog.json", import.meta.url), "utf8"));
  const contract = catalog.families["shop-single-step"].agentContract.qaStructure.checkout;
  // Synthetic rendered selector evidence: layout, form, payment and summary
  // are present in both checkouts; only the address markup differs.
  const present = new Set([
    ".checkout__layout", ".checkout__column--left", ".checkout__column--right",
    ...wiringSelectors,
    ...addressSelectors,
  ]);
  // A rule with several selectors passes when any one of them is rendered,
  // as the browser evaluator does.
  const checks = ["requiredSelectors", "requiredVisibleSelectors", "requiredNonEmptySelectors"].flatMap((key) => (contract[key] || []).map((rule) => {
    const selectors = rule.selectors || [rule.selector];
    const found = selectors.some((selector) => present.has(selector));
    return { name: rule.name, selectors, status: found ? "pass" : "fail", count: found ? 1 : 0, visible_count: found ? 1 : 0 };
  }));
  return __qaBrowserTestHooks.commerceStructureAssertionFromEvidence({ page_id: "checkout", page_type: "checkout" }, {
    checks,
    behaviour: { status: "pass" },
  });
}

test("checkout structure accepts the SDK shipping address without shipping row markers", () => {
  const row = checkoutStructureWithAddressSelectors(['[data-next-address="shipping"]']);
  assert.equal(row.status, "pass", row.actual);
  assert.equal(row.actual, "8/8 structure check(s) passed");
});

test("checkout structure accepts address fields bound one by one, without the SDK shipping address block", () => {
  // A design-built or hand-built checkout: no address block, the address
  // inputs carry the SDK field binding themselves (0.4 and 0.5 spellings).
  for (const selector of ['[data-next-checkout-field="address1"]', '[data-next-checkout-field="line1"]', '[data-next-field="line1"]']) {
    const row = checkoutStructureWithAddressSelectors([selector]);
    assert.equal(row.status, "pass", `${selector}: ${row.actual}`);
    assert.equal(row.actual, "8/8 structure check(s) passed");
  }
});

test("checkout structure passes a checkout written only in SDK 0.5 markup", () => {
  // Bare data-next-checkout form, a plain submit button inside it, a
  // cart.lines summary and data-next-field address inputs: no 0.4 marker.
  const row = checkoutStructureWithAddressSelectors(
    ['[data-next-field="line1"]'],
    ['form[data-next-checkout=""]', '[data-next-checkout] button[type="submit"]', '[data-next-each="cart.lines"]'],
  );
  assert.equal(row.status, "pass", row.actual);
  assert.equal(row.actual, "8/8 structure check(s) passed");
});

test("checkout structure rejects name and phone row markers with neither the SDK address block nor a bound address field", () => {
  const row = checkoutStructureWithAddressSelectors(['[data-next-component="shipping-field-row"]']);
  assert.equal(row.status, "fail", row.actual);
  const missing = row.evidence.checks.filter((check) => check.status === "fail");
  assert.equal(missing.length, 1);
  assert.deepEqual(missing[0].selectors, [
    '[data-next-address="shipping"]',
    '[data-next-checkout-field="address1"]',
    '[data-next-checkout-field="line1"]',
    '[data-next-field="line1"]',
  ]);
  assert.equal(missing[0].kind, "sdk_wiring");
  assert.equal(row.actual, "7/8 structure check(s) passed; missing shipping address block or bound address field");
});

test("the address rule lists the selectors the form fill uses for address1", async () => {
  const { checkoutFieldSelectors } = await import("./campaign-cart-05.mjs");
  const catalog = JSON.parse(readFileSync(new URL("../contracts/commerce-surface-catalog.json", import.meta.url), "utf8"));
  // Listed under requiredSelectors: existence, not visibility, because a
  // progressive-reveal checkout hides its address inputs until a country is chosen.
  const rule = catalog.families["shop-single-step"].agentContract.qaStructure.checkout.requiredSelectors
    .find((entry) => entry.name === "shipping address block or bound address field");
  assert.deepEqual(rule.selectors, ['[data-next-address="shipping"]', ...checkoutFieldSelectors("address1")]);
});

const DESIGN_OWNED_SHELL_MISSES = [
  { name: "Olympus checkout wrapper", status: "fail", selectors: [".checkout-wrapper"], count: 0, visible_count: 0 },
  { name: "left checkout column", status: "fail", selectors: [".checkout-layout__left"], count: 0, visible_count: 0 },
  { name: "shipping field row component", status: "fail", selectors: ['[data-next-component="shipping-field-row"]'], count: 0, visible_count: 0 },
  { name: "checkout form", status: "pass", selectors: ['[data-next-checkout="form"]'], count: 1, visible_count: 1 },
  { name: "rendered order summary", status: "pass", selectors: ["[data-next-cart-summary]"], count: 1, visible_count: 1 },
];

test("commerce structure assertion warns for missing family shell only when the behaviour probe passed", () => {
  const { commerceStructureAssertionFromEvidence } = __qaBrowserTestHooks;
  const page = { page_id: "checkout", page_type: "checkout" };
  const evidence = { template_family: "olympus", contract_status: "loaded", checks: DESIGN_OWNED_SHELL_MISSES };

  const works = commerceStructureAssertionFromEvidence(page, { ...evidence, behaviour: { status: "pass" } });
  assert.equal(works.status, "warn");
  assert.equal(works.severity, "warn");
  assert.deepEqual(works.evidence.checks.map((check) => check.kind), ["family_shell", "family_shell", "family_shell", "sdk_wiring", "sdk_wiring"]);

  // Never downgraded without evaluating behaviour: absent or failing evidence
  // (including a probe that found no checkout form) keeps the failure.
  assert.equal(commerceStructureAssertionFromEvidence(page, evidence).status, "fail");
  const noForm = { status: "fail", checkout_form: { count: 0, status: "fail" }, fields_bound: { status: "fail" } };
  assert.equal(commerceStructureAssertionFromEvidence(page, { ...evidence, behaviour: noForm }).status, "fail");

  // An SDK wiring miss alongside the shell misses is never relaxed.
  const withSubmitMissing = [...DESIGN_OWNED_SHELL_MISSES, { name: "checkout payment submit", status: "fail", selectors: ["[os-checkout-payment]"], count: 0, visible_count: 0 }];
  const broken = commerceStructureAssertionFromEvidence(page, { ...evidence, checks: withSubmitMissing, behaviour: { status: "pass" } });
  assert.equal(broken.status, "fail");
  assert.equal(broken.severity, "warn");
});

test("a missing family shell is information only on a design-copied checkout (F-252)", () => {
  const { commerceStructureAssertionFromEvidence } = __qaBrowserTestHooks;
  const page = { page_id: "checkout", page_type: "checkout" };
  const evidence = { template_family: "olympus", contract_status: "loaded", checks: DESIGN_OWNED_SHELL_MISSES, behaviour: { status: "pass" } };
  const row = (overrides = {}) => commerceStructureAssertionFromEvidence(page, { ...evidence, ...overrides }, { designCopied: true });
  const information = /; information only on a design-copied checkout: no Olympus checkout wrapper, left checkout column, shipping field row component$/;

  const works = row();
  assert.deepEqual([works.status, works.severity], ["pass", "info"]);
  assert.match(works.actual, information);
  assert.deepEqual(works.evidence.checks.map((check) => check.kind), ["family_shell", "family_shell", "family_shell", "sdk_wiring", "sdk_wiring"]);

  // Everything else still decides the row, and the row names it.
  const submitMiss = { name: "checkout payment submit", status: "fail", selectors: ["[os-checkout-payment]"], count: 0, visible_count: 0 };
  const fieldsPass = { required: ["email"], missing: [], status: "pass" };
  const totalPass = { count: 1, visible_count: 1, status: "pass" };
  for (const [overrides, reason] of [
    [{ checks: [...DESIGN_OWNED_SHELL_MISSES, submitMiss] }, /^missing SDK selector\(s\) checkout payment submit; /],
    [{ behaviour: { status: "fail", checkout_form: { count: 0, status: "fail" }, fields_bound: { missing: ["email"], status: "fail" }, total_visible: totalPass } }, /^no checkout form; /],
    [{ behaviour: { status: "fail", checkout_form: { count: 1, status: "pass" }, fields_bound: { missing: ["city", "postal"], status: "fail" }, total_visible: totalPass } }, /^unbound required field\(s\) city, postal; /],
    [{ behaviour: { status: "fail", checkout_form: { count: 1, status: "pass" }, fields_bound: fieldsPass, total_visible: { count: 1, visible_count: 0, status: "fail" } } }, /^no visible total; /],
    [{ behaviour: { status: "fail", error: "Execution context was destroyed" } }, /^checkout behaviour not read \(Execution context was destroyed\); /],
    [{ behaviour: undefined }, /^checkout behaviour not read; /],
  ]) {
    const broken = row(overrides);
    assert.deepEqual([broken.status, broken.severity], ["fail", "warn"], String(reason));
    assert.match(broken.actual, reason);
    assert.match(broken.actual, information);
  }

  // A page that carries the whole shell is judged as a starter page is.
  const wholeShell = DESIGN_OWNED_SHELL_MISSES.map((check) => ({ ...check, status: "pass", count: 1, visible_count: 1 }));
  assert.deepEqual(row({ checks: wholeShell }), commerceStructureAssertionFromEvidence(page, { ...evidence, checks: wholeShell }));
});

test("only the catalog's family shell selectors are relaxable; SDK wiring selectors never are", () => {
  const { commerceStructureAssertionFromEvidence } = __qaBrowserTestHooks;
  // One failing rule on a checkout whose behaviour probe passed: the row warns
  // only when that rule is family shell.
  const statusWhenOnlyMissing = (selectors) => commerceStructureAssertionFromEvidence({ page_id: "checkout", page_type: "checkout" }, {
    template_family: "olympus",
    contract_status: "loaded",
    checks: [{ name: "rule", status: "fail", selectors, count: 0, visible_count: 0 }],
    behaviour: { status: "pass" },
  }).status;
  const catalog = JSON.parse(readFileSync(new URL("../contracts/commerce-surface-catalog.json", import.meta.url), "utf8"));
  const shell = [
    ".checkout-wrapper",
    ".checkout-layout__left",
    ".checkout-layout__right",
    ".checkout__layout",
    ".checkout__column--left",
    ".checkout__column--right",
  ];
  const wiring = [
    '[data-next-checkout="form"]',
    'form[data-next-checkout=""]',
    '[data-next-address="shipping"]',
    '[data-next-checkout-field="address1"]',
    '[data-next-checkout-field="line1"]',
    '[data-next-field="line1"]',
    "[os-checkout-payment]",
    '[data-next-checkout] button[type="submit"]',
    "[data-next-cart-summary]",
    '[data-next-each="cart.lines"]',
    "[data-next-bundle-slots-for]",
  ];
  const seen = new Set();
  for (const family of Object.values(catalog.families || {})) {
    for (const contract of Object.values(family?.agentContract?.qaStructure || {})) {
      for (const key of ["requiredSelectors", "requiredVisibleSelectors", "requiredNonEmptySelectors"]) {
        for (const rule of contract[key] || []) {
          const selectors = rule.selectors || [rule.selector];
          selectors.forEach((selector) => seen.add(selector));
          const expected = selectors.every((selector) => shell.includes(selector)) ? "warn" : "fail";
          assert.equal(statusWhenOnlyMissing(selectors), expected, `${rule.name}: ${selectors.join(", ")}`);
        }
      }
    }
  }
  assert.deepEqual([...seen].sort(), [...shell, ...wiring].sort(), "every catalog structure selector is classified here");
  assert.equal(statusWhenOnlyMissing(['[data-next-component="location"]']), "fail");
  // A class the list does not name is SDK wiring, even one bare class: a
  // catalog recorded in the packet cannot relax the hosted payment fields.
  assert.equal(statusWhenOnlyMissing([".input-flds"]), "fail");
  assert.equal(statusWhenOnlyMissing([".spreedly-field"]), "fail");
  assert.equal(statusWhenOnlyMissing([".checkout-wrapper", ".input-flds"]), "fail");
  assert.equal(statusWhenOnlyMissing([".checkout-wrapper", "[data-next-cart-summary]"]), "fail");
  assert.equal(statusWhenOnlyMissing([]), "fail");
});

test("commerce structure assertion asks for manual review when contract has no selectors", () => {
  const { commerceStructureAssertionFromEvidence } = __qaBrowserTestHooks;
  const result = commerceStructureAssertionFromEvidence({ page_id: "checkout" }, {
    template_family: "demeter",
    contract_status: "missing_family_qa_structure",
    checks: [],
  });

  assert.equal(result.status, "manual_review");
  assert.equal(result.severity, "warn");
});

test("primary CTA assertion soft-fails unreadable route-driving controls", () => {
  const { primaryCtaAssertionFromEvidence } = __qaBrowserTestHooks;
  const page = { page_id: "presell", page_type: "presell", url: "https://example.test/presell/" };
  const result = primaryCtaAssertionFromEvidence(page, {
    ok: false,
    reason: "low_contrast",
    expected_url: "https://example.test/checkout/",
    primary: {
      selector: "a.cta",
      text: "Continue",
      href: "https://example.test/checkout/",
      route_matches: true,
      width: 160,
      height: 48,
      foreground: "#ffffff",
      background: "#ffffff",
      contrast_ratio: 1,
      readable: false,
      size_ok: true,
    },
    candidates: [],
  });

  assert.equal(result.id, "browser-primary-cta:presell");
  assert.equal(result.status, "fail");
  assert.equal(result.severity, "warn");
  assert.match(result.actual, /low_contrast/);
});

test("primary CTA low_contrast names the measured CTA below its requirement, not a first-listed gradient CTA that is only reviewed", () => {
  const { primaryCtaAssertionFromEvidence } = __qaBrowserTestHooks;
  const row = (selector, text, element) => ({ selector, text, href: "https://example.test/receipt/", route_matches: true, width: 680, height: 48, size_ok: true, disabled: false, text_rendered: true, control_loading: false, elements: [element] });
  const gradient = row("button.accept", "Yes, add to my order", { selector_path: "button:nth-of-type(1)", contrast_ratio_exact: 1, required_ratio: 4.5, size_class: "normal", review_reason: "background_gradient" });
  const decline = row("button.decline", "No thanks", { selector_path: "button:nth-of-type(2)", contrast_ratio_exact: 3.5448862152994005, required_ratio: 4.5, size_class: "normal", review_reason: null });
  const result = primaryCtaAssertionFromEvidence({ page_id: "upsell", page_type: "upsell" }, {
    ok: false, reason: "low_contrast", expected_url: "https://example.test/receipt/", primary: gradient, candidates: [gradient, decline], ignored_attributes: [],
  });
  assert.equal(result.status, "fail");
  assert.equal(result.actual, 'low_contrast ("No thanks" button.decline: 3.54:1, needs 4.5:1)');
});

test("primary CTA assertion passes readable route-driving controls", () => {
  const { primaryCtaAssertionFromEvidence } = __qaBrowserTestHooks;
  const result = primaryCtaAssertionFromEvidence({ page_id: "landing", page_type: "landing" }, {
    ok: true,
    reason: "ok",
    expected_url: "https://example.test/checkout/",
    primary: {
      selector: "a.cta",
      text: "Shop now",
      href: "https://example.test/checkout/",
      route_matches: true,
      width: 180,
      height: 52,
      foreground: "#ffffff",
      background: "#113322",
      contrast_ratio: 12,
      readable: true,
      size_ok: true,
    },
    candidates: [],
  });

  assert.equal(result.status, "pass");
  assert.equal(result.severity, undefined);
});

test("promoted template families declare checkout commerce structure contracts", () => {
  const catalog = JSON.parse(readFileSync(new URL("../contracts/commerce-surface-catalog.json", import.meta.url), "utf8"));
  const promotedFamilies = [
    "apollo",
    "apollo-mv-single-step",
    "olympus",
    "demeter",
    "shop-single-step",
    "olympus-mv-single-step",
    "olympus-mv-two-step",
    "shop-three-step",
  ];

  for (const family of promotedFamilies) {
    const contract = catalog.families?.[family]?.agentContract?.qaStructure?.checkout;
    assert.ok(contract, `${family} should declare checkout qaStructure`);
    assert.ok(contract.requiredVisibleSelectors?.length > 0, `${family} should have visible structure selectors`);
  }
});

test("strict package selection resolves the rendered card by requested purchase quantity", () => {
  const { packageCardClickSelector, resolvePackageCardCandidate } = __qaBrowserTestHooks;
  const cards = [
    {
      bundle_id: "bundle-1x",
      package_id: "1",
      items: [{ package_id: "1", quantity: 1 }],
      click_selector: '[data-next-bundle-id="bundle-1x"]',
    },
    {
      bundle_id: "bundle-2x",
      package_id: "1",
      items: [{ package_id: "1", quantity: 2 }],
      click_selector: '[data-next-bundle-id="bundle-2x"]',
    },
  ];

  assert.equal(
    resolvePackageCardCandidate(cards, { packageId: "1", quantity: 2, quantityExplicit: true }).bundle_id,
    "bundle-2x",
  );
  assert.throws(
    () => resolvePackageCardCandidate(cards.slice(0, 1), { packageId: "1", quantity: 2, quantityExplicit: true }),
    /quantity 2/,
  );
  assert.throws(
    () => resolvePackageCardCandidate([...cards, { ...cards[1], bundle_id: "also-2x" }], { packageId: "1", quantity: 2, quantityExplicit: true }),
    /ambiguous/,
  );
  assert.throws(
    () => resolvePackageCardCandidate(cards, { packageId: "missing", quantity: 1, quantityExplicit: false }),
    /no rendered card/,
  );

  // An explicit bundle id remains authoritative for legacy per-tier cards.
  assert.equal(
    resolvePackageCardCandidate(cards, { packageId: "bundle-2x", quantity: 1, quantityExplicit: false }).bundle_id,
    "bundle-2x",
  );
  assert.throws(
    () => resolvePackageCardCandidate([...cards, { ...cards[1] }], { packageId: "bundle-2x", quantity: 1, quantityExplicit: false }),
    /bundle identity is ambiguous/,
  );

  const legacy = [{ bundle_id: null, package_id: "legacy", items: null }];
  assert.equal(
    resolvePackageCardCandidate(legacy, { packageId: "legacy", quantity: 1, quantityExplicit: false }).package_id,
    "legacy",
  );
  assert.throws(
    () => resolvePackageCardCandidate(legacy, { packageId: "legacy", quantity: 2, quantityExplicit: true }),
    /quantity 2/,
  );

  assert.equal(packageCardClickSelector(cards[1]), '[data-next-bundle-id="bundle-2x"]');
  assert.equal(packageCardClickSelector(legacy[0]), '[data-next-selector-card][data-next-package-id="legacy"], [data-next-package-id="legacy"]');
  // Refs are CSS-escaped so a hostile/odd ref cannot break out of the selector
  // (this composer also serves best-effort --cart selection).
  assert.ok(packageCardClickSelector({ package_id: 'a"b' }).includes('a\\"b'));
  assert.throws(() => packageCardClickSelector({ bundle_id: null, package_id: null, items: null }), /no package or bundle identity/);
});

test("a card matches <pkg>:<qty> by any one of its declared items, preferring a card that declares it alone", () => {
  const { resolvePackageCardCandidate } = __qaBrowserTestHooks;
  const kit = { bundle_id: "bundle-kit", package_id: "1", items: [{ package_id: "1", quantity: 2 }, { package_id: "4", quantity: 1 }] };
  const twoUnit = { bundle_id: "bundle-2x", package_id: "1", items: [{ package_id: "1", quantity: 2 }] };

  assert.equal(resolvePackageCardCandidate([kit], { packageId: "4", quantity: 1, quantityExplicit: true }).bundle_id, "bundle-kit");
  assert.equal(resolvePackageCardCandidate([kit], { packageId: "1", quantity: 2, quantityExplicit: true }).bundle_id, "bundle-kit");
  assert.equal(resolvePackageCardCandidate([kit, twoUnit], { packageId: "1", quantity: 2, quantityExplicit: true }).bundle_id, "bundle-2x");
  assert.throws(
    () => resolvePackageCardCandidate([kit], { packageId: "4", quantity: 2, quantityExplicit: true }),
    /quantity 2/,
  );
});

test("strict package selection reads bundle composition from rendered card markup", async () => {
  const { renderedPackageCardCandidates } = __qaBrowserTestHooks;
  const node = (attrs, children = {}) => ({
    closest(selector) { return selector.includes("data-next-upsell") ? null : this.card || this; },
    hasAttribute(name) { return Object.hasOwn(attrs, name); },
    getAttribute(name) { return attrs[name] ?? null; },
    querySelector(selector) { return children[selector] || null; },
  });
  const nestedPackage = node({ "data-next-package-id": "1" });
  const nestedBundle = node({ "data-next-bundle-id": "bundle-2x" });
  const bundleCard = node({
    "data-next-bundle-items": '[{"packageId":1,"quantity":2}]',
    "data-next-quantity": "5",
    "data-next-max-quantity": "3",
  }, {
    "[data-next-package-id]": nestedPackage,
    "[data-next-bundle-id]": nestedBundle,
  });
  nestedPackage.card = bundleCard;
  nestedBundle.card = bundleCard;
  const packageCard = node({ "data-next-package-id": "2", "data-next-quantity": "3" });
  const invalidCard = node({ "data-next-package-id": "3", "data-next-bundle-items": "not-json" });
  const page = {
    locator: () => ({ evaluateAll: async (collect) => collect([bundleCard, nestedPackage, nestedBundle, packageCard, invalidCard]) }),
  };

  assert.deepEqual(await renderedPackageCardCandidates(page), [
    { bundle_id: "bundle-2x", package_id: "1", items: [{ package_id: "1", quantity: 6 }] },
    { bundle_id: null, package_id: "2", items: [{ package_id: "2", quantity: 3 }] },
    { bundle_id: null, package_id: "3", items: null },
  ]);
  assert.deepEqual(await renderedPackageCardCandidates({ locator: () => ({ evaluateAll: async () => { throw new Error("unreadable"); } }) }), []);
});

test("a card whose visibility cannot be read is not pressed by force", async () => {
  const { selectPackageCard } = __qaBrowserTestHooks;
  const clicks = [];
  const card = {
    click: async (options) => { clicks.push(options); throw new Error("click timed out"); },
    evaluate: async () => { throw new Error("no such element"); },
  };
  const cards = [{ bundle_id: "one", package_id: "1", items: [{ package_id: "1", quantity: 1 }] }];
  const page = { locator: () => ({ evaluateAll: async () => cards, first: () => card }) };
  await assert.rejects(selectPackageCard(page, { packageId: "1", quantity: 1 }), /click timed out/);
  assert.deepEqual(clicks.map((options) => options.force), [undefined]);
});

test("strict package selection clicks the quantity-matched bundle before checkout can submit", async () => {
  const { PACKAGE_CARD_QUERY, selectPackageCard } = __qaBrowserTestHooks;
  const cards = [
    { bundle_id: "bundle-1x", package_id: "1", items: [{ package_id: "1", quantity: 1 }] },
    { bundle_id: "bundle-2x", package_id: "1", items: [{ package_id: "1", quantity: 2 }] },
  ];
  const clicks = [];
  let selectionState = "selected";
  let renderedCards = cards;
  const candidateSelector = PACKAGE_CARD_QUERY;
  const page = {
    waitForTimeout: async () => {},
    locator(selector) {
      if (selector === candidateSelector) return { evaluateAll: async () => typeof renderedCards === "function" ? renderedCards() : renderedCards };
      return {
        first: () => ({
          scrollIntoViewIfNeeded: async () => {},
          click: async () => { clicks.push(selector); },
          evaluate: async () => selectionState,
        }),
      };
    },
  };

  const detail = await selectPackageCard(page, { packageId: "1", quantity: 2, quantityExplicit: true });
  assert.deepEqual(clicks, ['[data-next-bundle-id="bundle-2x"]']);
  assert.match(detail, /1:2/);

  selectionState = "unknown";
  await assert.rejects(
    selectPackageCard(page, { packageId: "1", quantity: 2, quantityExplicit: true }),
    /cannot verify.*selected state/,
  );
  selectionState = "selected";

  selectionState = "unselected";
  await assert.rejects(
    selectPackageCard(page, { packageId: "1", quantity: 2, quantityExplicit: true }),
    /did not enter a selected state/,
  );
  selectionState = "selected";

  let candidateReads = 0;
  const driftedComposition = cards.map((card) => card.bundle_id === "bundle-2x"
    ? { ...card, items: [{ package_id: "1", quantity: 1 }] }
    : card);
  renderedCards = () => candidateReads++ === 0 ? cards : driftedComposition;
  await assert.rejects(
    selectPackageCard(page, { packageId: "1", quantity: 2, quantityExplicit: true }),
    /quantity 2/,
  );

  candidateReads = 0;
  const replacedCards = cards.map((card) => card.bundle_id === "bundle-2x" ? { ...card, bundle_id: "replacement-2x" } : card);
  renderedCards = () => candidateReads++ === 0 ? cards : replacedCards;
  await assert.rejects(
    selectPackageCard(page, { packageId: "1", quantity: 2, quantityExplicit: true }),
    /rendered selection changed/,
  );
  renderedCards = cards;

  candidateReads = 0;
  const driftedBundle = cards.map((card) => card.bundle_id === "bundle-2x"
    ? { ...card, items: [{ package_id: "1", quantity: 1 }] }
    : card);
  renderedCards = () => candidateReads++ === 0 ? cards : driftedBundle;
  await assert.rejects(
    selectPackageCard(page, { packageId: "bundle-2x", quantity: 1, quantityExplicit: false }),
    /composition changed/,
  );
  renderedCards = cards;

  await assert.rejects(
    selectPackageCard(page, { packageId: "1", quantity: 3, quantityExplicit: true }),
    /quantity 3/,
  );
  assert.equal(clicks.length, 6, "wrong quantity must fail before any additional click or order submission");
});

test("order creation proof: read-back is authoritative when the live create request was missed", () => {
  const { assessOrderCreation } = __qaBrowserTestHooks;
  const body = { ref_id: "01ORDER", lines: [] };

  // Observed 2xx create → ok, no observation note.
  assert.deepEqual(
    assessOrderCreation({ orderCreate: { status: 201, body }, orderRead: null, upsellOrderResponse: null, refId: "01ORDER" }),
    { ok: true, observation: null },
  );
  // Observed create that failed stays a real failure, even with a read-back.
  assert.equal(
    assessOrderCreation({ orderCreate: { status: 422, body: {} }, orderRead: { status: 200, body }, upsellOrderResponse: null, refId: "01ORDER" }).ok,
    false,
  );
  // Missed create + persisted order returned for the ref → ok with observation.
  const readBack = assessOrderCreation({ orderCreate: null, orderRead: { status: 200, body }, upsellOrderResponse: null, refId: "01ORDER" });
  assert.equal(readBack.ok, true);
  assert.match(readBack.observation, /order read-back/);
  // Upsell mutation response also counts as read-back proof.
  assert.equal(
    assessOrderCreation({ orderCreate: null, orderRead: null, upsellOrderResponse: { status: 200, body }, refId: "01ORDER" }).ok,
    true,
  );
  // No ref_id or no evidence at all → not created.
  assert.equal(assessOrderCreation({ orderCreate: null, orderRead: null, upsellOrderResponse: null, refId: null }).ok, false);
  assert.equal(assessOrderCreation({ orderCreate: null, orderRead: null, upsellOrderResponse: null, refId: "01ORDER" }).ok, false);
});

test("coupon proof: persisted voucher code match is authoritative, discount total is weak fallback", () => {
  const { assessCouponApplication, extractOrderVouchers, orderDiscountTotal } = __qaBrowserTestHooks;

  const vouchers = extractOrderVouchers({ vouchers: [{ code: "SAVE10", name: "Save 10", amount: "5.00" }] });
  assert.deepEqual(vouchers, [{ code: "SAVE10", name: "Save 10", amount: "5.00" }]);

  const matched = assessCouponApplication("save10", { vouchers, totalDiscount: 5 });
  assert.equal(matched.ok, true);
  assert.equal(matched.basis, "persisted_voucher_code");

  // Wrong code present in the order → fail, even with a discount total.
  const wrong = assessCouponApplication("EXIT5", { vouchers, totalDiscount: 5 });
  assert.equal(wrong.ok, false);
  assert.match(wrong.reason, /do not include EXIT5/);

  // No voucher surface at all but a positive discount → weak-evidence pass.
  const weak = assessCouponApplication("SAVE10", { vouchers: [], totalDiscount: orderDiscountTotal({ total_discounts: "4.50" }) });
  assert.equal(weak.ok, true);
  assert.equal(weak.basis, "discount_total");

  // Nothing persisted → fail.
  const missing = assessCouponApplication("SAVE10", { vouchers: [], totalDiscount: null });
  assert.equal(missing.ok, false);
  assert.equal(missing.basis, "missing");
});

test("voucher extraction reads alternate persisted shapes and discount-total keys", () => {
  const { extractOrderVouchers, orderDiscountTotal } = __qaBrowserTestHooks;

  const entries = extractOrderVouchers({
    voucher_discounts: [{ voucher: { code: "FREESHIP", name: "Free shipping" }, amount: "0.00" }],
    discounts: [{ voucher_code: "SAVE10", discount: "5.00" }],
  });
  assert.deepEqual(entries.map((entry) => entry.code), ["FREESHIP", "SAVE10"]);

  assert.equal(orderDiscountTotal({ total_discount_incl_tax: "3.25" }), 3.25);
  assert.equal(orderDiscountTotal({ discount_total: 2 }), 2);
  assert.equal(orderDiscountTotal({}), null);
  assert.equal(orderDiscountTotal({ total_discounts: "not-a-number" }), null);
});

test("coupon proof: line-price delta rescues platforms that net the voucher into line prices", () => {
  const { assessCouponApplication } = __qaBrowserTestHooks;
  // Modeled on bladdersupport order 226826: no voucher keys, discounts [],
  // total_discounts "0.00", but the 3x line charged 76.95 vs 81.00 list.
  const events = { responses: [
    { status: 200, url: "https://campaigns.example.test/api/v1/campaigns/", body: { packages: [
      { ref_id: 1, qty: 1, price: "31.00", price_total: "31.00", product_sku: "PN_BLADDER_SUPPORT_60_CAP" },
      { ref_id: 3, qty: 3, price: "27.00", price_total: "81.00", product_sku: "PN_BLADDER_SUPPORT_60_CAP" },
    ] } },
  ] };
  const lines = [{ title: "Bladder Support", quantity: 3, sku: "PN_BLADDER_SUPPORT_60_CAP", price_incl_tax: "76.95", is_upsell: false }];

  const applied = assessCouponApplication("PRIMAL_5", { vouchers: [], totalDiscount: 0, lines, events });
  assert.equal(applied.ok, true);
  assert.equal(applied.basis, "line_price_delta");
  assert.equal(applied.evidence.list_total, 81);
  assert.equal(applied.evidence.charged_total, 76.95);
  assert.equal(applied.evidence.delta, 4.05);

  // Same shape but charged == list → the coupon did NOT apply.
  const rejected = assessCouponApplication("PRIMAL_5", {
    vouchers: [], totalDiscount: 0, events,
    lines: [{ title: "Bladder Support", quantity: 3, sku: "PN_BLADDER_SUPPORT_60_CAP", price_incl_tax: "81.00", is_upsell: false }],
  });
  assert.equal(rejected.ok, false);
  assert.equal(rejected.basis, "line_price_delta");

  // Unresolvable package meta → still fails, with the unverifiable reason.
  const unresolvable = assessCouponApplication("PRIMAL_5", { vouchers: [], totalDiscount: 0, lines, events: { responses: [] } });
  assert.equal(unresolvable.ok, false);
  assert.equal(unresolvable.basis, "missing");
  assert.match(unresolvable.reason, /could not be resolved/);
});

test("package-line matching requires quantity to disambiguate same-SKU tier packages", () => {
  const { packageMatchesLine, linePriceDeltaEvidence } = __qaBrowserTestHooks;
  const oneX = { ref_id: 1, qty: 1, price: "31.00", price_total: "31.00", product_sku: "SKU_A" };
  const threeX = { ref_id: 3, qty: 3, price: "27.00", price_total: "81.00", product_sku: "SKU_A" };

  assert.equal(packageMatchesLine(threeX, { quantity: 3, sku: "SKU_A" }), true);
  assert.equal(packageMatchesLine(oneX, { quantity: 3, sku: "SKU_A" }), false);
  assert.equal(packageMatchesLine(threeX, { quantity: 3, sku: "SKU_B" }), false);
  // Variant/product-id fallbacks when SKU is absent.
  assert.equal(packageMatchesLine({ qty: 1, product_variant_id: 9 }, { quantity: 1, variant_id: 9 }), true);
  assert.equal(packageMatchesLine({ qty: 1, product_id: 5 }, { quantity: 1, product_id: 5 }), true);

  // price_total absent → unit price × qty fallback.
  const events = { responses: [{ status: 200, url: "x", body: { packages: [{ ref_id: 3, qty: 3, price: "27.00", product_sku: "SKU_A" }] } }] };
  const delta = linePriceDeltaEvidence([{ quantity: 3, sku: "SKU_A", price_incl_tax: "76.95" }], events);
  assert.equal(delta.list_total, 81);
  assert.equal(delta.lines[0].package_ref_id, 3);

  // A line no package matches → no delta evidence at all (null, not partial).
  assert.equal(linePriceDeltaEvidence([{ quantity: 2, sku: "SKU_A", price_incl_tax: "50.00" }], events), null);
});

test("rejected order-create detection matches only the create endpoint with a 4xx/5xx status", () => {
  const { rejectedOrderCreateResponse } = __qaBrowserTestHooks;
  const events = { responses: [
    { status: 201, url: "https://api.example.test/api/v1/carts/", body: {} },
    { status: 400, url: "https://api.example.test/api/v1/orders/", body: { detail: "Unknown voucher" } },
    { status: 404, url: "https://api.example.test/api/v1/orders/123/upsells/", body: {} },
  ] };
  const rejected = rejectedOrderCreateResponse(events);
  assert.equal(rejected.status, 400);
  assert.match(rejected.url, /\/api\/v1\/orders\/$/);

  // A 2xx create, cart 4xx, or upsell 4xx must not register as a rejected create.
  assert.equal(rejectedOrderCreateResponse({ responses: [
    { status: 201, url: "https://api.example.test/api/v1/orders/", body: {} },
    { status: 422, url: "https://api.example.test/api/v1/carts/calculate/", body: {} },
  ] }), null);
});

test("a duplicate-order rejection keeps its reason through capture and names the remedy", () => {
  const { summarizeResponseBody, orderCreateRejectionMessage } = __qaBrowserTestHooks;
  // The platform's body as the response capture sees it.
  const body = summarizeResponseBody({ payment_details: "Duplicate order detected, order not created.", ref_id: "abc" }, { status: 400 });
  assert.equal(body.payment_details, "Duplicate order detected, order not created.");
  // A successful response never carries payment_details into evidence.
  assert.equal(summarizeResponseBody({ payment_details: "processor text", ref_id: "abc" }, { status: 201 }).payment_details, undefined);
  const message = orderCreateRejectionMessage({ status: 400, body });
  assert.match(message, /^order create rejected: HTTP 400: Duplicate order detected/);
  assert.match(message, /duplicate_order/);
  assert.match(message, /--test-email-prefix/);
  // Any other rejection keeps its own reason and gains no remedy.
  assert.equal(orderCreateRejectionMessage({ status: 400, body: { detail: "Unknown voucher" } }), "order create rejected: HTTP 400: Unknown voucher");
  assert.equal(orderCreateRejectionMessage({ status: 400, body: { ref_id: "abc" } }), "order create rejected: HTTP 400");
  // A server error is no refusal: the platform may have taken the order.
  assert.equal(orderCreateRejectionMessage({ status: 504, body: null }), "order create failed: HTTP 504");
});

test("voucher extraction skips identity-less entries so bare amount rows cannot suppress the discount_total fallback", () => {
  const { extractOrderVouchers, assessCouponApplication } = __qaBrowserTestHooks;

  // An amount-bearing entry with no code/name is not an identifiable voucher.
  assert.deepEqual(extractOrderVouchers({ vouchers: [{ amount: "5.00" }] }), []);

  // ...so the discount_total weak-evidence basis still fires for that shape.
  const weak = assessCouponApplication("SAVE10", {
    vouchers: extractOrderVouchers({ vouchers: [{ amount: "5.00" }] }),
    totalDiscount: 5,
  });
  assert.equal(weak.ok, true);
  assert.equal(weak.basis, "discount_total");
  assert.equal(weak.weak_evidence, true);
});

test("line-price delta handles per-unit price semantics and unmatched bonus lines", () => {
  const { assessCouponApplication, linePriceDeltaEvidence } = __qaBrowserTestHooks;
  const events = { responses: [
    { status: 200, url: "https://campaigns.example.test/api/v1/campaigns/", body: { packages: [
      { ref_id: 3, qty: 3, price: "27.00", price_total: "81.00", product_sku: "SKU_A" },
    ] } },
  ] };

  // Per-unit FULL price (27.00 × 3 == 81.00 list) must read as undiscounted,
  // not as a fake (qty-1)× discount — a bogus coupon must fail here.
  const perUnitFull = assessCouponApplication("BOGUS", {
    vouchers: [], totalDiscount: 0, events,
    lines: [{ title: "A", quantity: 3, sku: "SKU_A", price_incl_tax: "27.00" }],
  });
  assert.equal(perUnitFull.ok, false);
  assert.equal(perUnitFull.basis, "line_price_delta");
  assert.equal(perUnitFull.evidence.charged_total, 81);

  // Per-unit DISCOUNTED price (25.65 × 3 = 76.95) reads as the correct delta.
  const perUnitDiscounted = assessCouponApplication("SAVE5", {
    vouchers: [], totalDiscount: 0, events,
    lines: [{ title: "A", quantity: 3, sku: "SKU_A", price_incl_tax: "25.65" }],
  });
  assert.equal(perUnitDiscounted.ok, true);
  assert.equal(perUnitDiscounted.weak_evidence, true);
  assert.equal(perUnitDiscounted.evidence.charged_total, 76.95);
  assert.equal(perUnitDiscounted.evidence.delta, 4.05);

  // A bonus/gift line with no campaign-package equivalent must not defeat the
  // delta for the line that does resolve.
  const withBonusLine = linePriceDeltaEvidence([
    { title: "A", quantity: 3, sku: "SKU_A", price_incl_tax: "76.95" },
    { title: "Free Gift", quantity: 1, sku: "GIFT_SKU", price_incl_tax: "0.00" },
  ], events);
  assert.equal(withBonusLine.list_total, 81);
  assert.equal(withBonusLine.charged_total, 76.95);
  assert.equal(withBonusLine.unmatched_line_count, 1);
  assert.equal(withBonusLine.lines.length, 1);
});

test("rejected order-create: the most recent create response decides, and query strings still match", () => {
  const { rejectedOrderCreateResponse } = __qaBrowserTestHooks;

  // Transient 400 followed by a successful 201 retry → not rejected.
  assert.equal(rejectedOrderCreateResponse({ responses: [
    { status: 400, url: "https://api.example.test/api/v1/orders/", body: {} },
    { status: 201, url: "https://api.example.test/api/v1/orders/", body: {} },
  ] }), null);

  // A create URL carrying a query string is still the create endpoint.
  const withQuery = rejectedOrderCreateResponse({ responses: [
    { status: 400, url: "https://api.example.test/api/v1/orders/?expand=line_items", body: {} },
  ] });
  assert.equal(withQuery.status, 400);

  // Reading that address is no create: neither after one, nor as the page one was sent on to.
  const orders = "https://api.example.test/api/v1/orders/";
  for (const status of [201, 303]) {
    assert.equal(rejectedOrderCreateResponse({ responses: [
      { status, method: "POST", url: orders, body: {} },
      { status: 405, method: "GET", url: orders, body: {} },
    ] }), null, `HTTP ${status}`);
  }
});

test("network-level order-create failures are detected, but never alongside a successful create", () => {
  const { failedOrderCreateRequest } = __qaBrowserTestHooks;
  const failedCreate = { url: "https://api.example.test/api/v1/orders/", failure: "net::ERR_CONNECTION_RESET" };

  const detected = failedOrderCreateRequest({ responses: [], failed: [
    { url: "https://api.example.test/api/v1/carts/", failure: "net::ERR_ABORTED" },
    failedCreate,
  ] });
  assert.equal(detected.failure, "net::ERR_CONNECTION_RESET");

  // An aborted duplicate next to a 2xx create is not a failed order.
  assert.equal(failedOrderCreateRequest({
    responses: [{ status: 201, url: "https://api.example.test/api/v1/orders/", body: {} }],
    failed: [failedCreate],
  }), null);
  assert.equal(failedOrderCreateRequest({ responses: [], failed: [{ ...failedCreate, method: "GET" }] }), null);
});

test("browser QA names its own rerun command for a missing Playwright package or Chromium", () => {
  const { qaBrowserMissing } = __qaBrowserTestHooks;

  const packageMissing = qaBrowserMissing("package", new Error("Cannot find package 'playwright'"));
  assert.match(packageMissing.message, /^Playwright is not installed for Campaigns OS\./);
  assert.match(packageMissing.message, /Playwright is an optional dependency and is not installed beside this package.*Then rerun QA\./);
  assert.match(packageMissing.message, /Original error: Cannot find package 'playwright'$/);

  const browserMissing = qaBrowserMissing("browser", new Error("Executable doesn't exist at /private/tmp/chromium"));
  assert.match(browserMissing.message, /^Playwright Chromium is not installed for Campaigns OS browser QA\./);
  assert.match(browserMissing.message, /npm run qa:install-browser/);
  assert.match(browserMissing.message, /`--browser` or `--test-order`/);
  assert.equal(browserMissing.message.includes("/private/tmp"), false);
});

test("SDK 0.5 option cards and order.lines receipts are recognized by browser QA (#847)", async () => {
  const {
    PACKAGE_CARD_QUERY,
    assessReceiptRendering,
    receiptRenderingEvidence,
    renderedPackageCardCandidates,
    selectPackageCard,
  } = __qaBrowserTestHooks;

  const selectorRoot = (id, defer = false) => ({ getAttribute: (name) => (name === "data-next-selector" ? id : null), hasAttribute: (name) => defer && name === "data-next-defer" });
  const makeOption = (items, id, multiplier = "1", root = selectorRoot("tiers")) => ({
    closest(query) {
      if (query.includes("[data-next-option]")) return this;
      if (query === "[data-next-selector]") return root;
      return null;
    },
    hasAttribute(name) { return name === "data-next-option" || name === "data-next-items"; },
    getAttribute(name) {
      if (name === "data-next-option") return id;
      if (name === "data-next-quantity") return multiplier;
      if (name === "data-next-items") return items;
      return null;
    },
    querySelector() { return null; },
  });
  const optionNodes = [makeOption("101", "101"), makeOption("101", "double", "2"), makeOption("103x3", "")];
  const clicks = [];
  const page = {
    waitForTimeout: async () => {},
    locator(selector) {
      if (selector === PACKAGE_CARD_QUERY) {
        return { evaluateAll: async (collect, placement) => collect(optionNodes, placement) };
      }
      return {
        first: () => ({
          scrollIntoViewIfNeeded: async () => {},
          click: async () => { clicks.push(selector); },
          evaluate: async (fn) => fn({
            closest() { return this; },
            classList: { contains: () => false },
            hasAttribute: (name) => name === "data-next-selected",
            getAttribute: (name) => (name === "data-next-selected" ? "" : null),
            querySelector: () => null,
            querySelectorAll: () => [],
          }),
        }),
      };
    },
  };

  const candidates = await renderedPackageCardCandidates(page);
  assert.equal(candidates.length, 3);
  assert.deepEqual(candidates[2].items, [{ package_id: "103", quantity: 3 }]);
  assert.deepEqual(candidates[1].items, [{ package_id: "101", quantity: 2 }]);
  await selectPackageCard(page, { packageId: "101", quantity: 2, quantityExplicit: true });
  assert.deepEqual(clicks, ['[data-next-selector="tiers"] [data-next-option="double"][data-next-items="101"]']);
  // A selector without an id is "default", and its card is clicked in it, not
  // in the first selector on the page.
  optionNodes.push(makeOption("101", "101", "1", selectorRoot("", true)));
  const placed = ({ selector_id, deferred, click_selector }) => ({ selector_id, deferred, click_selector });
  assert.deepEqual((await renderedPackageCardCandidates(page)).filter((card) => card.option_id === "101").map(placed), [
    { selector_id: "tiers", deferred: false, click_selector: '[data-next-selector="tiers"] [data-next-option="101"][data-next-items="101"]' },
    { selector_id: "default", deferred: true, click_selector: '[data-next-selector=""] [data-next-option="101"][data-next-items="101"]' },
  ]);

  const { vmPage } = await import("./readability-harness.test.mjs");
  const receiptVm = vmPage({
    url: "https://campaign.example/receipt/",
    body: [{
      tag: "div",
      attrs: { "data-next-each": "order.lines" },
      rect: { x: 0, y: 0, width: 320, height: 120 },
      children: [
        { key: "lineTemplate", tag: "template", children: [{ tag: "div", text: "tpl" }] },
        { tag: "div", text: "Starter Kit x 1", rect: { x: 0, y: 0, width: 320, height: 40 } },
        { tag: "div", text: "Bonus Pack x 1", rect: { x: 0, y: 40, width: 320, height: 40 } },
      ],
    }],
  });
  receiptVm.byKey.lineTemplate.content = { children: receiptVm.byKey.lineTemplate.children };
  receiptVm.window.Element = Object;
  const receiptPage = {
    waitForFunction: async (fn) => receiptVm.run(`(${fn})()`),
    evaluate: async (fn, arg) => JSON.parse(JSON.stringify(await receiptVm.run(`(${fn})(${JSON.stringify(arg)})`))),
  };
  const renderedReceipt = await receiptRenderingEvidence(receiptPage);
  assert.equal(renderedReceipt.visible_rendered_item_count, 2);
  const receipt = assessReceiptRendering(2, renderedReceipt);
  assert.equal(receipt.ok, true);
  const loading = vmPage({ url: "https://campaign.example/receipt/", body: [{
    tag: "div", attrs: { "data-next-each": "order.lines" },
    rect: { width: 200, height: 40 },
    children: [{ tag: "p", text: "Loading your order…", rect: { width: 200, height: 40 } }],
  }] });
  loading.window.Element = Object;
  const stalled = await receiptRenderingEvidence({
    waitForFunction: async () => {},
    evaluate: async (fn, arg) => loading.run(`(${fn})(${JSON.stringify(arg)})`),
  });
  assert.equal(stalled.visible_rendered_item_count, 0);
  assert.equal(assessReceiptRendering(1, stalled).ok, false);
});

test("upsell visibility requires a selling price when comparison and order totals are visible", async () => {
  const { vmPage } = await import("./readability-harness.test.mjs");
  const rect = { x: 0, y: 0, width: 100, height: 24 };
  const url = "https://campaign.example/upsell/?ref_id=test";
  const sellingStyle = { display: "none" };
  const dom = vmPage({ url, body: [{
    tag: "div", attrs: { "data-next-option": "offer" }, children: [
      { tag: "span", attrs: { "data-next-query": "price" }, style: sellingStyle, text: "$20", rect },
      { tag: "del", children: [{ tag: "span", attrs: { "data-next-query": "subtotal" }, text: "$30", rect }] },
      { tag: "span", attrs: { "data-next-query": "package.5.compare_at_price", "data-next-format": "currency" }, text: "$30", rect },
      ...["discount.total", "tax.total", "shipping.total", "cart.shipping_method.price", "total_discount"].map((path) => ({
        tag: "span", attrs: { "data-next-query": path, "data-next-format": "currency" }, text: "$10", rect,
      })),
      { tag: "span", attrs: { "data-next-query": "order.total" }, text: "$40", rect },
    ],
  }] });
  const page = { url: () => url, evaluate: async (fn, arg) => dom.run(`(${fn})(${JSON.stringify(arg)})`) };
  const check = async (type) => (await __qaBrowserTestHooks.pricingVisibilityAssertions(page, { page_type: type, url }, {
    priceSettleTimeoutMs: 0,
    brandContract: { pricing_surfaces: { surfaces: {
      upsell: { price_row_selectors: [".offer-price"] },
      checkout_bundle: { price_row_selectors: [".offer-price"] },
    } } },
  }))[0];
  for (const type of ["upsell", "checkout"]) {
    sellingStyle.display = "none";
    assert.equal((await check(type)).status, "fail", type);
    sellingStyle.display = "block";
    assert.equal((await check(type)).status, "pass", type);
  }
});

test("SDK price expressions count on checkout and upsell, but discount-only displays do not", async () => {
  const { vmPage } = await import("./readability-harness.test.mjs");
  const surfaces = { upsell: { price_row_selectors: [".price"] }, checkout_bundle: { price_row_selectors: [".price"] } };
  for (const type of ["checkout", "upsell"]) {
    const url = `https://campaign.example/${type}/?ref_id=test`;
    for (const [query, expected] of [
      ["total / 30", "pass"], ["price * 1", "pass"], ["(selector.main-tier.options.three.price * 2)", "pass"],
      ["cart.total / 2", type === "checkout" ? "pass" : "fail"],
      ["discount.total", "fail"], ["total_discount / 30", "fail"], ["discount.total * 1", "fail"], ["price > 0", "fail"],
    ]) {
      const dom = vmPage({ url, body: [{ tag: "span", attrs: { "data-next-query": query, "data-next-format": "currency" },
        text: "$5", rect: { width: 100, height: 24 } }] });
      const page = { url: () => url, evaluate: async (fn, arg) => dom.run(`(${fn})(${JSON.stringify(arg)})`) };
      const [row] = await __qaBrowserTestHooks.pricingVisibilityAssertions(page, { page_type: type, url }, {
        priceSettleTimeoutMs: 0, brandContract: { pricing_surfaces: { surfaces } },
      });
      assert.equal(row.status, expected, `${type}: ${query}`);
    }
  }
});

test("an active SDK bump is reconciled against its requested quantity independently of the selected tier", async () => {
  const { vmPage } = await import("./readability-harness.test.mjs");
  const dom = vmPage({ body: [
    { tag: "div", attrs: { "data-next-selector": "main" }, children: [
      { tag: "button", attrs: { "data-next-option": "base", "data-next-items": "1", "data-next-selected": "", "data-next-bundle-card": "", "data-next-bundle-items": '[{"packageId":1,"quantity":2}]' } },
    ] },
    { tag: "button", attrs: { "data-next-option": "bump", "data-next-items": "4", "data-next-in-cart": "" } },
    { tag: "aside", attrs: { "data-next-cart-summary": "" }, children: [
      { tag: "div", attrs: { "data-summary-lines": "" }, children: [
        { tag: "div", attrs: { "data-package-id": "1" }, text: "Base" },
      ] },
    ] },
  ] });
  const display = await __qaBrowserTestHooks.checkoutDisplayEvidence({
    evaluate: async (fn, arg) => dom.run(`(${fn})(${JSON.stringify(arg)})`),
  });
  // The option kept the attributes of the older card it was; the SDK reads neither.
  assert.equal(JSON.stringify(display.selected_bundle_items), '[{"bundle_id":"base","items":[{"package_id":"1","quantity":1}]}]');
  const refs = [1, 4];
  const events = { responses: [{ body: { packages: refs.map((id) => ({ ref_id: id, qty: 1, product_id: id, product_sku: `SKU-${id}` })) } }] };
  const lines = refs.map((id) => ({ quantity: 1, product_id: id, sku: `SKU-${id}`, is_upsell: id === 4 }));
  const reconcile = (quantity) => __qaBrowserTestHooks.reconcileOrderAgainstDisplay({
    display, lines, events, selected_packages: [{ packageId: "1", quantity: 1 }],
    requested_cart: [{ packageId: "4", quantity, quantityExplicit: true }],
  });
  assert.equal(reconcile(1).ok, true);
  assert.equal(reconcile(2).quantity_mismatches[0].package_ref_id, "4");
});
