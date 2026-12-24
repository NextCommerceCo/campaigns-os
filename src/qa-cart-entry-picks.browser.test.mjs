// Real-browser proof for what a --select-package pick changes on the page. The
// landing page's own checkout button is pressed although the pick hid it or drew
// it anew, and never another one. A checkout places no order while the pick is
// not in the cart. The other cases of the cart entry step are in
// qa-cart-entry.browser.test.mjs and qa-cart-entry-steps.browser.test.mjs.

import test from "node:test";
import assert from "node:assert/strict";

import {
  chromiumAvailable,
  guideCheckout,
  orderedLines,
  runFixture,
  runMultiStep,
  selectTopologies,
  stepsByName,
  threeStepTopologies,
  TIER,
} from "./qa-cart-entry-fixtures.mjs";

const available = await chromiumAvailable();
const browserTest = available ? test : test.skip;
if (!available) {
  test.skip("Playwright Chromium is unavailable; browser-backed cart-entry proof skipped (run `npm run qa:install-browser`)", () => {});
}

browserTest("select → checkout, a pick that takes a link above the button off the page: the button itself is pressed, not the offer below it", async () => {
  const cards = TIER("one", [{ packageId: 1, quantity: 1 }]).replace('"2"', '"1"') + TIER("two", [{ packageId: 2, quantity: 1 }]);
  const select = (html) => html
    .replace(/<div class="card[^]*<\/div>/, `<a id="sizes" href="#sizes">Sizes</a>${cards}`)
    .replace("</main>", `<a href="/x/checkout/?forcePackageId=9">Buy a case</a>
      <script>document.querySelectorAll(".card")[1].addEventListener("click", () => document.getElementById("sizes").remove());</script>$&`);
  const { steps, server } = await runMultiStep("select-bundle-entry", selectTopologies, { "select-package": "2" }, { select });
  assert.equal(stepsByName(steps).entered_via_landing.evidence.control_text, "Checkout now");
  assert.deepEqual(orderedLines(server), [[["Package 2", 1]]]);
});

// Another offer's link comes to lie where the button was, and another offer's
// button with the same address is on the page all along. On the checkout and the
// receipt such a control is another page's.
const CASE = '<a href="/x/checkout/?forcePackageId=9">Buy a case</a>';
const SAME_ADDRESS = '<button data-next-action="checkout" data-next-url="/x/checkout/" onclick="next.swapCart([{ packageId: 9, quantity: 3 }])">Buy three cases</button>';
const REDRAWN = '<button data-next-action="checkout" data-next-url="/x/checkout/">Checkout now</button>';
const OTHER_TEXT = REDRAWN.replace("Checkout now", "Buy 3 bottles");
const PICTURE = '<a href="/x/checkout/"><img alt="Checkout" width="200" height="60" style="float:left" src="data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27/%3E"></a>';
const LINK = '<a href="/x/checkout/">Checkout now</a>';
const ICON = (button) => button.replace(/>(.*)</, ' aria-label="$1"><svg width="90" height="30"></svg><');
const WIDGET = `<pay-later></pay-later><script>customElements.define("pay-later", class extends HTMLElement {
  connectedCallback() { this.attachShadow({ mode: "open" }).innerHTML = '<a href="#terms">Pay later</a>'; } });</script>`;
const SHOW_BY_SCROLL = `{ const box = document.getElementById("buy").lastChild;
  new IntersectionObserver((seen) => { if (seen[0].isIntersecting) box.style.visibility = ""; }).observe(box); }`;
const PICK_FROM_ADDRESS = '<script>if (location.search === "?pack=two") document.querySelectorAll(".card")[1].classList.add("next-selected");</script>';
const START_AGAIN = `<a href="/x/checkout/" onclick="next.swapCart([{ packageId: 9, quantity: 3 }])">Start again</a>`;
for (const [name, onPick, lines, buttons = `$&</div>${SAME_ADDRESS}`] of [
  ["takes the button away and draws it anew a moment later: the new one is pressed", `buy.innerHTML = '${CASE}'; setTimeout(() => { buy.innerHTML += '${REDRAWN}'; }, 1500);`, [[["Package 2", 1]]]],
  ["holds the button back and then draws it anew with another text: the new one is pressed", `buy.firstChild.disabled = true; setTimeout(() => { buy.innerHTML = '${CASE}${OTHER_TEXT}'; }, 1500);`, [[["Package 2", 1]]]],
  ["hides the button for a moment: it is waited for", "buy.firstChild.hidden = true; setTimeout(() => { buy.firstChild.hidden = false; }, 1500);", [[["Package 2", 1]]]],
  ["hides the button for a moment and shows another offer's meanwhile: it is waited for", "buy.firstChild.hidden = true; buy.lastChild.hidden = false; setTimeout(() => { buy.firstChild.hidden = false; }, 1500);", [[["Package 2", 1]]], `$&${SAME_ADDRESS.replace("<button", "$& hidden")}</div>`],
  ["disables the button and shows one that says something else in its place: the step stops, and no order starts", "buy.firstChild.disabled = true; setTimeout(() => { buy.firstChild.hidden = true; buy.lastChild.hidden = false; }, 1500);", [], `$&${OTHER_TEXT.replace("<button", "$& hidden")}</div>${SAME_ADDRESS}`],
  ["draws the button anew with another text, below the other offer's: the step stops, and no order starts", `buy.innerHTML = '${SAME_ADDRESS}${OTHER_TEXT}';`, [], `$&${SAME_ADDRESS}</div>`],
  ["draws the button anew below the other offer's, which gets another text: the step stops, and no order starts", `buy.innerHTML = '${SAME_ADDRESS.replace("three", "3")}${REDRAWN}';`, [], `$&${SAME_ADDRESS}</div>`],
  ["takes an icon button away, shows another offer's and then draws its own anew: the new one is pressed", "const own = buy.firstChild; buy.lastChild.hidden = false; own.remove(); setTimeout(() => buy.prepend(own.cloneNode(true)), 1500);", [[["Package 2", 1]]], `${ICON(REDRAWN)}${ICON(SAME_ADDRESS).replace("<button", "$& hidden")}</div>`],
  ["draws the button anew below the other offer's: the new one is pressed", `buy.innerHTML = '${CASE}'; buy.nextElementSibling.insertAdjacentHTML("afterend", '${REDRAWN}');`, [[["Package 2", 1]]]],
  ["loads the page again, with the pick in its address: the button there is pressed", 'location.search = "?pack=two";', [[["Package 2", 1]]], `$&</div>${SAME_ADDRESS}${PICK_FROM_ADDRESS}`],
  ["switches a link off by its href and then draws it anew: the new one is pressed", `buy.firstChild.removeAttribute("href"); setTimeout(() => { buy.innerHTML = '${LINK}'; }, 1500);`, [[["Package 2", 1]]], `${LINK}</div>`],
  ["changes nothing, on a page with a link in a web component above the button: the button is pressed", "", [[["Package 2", 1]]], `${WIDGET}$&</div>`],
  ["changes nothing, on a page that shows the button once it is scrolled to: the button is pressed", "", [[["Package 2", 1]]], `<p style="height:3000px"></p><div style="visibility:hidden">$&</div></div><script>${SHOW_BY_SCROLL}</script>`],
  ["draws the button anew and shows it once it is scrolled to: the new one is pressed", `buy.lastChild.outerHTML = '<div style="visibility:hidden">${REDRAWN}</div>'; ${SHOW_BY_SCROLL}`, [[["Package 2", 1]]], `<p style="height:3000px"></p><div>$&</div></div>${SAME_ADDRESS}`],
  ["draws a link around a floated picture anew, and one nobody could see is gone: it is pressed", "buy.innerHTML = buy.firstChild.outerHTML;", [[["Package 2", 1]]], `${PICTURE}${PICTURE.replace("float:left", "$&;visibility:hidden")}</div><p style="clear:both">`],
  ["hides the button and shows its twin a moment later: the twin is pressed", "buy.firstChild.hidden = true; setTimeout(() => { buy.lastChild.hidden = false; }, 1500);", [[["Package 2", 1]]], `$&${REDRAWN.replace("<button", "$& hidden")}</div>${SAME_ADDRESS}`],
  ["takes the button and the other offer's away and shows the hidden copy of both: the button in the copy is pressed", "buy.nextElementSibling.hidden = false; buy.remove();", [[["Package 2", 1]]], `$&${SAME_ADDRESS}</div><div hidden>${REDRAWN}${SAME_ADDRESS}</div>`],
  ["hides the button for a moment and swaps the other offer's for its twin: it is waited for", "buy.firstChild.hidden = buy.nextElementSibling.hidden = true; buy.nextElementSibling.nextElementSibling.hidden = false; setTimeout(() => { buy.firstChild.hidden = false; }, 1500);", [[["Package 2", 1]]], `$&</div>${SAME_ADDRESS}${SAME_ADDRESS.replace("<button", "$& hidden")}`],
  ["hides the button for a moment and gives the other offer's its address: it is waited for", `buy.firstChild.hidden = true; buy.nextElementSibling.setAttribute("data-next-url", "/x/checkout/"); setTimeout(() => { buy.firstChild.hidden = false; }, 1500);`, [[["Package 2", 1]]], `$&</div>${SAME_ADDRESS.replace('url="/x/checkout/', "$&?offer=case")}`],
  ["takes the button away and opens the checkout itself: the step stops, and no order starts", `buy.innerHTML = '${CASE}'; setTimeout(() => { location.href = "/x/checkout/?forcePackageId=9:1"; }, 1500);`, [], `${LINK}</div>`],
  ["draws the button anew with another text and shows it once it is scrolled to, below another offer's that stays hidden: the new one is pressed", `buy.lastChild.outerHTML = '<div hidden>${SAME_ADDRESS}</div><div style="visibility:hidden">${OTHER_TEXT}</div>'; ${SHOW_BY_SCROLL}`, [[["Package 2", 1]]], `<p style="height:3000px"></p><div>$&</div></div>`],
  ["holds the button back and then opens another page with one like it: the step stops, and no order starts", 'buy.firstChild.disabled = true; setTimeout(() => { location.href = "/x/receipt/"; }, 1500);', [], "$&</div>"],
  ["disables the button for good: the step stops, and no order starts", "buy.firstChild.disabled = true;", []],
  ["shows another offer's button and draws its own anew: the new one is pressed", "buy.firstChild.hidden = false; buy.lastChild.replaceWith(buy.lastChild.cloneNode(true));", [[["Package 2", 1]]], `${SAME_ADDRESS.replace("<button", "$& hidden")}$&</div>`],
  ["draws the button anew with another text and shows another offer's with the old one: the step stops, and no order starts", `buy.firstChild.outerHTML = '${OTHER_TEXT}'; buy.lastChild.hidden = false;`, [], `$&${SAME_ADDRESS.replace("<button", "$& hidden").replace("Buy three cases", "Checkout now")}</div>`],
  ["hides the button for good and gives another offer's link with the same text its address: the step stops, and no order starts", 'buy.firstChild.hidden = true; buy.lastChild.href = "/x/checkout/";', [], `${LINK}<a onclick="next.swapCart([{ packageId: 9, quantity: 3 }])">Checkout now</a></div>`],
  ["takes the button away for good: the step stops, and no order starts", `buy.innerHTML = '${CASE}';`, []],
  ["takes the button away for good and draws the other offer's anew: the step stops, and no order starts", `buy.innerHTML = '${CASE}'; buy.nextElementSibling.replaceWith(buy.nextElementSibling.cloneNode(true));`, []],
  ["loads the page again, and only the other offer's button is there: the step stops, and no order starts", 'location.search = "?pack=two";', [], `$&</div>${SAME_ADDRESS}<script>if (location.search === "?pack=two") document.getElementById("buy").innerHTML = '${CASE}';</script>`],
]) {
  browserTest(`select → checkout, a pick that ${name}`, async () => {
    const cards = TIER("one", [{ packageId: 1, quantity: 1 }]).replace('"2"', '"1"') + TIER("two", [{ packageId: 2, quantity: 1 }]);
    const script = `<script>document.querySelectorAll(".card")[1].addEventListener("click", () => { const buy = document.getElementById("buy"); ${onPick} });</script>`;
    const select = (html) => html.replace(/<div class="card[^]*<\/div>/, cards).replace(/<a href=.*<\/a>/, "").replace(/<button.*<\/button>/, `<div id="buy">${buttons}${script}`);
    const checkout = (html) => html.replace("</main>", `${START_AGAIN}$&`);
    const receipt = (html) => html.replace("</main>", `${SAME_ADDRESS.replace("Buy three cases", "Checkout now")}$&`);
    const { steps, server } = await runMultiStep("select-bundle-entry", selectTopologies, { "select-package": "2" }, { select, checkout, receipt });
    const { status, error } = stepsByName(steps).entered_via_landing;
    assert.deepEqual([status, orderedLines(server)], [lines.length ? "ok" : "failed", lines], error);
    if (!lines.length) assert.match(error, /^cart_entry_control_missing: "Checkout now" is gone, hidden or disabled after the pick, and no button with the same address clearly took its place/);
  });
}

// A checkout with a second selector, whose pick waits for a button of its own.
// Clicking its card leaves the cart as it was, with package 1 in it.
const waitingCard = (more = "") => `<section data-next-bundle-selector data-next-selector-id="extra" data-next-selection-mode="select">
  <div class="card" data-next-bundle-card data-next-bundle-id="extra" data-next-bundle-items='[{"packageId":2,"quantity":1}]'${more}>1 more</div></section>`;
const packageCard = (more = "") => `<div class="card" data-next-bundle-card data-next-package-id="2"${more}>1 more</div>`;
const swapLater = (packageId) => ` onclick="setTimeout(() => next.swapCart([{ packageId: ${packageId}, quantity: 1 }]), 1500)"`;
const deferredOption = `<div data-next-selector="extra" data-next-defer><div data-next-option="none" data-next-items="9">None</div><div data-next-option="extra" data-next-items="2">1 more</div></div>`;
const inCart = (quantity) => `next.swapCart([{ packageId: 2, quantity: ${quantity} }])`;
const formOpener = `<button type="button" data-next-action="add-to-cart" onclick="${inCart(1)}; document.querySelector('form').style.display = ''">Add to cart</button>`;
const formShut = (html) => html.replace("<form data-fixture-checkout>", '<form data-fixture-checkout style="display:none">');
// The starters park the form beside the screen until its button is pressed.
const formParked = (html) => html
  .replace("</style>", ".checkout-form--reveal:not(.is-revealed) [data-checkout-reveal-panel] { position: absolute; left: -99999px }</style>")
  .replace("<form data-fixture-checkout>", `<div class="checkout-form--reveal"><button type="button" data-checkout-reveal-trigger onclick="${inCart(1)}; this.parentNode.classList.add('is-revealed')">Add to cart</button><div data-checkout-reveal-panel>$&`)
  .replace("</form>", "$&</div></div>");

// A pay button that shows once the page has filled the cart again.
const payHidden = (html) => html.replace('<button type="submit">', '<button type="submit" hidden>');
const refill = `<script>addEventListener("input", () => setTimeout(() => {
  next.swapCart([{ packageId: 1, quantity: 1 }]); document.querySelector("[type=submit]").hidden = false; }, 4000), { once: true });</script>`;
const codeBoxWithPick = `<script>addEventListener("input", () => setTimeout(() => {
  ${inCart(1)}; document.querySelector("form > button").insertAdjacentHTML("beforebegin", '<input name="promo_code"><button onclick="event.preventDefault()">Apply</button>');
}, 4000), { once: true });</script>`;
const third = (card) => card.replaceAll('"extra"', '"third"').replace('"packageId":2', '"packageId":3');
// A card whose pick the SDK puts in the cart at once.
const plainCard = third(waitingCard()).replace(' data-next-selection-mode="select"', "");
// Two kits with package 7 in both, and a page script that fills the cart.
const kits = (sevens) => ["extra", "third"].map((id, index) => waitingCard().replaceAll('"extra"', `"${id}"`)
  .replace("[{", `[{"packageId":7,"quantity":1},{`).replace('"packageId":2', `"packageId":${index + 2}`)).join("")
  + `<script>addEventListener("click", () => next.swapCart([[7, ${sevens}], [2, 1], [3, 1]].map(([packageId, quantity]) => ({ packageId, quantity }))));</script>`;
// Two SDK 0.5 selectors whose options kept one older bundle id.
const slots = [2, 3].map((id) => `<div data-next-selector="slot${id}" data-next-defer><div data-next-option="none" data-next-items="9">None</div>
  <div data-next-option="one" data-next-bundle-id="standard" data-next-items="${id}" onclick="next.swapCart([{ packageId: ${id}, quantity: 1 }])">1 more</div></div>`).join("");
for (const [name, markup, refusal, page = (html) => html, picks = "2", bought = [["Package 2", 1]]] of [
  ["waits for a button of its own (an older selector)", waitingCard(), "the cart holds 1:1 and not the pick of"],
  ["waits for a button of its own (a data-next-defer selector)", deferredOption, "the cart holds 1:1 and not the pick of"],
  ["comes into the cart twice", waitingCard(` onclick="${inCart(2)}"`), "the cart holds 2:2 and not the pick of"],
  ["is pushed out of the cart by the next one", waitingCard(swapLater(2)) + third(waitingCard(swapLater(3))), "the cart holds 3:1 and not the pick of", undefined, "2,3"],
  ["pushes the one beside it, which does not wait, out of the cart", plainCard + waitingCard(swapLater(2)), 'the cart holds 2:1 and not the pick of [data-next-bundle-id="third"]', undefined, "3,2"],
  ["is pushed out of the cart while the pay button is still hidden", waitingCard(` onclick="${inCart(1)}"`) + refill, "the cart holds 1:1 and not the pick of", payHidden],
  ["is no longer marked as waiting once it is clicked", deferredOption.replace('option="extra"', `$& onclick="setTimeout(() => this.parentNode.removeAttribute('data-next-defer'))"`), "the cart holds 1:1 and not the pick of"],
  ["also serves the next item, and is no longer marked as waiting then", deferredOption.replace('items="2"', 'items="2,3"').replace('option="extra"', `$& onclick="setTimeout(() => this.parentNode.removeAttribute('data-next-defer'))"`)
    + '<script>addEventListener("input", () => next.swapCart([{ packageId: 1, quantity: 1 }]), { once: true });</script>', "the cart holds 1:1 and not the pick of", undefined, "2,3"],
  ["has the bundle id of the next one's, in older selectors", waitingCard() + third(waitingCard()).replace('bundle-id="third"', 'bundle-id="extra"')
    + '<script>addEventListener("click", () => next.swapCart([{ packageId: 3, quantity: 1 }]));</script>', "the cart holds 3:1 and not the pick of", undefined, "2,3"],
  ["waits, on a kit that gets the click meant for the package's own card below it", `<div data-next-bundle-selector data-next-selection-mode="select">${packageCard(' data-next-bundle-id="kit" data-next-bundle-items=\'[{"packageId":2,"quantity":1},{"packageId":7,"quantity":1}]\'')}</div><div data-next-bundle-selector>${packageCard(' data-next-quantity="1"')}</div>`, "the cart holds 1:1 and not the pick of", (html) => html.replace('"2">3 bottles', '"3">3 bottles')],
  ["has the older bundle id of the next one's", slots, "the cart holds 3:1 and not the pick of", undefined, "2,3"],
  ["shares a package with the next one's, and one unit is missing", kits(1), "the cart holds 2:1, 3:1, 7:1 and not the pick of", undefined, "extra,third"],
  ["has a card that says nothing about what it sells", waitingCard().replace('id="extra" data-next-bundle-items=\'[{"packageId":2,"quantity":1}]', 'id="1" data-next-bundle-items=\'[]'), '[data-next-bundle-id="1"] names no package', undefined, "1"],
  ["stands beside a card that says nothing about what it sells", plainCard.replace('[{"packageId":3,"quantity":1}]', "[]") + waitingCard(` onclick="${inCart(1)}"`), '[data-next-bundle-id="third"] names no package', undefined, "third,2"],
  ["cannot be looked up in the cart", `${waitingCard(` onclick="${inCart(1)}"`)}<script>addEventListener("load", () => { delete window.nextDebug; });</script>`, "the cart's lines cannot be read to find the pick of"],
  ["shares a package with the next one's", kits(2), null, undefined, "extra,third", [["Package 7", 2], ["Package 2", 1], ["Package 3", 1]]],
  ["is put in the cart by the page's own script", waitingCard(swapLater(2)), null],
  ["is put in the cart beside the one that does not wait", plainCard + waitingCard(' onclick="next.swapCart([3, 2].map((packageId) => ({ packageId, quantity: 1 })))"'), null, undefined, "3,2", [["Package 3", 1], ["Package 2", 1]]],
  ["is put in the cart as a code box comes above a plain pay button", waitingCard() + codeBoxWithPick, null, (html) => guideCheckout(html)],
  ["is put in the cart by the button that opens the form", waitingCard() + formOpener, null, formShut],
  ["is put in the cart by the button that brings the parked form on screen", waitingCard(), null, formParked],
]) {
  browserTest(`checkout-selector with --select-package, a card whose pick ${name}: ${refusal ? "the step fails, and no order starts" : "it is ordered"}`, async () => {
    const checkout = (html) => page(html).replace("<aside", `${markup}$&`);
    const { steps, assertion, server } = await runFixture("checkout-selector", { edit: { checkout }, args: { "select-package": picks } });
    const { error } = steps.find((entry) => entry.status === "failed") || {};
    assert.deepEqual([orderedLines(server), assertion.status], refusal ? [[], "fail"] : [[bought], "pass"], error || assertion.actual);
    if (!refusal) return;
    assert.ok(stepsByName(steps).order_submitted.error?.startsWith(`--select-package ${picks}: ${refusal}`), error);
    assert.equal(assertion.evidence.order_creation.classification, "not_created");
    assert.equal(assertion.evidence.order_creation.submissions_reserved, 0);
  });
}

// A pick that waits, on the first page of a split checkout.
for (const [name, script, expected] of [
  ["the step's form puts in the cart: it is ordered", '<script>addEventListener("submit", () => next.swapCart([{ packageId: 2, quantity: 1 }]), true);</script>', [[["Package 2", 1]]]],
  ["nothing puts in the cart: it stops before the order", "", []],
]) {
  browserTest(`three-step with --select-package, a waiting pick that ${name}`, async () => {
    const options = '<div data-next-selector="extra" data-next-defer><div data-next-option="none" data-next-items="9">None</div><div data-next-option="extra" data-next-items="2">2 bottles</div></div>';
    const information = (html) => html.replace("<form", `${options}${script}$&`);
    const { result, steps, server } = await runMultiStep("three-step-checkout", threeStepTopologies, { "select-package": "2" }, { information });
    const { status, actual } = result.assertions.find((entry) => entry.id === "browser-test-order:checkout");
    assert.deepEqual([status, orderedLines(server)], [expected.length ? "pass" : "fail", expected], actual);
    if (!expected.length) assert.match(stepsByName(steps).order_submitted.error, /^--select-package 2: the cart holds 1:1 and not the pick of/);
  });
}
