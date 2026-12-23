import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { __qaBrowserTestHooks } from "./qa-browser.mjs";

const fixture = JSON.parse(readFileSync(
  new URL("../fixtures/qa-order-reconciliation/stray-non-upsell-line.json", import.meta.url),
  "utf8",
));

const page = { page_id: "checkout", url: "https://campaign.example.test/device/checkout/" };

function orderFrom({ display, lines, total }) {
  const { reconcileOrderAgainstDisplay, assessOrderTotalParity } = __qaBrowserTestHooks;
  return {
    verification: {
      display_reconciliation: reconcileOrderAgainstDisplay({ lines, display, events: fixture.events }),
      total_parity: assessOrderTotalParity({ display, preUpsellTotal: total }),
    },
  };
}

test("a non-upsell line the checkout never displayed is a blocker naming the package id", () => {
  const { orderDisplayParityAssertion } = __qaBrowserTestHooks;
  const order = orderFrom({
    display: fixture.checkout_display,
    lines: fixture.order_lines,
    total: fixture.order_pre_upsell_total,
  });

  const result = orderDisplayParityAssertion(page, "checkout", order);
  assert.equal(result.id, "browser-order-display-parity:checkout");
  assert.equal(result.family, "browser-test-order");
  assert.equal(result.status, "fail");
  assert.equal(result.severity, "blocker");
  // The extra package must be named — "something does not reconcile" is not
  // actionable, and the id is what the operator removes from the cart wiring.
  assert.match(result.actual, /charged but never displayed: 7 \(Retinol Serum\)/);
  assert.deepEqual(result.evidence.summary_package_ids, ["2"]);
  assert.equal(result.evidence.non_upsell_line_count, 2);
  assert.deepEqual(result.evidence.missing, []);
  // The discount rows ride along: the stray package announced itself there
  // while being invisible everywhere else on the page.
  assert.equal(result.evidence.discount_rows.length, 2);
});

test("the same order without the stray line reconciles clean", () => {
  const { orderDisplayParityAssertion } = __qaBrowserTestHooks;
  const clean = fixture.clean_variant;
  const order = orderFrom({
    display: clean.checkout_display,
    lines: fixture.order_lines.filter((line) => line.sku === "DEV-BUNDLE"),
    total: clean.order_pre_upsell_total,
  });

  const result = orderDisplayParityAssertion(page, "checkout", order);
  assert.equal(result.status, "pass");
  assert.equal(result.severity, undefined);
  assert.equal(result.evidence.extra.length, 0);
});

test("a selected unit package bought twice reconciles only to a persisted quantity of two", () => {
  const { reconcileOrderAgainstDisplay } = __qaBrowserTestHooks;
  const events = { responses: [{ body: { packages: [
    { ref_id: 1, qty: 1, product_sku: "DEMO-BAG", product_id: 382, product_variant_id: 383 },
    { ref_id: 2, qty: 2, product_sku: "DEMO-BAG", product_id: 382, product_variant_id: 383 },
  ] } }] };
  const display = {
    summary_present: true,
    summary_rows: [{ package_id: "1", text: "2x Demo Bag" }],
    selected_bundle_package_ids: ["1"],
  };
  const selected_packages = [{ packageId: "1", quantity: 2 }];

  const correct = reconcileOrderAgainstDisplay({
    lines: [{ title: "Demo Bag", quantity: 2, sku: "DEMO-BAG", product_id: 382, variant_id: 383 }],
    display,
    events,
    selected_packages,
  });
  assert.equal(correct.ok, true);
  assert.deepEqual(correct.matched_quantities, [{ package_ref_id: "1", unit_quantity: 1, purchase_multiplier: 2, persisted_quantity: 2 }]);

  const wrong = reconcileOrderAgainstDisplay({
    lines: [{ title: "Demo Bag", quantity: 1, sku: "DEMO-BAG", product_id: 382, variant_id: 383 }],
    display,
    events,
    selected_packages,
  });
  assert.equal(wrong.ok, false);
  assert.deepEqual(wrong.missing, ["1"]);
  assert.match(wrong.quantity_mismatches[0].reason, /requested 2.*persisted 1/);
});

test("a selected two-unit bundle card reconciles by the packages its items declare, not by its bundle id", () => {
  const { reconcileOrderAgainstDisplay } = __qaBrowserTestHooks;
  const events = { responses: [{ body: { packages: [
    { ref_id: 1, qty: 1, product_sku: "DEMO-PURIFIER", product_id: 101 },
    { ref_id: 2, qty: 1, product_sku: "DEMO-FILTER", product_id: 102 },
  ] } }] };
  // What the collector reads off a starter bundle selector with bundle-2x
  // ([{"packageId":1,"quantity":2}]) selected and the filter bump active. No
  // --select-package names the quantity; only the card declares it.
  const display = {
    summary_present: true,
    summary_rows: [{ package_id: "1", text: "2x Demo Purifier" }, { package_id: "2", text: "1x Demo Filter" }],
    selected_bundle_package_ids: ["1"],
    selected_bundle_items: [{ bundle_id: "bundle-2x", items: [{ package_id: "1", quantity: 2 }] }],
    active_toggle_package_ids: ["2"],
  };
  const lines = [
    { title: "Demo Purifier", quantity: 2, sku: "DEMO-PURIFIER", product_id: 101 },
    { title: "Demo Filter", quantity: 1, sku: "DEMO-FILTER", product_id: 102, is_upsell: true },
  ];

  const reconciliation = reconcileOrderAgainstDisplay({ lines, display, events, requested_cart: [{ packageId: "2", quantity: 1, quantityExplicit: true }] });
  assert.equal(reconciliation.ok, true, JSON.stringify(reconciliation));
  assert.deepEqual(reconciliation.displayed_package_ids, ["1", "2"]);
  assert.deepEqual(reconciliation.missing, []);
  assert.equal(reconciliation.unresolved_lines, undefined);
  assert.deepEqual(reconciliation.matched_quantities, [{ package_ref_id: "1", unit_quantity: 1, purchase_multiplier: 2, persisted_quantity: 2 }]);
});

