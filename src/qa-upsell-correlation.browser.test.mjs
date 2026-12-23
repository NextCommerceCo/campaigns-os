// Real-browser proof for the accepted-upsell proof when an upsell mutation's
// body loads late (campaigns-os#505). Each case serves the fixtures under
// fixtures/qa-upsell-correlation/ from a local HTTP server and drives the
// actual `runBrowserTestOrders` entry point through Playwright Chromium: the
// same code path `qa run --test-order` takes.
//
// 1. Two upsell steps, on separate pages (/x/upsell-a/ then /x/upsell-b/, a
//    client-side stepper), post to the same order-upsells URL. Step A's body
//    is held until step B posts, so it lands during B's wait for B's own late
//    body. It must not be taken as B's.
// 2. A single accept whose body never loads and that nothing reads back is
//    unverified. The order the run reports must not read as verified.
// 3. An earlier step's mutation whose waiter expired answers only after this
//    step's click. This step's waiter must not take it as its own response.
// 4. The accept's order upsell POST is redirected (307). The step is judged
//    from the redirect chain's final response, a late final body is matched
//    to the step by the chain's root request, and a chain with no final
//    response is not taken as answered (campaigns-os#516).
// 5. On SDK 0.5 markup the order has to gain what the picked option sells, at
//    its quantity and nothing else, also on a page that keeps older package
//    ids. When the accept's reply is lost as the page changes, the order is
//    read again to decide that.
//
// Chromium is not part of `npm ci --ignore-scripts`, so the file skips when it
// cannot launch locally. The browser CI lane requires Chromium.

import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

import { __qaBrowserTestHooks as hooks, runBrowserTestOrders } from "./qa-browser.mjs";
import { summarizePurchaseProof } from "./qa-verdict.mjs";

const FIXTURES = new URL("../fixtures/qa-upsell-correlation/", import.meta.url).pathname;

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

