// The raw cart placeholder check (built_output.cart_placeholders) on Campaign
// Cart 0.5 pins: the 0.5 placeholder set in src/sdk-attribute-index.mjs
// (SDK_TEMPLATE_PLACEHOLDERS_05), read straight through evaluateCartPlaceholders.
// The certified-family proof is src/cart-placeholders-certified.test.mjs.
import assert from "node:assert/strict";
import test from "node:test";

import { evaluateCartPlaceholders, isKnownCartPlaceholder } from "./cart-placeholders.mjs";
import {
  SDK_TEMPLATE_PLACEHOLDERS,
  SDK_TEMPLATE_PLACEHOLDERS_05,
  SDK_TEMPLATE_PLACEHOLDERS_05_VERIFIED_PINS,
  sdkTemplatePlaceholdersFor,
} from "./sdk-attribute-index.mjs";

const loader = (pin) => `<script src="https://cdn.jsdelivr.net/gh/NextCommerceCo/campaign-cart@v${pin}/dist/loader.js" type="module"></script>`;
const page = (pin, body) => ({ file: "_site/c/index.html", content: `<!doctype html><html><head>${loader(pin)}</head><body>${body}</body></html>` });
const rowsOf = (pin, body) => evaluateCartPlaceholders({ pages: [page(pin, body)], measuredAt: "2026-12-02T00:00:00.000Z" })
  .map((row) => ({ key: row.subject.key, result: row.result, reason_code: row.reason_code }));
const PASS = [{ key: "page", result: "pass", reason_code: null }];

test("the 0.5 set is verified for 0.5.1 through 0.5.3 only; 0.4 pins keep the 0.4 set", () => {
  assert.deepEqual([...SDK_TEMPLATE_PLACEHOLDERS_05_VERIFIED_PINS], ["0.5.1", "0.5.2", "0.5.3"]);
  assert.equal(sdkTemplatePlaceholdersFor("0.5.3"), SDK_TEMPLATE_PLACEHOLDERS_05);
  assert.equal(sdkTemplatePlaceholdersFor("0.5.2"), SDK_TEMPLATE_PLACEHOLDERS_05);
  assert.equal(sdkTemplatePlaceholdersFor("0.5.1"), SDK_TEMPLATE_PLACEHOLDERS_05);
  assert.equal(sdkTemplatePlaceholdersFor("0.4.43"), SDK_TEMPLATE_PLACEHOLDERS);
  assert.equal(sdkTemplatePlaceholdersFor("0.5.0"), null);
  assert.equal(sdkTemplatePlaceholdersFor(null), null);
});

test("0.5 knows {totalBeforeShipping} and {slot.*}; 0.4 knows neither", () => {
  assert.equal(isKnownCartPlaceholder("totalBeforeShipping", "0.5.2"), true);
  assert.equal(isKnownCartPlaceholder("slot.unitNumber", "0.5.2"), true);
  assert.equal(isKnownCartPlaceholder("totalBeforeShipping", "0.4.43"), false);
  assert.equal(isKnownCartPlaceholder("slot.unitNumber", "0.4.43"), false);
  for (const name of ["package.name", "bundle.price", "toggle.name", "quantity", "step", "qty", "shippingDiscountAmount"]) {
    assert.equal(isKnownCartPlaceholder(name, "0.5.2"), false, `${name} is not a 0.5 placeholder`);
    assert.equal(isKnownCartPlaceholder(name, "0.4.43"), true, `${name} is a 0.4 placeholder`);
  }
});

test("0.5.2: tokens in a cart summary <template>, a slot <template> and a data-next-order-items row template: pass", () => {
  const body = [
    '<div data-next-cart-summary><template><p>{subtotal} {totalBeforeShipping}</p><div data-summary-lines><template><p>{item.name} {line.price}</p></template></div></template></div>',
    '<template id="slot-tpl"><span>{slot.unitNumber} {item.name}</span></template><div data-next-bundle-selector data-next-bundle-slot-template-id="slot-tpl"></div>',
    '<div data-next-order-items data-item-template-id="row"></div><div id="row"><span>{item.lineTotal}</span></div>',
  ].join("");
  assert.deepEqual(rowsOf("0.5.2", body), PASS);
  assert.deepEqual(rowsOf("0.5.1", body), PASS);
});

test("0.5.2: what 0.4 substituted live and 0.5 does not is no longer owned", () => {
  // data-next-cart-items is removed in 0.5: its row is raw text.
  assert.deepEqual(rowsOf("0.5.2", "<ul data-next-cart-items><li>{item.name}</li></ul>"), [{ key: "{item.name}", result: "warning", reason_code: "live_token" }]);
  assert.deepEqual(rowsOf("0.4.43", "<ul data-next-cart-items><li>{item.name}</li></ul>"), [{ key: "page", result: "pass", reason_code: null }]);
  // Quantity controls only listen for clicks in 0.5: {quantity} stays as written.
  const control = '<button data-next-quantity="increase">+ {quantity}</button>';
  assert.equal(rowsOf("0.4.43", control)[0].result, "pass");
  assert.deepEqual(rowsOf("0.5.2", control).map((row) => [row.result, row.reason_code]), [["review", "unknown_brace"]]);
  // {package.*} has no 0.5 renderer.
  assert.deepEqual(rowsOf("0.5.2", "<p>{package.name}</p>").map((row) => [row.result, row.reason_code]), [["review", "unknown_brace"]]);
  // 0.5 has no quantity-text renderer: every {qty} form stays as written, inside the old owner or not.
  for (const body of ["<span data-next-quantity-text>{qty*2} bottles</span>", "<span>{qty+1}</span>", "<span>{qty-1}</span>", "<span>{qty}</span>"]) {
    assert.deepEqual(rowsOf("0.5.2", body).map((row) => [row.result, row.reason_code]), [["review", "unknown_brace"]], body);
  }
  assert.equal(rowsOf("0.4.43", "<span data-next-quantity-text>{qty*2} bottles</span>")[0].result, "pass");
});

test("0.5.2: a live known 0.5 token: warning (live_token)", () => {
  assert.deepEqual(rowsOf("0.5.2", "<p>{totalBeforeShipping}</p>"), [{ key: "{totalBeforeShipping}", result: "warning", reason_code: "live_token" }]);
});

test("0.5.0 (no {totalBeforeShipping}): unexercised (sdk_pin_unverified)", () => {
  assert.deepEqual(rowsOf("0.5.0", "<template>{subtotal}</template>"), [{ key: "page", result: "unexercised", reason_code: "sdk_pin_unverified" }]);
});