test("every item a selected multi-item card declares must be in the order, even one the summary does not show", () => {
  const { reconcileOrderAgainstDisplay, orderDisplayParityAssertion } = __qaBrowserTestHooks;
  const events = { responses: [{ body: { packages: [
    { ref_id: 1, qty: 1, product_sku: "DEMO-PURIFIER", product_id: 101 },
    { ref_id: 4, qty: 1, product_sku: "DEMO-STAND", product_id: 104 },
  ] } }] };
  // A kit card declaring two purifiers and the stand, chosen by
  // --select-package 4:1, while the summary renders only the purifiers.
  const display = {
    summary_present: true,
    summary_rows: [{ package_id: "1", text: "2x Demo Purifier" }],
    selected_bundle_package_ids: ["1", "4"],
    selected_bundle_items: [{ bundle_id: "bundle-kit", items: [{ package_id: "1", quantity: 2 }, { package_id: "4", quantity: 1 }] }],
    active_toggle_package_ids: [],
  };
  const purifiers = { title: "Demo Purifier", quantity: 2, sku: "DEMO-PURIFIER", product_id: 101 };
  const stand = { title: "Demo Stand", quantity: 1, sku: "DEMO-STAND", product_id: 104 };
  const parity = (lines) => orderDisplayParityAssertion(page, "checkout", { verification: {
    display_reconciliation: reconcileOrderAgainstDisplay({ lines, display, events, selected_packages: [{ packageId: "4", quantity: 1, quantityExplicit: true }] }),
  } });

  const short = parity([purifiers]);
  assert.equal(short.status, "fail");
  assert.deepEqual(short.evidence.missing, ["4"]);
  assert.match(short.actual, /displayed but never charged: 4/);

  const full = parity([purifiers, stand]);
  assert.equal(full.status, "pass", full.actual);
  assert.deepEqual(full.evidence.missing, []);
});

test("a selected card with malformed data-next-bundle-items still has an explicit --cart quantity compared with the order", () => {
  const { reconcileOrderAgainstDisplay } = __qaBrowserTestHooks;
  const events = { responses: [{ body: { packages: [
    { ref_id: 1, qty: 1, product_sku: "DEMO-PURIFIER", product_id: 101 },
  ] } }] };
  // The card's items attribute does not parse, so the card stands as its
  // bundle id, as on base; nothing it declares can judge the quantity.
  const display = {
    summary_present: true,
    summary_rows: [{ package_id: "1", text: "1x Demo Purifier" }],
    selected_bundle_package_ids: ["bundle-2x"],
    selected_bundle_items: [{ bundle_id: "bundle-2x", items: null }],
    active_toggle_package_ids: [],
  };
  const lines = [{ title: "Demo Purifier", quantity: 1, sku: "DEMO-PURIFIER", product_id: 101 }];

  const reconciliation = reconcileOrderAgainstDisplay({ lines, display, events, requested_cart: [{ packageId: "1", quantity: 2, quantityExplicit: true }] });
  assert.equal(reconciliation.ok, false, JSON.stringify(reconciliation));
  assert.deepEqual(reconciliation.missing, []);
  assert.deepEqual(reconciliation.quantity_mismatches.map((entry) => entry.reason), ["package 1 requested 2 unit(s) (1 per package × 2) but persisted 1"]);
});

test("a malformed selected card does not change how --cart refs are judged beside a well-formed selected card", () => {
  const { reconcileOrderAgainstDisplay } = __qaBrowserTestHooks;
  const events = { responses: [{ body: { packages: [
    { ref_id: 1, qty: 1, product_sku: "DEMO-PURIFIER", product_id: 101 },
    { ref_id: 4, qty: 1, product_sku: "DEMO-STAND", product_id: 104 },
  ] } }] };
  // bundle-2x declares [{"packageId":1,"quantity":2}]; the stand comes from a
  // plain card no selected bundle card declares.
  const wellFormed = { bundle_id: "bundle-2x", items: [{ package_id: "1", quantity: 2 }] };
  const malformed = { bundle_id: "bundle-gift", items: null };
  const display = (cards) => ({
    summary_present: true,
    summary_rows: [{ package_id: "1", text: "2x Demo Purifier" }, { package_id: "4", text: "1x Demo Stand" }],
    selected_bundle_package_ids: ["1"],
    selected_bundle_items: cards,
    active_toggle_package_ids: [],
  });
  const lines = [
    { title: "Demo Purifier", quantity: 2, sku: "DEMO-PURIFIER", product_id: 101 },
    { title: "Demo Stand", quantity: 1, sku: "DEMO-STAND", product_id: 104 },
  ];
  const judge = (cards, cart) => reconcileOrderAgainstDisplay({ lines, display: display(cards), events, requested_cart: cart });
  const asked = (refs) => refs.map(([packageId, quantity]) => ({ packageId, quantity, quantityExplicit: true }));

  for (const cart of [asked([["1", 2], ["4", 1]]), asked([["1", 2], ["4", 2]]), asked([["1", 3]])]) {
    const alone = judge([wellFormed], cart);
    const beside = judge([wellFormed, malformed], cart);
    assert.equal(beside.ok, alone.ok, JSON.stringify(cart));
    assert.deepEqual(beside.quantity_mismatches, alone.quantity_mismatches, JSON.stringify(cart));
  }
  assert.equal(judge([wellFormed], asked([["1", 2], ["4", 1]])).ok, true);
  assert.deepEqual(
    judge([wellFormed], asked([["1", 2], ["4", 2]])).quantity_mismatches.map((entry) => entry.reason),
    ["package 4 requested 2 unit(s) (1 per package × 2) but persisted 1"],
  );
});