// `steps` are the offer letters the stepper shows; `receiptReadBack` is
// whether the receipt reads the order back. Every upsell mutation answers 201
// headers at once and holds its body: the previous one's body is released
// when the next mutation arrives, and the last one's never.
async function serveFixture({ steps, receiptReadBack, holdMutationBody = true }) {
  const orders = [];
  const upsellPosts = [];
  const held = [];
  const server = createServer(async (request, response) => {
    const url = new URL(request.url, "http://localhost");
    const send = (status, body, type = "text/html; charset=utf-8") => {
      response.writeHead(status, { "content-type": type });
      response.end(body);
    };
    const upsells = /^\/api\/v1\/orders\/([^/]+)\/upsells\/$/.exec(url.pathname);
    if (request.method === "POST" && upsells) {
      for await (const chunk of request) void chunk;
      const order = orders.find((candidate) => candidate.ref_id === upsells[1]);
      const letter = steps[upsellPosts.length] || "x";
      upsellPosts.push(Date.now());
      // The earlier mutation's body lands now, while this one waits.
      const previous = held.pop();
      if (previous) previous.end(`${JSON.stringify(previous.body)}\n`);
      order.lines.push({ product_title: `Add-on ${letter.toUpperCase()}`, quantity: 1, is_upsell: true, price_incl_tax: "12.00" });
      const body = structuredClone(order);
      if (!holdMutationBody) return send(201, JSON.stringify(body), "application/json");
      setTimeout(() => {
        response.writeHead(201, { "content-type": "application/json" });
        response.write(" ");
        held.push({ end: (text) => response.end(text), body });
      }, previous ? 300 : 0);
      return undefined;
    }
    if (request.method === "POST" && url.pathname === "/api/v1/orders/") {
      for await (const chunk of request) void chunk;
      const order = {
        ref_id: `ref-${orders.length + 1}`,
        number: `${1000 + orders.length + 1}`,
        is_test: true,
        currency: "USD",
        total_incl_tax: "19.00",
        lines: [{ product_title: "Package 1", quantity: 1, is_upsell: false, price_incl_tax: "19.00" }],
      };
      orders.push(order);
      return send(201, JSON.stringify(order), "application/json");
    }
    const detail = /^\/api\/v1\/orders\/([^/]+)\/$/.exec(url.pathname);
    if (request.method === "GET" && detail) {
      const order = orders.find((candidate) => candidate.ref_id === detail[1]);
      return order ? send(200, JSON.stringify(order), "application/json") : send(404, "{}", "application/json");
    }
    if (url.pathname === "/shim.js") return send(200, await readFile(join(FIXTURES, "shim.js")), "text/javascript");
    if (url.pathname === "/x/checkout/") return send(200, await readFile(join(FIXTURES, "checkout.html")));
    if (/^\/x\/upsell-[a-z]\/$/.test(url.pathname)) {
      let html = (await readFile(join(FIXTURES, "upsell.html"), "utf8")).replace("__STEPS__", steps.join(","));
      // Keep the happy response's document alive so Chromium retains its
      // body. Held-body cases still exercise real document navigation.
      if (!holdMutationBody) html = html
        .replace("}).then(function (response) {", "}).then(async function (response) { var order = await response.json();")
        .replace('location.href = "/x/receipt/?ref_id=" + encodeURIComponent(ref);', `
          history.pushState(null, "", "/x/receipt/?ref_id=" + encodeURIComponent(ref));
          document.body.innerHTML = '<h1>Thank you</h1><div data-next-order-items class="order-has-items">' + order.lines.map(function (line) { return '<div data-next-order-item>' + line.product_title + ' x' + line.quantity + '</div>'; }).join('') + '</div>';
        `);
      return send(200, html);
    }
    if (url.pathname === "/x/receipt/") {
      const order = orders.find((candidate) => candidate.ref_id === url.searchParams.get("ref_id"));
      const rows = (order?.lines || []).map((line) => `<div data-next-order-item>${line.product_title} x${line.quantity}</div>`).join("");
      return send(200, (await readFile(join(FIXTURES, "receipt.html"), "utf8"))
        .replace("__READ_BACK__", receiptReadBack ? "yes" : "no")
        .replace("__ROWS__", rows));
    }
    return send(404, "not found");
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  return {
    base,
    orders,
    upsellPosts,
    close: () => new Promise((resolve) => {
      server.closeAllConnections?.();
      server.close(resolve);
    }),
  };
}

function topologies(base, steps) {
  const offerUrl = (index) => (index < steps.length ? `${base}/x/upsell-${steps[index]}/` : `${base}/x/receipt/`);
  const pages = [
    { page_id: "checkout", page_type: "checkout", order: 1, url: `${base}/x/checkout/`, expected_next_url: offerUrl(0) },
    ...steps.map((letter, index) => ({
      page_id: `upsell-${letter}`,
      page_type: "upsell",
      order: index + 2,
      url: offerUrl(index),
      expected_accept_url: offerUrl(index + 1),
      expected_decline_url: offerUrl(index + 1),
    })),
    { page_id: "receipt", page_type: "receipt", order: steps.length + 2, url: `${base}/x/receipt/` },
  ];
  return [{ funnel_id: "default", funnel_name: "Default", pages }];
}

// --analytics-settle 250: the fixtures fire no analytics tag and push no
// dl_purchase, so the 5 s default would wait after the receipt, and again
// for a purchase event, for nothing these cases read.
async function runFixture({ steps, receiptReadBack, stepTimeoutMs, holdMutationBody = true }) {
  const server = await serveFixture({ steps, receiptReadBack, holdMutationBody });
  const path = steps.map(() => "accept").join("-");
  try {
    const result = await runBrowserTestOrders(topologies(server.base, steps), {
      "test-order": path,
      "step-timeout-ms": stepTimeoutMs,
      "order-timeout-ms": 150000,
      "browser-timeout": 10000,
      "analytics-settle": 250,
    }, `qa-upsell-correlation-${path}`);
    const assertion = result.assertions.find((entry) => entry.id === `browser-test-order:${path}`);
    return { result, order: result.orders[0], assertion, server };
  } finally {
    await server.close();
  }
}

const available = await chromiumAvailable();
const browserTest = available ? test : test.skip;
if (!available) {
  test.skip("Playwright Chromium is unavailable; browser-backed upsell correlation proof skipped (run `npm run qa:install-browser`)", () => {});
}

browserTest("a readable successful mutation remains verified after raw-body removal", { timeout: 150000 }, async () => {
  const { order, assertion } = await runFixture({ steps: ["a"], receiptReadBack: false, stepTimeoutMs: 18000, holdMutationBody: false });
  const step = order.upsell_steps[0];
  assert.equal(step.api_response_body_read?.outcome, "available");
  assert.equal(step.api_response_order_body, undefined);
  assert.equal(step.late_evidence, undefined, "a successful response must not trigger recovery waits");
  assert.equal(step.verification.accepted_upsell_line_present, true);
  assert.equal(assertion.status, "pass", assertion.actual);
  assert.equal(order.verification.verified, true);
});

browserTest("an earlier upsell step's body landing during the next step's wait is not taken as that step's late body", { timeout: 150000 }, async () => {
  const { order, assertion, server } = await runFixture({ steps: ["a", "b"], receiptReadBack: true, stepTimeoutMs: 25000 });

  assert.equal(server.orders.length, 1, "exactly one order was posted");
  assert.equal(server.upsellPosts.length, 2, "each step posted the order upsell mutation once");
  const [stepA, stepB] = order.upsell_steps;
  assert.equal(stepA.api_response_body_read?.timed_out, true, "step A's body read hit the bound");
  assert.ok(["timed_out", "read_failed"].includes(stepB.api_response_body_read?.outcome), "step B must have no usable mutation body, rather than just an attempted read");
  // Step A's body (base line and A's line, no B line) landed while step B
  // waited. Judged as B's, it reads "no new upsell line" and fails B.
  assert.equal(stepB.late_evidence?.source, "order_read_back", `step B was judged from ${stepB.late_evidence?.source}`);
  assert.equal(stepB.verification.accepted_upsell_line_present, true);
  assert.equal(assertion.status, "pass", assertion.actual);
});

browserTest("an accepted upsell nothing could verify is not reported as a verified order", { timeout: 150000 }, async () => {
  const { order, assertion, server } = await runFixture({ steps: ["a"], receiptReadBack: false, stepTimeoutMs: 18000 });

  assert.equal(server.orders.length, 1, "exactly one order was posted: an unverified upsell is not re-run");
  assert.equal(server.upsellPosts.length, 1);
  assert.equal(order.upsell_steps[0].late_evidence?.source, "none");
  assert.equal(assertion.status, "manual_review", assertion.actual);
  assert.match(assertion.actual, /accepted upsell unverified/);
  // What a reader of the order alone sees.
  assert.equal(order.verification.accepted_upsell_line_present, null);
  assert.notEqual(order.verification.verified, true, "an order whose accepted upsell is unverified is not a verified order");
  assert.equal(summarizePurchaseProof({ verdict: { test_orders: [order] } }).orders_verified, 0);
  assert.equal(summarizePurchaseProof({ verdict: { test_orders: [order] } }).orders_created, 1);
});

// Step A's request is posted on load and held; step B's click posts; the
// server then answers A first and B 200ms later. Both carry a marker body.
async function serveStaleWaiter() {
  const REF = "FIXTUREREF6";
  const posts = [];
  let heldA = null;
  const server = createServer(async (request, response) => {
    const url = new URL(request.url, "http://localhost");
    if (request.method === "POST" && url.pathname === `/api/v1/orders/${REF}/upsells/`) {
      let raw = "";
      for await (const chunk of request) raw += chunk;
      const { offer } = JSON.parse(raw || "{}");
      posts.push(offer);
      const answer = () => {
        response.writeHead(201, { "content-type": "application/json" });
        response.end(JSON.stringify({ ref_id: REF, offer }));
      };
      if (offer === "a") {
        heldA = answer;
        return undefined;
      }
      heldA?.();
      setTimeout(answer, 200);
      return undefined;
    }
    response.writeHead(200, { "content-type": "text/html; charset=utf-8" });
    return response.end(await readFile(join(FIXTURES, "stale-waiter.html")));
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  return {
    url: `http://127.0.0.1:${server.address().port}/x/upsell-b/?ref_id=${REF}`,
    posts,
    close: () => new Promise((resolve) => {
      server.closeAllConnections?.();
      server.close(resolve);
    }),
  };
}

browserTest("an earlier step's mutation answering after this step's click is not taken as this step's response", { timeout: 60000 }, async () => {
  const server = await serveStaleWaiter();
  const { chromium } = await import("playwright");
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.goto(server.url, { waitUntil: "load" });
    // A's request is in flight before this step's click.
    for (let waited = 0; server.posts.length < 1 && waited < 5000; waited += 50) await page.waitForTimeout(50);
    assert.deepEqual(server.posts, ["a"], "step A's mutation was posted before step B's click");

    const step = await hooks.clickUpsellPath(page, "accept");

    assert.deepEqual(server.posts, ["a", "b"]);
    assert.equal(step.api_response_seen, true, "step B's own response is still taken");
    assert.equal(step.api_response_status, 201);
    assert.equal(step.api_response_order_body?.offer, "b", `step B took the response to offer ${step.api_response_order_body?.offer}`);
  } finally {
    await browser.close();
    await server.close();
  }
});

// The order upsell POST answers 307 to a relay URL outside the order-upsells
// pattern, and the browser re-posts there. `final` is how the relay answers:
// "prompt" (201 with the order body), "late" (201 headers at once, the body
// only after the bounded read gave up), or "drop" (the connection is reset,
// so the redirect chain has no final response). `relay` overrides the relay
// path, to put it outside every URL pattern the event capture logs.
async function serveRedirect({ final, relay = null }) {
  const REF = "FIXTUREREF7";
  const relayPath = relay || `/api/v1/orders/${REF}/upsells-relay/`;
  const hops = [];
  const server = createServer(async (request, response) => {
    const url = new URL(request.url, "http://localhost");
    if (request.method === "POST" && url.pathname === `/api/v1/orders/${REF}/upsells/`) {
      for await (const chunk of request) void chunk;
      hops.push("upsells");
      response.writeHead(307, { location: relayPath });
      return response.end();
    }
    if (request.method === "POST" && url.pathname === relayPath) {
      let raw = "";
      for await (const chunk of request) raw += chunk;
      hops.push("relay");
      if (final === "drop") return request.socket.destroy();
      const body = JSON.stringify({ ref_id: REF, offer: JSON.parse(raw || "{}").offer, hop: "final" });
      response.writeHead(201, { "content-type": "application/json" });
      if (final === "prompt") return response.end(body);
      response.write(" ");
      setTimeout(() => response.end(body), hooks.RESPONSE_BODY_READ_TIMEOUT_MS + 1500);
      return undefined;
    }
    response.writeHead(200, { "content-type": "text/html; charset=utf-8" });
    return response.end(await readFile(join(FIXTURES, "redirect.html")));
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  return {
    url: `http://127.0.0.1:${server.address().port}/x/upsell-b/?ref_id=${REF}`,
    hops,
    close: () => new Promise((resolve) => {
      server.closeAllConnections?.();
      server.close(resolve);
    }),
  };
}

async function withRedirectPage(final, run, { relay = null } = {}) {
  const server = await serveRedirect({ final, relay });
  const { chromium } = await import("playwright");
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    const events = hooks.captureCheckoutEvents(page);
    await page.goto(server.url, { waitUntil: "load" });
    await run({ page, events, server });
  } finally {
    await browser.close();
    await server.close();
  }
}

browserTest("a redirected order upsell mutation is judged from the redirect chain's final response", { timeout: 60000 }, async () => {
  await withRedirectPage("prompt", async ({ page, server }) => {
    const step = await hooks.clickUpsellPath(page, "accept");

    assert.deepEqual(server.hops, ["upsells", "relay"], "the browser followed the 307 and re-posted");
    assert.equal(step.api_response_seen, true);
    assert.equal(step.api_response_status, 201, `step took the HTTP ${step.api_response_status} hop`);
    assert.equal(step.api_response_order_body?.hop, "final");
    assert.equal(step.api_response_order_body?.offer, "b");
  });
});

browserTest("a redirected mutation's late body is matched to this step by the root of its redirect chain", { timeout: 90000 }, async () => {
  await withRedirectPage("late", async ({ page, events }) => {
    const responseIndexBefore = events.responses.length;
    const step = await hooks.clickUpsellPath(page, "accept");

    assert.equal(step.api_response_status, 201, `step took the HTTP ${step.api_response_status} hop`);
    assert.equal(step.api_response_body_read?.timed_out, true, "the final hop's body read hit the bound");
    const late = await hooks.waitForLateUpsellEvidence(events, {
      responseIndexBefore,
      mutationRequest: step[hooks.REQUEST_IDENTITY] || null,
      mutationRespondedAt: step.mutation_responded_at,
      initialLineItems: [],
      expectedItems: [],
      timeoutMs: 10000,
    });
    assert.equal(late.source, "late_upsell_body");
    assert.equal(late.body?.hop, "final");
    assert.equal(late.body?.offer, "b");
  });
});

browserTest("a redirected mutation's late body is captured even when the relay URL is outside the logged URL patterns", { timeout: 90000 }, async () => {
  await withRedirectPage("late", async ({ page, events }) => {
    const responseIndexBefore = events.responses.length;
    const step = await hooks.clickUpsellPath(page, "accept");

    assert.equal(step.api_response_status, 201, `step took the HTTP ${step.api_response_status} hop`);
    const late = await hooks.waitForLateUpsellEvidence(events, {
      responseIndexBefore,
      mutationRequest: step[hooks.REQUEST_IDENTITY] || null,
      mutationRespondedAt: step.mutation_responded_at,
      initialLineItems: [],
      expectedItems: [],
      timeoutMs: 10000,
    });
    assert.equal(late.source, "late_upsell_body");
    assert.equal(late.body?.hop, "final");
  }, { relay: "/relay/final/" });
});

// No hop of the chain is ever the answer, so the watch waits out its whole
// bound: the 10 s click and 20 s mutation timeouts in production, 2 s each
// here. The 307 lands within milliseconds of the click, well inside either.
browserTest("a redirected mutation with no final response is not taken as answered", { timeout: 90000 }, async () => {
  await withRedirectPage("drop", async ({ page, server }) => {
    const step = await hooks.clickUpsellPath(page, "accept", { clickTimeoutMs: 2000, mutationTimeoutMs: 2000 });

    // Chromium may retry the reset relay post; no attempt answers it.
    assert.equal(server.hops[0], "upsells");
    assert.ok(server.hops.slice(1).length >= 1 && server.hops.slice(1).every((hop) => hop === "relay"), server.hops.join(","));
    assert.equal(step.api_response_seen, false, `step took the HTTP ${step.api_response_status} hop as the mutation's answer`);
    assert.equal(step.api_response_status, null);
    assert.equal(step.api_response_order_body, null);
    assert.equal(step[hooks.REQUEST_IDENTITY], undefined, "no request identity to match a late body against");
  });
});

// Two offers on their own pages, each selling its own package. The decline
// on offer A navigates only after `declineDelayMs` (never, when negative).
// Every order upsell POST adds the posted package's line to the order.
const OFFER_PACKAGES = Object.freeze({ a: "7", b: "8" });

// `bump` adds a checkout order bump line, persisted with is_upsell: true, for
// the same product offer A sells.
async function serveSlowDecline({ declineDelayMs, bump = false }) {
  const orders = [];
  const upsellPosts = [];
  const server = createServer(async (request, response) => {
    const url = new URL(request.url, "http://localhost");
    const send = (status, body, type = "text/html; charset=utf-8") => {
      response.writeHead(status, { "content-type": type });
      response.end(body);
    };
    const upsells = /^\/api\/v1\/orders\/([^/]+)\/upsells\/$/.exec(url.pathname);
    if (request.method === "POST" && upsells) {
      let raw = "";
      for await (const chunk of request) raw += chunk;
      const order = orders.find((candidate) => candidate.ref_id === upsells[1]);
      const packageId = String(JSON.parse(raw || "{}").package_id || "");
      const letter = Object.keys(OFFER_PACKAGES).find((key) => OFFER_PACKAGES[key] === packageId) || "x";
      upsellPosts.push(letter);
      order.lines.push({ product_title: `Add-on ${letter.toUpperCase()}`, quantity: 1, is_upsell: true, price_incl_tax: "12.00" });
      return send(201, JSON.stringify(order), "application/json");
    }
    if (request.method === "POST" && url.pathname === "/api/v1/orders/") {
      for await (const chunk of request) void chunk;
      const order = {
        ref_id: `ref-${orders.length + 1}`,
        number: `${1000 + orders.length + 1}`,
        is_test: true,
        currency: "USD",
        total_incl_tax: "19.00",
        lines: [
          { product_title: "Package 1", quantity: 1, is_upsell: false, price_incl_tax: "19.00" },
          ...(bump ? [{ product_title: "Add-on A", quantity: 1, is_upsell: true, price_incl_tax: "12.00" }] : []),
        ],
      };
      orders.push(order);
      return send(201, JSON.stringify(order), "application/json");
    }
    const detail = /^\/api\/v1\/orders\/([^/]+)\/$/.exec(url.pathname);
    if (request.method === "GET" && detail) {
      const order = orders.find((candidate) => candidate.ref_id === detail[1]);
      return order ? send(200, JSON.stringify(order), "application/json") : send(404, "{}", "application/json");
    }
    if (url.pathname === "/shim.js") return send(200, await readFile(join(FIXTURES, "shim.js")), "text/javascript");
    if (url.pathname === "/x/checkout/") return send(200, await readFile(join(FIXTURES, "checkout.html")));
    const offer = /^\/x\/upsell-([ab])\/$/.exec(url.pathname);
    if (offer) {
      const letter = offer[1];
      return send(200, (await readFile(join(FIXTURES, "offer.html"), "utf8"))
        .replaceAll("__LETTER__", letter.toUpperCase())
        .replaceAll("__PACKAGE__", OFFER_PACKAGES[letter])
        .replace("__NEXT__", letter === "a" ? "/x/upsell-b/" : "/x/receipt/")
        .replace("__DECLINE_DELAY__", String(letter === "a" ? declineDelayMs : 0)));
    }
    if (url.pathname === "/x/receipt/") {
      const order = orders.find((candidate) => candidate.ref_id === url.searchParams.get("ref_id"));
      const rows = (order?.lines || []).map((line) => `<div data-next-order-item>${line.product_title} x${line.quantity}</div>`).join("");
      return send(200, (await readFile(join(FIXTURES, "receipt.html"), "utf8")).replace("__READ_BACK__", "yes").replace("__ROWS__", rows));
    }
    return send(404, "not found");
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  return {
    base: `http://127.0.0.1:${server.address().port}`,
    orders,
    upsellPosts,
    close: () => new Promise((resolve) => {
      server.closeAllConnections?.();
      server.close(resolve);
    }),
  };
}

async function runSlowDecline({ declineDelayMs, bump = false, path = "decline-accept", browserTimeoutMs = 10000 }) {
  const server = await serveSlowDecline({ declineDelayMs, bump });
  try {
    const result = await runBrowserTestOrders(topologies(server.base, ["a", "b"]), {
      "test-order": path,
      "step-timeout-ms": 40000,
      "order-timeout-ms": 150000,
      "browser-timeout": browserTimeoutMs,
      "analytics-settle": 250,
    }, `qa-upsell-slow-decline-${path}`);
    const assertion = result.assertions.find((entry) => entry.id === `browser-test-order:${path}`);
    return { order: result.orders[0], assertion, server };
  } finally {
    await server.close();
  }
}

browserTest("decline-accept waits for the decline to reach the next offer before it accepts, so the second offer is the one bought", { timeout: 150000 }, async () => {
  // Longer than the settle waits between steps, shorter than the page wait.
  const { order, assertion, server } = await runSlowDecline({ declineDelayMs: 6000 });

  assert.deepEqual(server.upsellPosts, ["b"], `the accept posted offer ${server.upsellPosts.join(",")}`);
  assert.deepEqual(server.orders[0].lines.filter((line) => line.is_upsell).map((line) => line.product_title), ["Add-on B"]);
  assert.match(order.upsell_steps[1].offer_url, /\/x\/upsell-b\//);
  assert.equal(assertion.status, "pass", assertion.actual);
});

browserTest("a decline that never reaches the declared next offer fails the path by name, inside the step budget, without clicking on", { timeout: 150000 }, async () => {
  // The page wait (60 s) is longer than the step budget (40 s): the wait must
  // stop in time to report why, not end as a generic step timeout.
  const started = Date.now();
  const { assertion, server } = await runSlowDecline({ declineDelayMs: -1, browserTimeoutMs: 60000 });

  assert.deepEqual(server.upsellPosts, [], "the accept was not clicked on the declined offer");
  assert.equal(assertion.status, "fail", assertion.actual);
  assert.match(assertion.actual, /step 1: the page did not reach http:\/\/127\.0\.0\.1:\d+\/x\/upsell-b\/? within \d+ms after the decline; the browser was still on http:\/\/127\.0\.0\.1:\d+\/x\/upsell-a\//);
  assert.doesNotMatch(assertion.actual, /timed out/);
  assert.ok(Date.now() - started < 120000);
});

for (const path of ["decline-accept", "decline-decline"]) {
  browserTest(`${path} passes when a checkout bump line already carries the declined offer's product`, { timeout: 150000 }, async () => {
    const { assertion } = await runSlowDecline({ declineDelayMs: 0, bump: true, path });
    assert.equal(assertion.status, "pass", assertion.actual);
  });
}

// An SDK 0.5 offer page (a selector and the buttons that name it) with a small
// stand-in for the SDK: it loads the order on arrival, its model lists the
// picked option's lines, and the accept posts them and opens data-next-go. `posts` makes the page send other
// lines than the ones picked. With `replyLost` it leaves at once, before the
// reply's body is there; otherwise it stays long enough for QA to read it.
// `oldMarkup` is what a converted page keeps: the older package id in each option.
// `holds` is an order the page still has from before.
const sdk05Offer = ({ posts = null, replyLost = false, oldMarkup = false, sells = 7, next = "/x/receipt/", holds = null }) => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>One more thing</title></head>
<body>
  <div data-next-selector="offer">
    <div data-next-option="one" data-next-items="${sells}"><p${oldMarkup ? ` data-next-package-id="${sells}"` : ""}>1 more</p></div>
    <div data-next-option="two" data-next-items="${sells}x2" data-next-selected><p${oldMarkup ? ` data-next-package-id="${sells}"` : ""}>2 more</p></div>
  </div>
  <button data-next-action="acceptUpsell" data-next-selector-id="offer" data-next-go="${next}">Add to my order</button>
  <button data-next-action="skipUpsell" data-next-selector-id="offer" data-next-go="${next}">No thanks</button>
  <script>
    const order = "/api/v1/orders/" + (${JSON.stringify(holds)} || new URLSearchParams(location.search).get("ref_id")) + "/";
    const headers = { authorization: "example-key" };
    const picked = document.querySelector("[data-next-option][data-next-selected]").getAttribute("data-next-items").split(",")
      .map((item) => item.split("x").map(Number)).map(([package_id, quantity = 1]) => ({ package_id, quantity }));
    window.next = { query: async (path) => (path === "selector.offer.lines" ? picked : undefined) };
    document.querySelector('[data-next-action="acceptUpsell"]').addEventListener("click", async (event) => {
      const response = await fetch(order + "upsells/", {
        method: "POST",
        headers: { ...headers, "content-type": "application/json" },
        body: JSON.stringify({ lines: ${JSON.stringify(posts)} || picked }),
      });
      if (!${replyLost}) await response.json().then(() => new Promise((done) => setTimeout(done, 500)));
      location.href = event.target.getAttribute("data-next-go") + location.search;
    });
    Promise.all([fetch("/campaigns.apps/packages/"), fetch(order, { headers })])
      .then(() => document.documentElement.setAttribute("data-next-ready", ""));
  </script>
</body></html>`;

// `charged` is what the order API adds instead of the posted lines; with
// `readable` false it no longer answers for the order once it has. A path of
// two accepts meets a second offer, whose reply is never lost. With `older` the
// store has an order already, and the offer pages still hold that one; the
// checkout then stays long enough for QA to read the new one's reply.
async function runSdk05Offer({ charged = null, posts = null, replyLost = false, readable = true, oldMarkup = false, older = false, path = "accept" }) {
  const letters = path.split("-").map((_, index) => "ab"[index]);
  const titles = { 7: "Serum", 9: "Protection" };
  const orders = [];
  const placeOrder = () => orders.push({
    ref_id: `ref-${orders.length + 1}`,
    number: `${1000 + orders.length + 1}`,
    is_test: true,
    currency: "USD",
    total_incl_tax: "19.00",
    lines: [{ product_title: "Package 1", product_sku: "PACKAGE-1", quantity: 1, is_upsell: false, price_incl_tax: "19.00" }],
  });
  if (older) placeOrder();
  const holds = older ? orders[0].ref_id : null;
  const reads = [];
  const server = createServer(async (request, response) => {
    const url = new URL(request.url, "http://localhost");
    const send = (status, body, type = "text/html; charset=utf-8") => {
      response.writeHead(status, { "content-type": type });
      response.end(body);
    };
    const json = (status, body) => send(status, JSON.stringify(body), "application/json");
    let raw = "";
    for await (const chunk of request) raw += chunk;
    const [, ref, upsells] = /^\/api\/v1\/orders\/(?:([^/]+)\/(upsells\/)?)?$/.exec(url.pathname) || [];
    const order = orders.find((candidate) => candidate.ref_id === ref);
    if (request.method === "POST" && upsells) {
      const lost = replyLost && !order.lines.some((line) => line.is_upsell);
      for (const { package_id, quantity } of charged || JSON.parse(raw).lines) {
        order.lines.push({ product_title: titles[package_id], product_sku: `PACKAGE-${package_id}`, quantity, is_upsell: true, price_incl_tax: "12.00" });
      }
      if (!lost) return json(201, order);
      response.writeHead(201, { "content-type": "application/json" });
      return response.write(" ");
    }
    if (request.method === "POST" && url.pathname === "/api/v1/orders/") {
      placeOrder();
      return json(201, orders.at(-1));
    }
    if (order) {
      const added = order.lines.some((line) => line.is_upsell);
      if (added) reads.push(request.headers.authorization);
      return added && !readable ? json(503, {}) : json(200, order);
    }
    if (url.pathname === "/campaigns.apps/packages/") {
      return json(200, { packages: [1, 7, 9].map((id) => ({ ref_id: id, qty: 1, name: titles[id] || "Package 1", product_sku: `PACKAGE-${id}` })) });
    }
    if (url.pathname === "/shim.js") {
      const shim = await readFile(join(FIXTURES, "shim.js"), "utf8");
      return send(200, older ? shim.replace(/location\.href = (.*);/, "setTimeout(() => { location.href = $1; }, 500);") : shim, "text/javascript");
    }
    if (url.pathname === "/x/checkout/") return send(200, await readFile(join(FIXTURES, "checkout.html")));
    if (url.pathname === "/x/upsell-a/") return send(200, sdk05Offer({ posts, replyLost, oldMarkup, holds, next: letters.length > 1 ? "/x/upsell-b/" : "/x/receipt/" }));
    if (url.pathname === "/x/upsell-b/") return send(200, sdk05Offer({ sells: 9, holds }));
    if (url.pathname === "/x/receipt/") {
      const rows = orders.at(-1).lines.map((line) => `<div data-next-order-item>${line.product_title} x${line.quantity}</div>`).join("");
      return send(200, (await readFile(join(FIXTURES, "receipt.html"), "utf8")).replace("__READ_BACK__", "no").replace("__ROWS__", rows));
    }
    return send(404, "not found");
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  try {
    const result = await runBrowserTestOrders(topologies(`http://127.0.0.1:${server.address().port}`, letters), {
      "test-order": path,
      "step-timeout-ms": 18000,
      "order-timeout-ms": 150000,
      "browser-timeout": 10000,
      "analytics-settle": 250,
    }, "qa-upsell-sdk-05-offer");
    return {
      step: result.orders[0].upsell_steps[0],
      order: result.orders[0],
      assertion: result.assertions.find((entry) => entry.id === `browser-test-order:${path}`),
      placed: orders.length,
      orders,
      reads,
    };
  } finally {
    server.closeAllConnections?.();
    await new Promise((resolve) => server.close(resolve));
  }
}

const ACCEPTED_ONE_SERUM = [{ package_id: 7, quantity: 1 }];
const PICKED = [{ package_id: 7, quantity: 2 }];
const PROTECTION = [{ package_id: 9, quantity: 1 }];
const OTHER_THAN_PICKED = /accepted upsell package\(s\) 7 x2 not found in the upsell line\(s\) the order gained: /;

browserTest("SDK 0.5: an accept passes when the picked option is charged, and fails when another item or quantity is", { timeout: 150000 }, async () => {
  const [right, otherItem, otherQuantity, otherPosted] = await Promise.all([
    runSdk05Offer({}),
    runSdk05Offer({ charged: PROTECTION }),
    runSdk05Offer({ charged: ACCEPTED_ONE_SERUM }),
    // The page itself sends something else than the option it shows as picked.
    runSdk05Offer({ posts: PROTECTION }),
  ]);
  assert.equal(right.assertion.status, "pass", right.assertion.actual);
  assert.equal(right.step.verification.accepted_upsell_line_present, true);
  assert.equal(right.step.api_response_body_read?.outcome, "available");
  assert.deepEqual(right.reads, [], "a reply that was read needs no second look at the order");
  for (const [run, gained] of [[otherItem, "Protection x1"], [otherQuantity, "Serum x1"], [otherPosted, "Protection x1"]]) {
    assert.equal(run.assertion.status, "fail", run.assertion.actual);
    assert.match(run.assertion.actual, OTHER_THAN_PICKED);
    assert.ok(run.assertion.actual.includes(gained), run.assertion.actual);
    assert.equal(run.step.verification.accepted_upsell_line_present, false);
  }
});

browserTest("SDK 0.5: an accept that also charges another item fails, whether its reply was read or lost", { timeout: 150000 }, async () => {
  const charged = [...PICKED, ...PROTECTION];
  const [read, lost] = await Promise.all([runSdk05Offer({ charged }), runSdk05Offer({ charged, replyLost: true })]);
  for (const run of [read, lost]) {
    assert.equal(run.assertion.status, "fail", run.assertion.actual);
    assert.match(run.assertion.actual, /the order also gained Protection x1, which the accepted offer does not list/);
    assert.equal(run.step.verification.accepted_upsell_line_present, false);
  }
  assert.equal(read.step.late_evidence, undefined);
  assert.equal(lost.step.late_evidence?.source, "order_read_back");
});

browserTest("SDK 0.5: an accept on a page that keeps older package ids is judged by the option that was picked", { timeout: 150000 }, async () => {
  const [right, oneUnit] = await Promise.all([
    runSdk05Offer({ oldMarkup: true }),
    runSdk05Offer({ oldMarkup: true, charged: ACCEPTED_ONE_SERUM }),
  ]);
  assert.equal(right.assertion.status, "pass", right.assertion.actual);
  assert.equal(oneUnit.assertion.status, "fail", oneUnit.assertion.actual);
  assert.match(oneUnit.assertion.actual, OTHER_THAN_PICKED);
});

// The first accept's line turns up only with the second's.
browserTest("SDK 0.5: an accept is not blamed for the line of an earlier one that nothing could verify", { timeout: 150000 }, async () => {
  const { order, assertion } = await runSdk05Offer({ path: "accept-accept", replyLost: true, readable: false });
  assert.deepEqual(order.upsell_steps.map((step) => step.verification.accepted_upsell_line_present), [null, true]);
  assert.equal(order.receipt_line_items.filter((line) => line.is_upsell).length, 2);
  assert.equal(assertion.status, "manual_review", assertion.actual);
  assert.match(assertion.actual, /accepted upsell unverified/);
});

browserTest("SDK 0.5: offer pages that still hold an older order fail by name, and the path stops before it is charged again", { timeout: 150000 }, async () => {
  const { order, orders, assertion } = await runSdk05Offer({ path: "accept-accept", older: true });
  assert.equal(assertion.status, "fail", assertion.actual);
  assert.match(assertion.actual, /step 1: .*the accept went to another order than the one this checkout created/);
  assert.equal(order.ref_id, "ref-2", "the order this checkout created is the one that is judged");
  assert.equal(order.receipt_line_items.filter((line) => line.is_upsell).length, 0);
  assert.deepEqual(orders.map(({ lines }) => lines.filter((line) => line.is_upsell).length), [1, 0]);
});

browserTest("SDK 0.5: when the accept's reply is lost as the page changes, the order is read again to decide", { timeout: 150000 }, async () => {
  const [right, otherItem, unreadable] = await Promise.all([
    runSdk05Offer({ replyLost: true }),
    runSdk05Offer({ replyLost: true, charged: PROTECTION }),
    runSdk05Offer({ replyLost: true, readable: false }),
  ]);
  for (const run of [right, otherItem, unreadable]) {
    assert.notEqual(run.step.api_response_body_read?.outcome, "available", "the accept's own reply was lost");
    assert.deepEqual(run.reads, ["example-key"], "the order was read once, with the key the accept was sent with");
    assert.equal(run.placed, 1);
    assert.ok(!JSON.stringify(run.order).includes("example-key"), "the key is not in the recorded order");
  }
  assert.equal(right.step.late_evidence?.source, "order_read_back");
  assert.equal(right.assertion.status, "pass", right.assertion.actual);
  assert.equal(otherItem.step.late_evidence?.source, "order_read_back_missing_line");
  assert.equal(otherItem.assertion.status, "fail", otherItem.assertion.actual);
  assert.match(otherItem.assertion.actual, OTHER_THAN_PICKED);
  // Without an answer nothing is known, and nothing is claimed.
  assert.equal(unreadable.step.late_evidence?.source, "none");
  assert.equal(unreadable.assertion.status, "manual_review", unreadable.assertion.actual);
  assert.match(unreadable.assertion.actual, /accepted upsell unverified/);
});