test("beside --select-package, a --cart package the order does not carry still fails the order check", () => {
  const { reconcileOrderAgainstDisplay } = __qaBrowserTestHooks;
  const events = { responses: [{ body: { packages: [
    { ref_id: 1, qty: 1, product_sku: "DEMO-PURIFIER", product_id: 101 },
    { ref_id: 2, qty: 1, product_sku: "DEMO-FILTER", product_id: 102 },
  ] } }] };
  const display = {
    summary_present: true,
    summary_rows: [{ package_id: "1", text: "1x Demo Purifier" }],
    selected_bundle_package_ids: ["1"],
    selected_bundle_items: [{ bundle_id: "bundle-1x", items: [{ package_id: "1", quantity: 1 }] }],
    active_toggle_package_ids: [],
  };
  const lines = [{ title: "Demo Purifier", quantity: 1, sku: "DEMO-PURIFIER", product_id: 101 }];
  const selected_packages = [{ packageId: "1", quantity: 1, quantityExplicit: true }];
  const requested_cart = [{ packageId: "1", quantity: 1, quantityExplicit: true }, { packageId: "2", quantity: 1, quantityExplicit: true }];

  const dropped = reconcileOrderAgainstDisplay({ lines, display, events, selected_packages, requested_cart });
  assert.equal(dropped.ok, false, JSON.stringify(dropped));
  assert.deepEqual(dropped.quantity_mismatches.map((entry) => entry.reason), [
    "package 2 requested 1 unit(s) (1 per package × 1) but the order carries no line for it",
  ]);

  // Control: the same flags with the bump line in the order reconcile clean.
  const bump = { title: "Demo Filter", quantity: 1, sku: "DEMO-FILTER", product_id: 102, is_upsell: true };
  const withBump = { ...display, summary_rows: [...display.summary_rows, { package_id: "2", text: "1x Demo Filter" }], active_toggle_package_ids: ["2"] };
  assert.equal(reconcileOrderAgainstDisplay({ lines: [...lines, bump], display: withBump, events, selected_packages, requested_cart }).ok, true);
});

test("a displayed package that was never charged is a blocker too", () => {
  const { reconcileOrderAgainstDisplay } = __qaBrowserTestHooks;
  const display = {
    ...fixture.checkout_display,
    summary_rows: [
      ...fixture.checkout_display.summary_rows,
      { package_id: "7", text: "1x Retinol Serum $59.00 $29.00" },
    ],
  };
  const reconciliation = reconcileOrderAgainstDisplay({
    lines: fixture.order_lines.filter((line) => line.sku === "DEV-BUNDLE"),
    display,
    events: fixture.events,
  });

  assert.equal(reconciliation.comparable, true);
  assert.equal(reconciliation.ok, false);
  assert.deepEqual(reconciliation.missing, ["7"]);
  assert.deepEqual(reconciliation.extra, []);
});

test("duplicate-SKU packages remain ambiguous unless rendered or requested identity resolves them", () => {
  const { reconcileOrderAgainstDisplay } = __qaBrowserTestHooks;
  const events = { responses: [
    { body: { packages: [{ ref_id: 1, qty: 1, product_sku: "SAME-SKU" }] } },
    { body: { packages: [
      { ref_id: 1, qty: 1, product_sku: "SAME-SKU" },
      { ref_id: 2, qty: 1, product_sku: "SAME-SKU" },
    ] } },
  ] };
  const reconciliation = reconcileOrderAgainstDisplay({
    lines: [{ title: "Ambiguous", quantity: 1, sku: "SAME-SKU" }],
    display: {
      summary_present: true,
      summary_rows: [{ package_id: "1" }, { package_id: "2" }],
    },
    events,
  });

  assert.equal(reconciliation.ok, false);
  assert.deepEqual(reconciliation.missing, ["1", "2"]);
  assert.deepEqual(reconciliation.unresolved_lines, [{ title: "Ambiguous", quantity: 1 }]);

  const renderedIdentity = reconcileOrderAgainstDisplay({
    lines: [{ title: "Resolved", quantity: 1, sku: "SAME-SKU" }],
    display: {
      summary_present: true,
      summary_rows: [{ package_id: "2" }],
    },
    events,
  });
  assert.equal(renderedIdentity.ok, true);
  assert.deepEqual(renderedIdentity.matched_quantities, [
    { package_ref_id: "2", unit_quantity: 1, purchase_multiplier: 1, persisted_quantity: 1 },
  ]);
});

test("upsell lines are out of scope — an accepted upsell is not a stray charge", () => {
  const { reconcileOrderAgainstDisplay } = __qaBrowserTestHooks;
  const lines = [
    ...fixture.order_lines.filter((line) => line.sku === "DEV-BUNDLE"),
    { ...fixture.order_lines[1], is_upsell: true },
  ];
  const reconciliation = reconcileOrderAgainstDisplay({
    lines,
    display: fixture.clean_variant.checkout_display,
    events: fixture.events,
  });

  assert.equal(reconciliation.ok, true);
  assert.equal(reconciliation.non_upsell_line_count, 1);
});

test("a checkout order bump the summary displays is charged, though the order tags it is_upsell", () => {
  const { orderDisplayParityAssertion } = __qaBrowserTestHooks;
  // The add-on is selected on the checkout, rendered in the summary, and
  // persisted with is_upsell: true, the platform's reporting tag for a bump.
  const display = {
    ...fixture.clean_variant.checkout_display,
    summary_rows: [
      ...fixture.clean_variant.checkout_display.summary_rows,
      { package_id: "7", text: "1x Retinol Serum $29.00" },
    ],
  };
  const order = {
    verification: {
      display_reconciliation: __qaBrowserTestHooks.reconcileOrderAgainstDisplay({
        lines: [
          ...fixture.order_lines.filter((line) => line.sku === "DEV-BUNDLE"),
          { ...fixture.order_lines[1], is_upsell: true },
        ],
        display,
        events: fixture.events,
      }),
    },
  };

  const result = orderDisplayParityAssertion(page, "checkout", order);
  assert.equal(result.status, "pass", result.actual);
  assert.deepEqual(result.evidence.missing, []);
  assert.deepEqual(result.evidence.extra, []);
  assert.equal(result.evidence.order_bump_line_count, 1);
});

test("a charged checkout bump tagged is_upsell passes when the summary read missed its row (F-251)", () => {
  const { reconcileOrderAgainstDisplay, orderDisplayParityAssertion } = __qaBrowserTestHooks;
  // A simulated build on the unmodified starter checkout (c4-claude): --cart
  // 1:1,4:1, bump 4's toggle active, but on two of five paths the summary read
  // held only the main package's rows. Every order carried the bump, tagged
  // is_upsell: true, the intended reporting tag for a checkout bump.
  const events = { responses: [{ body: { packages: [
    { ref_id: 1, qty: 1, product_sku: "DEMO-SCANNER", product_id: 101 },
    { ref_id: 4, qty: 1, product_sku: "DEMO-TESTER", product_id: 104 },
    { ref_id: 6, qty: 1, product_sku: "DEMO-JUMPER", product_id: 106 },
  ] } }] };
  const display = {
    summary_present: true,
    summary_rows: [{ package_id: "1", text: "1 Demo Scanner $49.99" }, { package_id: "1", text: "1 Demo Scanner $49.99" }],
    selected_bundle_package_ids: [],
    selected_bundle_items: [],
    active_toggle_package_ids: ["4"],
    total_text: "$69.98",
  };
  const requested_cart = [{ packageId: "1", quantity: 1, quantityExplicit: true }, { packageId: "4", quantity: 1, quantityExplicit: true }];
  const main = { title: "Demo Scanner", quantity: 1, sku: "DEMO-SCANNER", product_id: 101, is_upsell: false };
  const bump = { title: "Demo Tester", quantity: 1, sku: "DEMO-TESTER", product_id: 104, is_upsell: true };
  const upsell = { title: "Demo Jumper", quantity: 1, sku: "DEMO-JUMPER", product_id: 106, is_upsell: true };
  const assess = (lines) => orderDisplayParityAssertion(page, "accept-accept", {
    verification: { display_reconciliation: reconcileOrderAgainstDisplay({ lines, display, events, requested_cart }) },
  });

  const tagged = assess([main, bump, upsell]);
  assert.equal(tagged.status, "pass", tagged.actual);
  assert.equal(tagged.evidence.order_bump_line_count, 1);
  assert.equal(tagged.evidence.quantity_mismatches, undefined);

  // The reporting tag does not change the answer.
  assert.equal(assess([main, { ...bump, is_upsell: false }, upsell]).status, "pass");

  // The active toggle alone counts the bump line, with no --cart entry for it.
  const toggleOnly = orderDisplayParityAssertion(page, "accept-accept", {
    verification: { display_reconciliation: reconcileOrderAgainstDisplay({ lines: [main, bump, upsell], display, events, requested_cart: [requested_cart[0]] }) },
  });
  assert.equal(toggleOnly.status, "pass", toggleOnly.actual);
  assert.equal(toggleOnly.evidence.order_bump_line_count, 1);

  // Control: an order without the bump line still fails, naming the package.
  const dropped = assess([main, upsell]);
  assert.equal(dropped.status, "fail");
  assert.match(dropped.actual, /package 4 requested 1 unit\(s\) \(1 per package × 1\) but the order carries no line for it/);
  assert.doesNotMatch(dropped.actual, /is_upsell/);
});

test("a summary whose rows carry no package id is reported not-comparable, never guessed at", () => {
  const { orderDisplayParityAssertion } = __qaBrowserTestHooks;
  const order = orderFrom({
    display: fixture.unidentified_summary_variant.checkout_display,
    lines: fixture.order_lines,
    total: fixture.order_pre_upsell_total,
  });

  const result = orderDisplayParityAssertion(page, "checkout", order);
  // Named absence, not silence: partial id coverage would make legitimately
  // displayed packages look like stray charges.
  assert.equal(result.status, "skipped");
  assert.equal(result.severity, undefined);
  assert.match(result.actual, /exposes a package id on only some of its 1 row/);
});

test("no order summary at all, and an unreadable collector, both report why", () => {
  const { reconcileOrderAgainstDisplay } = __qaBrowserTestHooks;
  const none = reconcileOrderAgainstDisplay({
    lines: fixture.order_lines,
    display: { summary_present: false, summary_rows: [] },
    events: fixture.events,
  });
  assert.equal(none.comparable, false);
  assert.match(none.reason, /renders no \[data-next-cart-summary\]/);

  const broken = reconcileOrderAgainstDisplay({
    lines: fixture.order_lines,
    display: { collector_error: "Execution context was destroyed" },
    events: fixture.events,
  });
  assert.equal(broken.comparable, false);
  assert.match(broken.reason, /Execution context was destroyed/);

  const uncaptured = reconcileOrderAgainstDisplay({ lines: fixture.order_lines, display: null });
  assert.equal(uncaptured.comparable, false);
});

test("a line with no campaign-package equivalent is reported, never counted as a stray charge", () => {
  const { reconcileOrderAgainstDisplay } = __qaBrowserTestHooks;
  const lines = [
    ...fixture.order_lines.filter((line) => line.sku === "DEV-BUNDLE"),
    { title: "Free gift", quantity: 1, is_upsell: false, sku: "GIFT-0", product_id: 999, variant_id: 999 },
  ];
  const reconciliation = reconcileOrderAgainstDisplay({
    lines,
    display: fixture.clean_variant.checkout_display,
    events: fixture.events,
  });

  assert.equal(reconciliation.ok, true);
  assert.deepEqual(reconciliation.unresolved_lines, [{ title: "Free gift", quantity: 1 }]);
});

test("total parity compares the displayed summary total against the order's pre-upsell total", () => {
  const { orderTotalParityAssertion } = __qaBrowserTestHooks;

  const mismatch = orderTotalParityAssertion(page, "checkout", orderFrom({
    display: fixture.checkout_display,
    lines: fixture.order_lines,
    total: fixture.order_pre_upsell_total,
  }));
  assert.equal(mismatch.id, "browser-order-total-parity:checkout");
  assert.equal(mismatch.status, "fail");
  assert.equal(mismatch.severity, "blocker");
  assert.equal(mismatch.evidence.displayed_total, 139);
  assert.equal(mismatch.evidence.order_pre_upsell_total, 168);
  assert.equal(mismatch.evidence.delta, 29);

  const clean = orderTotalParityAssertion(page, "checkout", orderFrom({
    display: fixture.clean_variant.checkout_display,
    lines: fixture.order_lines.filter((line) => line.sku === "DEV-BUNDLE"),
    total: fixture.clean_variant.order_pre_upsell_total,
  }));
  assert.equal(clean.status, "pass");
});

test("total parity warns with a reason when the checkout exposes no readable total", () => {
  const { orderTotalParityAssertion, assessOrderTotalParity } = __qaBrowserTestHooks;
  const noSurface = orderTotalParityAssertion(page, "checkout", {
    verification: { total_parity: assessOrderTotalParity({ display: { total_text: null }, preUpsellTotal: 168 }) },
  });
  assert.equal(noSurface.status, "warn");
  assert.equal(noSurface.severity, "warn");
  assert.match(noSurface.actual, /renders no \[data-next-display="cart\.total"\] surface .*, so the order total was not compared with a displayed total$/);

  const unreadable = assessOrderTotalParity({ display: { total_text: "Free" }, preUpsellTotal: 168 });
  assert.equal(unreadable.comparable, false);
  assert.match(unreadable.reason, /no readable amount/);

  const noOrderTotal = assessOrderTotalParity({ display: { total_text: "$139.00" }, preUpsellTotal: null });
  assert.equal(noOrderTotal.comparable, false);
});

test("total capture supports the maintained Demeter grand-total surface", () => {
  const { checkoutTotalSelectors } = __qaBrowserTestHooks;
  assert.deepEqual(checkoutTotalSelectors(), [
    '[data-next-display="cart.total"]',
    '[data-next-query="cart.total"]',
    '[data-next-cart-summary] .order-totals__value--total',
  ]);
});

test("displayed money parsing reads the amount, not the currency code beside it", () => {
  const { parseDisplayedMoney } = __qaBrowserTestHooks;
  assert.equal(parseDisplayedMoney("$139.00"), 139);
  assert.equal(parseDisplayedMoney("USD $1,139.00"), 1139);
  assert.equal(parseDisplayedMoney("139"), 139);
  assert.equal(parseDisplayedMoney(""), null);
  assert.equal(parseDisplayedMoney("Free"), null);
});

test("displayed money parsing reads a decimal comma as the decimal", () => {
  const { parseDisplayedMoney } = __qaBrowserTestHooks;
  assert.equal(parseDisplayedMoney("63,98 €"), 63.98);
  assert.equal(parseDisplayedMoney("98,00 €"), 98);
  assert.equal(parseDisplayedMoney("EUR 1.234,56"), 1234.56);
  assert.equal(parseDisplayedMoney("1.139 €"), 1139);
  assert.equal(parseDisplayedMoney("$1,139"), 1139);
  assert.equal(parseDisplayedMoney("¥1,234,567"), 1234567);
  assert.equal(parseDisplayedMoney("1.234.567 ₫"), 1234567);
  assert.equal(parseDisplayedMoney("$63.9"), 63.9);
  assert.equal(parseDisplayedMoney("Total: 63,98 €."), 63.98);
});

test("an ambiguous three-digit total matches the order under either reading", () => {
  const { assessOrderTotalParity } = __qaBrowserTestHooks;
  const display = (total_text) => ({ total_text });
  const kwd = assessOrderTotalParity({ display: display("KWD 1.234"), preUpsellTotal: "1.234" });
  assert.equal(kwd.ok, true);
  assert.equal(kwd.displayed_total, 1.234);
  const usd = assessOrderTotalParity({ display: display("$1,139"), preUpsellTotal: "1139.00" });
  assert.equal(usd.ok, true);
  assert.equal(usd.displayed_total, 1139);
  const wrong = assessOrderTotalParity({ display: display("$1,139"), preUpsellTotal: "99.00" });
  assert.equal(wrong.ok, false);
  assert.equal(wrong.displayed_total, 1139);
});

test("selected bundle cards widen only the charged-but-not-displayed direction", () => {
  const { displayedPackageIds } = __qaBrowserTestHooks;
  const resolved = displayedPackageIds({
    summary_present: true,
    summary_rows: [{ package_id: "2" }],
    selected_bundle_package_ids: ["2", "3"],
    active_toggle_package_ids: ["4"],
  });

  assert.equal(resolved.comparable, true);
  assert.deepEqual(resolved.summary_package_ids, ["2"]);
  assert.deepEqual(resolved.displayed_package_ids, ["2", "3", "4"]);
});

test("a spec with a checkout order bump and no order containing it gets one warn row; an order containing it gets none", async () => {
  const { __qaNodeTestHooks } = await import("./qa-node.mjs");
  const { testOrderCoverageExceptions } = __qaNodeTestHooks;
  const topologies = [{ pages: [
    { page_id: "checkout", page_type: "checkout", url: "https://shop.example.com/checkout/", packages: [{ ref_id: "1", qty: 1 }, { ref_id: "2", qty: 1, is_order_bump: true }] },
    { page_id: "upsell", page_type: "upsell", url: "https://shop.example.com/upsell/", packages: [{ ref_id: "5", qty: 1, is_upsell: true }] },
  ] }];
  const order = (summary) => ({ ok: true, verification: { display_reconciliation: { comparable: true, ok: true, summary_package_ids: summary } } });

  const rows = testOrderCoverageExceptions({ spec: {}, topologies, testOrders: [order(["1"]), order(["1"])] });
  assert.deepEqual(rows.map((row) => [row.id, row.page, row.status, row.severity]), [["browser-test-order:order-bump-coverage", "checkout", "warn", "warn"]]);
  assert.match(rows[0].actual, /^no test order in this run was shown to contain order bump package 2\. Run .* qa run again with the same flags plus --cart 1:1,2:1\.$/);

  assert.deepEqual(testOrderCoverageExceptions({ spec: {}, topologies, testOrders: [order(["1"]), order(["1", "2"])] }), []);
  // A display check that failed does not show the bump reached the order.
  const failed = { ok: true, verification: { display_reconciliation: { comparable: true, ok: false, summary_package_ids: ["1", "2"] } } };
  assert.equal(testOrderCoverageExceptions({ spec: {}, topologies, testOrders: [failed] }).length, 1);

  // A run that selects its own package or tiers is told to add the bump alone.
  for (const args of [{ "select-package": "1:2" }, { "test-order": "tiers" }]) {
    const [row] = testOrderCoverageExceptions({ spec: {}, topologies, testOrders: [order(["1"])], args });
    assert.match(row.actual, / plus --cart 2:1\.$/, JSON.stringify(args));
  }

  // A checkout whose summary cannot be compared says nothing about the bump.
  const unread = { ok: true, verification: { display_reconciliation: { comparable: false, reason: "checkout renders no [data-next-cart-summary] order summary to reconcile against" } } };
  assert.deepEqual(testOrderCoverageExceptions({ spec: {}, topologies, testOrders: [unread] }), []);
});

test("the order-bump row reads only the path the run drives: a bump on another split path's checkout is not reported", async () => {
  const { __qaNodeTestHooks } = await import("./qa-node.mjs");
  const { testOrderCoverageExceptions } = __qaNodeTestHooks;
  const base = "https://shop.example.com";
  const topologies = (bumpOn) => [{ pages: [
    { page_id: "select", page_type: "select", is_entry: true, url: `${base}/select/`, expected_next_url: `${base}/checkout/`, packages: [{ ref_id: "1", qty: 1 }, ...(bumpOn === "select" ? [{ ref_id: "2", qty: 1, is_order_bump: true }] : [])] },
    { page_id: "checkout", page_type: "checkout", url: `${base}/checkout/`, expected_next_url: `${base}/receipt/`, packages: [] },
    { page_id: "information", page_type: "checkout_step", is_entry: true, url: `${base}/information/`, expected_next_url: `${base}/billing/`, packages: [{ ref_id: "1", qty: 1 }, ...(bumpOn === "information" ? [{ ref_id: "3", qty: 1, is_order_bump: true }] : [])] },
    { page_id: "billing", page_type: "checkout", url: `${base}/billing/`, expected_next_url: `${base}/receipt/`, packages: [] },
    { page_id: "receipt", page_type: "thankyou", url: `${base}/receipt/` },
  ] }];
  const orders = [{ ok: true, verification: { display_reconciliation: { comparable: true, ok: true, summary_package_ids: ["1"] } } }];

  assert.deepEqual(testOrderCoverageExceptions({ spec: {}, topologies: topologies("information"), testOrders: orders }), [], "package 3 sits on the path the run does not drive");
  const [row] = testOrderCoverageExceptions({ spec: {}, topologies: topologies("select"), testOrders: orders });
  assert.match(row.actual, /order bump package 2\. .* --cart 1:1,2:1\.$/);
});

test("a card --select-package chose on an entry page: a --cart ref for another item it sells is the named conflict, not judged", () => {
  const { reconcileOrderAgainstDisplay } = __qaBrowserTestHooks;
  const events = { responses: [{ body: { packages: [
    { ref_id: 4, qty: 1, product_sku: "DEMO-STAND", product_id: 104 },
    { ref_id: 5, qty: 1, product_sku: "DEMO-LAMP", product_id: 105 },
    { ref_id: 2, qty: 1, product_sku: "DEMO-FILTER", product_id: 102 },
  ] } }] };
  // The checkout renders no selector: only the summary of what the entry page put in the cart.
  const display = {
    summary_present: true,
    summary_rows: [{ package_id: "4", text: "Demo Stand" }, { package_id: "5", text: "Demo Lamp" }],
    selected_bundle_package_ids: [],
    selected_bundle_items: [],
    active_toggle_package_ids: [],
  };
  const lines = [
    { title: "Demo Stand", quantity: 1, sku: "DEMO-STAND", product_id: 104 },
    { title: "Demo Lamp", quantity: 1, sku: "DEMO-LAMP", product_id: 105 },
  ];
  const selected_packages = [{ packageId: "4", quantity: 1, quantityExplicit: true }];
  const selected_cards = [{ bundle_id: "bundle-kit", items: [{ package_id: "4", quantity: 1 }, { package_id: "5", quantity: 1 }] }];
  const cart = (refs) => refs.map(([packageId, quantity]) => ({ packageId, quantity, quantityExplicit: true }));

  const conflict = reconcileOrderAgainstDisplay({ lines, display, events, selected_packages, selected_cards, requested_cart: cart([["5", 2]]) });
  assert.equal(conflict.ok, true, JSON.stringify(conflict));

  // A package the chosen card does not sell must still reach the order.
  const bump = reconcileOrderAgainstDisplay({ lines, display, events, selected_packages, selected_cards, requested_cart: cart([["2", 1]]) });
  assert.deepEqual(bump.quantity_mismatches.map((entry) => entry.package_ref_id), ["2"]);
});

// Several units picked on a page before the checkout, or set by a
// forcePackageId link: the checkout displays the package and no card for it.
function enteredOrder({ picked, charged, displayed = Object.keys(charged), checkoutCard = null, packages = null, ...rest }) {
  const { reconcileOrderAgainstDisplay } = __qaBrowserTestHooks;
  const catalogue = packages || [
    { ref_id: 1, qty: 1, product_sku: "DEMO-BOTTLE", product_id: 201 },
    { ref_id: 3, qty: 3, product_sku: "DEMO-BOTTLE", product_id: 201 },
    { ref_id: 5, qty: 1, product_sku: "DEMO-BOTTLE-L", product_id: 201 },
    { ref_id: 7, qty: 1, product_sku: "DEMO-CASE", product_id: 207 },
  ];
  const unitQuantity = (ref) => catalogue.find((pkg) => String(pkg.ref_id) === ref).qty;
  const sku = (ref) => catalogue.find((pkg) => String(pkg.ref_id) === ref).product_sku;
  const asCard = (card) => ({ items: Object.entries(card).map(([ref, quantity]) => ({ package_id: ref, quantity })) });
  return reconcileOrderAgainstDisplay({
    lines: Object.entries(charged).map(([ref, quantity]) => ({ title: `Package ${ref}`, quantity: unitQuantity(ref) * quantity, sku: sku(ref) })),
    display: {
      summary_present: true,
      summary_rows: displayed.map((ref) => ({ package_id: ref, text: `Package ${ref}` })),
      selected_bundle_package_ids: [],
      selected_bundle_items: checkoutCard ? [asCard(checkoutCard)] : [],
      active_toggle_package_ids: [],
    },
    events: { responses: [{ body: { packages: catalogue } }] },
    entered_cards: picked.map(asCard),
    ...rest,
  });
}

test("several units entered before the checkout reconcile when the order charges them", () => {
  for (const units of [2, 3]) {
    const order = enteredOrder({ picked: [{ 1: units }], charged: { 1: units } });
    assert.equal(order.ok, true, JSON.stringify(order));
    assert.deepEqual(order.missing, []);
    // Three units also read as one of the three-unit package; the pick decides.
    assert.deepEqual(order.matched_quantities, [{ package_ref_id: "1", unit_quantity: 1, purchase_multiplier: units, persisted_quantity: units }]);
  }
  const kit = enteredOrder({ picked: [{ 1: 2, 7: 1 }], charged: { 1: 2, 7: 1 } });
  assert.equal(kit.ok, true, JSON.stringify(kit));
});

test("another quantity than the one entered before the checkout is still a blocker", () => {
  for (const [picked, charged] of [[3, 2], [2, 3], [2, 4], [1, 2]]) {
    const order = enteredOrder({ picked: [{ 1: picked }], charged: { 1: charged } });
    assert.equal(order.ok, false, `picked ${picked}, charged ${charged}`);
    assert.deepEqual(order.missing, ["1"]);
  }
  // Nothing was read off the entry page.
  assert.equal(enteredOrder({ picked: [], charged: { 1: 2 } }).ok, false);
});

test("an order without one of the items entered before the checkout is still a blocker", () => {
  for (const displayed of [["1", "7"], ["1"]]) {
    const order = enteredOrder({ picked: [{ 1: 2, 7: 1 }], charged: { 1: 2 }, displayed });
    assert.equal(order.ok, false, `displayed ${displayed}`);
    assert.ok(order.missing.includes("1"));
  }
});

// Order lines of the one-unit bottle, each its own charge.
const bottles = (...quantities) => quantities.map((quantity) => ({ title: "Package 1", quantity, sku: "DEMO-BOTTLE", price: "19.00" }));

test("a picked item that the order charges a second time is a blocker", () => {
  const packages = [{ ref_id: 1, qty: 1, product_sku: "DEMO-BOTTLE", product_id: 201 }];
  for (const charged of [[2, 2], [2, 3], [2, 1], [1, 2]]) {
    for (const selected_packages of [[], [{ packageId: "1", quantity: 2, quantityExplicit: true }]]) {
      const order = enteredOrder({ picked: [{ 1: 2 }], charged: { 1: 2 }, lines: bottles(...charged), packages, selected_packages });
      assert.equal(order.ok, false, `charged ${charged}`);
      assert.deepEqual(order.quantity_mismatches?.map((entry) => entry.reason), [
        `package 1 requested 2 unit(s) (1 per package × 2) but persisted ${charged[0] + charged[1]}`,
      ]);
    }
  }
  // Split over several lines, none of them the pick itself.
  for (const [units, charged, persisted] of [[2, [1, 1, 1], 3], [3, [2, 2], 4]]) {
    const order = enteredOrder({ picked: [{ 1: units }], charged: { 1: units }, lines: bottles(...charged), packages });
    assert.deepEqual(order.quantity_mismatches?.map((entry) => entry.reason), [
      `package 1 requested ${units} unit(s) (1 per package × ${units}) but persisted ${persisted}`,
    ]);
  }
  // A package the checkout shows explains one line, not two.
  const twice = enteredOrder({ picked: [{ 1: 2 }], charged: { 1: 2, 3: 1 }, lines: bottles(3, 3, 2) });
  assert.equal(twice.ok, false, JSON.stringify(twice));
});

test("--select-package without a quantity takes the quantity that was picked", () => {
  const selected_packages = [{ packageId: "1", quantity: 1, quantityExplicit: false }];
  const order = enteredOrder({ picked: [{ 1: 3 }], charged: { 1: 3 }, selected_packages });
  assert.equal(order.ok, true, JSON.stringify(order));
  assert.equal(enteredOrder({ picked: [{ 1: 3 }], charged: { 1: 2 }, selected_packages }).ok, false);
  assert.equal(enteredOrder({ picked: [{ 1: 3 }], charged: { 1: 3 }, selected_packages: [{ ...selected_packages[0], quantityExplicit: true }] }).ok, false);
});

test("lines that add up to what was picked, and lines nobody has to pick, are no second charge", () => {
  const gift = { ...bottles(1)[0], price: "0.00" };
  for (const [name, order] of [
    ["one unit a line", { picked: [{ 1: 2 }], lines: bottles(1, 1) }],
    ["a free bottle on top", { picked: [{ 1: 2 }], lines: [...bottles(2), gift] }],
    ["as many free ones, listed first", { picked: [{ 1: 2 }], lines: [{ ...bottles(2)[0], price: "0.00" }, ...bottles(2)] }],
    ["one unit a line, and as many free ones as were picked", { picked: [{ 1: 2 }], lines: [...bottles(1, 1), { ...bottles(2)[0], price: "0.00" }] }],
    ["a free bottle on top of two asked for by name", { picked: [], selected_packages: [{ packageId: "1", quantity: 2, quantityExplicit: true }], lines: [...bottles(2), gift] }],
    ["a free bottle on top of a three-pack, where the campaign sells single bottles too", { picked: [{ 3: 1 }], charged: { 3: 1 }, lines: [...bottles(3), gift] }],
    ["one unit a line, beside another package of the product the checkout shows", { picked: [{ 1: 2 }], charged: { 1: 2, 3: 1 }, lines: bottles(1, 1, 3) }],
    ["one unit picked, then three on the checkout's own card", { picked: [{ 1: 1 }], checkoutCard: { 1: 3 }, lines: bottles(3) }],
    ["one pick shown on two pages", { picked: [{ 1: 2 }, { 1: 2 }], lines: bottles(2) }],
    ["two cards, each with its own package of the product", { picked: [{ 1: 2 }, { 3: 1 }], charged: { 1: 2, 3: 1 }, lines: bottles(3, 2) }],
    ["another package of the product, displayed at the checkout", { picked: [{ 1: 2 }], charged: { 1: 2, 3: 1 }, lines: bottles(3, 2) }],
    ["the checkout's own card, two of another package of the product", { picked: [{ 1: 2 }], charged: { 1: 2, 3: 2 }, checkoutCard: { 3: 2 }, lines: bottles(6, 2) }],
  ]) {
    const result = enteredOrder({ charged: { 1: 2 }, ...order });
    assert.equal(result.ok, true, `${name}: ${JSON.stringify(result)}`);
  }
});

test("two cards entered at different quantities of one package say nothing about it", () => {
  assert.equal(enteredOrder({ picked: [{ 1: 1 }, { 1: 2 }], charged: { 1: 2 } }).ok, false);
});

test("units entered in slots that became two variants reconcile line by line, as before", () => {
  const order = enteredOrder({ picked: [{ 1: 2 }], charged: { 1: 1, 5: 1 } });
  assert.equal(order.ok, true, JSON.stringify(order));
  assert.equal(enteredOrder({ picked: [{ 1: 2 }], charged: { 1: 1, 5: 2 } }).ok, false);
});

test("an entered item the checkout does not display is reported as before, not as a stray charge", () => {
  const order = enteredOrder({ picked: [{ 1: 1, 7: 2 }], charged: { 1: 1, 7: 2 }, displayed: ["1"] });
  assert.equal(order.ok, true, JSON.stringify(order));
  assert.deepEqual(order.unresolved_lines, [{ title: "Package 7", quantity: 2 }]);
});
