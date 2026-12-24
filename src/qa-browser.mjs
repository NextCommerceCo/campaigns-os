import { launchPackageChromium, PLAYWRIGHT_INSTALL_HINT } from "./browser-launch.mjs";
import { invocationPrefixFor } from "./install-mode.mjs";
import { dirname as installModeDirname, resolve as installModeResolve } from "node:path";
import { fileURLToPath as installModeFileUrl } from "node:url";
const PACKAGE_ROOT = installModeResolve(installModeDirname(installModeFileUrl(import.meta.url)), "..");
import { createHash } from "node:crypto";
import { runWithDeadline } from "./deadline.mjs";
import { PLACEHOLDER_TEXT_ASSERTION_SUFFIX, SEVERITY, STATUS } from "./qa-verdict.mjs";
import { contrastToolkit } from "./contrast.mjs";
import { boundedPolishDeadline } from "./polish-deadline.mjs";
import { generatedTextRenders } from "./polish-readability.mjs";
import {
  analyticsCaptureError,
  projectAnalyticsCaptureError,
} from "./qa-analytics-errors.mjs";
import { attachAnalyticsCapture, diffAnalyticsParity } from "./qa-analytics-parity.mjs";
import { assessAnalyticsInventory } from "./qa-analytics-correctness.mjs";
import { redactPersisted, redactUrlQueriesInText, redactUrlQuery } from "./qa-url-privacy.mjs";
import { TRACKING_ADDED_BOUND_MS, TRACKING_OBSERVATION, createTrackingRun, trackingQaAssertion } from "./qa-tracking-params.mjs";
import { CONTENT_PARAM_LIMITS, runContentParamChecks } from "./qa-content-params.mjs";
import { createPolicyLinkBudget, hasPolicyLinkFields, readPageAnchors, runPolicyLinkChecks } from "./qa-policy-links.mjs";
import { vendorBeaconLedgerFor, withVendorBeaconRouting } from "./qa-vendor-beacons.mjs";
import {
  canonicalHttpUrl,
  commonTestOrderPaths,
  commonTestOrderPlan,
  fullTestOrderPaths,
  OFFER_PAGE_TYPES,
  checkoutPathPages,
  checkoutStepPages,
  findPaymentPage,
  isCheckoutStepTopologyPage,
  pageAtUrl,
  paymentPagesForTopology,
  remainingActionDisposition,
  resolveTestOrderTopology,
  terminalAtUrl,
  testOrderPathClicks,
} from "./qa-test-order-topology.mjs";
import {
  CART_ENTRY_CODES,
  CART_ENTRY_ADD_SELECTOR,
  CART_ENTRY_BUNDLE_CARD_SELECTOR,
  CART_ENTRY_CHECKOUT_BUTTON_SELECTOR,
  CART_ENTRY_CONTROL_SELECTOR,
  cartEntryHrefFor,
  CART_ENTRY_ROUTE_ATTRIBUTE,
  CART_ENTRY_SCRIPT_CONTROL_SELECTOR,
  CART_ENTRY_STEP,
  assessCartBeforeSubmit,
  cartHoldsItems,
  cartEmptyMessage,
  cartEntryControlsScript,
  checkoutSelectionSurfaceScript,
  chooseCartEntryControl,
  codedError,
  isCartEntryCode,
  resolveCartEntryPage,
  sdkCartSnapshotScript,
  sdkCartUnitsScript,
  SLOT_VARIANT_DROPDOWN_ROW_SELECTOR,
  SLOT_VARIANT_DROPDOWN_TOGGLE_SELECTOR,
  SLOT_VARIANT_FIELD_SELECTOR,
  SLOT_VARIANT_SELECT_SELECTOR,
  slotVariantKey,
  slotVariantLabel,
  slotVariantStepScript,
  summarizeSelectionSurface,
  UNDECLARED_ROUTE_ATTRIBUTES,
} from "./qa-cart-entry.mjs";
import { ORDER_BUMP_PROBE_INPUT, orderBumpEvidenceScript } from "./qa-order-bump.mjs";
import { assessPurchaseDataLayer, expectedOrderReferences, purchaseDataLayerAssertion, purchaseDataLayerProbe } from "./qa-purchase-data-layer.mjs";
import { declaredOrderBumps, declaredSelectorTiers } from "./commercial-journey.mjs";
import { isSdkApiRequest, sentKeyAssertions } from "./qa-binding-evidence.mjs";
import { CHECKOUT_FORM_SELECTOR, SDK_05_ERROR_ATTRIBUTE, SDK_05_ERROR_VALUES, SDK_05_READY_ATTRIBUTE, SDK_05_UPSELL_ACTIONS, checkoutFieldSelector, checkoutFieldSelectors } from "./campaign-cart-05.mjs";
import {
  RESIDUE_PAGE_TYPES,
  clearedPaymentChromeAssets,
  demoAssetConfig,
  forbiddenComputedColors,
  normalizeCssColor,
  paletteResidueStyleChecks,
  paymentChromeArtifacts,
  paymentChromeAssetHashes,
  placeholderTextResidueConfig,
  placeholderTextResidueMatches,
  referencedDemoAssetBasenames,
  summarizePlaceholderTerms,
  withoutHiddenPaymentLogos,
} from "./template-brand-contract.mjs";

const DEFAULT_BROWSER_TIMEOUT_MS = 30000;
const DEFAULT_SETTLE_TIMEOUT_MS = 5000;
// How long a page that loads the Campaign Cart SDK gets to finish rendering
// before QA reads it. Network idle is not enough: on a slow SDK boot the
// settle wait hits its cap while the card iframes, the shipping country select
// and the upsell price block are still unmounted, and the read then reports
// faults the page does not have (0 px card fields, sdk_not_ready, a missing
// country select, a CTA still hidden under data-next-await).
const SDK_DISPLAY_READY_TIMEOUT_MS = 15000;
// How often a bounded wait re-reads the page (a data layer push, a price row).
const PAGE_READ_POLL_MS = 100;
const DEFAULT_STEP_TIMEOUT_MS = 45000;
const DEFAULT_ORDER_TIMEOUT_MS = 240000;
// Grace on the outer race so per-step timeouts get first chance to record cleanly.
const ORDER_TIMEOUT_GRACE_MS = 5000;
const HOSTED_CHECKOUT_PATH = "/accounts/complete-order/";
const DEFAULT_TEST_CARD = "6011111111111117";
const DEFAULT_TEST_CVV = "123";
const DEFAULT_TEST_EXP_MONTH = "12";
const DEFAULT_TEST_EXP_YEAR = "2030";
// The card number and CVV iframes, matched by id prefix because each id ends
// in a per-load suffix. SDK 0.4.40 and earlier mount Spreedly's iFrame v1
// (spreedly-number-frame-1234); 0.4.41 mounts the Spreedly Checkout SDK fields
// that NEXT's payments.29next.com/js/v1/payment.js loads
// (spreedly-hosted-number-oujmii2uzjk). A page carries one generation or the
// other, and each frame holds a single text input. fillPaymentFields refuses
// by name unless exactly one number frame and one CVV frame match, so a page
// mounting both generations, or two forms, fails at the card step instead of
// on whichever frame happens to come first.
// The card and CVV host elements: the 0.4.x field, the 0.5 data-next-field
// slot, or the Spreedly id either SDK gives the mount.
const CARD_NUMBER_HOST = `${checkoutFieldSelector("cc-number")}, #spreedly-number`;
const CVV_HOST = `${checkoutFieldSelector("cvv")}, #spreedly-cvv`;
const CARD_NUMBER_FRAME = 'iframe[id^="spreedly-number-frame"], iframe[id^="spreedly-hosted-number"]';
const CARD_CVV_FRAME = 'iframe[id^="spreedly-cvv-frame"], iframe[id^="spreedly-hosted-cvv"]';
// Typing the card is read back and retried this many times in all before the
// card step fails by name.
const CARD_TYPE_ATTEMPTS = 3;
// How long the card step waits for the SDK to report the card fields ready.
const CARD_READY_TIMEOUT_MS = 15000;
const DEFAULT_MAX_TEST_ORDERS = 6;
// Planned-path ids listed in a refused --max-test-orders message before the
// remainder is counted rather than printed.
const PLANNED_PATH_LIST_LIMIT = 40;
// Stable fallback customer email for test orders. Two intents, deliberately split:
//
// (b) STABILITY — Test Orders use global test cards that bypass the gateway and
// create no transactions, but the resulting Customer/user record is NOT deletable.
// Every run must therefore reuse ONE address rather than mint a unique one (which
// would litter the customer list). Hence a single stable default, never per-run.
//
// (a) DELIVERABILITY — a test order STILL fires the store's transactional Order
// Confirmation email to this address (confirmed against the platform's published
// test-order behavior: only third-party tracking postbacks are suppressed for test
// orders, not the native receipt — there is even a configurable 0-10 min send delay
// so post-sale upsells fold into one confirmation). `.test` is an RFC 6761 reserved
// TLD that never resolves, so the ESP HARD-BOUNCES it against the *store's* sending
// reputation. Acceptable for low-volume self-QA, but harmful at the volume internal/
// agency runs reach across many merchant stores — those runs MUST set --test-email
// or CAMPAIGNS_OS_QA_TEST_EMAIL to a real monitored inbox (one stable, deliverable
// address, injected at runtime by the private operator skill).
//
// Do NOT "fix" the bounce by hardcoding a real inbox HERE. This is a public package:
// no real domain can be responsibly baked in (it would receive strangers' test
// receipts; RFC 2606 example.* domains are equally undeliverable), and the private-
// string guard bans the internal one by design. The trade-off is intentional —
// public default = stable + unroutable, deliverability is opt-in at runtime. Swapping
// in a real address silently re-breaks both intent (a) and the public/private boundary.
const DEFAULT_QA_TEST_EMAIL = "qa-test@campaigns-os.test";
const SDK_DEBUGGER_PAGE_TYPES = Object.freeze(["checkout", "upsell", "downsell", "thankyou", "receipt"]);
const ORDER_UPSELLS_RESPONSE_PATTERN = /\/api\/v1\/orders\/[^/?#]+\/upsells\/?(?:[?#].*)?$/i;
const ORDER_CREATE_RESPONSE_PATTERN = /\/api\/v1\/orders\/?(?:[?#].*)?$/i;
// The persisted-order READ-BACK: one order addressed by id, as opposed to the
// create endpoint above. Anchored exactly like its siblings — the trailing
// slash is OPTIONAL and a querystring still matches. Requiring the slash here
// (as three hand-rolled copies of this pattern used to) means a server that
// omits it produces no read-back at all: the order is read, the runner does not
// see it, and recovery can never clear a blocker it actually re-verified.
const ORDER_DETAIL_RESPONSE_PATTERN = /\/api\/v1\/orders\/[^/?#]+\/?(?:[?#].*)?$/i;
// Cart CREATE only. Anchored like the order patterns so a querystring still
// matches while sibling endpoints (notably /api/v1/carts/calculate/) do not —
// a repricing call is not evidence that a cart was created.
const CART_CREATE_RESPONSE_PATTERN = /\/api\/v1\/carts\/?(?:[?#].*)?$/i;

export async function runBrowserChecks(topologies, args = {}, options = {}) {
  const browser = await launchChromium(args);
  const contextOptions = {
    viewport: viewportFromArgs(args),
    extraHTTPHeaders: args["auth-cookie"] ? { Cookie: String(args["auth-cookie"]) } : undefined,
  };
  const context = await browser.newContext(contextOptions);

  try {
    const assertions = [];
    // Policy links (options.spec campaign.store_*): one {read, anchors} entry
    // per page visit, filled by the page checks, and the one run budget every
    // anchor read and the probes draw on.
    const policyLinks = Array.isArray(options.qcResults) && hasPolicyLinkFields(options.spec) ? { pages: [], budget: createPolicyLinkBudget() } : null;
    for (const topology of topologies) {
      for (const page of topology.pages) {
        assertions.push(...await runPageBrowserChecks(context, page, args, options, policyLinks));
      }
    }
    // Content parameters (options.spec analytics.params.content), after the
    // page checks: every load in its own fresh context with the same options,
    // closed after the load. The rows go to options.qcResults; their verdict
    // assertions join the page checks'. options.contentParamLimits is an
    // in-process test seam (never set from argv) that can only tighten the
    // leg's CONTENT_PARAM_LIMITS, so a test of the budget or the readiness
    // wait need not sit through the production bound.
    if (Array.isArray(options.qcResults)) {
      const contentParams = await runContentParamChecks({
        topologies,
        spec: options.spec,
        newContext: () => browser.newContext(contextOptions),
        withQueryParam,
        limits: contentParamLimitsFrom(options.contentParamLimits),
      });
      options.qcResults.push(...contentParams.rows);
      assertions.push(...contentParams.assertions);
    }
    // Policy links, after the page checks: presence from the anchors each
    // visit read, availability from one header-only probe per distinct
    // configured URL.
    if (policyLinks) {
      const policyLinkResults = await runPolicyLinkChecks({ spec: options.spec, pages: policyLinks.pages, budget: policyLinks.budget });
      options.qcResults.push(...policyLinkResults.rows);
      assertions.push(...policyLinkResults.assertions);
    }
    return assertions;
  } finally {
    await context.close().catch(() => {});
    await browser.close().catch(() => {});
  }
}

export async function runBrowserTestOrders(topologies, args = {}, runId = "local", options = {}) {
  // The Checkout (the page that takes payment) on the first entry path, never
  // the first page typed checkout: on a split checkout that is step 1 (#641).
  const checkoutPage = findPaymentPage(topologies);
  if (!checkoutPage?.url) {
    const coverage = upsellActionCoverageAssertion({ topologies, orders: [], checkoutPage });
    return {
      orders: [],
      receiptAnalytics: { plannedPlanIds: [], attempts: [] },
      journeyAnalytics: { plannedPlanIds: [], attempts: [] },
      assertions: [assertion({
        id: "browser-test-order:checkout",
        family: "browser-test-order",
        page: checkoutPage || { page_id: "checkout" },
        status: STATUS.FAIL,
        severity: SEVERITY.BLOCKER,
        expected: "checkout page URL",
        actual: "missing",
      }), ...(coverage ? [coverage] : [])],
    };
  }

  // Resolve topology and enforce the accidental-flood cap before launching a
  // browser. Choosing exhaustive proof must never spend browser work only to
  // discover that the operator needs to raise --max-test-orders.
  const plans = testOrderPlans(args["test-order"], topologies, args);
  enforceTestOrderLimit(plans, args);
  const orderPathPlan = isCommonTestOrderMode(args["test-order"]) ? commonOrderPathPlan(topologies, args) : null;
  if (orderPathPlan) (options.warn || ((line) => process.stderr.write(`${line}\n`)))(describeCommonOrderPathPlan(orderPathPlan));
  const creationBudget = createOrderCreationBudget({ plans, args });
  // Synthetic tracking seeds for this run's attempts (options.spec carries
  // analytics.params.tracking.preserve; trackingTestHooks is an in-process
  // test seam only).
  const tracking = createTrackingRun({ runId, spec: options.spec || null, hooks: options.trackingTestHooks || null });

  const browser = await launchChromium(args);
  const context = await browser.newContext({
    viewport: viewportFromArgs(args),
    extraHTTPHeaders: args["auth-cookie"] ? { Cookie: String(args["auth-cookie"]) } : undefined,
  });

  try {
    const dispatched = await dispatchTestOrderPlans({
      context,
      plans,
      checkoutPage,
      args,
      runId,
      // The topologies travel with the options so each attempt can resolve the
      // funnel's cart-entry page for the checkout it drives (campaigns-os#206).
      options: { ...options, creationBudget, topologies, orderPathPlan, tracking },
    });
    return {
      // The persisted exit: order URLs leave as origin+path. The in-memory
      // orders stay raw, because recovery reloads the recorded receipt URL.
      // Assertions and QC rows leave through the one persisted projection,
      // so each qc.* assertion and its QC row stay identical.
      orders: dispatched.orders.map(persistedTestOrder),
      assertions: dispatched.assertions.map(redactPersisted),
      receiptAnalytics: dispatched.receiptAnalytics,
      journeyAnalytics: dispatched.journeyAnalytics,
      qc_results: (dispatched.qcResults || []).map(redactPersisted),
    };
  } finally {
    await context.close().catch(() => {});
    await browser.close().catch(() => {});
  }
}

// Drive every planned path and decide, per path, what a failure did to the store
// before deciding what to do about it. Separated from `runBrowserTestOrders` so
// the decision that spends real money is reachable without launching a browser:
// every negative case below is proved against injected fakes through
// `options.runSingleTestOrder` / `options.recoverCreatedOrder`, the same seam
// shape `qa-node.mjs` already uses for `operations.runBrowser`.
async function dispatchTestOrderPlans({ context, plans, checkoutPage, args = {}, runId = "local", options = {} }) {
  const creationBudget = options.creationBudget || createOrderCreationBudget({ plans, args });
  const runSingle = options.runSingleTestOrder || runSingleBrowserTestOrder;
  const recover = options.recoverCreatedOrder || recoverCreatedOrder;
  // One selector-probe cache per run, created here and nowhere else: the
  // checkout is probed for a selection surface once per checkout URL, and
  // every later path reads the answer.
  const selectorProbeCache = createSelectorProbeCache();
  const attemptOptions = { ...options, creationBudget, selectorProbeCache };
  const receiptAnalytics = {
    plannedPlanIds: plans.map((plan) => planId(plan)),
    attempts: [],
  };
  const journeyAnalytics = {
    plannedPlanIds: options.captureAnalytics ? plans.map((plan) => planId(plan)) : [],
    attempts: [],
  };

  const assertions = [];
  const orders = [];
  const qcResults = [];
  // The plan behind each entry in `orders`, index for index, so the upsell
  // coverage row can tell which funnel an order ran through.
  const orderPlans = [];
  try {
    for (let index = 0; index < plans.length; index += 1) {
      const plan = plans[index];
      // Spec-driven plans name the checkout page that declares their tier or
      // coupon (multi-funnel specs); operator-mode plans drive the primary.
      const identifier = planId(plan);
      const pageForPlan = (typeof plan === "object" && plan?.checkout_page?.url) ? plan.checkout_page : checkoutPage;
      const firstAttempt = await runSingle(context, pageForPlan, plan, args, runId, attemptOptions);
      orders.push(testOrderEntry(firstAttempt.order, identifier, 1));
      orderPlans.push(plan);
      // Every attempt this path actually SUBMITTED, in order. The confirmed
      // creation count is read from these and never from the deciding result
      // alone: a recovered result is derived from the first attempt, so
      // counting it again would report two orders for one purchase.
      const attemptsForPlan = [firstAttempt];

      let result = firstAttempt;
      let rerunFrom = null;
      let rerunSkipped = null;
      let recovery = null;
      let creationRecord = null;

      if (firstAttempt.budget_exhausted) {
        // The run stopped itself before the submit click. Nothing to re-run,
        // nothing to recover, and nothing about the checkout was proved.
        result = {
          ...firstAttempt,
          order_creation_budget: { limit: creationBudget.limit, reserved: creationBudget.reserved },
        };
      } else if (firstAttempt.manual_review) {
        // A hosted-checkout redirect is platform-owned, not a flake: re-running
        // it places another real order nobody reads. It is charged to the
        // creation budget rather than treated as free, because the platform may
        // have created an order behind the redirect where this runner cannot see.
        //
        // Charged unconditionally, including when the submit seam already
        // reserved a slot. A redirect that follows a reservation can still leave
        // a platform-created order the runner never saw, so the two are
        // different risks, not the same one counted twice — and the documented
        // property is "a manual review charges the budget", with no exception a
        // reader could be surprised by. Over-charging costs at worst one unspent
        // planned path; under-charging costs a real order nobody budgeted for.
        creationBudget.consume({ plan_id: identifier, kind: "hosted_checkout_redirect" });
      } else if (firstAttempt.upsell_unverified) {
        // Created, and every check passed except an accepted upsell nothing
        // could prove or disprove. A re-run would buy a second order to ask
        // again, and recovery cannot re-check an upsell read-only, so the
        // attempt stands and goes to manual review.
      } else if (!firstAttempt.ok) {
        let classification = classifyTestOrderCreation(firstAttempt);
        if (classification.creation === "not_created") {
          // The failure is provably pre-submit, so re-running costs nothing and
          // answers "was that real?". One re-run per path per run, never a loop.
          // This is the 2026-09-06 transient-accept case the retry exists for.
          //
          // A re-run is a bonus, never an entitlement. A path whose submit was
          // REJECTED is also provably not-created, and re-running it spends a
          // second creation slot — so the re-run may only use budget that no
          // still-unrun planned path needs. Without that reservation an early
          // rejected path eats the budget twice and the last planned paths are
          // never attempted at all.
          const pathsStillPlanned = plans.length - (index + 1);
          if (creationBudget.remaining() > pathsStillPlanned) {
            rerunFrom = firstAttempt;
            try {
              const rerunAttempt = await runSingle(context, pageForPlan, plan, args, runId, attemptOptions);
              attemptsForPlan.push(rerunAttempt);
              if (rerunAttempt.order) {
                orders.push(testOrderEntry(rerunAttempt.order, identifier, 2));
                orderPlans.push(plan);
              }
              if (rerunAttempt.budget_exhausted) {
                // The re-run stopped itself before its submit click, so it
                // proved nothing. Letting it decide would erase this path's
                // real failure and report a safety stop about a path that
                // demonstrably did submit.
                rerunFrom = null;
                rerunSkipped = "the re-run stopped before its submit click: this run's order-creation budget was already spent. The first attempt's failure stands.";
              } else {
                // The re-run decides the assertion. A first failure that does
                // not reproduce was not a defect in this build; one that does,
                // still is. A failed re-run also decides what is said about the
                // store, because it may have submitted where the first did not.
                result = rerunAttempt;
                if (!rerunAttempt.ok) classification = classifyTestOrderCreation(rerunAttempt);
              }
            } catch (error) {
              // A re-run that throws must not escape the loop: this plan would
              // lose its assertion and its analytics entry, and `attempts` is
              // keyed one-to-one against `plannedPlanIds`.
              result = {
                ok: false,
                error: `re-run threw: ${error instanceof Error ? error.message : String(error)}`,
                order: firstAttempt.order,
              };
              classification = classifyTestOrderCreation(null);
            }
          } else {
            rerunSkipped = `not re-run: this run's remaining order-creation budget (${creationBudget.remaining()}) is reserved for ${pathsStillPlanned} planned path(s) that have not run yet. Raise --max-order-creations to re-run a path that already submitted.`;
          }
          creationRecord = {
            classification,
            action: rerunSkipped ? "rerun_skipped" : "rerun",
            ...(rerunSkipped ? { rerun_skipped: rerunSkipped } : {}),
          };
        } else if (classification.creation === "created") {
          // The order exists. Re-running would buy the same thing twice for a
          // failure the buyer already paid for, so the only thing left is to
          // look again — read-only — at what the created order actually says.
          try {
            recovery = await recover({ context, attempt: firstAttempt, plan, checkoutPage: pageForPlan, args, options: attemptOptions });
          } catch (error) {
            recovery = {
              attempts: 1,
              cleared: false,
              checks: [{ check: "recovery_pass", ok: false, reason: error instanceof Error ? error.message : String(error) }],
              result: firstAttempt,
            };
          }
          result = recovery?.result || firstAttempt;
          creationRecord = { classification, action: "recovered" };
        } else {
          // Ambiguous. The submit may have created an order this runner cannot
          // see, so the run stops on this path rather than risking a duplicate
          // purchase. Failing closed here is the whole safety property.
          creationRecord = { classification, action: "stopped" };
        }
      }

      if (creationRecord) {
        // Two different numbers, because they answer two different questions
        // and one of them can lie on its own. `submissions_reserved` is what
        // the run SPENT on this path: every platform-side creation slot charged
        // to it, whichever way it was charged — reserved before a submit click,
        // or charged for a hosted-checkout redirect that creates the order out
        // of this runner's sight. A slot stands even when the create that
        // followed failed at the network level.
        // `orders_confirmed_created` is what the platform is observed to have
        // ACCEPTED on this path. They agree on the ordinary path and diverge
        // exactly where an operator most needs to see it — a spent slot with
        // no confirmed order is the ambiguous case, not a purchase to reconcile.
        creationRecord.submissions_reserved = creationBudget.reservationsFor(identifier).length;
        creationRecord.orders_confirmed_created = confirmedOrderCreates(attemptsForPlan);
        creationRecord.recovery = recovery;
        creationRecord.firstAttempt = firstAttempt;
      }

      // Analytics carry the deciding attempt only: `attempts` is keyed one-to-one
      // against `plannedPlanIds`, and a second entry for one plan would read as a
      // plan nobody planned.
      receiptAnalytics.attempts.push(receiptAnalyticsAttempt(plan, result));
      if (options.captureAnalytics) journeyAnalytics.attempts.push(journeyAnalyticsAttempt(plan, result));
      assertions.push(testOrderAssertion(pageForPlan, plan, result, rerunFrom, creationRecord));
      // Reconciliation and total parity are their own named assertions rather
      // than extra reasons for browser-test-order to fail: the order WAS
      // created, and collapsing "created" with "matches what was shown" is how
      // a mismatch ends up described as a checkout failure. Both carry blocker
      // severity, so the verdict still blocks.
      const displayParity = orderDisplayParityAssertion(pageForPlan, identifier, result.order);
      if (displayParity) assertions.push(displayParity);
      const totalParity = orderTotalParityAssertion(pageForPlan, identifier, result.order);
      if (totalParity) assertions.push(totalParity);
      const currencyMatch = orderCurrencyAssertion(pageForPlan, identifier, result.order, args);
      if (currencyMatch) assertions.push(currencyMatch);
      const renderedReceiptAssertion = receiptRenderingAssertion(pageForPlan, identifier, result.order);
      if (renderedReceiptAssertion) assertions.push(renderedReceiptAssertion);
      const dataLayerAssertion = purchaseDataLayerAssertion(pageForPlan, identifier, result.order);
      if (dataLayerAssertion) assertions.push(dataLayerAssertion);
      // Tracking parameter rows for this plan. They never decide the order's
      // own assertion, and a failure here never breaks the run.
      try {
        const trackingRows = options.tracking
          ? options.tracking.rowsFor({ attempts: attemptsForPlan, recoveredAttempt: creationRecord?.action === "recovered" ? firstAttempt : null })
          : [];
        for (const row of trackingRows) {
          qcResults.push(row);
          assertions.push(trackingQaAssertion(row));
        }
      } catch {
        // No row is recorded; the QC handoff lists the check as not captured.
      }
    }
  } catch (error) {
    // Convert runner-level surprises into a blocker assertion so the run still
    // writes a verdict instead of exiting with no evidence at all.
    assertions.push(assertion({
      id: "browser-test-order:runner",
      family: "browser-test-order",
      page: checkoutPage,
      status: STATUS.FAIL,
      severity: SEVERITY.BLOCKER,
      expected: "typed-card test-order runner completes every planned path",
      actual: error instanceof Error ? error.message : String(error),
      evidence: { planned_paths: plans.map((plan) => planId(plan)), completed_paths: orders.map((order) => order?.plan_id || order?.path) },
    }));
  }
  const coverage = upsellActionCoverageAssertion({
    topologies: options.topologies || [],
    plans,
    orders,
    orderPlans,
    checkoutPage,
    orderPathPlan: options.orderPathPlan || null,
  });
  if (coverage) assertions.push(coverage);

  return { orders, assertions, receiptAnalytics, journeyAnalytics, creationBudget, qcResults };
}

// One test_orders[] entry per attempt, never one per planned path: a re-run
// places its own real order and the operator cleaning up test orders needs both.
// So each entry names the planned path it belongs to (`plan_id`, the same id the
// creation budget charges) and which attempt it was, 1-based, so a reader can
// tell 5 paths with one retry each from 10 paths (#661). A copy, so the attempt
// result the assertions read is left as the runner returned it.
function testOrderEntry(order, identifier, attempt) {
  if (!order || typeof order !== "object") return order;
  return { ...order, plan_id: order.plan_id ?? identifier, attempt };
}

// Analytics-parity leg: capture the live dataLayer event stream + GTM/pixel
// tag-fires on a baseline (legacy) URL and a candidate (migrated) URL, then
// diff them into parity assertions. Highest-value target is the thank-you /
// receipt page, where dl_purchase fires — pass receipt URLs for both, or drive
// the same offer through each funnel so the values line up (see the PARITY QA
// phase of the campaignsjs→SDK-0.4.x migration doctrine).
// `options.target` is the capture target resolved from the campaign's
// identity (public_route_slug + route_root) in qa-node — packet 01 / INV-2:
// the candidate URL is never read from a raw --base-url again.
// --analytics-candidate survives for ONE narrow purpose: the receipt-capture
// pairing documented above needs an explicit candidate receipt URL paired
// with --analytics-baseline's legacy receipt, and identity resolution cannot
// derive a receipt page yet (receipt-aware capture is out of packet 01's
// scope). Absent that override, the candidate IS the resolved target.
function analyticsParityCaptureAssertions({ baseline, candidate, baselineUrl, candidateUrl, capturePage = null, rootFallback = null, candidatePage = null }) {
  const baselinePublicUrl = redactUrlQuery(baselineUrl);
  const candidatePublicUrl = redactUrlQuery(candidateUrl);
  const analyticsPage = { page_id: "analytics", url: candidatePublicUrl || baselinePublicUrl || undefined };
  const assertions = diffAnalyticsParity(baseline, candidate, { url: candidatePublicUrl, ...(candidatePage ? { candidatePage } : {}) });
  assertions.unshift(assertion({
    id: "analytics-parity:capture",
    family: "analytics-parity",
    page: analyticsPage,
    status: STATUS.PASS,
    expected: "live dataLayer + tag-fire capture on baseline and candidate",
    actual: `baseline events=${baseline.eventNames.length}, candidate events=${candidate.eventNames.length}`,
    evidence: {
      url: candidatePublicUrl,
      baseline_url: baselinePublicUrl,
      candidate_url: candidatePublicUrl,
      baseline_event_count: baseline.eventNames.length,
      candidate_event_count: candidate.eventNames.length,
      baseline_inventory: Object.fromEntries(Object.entries(baseline.inventory).map(([k, v]) => [k, v.length])),
      candidate_inventory: Object.fromEntries(Object.entries(candidate.inventory).map(([k, v]) => [k, v.length])),
      ...(capturePage ? { capture_page: capturePage } : {}),
      ...(rootFallback ? { root_fallback: rootFallback } : {}),
    },
  }));
  return assertions;
}

function analyticsParityRunnerFailureAssertion({ baselineUrl, candidateUrl, error }) {
  const baselinePublicUrl = redactUrlQuery(baselineUrl);
  const candidatePublicUrl = redactUrlQuery(candidateUrl);
  const captureError = projectAnalyticsCaptureError(error, { fallbackKind: "unreadable" });
  return assertion({
    id: "analytics-parity:runner",
    family: "analytics-parity",
    page: { page_id: "analytics", url: candidatePublicUrl || baselinePublicUrl || undefined },
    status: STATUS.FAIL,
    severity: SEVERITY.BLOCKER,
    expected: "analytics-parity capture completes on both URLs",
    actual: captureError.message,
    evidence: {
      url: candidatePublicUrl,
      baseline_url: baselinePublicUrl,
      candidate_url: candidatePublicUrl,
      error_code: captureError.code,
    },
  });
}

export async function runAnalyticsParityChecks(args = {}, options = {}) {
  const baselineUrl = trim(args["analytics-baseline"]) || null;
  const candidateUrl = trim(args["analytics-candidate"]) || trim(options.target?.url) || null;
  const baselinePublicUrl = redactUrlQuery(baselineUrl);
  const candidatePublicUrl = redactUrlQuery(candidateUrl);
  const analyticsPage = { page_id: "analytics", url: candidatePublicUrl || baselinePublicUrl || undefined };

  if (!baselineUrl || !candidateUrl) {
    return [assertion({
      id: "analytics-parity:inputs",
      family: "analytics-parity",
      page: analyticsPage,
      status: STATUS.FAIL,
      severity: SEVERITY.BLOCKER,
      expected: "both --analytics-baseline <legacy-url> and a candidate URL (the campaign's resolved capture target, or an explicit --analytics-candidate receipt override)",
      actual: `baseline=${baselinePublicUrl || "missing"}, candidate=${candidatePublicUrl || "missing"}`,
      ...(candidatePublicUrl ? { evidence: { url: candidatePublicUrl } } : {}),
    })];
  }

  const extraHosts = analyticsExtraHosts(args);
  const browser = await launchChromium(args);
  const context = await browser.newContext({
    viewport: viewportFromArgs(args),
    extraHTTPHeaders: args["auth-cookie"] ? { Cookie: String(args["auth-cookie"]) } : undefined,
  });
  try {
    // An explicit --analytics-candidate (the receipt pairing above) is the
    // page the operator named, so it is captured as given.
    if (trim(args["analytics-candidate"])) {
      const baseline = await captureAnalyticsForUrl(context, baselineUrl, args, extraHosts);
      const candidate = await captureAnalyticsForUrl(context, candidateUrl, args, extraHosts);
      return analyticsParityCaptureAssertions({ baseline, candidate, baselineUrl, candidateUrl });
    }
    return await captureAnalyticsParityInContext(context, baselineUrl, candidateUrl, args, extraHosts, options);
  } catch (error) {
    return [analyticsParityRunnerFailureAssertion({ baselineUrl, candidateUrl, error })];
  } finally {
    await context.close().catch(() => {});
    await browser.close().catch(() => {});
  }
}

// #503: the resolved-target candidate gets the same partial-scope fallback as
// the correctness inventory (#493). A partial build has no page at the
// identity root, so the candidate is the first built in-scope entry, and a
// root that answers non-2xx falls back the same way. The candidate is picked
// first: when nothing in scope answers, the leg reports
// no_in_scope_page_captured (skipped) or no_capture_page_answered (blocker)
// without loading the baseline, instead of diffing the baseline against an
// empty or generic page.
async function captureAnalyticsParityInContext(context, baselineUrl, targetUrl, args, extraHosts, options = {}) {
  const selected = await captureFirstAnsweringAnalyticsPage(context, targetUrl, args, extraHosts, options);
  if (!selected.capture) {
    return [analyticsCorrectnessNoCapturePageAssertion({ rootUrl: targetUrl, attempts: selected.attempts, family: "analytics-parity" })];
  }
  const baseline = await captureAnalyticsForUrl(context, baselineUrl, args, extraHosts);
  return analyticsParityCaptureAssertions({
    baseline,
    candidate: selected.capture,
    baselineUrl,
    candidateUrl: selected.url,
    capturePage: selected.capturePage,
    rootFallback: selected.rootFallback,
    candidatePage: automaticParityCandidatePage(selected),
  });
}

// #512: what the automatic candidate is, for the Purchase checks. The campaign
// root is never a receipt; a built entry is one only when its topology page
// type says so. A receipt loaded without an order fires no Purchase, so the
// leg does not go looking for the topology's receipt step: the operator pairs
// receipts with --analytics-candidate.
function automaticParityCandidatePage(selected) {
  const pageType = selected.pageType || null;
  return {
    receipt: contractPageType({ page_type: pageType }) === "receipt",
    source: selected.capturePage?.source || null,
    page_type: pageType,
  };
}

// Analytics CORRECTNESS inventory leg: capture ONE page and assess only
// declared tags/pixels. Purchase is finalized later from the canonical
// typed-card order's recognized receipt; this inventory visit is never treated
// as Purchase authority.
// `options.target` is the capture target resolved from the campaign's
// identity (public_route_slug + route_root) in qa-node — packet 01 / INV-2:
// this leg no longer reads --analytics-candidate or --base-url; the URL it
// visits is a function of resolved identity, recorded on every assertion.
//
// #493: a partial build can have no page at that campaign root (the built
// entry is deeper, e.g. checkout/). When qa-node reports the root out of the
// built scope (`options.rootInScope === false`), or the root answers non-2xx,
// the leg captures the first built in-scope entry instead
// (`options.fallbackTargets`, the same entry the partial-scope planner
// selects) and records which page it used. When nothing in scope can be
// captured, the leg is skipped when the build has no capturable page, and
// fails as a blocker when candidates existed but none answered 2xx; neither
// case fails every declared vendor against an empty page.
// #500: the URL the capture page actually settled on, after redirects, keyed by
// the capture object so the parity capture shape stays unchanged. Local-serve
// review (qa-node) downgrades a silent pixel only when this is loopback: a
// localhost root that redirects to a production host measured production.
const ANALYTICS_CAPTURE_DOCUMENT_URL = new WeakMap();

function analyticsCorrectnessCaptureAssertions({ capture, contract, url, capturePage = null, rootFallback = null, finalUrl = ANALYTICS_CAPTURE_DOCUMENT_URL.get(capture) ?? null }) {
  const publicUrl = redactUrlQuery(url);
  const publicFinalUrl = redactUrlQuery(finalUrl) || null;
  const analyticsPage = { page_id: "analytics", url: publicUrl || undefined };
  const assertions = assessAnalyticsInventory(capture, contract || {}, { url: publicUrl });
  assertions.unshift(assertion({
    id: "analytics-correctness:capture",
    family: "analytics-correctness",
    page: analyticsPage,
    status: STATUS.PASS,
    expected: "live dataLayer + tag-fire capture on the candidate page",
    actual: `events=${capture.eventNames.length}, tags=${Object.values(capture.inventory).flat().length}`
      + (rootFallback ? ` (captured built entry ${publicUrl}; campaign root ${rootFallback.reason === "non_2xx" ? `answered HTTP ${rootFallback.http_status}` : "is out of the built scope"})` : ""),
    // Counts only. Root capture is provider/tag inventory, never Purchase
    // authority, even if a stray Purchase happens to appear there.
    evidence: {
      url: publicUrl,
      event_count: capture.eventNames.length,
      inventory: Object.fromEntries(Object.entries(capture.inventory).map(([k, v]) => [k, v.length])),
      // The page URL after redirects and settling; `capture_page.url` and
      // `url` are the URL requested.
      final_url: publicFinalUrl,
      ...(capturePage ? { capture_page: capturePage } : {}),
      ...(rootFallback ? { root_fallback: rootFallback } : {}),
    },
  }));
  return assertions;
}

// No page was captured. Two cases, kept apart so a failed capture never
// silently removes analytics gating:
// - nothing built was capturable (the root is out of the built scope and no
//   built entry exists): SKIPPED, disposition-neutral, since there is no page
//   whose tags could be measured;
// - candidates existed but none answered 2xx (e.g. transient 503s): the
//   declared vendors went unmeasured, which is a blocker naming each attempt,
//   so a later successful order cannot report the run ready.
// The parity leg (#503) reports the same two outcomes under its own family.
function analyticsCorrectnessNoCapturePageAssertion({ rootUrl, attempts, family = "analytics-correctness" }) {
  const publicUrl = redactUrlQuery(rootUrl);
  const page = { page_id: "analytics", url: publicUrl || undefined };
  const expected = "live dataLayer + tag-fire capture on the campaign root or the first built in-scope page";
  const loaded = attempts.filter((attempt) => attempt.outcome === "non_2xx" || attempt.outcome === "navigation_error");
  if (!loaded.length) {
    return assertion({
      id: `${family}:capture`,
      family,
      page,
      status: STATUS.SKIPPED,
      expected,
      actual: "no_in_scope_page_captured: the campaign root is out of the built scope and the build has no in-scope entry page to capture",
      evidence: { url: publicUrl, reason: "no_in_scope_page_captured", attempts },
    });
  }
  return assertion({
    id: `${family}:capture`,
    family,
    page,
    status: STATUS.FAIL,
    severity: SEVERITY.BLOCKER,
    expected,
    actual: `no_capture_page_answered: declared analytics went unmeasured; ${loaded.map((attempt) => (attempt.outcome === "navigation_error"
      ? `${attempt.url} failed to load (${attempt.error_code})`
      : `${attempt.url} answered HTTP ${attempt.http_status}`)).join(", ")}`,
    evidence: { url: publicUrl, reason: "no_capture_page_answered", attempts },
  });
}

function analyticsCorrectnessRunnerFailureAssertion({ url, error }) {
  const publicUrl = redactUrlQuery(url);
  const captureError = projectAnalyticsCaptureError(error, { fallbackKind: "unreadable" });
  return assertion({
    id: "analytics-correctness:runner",
    family: "analytics-correctness",
    page: { page_id: "analytics", url: publicUrl || undefined },
    status: STATUS.FAIL,
    severity: SEVERITY.BLOCKER,
    expected: "analytics-correctness capture completes",
    actual: captureError.message,
    evidence: { url: publicUrl, error_code: captureError.code },
  });
}

function isHttpOk(status) {
  // A null status (same-document or non-HTTP navigation) is not evidence of
  // a missing page, so it keeps the capture.
  return status == null || (status >= 200 && status < 300);
}

// One capture per page: `/campaign`, `/campaign/` and `/campaign/index.html`
// are the same page, so a topology URL written differently from the root is
// not loaded twice.
// #503: step routing is path-based in every certified family (page-kit builds
// each page to its own `<route>/index.html`; a spec route has its query
// stripped), so a query string does not normally name a different page. A
// URL that declares its own query (`/campaign/?step=checkout`) is still kept
// apart from a page without that query: merging it into the root on path alone
// measured the root's generic answer instead of that entry. A URL without a
// query of its own names the page on any query (an operator's `?preview=` on
// the root does not split it from the built page at that path).
function analyticsCapturePageKey(value) {
  try {
    const parsed = new URL(value);
    const path = parsed.pathname.replace(/(?:^|\/)index\.html$/, "/").replace(/\/+$/, "");
    parsed.searchParams.sort();
    return { path: `${parsed.origin}${path}/`, query: parsed.searchParams.toString() };
  } catch {
    return typeof value === "string" && value.trim() ? { path: redactUrlQuery(value), query: "" } : null;
  }
}

// True when `candidate` is the page `known` already names (see
// analyticsCapturePageKey). Shared with qa-node's root-in-scope judgment so
// scope and deduplication cannot disagree about which page is the root.
export function isSameAnalyticsCapturePage(candidate, known) {
  const a = analyticsCapturePageKey(candidate);
  const b = analyticsCapturePageKey(known);
  if (!a || !b || a.path !== b.path) return false;
  return !a.query || a.query === b.query;
}

// A URL on `root`'s path told apart from it by a query of its own: the entry
// `isSameAnalyticsCapturePage` keeps separate from the root although its
// redacted URL reads as the root.
function isQueryRoutedFrom(value, root) {
  const a = analyticsCapturePageKey(value);
  const b = analyticsCapturePageKey(root);
  return !!a && !!b && a.path === b.path && !!a.query && a.query !== b.query;
}

function analyticsCaptureCandidates(url, options = {}) {
  const candidates = [];
  const seen = [];
  const add = (candidate) => {
    if (!candidate.url || seen.some((known) => isSameAnalyticsCapturePage(candidate.url, known))) return;
    seen.push(candidate.url);
    candidates.push(candidate);
  };
  const rootInScope = options.rootInScope !== false;
  if (rootInScope) add({ url, source: "campaign_root" });
  // An out-of-scope root stays unvisited even if a fallback names it.
  else if (url) seen.push(url);
  for (const entry of Array.isArray(options.fallbackTargets) ? options.fallbackTargets : []) {
    if (!entry || !trim(entry.url)) continue;
    add({
      url: trim(entry.url),
      source: "built_entry",
      page_id: entry.page_id || null,
      funnel_id: entry.funnel_id || null,
      page_type: entry.page_type || null,
      // The query value is redacted from every record; this says the entry
      // was told apart from the root by its query alone.
      ...(url && isQueryRoutedFrom(trim(entry.url), url) ? { query_routed: true } : {}),
    });
  }
  return { candidates, rootInScope, rootKey: redactUrlQuery(url) };
}

// Walks the capture candidates (the campaign root when in scope, then the
// built entries) and captures the first page that answers 2xx. Shared by the
// correctness inventory (#493) and the opt-in parity candidate (#503) so both
// legs pick the same page. Returns `{ capture, url, capturePage, rootFallback }`
// for the page it used, or `{ capture: null, attempts }` when none answered.
async function captureFirstAnsweringAnalyticsPage(context, url, args, extraHosts, options = {}, { strictCollect = false } = {}) {
  const { candidates, rootInScope, rootKey } = analyticsCaptureCandidates(url, options);
  const attempts = [];
  if (!rootInScope) attempts.push({ url: rootKey, source: "campaign_root", outcome: "out_of_built_scope", http_status: null });
  let rootFallback = rootInScope ? null : { url: rootKey, reason: "out_of_built_scope", http_status: null };
  const queryRouted = (candidate) => (candidate.query_routed ? { query_routed: true } : {});
  for (const candidate of candidates) {
    const { capture, httpStatus, navigationError } = await captureAnalyticsPage(
      context, candidate.url, args, extraHosts, { perPageNavigationErrors: true, strictCollect },
    );
    if (navigationError) {
      // One page failing to load (a timeout, a refused connection) moves on to
      // the next candidate; the blocker lists it if none answers.
      attempts.push({ url: redactUrlQuery(candidate.url), source: candidate.source, ...queryRouted(candidate), outcome: "navigation_error", http_status: null, error_code: navigationError });
      if (candidate.source === "campaign_root") {
        rootFallback = { url: rootKey, reason: "navigation_error", http_status: null, error_code: navigationError };
      }
      continue;
    }
    if (isHttpOk(httpStatus)) {
      const usedFallback = candidate.source !== "campaign_root";
      return {
        capture,
        url: candidate.url,
        capturePage: {
          url: redactUrlQuery(candidate.url),
          source: candidate.source,
          ...(candidate.page_id ? { page_id: candidate.page_id } : {}),
          ...(candidate.funnel_id ? { funnel_id: candidate.funnel_id } : {}),
          ...queryRouted(candidate),
          http_status: httpStatus ?? null,
        },
        pageType: candidate.page_type || null,
        rootFallback: usedFallback ? rootFallback : null,
      };
    }
    attempts.push({ url: redactUrlQuery(candidate.url), source: candidate.source, ...queryRouted(candidate), outcome: "non_2xx", http_status: httpStatus });
    if (candidate.source === "campaign_root") {
      rootFallback = { url: rootKey, reason: "non_2xx", http_status: httpStatus };
    }
  }
  return { capture: null, attempts };
}

// Browser-owning half split out so a real-browser test can drive the fallback
// against a route-fulfilled context without a second Chromium launch policy.
async function captureAnalyticsCorrectnessInContext(context, url, contract, args, extraHosts, options = {}) {
  // strictCollect: a page.evaluate() that fails during collection (the
  // execution context destroyed by a reload, a crashed page) must not read
  // as a clean empty capture. It propagates and becomes the
  // analytics-correctness:runner blocker, so no tag check is emitted from an
  // unmeasured page and local-serve review has nothing to downgrade (#500).
  const selected = await captureFirstAnsweringAnalyticsPage(context, url, args, extraHosts, options, { strictCollect: true });
  if (!selected.capture) return [analyticsCorrectnessNoCapturePageAssertion({ rootUrl: url, attempts: selected.attempts })];
  return analyticsCorrectnessCaptureAssertions({
    capture: selected.capture,
    contract,
    url: selected.url,
    capturePage: selected.capturePage,
    rootFallback: selected.rootFallback,
  });
}

export async function runAnalyticsCorrectnessChecks(args = {}, contract = {}, options = {}) {
  const url = trim(options.target?.url) || null;
  const correctnessPage = { page_id: "analytics", url: redactUrlQuery(url) || undefined };
  if (!url) {
    return [assertion({
      id: "analytics-correctness:inputs",
      family: "analytics-correctness",
      page: correctnessPage,
      status: STATUS.FAIL,
      severity: SEVERITY.BLOCKER,
      expected: "a capture target resolved from the campaign's identity (public_route_slug + route_root composed onto --base-url or the packet deploy URL)",
      actual: "missing",
    })];
  }

  const extraHosts = analyticsCorrectnessExtraHosts(args, contract);

  const browser = await launchChromium(args);
  const context = await browser.newContext({
    viewport: viewportFromArgs(args),
    extraHTTPHeaders: args["auth-cookie"] ? { Cookie: String(args["auth-cookie"]) } : undefined,
  });
  try {
    return await captureAnalyticsCorrectnessInContext(context, url, contract, args, extraHosts, options);
  } catch (error) {
    return [analyticsCorrectnessRunnerFailureAssertion({ url, error })];
  } finally {
    await context.close().catch(() => {});
    await browser.close().catch(() => {});
  }
}

// Seed the host filter with declared out-of-band vendor names so vendors whose
// host contains their name (everflow, northbeam, …) get captured.
function analyticsCorrectnessExtraHosts(args, contract) {
  const vendorHosts = ((contract && contract.out_of_band_pixels) || [])
    .map((p) => (p && p.vendor ? String(p.vendor) : null))
    .filter(Boolean);
  return [...analyticsExtraHosts(args), ...vendorHosts];
}

function analyticsExtraHosts(args) {
  const raw = args["analytics-hosts"];
  if (!raw) return [];
  return String(raw).split(",").map((h) => h.trim()).filter(Boolean);
}

export async function captureAnalyticsForUrl(context, url, args, extraHosts = []) {
  return (await captureAnalyticsPage(context, url, args, extraHosts)).capture;
}

// Same capture, plus the main-document HTTP status, which the correctness leg
// uses to tell an empty page from a missing one (#493). Kept off the capture
// object so parity comparisons never see it.
// A stable code for a failed navigation: Playwright's TimeoutError, or the
// net::ERR_* token Chromium reports. The raw message is dropped because it
// echoes the URL (query included) and a call log.
function analyticsNavigationErrorCode(error) {
  if (error?.name === "TimeoutError") return "navigation_timeout";
  const netError = String(error?.message || "").match(/net::ERR_[A-Z0-9_]+/);
  return netError ? netError[0] : "navigation_failed";
}

async function captureAnalyticsPage(context, url, args, extraHosts = [], options = {}) {
  const page = await context.newPage();
  const capture = await attachAnalyticsCapture(page, { extraHosts });
  const timeoutMs = numberArg(args["browser-timeout"], DEFAULT_BROWSER_TIMEOUT_MS);
  const settleMs = numberArg(args["analytics-settle"], DEFAULT_SETTLE_TIMEOUT_MS);
  try {
    // domcontentloaded (not "load") so a single stuck analytics beacon — exactly
    // the kind of subresource we're capturing — can't starve the goto timeout.
    // Mirrors runPageBrowserChecks; the settle wait below lets async tags fire.
    let response;
    try {
      response = await page.goto(url, { waitUntil: "domcontentloaded", timeout: timeoutMs });
    } catch (error) {
      // Only the navigation is per-page. A closed page or a disconnected
      // browser is the runner failing, not this URL, so it stays an error.
      if (!options.perPageNavigationErrors || page.isClosed() || context.browser()?.isConnected() === false) throw error;
      return { capture: null, httpStatus: null, navigationError: analyticsNavigationErrorCode(error) };
    }
    let httpStatus = null;
    try { httpStatus = typeof response?.status === "function" ? response.status() : null; } catch { httpStatus = null; }
    await page.waitForLoadState("networkidle", { timeout: settleMs }).catch(() => {});
    // Let async GTM/pixel tags and deferred dataLayer pushes fire before reading.
    await page.waitForTimeout(settleMs);
    // Parity keeps the historical best-effort read; the correctness leg
    // collects strictly (see captureAnalyticsCorrectnessInContext).
    const collected = await capture.collect({ strict: options.strictCollect === true });
    let finalUrl = null;
    try { finalUrl = page.url() || null; } catch { finalUrl = null; }
    if (collected && typeof collected === "object" && finalUrl) ANALYTICS_CAPTURE_DOCUMENT_URL.set(collected, finalUrl);
    return { capture: collected, httpStatus };
  } finally {
    capture.detach();
    await page.close().catch(() => {});
  }
}

// Batch wrapper used by fixture-driven parity capture. Browser ownership stays
// in this module so callers reuse the established Playwright launch/context
// policy instead of importing or reimplementing it.
export async function captureAnalyticsForUrls(urls = {}, args = {}) {
  const browser = await launchChromium(args);
  const context = await browser.newContext({
    viewport: viewportFromArgs(args),
    extraHTTPHeaders: args["auth-cookie"] ? { Cookie: String(args["auth-cookie"]) } : undefined,
  });
  const extraHosts = analyticsExtraHosts(args);
  try {
    const captures = {};
    for (const [name, url] of Object.entries(urls)) {
      if (url) captures[name] = await captureAnalyticsForUrl(context, url, args, extraHosts);
    }
    return captures;
  } finally {
    await context.close().catch(() => {});
    await browser.close().catch(() => {});
  }
}

async function runPageBrowserChecks(context, page, args, options = {}, policyLinks = null) {
  const assertions = [];
  // This visit's policy link read; it stays unread unless its anchors are read.
  const policyLinkRead = { read: false, anchors: null };
  policyLinks?.pages.push(policyLinkRead);
  if (!page.url) {
    assertions.push(assertion({
      id: `browser-load:${page.page_id}`,
      family: "browser-runtime",
      page,
      status: STATUS.FAIL,
      severity: SEVERITY.BLOCKER,
      expected: "deployed URL",
      actual: null,
      evidence: { transport_error: { code: "missing_url", message: "No page URL could be resolved." } },
    }));
    return assertions;
  }

  const browserPage = await context.newPage();
  await browserPage.addInitScript(recordSdkPriceReads).catch(() => {});
  const consoleErrors = [];
  const pageErrors = [];
  const failedRequests = [];
  browserPage.on("console", (message) => {
    // The location URL is kept beside the text: a "Failed to load resource"
    // message names its status but not the request, which is the location.
    if (message.type() === "error") consoleErrors.push({ text: trim(message.text()), url: message.location?.()?.url || null });
  });
  browserPage.on("pageerror", (error) => pageErrors.push(trim(error.message)));
  browserPage.on("requestfailed", (request) => {
    if (isIgnorableFailedRequest(request)) return;
    failedRequests.push({
      url: request.url(),
      failure: request.failure()?.errorText || "request failed",
    });
  });
  // The key each SDK request carried. It stays in this function: sentBinding
  // keeps only whether it matched.
  const sentKeys = [];
  const keyReads = [];
  browserPage.on("request", (request) => {
    if (!isSdkApiRequest(request.url())) return;
    keyReads.push(request.headerValue("authorization").then((value) => { if (value !== null) sentKeys.push(value); }, () => {}));
  });

  // Measurements describe the existing sequence; readiness never shortens it.
  const observationStarted = performance.now();
  const observation = { policy: "legacy-sequential-v1" };
  try {
    const timeoutMs = numberArg(args["browser-timeout"], DEFAULT_BROWSER_TIMEOUT_MS);
    const response = await browserPage.goto(page.url, { waitUntil: "domcontentloaded", timeout: timeoutMs });
    observation.navigation_ms = elapsedMilliseconds(observationStarted);
    // The document the browser received: on an SDK 0.5 page it is the baseline
    // that tells a written price from the template's authored fallback.
    const sourceHtml = response ? await response.text().catch(() => null) : null;
    const settleStarted = performance.now();
    await browserPage.waitForLoadState("networkidle", { timeout: DEFAULT_SETTLE_TIMEOUT_MS }).catch(() => {});
    observation.settle_ms = elapsedMilliseconds(settleStarted);
    const sdkWait = await waitForSdkDisplayReady(browserPage);
    observation.sdk_display = sdkWait.state;
    if (sdkWait.error) observation.sdk_error = sdkWait.error;
    observation.sdk_display_ms = sdkWait.ms;
    const status = response?.status() ?? null;
    // One read of the rendered anchors, from an isolated world. A page that
    // was not served is not read.
    if (policyLinks && !(status && status >= 400)) {
      const anchors = await readPageAnchors(context, browserPage, { spec: options.spec, budget: policyLinks.budget });
      if (anchors) Object.assign(policyLinkRead, { read: true, anchors });
    }
    const title = await browserPage.title().catch(() => "");
    const bodyPresent = await browserPage.locator("body").count().then((count) => count > 0).catch(() => false);

    assertions.push(assertion({
      id: `browser-load:${page.page_id}`,
      family: "browser-runtime",
      page,
      status: status && status >= 400 ? STATUS.FAIL : STATUS.PASS,
      severity: status && status >= 400 ? SEVERITY.BLOCKER : undefined,
      expected: "browser-rendered page",
      actual: status ? `HTTP ${status}` : "loaded",
      evidence: { title, body_present: bodyPresent, observation },
    }));
    if (sdkWait.state === "error") {
      // SDK 0.5 says it could not start (loader-script.md): no campaign key
      // (config), the SDK code failed to load (load), or the campaign could
      // not be loaded (campaign). Nothing on the page is bound.
      assertions.push(assertion({
        id: `browser-sdk-error:${page.page_id}`,
        family: "browser-runtime",
        page,
        status: STATUS.FAIL,
        severity: SEVERITY.BLOCKER,
        expected: "the Campaign Cart SDK starts",
        actual: `html[data-next-error="${sdkWait.error}"]`,
        evidence: { sdk_error: sdkWait.error, remedy: { config: "Add data-campaign=\"<campaign api key>\" to the loader <script>.", load: "The SDK code did not load: check the loader src and that it is type=\"module\".", campaign: "The campaign did not load: check the key is the campaign's and the Campaigns API is reachable." }[sdkWait.error] || null },
      }));
    }

    const inspectionStarted = performance.now();
    assertions.push(...await primaryCtaVisualAssertions(browserPage, page));

    if (page.page_type === "upsell") {
      assertions.push(...await renderedUpsellControlAssertions(browserPage, page));
    }
    if (page.page_type === "checkout") {
      assertions.push(...await checkoutPaymentSurfaceAssertions(browserPage, page, options));
    }
    // Exit-intent and promo-code surfaces may sit on any checkout-flow page
    // (#641); each assertion runs only where the spec declares the surface.
    if (["select", "checkout_step", "checkout"].includes(page.page_type)) {
      assertions.push(...await checkoutOfferSurfaceAssertions(browserPage, page));
    }
    assertions.push(...await templateResidueAssertions(browserPage, page, options));
    assertions.push(...await templatePlaceholderTextAssertions(browserPage, page, options));
    assertions.push(...await templateDemoAssetAssertions(browserPage, page, options));
    assertions.push(...await pricingVisibilityAssertions(browserPage, page, options));
    // Commercial parity compares these with calculated prices once the browser
    // pass is over; a page never read here stays unresolved there.
    if (options.renderedPackagePrices && !options.renderedPackagePrices.has(String(page.page_id))) {
      const rendered = await readRenderedPackagePrices(browserPage, { sourceHtml });
      if (rendered) options.renderedPackagePrices.set(String(page.page_id), rendered);
    }
    observation.inspection_ms = elapsedMilliseconds(inspectionStarted);
    const debuggerStarted = performance.now();
    assertions.push(...await sdkDebuggerAssertions(context, page, args));
    observation.debugger_ms = elapsedMilliseconds(debuggerStarted);
    observation.page_errors_sampled_after_ms = elapsedMilliseconds(observationStarted);

    if (pageErrors.length) {
      assertions.push(runtimeIssueAssertion(page, "browser-page-errors", pageErrors));
    }
    const actionableConsoleErrors = await actionableRuntimeConsoleErrors(browserPage, consoleErrors);
    observation.console_errors_sampled_after_ms = elapsedMilliseconds(observationStarted);
    if (actionableConsoleErrors.length) {
      assertions.push(runtimeIssueAssertion(page, "browser-console-errors", actionableConsoleErrors));
    }
    observation.failed_requests_sampled_after_ms = elapsedMilliseconds(observationStarted);
    await Promise.all(keyReads);
    for (const row of sentKeyAssertions(page, sentKeys, options.bindingExpected)) assertions.push(row.id.startsWith("demo-campaign-key-sent:") ? assertion({ ...row, page }) : row);
    if (failedRequests.length) {
      assertions.push(assertion({
        id: `browser-request-failures:${page.page_id}`,
        family: "browser-runtime",
        page,
        status: STATUS.WARN,
        severity: SEVERITY.WARN,
        expected: "no failed browser requests",
        actual: `${failedRequests.length} failed request(s)`,
        evidence: { failed_requests: failedRequests.slice(0, 10) },
      }));
    }
  } catch (error) {
    assertions.push(assertion({
      id: `browser-load:${page.page_id}`,
      family: "browser-runtime",
      page,
      status: STATUS.FAIL,
      severity: SEVERITY.BLOCKER,
      expected: "browser-rendered page",
      actual: null,
      evidence: { transport_error: { code: "browser_error", message: error instanceof Error ? error.message : String(error) }, observation: { ...observation, failed_after_ms: elapsedMilliseconds(observationStarted) } },
    }));
  } finally {
    await browserPage.close().catch(() => {});
  }

  return assertions;
}

function isIgnorableFailedRequest(request) {
  const failure = request.failure()?.errorText || "";
  if (failure !== "net::ERR_ABORTED") return false;
  const resourceType = request.resourceType?.() || "";
  if (resourceType === "media") return true;
  try {
    return /\.(?:mp4|webm|mov|m4v|ogg)(?:[?#].*)?$/i.test(new URL(request.url()).pathname);
  } catch {
    return /\.(?:mp4|webm|mov|m4v|ogg)(?:[?#].*)?$/i.test(request.url());
  }
}

// `messages` are { text, url } records (url: the console message's location);
// the result is the actionable messages' text.
async function actionableRuntimeConsoleErrors(browserPage, messages) {
  if (!messages.length) return [];
  const runtimeReady = await browserPage.evaluate(() => (
    document.documentElement.classList.contains("next-display-ready")
    || Boolean(window.next && Object.keys(window.next).length)
  )).catch(() => false);
  // The page's final URL, after redirects: the host the browser actually
  // shows, not the host the page record requested.
  const pageUrl = browserPage.url();
  return messages
    .filter((message) => {
      if (runtimeReady && isKnownSdkLoaderFalsePositive(message.text)) return false;
      if (isNetlifyPreviewDrawerConsoleError(pageUrl, message)) return false;
      return true;
    })
    .map((message) => message.text);
}

// Netlify injects its deploy-preview drawer (the collaboration toolbar) into
// preview pages, and a failed drawer request is logged as a "Failed to load
// resource" console error on every page (a 428 has been observed). That error
// is Netlify's, not the campaign's.
//
// Each exempt request is an exact host plus an exact path:
//   netlify-cdp-loader.netlify.app /netlify.js — the drawer's loader script,
//     the one `<script src>` Netlify injects into preview HTML.
// It is exempt only on a page whose final URL (after redirects) is a Netlify
// preview host: any *.netlify.app host, or a deploy-preview subdomain on a
// custom domain (deploy-preview-7.shop.example.com, or
// deploy-preview-7--shop.example.com). Nothing else is exempt: any other path
// on a Netlify host (app.netlify.com included), and the drawer's own URL on any
// other page host, still counts. A "Failed to load resource" message names its
// status but not the request; the request is the message's location URL.
const NETLIFY_PREVIEW_DRAWER_REQUESTS = Object.freeze([
  { hostname: "netlify-cdp-loader.netlify.app", pathname: "/netlify.js" },
]);

// The first label of a deploy-preview host: `deploy-preview-<n>`, or
// `deploy-preview-<n>--<site>` for a per-deploy host on a custom domain.
// Only numeric ids match, deliberately: Netlify issues numeric deploy-preview
// ids, and widening would hide real errors on any host named deploy-preview-*.
const DEPLOY_PREVIEW_LABEL = /^deploy-preview-\d+(?:--[a-z0-9-]+)?$/;

function isNetlifyPreviewHost(hostname) {
  const labels = hostname.split(".");
  return hostname.endsWith(".netlify.app") || (labels.length > 2 && DEPLOY_PREVIEW_LABEL.test(labels[0]));
}

function isNetlifyPreviewDrawerConsoleError(pageUrl, message) {
  if (!/^Failed to load resource\b/.test(String(message?.text || ""))) return false;
  try {
    const request = new URL(message.url);
    return isNetlifyPreviewHost(new URL(pageUrl).hostname)
      && NETLIFY_PREVIEW_DRAWER_REQUESTS.some((drawer) => drawer.hostname === request.hostname && drawer.pathname === request.pathname);
  } catch {
    return false;
  }
}

function isKnownSdkLoaderFalsePositive(message) {
  return /Failed to load SDK:\s*ReferenceError:\s*Cannot access 'create' before initialization/i.test(String(message || ""));
}

async function sdkDebuggerAssertions(context, page, args) {
  if (!sdkDebuggerEligible(page)) return [];

  const debugPage = await context.newPage();
  const consoleErrors = [];
  const pageErrors = [];
  debugPage.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(trim(message.text()));
  });
  debugPage.on("pageerror", (error) => pageErrors.push(trim(error.message)));

  const observationStarted = performance.now();
  const observation = { policy: "networkidle-plus-1000ms-v1" };
  try {
    const timeoutMs = numberArg(args["browser-timeout"], DEFAULT_BROWSER_TIMEOUT_MS);
    const url = withQueryParam(page.url, "debugger", "true");
    const response = await debugPage.goto(url, { waitUntil: "domcontentloaded", timeout: timeoutMs });
    observation.navigation_ms = elapsedMilliseconds(observationStarted);
    const settleStarted = performance.now();
    await debugPage.waitForLoadState("networkidle", { timeout: DEFAULT_SETTLE_TIMEOUT_MS }).catch(() => {});
    observation.settle_ms = elapsedMilliseconds(settleStarted);
    const postSettleStarted = performance.now();
    await debugPage.waitForTimeout(1000).catch(() => {});
    observation.post_settle_ms = elapsedMilliseconds(postSettleStarted);
    // The overlay mounts after the SDK is ready, which can be after network
    // idle: wait for it up to the SDK display-ready deadline, as the other
    // SDK reads do, and read what is there when the deadline passes.
    await debugPage.waitForFunction(() => document.documentElement.classList.contains("next-display-ready")
      && ["#next-debug-overlay-host", "#debug-selectors-container", "#debug-currency-selector", "#debug-country-selector", "#debug-locale-selector"].every((selector) => document.querySelector(selector)),
    null, { timeout: SDK_DISPLAY_READY_TIMEOUT_MS, polling: 100 }).catch(() => {});
    const evidence = await debugPage.evaluate(() => ({
      url: location.href,
      displayReady: document.documentElement.classList.contains("next-display-ready"),
      overlayHost: Boolean(document.querySelector("#next-debug-overlay-host")),
      selectorContainer: Boolean(document.querySelector("#debug-selectors-container")),
      currencySelector: Boolean(document.querySelector("#debug-currency-selector")),
      countrySelector: Boolean(document.querySelector("#debug-country-selector")),
      localeSelector: Boolean(document.querySelector("#debug-locale-selector")),
      nextKeys: Object.keys(window.next || {}).slice(0, 20),
    })).catch(() => ({
      url,
      displayReady: false,
      overlayHost: false,
      selectorContainer: false,
      currencySelector: false,
      countrySelector: false,
      localeSelector: false,
      nextKeys: [],
    }));
    const status = response?.status() ?? null;
    const ok = (!status || status < 400)
      && evidence.displayReady
      && evidence.overlayHost
      && evidence.selectorContainer
      && evidence.currencySelector
      && evidence.countrySelector
      && evidence.localeSelector;

    observation.errors_sampled_after_ms = elapsedMilliseconds(observationStarted);
    return [assertion({
      id: `browser-sdk-debugger:${page.page_id}`,
      family: "browser-runtime",
      page,
      status: ok ? STATUS.PASS : STATUS.WARN,
      severity: ok ? undefined : SEVERITY.WARN,
      expected: "Campaign Cart SDK debugger mode mounts on SDK-owned runtime pages",
      actual: ok ? "debugger overlay and selector controls mounted" : "debugger overlay incomplete",
      evidence: {
        ...evidence,
        observation,
        http_status: status,
        console_errors: consoleErrors.slice(0, 10),
        page_errors: pageErrors.slice(0, 10),
      },
    })];
  } catch (error) {
    return [assertion({
      id: `browser-sdk-debugger:${page.page_id}`,
      family: "browser-runtime",
      page,
      status: STATUS.WARN,
      severity: SEVERITY.WARN,
      expected: "Campaign Cart SDK debugger mode mounts on SDK-owned runtime pages",
      actual: "debugger navigation failed",
      evidence: { transport_error: { code: "browser_error", message: error instanceof Error ? error.message : String(error) }, observation: { ...observation, failed_after_ms: elapsedMilliseconds(observationStarted) } },
    })];
  } finally {
    await debugPage.close().catch(() => {});
  }
}

function elapsedMilliseconds(start) {
  return Math.round(performance.now() - start);
}

function sdkDebuggerEligible(page) {
  const pageType = String(page.page_type || "").toLowerCase();
  const metaPageType = String(page.expected_meta_tags?.["next-page-type"] || "").toLowerCase();
  return SDK_DEBUGGER_PAGE_TYPES.includes(pageType) || SDK_DEBUGGER_PAGE_TYPES.includes(metaPageType);
}

async function primaryCtaVisualAssertions(browserPage, page) {
  if (!primaryCtaCheckEligible(page)) return [];
  const evidence = await inspectPrimaryCta(browserPage, page.expected_next_url, primaryCtaDeclaredRoutes(page), primaryCtaRoutelessForms(page));
  return [primaryCtaAssertionFromEvidence(page, evidence)];
}

function primaryCtaCheckEligible(page) {
  return Boolean(page?.expected_next_url);
}

// Checkout, upsell and downsell: the page types whose forward controls go
// where the page declares, not where they point.
function primaryCtaPageRoutesSdkControls(page) {
  const pageType = String(page?.page_type || "").toLowerCase();
  return pageType === "checkout" || pageType === "checkout_step" || OFFER_PAGE_TYPES.has(pageType);
}

// The forms whose action is no route on this page, handed to the route rule
// as its checkout-form selector. On a checkout, upsell or downsell the only
// form-borne route is the one the page declares for its SDK control
// (primaryCtaDeclaredRoutes), so no form's action is a route there: a
// newsletter or search form beside the checkout form does not make its
// submit button the route control. Elsewhere only the SDK checkout form,
// which the SDK submits itself.
function primaryCtaRoutelessForms(page) {
  return primaryCtaPageRoutesSdkControls(page) ? "form" : CHECKOUT_FORM_SELECTOR;
}

// Leaves express-wallet buttons out of a selector: a press on one places an order.
const NOT_WALLET = ":not([data-next-express-checkout], [data-next-express-checkout] *, [data-next-express], [data-next-express] *)";
// Leaves out the SDK's discount-code block: its button applies a code.
const NOT_COUPON = ":not([data-next-coupon], [data-next-coupon] *)";

// The SDK controls on this page that go to a route the page declares rather
// than one they carry, each with that route: on a checkout, the checkout
// form's submit button goes to the success route (the page's forward route);
// on an upsell or downsell, each SDK upsell action goes to its accept or
// decline route. The routes are the topology fields the static route-link
// rows read, and the actions are the rendered upsell-control check's table.
// A control is a route candidate when its route is the expected next route,
// like any other. The submit button is any button that submits the form, so a
// typeless one too, but not an express-checkout wallet button, which starts
// the wallet flow; an upsell action counts only inside a [data-next-upsell]
// container, the only place the SDK binds it.
function primaryCtaDeclaredRoutes(page) {
  if (!primaryCtaPageRoutesSdkControls(page)) return [];
  // A checkout_step's form submits to its declared next step the same way the
  // Checkout's submits to its success route: the SDK navigates, not the form.
  if (["checkout", "checkout_step"].includes(String(page.page_type).toLowerCase())) {
    const submit = ['button[type="submit"]', "button:not([type])", 'input[type="submit"]']
      .flatMap((control) => CHECKOUT_FORM_SELECTOR.split(", ").map((form) => `${form} ${control}${NOT_WALLET}`))
      .join(", ");
    return page.expected_next_url ? [{ selector: submit, url: page.expected_next_url }] : [];
  }
  return UPSELL_CONTROL_ROUTES
    .filter(({ field }) => page[field])
    .map(({ kind, field }) => ({
      selector: UPSELL_ACTION_SPELLINGS[kind].map(boundUpsellActionSelector).join(", "),
      url: page[field],
    }));
}

// Candidate CTAs: anything clickable, plus every SDK action control and the
// SDK cart-entry control (the same locator the ladder's entry step and
// advanceToCheckoutForm use). Only attributes the SDK declares are listed —
// a spelling the SDK never activates on is a plain element, and a plain
// element is a candidate only through its own clickable shape.
const PRIMARY_CTA_SELECTOR = ["a[href]", "button", "[role='button']", "[data-next-action]", CART_ENTRY_CONTROL_SELECTOR].join(", ");

// The in-page half of the primary-CTA inspection, as the source text the
// page evaluates. The route rule it needs (cartEntryHrefFor, unit-tested in
// qa-cart-entry), the shared contrast helper (contrastToolkit) and the
// generated-text rule Polish reads (generatedTextRenders) are handed in as
// function values rather than closed over, so every function body must
// stay free of module-scope references: the text is run in a fresh context by
// a test (primary-CTA inspection script is self-contained) that would surface
// a leaked identifier as a ReferenceError.
function primaryCtaInspectionScript(expectedUrl, declaredRoutes = [], checkoutFormSelector = CHECKOUT_FORM_SELECTOR) {
  const args = {
    routeUrl: expectedUrl,
    ctaSelector: PRIMARY_CTA_SELECTOR,
    cartEntrySelector: CART_ENTRY_CONTROL_SELECTOR,
    cartEntryRouteAttribute: CART_ENTRY_ROUTE_ATTRIBUTE,
    declaredRoutes,
    checkoutFormSelector,
    ignoredRouteAttributes: [...UNDECLARED_ROUTE_ATTRIBUTES],
  };
  return `(${inspectPrimaryCtaScript.toString()})(${JSON.stringify(args)}, ${cartEntryHrefFor.toString()}, ${contrastToolkit.toString()}, ${generatedTextRenders.toString()})`;
}

async function inspectPrimaryCta(browserPage, expectedUrl, declaredRoutes = [], checkoutFormSelector = CHECKOUT_FORM_SELECTOR) {
  return browserPage.evaluate(primaryCtaInspectionScript(expectedUrl, declaredRoutes, checkoutFormSelector)).catch((error) => ({
    ok: false,
    reason: "inspection_error",
    expected_url: expectedUrl,
    error: error instanceof Error ? error.message : String(error),
    candidates: [],
    ignored_attributes: [],
  }));
}

function inspectPrimaryCtaScript({ routeUrl, ctaSelector, cartEntrySelector, cartEntryRouteAttribute, declaredRoutes, checkoutFormSelector, ignoredRouteAttributes }, hrefForImpl, contrastToolkitImpl, generatedTextImpl) {
  const CTA_SELECTOR = ctaSelector;
  const toolkit = contrastToolkitImpl();

  const trim = (value) => String(value || "").replace(/\s+/g, " ").trim();
  const compactPath = (value) => String(value || "").replace(/\/+$/, "") || "/";
  const expected = (() => {
    try {
      return new URL(routeUrl, location.href);
    } catch {
      return null;
    }
  })();
  const isVisible = (element) => {
    const rect = element.getBoundingClientRect();
    const style = getComputedStyle(element);
    return rect.width > 0
      && rect.height > 0
      && style.display !== "none"
      && style.visibility !== "hidden"
      && Number(style.opacity || "1") > 0.01;
  };
  const selectorFor = (element) => {
    const tag = element.tagName.toLowerCase();
    const id = element.id ? `#${element.id}` : "";
    const classes = String(element.className || "")
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 4)
      .map((name) => `.${name}`)
      .join("");
    return `${tag}${id}${classes}`;
  };
  // The route a control leads to: the shared cart-entry rule, with the
  // page's declared routes, evaluated against this document's origin and base.
  const hrefFor = (element) => hrefForImpl(element, { cartEntrySelector, cartEntryRouteAttribute, declaredRoutes, checkoutFormSelector, origin: location.origin, baseHref: location.href });
  // Route-shaped attributes the element carries that the rule above does not
  // consult: the undeclared spellings, plus the SDK route attribute on an
  // element that is not an SDK control (a decoy, not a route). Reported, not
  // read, so a narrowed vocabulary is visible in the evidence.
  const ignoredAttributesOn = (element) => {
    const names = (ignoredRouteAttributes || []).filter((name) => element.hasAttribute(name));
    if (element.hasAttribute(cartEntryRouteAttribute) && !element.matches(cartEntrySelector)) names.push(cartEntryRouteAttribute);
    return names;
  };
  const routeMatches = (href) => {
    if (!href || !expected) return false;
    try {
      const actual = new URL(href, location.href);
      return compactPath(actual.pathname) === compactPath(expected.pathname);
    } catch {
      return false;
    }
  };

  const visibleElements = Array.from(document.querySelectorAll(CTA_SELECTOR)).filter(isVisible);
  // The page-level view of route-shaped spellings not consulted: every
  // visible CTA-shaped element counts, including one the candidate rows below
  // drop (no text and no route) and one past the candidate cap, because the
  // question it answers is "is this page spelled with an undeclared route
  // attribute", not "which listed candidate carries one". So the union may
  // name an attribute no `candidates[]` row shows; the rows are the
  // per-element detail for the listed candidates only.
  const ignoredAttributes = Array.from(new Set(visibleElements.flatMap(ignoredAttributesOn))).sort();

  // A route candidate's text, read through the shared contrast helper: each
  // text-bearing element inside it is compared, unrounded, with the
  // requirement for its own size. An element with a review trigger (or with
  // no ratio to compare) is a review member and is not compared; an element
  // whose control is disabled or loading has no colours read. Text whose
  // control is disabled is inactive: it is not rendered text the check can
  // read, so it never counts toward text_rendered or toward a pass. A
  // disabled candidate is not measured at all, whatever text it generates,
  // and never counts toward a pass. In an enabled candidate, text an element
  // inside it generates through ::before or ::after (generatedTextImpl) is
  // never measured, so the candidate is reviewed, never passed on its other
  // text.
  const measureCandidate = (element) => {
    if (element.matches(":disabled, [aria-disabled=\"true\"]")) {
      return { disabled: true, text_rendered: null, control_loading: null, contrast_ratio: null, elements: [], below: false, review: false, measured: false, inactive: false };
    }
    // Every element the page renders inside the candidate: its own subtree,
    // open shadow roots included.
    const subtree = toolkit.flatSubtree(element);
    const reads = subtree
      .filter((node) => toolkit.isTextBearing(node, window))
      .map((node) => toolkit.measureTextElement(node, window));
    const compared = [];
    let review = subtree.some((node) => generatedTextImpl(node, window));
    for (const read of reads) {
      if (read.disabled || read.control_loading) continue;
      if (read.review_reason !== null || typeof read.ratio !== "number") review = true;
      else compared.push(read);
    }
    const ratios = compared.map((read) => read.ratio);
    return {
      disabled: false,
      text_rendered: reads.some((read) => !read.disabled),
      control_loading: reads.some((read) => read.control_loading),
      contrast_ratio: ratios.length ? toolkit.displayRatio(Math.min(...ratios)) : null,
      elements: reads.map((read) => ({
        selector_path: read.selector_path,
        contrast_ratio_exact: read.ratio,
        required_ratio: read.required,
        size_class: read.size_class,
        review_reason: read.review_reason,
      })),
      below: compared.some((read) => !toolkit.meetsRequirement(read.ratio, read.required)),
      review,
      measured: compared.length > 0,
      inactive: reads.some((read) => read.disabled),
    };
  };

  // Route candidates carry their measurement; other rows are listed for the
  // route-recognition view only and are not measured.
  const verdicts = new Map();
  const rows = visibleElements
    .map((element) => {
      const rect = element.getBoundingClientRect();
      const href = hrefFor(element);
      const label = trim(element.innerText || element.textContent || element.getAttribute("aria-label"));
      return {
        element,
        row: {
          selector: selectorFor(element),
          text: label.slice(0, 120),
          href,
          route_matches: routeMatches(href),
          ignored_attributes: ignoredAttributesOn(element),
          width: Math.round(rect.width),
          height: Math.round(rect.height),
          size_ok: rect.width >= 40 && rect.height >= 20,
        },
      };
    })
    .filter(({ row }) => row.text || row.href)
    .map(({ element, row }) => {
      if (!row.route_matches) return { ...row, disabled: null, text_rendered: null, control_loading: null, contrast_ratio: null, elements: null };
      const { below, review, measured, inactive, ...read } = measureCandidate(element);
      const candidate = { ...row, ...read };
      verdicts.set(candidate, { below, review, measured, inactive });
      return candidate;
    });

  // Every route candidate counts, in document order; none is preferred.
  // The page outcome is the first that applies. An enabled candidate whose
  // only text is inactive (its control is disabled) has no rendered text;
  // cta_disabled is only for every candidate disabled. The page passes only
  // when every enabled candidate had at least one element compared, so text
  // that was skipped never stands in for a measurement.
  const routeCandidates = rows.filter((candidate) => candidate.route_matches);
  const enabled = routeCandidates.filter((candidate) => !candidate.disabled);
  const measurability = routeCandidates.length ? toolkit.documentMeasurability(document) : { measurable: true };
  const reason = !routeCandidates.length
    ? "missing_route_cta"
    : !measurability.measurable
      ? measurability.reason
      : enabled.some((candidate) => verdicts.get(candidate).below)
        ? "low_contrast"
        : !routeCandidates.some((candidate) => candidate.size_ok)
          ? "cta_too_small"
          : enabled.some((candidate) => !candidate.text_rendered)
            ? "text_not_rendered"
            : enabled.some((candidate) => candidate.control_loading)
              ? "control_loading"
              : enabled.some((candidate) => verdicts.get(candidate).review)
                ? "contrast_review"
                : !enabled.length || enabled.some((candidate) => !verdicts.get(candidate).measured)
                  ? "cta_disabled"
                  : "ok";

  // Rows are capped at eight, except that every route candidate is listed.
  const listed = [];
  for (const row of rows) if (row.route_matches || listed.length < 8) listed.push(row);

  return {
    ok: reason === "ok",
    reason,
    expected_url: routeUrl,
    // The first route candidate in document order, for display only.
    primary: routeCandidates[0] || null,
    candidates: listed,
    // Every route-shaped attribute seen on a visible CTA-shaped element and
    // not consulted (see above), so a missing-route verdict on a page spelled
    // that way reads as a vocabulary gap, not as a removed CTA.
    ignored_attributes: ignoredAttributes,
  };
}

// The outcomes the page itself earns as a failure. Every other outcome that
// is not a pass could not be observed completely (the page was not
// measurable, text or a control was not ready, a review trigger, every CTA
// disabled, or an inspection the page rejected): manual review, never a pass
// and never a contrast failure.
const PRIMARY_CTA_FAIL_REASONS = Object.freeze([
  "missing_route_cta",
  "low_contrast",
  "cta_too_small",
]);

function primaryCtaAssertionFromEvidence(page, evidence) {
  const ok = evidence?.ok === true;
  const review = !ok && !PRIMARY_CTA_FAIL_REASONS.includes(evidence?.reason);
  const ignored = Array.isArray(evidence?.ignored_attributes) ? evidence.ignored_attributes.filter(Boolean) : [];
  // Named on every verdict the page earns, passing or not: a passing page
  // spelled with an undeclared route attribute is still one an operator
  // should re-spell before the fallback that carried it changes.
  const ignoredHint = ignored.length ? ` (page carries route-shaped attributes the runner does not consult: ${ignored.join(", ")})` : "";
  // low_contrast names the CTA whose measured text is below its requirement:
  // the first candidate listed can be another one, on a gradient or image
  // background its contrast is not compared on (a review member).
  const low = evidence?.reason === "low_contrast"
    ? (Array.isArray(evidence.candidates) ? evidence.candidates : []).flatMap((candidate) => (candidate?.route_matches && !candidate.disabled && Array.isArray(candidate.elements) ? candidate.elements : [])
      .filter((element) => element?.review_reason === null && typeof element.contrast_ratio_exact === "number" && element.contrast_ratio_exact < element.required_ratio)
      .map((element) => ({ candidate, element })))[0]
    : null;
  const lowHint = low ? ` (${JSON.stringify(low.candidate.text || "")} ${low.candidate.selector}: ${Math.round(low.element.contrast_ratio_exact * 100) / 100}:1, needs ${low.element.required_ratio}:1)` : "";
  const reason = (evidence?.reason || "unknown") + lowHint + ignoredHint;
  return assertion({
    id: `browser-primary-cta:${page.page_id}`,
    family: "browser-runtime",
    page,
    status: ok ? STATUS.PASS : review ? STATUS.MANUAL_REVIEW : STATUS.FAIL,
    severity: ok ? undefined : SEVERITY.WARN,
    expected: "visible readable primary CTA linked to the expected next route",
    actual: ok
      ? `CTA visible (${evidence.primary?.width || 0}x${evidence.primary?.height || 0}, contrast ${evidence.primary?.contrast_ratio || "n/a"})${ignoredHint}`
      : reason,
    evidence,
  });
}

// The SDK's spellings of each upsell action: its upsell handler accepts the
// offer on add or accept and declines it on skip or decline, and does nothing
// on any other value. SDK 0.5 adds data-next-action="acceptUpsell" /
// "skipUpsell", the last spelling of each (upsellActionSelector writes it on
// data-next-action). Every place QA locates an upsell control reads this one
// table. The first spelling is the one reported when a page has none.
export const UPSELL_ACTION_SPELLINGS = Object.freeze({
  accept: Object.freeze(["add", "accept", SDK_05_UPSELL_ACTIONS.accept]),
  decline: Object.freeze(["skip", "decline", SDK_05_UPSELL_ACTIONS.decline]),
});
const SDK_05_UPSELL_ACTION_NAMES = new Set(Object.values(SDK_05_UPSELL_ACTIONS));

// The SDK upsell actions and the page field that declares where each goes.
// The rendered upsell-control check and the primary-CTA route rule read this
// one table.
const UPSELL_CONTROL_ROUTES = Object.freeze([
  Object.freeze({ kind: "accept", field: "expected_accept_url" }),
  Object.freeze({ kind: "decline", field: "expected_decline_url" }),
]);

function upsellActionSelector(...actions) {
  return actions.map((action) => (SDK_05_UPSELL_ACTION_NAMES.has(action)
    ? `[data-next-action="${action}"]`
    : `[data-next-upsell-action="${action}"]`)).join(", ");
}

// An upsell action where the SDK binds it: a data-next-upsell-action only
// inside a [data-next-upsell] container; a 0.5 data-next-action anywhere (it
// reads its offer from data-next-selector-id or the option around it).
function boundUpsellActionSelector(action) {
  return SDK_05_UPSELL_ACTION_NAMES.has(action) ? upsellActionSelector(action) : `[data-next-upsell] ${upsellActionSelector(action)}`;
}

// The spelling of an upsell action this page renders: the first spelling
// present, or the first spelling when the page has none.
async function presentUpsellAction(page, kind) {
  const spellings = UPSELL_ACTION_SPELLINGS[kind];
  for (const action of spellings) {
    if (await page.locator(upsellActionSelector(action)).first().count().catch(() => 0)) return action;
  }
  return spellings[0];
}

async function renderedUpsellControlAssertions(browserPage, page) {
  const assertions = [];
  for (const { kind, field } of UPSELL_CONTROL_ROUTES) {
    const expectedUrl = page[field];
    if (!expectedUrl) continue;
    const spellings = UPSELL_ACTION_SPELLINGS[kind];
    const counts = [];
    for (const action of spellings) counts.push(await browserPage.locator(upsellActionSelector(action)).count().catch(() => 0));
    const count = counts.reduce((sum, n) => sum + n, 0);
    const present = spellings.filter((_, index) => counts[index] > 0);
    const selector = upsellActionSelector(...(present.length ? present : spellings.slice(0, 1)));
    assertions.push(assertion({
      id: `browser-upsell-control:${page.page_id}:${kind}`,
      family: "browser-runtime",
      page,
      status: count > 0 ? STATUS.PASS : STATUS.MANUAL_REVIEW,
      severity: count > 0 ? undefined : SEVERITY.WARN,
      expected: `rendered SDK ${kind} control`,
      actual: count > 0 ? `${count} matching control(s)` : "not found",
      evidence: { selector, expected_url: expectedUrl },
    }));
  }
  return assertions;
}

async function checkoutPaymentSurfaceAssertions(browserPage, page, options = {}) {
  await settleCheckoutCommerce(browserPage);
  const cardNumberMounts = await browserPage.locator(CARD_NUMBER_HOST).count().catch(() => 0);
  const cvvMounts = await browserPage.locator(CVV_HOST).count().catch(() => 0);
  const spreedlyFrames = browserPage.frames().filter((frame) => /spreedly/i.test(frame.url()));
  const geometry = await paymentSurfaceGeometry(browserPage);
  const geometryOk = paymentGeometryAcceptable(geometry);
  const express = await expressCheckoutGeometry(browserPage);
  const expressOk = express.buttons.length > 0 && express.buttons.every((button) => button.height >= 44 && button.height <= 64);
  const bundle = await checkoutBundleSelectorEvidence(browserPage);
  const bundleOk = bundle.cards.every((card) => card.hasVisiblePrice) && bundle.selectedCount > 0;
  const bump = await checkoutOrderBumpEvidence(browserPage);
  const bumpOk = bump.toggles.every((toggle) => toggle.statesAgree);
  const assertions = [assertion({
    id: `browser-payment-surface:${page.page_id}`,
    family: "browser-runtime",
    page,
    status: cardNumberMounts > 0 && cvvMounts > 0 ? STATUS.PASS : STATUS.MANUAL_REVIEW,
    severity: cardNumberMounts > 0 && cvvMounts > 0 ? undefined : SEVERITY.WARN,
    expected: "rendered credit-card payment field mounts",
    actual: `card_mounts=${cardNumberMounts}; cvv_mounts=${cvvMounts}; spreedly_frames=${spreedlyFrames.length}`,
    evidence: {
      card_number_selector: CARD_NUMBER_HOST,
      cvv_selector: CVV_HOST,
      spreedly_frame_urls: spreedlyFrames.map((frame) => frame.url()).slice(0, 5),
      next_step: "Unless the operator has already said test orders are fine for this campaign, ask once, up front, before placing test orders, which leave real store order records. Then run --test-order common for typed-card checkout proof (test cards bypass the gateway and create no transactions; no permission flag).",
    },
  }), assertion({
    id: `browser-payment-geometry:${page.page_id}`,
    family: "browser-runtime",
    page,
    status: geometryOk ? STATUS.PASS : STATUS.FAIL,
    severity: geometryOk ? undefined : SEVERITY.WARN,
    expected: "native-looking card/CVV controls: fixed field height and centered hosted iframe text path",
    actual: geometry.fields.map((field) => `${field.id}: host=${field.host.height}px iframe=${field.iframe.height}px center_delta=${field.centerDelta}px`).join("; ") || "no fields measured",
    evidence: {
      fields: geometry.fields,
      rules: {
        host_height_px: "42..64",
        iframe_height_ratio_max: 0.72,
        iframe_center_delta_px_max: 8,
      },
    },
  }), assertion({
    id: `browser-express-wallets:${page.page_id}`,
    family: "browser-runtime",
    page,
    status: expressOk ? STATUS.PASS : STATUS.MANUAL_REVIEW,
    severity: expressOk ? undefined : SEVERITY.WARN,
    expected: "eligible express wallet buttons render with stable wallet-button dimensions; Apple Pay may be absent in non-eligible browsers",
    actual: express.buttons.length ? express.buttons.map((button) => `${button.kind || "unknown"}:${button.width}x${button.height}`).join("; ") : "no express wallet buttons mounted",
    evidence: {
      buttons: express.buttons,
      note: "Wallet presence is browser/device eligibility dependent; do not require Apple Pay in Chrome-only QA.",
    },
  })];
  if (bundle.cards.length) {
    assertions.push(assertion({
      id: `browser-bundle-selector:${page.page_id}`,
      family: "browser-runtime",
      page,
      status: bundleOk ? STATUS.PASS : STATUS.FAIL,
      severity: bundleOk ? undefined : SEVERITY.WARN,
      expected: "bundle cards have one selected option and visible prices for every tier",
      actual: `${bundle.selectedCount} selected; ${bundle.cards.filter((card) => card.hasVisiblePrice).length}/${bundle.cards.length} cards with visible price`,
      evidence: bundle,
    }));
  }
  if (bump.toggles.length) {
    assertions.push(assertion({
      id: `browser-order-bump-state:${page.page_id}`,
      family: "browser-runtime",
      page,
      status: bumpOk ? STATUS.PASS : STATUS.FAIL,
      severity: bumpOk ? undefined : SEVERITY.WARN,
      expected: "order bump rendered state marker and checkbox input agree with the toggle active/in-cart state",
      actual: `${bump.toggles.filter((toggle) => toggle.statesAgree).length}/${bump.toggles.length} bump toggle(s) aligned`,
      evidence: bump,
    }));
  }
  assertions.push(...await checkoutCommerceStructureAssertions(browserPage, page, options));
  return assertions;
}

async function checkoutCommerceStructureAssertions(browserPage, page, options = {}) {
  const family = page.template_family || null;
  const contract = page.commerce_structure_contract || null;
  const contractStatus = page.commerce_structure_contract_status || null;
  if (!family && !contractStatus) return [];
  if (!contract) {
    return [assertion({
      id: `browser-commerce-structure:${page.page_id}`,
      family: "browser-runtime",
      page,
      status: STATUS.MANUAL_REVIEW,
      severity: SEVERITY.WARN,
      expected: "template-family rendered commerce structure contract",
      actual: contractStatus || "not available",
      evidence: {
        template_family: family,
        contract_status: contractStatus,
        next_step: "Add agentContract.qaStructure for this template family before treating structure as machine-verified.",
      },
    })];
  }

  const evidence = await inspectCommerceStructure(browserPage, contract);
  const behaviour = await inspectCheckoutBehaviour(browserPage);
  return [commerceStructureAssertionFromEvidence(page, {
    template_family: family,
    contract_status: contractStatus,
    ...evidence,
    behaviour,
  }, { designCopied: options.designCopiedPages?.includes(String(page.page_id)) === true })];
}

// The checkout's wrapper and page composition belong to the campaign source,
// not the template family (#532). A catalog rule is family shell when every
// selector it reads is on this list: the layout wrapper and column classes the
// pinned catalog uses, and the family include's shipping field row marker.
// Every other selector is SDK wiring the checkout needs to work
// (`[data-next-checkout]`, `[os-checkout-payment]`, `[data-next-cart-summary]`,
// `[data-next-bundle-slots-for]`) and is never relaxed. That includes any
// selector not listed here, even a bare class such as the hosted payment
// field's `.input-flds`, so a catalog recorded in the packet cannot widen it.
const FAMILY_SHELL_SELECTORS = Object.freeze([
  ".checkout-wrapper",
  ".checkout-layout__left",
  ".checkout-layout__right",
  ".checkout__layout",
  ".checkout__column--left",
  ".checkout__column--right",
  '[data-next-component="shipping-field-row"]',
]);

function isFamilyShellSelector(selector) {
  return FAMILY_SHELL_SELECTORS.includes(String(selector || "").trim());
}

function isFamilyShellCheck(check) {
  const selectors = Array.isArray(check?.selectors) ? check.selectors : [];
  return selectors.length > 0 && selectors.every(isFamilyShellSelector);
}

// What a checkout has to do, whoever composed it. The required fields are the
// contact and shipping fields the test-order form fill types without the
// optional flag (fillCheckoutFields): each must be a form control carrying
// data-next-checkout-field (or, on SDK 0.5, its data-next-field or API name:
// checkoutFieldSelectors) inside a <form data-next-checkout="form"> (bare
// data-next-checkout on 0.5), and not a
// type="hidden" input or a disabled control (its own attribute or a disabled
// fieldset), since a customer cannot fill either. Visibility is not required:
// progressive-reveal checkouts hide the address fields until a country is
// chosen. The total is the cart-summary total the order-total parity check
// reads.
const CHECKOUT_BEHAVIOUR_REQUIRED_FIELDS = Object.freeze([
  "email",
  "fname",
  "lname",
  "country",
  "address1",
  "city",
  "province",
  "postal",
]);

function checkoutBehaviourProbeInput() {
  return {
    formSelector: CHECKOUT_FORM_SELECTOR,
    requiredFields: [...CHECKOUT_BEHAVIOUR_REQUIRED_FIELDS],
    requiredFieldSelectors: Object.fromEntries(CHECKOUT_BEHAVIOUR_REQUIRED_FIELDS.map((name) => [name, checkoutFieldSelector(name)])),
    totalSelectors: checkoutTotalSelectors(),
  };
}

async function inspectCheckoutBehaviour(browserPage) {
  return browserPage.evaluate((input) => {
    const visible = (element) => {
      const rect = element.getBoundingClientRect();
      const style = getComputedStyle(element);
      return rect.width > 0
        && rect.height > 0
        && style.display !== "none"
        && style.visibility !== "hidden"
        && Number(style.opacity || "1") !== 0;
    };
    const forms = Array.from(document.querySelectorAll(input.formSelector));
    const controls = new Set(["INPUT", "SELECT", "TEXTAREA"]);
    // readonly has no effect on a select, so only an input or textarea loses it.
    const fillable = (field) => controls.has(field.tagName)
      && !(field.tagName === "INPUT" && field.type === "hidden")
      && !field.matches(":disabled")
      && !(field.tagName !== "SELECT" && field.hasAttribute("readonly"))
      && field.getAttribute("aria-disabled") !== "true";
    const missing = input.requiredFields.filter((name) => !forms.some((form) => Array
      .from(form.querySelectorAll(input.requiredFieldSelectors[name]))
      .some(fillable)));
    const totals = input.totalSelectors.flatMap((selector) => {
      try {
        return Array.from(document.querySelectorAll(selector));
      } catch {
        return [];
      }
    });
    const visibleTotals = totals.filter((element) => visible(element) && (element.textContent || "").trim().length > 0);
    const checkoutForm = { selector: input.formSelector, count: forms.length, status: forms.length ? "pass" : "fail" };
    const fieldsBound = {
      required: input.requiredFields,
      missing,
      status: forms.length && !missing.length ? "pass" : "fail",
    };
    const totalVisible = {
      selectors: input.totalSelectors,
      count: totals.length,
      visible_count: visibleTotals.length,
      status: visibleTotals.length ? "pass" : "fail",
    };
    return {
      status: [checkoutForm, fieldsBound, totalVisible].every((check) => check.status === "pass") ? "pass" : "fail",
      checkout_form: checkoutForm,
      fields_bound: fieldsBound,
      total_visible: totalVisible,
    };
  }, checkoutBehaviourProbeInput()).catch((error) => ({
    status: "fail",
    error: error instanceof Error ? error.message : String(error),
  }));
}

async function inspectCommerceStructure(browserPage, contract) {
  const safeContract = isPlainObject(contract) ? contract : {};
  const checks = await browserPage.evaluate((input) => {
    const visible = (element) => {
      const rect = element.getBoundingClientRect();
      const style = getComputedStyle(element);
      return rect.width > 0
        && rect.height > 0
        && style.display !== "none"
        && style.visibility !== "hidden"
        && Number(style.opacity || "1") !== 0;
    };
    const textFor = (elements) => elements
      .filter(visible)
      .map((element) => (element.textContent || "").replace(/\s+/g, " ").trim())
      .filter(Boolean)
      .join(" ")
      .trim();
    const evaluate = (rule, mode) => {
      const selectors = Array.isArray(rule.selectors) && rule.selectors.length
        ? rule.selectors
        : [rule.selector].filter(Boolean);
      const elements = selectors.flatMap((selector) => {
        try {
          return Array.from(document.querySelectorAll(selector));
        } catch {
          return [];
        }
      });
      const visibleElements = elements.filter(visible);
      const text = textFor(elements);
      const ok = mode === "exists"
        ? elements.length > 0
        : mode === "visible"
          ? visibleElements.length > 0
          : visibleElements.length > 0 && text.length > 0;
      return {
        name: rule.name || selectors.join(", "),
        selectors,
        mode,
        status: ok ? "pass" : "fail",
        count: elements.length,
        visible_count: visibleElements.length,
        text_length: text.length,
        sample_text: text.slice(0, 120),
      };
    };
    const checks = [];
    for (const rule of input.requiredSelectors || []) checks.push(evaluate(rule, "exists"));
    for (const rule of input.requiredVisibleSelectors || []) checks.push(evaluate(rule, "visible"));
    for (const rule of input.requiredNonEmptySelectors || []) checks.push(evaluate(rule, "non_empty"));
    return checks;
  }, safeContract).catch((error) => [{
    name: "commerce structure inspection",
    selectors: [],
    mode: "inspect",
    status: "fail",
    count: 0,
    visible_count: 0,
    text_length: 0,
    sample_text: "",
    error: error instanceof Error ? error.message : String(error),
  }]);

  return {
    description: typeof safeContract.description === "string" ? safeContract.description : null,
    checks,
  };
}

// The failed behaviour checks in words. No field can be bound without a
// checkout form, so then only the form is named. A probe that failed or never
// ran is a problem too, never a pass.
function checkoutBehaviourProblems(behaviour) {
  if (behaviour?.status === "pass") return [];
  const problems = [];
  if (behaviour?.checkout_form?.status === "fail") problems.push("no checkout form");
  else if (behaviour?.fields_bound?.status === "fail") problems.push(`unbound required field(s) ${behaviour.fields_bound.missing.join(", ")}`);
  if (behaviour?.total_visible?.status === "fail") problems.push("no visible total");
  return problems.length ? problems : [`checkout behaviour not read${behaviour?.error ? ` (${trim(behaviour.error)})` : ""}`];
}

function commerceStructureAssertionFromEvidence(page, evidence, { designCopied = false } = {}) {
  const checks = Array.isArray(evidence?.checks) ? evidence.checks : [];
  if (!checks.length) {
    return assertion({
      id: `browser-commerce-structure:${page.page_id}`,
      family: "browser-runtime",
      page,
      status: STATUS.MANUAL_REVIEW,
      severity: SEVERITY.WARN,
      expected: "template-family rendered commerce structure contract",
      actual: "contract has no machine-checkable selectors",
      evidence,
    });
  }
  const classified = checks.map((check) => ({ ...check, kind: isFamilyShellCheck(check) ? "family_shell" : "sdk_wiring" }));
  const failed = classified.filter((check) => check.status === "fail");
  // A checkout copied from the campaign's own design never had the family's
  // wrapper and columns, so their results are information only (F-252): the
  // checkout form, its bound fields, a visible total and the SDK wiring decide
  // the row. One that carries the whole shell is judged as a starter page is.
  const shellMissing = failed.filter((check) => check.kind === "family_shell");
  if (designCopied && shellMissing.length) {
    const wiringMissing = failed.filter((check) => check.kind !== "family_shell");
    const problems = [
      ...checkoutBehaviourProblems(evidence.behaviour),
      ...(wiringMissing.length ? [`missing SDK selector(s) ${wiringMissing.map((check) => check.name).join(", ")}`] : []),
    ];
    return assertion({
      id: `browser-commerce-structure:${page.page_id}`,
      family: "browser-runtime",
      page,
      status: problems.length ? STATUS.FAIL : STATUS.PASS,
      severity: problems.length ? SEVERITY.WARN : SEVERITY.INFO,
      expected: "design-copied checkout has a checkout form, its bound fields, a visible total and the SDK selectors",
      actual: `${problems.length ? problems.join("; ") : "the checkout form, bound fields, visible total and SDK selectors pass"}; information only on a design-copied checkout: no ${shellMissing.map((check) => check.name).join(", ")}`,
      evidence: { ...evidence, checks: classified },
    });
  }
  // A missing family-shell selector is a warning only when nothing else failed
  // and the behaviour probe ran and passed; absent or failing behaviour
  // evidence keeps the row a failure.
  const shellOnly = failed.length > 0 && failed.every((check) => check.kind === "family_shell");
  const behaviourPassed = evidence?.behaviour?.status === "pass";
  const relaxed = shellOnly && behaviourPassed;
  const missing = `${checks.length - failed.length}/${checks.length} structure check(s) passed; missing ${failed.map((check) => check.name).join(", ")}`;
  return assertion({
    id: `browser-commerce-structure:${page.page_id}`,
    family: "browser-runtime",
    page,
    status: !failed.length ? STATUS.PASS : relaxed ? STATUS.WARN : STATUS.FAIL,
    severity: failed.length ? SEVERITY.WARN : undefined,
    expected: "rendered checkout conforms to the selected template-family commerce structure contract",
    actual: !failed.length
      ? `${checks.length}/${checks.length} structure check(s) passed`
      : relaxed
        ? `${missing}; the checkout form, bound fields and visible total pass, so the missing family shell is source-owned`
        : missing,
    evidence: { ...evidence, checks: classified },
  });
}

function isPlainObject(value) {
  return value && typeof value === "object" && !Array.isArray(value);
}

// The readiness rule of the contrast check's documentMeasurability: a page
// that declares the SDK (a data-next-sdk-loading body, or the loader script in
// the document or any open shadow root) is ready once the body's
// data-next-sdk-loading is "false" or <html> carries next-display-ready or
// (SDK 0.5, which never sets data-next-sdk-loading) data-next-ready. 0.5 sets
// data-next-error="config|load|campaign" on <html> when it cannot start; the
// wait stops there, as `error`, since the page will never report ready.
// The poll runs every 100 ms, not every frame, and reads the page without
// writing to it. Bounded and tolerant: a page that never
// reports ready is read after the cap, so the checks still say what they see.
// `budgetMs`, inside a test-order step, is that step's remaining time. The
// wait first holds back two settle allowances of it (a step can load a second
// page after this one) and takes at most half of what is left, so the step's
// own work keeps its time; with nothing to spare it waits 250 ms.
// Resolves to { state, ms, error? }: state is not_declared (no SDK on the
// page), ready, error (with the data-next-error value), timeout, or
// unreadable (the page could not be read, as when it navigated away during
// the wait). It never throws.
async function waitForSdkDisplayReady(page, budgetMs = null) {
  const started = performance.now();
  const timeout = Math.max(250, Math.min(SDK_DISPLAY_READY_TIMEOUT_MS, budgetMs === null ? Infinity : (budgetMs - 2 * DEFAULT_SETTLE_TIMEOUT_MS) / 2));
  const state = await page.waitForFunction((attributes) => {
    // Read without writing to the page. A page that does not declare the SDK on
    // the first poll returns at once, as the contrast check reads it: the loader
    // is static markup in the page head, so a loader injected later by script is
    // not waited for.
    const trees = [document];
    for (let i = 0; i < trees.length; i += 1) {
      for (const node of trees[i].querySelectorAll("*")) if (node.shadowRoot) trees.push(node.shadowRoot);
    }
    const declared = Boolean(document.body?.hasAttribute("data-next-sdk-loading"))
      || trees.some((tree) => Array.from(tree.querySelectorAll("script[src]")).some((script) => /campaign-cart(?:@[^"']*)?\/dist\/loader\.js/i.test(script.getAttribute("src"))));
    if (!declared) return "not_declared";
    const error = document.documentElement.getAttribute(attributes.error);
    if (error !== null && attributes.errors.includes(error)) return `error:${error}`;
    return document.body?.getAttribute("data-next-sdk-loading") === "false"
      || document.documentElement.classList.contains("next-display-ready")
      || document.documentElement.hasAttribute(attributes.ready) ? "ready" : false;
  }, { ready: SDK_05_READY_ATTRIBUTE, error: SDK_05_ERROR_ATTRIBUTE, errors: [...SDK_05_ERROR_VALUES] }, { timeout, polling: 100 })
    .then((handle) => handle.jsonValue())
    .catch((error) => (error?.name === "TimeoutError" ? "timeout" : "unreadable"));
  if (typeof state === "string" && state.startsWith("error:")) return { state: "error", error: state.slice("error:".length), ms: elapsedMilliseconds(started) };
  return { state, ms: elapsedMilliseconds(started) };
}

async function settleCheckoutCommerce(browserPage) {
  await browserPage.waitForSelector([
    '[data-next-express-checkout="buttons"] .payment-btn',
    ...checkoutFieldSelectors("cc-number"),
    '#spreedly-number',
    '[data-next-bundle-card]',
    '[data-next-toggle-card]',
  ].join(", "), { timeout: 8000 }).catch(() => {});
  // The card host div is static HTML; its iframe is what the SDK mounts, and
  // it measures 0 px while the form still carries next-loading-spreedly. One
  // bounded wait for both, after the SDK display-ready wait; a card that never
  // mounts is then measured, and fails, as before.
  if (await browserPage.locator(CARD_NUMBER_HOST).count().catch(() => 0)) {
    await browserPage.waitForFunction((frame) => Boolean(document.querySelector(frame)) && !document.querySelector(".next-loading-spreedly"), CARD_NUMBER_FRAME, { timeout: 8000 }).catch(() => {});
  }
  await browserPage.waitForTimeout(1000).catch(() => {});
}

async function paymentSurfaceGeometry(browserPage) {
  return browserPage.evaluate((selectors) => {
    return {
      fields: selectors.flatMap((selector) => Array.from(document.querySelectorAll(selector)).map((field) => {
        const hostRect = field.getBoundingClientRect();
        const iframe = field.querySelector("iframe");
        const iframeRect = iframe?.getBoundingClientRect();
        const hostCenter = hostRect.y + hostRect.height / 2;
        const iframeCenter = iframeRect ? iframeRect.y + iframeRect.height / 2 : 0;
        return {
          id: field.id || field.getAttribute("data-next-checkout-field") || field.getAttribute("data-next-field") || selector,
          host: {
            width: Math.round(hostRect.width),
            height: Math.round(hostRect.height),
          },
          iframe: {
            width: Math.round(iframeRect?.width || 0),
            height: Math.round(iframeRect?.height || 0),
          },
          centerDelta: iframeRect ? Math.round(Math.abs(hostCenter - iframeCenter)) : null,
        };
      })),
    };
  }, [CARD_NUMBER_HOST, CVV_HOST]).catch(() => ({ fields: [] }));
}

function paymentGeometryAcceptable(geometry) {
  if (!geometry.fields.length) return false;
  return geometry.fields.every((field) => {
    const hostHeight = Number(field.host?.height || 0);
    const iframeHeight = Number(field.iframe?.height || 0);
    const centerDelta = Number(field.centerDelta ?? 999);
    if (hostHeight < 42 || hostHeight > 64) return false;
    if (iframeHeight <= 0 || iframeHeight > hostHeight * 0.72) return false;
    return centerDelta <= 8;
  });
}

async function expressCheckoutGeometry(browserPage) {
  return browserPage.evaluate(() => ({
    buttons: Array.from(document.querySelectorAll('[data-next-express-checkout="buttons"] .payment-btn')).map((button) => {
      const rect = button.getBoundingClientRect();
      return {
        kind: button.getAttribute("data-next-express-checkout") || null,
        className: button.className || "",
        width: Math.round(rect.width),
        height: Math.round(rect.height),
      };
    }),
  })).catch(() => ({ buttons: [] }));
}

async function checkoutBundleSelectorEvidence(browserPage) {
  return browserPage.evaluate(() => {
    const hasVisibleMoney = (value) => {
      const text = String(value || "").replace(/\s+/g, " ").trim();
      if (!text || /^[-–—]+$/.test(text)) return false;
      if (/^[\d.,\s]+%$/.test(text)) return false;
      const currency = "(?:[$€£¥₹₩₽₺₴₦₫₱₪₡₲₵]|USD|CAD|AUD|NZD|EUR|GBP|JPY|CHF|SEK|NOK|DKK|PLN|CZK|HUF|RON|BGN|BRL|MXN|ARS|CLP|COP|PEN|ZAR|INR|KRW|CNY|RMB|HKD|SGD|THB|TRY|AED|SAR)";
      const number = "(?:\\d{1,3}(?:[,.\\s]\\d{3})*(?:[,.]\\d{1,2})?|\\d+(?:[,.]\\d+)?)";
      return new RegExp(`(?:${currency}\\s*${number}|${number}\\s*${currency}|${number})`, "i").test(text);
    };
    const cards = Array.from(document.querySelectorAll("[data-next-bundle-card]")).filter((card) => {
      const rect = card.getBoundingClientRect();
      const style = getComputedStyle(card);
      return rect.width > 0 && rect.height > 0 && style.display !== "none" && style.visibility !== "hidden";
    }).map((card, index) => {
      const rect = card.getBoundingClientRect();
      const priceNodes = Array.from(card.querySelectorAll('[data-next-bundle-display*="price" i], [data-next-display*="price" i], .price'));
      const prices = priceNodes.map((node) => node.textContent.trim()).filter(Boolean);
      const selected = card.classList.contains("next-selected")
        || card.getAttribute("aria-checked") === "true"
        || card.querySelector('input[type="radio"], input[type="checkbox"]')?.checked === true;
      return {
        index,
        id: card.getAttribute("data-next-bundle-id") || card.getAttribute("data-next-package-id") || null,
        selected,
        width: Math.round(rect.width),
        height: Math.round(rect.height),
        prices,
        hasVisiblePrice: prices.some(hasVisibleMoney),
      };
    });
    return {
      selectedCount: cards.filter((card) => card.selected).length,
      cards,
    };
  }).catch(() => ({ selectedCount: 0, cards: [] }));
}

async function checkoutOrderBumpEvidence(browserPage) {
  return browserPage
    .evaluate(orderBumpEvidenceScript(), ORDER_BUMP_PROBE_INPUT)
    .catch(() => ({ toggles: [] }));
}

// --- Declared checkout offer surfaces (exit_intent / promo_code_input) ---
// CampaignSpec declares these on the checkout page and the QA contract says
// browser QA drives them. Until #271 nothing asserted them at all, so a
// campaign could declare `exit_intent` with an offer code, ship no exit-intent
// markup whatsoever, and collect a clean verdict: the absence of a check read
// as a pass. These assertions exist so a declared surface that was never built
// is a blocker, and a surface that is built but cannot be proven wired to the
// declared code is visible rather than silent.

// Exit-intent markup lives inside a <template> until the pop is triggered, so
// presence is a DOM-tree question, not a visibility one. The starter families
// ship `<template data-template="exit-intent">` wrapping `.exit-intent-popup`
// with a `[data-exit-intent-action="apply-coupon"][data-coupon-code]` CTA;
// the looser class/id selectors catch hand-rolled equivalents.
const EXIT_INTENT_SURFACE_SELECTORS = Object.freeze([
  'template[data-template="exit-intent"]',
  "[data-exit-intent-action]",
  "[data-next-exit-intent]",
  "#exit-intent-popup",
  ".exit-intent-popup",
  '[class*="exit-intent"]',
]);

// Where a built surface exposes the offer code it will apply. Reading it is
// what separates "the pop exists" from "the pop applies the declared offer".
const OFFER_CODE_ATTRIBUTES = Object.freeze([
  "data-coupon-code",
  "data-next-coupon-code",
  "data-offer-code",
  "data-next-offer-code",
]);

function declaredOfferSurface(page, surface) {
  const block = page?.[surface];
  if (!block || typeof block !== "object" || block.enabled !== true) return null;
  return { surface, offer_code: stringArg(block.offer_code) || null };
}

async function checkoutOfferSurfaceAssertions(browserPage, page) {
  const assertions = [];
  const exitIntent = declaredOfferSurface(page, "exit_intent");
  if (exitIntent) {
    const evidence = await offerSurfaceEvidence(browserPage, EXIT_INTENT_SURFACE_SELECTORS);
    assertions.push(exitIntentSurfaceAssertion({ page, declaration: exitIntent, evidence }));
  }
  const promoCodeInput = declaredOfferSurface(page, "promo_code_input");
  if (promoCodeInput) {
    const evidence = await offerSurfaceEvidence(browserPage, COUPON_INPUT_SELECTORS);
    assertions.push(promoCodeSurfaceAssertion({ page, declaration: promoCodeInput, evidence }));
  }
  return assertions;
}

// Counts matches in the live document AND inside every <template> content
// fragment. `document.querySelectorAll` does not descend into template content,
// and correctly built exit-intent markup lives nowhere else before the pop
// fires — scanning the document alone would report a wired pop as missing.
async function offerSurfaceEvidence(browserPage, selectors) {
  return browserPage.evaluate((input) => {
    const isVisible = (element) => {
      if (!element.getBoundingClientRect) return false;
      const rect = element.getBoundingClientRect();
      const style = getComputedStyle(element);
      return rect.width > 0
        && rect.height > 0
        && style.display !== "none"
        && style.visibility !== "hidden";
    };
    const roots = [document, ...Array.from(document.querySelectorAll("template")).map((node) => node.content)];
    const matched = new Set();
    const matchedSelectors = [];
    let visibleCount = 0;
    for (const selector of input.selectors) {
      let selectorHits = 0;
      for (const root of roots) {
        let found = [];
        try {
          found = Array.from(root.querySelectorAll(selector));
        } catch {
          // An invalid selector is a bug in this list, not in the campaign.
          continue;
        }
        for (const element of found) {
          if (matched.has(element)) continue;
          matched.add(element);
          selectorHits += 1;
          // Elements inside template content are not laid out, so they are
          // never "visible" — that is the expected state for exit intent.
          if (root === document && isVisible(element)) visibleCount += 1;
        }
      }
      if (selectorHits) matchedSelectors.push(selector);
    }
    const codes = new Set();
    for (const element of matched) {
      for (const attribute of input.codeAttributes) {
        const value = element.getAttribute?.(attribute);
        if (value && value.trim()) codes.add(value.trim());
      }
      for (const attribute of input.codeAttributes) {
        let carriers = [];
        try {
          carriers = Array.from(element.querySelectorAll?.(`[${attribute}]`) || []);
        } catch {
          carriers = [];
        }
        for (const carrier of carriers) {
          const value = carrier.getAttribute(attribute);
          if (value && value.trim()) codes.add(value.trim());
        }
      }
    }
    return {
      match_count: matched.size,
      visible_count: visibleCount,
      matched_selectors: matchedSelectors,
      offer_codes: [...codes].slice(0, 10),
    };
  }, { selectors: [...selectors], codeAttributes: [...OFFER_CODE_ATTRIBUTES] })
    .catch((error) => ({
      match_count: 0,
      visible_count: 0,
      matched_selectors: [],
      offer_codes: [],
      collector_error: error instanceof Error ? error.message : String(error),
    }));
}

function offerCodeWired(declaredCode, foundCodes) {
  if (!declaredCode) return false;
  return (foundCodes || []).some((code) => normalizeLabel(code) === normalizeLabel(declaredCode));
}

function exitIntentSurfaceAssertion({ page, declaration, evidence }) {
  const selectors = [...EXIT_INTENT_SURFACE_SELECTORS];
  const base = {
    id: `browser-exit-intent-surface:${page.page_id}`,
    family: "browser-runtime",
    page,
    expected: declaration.offer_code
      ? `rendered exit-intent surface wired to declared offer code ${declaration.offer_code}`
      : "rendered exit-intent surface for the declared checkout exit_intent",
  };
  const evidenceBlock = {
    declared: declaration,
    selectors,
    ...evidence,
    next_step: "Include the family's exit-intent partial on the checkout page and wire it to the mapped offer code through the SDK coupon path, or drop exit_intent from CampaignSpec.",
  };
  if (evidence.collector_error) {
    // The collector did not find nothing; it could not look. Reporting that as
    // an absent surface would be the exact silent-failure shape these
    // assertions exist to remove, one level up.
    return assertion({
      ...base,
      status: STATUS.SKIPPED,
      actual: `exit-intent surface could not be read: ${evidence.collector_error}`,
      evidence: evidenceBlock,
    });
  }
  if (!evidence.match_count) {
    // Declared and absent. The spec promises the shopper an offer that the
    // built page cannot deliver, so this blocks rather than warns.
    return assertion({
      ...base,
      status: STATUS.FAIL,
      severity: SEVERITY.BLOCKER,
      actual: "no exit-intent markup found in the rendered document or any <template> content",
      evidence: evidenceBlock,
    });
  }
  if (offerCodeWired(declaration.offer_code, evidence.offer_codes)) {
    return assertion({
      ...base,
      status: STATUS.PASS,
      actual: `exit-intent markup present (${evidence.match_count} node(s)) carrying offer code ${declaration.offer_code}`,
      evidence: evidenceBlock,
    });
  }
  // Present but the mapped code cannot be read off the markup: the pop may
  // still apply it from page JS. Real enough to surface, not proven broken.
  return assertion({
    ...base,
    status: STATUS.MANUAL_REVIEW,
    severity: SEVERITY.WARN,
    actual: declaration.offer_code
      ? `exit-intent markup present (${evidence.match_count} node(s)) but no offer-code hook matching ${declaration.offer_code}${evidence.offer_codes.length ? ` (found ${evidence.offer_codes.join(", ")})` : ""}`
      : `exit-intent markup present (${evidence.match_count} node(s)); CampaignSpec declares no offer_code to verify against`,
    evidence: evidenceBlock,
  });
}

function promoCodeSurfaceAssertion({ page, declaration, evidence }) {
  const selectors = [...COUPON_INPUT_SELECTORS];
  const base = {
    id: `browser-promo-code-surface:${page.page_id}`,
    family: "browser-runtime",
    page,
    expected: "rendered promo/coupon code input on the checkout page for the declared promo_code_input",
  };
  const evidenceBlock = {
    declared: declaration,
    selectors,
    ...evidence,
    next_step: "Render a coupon/promo input on checkout and apply the mapped offer code through the SDK coupon path, or drop promo_code_input from CampaignSpec.",
  };
  if (evidence.collector_error) {
    // The collector did not find nothing; it could not look. Reporting that as
    // an absent surface would be the exact silent-failure shape these
    // assertions exist to remove, one level up.
    return assertion({
      ...base,
      status: STATUS.SKIPPED,
      actual: `promo/coupon code surface could not be read: ${evidence.collector_error}`,
      evidence: evidenceBlock,
    });
  }
  if (!evidence.match_count) {
    return assertion({
      ...base,
      status: STATUS.FAIL,
      severity: SEVERITY.BLOCKER,
      actual: "no coupon/promo code input found on the checkout page",
      evidence: evidenceBlock,
    });
  }
  if (evidence.visible_count > 0) {
    return assertion({
      ...base,
      status: STATUS.PASS,
      actual: `${evidence.visible_count} visible coupon/promo input(s) (${evidence.matched_selectors.join(", ")})`,
      evidence: evidenceBlock,
    });
  }
  // A collapsed "Have a coupon?" disclosure is the common shape here, and the
  // typed-card runner reveals it before typing. Present-but-hidden is not
  // provably broken from a static page read.
  return assertion({
    ...base,
    status: STATUS.MANUAL_REVIEW,
    severity: SEVERITY.WARN,
    actual: `${evidence.match_count} coupon/promo input(s) present but none visible; the surface may sit behind a disclosure control`,
    evidence: evidenceBlock,
  });
}

// --- Template brand residue + pricing visibility (template-brand-contract driven) ---
// Browser collectors gather raw computed-style/visibility evidence; pure
// functions below turn that evidence into assertions so the decisions are
// testable without Playwright.

// Template-owned commerce pages. "select" is the two-step bundle-selection
// step: it is template-owned and SDK-driven, so the brand contracts already
// scope logo and computed-style residue to it — that scoping was inert until
// "select" became a real page type, because no spec-valid page could carry it.

function contractPageType(page) {
  const type = String(page?.page_type || "").toLowerCase();
  if (type === "thankyou") return "receipt";
  // A checkout step renders the family's checkout surface without taking
  // payment (campaigns-os#641); the brand contract keys that surface "checkout".
  return type === "checkout_step" ? "checkout" : type;
}

// The palette-residue rows (style, logo, payment chrome) take their severity
// from the theme gate: blocker while the gate is live, warn once an operator
// has recorded a waiver (or the gate does not apply). A row that carries warn
// severity is a warning, so it reports `status: warn` like every other
// warn-severity row in the verdict — not `status: fail` with a warn tag, which
// read as an unwaived failure next to the `warn` a missing selector already
// reports. Placeholder-text residue never comes through here: it is a fixed
// blocker the waiver does not soften.
function paletteResidueOutcome(severity) {
  return severity === SEVERITY.WARN
    ? { status: STATUS.WARN, severity: SEVERITY.WARN }
    : { status: STATUS.FAIL, severity };
}

async function templateResidueAssertions(browserPage, page, options = {}) {
  const contract = options.brandContract;
  const pageType = contractPageType(page);
  if (!contract || !RESIDUE_PAGE_TYPES.includes(pageType)) return [];
  const severity = options.residueSeverity || SEVERITY.BLOCKER;
  const assertions = [];

  // One predicate, shared with everything that needs to know whether palette
  // residue applies to a family (see template-brand-contract.mjs): a second
  // derivation is how a warning about this check drifts from the check.
  const forbidden = forbiddenComputedColors(contract);
  const styleChecks = paletteResidueStyleChecks(contract, pageType);
  if (styleChecks.length) {
    const evidence = await collectComputedStyleEvidence(browserPage, styleChecks);
    assertions.push(...computedStyleResidueAssertions({ page, evidence, forbidden, severity }));
  }

  const logo = contract.default_residue?.logo;
  if (logo?.selector && (logo.page_types || []).includes(pageType)) {
    const sources = await collectLogoSources(browserPage, logo.selector);
    assertions.push(logoResidueAssertion({ page, logo, sources, severity }));
  }

  const chrome = contract.default_residue?.payment_chrome;
  const supported = options.supportedPaymentMethods;
  if (chrome && Array.isArray(supported) && supported.length) {
    const unsupported = (chrome.methods || []).filter((method) => !supported.includes(method));
    if (unsupported.length) {
      // Logos the template still keeps hidden (payment-logos.html) are gated,
      // not residue; a revealed one stays in the HTML and is judged below.
      const html = withoutHiddenPaymentLogos(await browserPage.content().catch(() => ""));
      // One evaluate for ALL unsupported methods' selectors; partition the
      // visibility results per method in JS to keep browser round-trips flat.
      const artifactsByMethod = new Map(unsupported.map((method) => [method, methodPaymentArtifacts(chrome, method)]));
      // Shared across every method on this page: the same strip is commonly
      // attributed to all of them.
      const assetTextCache = new Map();
      const shippedHashes = paymentChromeAssetHashes(chrome);
      const allSelectors = [...new Set([...artifactsByMethod.values()].flatMap((artifacts) => artifacts.selectors))];
      const allVisibleMatches = await collectVisibleSelectorMatches(browserPage, allSelectors);
      for (const method of unsupported) {
        const artifacts = artifactsByMethod.get(method);
        const visibleMatches = allVisibleMatches.filter((match) => artifacts.selectors.includes(match.selector));
        const clearedAssets = clearedPaymentChromeAssets(chrome, method);
        const { residue, edited, starter } = await partitionReferencedAssets(browserPage, {
          html,
          pageUrl: page.url,
          referencedAssets: referencedAssetBasenames(html, [...artifacts.assets, ...clearedAssets]),
          clearedAssets: referencedAssetBasenames(html, clearedAssets),
          method,
          cache: assetTextCache,
          shippedHashes,
        });
        assertions.push(paymentChromeResidueAssertion({
          page,
          method,
          artifacts,
          visibleMatches,
          referencedAssets: residue,
          editedAssets: edited,
          starterAssets: starter,
          severity,
        }));
      }
    }
  }

  return assertions;
}

// H3.1 — Text-residue gate. Literal placeholder copy (Lorem / Placeholder /
// TODO / Product Name ...) is never shippable, so this is a fixed BLOCKER that
// does NOT soften under a theme-gate waiver the way the color-residue gate
// does. Runs on every page type the contract lists (commerce + presell +
// landing), since placeholder text is wrong everywhere — not just on commerce
// surfaces. Scans VISIBLE rendered text (body.innerText), so class names,
// comments, and data attributes can't false-trip the blocker.
async function templatePlaceholderTextAssertions(browserPage, page, options = {}) {
  const config = placeholderTextResidueConfig(options.brandContract);
  if (!config) return [];
  const pageType = contractPageType(page);
  if (config.pageTypes && !config.pageTypes.includes(pageType)) return [];
  const text = await collectVisibleText(browserPage);
  const matches = placeholderTextResidueMatches(text, config.terms);
  return [placeholderTextResidueAssertion({ page, terms: config.terms, matches, severity: SEVERITY.BLOCKER })];
}

async function collectVisibleText(browserPage) {
  return browserPage
    .evaluate(() => (document.body ? document.body.innerText || "" : ""))
    .catch(() => "");
}

function placeholderTextResidueAssertion({ page, terms, matches, severity }) {
  const found = summarizePlaceholderTerms(matches);
  const status = found.length ? STATUS.FAIL : STATUS.PASS;
  return assertion({
    id: `template-residue:${page.page_id}${PLACEHOLDER_TEXT_ASSERTION_SUFFIX}`,
    family: "template_residue",
    page,
    status,
    severity: status === STATUS.FAIL ? severity : undefined,
    expected: "no literal template placeholder text in rendered output",
    actual: found.length ? `placeholder text rendered: ${found.join(", ")}` : "no placeholder text rendered",
    evidence: {
      terms,
      found,
      occurrences: matches.slice(0, 10).map((match) => ({ term: match.term, match: match.match })),
      page_url: page.url,
    },
  });
}

// H3.2 — Demo-asset fidelity flag. WARNING (not a blocker): a built campaign
// that still references the template's own demo placeholders (1x1 spacer SVGs,
// starter imagery) should be re-skinned, but a shipped placeholder is a
// quality flag, not a hard stop. One signal: the family contract's named demo
// assets referenced via DOM asset attributes (src/currentSrc/srcset/data-src/
// poster/href/background-image).
//
// Matches against actual asset references, NOT the raw HTML string: a basename
// like "1x1_1.svg" quoted in alt text, a comment, or a JSON blob must not
// false-trip the flag — only a real asset reference counts.
async function templateDemoAssetAssertions(browserPage, page, options = {}) {
  const config = demoAssetConfig(options.brandContract);
  if (!config) return [];
  const pageType = contractPageType(page);
  if (config.pageTypes && !config.pageTypes.includes(pageType)) return [];
  const assetRefs = await collectAssetReferenceSources(browserPage);
  const namedHits = referencedDemoAssetBasenames(assetRefs.join("\n"), config.assetBasenames);
  return [demoAssetResidueAssertion({ page, namedHits })];
}

// All real asset references on the page: src/currentSrc/srcset/data-src/poster
// on media elements, href on <link>, and inline background-image url(). Used so
// the demo-asset flag keys off actual references, not substring noise in copy.
async function collectAssetReferenceSources(browserPage) {
  return browserPage.evaluate(() => {
    const urls = [];
    const push = (value) => { if (value && typeof value === "string") urls.push(value); };
    const selector = "img, source, video, audio, iframe, embed, object, link, [style], [data-src], [poster]";
    for (const el of document.querySelectorAll(selector)) {
      push(el.getAttribute("src"));
      push(el.currentSrc);
      push(el.getAttribute("data-src"));
      push(el.getAttribute("poster"));
      push(el.getAttribute("srcset"));
      push(el.getAttribute("data"));
      if (el.tagName === "LINK") push(el.getAttribute("href"));
      const bg = el.style && el.style.backgroundImage;
      if (bg && bg !== "none") push(bg);
    }
    return urls;
  }).catch(() => []);
}

function demoAssetResidueAssertion({ page, namedHits }) {
  const named = namedHits || [];
  const offending = named.length > 0;
  return assertion({
    id: `template-residue:${page.page_id}:demo-asset`,
    family: "template_residue",
    page,
    status: offending ? STATUS.WARN : STATUS.PASS,
    severity: offending ? SEVERITY.WARN : undefined,
    expected: "campaign assets replace template demo placeholders (re-skin before launch)",
    actual: offending ? `template demo assets still referenced: ${named.join(", ")}` : "no template demo asset residue",
    evidence: { named_hits: named, page_url: page.url },
  });
}

async function collectComputedStyleEvidence(browserPage, checks) {
  const input = checks.map((check) => ({
    id: check.id,
    selector: check.selector,
    properties: check.properties || [],
    optional: check.optional === true,
  }));
  return browserPage.evaluate((entries) => entries.map((entry) => {
    let element = null;
    try {
      element = document.querySelector(entry.selector);
    } catch {
      element = null;
    }
    if (!element) return { ...entry, found: false, properties: {} };
    const style = getComputedStyle(element);
    const properties = {};
    for (const property of entry.properties) properties[property] = style.getPropertyValue(property);
    return { ...entry, found: true, properties };
  }), input).catch(() => input.map((entry) => ({ ...entry, found: false, properties: {}, inspection_error: true })));
}

function computedStyleResidueAssertions({ page, evidence, forbidden, severity }) {
  return evidence.map((entry) => {
    if (!entry.found) {
      return assertion({
        id: `template-residue:${page.page_id}:style:${entry.id}`,
        family: "template_residue",
        page,
        status: entry.optional ? STATUS.SKIPPED : STATUS.WARN,
        severity: entry.optional ? undefined : SEVERITY.WARN,
        expected: `selector present for computed-style residue inspection: ${entry.selector}`,
        actual: "selector not found",
        evidence: {
          selector: entry.selector,
          page_url: page.url,
          note: entry.optional ? "optional contract selector" : "Selector drift is a contract bug, not a campaign blocker.",
        },
      });
    }
    const hits = [];
    for (const [property, raw] of Object.entries(entry.properties || {})) {
      const normalized = normalizeCssColor(raw);
      const match = normalized ? forbidden.find((color) => color.rgb === normalized) : null;
      if (match) hits.push({ property, actual: String(raw).trim(), token: match.token, rgb: match.rgb });
    }
    if (!hits.length) {
      return assertion({
        id: `template-residue:${page.page_id}:style:${entry.id}`,
        family: "template_residue",
        page,
        status: STATUS.PASS,
        expected: "no starter-default palette on inspected commerce surface",
        actual: "campaign palette applied",
        evidence: { selector: entry.selector, properties: entry.properties, page_url: page.url },
      });
    }
    const first = hits[0];
    return assertion({
      id: `template-residue:${page.page_id}:style:${entry.id}`,
      family: "template_residue",
      page,
      ...paletteResidueOutcome(severity),
      expected: `not ${first.rgb} (starter default ${first.token})`,
      actual: first.actual,
      evidence: {
        selector: entry.selector,
        property: first.property,
        expected: `not ${first.rgb} (starter default ${first.token})`,
        actual: first.actual,
        page_url: page.url,
        matches: hits,
      },
    });
  });
}

async function collectLogoSources(browserPage, selector) {
  return browserPage.evaluate((target) => {
    try {
      const sources = [];
      for (const element of document.querySelectorAll(target)) {
        // Prefer the resolved currentSrc (handles <picture>/srcset/lazy-loaded
        // imgs), but also inspect src/data-src so a lazy-loaded starter
        // logo (<img loading="lazy" data-src="next-logo.png">) is still caught,
        // and drop inline data: placeholders so a lazy placeholder is not
        // treated as a real logo reference.
        for (const candidate of [element.currentSrc, element.getAttribute("src"), element.getAttribute("data-src")]) {
          if (candidate && !candidate.startsWith("data:")) sources.push(candidate);
        }
      }
      return sources;
    } catch {
      return [];
    }
  }, selector).catch(() => []);
}

function logoResidueAssertion({ page, logo, sources, severity }) {
  const basename = String(logo.asset || "").split("/").pop();
  const offenders = basename ? sources.filter((src) => String(src).includes(basename)) : [];
  const outcome = offenders.length
    ? paletteResidueOutcome(severity)
    : { status: sources.length ? STATUS.PASS : STATUS.SKIPPED, severity: undefined };
  return assertion({
    id: `template-residue:${page.page_id}:logo`,
    family: "template_residue",
    page,
    ...outcome,
    expected: `campaign brand logo, not starter ${basename}`,
    actual: offenders.length
      ? `starter logo asset still referenced (${offenders.length} element(s))`
      : sources.length
        ? "no starter logo asset referenced"
        : "no logo element matched the contract selector",
    evidence: { selector: logo.selector, asset: logo.asset, sources: sources.slice(0, 5), page_url: page.url },
  });
}

// Selectors/assets belonging to one payment method; the partition lives in
// template-brand-contract.mjs so doctor's static checkout scan and this browser
// gate read the same contract the same way.
function methodPaymentArtifacts(chrome, method) {
  return paymentChromeArtifacts(chrome, method);
}

async function collectVisibleSelectorMatches(browserPage, selectors) {
  if (!selectors.length) return [];
  return browserPage.evaluate((targets) => {
    const visible = (element) => {
      const rect = element.getBoundingClientRect();
      const style = getComputedStyle(element);
      return rect.width > 0 && rect.height > 0 && style.display !== "none" && style.visibility !== "hidden";
    };
    const matches = [];
    for (const selector of targets) {
      try {
        const count = Array.from(document.querySelectorAll(selector)).filter(visible).length;
        if (count > 0) matches.push({ selector, visible_count: count });
      } catch {
        // invalid selector: contract bug surfaced elsewhere
      }
    }
    return matches;
  }, selectors).catch(() => []);
}

function referencedAssetBasenames(html, assets) {
  const text = typeof html === "string" ? html : "";
  const basenames = [...new Set(assets.map((asset) => String(asset || "").split("/").pop()).filter(Boolean))];
  return basenames.filter((basename) => text.includes(basename));
}

// Does the asset's own text still carry this method's chrome? The contract keys
// residue on the referenced BASENAME, which is right for a template strip left
// in place and wrong for one edited in place: on 2026-09-06 a polish operator
// removed the PayPal and Klarna marks from inside upsell-payment-logos.svg, the
// basename stayed referenced, four blockers fired against an asset that no
// longer carried any chrome, and the repair loop's remedy then deleted a
// cards-only trust strip that was fine.
//
// This token match is the FALLBACK, for a contract entry that carries no
// shipped hash. It cannot be the primary test: the shipped
// upsell-payment-logos.svg draws its PayPal wordmark as bare path data with no
// <text>, <title>, aria-label or id naming the method, so on its own this
// reads the untouched starter strip as "edited" and the residue it exists to
// catch as manual review. The byte hash (assetBytesMatchShipped) settles
// untouched-vs-edited; this only speaks when no hash is on record.
function assetTextCarriesMethod(text, method) {
  const compact = (value) => String(value || "").toLowerCase().replace(/[\s_-]+/g, "");
  return compact(text).includes(compact(method));
}

// The primary test: are the served bytes the starter's own? The contract
// records the sha256 of each chrome asset as shipped (payment_chrome.asset_sha256,
// hashed from the starter-templates checkout at the catalog pin), so the
// runner does not need a checkout of the template to compare against — one
// digest of what the page served is enough. The digest is over the served
// bytes exactly as fetched (fetchAssetBytes), the same bytes
// check-template-doctrine hashes off disk, so the two can only disagree when
// the file really differs.
function assetBytesMatchShipped(bytes, shipped) {
  if (!Buffer.isBuffer(bytes) || typeof shipped !== "string") return false;
  return createHash("sha256").update(bytes).digest("hex") === shipped;
}

// SVG only, and deliberately. A raster or a font tells us nothing by its bytes,
// so it keeps today's behaviour rather than being cleared by a check that cannot
// see into it.
function isTextualAsset(basename) {
  return /\.svg(?:[?#]|$)/i.test(String(basename || ""));
}

// The first reference to this basename in the page HTML, resolved against the
// page. Assets are referenced from img/src, <use href>, CSS url() and inline
// styles in roughly equal measure here, so this matches the reference wherever it
// sits rather than enumerating element types — but it anchors on the delimiters
// a reference actually has, rather than scooping up whatever non-quote text
// precedes the name. Each pattern keeps any ?query#fragment the reference
// carries, so a cache-busted URL is fetched as deployed rather than bare.
function referencedAssetUrl(html, basename, pageUrl) {
  const escaped = basename.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const patterns = [
    // CSS url(), quoted or bare. FIRST, because a style attribute is itself a
    // quoted value: matching the attribute pattern first would capture the whole
    // `background:url(...)` declaration and resolve it as a path.
    new RegExp(`url\\(\\s*["']?([^"')\\s]*${escaped}[^"')\\s]*)["']?\\s*\\)`, "i"),
    // A quoted attribute value: src="../images/name.svg?v=4"
    new RegExp(`["']([^"']*${escaped}[^"']*)["']`),
    // An unquoted attribute value: src=name.svg
    new RegExp(`=\\s*([^"'\\s>]*${escaped}[^"'\\s>]*)`),
  ];
  for (const pattern of patterns) {
    const match = pattern.exec(String(html || ""));
    if (!match || !match[1]) continue;
    try {
      return new URL(match[1], pageUrl).toString();
    } catch {
      // A reference we cannot resolve is not a reference we can clear.
    }
  }
  return null;
}

// Every file of this name the page HTML points to, by full address: images/ and
// ./images/ are one folder. A match ends at the name, so ?v=2 is no other file.
function referencedFiles(html, basename, pageUrl) {
  const name = new RegExp(`^.*${basename.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`, "i");
  // Split first: searching the whole page takes minutes on an inlined image.
  const paths = String(html || "").split(/["'\s(=,;]/).flatMap((part) => part.match(name) || []);
  return new Set(paths.map((path) => (URL.canParse(path, pageUrl) ? new URL(path, pageUrl).href : path)));
}

// Splits the referenced basenames into the ones that still carry the method and
// the ones that no longer do. Anything we could not read — not textual, no
// resolvable URL, a failed or non-OK fetch — stays residue: an asset we cannot
// see into must never be cleared by our inability to see into it.
//
// With a shipped hash on record (shippedHashes, basename -> sha256), the served
// bytes decide: equal is the untouched starter asset, residue, also listed under
// `starter` so the verdict can say why; different is edited in place, unless the
// edited bytes still name the method, which is residue still. Without a hash the
// token match alone decides, as before. An asset in `clearedAssets` is one the
// contract says does not show this method as shipped: its shipped bytes are
// dropped, and any others are judged like the rest. A page that names a second
// file of that name keeps the row, because only the first one is read.
async function partitionReferencedAssets(browserPage, { html, pageUrl, referencedAssets, clearedAssets = [], method, cache, assetBounds, shippedHashes }) {
  const residue = [];
  const edited = [];
  const starter = [];
  for (const basename of referencedAssets) {
    if (!isTextualAsset(basename)) {
      residue.push(basename);
      continue;
    }
    const url = referencedAssetUrl(html, basename, pageUrl);
    if (!url) {
      residue.push(basename);
      continue;
    }
    // An asset the contract does not name per method is attributed to every
    // unsupported method, so without this the same strip is fetched once per
    // method. One round-trip per URL per page.
    // The in-flight promise is cached, not the resolved text: callers that share
    // a cache may overlap, and a value cache would let both miss and both fetch.
    let pending = cache instanceof Map ? cache.get(url) : undefined;
    if (pending === undefined) {
      pending = fetchAssetBytes(browserPage, url, assetBounds);
      if (cache instanceof Map) cache.set(url, pending);
    }
    const bytes = await pending;
    if (bytes === null) {
      residue.push(basename);
      continue;
    }
    const shipped = shippedHashes instanceof Map ? shippedHashes.get(basename) : undefined;
    if (shipped && assetBytesMatchShipped(bytes, shipped)) {
      if (clearedAssets.includes(basename) && referencedFiles(html, basename, pageUrl).size === 1) continue;
      residue.push(basename);
      starter.push(basename);
      continue;
    }
    if (assetTextCarriesMethod(bytes.toString("utf8"), method)) residue.push(basename);
    else edited.push(basename);
  }
  return { residue, edited, starter };
}

// Bounds on one referenced-asset read. The assets this reads are payment-logo
// strips and similar text assets (SVG, CSS, JS) named by the template brand
// contract; anything past a couple of MiB is not one of those, and an asset
// that takes longer than the page's own navigation budget to arrive is not
// something QA should wait on. Neither bound makes an asset pass: a read that
// hits one returns null, and null is residue (see partitionReferencedAssets).
const ASSET_FETCH_TIMEOUT_MS = 10000;
const ASSET_FETCH_MAX_BYTES = 2 * 1024 * 1024;

// Runs INSIDE the page: Playwright serialises this function's source, so it may
// use only browser globals and its one argument — no module-scope references.
// Node has the same globals (fetch, AbortController, ReadableStream readers,
// TextDecoder), which is how qa-template-residue.test.mjs runs it against a
// stubbed fetch without a browser.
//
// One deadline covers headers AND body: the abort signal is on the fetch, and
// every body read is raced against the same signal, so a server that answers
// the headers and then stalls the body cannot hold the read open. The byte
// ceiling is enforced on what actually arrives, chunk by chunk — Content-Length
// is honoured when it already exceeds the cap, but a missing or understated
// header changes nothing. Reader and timer are released on every exit.
//
// `raw: true` returns the body's bytes base64-encoded instead of decoded text.
// evaluate() carries only JSON-serialisable values, so bytes cross as a string;
// the caller decodes them to a Buffer. The residue check hashes those bytes,
// and they have to be the served bytes — not a TextDecoder round-trip, which
// drops a BOM and rewrites invalid sequences — or the digest can never agree
// with the one the doctrine check takes over the file on disk.
async function readBoundedAssetText({ target, timeoutMs, maxBytes, raw = false }) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const aborted = new Promise((_, reject) => {
    controller.signal.addEventListener("abort", () => reject(new Error("asset read timed out")), { once: true });
  });
  // Nothing awaits `aborted` unless a read is in flight; keep the rejection from
  // surfacing as unhandled when the fetch finishes first.
  aborted.catch(() => {});
  let reader = null;
  try {
    const response = await Promise.race([fetch(target, { signal: controller.signal }), aborted]);
    if (!response || !response.ok) return null;
    const declared = Number(response.headers?.get?.("content-length"));
    if (Number.isFinite(declared) && declared > maxBytes) return null;
    // A body that cannot be streamed cannot be bounded: Response.text() takes
    // no signal and allocates the whole response before the cap could be
    // checked. Refuse it; unreadable is residue, never a pass.
    if (!response.body || typeof response.body.getReader !== "function") return null;
    reader = response.body.getReader();
    const decoder = raw ? null : new TextDecoder();
    let received = 0;
    let text = "";
    let binary = "";
    for (;;) {
      const { done, value } = await Promise.race([reader.read(), aborted]);
      if (done) break;
      received += value?.byteLength || 0;
      if (received > maxBytes) return null;
      if (raw) {
        // One code unit per byte; sliced so a large chunk cannot overflow the
        // argument list of fromCharCode.
        const bytes = value instanceof Uint8Array ? value : new Uint8Array(value || 0);
        for (let offset = 0; offset < bytes.length; offset += 8192) {
          binary += String.fromCharCode.apply(null, bytes.subarray(offset, offset + 8192));
        }
      } else {
        text += decoder.decode(value, { stream: true });
      }
    }
    return raw ? btoa(binary) : text + decoder.decode();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
    // Not awaited: the read is over, and a slow or misbehaving cancel() must
    // not hold this function past the deadline. The lock releases when the
    // cancel settles.
    if (reader) {
      try { reader.cancel().catch(() => {}); } catch { /* already errored or closed */ }
    }
  }
}

// The page-side read above is bounded, but the evaluate() round-trip that
// carries it is not the page's to bound: a page that is hung, closed, or
// navigating can leave evaluate() pending past any in-page timer. So the
// whole call is raced once more, with a little headroom for the in-page
// deadline to fire first and report normally.
//
// Resolves to the served bytes as a Buffer, or null when unreadable. The
// in-page read returns them base64-encoded; anything that is not a decodable
// base64 string is unreadable.
async function fetchAssetBytes(browserPage, url, { timeoutMs = ASSET_FETCH_TIMEOUT_MS, maxBytes = ASSET_FETCH_MAX_BYTES } = {}) {
  const inPage = Promise.resolve()
    .then(() => browserPage.evaluate(readBoundedAssetText, { target: url, timeoutMs, maxBytes, raw: true }))
    .then((encoded) => decodeAssetBase64(encoded))
    .catch(() => null);
  return settleDiagnosticWithin(inPage, timeoutMs + 1000, null);
}

function decodeAssetBase64(encoded) {
  if (typeof encoded !== "string" || !/^[A-Za-z0-9+/]*={0,2}$/.test(encoded) || encoded.length % 4 !== 0) return null;
  return Buffer.from(encoded, "base64");
}

// The residue row's list: starter assets first, each tagged inline so the
// reader sees which items are the unmodified starter bytes without matching a
// trailing clause back to the list; then the other referenced assets, then the
// visible selectors.
function residueItems({ visibleMatches, referencedAssets, starterAssets }) {
  const starter = new Set(starterAssets);
  return [
    ...referencedAssets.filter((basename) => starter.has(basename)).map((basename) => `${basename} [starter]`),
    ...referencedAssets.filter((basename) => !starter.has(basename)),
    ...visibleMatches.map((match) => match.selector),
  ];
}

function paymentChromeResidueAssertion({
  page,
  method,
  artifacts,
  visibleMatches,
  referencedAssets,
  severity,
  editedAssets = [],
  starterAssets = [],
}) {
  const offending = visibleMatches.length > 0 || referencedAssets.length > 0;
  // No residue, but an asset the contract names is still referenced and no
  // longer carries the chrome. That is not a pass — we matched on a token, and a
  // strip could carry the mark as bare path data — and not a blocker either.
  // manual_review lands the verdict on ready_with_exceptions: a human confirms
  // the removal was intended, and no autonomous repair is dispatched to delete
  // an asset that has already been dealt with.
  const editedOnly = !offending && editedAssets.length > 0;
  const outcome = offending
    ? paletteResidueOutcome(severity)
    : { status: editedOnly ? STATUS.MANUAL_REVIEW : STATUS.PASS, severity: undefined };
  return assertion({
    id: `template-residue:${page.page_id}:payment-chrome:${method}`,
    family: "template_residue",
    page,
    ...outcome,
    expected: `no ${method} chrome: method is not in CampaignSpec available_payment_methods/available_express_payment_methods`,
    actual: offending
      ? `residue found: ${residueItems({ visibleMatches, referencedAssets, starterAssets }).join(", ")}`
      : editedOnly
        ? `edited in place: ${editedAssets.join(", ")} still referenced but no longer carries ${method} chrome — confirm the removal was intended, and remove or rename the asset so QA stops keying on the basename`
        : `no ${method} chrome rendered or referenced`,
    evidence: {
      method,
      selectors: artifacts.selectors,
      assets: artifacts.assets,
      visible_matches: visibleMatches,
      referenced_assets: referencedAssets,
      edited_assets: editedAssets,
      starter_assets: starterAssets,
      page_url: page.url,
    },
  });
}

async function pricingVisibilityAssertions(browserPage, page, options = {}) {
  const surfaces = options.brandContract?.pricing_surfaces?.surfaces;
  if (!surfaces) return [];
  const pageType = contractPageType(page);
  const settle = { timeoutMs: options.priceSettleTimeoutMs };
  if (["upsell", "downsell"].includes(pageType)) {
    const selectors = withSdkPriceDisplaySelectors(surfaces.upsell?.price_row_selectors);
    if (!selectors.length) return [];
    const visibleCount = await settledVisiblePriceRows(browserPage, selectors, { ...settle, offer: true });
    // Nothing priced is visible. QA opens the upsell URL without the order
    // reference a buyer always arrives with, and the SDK keeps an upsell
    // offer `next-hidden` until an order exists. When the URL carries no
    // ref_id and the price rows sit inside a `next-hidden` container, the
    // page shows a state no buyer reaches.
    const orderlessEntry = visibleCount === 0 && !refIdFromUrl(browserPage.url())
      ? await inspectPriceRows(browserPage, selectors, { offer: true, orderless: true })
        .catch((error) => ({ probe_error: trim(error?.message || String(error)).slice(0, 200) }))
      : null;
    return [upsellPriceVisibilityAssertion({ page, selectors, visibleCount, orderlessEntry })];
  }
  if (pageType === "checkout") {
    const selectors = withSdkPriceDisplaySelectors(surfaces.checkout_bundle?.price_row_selectors);
    // Two price surfaces satisfy this check. The contract's bundle price rows
    // are one; the rendered cart-summary total is the other — the same
    // selectors the order-total parity check reads at submit. A family that
    // seeds the cart upstream, or a checkout entered directly before any
    // selection, renders no bundle row but still shows the shopper a total.
    // A contract that declares no bundle selectors at all is that same shape
    // by construction, so the total is still checked; only the bundle count
    // is skipped.
    const totalSelectors = checkoutTotalSelectors();
    // A visible total already passes the row, so the bundle count waits for
    // late SDK prices only when nothing priced shows yet.
    const totalVisibleCount = await countVisiblePriceRows(browserPage, totalSelectors);
    const visibleCount = !selectors.length ? 0
      : totalVisibleCount ? await countVisiblePriceRows(browserPage, selectors)
      : await settledVisiblePriceRows(browserPage, selectors, settle);
    // Nothing priced is visible. When the checkout also has no package
    // selection of its own and the SDK reports an empty cart, the cart is
    // filled on an earlier page (a landing link carrying forcePackageId), and
    // opening the checkout directly shows a state no shopper reaches. The
    // test-order path enters that cart from the landing page instead.
    const emptyEntry = visibleCount === 0 && totalVisibleCount === 0
      ? await Promise.all([
        browserPage.evaluate(sdkCartSnapshotScript()).then((cart) => cart.count),
        browserPage.evaluate(checkoutSelectionSurfaceScript()),
      ]).then(
        ([cart_count, selection_surface]) => ({ cart_count, selection_surface }),
        // A failed probe leaves the row failed, and says why on the row.
        (error) => ({ probe_error: trim(error?.message || String(error)).slice(0, 200) }),
      )
      : null;
    return [checkoutPriceVisibilityAssertion({ page, selectors, visibleCount, totalSelectors, totalVisibleCount, emptyEntry })];
  }
  return [];
}

// Runs in the page before its own scripts. SDK 0.5 writes a display only
// when its text differs (`if (el.textContent !== text) el.textContent = text`),
// so a fallback the page authored as the very price the SDK computes is never
// rewritten, and comparing with the source cannot see the write. The SDK still
// reads the display's text to make that comparison: a price display whose text
// was read by a frame of the Campaign Cart script (`/campaign-cart@<ref>/`) was
// confirmed by the SDK, whether or not it then changed it.
function recordSdkPriceReads() {
  const descriptor = Object.getOwnPropertyDescriptor(Node.prototype, "textContent");
  if (!descriptor?.get || !descriptor.configurable || window.__campaignsOsSdkPriceReads) return;
  const reads = new WeakSet();
  Object.defineProperty(window, "__campaignsOsSdkPriceReads", { value: reads });
  const sdkFrame = /\/campaign-cart@[^/\s]+\//;
  Object.defineProperty(Node.prototype, "textContent", {
    ...descriptor,
    get() {
      if (this.nodeType === 1 && !reads.has(this)
        && (this.hasAttribute("data-next-display") || this.hasAttribute("data-next-bundle-display"))
        && sdkFrame.test(new Error().stack || "")) reads.add(this);
      return descriptor.get.call(this);
    },
  });
}

// Runs in the page. Every visible package.price node as the shopper reads it. The
// 0.4 SDK adds `display-visible` when it writes a node, and nothing else does, so
// a node without it still holds the template's placeholder, whatever that says.
// The 0.5 SDK marks no node (it sets `data-next-ready` on <html> once its first
// render is done, which 0.4 never does). On a 0.5 page a node counts as written
// only when its text is not what the page's source HTML (`source`) authored at
// that display: a node still showing its authored fallback, however plausible
// (`$9.99`), stays a placeholder, unless the SDK read it to compare it with the
// price it computed (recordSdkPriceReads): that display holds the SDK's value.
// With no source to compare, a 0.5 node is never read as written.
// Same package scope as the SDK: the id in the path, then the nearest package id.
// A price the page multiplies by a live quantity is not a unit price: it keeps no
// text, so it stays unresolved instead of being compared.
function collectRenderedPackagePrices(source = null) {
  const textOf = (element) => element.textContent.replace(/\s+/g, " ").trim();
  // Every package.price display in document order, each with its key and its
  // position among the displays of that key, visible or not, so a live display
  // and the source display at the same position can be paired.
  const packageDisplays = (root) => {
    const out = [];
    const seen = new Map();
    for (const element of root.querySelectorAll('[data-next-display^="package."]')) {
      const binding = (element.getAttribute("data-next-display") || "").trim();
      const match = /^package\.(?:([1-9]\d*)\.)?price$/.exec(binding);
      if (!match) continue;
      const format = (element.getAttribute("data-next-format") || "currency").trim().toLowerCase();
      if (format !== "currency" || element.closest("del, s, strike")) continue;
      let packageId = match[1] ? Number(match[1]) : null;
      for (let current = element; packageId === null && current; current = current.parentElement) {
        for (const attribute of ["data-next-package-id", "data-next-package", "data-package-id"]) {
          const value = (current.getAttribute(attribute) || "").trim();
          if (packageId === null && /^[1-9]\d*$/.test(value)) packageId = Number(value);
        }
      }
      const key = `${binding}|${packageId}`;
      const index = seen.get(key) || 0;
      seen.set(key, index + 1);
      out.push({ element, binding, packageId, key, index });
    }
    return out;
  };
  const remoteBundleKey = (element) => {
    const remote = /^bundle\.([^.]+)\.price$/.exec((element.getAttribute("data-next-display") || "").trim());
    return remote ? remote[0] : null;
  };
  const remoteBundleDisplays = (root) => {
    const out = [];
    const seen = new Map();
    for (const element of root.querySelectorAll('[data-next-display^="bundle."]')) {
      const key = remoteBundleKey(element);
      if (!key) continue;
      const index = seen.get(key) || 0;
      seen.set(key, index + 1);
      out.push({ element, key, index });
    }
    return out;
  };
  // What the source HTML shows at each display (by key and position), before
  // any SDK writes it.
  let authored = null;
  const sdk05 = document.documentElement.hasAttribute("data-next-ready");
  if (sdk05 && typeof source === "string" && source) {
    authored = new Map();
    const doc = new DOMParser().parseFromString(source, "text/html");
    for (const { element, key, index } of [...packageDisplays(doc), ...remoteBundleDisplays(doc)]) {
      authored.set(`${key}#${index}`, textOf(element));
    }
  }
  // Written by the SDK: 0.4's marker, or on 0.5 a text other than the one the
  // source authored at that same display (a display the source never had was
  // inserted by the SDK itself).
  const sdkReads = window.__campaignsOsSdkPriceReads;
  const changed = (element, key, index) => element.classList.contains("display-visible")
    || Boolean(authored && (!authored.has(`${key}#${index}`) || authored.get(`${key}#${index}`) !== textOf(element)
      || sdkReads?.has(element)));
  // The SDK writes one value into every display of a binding. Once any display
  // of a key visibly changed to a text, a display of that key showing the same
  // text holds that write too, even where the source authored that very text
  // (a starter that authors the real price as its fallback). A key no display
  // of which visibly changed stays unwritten: that is a skipped node as often
  // as an unchanged write, so it is left unresolved, never compared.
  const writtenTexts = new Map();
  if (authored) {
    const note = (key, element, index) => {
      if (!changed(element, key, index)) return;
      if (!writtenTexts.has(key)) writtenTexts.set(key, new Set());
      writtenTexts.get(key).add(textOf(element));
    };
    for (const { element, key, index } of packageDisplays(document)) note(key, element, index);
    for (const { element, key, index } of remoteBundleDisplays(document)) note(key, element, index);
  }
  const written = (element, key, index) => changed(element, key, index)
    || Boolean(writtenTexts.get(key)?.has(textOf(element)));
  const remoteIndex = new Map(remoteBundleDisplays(document).map(({ element, index }) => [element, index]));
  const claims = new Map();
  for (const { element, binding, packageId, key, index } of packageDisplays(document)) {
    if (!element.checkVisibility({ checkVisibilityCSS: true })) continue;
    const filled = written(element, key, index);
    const multiplied = element.hasAttribute("data-next-multiply-quantity");
    const text = filled && !multiplied ? textOf(element) : null;
    claims.set(`${binding}|${packageId}|${filled}|${text}`, { binding, package_id: packageId, filled, text });
  }
  // Bundle displays identify a tier by its card, or by the selected card in
  // a remote selector. Keep single-package tiers tied to their exact quantity.
  for (const element of document.querySelectorAll('[data-next-display^="bundle."], [data-next-bundle-display="price"]')) {
    const remoteKey = remoteBundleKey(element);
    const remote = remoteKey ? /^bundle\.([^.]+)\.price$/.exec(remoteKey) : null;
    const local = element.getAttribute("data-next-bundle-display") === "price";
    if ((!remote && !local) || element.closest("del, s, strike")) continue;
    if ((element.getAttribute("data-next-format") || "currency").trim().toLowerCase() !== "currency") continue;
    if (!element.checkVisibility({ checkVisibilityCSS: true })) continue;
    let card = local ? element.closest("[data-next-bundle-card]") : null;
    if (remote) {
      card = [...document.querySelectorAll("[data-next-bundle-id]")]
        .find((node) => node.getAttribute("data-next-bundle-id") === remote[1]);
      const selector = [...document.querySelectorAll("[data-next-bundle-selector]")]
        .find((node) => node.getAttribute("data-next-selector-id") === remote[1]);
      card ||= selector?.querySelector('[data-next-bundle-card][data-next-selected="true"]');
    }
    let items = null;
    try { items = JSON.parse(card?.getAttribute("data-next-bundle-items") || "null"); } catch {}
    const item = Array.isArray(items) && items.length === 1 ? items[0] : null;
    const packageId = /^[1-9]\d*$/.test(String(item?.packageId)) ? Number(item.packageId) : null;
    const quantity = /^[1-9]\d*$/.test(String(item?.quantity)) ? Number(item.quantity) : null;
    // A card id with a dot cannot form a governed binding. The binding is only
    // a label for the claim, so the dots become dashes: the tier is still
    // compared (or counted unresolved) and never drops out of coverage.
    const binding = remote ? remote[0] : `bundle.${(card?.getAttribute("data-next-bundle-id") || "unknown").replace(/\./g, "-")}.price`;
    const filled = local || written(element, remoteKey, remoteIndex.get(element));
    const text = filled && !element.hasAttribute("data-next-multiply-quantity")
      ? textOf(element) : null;
    claims.set(`${binding}|${packageId}|${quantity}|${filled}|${text}`, { binding, package_id: packageId, quantity, filled, text });
  }
  return [...claims.values()];
}

// `sourceHtml` is the navigation response's body (the document the browser
// received). Without it nothing on an SDK 0.5 page reads as written.
async function readRenderedPackagePrices(browserPage, { timeoutMs = DEFAULT_SETTLE_TIMEOUT_MS, sourceHtml = null } = {}) {
  const source = typeof sourceHtml === "string" ? sourceHtml : null;
  await browserPage.waitForFunction(
    ({ fn, src }) => new Function(`return (${fn})`)()(src).every((claim) => claim.filled),
    { fn: collectRenderedPackagePrices.toString(), src: source },
    { timeout: timeoutMs },
  ).catch(() => {});
  return browserPage.evaluate(collectRenderedPackagePrices, source).catch(() => null);
}

// The SDK renders a bundle or upsell price through data-next-bundle-display as
// well as data-next-display (#532). A contract surface that lists price rows
// also counts that attribute; an empty list stays empty so a contract that
// declares no rows keeps skipping the count.
const SDK_BUNDLE_PRICE_DISPLAY_SELECTOR = "[data-next-bundle-display*='price' i]";
const SDK_TEXT_REQUIRED_PRICE_SELECTOR = `${SDK_BUNDLE_PRICE_DISPLAY_SELECTOR}, [data-next-query]`;

const SDK_QUERY_PRICE_CANDIDATES = '[data-next-query]:not(s, del, strike, :is(s, del, strike) *)';

function withSdkPriceDisplaySelectors(selectors) {
  if (!Array.isArray(selectors) || !selectors.length) return [];
  return [...new Set([...selectors, SDK_BUNDLE_PRICE_DISPLAY_SELECTOR, SDK_QUERY_PRICE_CANDIDATES])];
}

async function inspectPriceRows(browserPage, selectors, { offer = false, orderless = false } = {}) {
  return browserPage.evaluate(({ targets, queryCandidates, textRequiredSelector, offer, orderless }) => {
    // SDK 0.5 formats arithmetic using its first referenced field. Hyphens
    // inside selector IDs are part of the path; a spaced minus subtracts.
    const sellingQuery = (element) => {
      const query = element.getAttribute("data-next-query") || "";
      if (/[^\w.\s()+*/-]/.test(query)) return false;
      const firstPath = query.match(/[A-Za-z_][\w.-]*/)?.[0] || "";
      const price = /^(?:(?:package\.\d+|selector\.[\w-]+(?:\.options\.[\w-]+)?)\.)?(?:price|subtotal|total|total_before_shipping)$/i;
      return price.test(firstPath) || (!offer && /^cart\.(?:price|subtotal|total|total_before_shipping)$/i.test(firstPath));
    };
    const matched = new Set();
    for (const selector of targets) {
      try {
        for (const element of document.querySelectorAll(selector)) {
          if (selector !== queryCandidates || sellingQuery(element)) matched.add(element);
        }
      } catch {
        // Invalid contract selectors are reported separately.
      }
    }
    if (orderless) {
      const all = [...matched];
      const rows = all.filter((element) => !all.some((other) => other !== element && other.contains(element)));
      return { price_rows: rows.length, next_hidden_price_rows: rows.filter((row) => row.closest(".next-hidden")).length };
    }
    return [...matched].filter((element) => {
      const rect = element.getBoundingClientRect();
      const style = getComputedStyle(element);
      return rect.width > 0 && rect.height > 0 && style.display !== "none" && style.visibility !== "hidden"
        && (!element.matches(textRequiredSelector) || Boolean(element.textContent?.trim()));
    }).length;
  }, { targets: selectors, queryCandidates: SDK_QUERY_PRICE_CANDIDATES, textRequiredSelector: SDK_TEXT_REQUIRED_PRICE_SELECTOR, offer, orderless });
}

function countVisiblePriceRows(browserPage, selectors, offer = false) {
  return inspectPriceRows(browserPage, selectors, { offer }).catch(() => 0);
}

// The SDK fills bundle-display prices a moment after it reports ready, so a
// single read can land between the two and count a correct upsell's price as
// empty. Read until the count is non-zero and the same twice running, or the
// settle window (the same bound the rendered package-price read uses) runs
// out; a page that never shows a price still reads 0 at the deadline.
async function settledVisiblePriceRows(browserPage, selectors, {
  offer = false,
  timeoutMs = DEFAULT_SETTLE_TIMEOUT_MS,
  wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
} = {}) {
  const until = Date.now() + timeoutMs;
  let previous = null;
  for (;;) {
    const count = await countVisiblePriceRows(browserPage, selectors, offer);
    if ((count > 0 && count === previous) || Date.now() >= until) return count;
    previous = count;
    await wait(Math.min(PAGE_READ_POLL_MS, Math.max(0, until - Date.now())));
  }
}

// Page-scoped like every other per-page row (`template-residue:<page>:…`,
// `meta:<page>:…`): a funnel with two upsells emits two of these, and a
// consumer keying on the id must be able to tell them apart.
//
// `orderlessEntry` ({ price_rows, next_hidden_price_rows }, or { probe_error }) is read
// only when no price row is visible and the opened URL has no ref_id. Price
// rows inside a `next-hidden` container on an upsell opened without an order
// reference are the SDK holding the offer until an order exists, not a price
// the buyer fails to see: when every price row on the page sits inside one,
// the row is skipped with that reason, as the checkout row is for an empty
// cart. With a ref_id, or with any price row hidden another way, it still
// fails.
function upsellPriceVisibilityAssertion({ page, selectors, visibleCount, orderlessEntry = null }) {
  const ok = visibleCount >= 1;
  const heldForOrder = !ok && orderlessEntry?.next_hidden_price_rows > 0
    && orderlessEntry.next_hidden_price_rows === orderlessEntry.price_rows;
  return assertion({
    id: `pricing.upsell_price_visible:${page.page_id}`,
    family: "pricing",
    page,
    status: ok ? STATUS.PASS : heldForOrder ? STATUS.SKIPPED : STATUS.FAIL,
    severity: ok || heldForOrder ? undefined : SEVERITY.BLOCKER,
    expected: "at least one visible price row on the upsell offer",
    actual: heldForOrder
      ? `${visibleCount} visible price row(s): opened without an order reference (no ref_id), the offer's price rows are next-hidden until an order exists; a buyer always arrives with one`
      : `${visibleCount} visible price row(s)`,
    evidence: {
      selectors,
      visible_count: visibleCount,
      ...(heldForOrder ? { next_hidden_price_rows: orderlessEntry.next_hidden_price_rows, order_ref: null } : {}),
      ...(orderlessEntry?.probe_error ? { orderless_probe_error: orderlessEntry.probe_error } : {}),
      page_url: page.url,
    },
  });
}

// The cart-summary total evidence (`total_selectors`, `total_visible_count`)
// is present only when that surface was actually read — a caller that passes
// no `totalSelectors` ran the bundle-row check alone, and the row says so
// rather than reporting an empty selector list that reads like a check that
// ran and found nothing.
//
// `emptyEntry` ({ cart_count, selection_surface }, or { probe_error }) is read
// only when nothing priced is visible. An empty SDK cart (cart_count 0, never
// null: null means no SDK was read) on a checkout with no package selection of
// its own is not a price the shopper fails to see: the row is skipped with
// that reason rather than failed, and only that row carries the probe values.
function checkoutPriceVisibilityAssertion({ page, selectors, visibleCount, totalSelectors, totalVisibleCount = 0, emptyEntry = null }) {
  const totalChecked = Array.isArray(totalSelectors);
  const ok = visibleCount >= 1 || (totalChecked && totalVisibleCount >= 1);
  const enteredUpstream = !ok && emptyEntry?.cart_count === 0 && emptyEntry?.selection_surface?.count === 0;
  const counts = totalChecked
    ? `${visibleCount} visible price row(s); ${totalVisibleCount} visible cart-summary total(s)`
    : `${visibleCount} visible price row(s)`;
  return assertion({
    id: "pricing.checkout_price_visible",
    family: "pricing",
    page,
    status: ok ? STATUS.PASS : enteredUpstream ? STATUS.SKIPPED : STATUS.FAIL,
    severity: ok || enteredUpstream ? undefined : SEVERITY.WARN,
    expected: totalChecked
      ? "at least one visible checkout bundle price row or a visible cart-summary total"
      : "at least one visible checkout bundle price row",
    actual: enteredUpstream
      ? `${counts}: opened directly, the checkout has an empty cart and no package selection of its own; its cart is filled on an earlier page, and the test order enters it from there`
      : counts,
    evidence: {
      selectors,
      visible_count: visibleCount,
      ...(totalChecked ? { total_selectors: totalSelectors, total_visible_count: totalVisibleCount } : {}),
      ...(enteredUpstream ? { cart_count: emptyEntry.cart_count, checkout_selection_surface: emptyEntry.selection_surface } : {}),
      ...(emptyEntry?.probe_error ? { empty_cart_probe_error: emptyEntry.probe_error } : {}),
      page_url: page.url,
    },
  });
}

// --- Typed-card step ladder ---
// Every test-order path executes as an ordered ladder of named, individually
// timed and bounded steps. Steps append to the ladder the moment they finish,
// so a crash or timeout still leaves the ladder up to the failure point — the
// 446s-hang-then-exit-1-with-nothing failure mode is structurally impossible.

const TEST_ORDER_STEP_LADDER = Object.freeze([
  CART_ENTRY_STEP,
  "opened_checkout",
  "selected_bundle",
  "bump_state",
  "customer_fields_filled",
  "coupon_applied",
  "card_fields_filled",
  "cart_created",
  "hosted_redirect_observed",
  "order_submitted",
  "upsell_action",
  "receipt_reached",
  "receipt_rendered",
]);

function formatStepEvent(entry) {
  return `[qa:test-order] step=${entry.step} status=${entry.status} ${entry.duration_ms}ms`;
}

// Cart-API observation for the cart_created step. The old check was a boolean
// "did any URL contain /carts/" probe, which both told the reader nothing and
// counted /carts/calculate/ repricing calls as cart creation. This reports what
// the API actually said: the most recent create response's status and, when the
// body exposes them, how many lines the cart holds.
function cartLineCount(body) {
  if (!body || typeof body !== "object") return null;
  const candidates = [body.lines, body.items, body.cart?.lines, body.cart?.items, body.data?.lines, body.data?.items];
  const lines = candidates.find((value) => Array.isArray(value));
  return Array.isArray(lines) ? lines.length : null;
}

function cartCreationEvidence(events) {
  const responses = (events?.responses || []).filter((response) => CART_CREATE_RESPONSE_PATTERN.test(String(response?.url || "")));
  if (!responses.length) return null;
  // Last create wins, matching how rejectedOrderCreateResponse reads retries.
  const latest = responses[responses.length - 1];
  const status = Number(latest.status);
  const lineCount = cartLineCount(latest.body);
  return {
    endpoint: "cart_create",
    status: Number.isFinite(status) ? status : null,
    ok: Number.isFinite(status) ? status >= 200 && status < 300 : null,
    ...(lineCount === null ? {} : { line_count: lineCount }),
    response_count: responses.length,
    url: redactUrlQuery(latest.url),
  };
}

// Customer/address-field trace. Deliberately NOT named a checkout-field trace:
// it covers the customer and shipping/billing address fields reached through
// [data-next-checkout-field], and does NOT cover payment entry — the card
// number and CVV live in cross-origin Spreedly iframes this trace never sees.
//
// An entry is appended BEFORE its action runs and mutated in place after, so a
// step that times out mid-action leaves the offending field visible as the one
// still marked "pending". That is what turns "customer_fields_filled timed out"
// into "it was hanging on postal".
function createFieldTrace() {
  const fields = [];
  return {
    fields,
    async inspect(field, action, fn, { optional = false } = {}) {
      const entry = { field, action, status: "pending", optional, duration_ms: 0 };
      fields.push(entry);
      const startedMs = Date.now();
      try {
        const result = await fn();
        entry.duration_ms = Date.now() - startedMs;
        // An optional field that reported unusable returns false rather than
        // throwing; that is best-effort success for the step, not a failure.
        entry.status = result === false ? "unusable" : "ok";
        return result;
      } catch (error) {
        entry.duration_ms = Date.now() - startedMs;
        entry.status = "failed";
        entry.error = error instanceof Error ? error.message : String(error);
        throw error;
      }
    },
    // Shaped for a verdict reader: the blocking field first, then the counts.
    summary() {
      const blocking = fields.find((entry) => entry.status === "failed")
        || fields.find((entry) => entry.status === "pending")
        || null;
      return {
        coverage: "customer_and_address_fields",
        fields: fields.map((entry) => ({ ...entry })),
        field_count: fields.length,
        ...(blocking ? { blocking_field: blocking.field, blocking_status: blocking.status } : {}),
      };
    },
  };
}

// Incremental evidence for one post-purchase action. The trace is created
// before the bounded ladder step starts and updated before each operation that
// can hang. Its synchronous summary survives when the timeout wins the race.
function createUpsellActionTrace({ page, events, topologyPlan, stepIndex, path, inspectTimeoutMs = 1000 }) {
  // The spelling the page renders, read again at each inspection.
  const kind = path === "accept" ? "accept" : "decline";
  let requestedAction = UPSELL_ACTION_SPELLINGS[kind][0];
  let selector = upsellActionSelector(requestedAction);
  let actionNavigationCount = Array.isArray(events?.navigations) ? events.navigations.length : 0;
  let actionUpsellRequestCount = (events?.requests || []).filter((request) => isOrderUpsellsUrl(request?.url)).length;
  let element = { present: null, visible: null, enabled: null };
  let sdk = { window_next_present: null, display_ready: null, sdk_loading: null };
  let clickAttempted = false;
  let clickCompleted = false;
  let stepCompleted = false;

  const inspect = async () => {
    requestedAction = await presentUpsellAction(page, kind);
    selector = upsellActionSelector(requestedAction);
    const control = page.locator(selector).first();
    const count = await control.count().catch(() => 0);
    element = {
      present: count > 0,
      visible: count > 0 ? await control.isVisible().catch(() => false) : false,
      enabled: count > 0 ? await control.isEnabled().catch(() => false) : false,
    };
    sdk = await settleDiagnosticWithin(page.evaluate(() => ({
      window_next_present: Boolean(window.next),
      display_ready: document.documentElement.classList.contains("next-display-ready"),
      sdk_loading: document.body?.getAttribute("data-next-sdk-loading") ?? null,
    })), inspectTimeoutMs, sdk);
    return summary();
  };

  const snapshot = () => {
    const currentUrl = redactUrlQuery(safePageUrl(page));
    const routePage = pageAtUrl(topologyPlan, currentUrl);
    const navigations = Array.isArray(events?.navigations) ? events.navigations : [];
    const upsellRequests = (events?.requests || []).filter((request) => isOrderUpsellsUrl(request?.url));
    const navigationObserved = navigations.length > actionNavigationCount;
    const apiRequestObserved = upsellRequests.length > actionUpsellRequestCount;
    const basis = [
      ...(navigationObserved ? ["navigation"] : []),
      ...(apiRequestObserved ? ["upsell_api_request"] : []),
    ];
    const lastNavigation = navigations.at(-1);
    const lastUpsellRequest = upsellRequests.at(-1);
    return {
      route: {
        page_id: routePage?.page_id || null,
        page_type: routePage?.page_type || null,
        url: currentUrl,
      },
      edge_index: stepIndex,
      edge_number: stepIndex + 1,
      requested_action: requestedAction,
      selector,
      element: { ...element },
      sdk: { ...sdk },
      action_binding: {
        click_attempted: clickAttempted,
        click_completed: clickCompleted,
        observed: basis.length > 0,
        basis,
      },
      last_navigation: lastNavigation?.url
        ? { url: redactUrlQuery(lastNavigation.url) }
        : currentUrl
          ? { url: currentUrl }
          : null,
      last_upsell_api_request: lastUpsellRequest
        ? { method: lastUpsellRequest.method || null, url: redactUrlQuery(lastUpsellRequest.url) }
        : null,
    };
  };

  // Successful actions keep the established compact ladder shape. The trace
  // is failure evidence, not routine verdict noise.
  const summary = () => stepCompleted ? null : snapshot();

  const formatError = (error) => {
    const evidence = snapshot();
    const state = evidence.element;
    const sdkState = evidence.sdk;
    const lastNavigation = evidence.last_navigation?.url || "none";
    const lastRequest = evidence.last_upsell_api_request
      ? `${evidence.last_upsell_api_request.method || "(method unknown)"} ${evidence.last_upsell_api_request.url}`
      : "none";
    return [
      error instanceof Error ? error.message : String(error),
      `route=${evidence.route.url || "unknown"}`,
      `page_id=${evidence.route.page_id || "unknown"}`,
      `edge=${evidence.edge_number}`,
      `action=${evidence.requested_action}`,
      `selector=${evidence.selector}`,
      `element=present:${state.present},visible:${state.visible},enabled:${state.enabled}`,
      `sdk=window_next:${sdkState.window_next_present},display_ready:${sdkState.display_ready},loading:${sdkState.sdk_loading}`,
      `binding_observed=${evidence.action_binding.observed}`,
      `last_navigation=${lastNavigation}`,
      `last_upsell_api_request=${lastRequest}`,
    ].join("; ");
  };

  return {
    inspect,
    summary,
    formatError,
    markClickAttempted: () => {
      clickAttempted = true;
      actionNavigationCount = Array.isArray(events?.navigations) ? events.navigations.length : 0;
      actionUpsellRequestCount = (events?.requests || []).filter((request) => isOrderUpsellsUrl(request?.url)).length;
    },
    markClickCompleted: () => { clickCompleted = true; },
    markStepCompleted: () => { stepCompleted = true; },
  };
}

function settleDiagnosticWithin(promise, timeoutMs, fallback) {
  return runWithDeadline(() => Promise.resolve(promise).catch(() => fallback), { timeoutMs })
    .catch(() => fallback);
}

// Structured step evidence. Callers pass either an object or a thunk; a thunk
// is resolved at record time so a step that fails or times out still reports
// what it had gathered up to the failure (that is the whole point — the field
// trace is only useful on the path that broke). A thunk that throws yields no
// evidence rather than masking the step's own error.
function resolveStepEvidence(evidence) {
  let value = evidence;
  if (typeof evidence === "function") {
    try {
      value = evidence();
    } catch {
      return null;
    }
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return Object.keys(value).length ? value : null;
}

function createStepLadder({ emit = (line) => process.stderr.write(`${line}\n`), now = () => Date.now() } = {}) {
  const steps = [];
  const record = (step, status, { startedAt = null, durationMs = 0, detail = null, error = null, evidence = null } = {}) => {
    const resolvedEvidence = resolveStepEvidence(evidence);
    const entry = {
      step,
      status,
      started_at: startedAt || new Date(now()).toISOString(),
      duration_ms: Math.max(0, Math.round(durationMs)),
      ...(detail ? { detail } : {}),
      ...(resolvedEvidence ? { evidence: resolvedEvidence } : {}),
      ...(error ? { error } : {}),
    };
    steps.push(entry);
    emit(formatStepEvent(entry));
    return entry;
  };
  return {
    steps,
    has: (step) => steps.some((entry) => entry.step === step),
    ok: (step, detail = null, evidence = null) => record(step, "ok", { detail, evidence }),
    fail: (step, error, detail = null, evidence = null) => record(step, "failed", { error, detail, evidence }),
    skip: (step, reason, evidence = null) => record(step, "skipped", { detail: reason, evidence }),
    // Run a step with a bounded timeout. A resolved string becomes the step
    // detail; a resolved { skip } object records the step as skipped.
    async run(step, fn, { timeoutMs, detail = null, evidence = null, formatError = null } = {}) {
      const startedMs = now();
      const startedAt = new Date(startedMs).toISOString();
      try {
        const value = await withStepTimeout(fn(), timeoutMs, step);
        // A step may return its own evidence alongside a detail string; an
        // explicit option still wins so callers keep a stable seam.
        const returnedEvidence = value && typeof value === "object" && !Array.isArray(value) ? value.evidence : null;
        if (value && typeof value === "object" && typeof value.skip === "string") {
          record(step, "skipped", { startedAt, durationMs: now() - startedMs, detail: value.skip, evidence: evidence || returnedEvidence });
          return value;
        }
        const returnedDetail = value && typeof value === "object" && typeof value.detail === "string" ? value.detail : null;
        record(step, "ok", {
          startedAt,
          durationMs: now() - startedMs,
          detail: typeof value === "string" ? value : returnedDetail || detail,
          evidence: evidence || returnedEvidence,
        });
        return value;
      } catch (error) {
        const formatted = formatStepError(error, formatError);
        const timedOut = formatted.error?.code === "step_timeout";
        record(step, timedOut ? "timeout" : "failed", {
          startedAt,
          durationMs: now() - startedMs,
          detail,
          evidence,
          error: formatted.message,
        });
        throw formatted.error;
      }
    },
  };
}

function formatStepError(error, formatter) {
  const originalMessage = error instanceof Error ? error.message : String(error);
  if (typeof formatter !== "function") return { error, message: originalMessage };
  let message = originalMessage;
  try {
    const candidate = formatter(error);
    if (typeof candidate === "string" && candidate.trim()) message = candidate.trim();
  } catch {
    return { error, message: originalMessage };
  }
  if (message === originalMessage) return { error, message };
  if (error instanceof Error) {
    error.message = message;
    return { error, message };
  }
  const formatted = new Error(message);
  if (error?.code) formatted.code = error.code;
  if (error?.hostedRedirect) formatted.hostedRedirect = error.hostedRedirect;
  return { error: formatted, message };
}

function recordTestOrderTerminalEvidence({ ladder, topologyPlan, finalUrl }) {
  const terminal = terminalAtUrl(topologyPlan, finalUrl);
  if (terminal?.kind === "receipt" || (!topologyPlan && /receipt|thank/i.test(finalUrl))) {
    ladder.ok("receipt_reached", redactUrlQuery(finalUrl));
    return { kind: "receipt", terminal };
  }
  if (terminal?.kind === "external_handoff") {
    ladder.skip("receipt_reached", `path ended at recognized external handoff ${redactUrlQuery(finalUrl)}`);
    return { kind: "external_handoff", terminal };
  }
  ladder.skip("receipt_reached", `path ended at ${redactUrlQuery(finalUrl) || "(unknown url)"}`);
  return { kind: "unrecognized", terminal: null };
}

function withStepTimeout(promise, timeoutMs, label) {
  const stepTimeoutError = (message) => {
    const error = new Error(message);
    error.code = "step_timeout";
    return error;
  };
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) {
    return Promise.reject(stepTimeoutError(`step ${label} aborted: order timeout budget exhausted`));
  }
  return runWithDeadline(() => promise, {
    timeoutMs,
    timeoutError: () => stepTimeoutError(`step ${label} timed out after ${timeoutMs}ms`),
  });
}

function runWithinAnalyticsDeadline(operation, { deadline, now }) {
  const remainingMs = deadline - now();
  if (!Number.isFinite(remainingMs) || remainingMs <= 0) return Promise.resolve({ timedOut: true });
  // The settled operation never rejects, so any rejection is the deadline.
  return runWithDeadline(
    () => Promise.resolve().then(operation).then((value) => ({ value }), (error) => ({ error })),
    { timeoutMs: remainingMs },
  ).catch(() => ({ timedOut: true }));
}

async function collectOrderAnalytics({
  captureHandle,
  receiptRecognized,
  settleMs,
  deadline,
  now = () => Date.now(),
  wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  // The page's document location, read right after the settled collection
  // (#500). The order's final_url is recorded before this settle window, so a
  // receipt that redirects while analytics settle would otherwise be judged
  // by where it started, not where Purchase was measured.
  readDocumentUrl = null,
}) {
  const result = {};
  if (!captureHandle) return result;

  let settleError = null;
  let deadlineConsumed = false;
  const requestedSettleMs = Math.max(0, Number.isFinite(settleMs) ? settleMs : DEFAULT_SETTLE_TIMEOUT_MS);
  if (receiptRecognized) {
    const remainingMs = deadline - now();
    if (!Number.isFinite(remainingMs) || remainingMs <= 0) {
      settleError = analyticsCaptureError("settleDeadline");
      deadlineConsumed = true;
    } else if (requestedSettleMs > remainingMs) {
      settleError = analyticsCaptureError("settleDeadline");
    } else {
      const settling = await runWithinAnalyticsDeadline(
        () => wait(requestedSettleMs),
        { deadline, now },
      );
      if (settling.timedOut || now() > deadline) {
        settleError = analyticsCaptureError("settleDeadline");
        deadlineConsumed = true;
      } else if (settling.error) {
        settleError = analyticsCaptureError("settle");
      }
    }
  }

  const collection = deadlineConsumed
    ? { timedOut: true }
    : await runWithinAnalyticsDeadline(async () => {
      const scopes = typeof captureHandle.collectScopes === "function"
        ? await captureHandle.collectScopes({ strict: true })
        : {
            journey: await captureHandle.collect({ strict: true }),
            currentDocument: await captureHandle.collect({ strict: true, scope: "current-document" }),
          };
      let documentUrl = null;
      try { documentUrl = typeof readDocumentUrl === "function" ? (readDocumentUrl() || null) : null; } catch { documentUrl = null; }
      return { ...scopes, documentUrl };
    }, { deadline, now });
  if (collection.timedOut || now() > deadline) {
    result.journeyCaptureError = analyticsCaptureError("collectionDeadline");
    if (receiptRecognized && !settleError) {
      result.receiptCaptureError = analyticsCaptureError("collectionDeadline");
    }
  } else if (collection.error) {
    result.journeyCaptureError = analyticsCaptureError("unreadable");
    if (receiptRecognized && !settleError) result.receiptCaptureError = analyticsCaptureError("unreadable");
  } else {
    result.journeyCapture = collection.value.journey;
    if (receiptRecognized && !settleError) {
      result.receiptCapture = collection.value.currentDocument;
      if (collection.value.documentUrl) result.receiptDocumentUrl = collection.value.documentUrl;
    }
  }
  if (receiptRecognized && settleError) result.receiptCaptureError = settleError;
  return result;
}

// Hosted checkout handoff: the platform redirects to <store>/accounts/complete-order/
// on a different origin. The old page object must not be filled past this point.
function hostedRedirectInfo(currentUrl, checkoutUrl) {
  try {
    const current = new URL(String(currentUrl));
    if (!current.pathname.includes(HOSTED_CHECKOUT_PATH)) return null;
    const checkout = new URL(String(checkoutUrl));
    if (current.origin === checkout.origin) return null;
    return { origin: current.origin, redacted_url: `${current.origin}${current.pathname}` };
  } catch {
    return null;
  }
}

function safePageUrl(page) {
  try {
    return page.url();
  } catch {
    return null;
  }
}

function ensurePageFillable(page, checkoutUrl) {
  if (page.isClosed()) {
    throw new Error("page closed before fill; aborting remaining locator actions");
  }
  const hosted = hostedRedirectInfo(safePageUrl(page), checkoutUrl);
  if (hosted) {
    const error = new Error(`page navigated to hosted checkout (${hosted.redacted_url}); aborting locator fills`);
    error.hostedRedirect = hosted;
    throw error;
  }
}

function skipRemainingSteps(ladder, stepNames, reason) {
  for (const step of stepNames) {
    if (!ladder.has(step)) ladder.skip(step, reason);
  }
}

// Wait, Node-side, for the order's dl_purchase to reach the data-layer hook.
// The SDK pushes it on the first ref_id page once the order is fetched back,
// so on a `checkout`-mode path that stops right after the redirect the push
// can still be in flight when the path ends. Bounded by the analytics settle
// window and the order deadline; the grace after the first sighting is what
// lets a second push — the double count #302 describes — land before the
// count is taken, instead of the read racing the duplicate and passing it.
const PURCHASE_DATA_LAYER_DUPLICATE_GRACE_MS = 1000;

async function waitForPurchaseDataLayer({
  read,
  settleMs = DEFAULT_SETTLE_TIMEOUT_MS,
  deadline = Date.now() + DEFAULT_SETTLE_TIMEOUT_MS,
  now = () => Date.now(),
  wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
}) {
  const settle = Math.max(0, Number.isFinite(settleMs) ? settleMs : DEFAULT_SETTLE_TIMEOUT_MS);
  const until = Math.min(now() + settle, deadline);
  const seen = () => purchaseDataLayerProbe(read()).purchases.length > 0;
  while (!seen() && now() < until) {
    await wait(Math.min(PAGE_READ_POLL_MS, Math.max(0, until - now())));
  }
  if (seen()) {
    // The settle window bounds how long to wait for the FIRST sighting; the
    // grace is a separate, fixed pause after it, bounded only by the order
    // deadline. Tying it to the settle window would let `--analytics-settle
    // 500` shrink the grace to nothing when the event lands late, which is
    // precisely when a duplicate is still in flight.
    const grace = Math.min(PURCHASE_DATA_LAYER_DUPLICATE_GRACE_MS, Math.max(0, deadline - now()));
    if (grace > 0) await wait(grace);
  }
  return purchaseDataLayerProbe(read());
}

// The two halves of "was an order placed" for the data-layer reading, kept
// pure so the reachability of every outcome is testable without a browser.
// A reading is taken when the order carries a reference or the submit click
// happened; it is recorded when the order is referenced, when a purchase was
// seen (the order_ref_unknown case), or when the hook itself failed.
function purchaseDataLayerApplies(order, submitted) {
  return expectedOrderReferences(order).length > 0 || submitted === true;
}

function purchaseDataLayerRecord(order, { probe = null, probeError = null } = {}) {
  const referenced = expectedOrderReferences(order).length > 0;
  const purchaseSeen = (probe?.purchases?.length ?? 0) > 0;
  if (!referenced && !purchaseSeen && !probeError) return null;
  return assessPurchaseDataLayer(probe, order, { probeError });
}

async function runSingleBrowserTestOrder(context, checkoutPage, plan, args, runId, options = {}) {
  const normalizedPlan = normalizeTestOrderPlan(plan, args);
  const planArgs = argsForPlan(args, normalizedPlan);
  const path = normalizedPlan.path;
  const orderTimeoutMs = numberArg(planArgs["order-timeout-ms"], DEFAULT_ORDER_TIMEOUT_MS);
  const ladder = createStepLadder();
  let page = null;
  let analyticsCapture = null;
  let analyticsAttachError = null;
  let orderDeadline = null;
  let events = { requests: [], responses: [], failed: [], console: [], pageErrors: [] };
  const email = testEmail(planArgs);
  // The checkout path this order walks (campaigns-os#641): any checkout_step
  // pages before the Checkout. The cart is entered into the first form page
  // of the path, and the step pages are submitted in order before payment.
  const stepPages = checkoutStepPagesFor(options.topologies, checkoutPage);
  const formEntryPage = stepPages[0] || checkoutPage;
  const entryPage = resolvePathEntryPage(options.topologies, formEntryPage, stepPages);
  let tracking = null;
  try {
    tracking = options.tracking ? options.tracking.observe(planId(normalizedPlan)) : null;
  } catch {
    tracking = null;
  }
  // Reserved immediately before the submit click, never reconciled afterwards:
  // an accounting check that runs after the purchase is not a budget. The same
  // call records that this attempt did submit, which is what lets a later
  // classification tell "nothing reached the platform" from "something might have".
  const submitState = { reserved: false };
  const reserveOrderCreation = () => {
    options.creationBudget?.reserve({ plan_id: planId(normalizedPlan), reason: path });
    submitState.reserved = true;
  };
  const finalizeResult = async (result) => {
    const finalUrl = result?.order?.final_url || null;
    const receiptRecognized = terminalAtUrl(normalizedPlan.topology_plan, finalUrl)?.kind === "receipt";
    if (analyticsCapture) {
      const captures = await collectOrderAnalytics({
        captureHandle: analyticsCapture,
        receiptRecognized,
        settleMs: numberArg(planArgs["analytics-settle"], DEFAULT_SETTLE_TIMEOUT_MS),
        deadline: orderDeadline ?? Date.now(),
        readDocumentUrl: () => (page ? safePageUrl(page) : null),
      });
      if (captures.journeyCapture) result.analytics_journey_capture = captures.journeyCapture;
      if (captures.journeyCaptureError) result.analytics_journey_capture_error = captures.journeyCaptureError;
      if (captures.receiptCapture) result.receipt_analytics_capture = captures.receiptCapture;
      if (captures.receiptCaptureError) result.receipt_analytics_capture_error = captures.receiptCaptureError;
      if (captures.receiptDocumentUrl) result.receipt_document_url = captures.receiptDocumentUrl;
    } else if (analyticsAttachError) {
      result.analytics_journey_capture_error = analyticsAttachError;
      if (receiptRecognized) result.receipt_analytics_capture_error = analyticsAttachError;
    }
    // The order's dl_purchase across every page after checkout (#325),
    // recorded whenever the path placed an order and judged by its own
    // assertion in the runner loop. Not a checkout failure and never moves
    // the ladder. A hook that could not attach is recorded as unmeasured.
    //
    // "Placed" is read two ways, because the platform's answer can be
    // missing: an order reference (number or ref id) proves it, and so does
    // a submit that reached the click. A path that never submitted has no
    // order to report on. When it submitted but no reference came back, the
    // reading is still taken — a dl_purchase there is the order_ref_unknown
    // case, an order the funnel reported that the run cannot name — but a
    // silent data layer beside a reference-less order is not recorded: it
    // would stack an `absent` blocker on a checkout failure the
    // browser-test-order assertion already reports.
    if (result?.order && purchaseDataLayerApplies(result.order, submitState.reserved)) {
      let probe = null;
      let probeError = analyticsAttachError ? "the data-layer hook could not attach to the page" : null;
      if (analyticsCapture && !probeError) {
        try {
          probe = await waitForPurchaseDataLayer({
            read: () => analyticsCapture.rawEvents(),
            settleMs: numberArg(planArgs["analytics-settle"], DEFAULT_SETTLE_TIMEOUT_MS),
            deadline: (orderDeadline ?? Date.now()) + ORDER_TIMEOUT_GRACE_MS,
          });
        } catch (error) {
          probeError = error instanceof Error ? error.message : String(error);
        }
      } else if (!probeError) {
        probeError = "no data-layer hook was attached";
      }
      const record = purchaseDataLayerRecord(result.order, { probe, probeError });
      if (record) {
        result.order.data_layer = record;
        result.order.evidence = result.order.evidence || {};
        result.order.evidence.data_layer = probe ?? { error: probeError };
      }
    }
    // Whether this attempt reached the submit click, recorded on every result
    // shape the runner can return. The classifier trusts this over the ladder.
    if (result && typeof result === "object") {
      result.submit = { reserved: submitState.reserved };
      // Order-create activity counted while the WHOLE event log is still in
      // hand. Everything the result carries onwards has been through
      // `sanitizedEvents`, which keeps the last 20 entries per stream.
      result.order_creates = summarizeOrderCreateActivity(events);
      if (tracking) {
        try {
          result[TRACKING_OBSERVATION] = await tracking.finalize({ createActivity: result.order_creates });
        } catch {
          // The attempt gets no tracking rows; the order result is unchanged.
        }
      }
    }
    return stampTestOrderPlan(result, normalizedPlan);
  };

  try {
    page = await context.newPage();
    // Attached for every typed-card order, unconditionally: the same hook is
    // what records the order's dl_purchase (#325), and an order with no
    // reading is an unmeasured blocker, not a quieter verdict. The receipt
    // Purchase proof stays gated on the analytics leg in qa-node.
    {
      try {
        analyticsCapture = await attachAnalyticsCapture(page, { extraHosts: analyticsExtraHosts(planArgs) });
      } catch {
        // Analytics instrumentation must never consume the one canonical order
        // attempt. Continue the order and surface this as an explicit receipt
        // capture blocker instead of manufacturing a zero-signal capture.
        analyticsAttachError = analyticsCaptureError("attach");
      }
    }
    page.setDefaultTimeout(numberArg(planArgs["browser-timeout"], DEFAULT_BROWSER_TIMEOUT_MS));
    events = captureCheckoutEvents(page, tracking);
    // The outer race is the hard guarantee: whatever hangs inside the path,
    // this returns and the run writes a verdict instead of dying with nothing.
    orderDeadline = Date.now() + orderTimeoutMs;
    const result = await withStepTimeout(
      executeTestOrderPath({
        page,
        events,
        email,
        ladder,
        checkoutPage,
        entryPage,
        stepPages,
        topologyPlan: normalizedPlan.topology_plan,
        path,
        plansTier: normalizedPlan.source?.type === "selector_tier",
        args: planArgs,
        deadline: orderDeadline,
        reserveOrderCreation,
        selectorProbeCache: options.selectorProbeCache,
        tracking,
        // An in-process test seam only, like trackingTestHooks: unset in
        // every production run, so the card step waits CARD_READY_TIMEOUT_MS.
        cardReadyTimeoutMs: shorterBound(options.cardReadyTimeoutMs, CARD_READY_TIMEOUT_MS),
      }),
      orderTimeoutMs + ORDER_TIMEOUT_GRACE_MS,
      `order-path:${planId(normalizedPlan)}`,
    );
    return await finalizeResult(result);
  } catch (error) {
    const result = failedTestOrderResult({ path, email, error, events, ladder, page });
    return await finalizeResult(result);
  } finally {
    analyticsCapture?.detach();
    await page?.close().catch(() => {});
  }
}

function stampTestOrderPlan(result, plan) {
  if (result?.order) {
    result.order.plan_id = planId(plan);
    if (plan?.source) result.order.plan = summarizeTestOrderPlan(plan);
  }
  return result;
}

// Convert the browser runner's private result into the private receipt capture
// envelope. Receipt recognition delegates exclusively to the topology module's
// canonical terminal classifier; this layer never guesses from URL text.
//
// A recognized receipt carries two readings of the same order. `capture` is
// the receipt document alone; `journeyCapture` is every document the path
// loaded, collected at the same moment. The SDK fires dl_purchase (and the
// outbound Purchase it drives) on the FIRST `?ref_id=` page that fetched the
// order — the upsell page when the funnel has one — and remembers the
// transaction id so the receipt stays silent (#392). Purchase authority is
// therefore the journey; the receipt reading rides along as the diagnostic
// that says which document fired. Neither crosses an unrecognized terminal.
function receiptAnalyticsAttempt(plan, result) {
  const id = planId(plan);
  const finalUrl = result?.order?.final_url || null;
  const topologyPlan = typeof plan === "object" ? plan?.topology_plan : null;
  const terminal = terminalAtUrl(topologyPlan, finalUrl);
  const receiptRecognized = terminal?.kind === "receipt";
  return {
    planId: id,
    receiptRecognized,
    receiptUrl: redactUrlQuery(finalUrl),
    // Where the receipt page actually was once its analytics settled and were
    // collected; absent when that reading was not taken.
    ...(receiptRecognized && result?.receipt_document_url
      ? { receiptDocumentUrl: redactUrlQuery(result.receipt_document_url) }
      : {}),
    ...(receiptRecognized && result?.receipt_analytics_capture
      ? { capture: result.receipt_analytics_capture }
      : {}),
    ...(receiptRecognized && result?.receipt_analytics_capture_error
      ? { captureError: stablePrivateCaptureError(result.receipt_analytics_capture_error) }
      : {}),
    ...(receiptRecognized && result?.analytics_journey_capture
      ? { journeyCapture: result.analytics_journey_capture }
      : {}),
    ...(receiptRecognized && result?.analytics_journey_capture_error
      ? { journeyCaptureError: stablePrivateCaptureError(result.analytics_journey_capture_error) }
      : {}),
  };
}

function journeyAnalyticsAttempt(plan, result) {
  return {
    planId: planId(plan),
    ...(result?.analytics_journey_capture ? { capture: result.analytics_journey_capture } : {}),
    ...(result?.analytics_journey_capture_error
      ? { captureError: stablePrivateCaptureError(result.analytics_journey_capture_error) }
      : {}),
  };
}

function stablePrivateCaptureError(value) {
  return projectAnalyticsCaptureError(value, { fallbackKind: "unreadable" });
}

async function executeTestOrderPath({ page, events, email, ladder, checkoutPage, entryPage = null, stepPages = [], topologyPlan, path, plansTier = false, args, deadline, reserveOrderCreation = null, selectorProbeCache = null, tracking = null, cardReadyTimeoutMs = CARD_READY_TIMEOUT_MS }) {
  const stepTimeoutMs = numberArg(args["step-timeout-ms"], DEFAULT_STEP_TIMEOUT_MS);
  const budget = () => Math.min(stepTimeoutMs, deadline - Date.now());
  const hostedNow = () => hostedRedirectInfo(safePageUrl(page), checkoutPage.url);
  // The page the cart enters and the form filling starts on: the first
  // checkout_step of a multi-step path, else the Checkout itself.
  const formEntryPage = stepPages[0] || checkoutPage;
  const selectedPackages = parseCart(args["select-package"]);
  const currencyLoad = pathCurrencyLoad(args);
  let checkoutDisplay = null;
  let cartBeforeSubmit = null;

  // Cart entry (campaigns-os#206). A checkout that carries its own selection
  // surface fills the cart on the page the ladder is about to open, and the
  // step is skipped so those families run exactly as before. A checkout that
  // carries none was filled upstream: the runner enters through the funnel's
  // landing page, clicks the SDK add-to-cart control, and lets the SDK land on
  // checkout. `opened_checkout` then confirms the arrival instead of
  // re-navigating, which is what would throw the cart away. The selector
  // probe is the checkout's first load for the run, and the only one on this
  // path when the checkout selects for itself: `opened_checkout` reuses the
  // page the probe left there rather than loading the same URL a second time,
  // which would fire the SDK's page-view events twice into the same capture.
  const entry = await ladder.run(CART_ENTRY_STEP, () => enterCartViaLanding({
    page, checkoutPage: formEntryPage, entryPage, selectedPackages, args, budget, selectorProbeCache, tracking, currencyLoad,
    startsOnCheckoutStep: formEntryPage !== checkoutPage,
  }), { timeoutMs: budget() });
  const enteredViaLanding = Boolean(entry && typeof entry === "object" && entry.entered);
  // What the pages before the Checkout put in the cart. The Checkout may show
  // no card for it, so the order check gets the quantities from here.
  const enteredCards = enteredViaLanding ? [...(entry.entered_cards || [])] : [];
  // Responses captured from here on belong to the checkout the ladder drives.
  // The guard's cart-API fallback must not read a cart call the entry page
  // made before the hand-off.
  const checkoutResponseOffset = events.responses.length;

  await ladder.run("opened_checkout", () => openCheckoutForPath({ page, checkoutPage: formEntryPage, entry, args, budget, tracking, currencyLoad }), { timeoutMs: budget() });
  const selectedCards = [];
  await ladder.run("selected_bundle", async () => {
    // The requested package was selected on the entry page, where the cards
    // live; checkout renders none, so re-running strict selection here would
    // fail for the wrong reason.
    const strictSelection = enteredViaLanding && selectedPackages.length
      ? `selected on entry page: ${entry.package_id || "(no package id on control)"}`
      : await selectRequestedPackages(page, selectedPackages, selectedCards);
    const unappliedCart = await selectRequestedCart(page, args, { selectedPackages, selectedCards });
    await advanceToCheckoutForm(page);
    if (strictSelection) return `selected requested package card(s): ${[strictSelection, ...unappliedCart].join("; ")}`;
    return parseCart(args.cart).length ? `requested cart ${args.cart}` : "default bundle selection";
  }, { timeoutMs: budget() });
  await ladder.run("bump_state", async () => {
    const bump = await checkoutOrderBumpEvidence(page);
    if (!bump.toggles.length) return { skip: "no order bump toggles on checkout" };
    return `${bump.toggles.length} bump toggle(s), ${bump.toggles.filter((toggle) => toggle.active).length} active`;
  }, { timeoutMs: budget() });

  try {
    const fieldTrace = createFieldTrace();
    await ladder.run("customer_fields_filled", async () => {
      ensurePageFillable(page, checkoutPage.url);
      // On a multi-step path each page renders only its own fields, so every
      // field is filled where it is present and skipped where it is not. The
      // SDK's step validation refuses to advance when one is missing, which
      // the step rung below reports by name.
      await fillCheckoutFields(page, args, email, { trace: fieldTrace, actionTimeoutMs: budget(), presentOnly: stepPages.length > 0 });
    }, { timeoutMs: budget(), evidence: () => fieldTrace.summary() });
    // Walk the path: submit each checkout_step and assert it lands on the
    // step's declared next page, then fill what the arrived page renders. No
    // order is placed until the Checkout (campaigns-os#641).
    for (const [index, step] of stepPages.entries()) {
      await ladder.run("checkout_step_submitted", async () => {
        enteredCards.push(...await selectedPageCards(page));
        return submitCheckoutStepAndArrive({
          page, step, index, args, email, budget, checkoutUrl: checkoutPage.url, tracking,
        });
      }, { timeoutMs: budget() });
    }
    await ladder.run("coupon_applied", async () => {
      const code = stringArg(args["apply-coupon"]);
      if (!code) return { skip: "no --apply-coupon code requested" };
      ensurePageFillable(page, checkoutPage.url);
      return applyRequestedCoupon(page, code);
    }, { timeoutMs: budget() });
    await ladder.run("card_fields_filled", async () => {
      ensurePageFillable(page, checkoutPage.url);
      return fillPaymentFields(page, args, { readyTimeoutMs: cardReadyTimeoutMs });
    }, { timeoutMs: budget() });
    await ladder.run("cart_created", async () => {
      const cart = cartCreationEvidence(events);
      if (!cart) return { skip: "no cart API call observed; checkout posts the order directly" };
      const lines = cart.line_count === undefined ? "line count not exposed by response body" : `${cart.line_count} line(s)`;
      return { detail: `cart create responded ${cart.status ?? "(no status)"}, ${lines}`, evidence: cart };
    }, { timeoutMs: budget() });
    await ladder.run("order_submitted", async () => {
      const stepEnds = Date.now() + budget();
      ensurePageFillable(page, checkoutPage.url);
      // What the checkout displayed at the moment of submit. Captured here and
      // not as its own ladder step so the step contract is unchanged; the
      // collector never throws, so it cannot cost the one canonical order.
      checkoutDisplay = await checkoutDisplayEvidence(page);
      // Empty-cart guard (campaigns-os#206). The SDK never posts an order for
      // an empty cart, so clicking submit here can only end in the step
      // timeout. Read the cart the page holds and refuse by name instead. This
      // runs BEFORE the reservation: nothing is clicked, nothing is spent, and
      // the classifier reads the failure as `not_created`.
      cartBeforeSubmit = await cartStateBeforeSubmit(page, events, { responseOffset: checkoutResponseOffset, budget });
      // The checkout's declared tags and inline page script, read after the
      // SDK is ready (bounded; never throws).
      await tracking?.readDocument(page);
      if (cartBeforeSubmit.empty) {
        throw codedError(CART_ENTRY_CODES.CART_EMPTY_BEFORE_SUBMIT, cartEmptyMessage(cartBeforeSubmit));
      }
      // Found before the reservation: a checkout with no pay button to click was
      // never submitted, and the failure must say so.
      let pay = await findPayButton(page);
      // Now, because the page can change the cart while the button is awaited.
      // It can change its buttons while the cart is, so that one is found again.
      if (await requirePicksInCart(page, selectedPackages, selectedCards, stepEnds)) pay = await findPayButton(page);
      // The step can run out of time during those looks, and the run then says
      // that nothing was submitted.
      if (ladder.has("order_submitted")) throw new Error("the pay button was found after the step had ended. The checkout was not submitted");
      // Last gate before a real purchase. It throws rather than clicking, so an
      // exhausted budget can never be discovered by counting orders afterwards.
      if (typeof reserveOrderCreation === "function") reserveOrderCreation();
      await submitCheckout(pay.button);
      await waitForCheckoutResult(page, events);
      return { detail: pay.detail };
    }, { timeoutMs: budget(), evidence: () => (cartBeforeSubmit ? { cart_before_submit: cartBeforeSubmit } : null) });
  } catch (error) {
    if (error?.code === ORDER_CREATION_BUDGET_EXHAUSTED) throw error;
    const hosted = error?.hostedRedirect || hostedNow();
    if (!hosted) throw error;
    return hostedRedirectOutcome({ page, events, email, checkoutPage, args, path, ladder, hosted });
  }

  const hostedAfterSubmit = hostedNow();
  if (hostedAfterSubmit) {
    return hostedRedirectOutcome({ page, events, email, checkoutPage, args, path, ladder, hosted: hostedAfterSubmit });
  }
  ladder.skip("hosted_redirect_observed", "no hosted checkout redirect observed");

  const order = await buildOrderEvidence({ page, events, path, email, checkoutPage, args });
  order.evidence.steps = ladder.steps;
  // Reconcile BEFORE any upsell step: after an accept the persisted lines carry
  // upsell product the checkout never displayed, by design. The pre-upsell
  // read-back is the only moment the two describe the same cart.
  if (checkoutDisplay) order.checkout_display = checkoutDisplay;
  order.verification.display_reconciliation = reconcileOrderAgainstDisplay({
    lines: order.receipt_line_items,
    display: checkoutDisplay,
    events,
    // A tier plan writes one unit as a bare ref, and means one.
    selected_packages: plansTier ? selectedPackages.map((item) => ({ ...item, quantityExplicit: true })) : selectedPackages,
    requested_cart: parseCart(args.cart),
    selected_cards: enteredViaLanding ? entry.selected_cards || [] : [],
    entered_cards: enteredCards,
  });
  order.verification.total_parity = assessOrderTotalParity({
    display: checkoutDisplay,
    preUpsellTotal: order.verification.total_incl_tax,
  });
  const stepFailures = [];
  const receiptFailures = [];
  const upsellSteps = testOrderSteps(path);

  if (order.ok && upsellSteps.length) {
    order.upsell_steps = [];
  }
  // The order's lines before any upsell step. A checkout bump persists with
  // is_upsell: true, so only lines the steps added are judged against them.
  const preUpsellLines = order.receipt_line_items.slice();
  if (!upsellSteps.length) ladder.skip("upsell_action", "path has no upsell steps");

  let pathStopped = false;
  for (let stepIndex = 0; order.ok && !pathStopped && stepIndex < upsellSteps.length; stepIndex += 1) {
    const disposition = remainingActionDisposition(topologyPlan, safePageUrl(page), upsellSteps.slice(stepIndex));
    if (disposition.stop) {
      const terminal = disposition.terminal;
      order.final_url = safePageUrl(page);
      order.terminal = terminal;
      ladder.skip(
        "upsell_action",
        `recognized ${terminal.kind} terminal reached; skipped remaining planned action(s): ${disposition.remaining_actions.join("-")}`,
      );
      break;
    }
    const step = upsellSteps[stepIndex];
    const actionTrace = createUpsellActionTrace({ page, events, topologyPlan, stepIndex, path: step });
    const stepBudgetMs = budget();
    const stepStartedMs = Date.now();
    await ladder.run("upsell_action", async () => {
      const initialLineItems = order.receipt_line_items.slice();
      const initialUpsellMutationCount = upsellMutationCount(events);
      await actionTrace.inspect();
      await waitForUpsellPageReady(page, args);
      await actionTrace.inspect();
      const responseIndexBefore = events.responses.length;
      const upsell = await clickUpsellPath(page, step, {
        trace: actionTrace,
        destinationUrl: declaredStepDestination(topologyPlan, path, stepIndex),
        // Inside the step's budget, keeping the read-back's reserve.
        destinationTimeoutMs: Math.max(0, Math.min(
          numberArg(args["browser-timeout"], DEFAULT_BROWSER_TIMEOUT_MS),
          stepBudgetMs - (Date.now() - stepStartedMs) - LATE_UPSELL_EVIDENCE_RESERVE_MS,
        )),
        // Only a step another action follows must land on its declared page.
        destinationRequired: stepIndex < upsellSteps.length - 1,
      });
      if (upsell.clicked && upsell.error) {
        stepFailures.push(`step ${stepIndex + 1}: ${upsell.error}`);
        pathStopped = true;
      }
      const preferredOrderBody = upsell.api_response_order_body || null;
      delete upsell.api_response_order_body;
      order.upsell = upsell;
      order.upsell_steps.push(upsell);
      order.final_url = safePageUrl(page);
      const { refreshed, lateUpsellEvidence } = await refreshUpsellStepEvidence({
        page, events, path, email, checkoutPage, args, step, upsell, preferredOrderBody, initialLineItems, responseIndexBefore, orderRef: order.ref_id,
        // Keep the rest of the step's budget for the read-back after the wait.
        lateWaitMs: Math.min(
          LATE_UPSELL_EVIDENCE_TIMEOUT_MS,
          stepBudgetMs - (Date.now() - stepStartedMs) - LATE_UPSELL_EVIDENCE_RESERVE_MS,
        ),
      });
      order.final_receipt_line_items = refreshed.receipt_line_items;
      if (refreshed.receipt_line_items.length) {
        order.cart_state = refreshed.cart_state;
        order.receipt_line_items = refreshed.receipt_line_items;
        order.vouchers = refreshed.vouchers;
        order.discount_total = refreshed.discount_total;
        order.verification.order_read_status = refreshed.verification.order_read_status;
        order.verification.total_incl_tax = refreshed.verification.total_incl_tax;
        order.verification.currency = refreshed.verification.currency;
      }
      if (step === "accept") {
        const proof = acceptedUpsellStepProof(upsell, lateUpsellEvidence, acceptedUpsellProof(order.receipt_line_items, initialLineItems, upsell.expected_items, events, upsell[SDK_OFFER_LINES], {
          // The line of an earlier accept that nothing has proven yet can turn up now.
          allowOtherLines: order.upsell_steps.some((other) => other !== upsell && other.path === "accept" && other.verification?.accepted_upsell_line_present !== true),
        }));
        upsell.verification = {
          accepted_upsell_line_present: proof.unverified ? null : proof.ok,
          accepted_upsell_match: proof,
          upsell_api_response_seen: upsell.api_response_seen,
          upsell_api_response_status: upsell.api_response_status,
        };
        stepFailures.push(...upsellActionStepFailures(stepIndex, step, upsell, proof));
        // The next offer would charge that other order again.
        if (lateUpsellEvidence?.source === "other_order") pathStopped = true;
        if (proof.ok && !upsell.api_response_seen) {
          upsell.verification.upsell_api_response_observation =
            "live order-upsell request not observed; confirmed via order read-back (upsell line present in persisted order)";
        }
      } else {
        const proof = declinedUpsellProof(order.receipt_line_items, initialLineItems, events, initialUpsellMutationCount);
        upsell.verification = proof;
        stepFailures.push(...upsellActionStepFailures(stepIndex, step, upsell, proof));
      }
      actionTrace.markStepCompleted();
      return `step ${stepIndex + 1}: ${step}`;
    }, {
      timeoutMs: stepBudgetMs,
      evidence: actionTrace.summary,
      formatError: actionTrace.formatError,
    });
  }
  if (order.ok && order.upsell_steps?.length) {
    stepFailures.push(...declinedUpsellLineFailures(order.upsell_steps, addedLines(order.receipt_line_items, preUpsellLines), events));
  }

  const finalUrl = safePageUrl(page) || "";
  const terminalEvidence = recordTestOrderTerminalEvidence({ ladder, topologyPlan, finalUrl });
  if (terminalEvidence.kind === "receipt") {
    if (terminalEvidence.terminal) order.terminal = terminalEvidence.terminal;
    const renderedReceipt = await receiptRenderingEvidence(page);
    const renderedReceiptAssessment = assessReceiptRendering(order.receipt_line_items.length, renderedReceipt);
    order.receipt_rendering = renderedReceipt;
    order.verification.receipt_rendering = renderedReceiptAssessment;
    order.evidence.receipt_rendering = renderedReceipt;
    if (!renderedReceiptAssessment.required) {
      ladder.skip("receipt_rendered", renderedReceiptAssessment.reason);
    } else if (renderedReceiptAssessment.ok) {
      ladder.ok("receipt_rendered", renderedReceiptAssessment.reason);
    } else {
      ladder.fail("receipt_rendered", renderedReceiptAssessment.reason);
      receiptFailures.push(`buyer-visible receipt line items: ${renderedReceiptAssessment.reason}`);
    }
  } else if (terminalEvidence.kind === "external_handoff") {
    order.terminal = terminalEvidence.terminal;
    ladder.skip("receipt_rendered", "external handoff does not expose an in-funnel receipt page");
  } else {
    ladder.skip("receipt_rendered", "receipt page was not reached");
  }

  const acceptedSteps = (order.upsell_steps || []).filter((step) => step.path === "accept");
  if (acceptedSteps.length) {
    const unverifiedSteps = acceptedSteps.filter((step) => step.verification?.accepted_upsell_match?.unverified === true);
    const confirmedMissing = acceptedSteps.some((step) => step.verification?.accepted_upsell_line_present === false);
    // Unknown, not false, when every step that is not proven is only
    // unverified: false would read as a confirmed missing line.
    order.verification.accepted_upsell_line_present = unverifiedSteps.length && !confirmedMissing
      ? null
      : acceptedSteps.every((step) => step.verification?.accepted_upsell_line_present === true);
    if (unverifiedSteps.length) {
      order.verification.upsell_unverified = unverifiedSteps.map((step) => step.verification.accepted_upsell_match.reason);
      // Whatever else the path finds, an order whose accepted upsell nothing
      // proved is not a verified order (#505).
      order.verification.verified = false;
    }
    order.verification.upsell_api_response_seen = acceptedSteps.every((step) => step.verification?.upsell_api_response_seen === true);
    order.verification.accepted_upsell_matches = acceptedSteps.map((step) => step.verification?.accepted_upsell_match).filter(Boolean);
  }
  if (stepFailures.length) order.verification.upsell_step_failures = stepFailures;
  if (receiptFailures.length) order.verification.receipt_rendering_failures = receiptFailures;

  // Coupon proof is read-back-authoritative, like accepted upsells: the click
  // mechanics live in the coupon_applied step, but the pass/fail signal is the
  // persisted order carrying the requested voucher.
  const couponFailures = [];
  const requestedCoupon = stringArg(args["apply-coupon"]);
  if (requestedCoupon) {
    const couponAssessment = assessCouponApplication(requestedCoupon, {
      vouchers: order.vouchers || [],
      totalDiscount: order.discount_total,
      lines: order.receipt_line_items || [],
      events,
    });
    order.verification.coupon = couponAssessment;
    if (order.ok && !couponAssessment.ok) {
      couponFailures.push(`coupon ${requestedCoupon}: ${couponAssessment.reason}`);
    }
  }

  const pathFailures = [...stepFailures, ...receiptFailures, ...couponFailures];
  const clean = order.ok && pathFailures.length === 0;
  // A path whose only open question is an unverified accepted upsell is not
  // a pass: nothing proved the line was added. `ok` stays false so no reader
  // of the result or the order takes it as proven, and `upsell_unverified`
  // tells it apart from a failure: the dispatcher neither re-runs it (that
  // would buy a second order) nor recovers it, and the assertion reports it
  // for manual review (#505). The order itself was created and read back, so
  // order.ok keeps saying so; only its verification drops to unverified.
  const upsellUnverified = clean ? order.verification.upsell_unverified || null : null;
  const ok = clean && !upsellUnverified;
  return {
    ok,
    ...(upsellUnverified ? { upsell_unverified: upsellUnverified } : {}),
    error: clean ? null : order.error || order.upsell?.error || pathFailures.join("; ") || "accepted upsell did not appear in final order lines",
    order,
    events: sanitizedEvents(events),
  };
}

// Whether a page URL is the checkout the path drives; query order and
// trailing slashes do not make it a different page.
function checkoutUrlPredicate(checkoutUrl) {
  const canonical = canonicalHttpUrl(String(checkoutUrl));
  return (value) => canonicalHttpUrl(String(value)) === canonical;
}

// The per-run memory of what the selector probe found on each checkout URL.
// A `tiers:*` plan drives the same checkout once per tier; the probe answers
// the same question every time, so it is asked once and the answer is reused.
// Only a probe whose page-side evaluation resolved is remembered: a read that
// failed says nothing about the page and must not decide the later paths.
function createSelectorProbeCache() {
  const surfaces = new Map();
  // The data-qa-cart-entry controls a selector-less checkout renders itself
  // (campaigns-os#804, same page), read on the same probe load.
  const markers = new Map();
  return {
    get: (checkoutUrl) => surfaces.get(canonicalHttpUrl(String(checkoutUrl))) || null,
    set: (checkoutUrl, surface) => { surfaces.set(canonicalHttpUrl(String(checkoutUrl)), surface); },
    getMarkers: (checkoutUrl) => markers.get(canonicalHttpUrl(String(checkoutUrl))) || null,
    setMarkers: (checkoutUrl, controls) => { markers.set(canonicalHttpUrl(String(checkoutUrl)), controls); },
  };
}

// The `opened_checkout` step body. The page is already on the checkout when
// the SDK navigated it there from the entry page, or when the selector probe
// loaded it and found a selection surface; either way a second load of the
// same URL is what is avoided. Anywhere else (a cached probe answer skipped the
// load; a fresh page) the checkout is opened here, once.
async function openCheckoutForPath({ page, checkoutPage, entry, args, budget = null, tracking = null, currencyLoad = null }) {
  // The order budget stays at the step timeout for most of a path; the waits
  // below take this step's own remaining time.
  const stepEnds = budget ? Date.now() + budget() : null, stepLeft = stepEnds === null ? null : () => stepEnds - Date.now();
  const enteredViaLanding = Boolean(entry && typeof entry === "object" && entry.entered);
  if (enteredViaLanding) {
    await page.waitForLoadState("networkidle", { timeout: DEFAULT_SETTLE_TIMEOUT_MS }).catch(() => {});
    await waitForSdkDisplayReady(page, stepLeft ? stepLeft() : null);
    return entry.same_page
      ? "cart written on the checkout page itself; not re-opened"
      : "arrived from the entry page via SDK navigation; not re-opened";
  }
  if (checkoutUrlPredicate(checkoutPage.url)(safePageUrl(page))) {
    return "already on checkout from the selector probe; not re-opened";
  }
  await gotoAndSettle(page, checkoutPage.url, args, tracking, currencyLoad, stepLeft);
  return null;
}

// The entry step body. Resolves to `{ skip }` when the checkout selects for
// itself, to `{ entered: true, ... }` when the runner came in through the entry
// page, and throws a coded error (never a bare timeout) when it cannot.
async function enterCartViaLanding({ page, checkoutPage, entryPage, selectedPackages, args, budget, selectorProbeCache = null, tracking = null, currencyLoad = null, startsOnCheckoutStep = false }) {
  // This step can load two pages (the selector probe and the entry page); their
  // SDK waits share the step's own remaining time, not the order budget.
  const stepEnds = Date.now() + budget(), stepLeft = () => stepEnds - Date.now();
  // Probe the checkout first: whether it carries a selection surface is a fact
  // about the rendered page, not about the spec (the spec cannot say it yet —
  // that is the design half of #206). The probe's load is the checkout's only
  // load before the entry page, and the run remembers the answer per checkout
  // URL so later paths of the same plan do not load the checkout to ask again.
  //
  // The probe's outcome is tagged, never collapsed: a page-side read that
  // failed (context destroyed, navigation in flight) is `failed` with the
  // error, not the same empty shape a real read of a selector-less checkout
  // returns. The path still proceeds to the entry page, as it did before, but
  // the evidence says the read broke, and the failure is never cached.
  const cached = selectorProbeCache?.get(checkoutPage.url) || null;
  let surface = cached;
  let probe = cached ? "reused" : "loaded";
  let probeError = null;
  if (!surface) {
    await gotoAndSettle(page, checkoutPage.url, args, tracking, currencyLoad, stepLeft);
    const probed = await page.evaluate(checkoutSelectionSurfaceScript())
      .then((value) => ({ value }), (error) => ({ value: null, error: error?.message || String(error) }));
    if (probed.value) {
      surface = probed.value;
      selectorProbeCache?.set(checkoutPage.url, probed.value);
    } else {
      surface = { count: 0, kinds: {}, excluded: 0 };
      probe = "failed";
      probeError = probed.error || "unknown error";
    }
  }
  const probeEvidence = { selection_surface_probe: probe, ...(probeError ? { selection_surface_probe_error: probeError } : {}) };
  if (surface.count > 0) {
    return {
      skip: `checkout carries its own package selection surface (${summarizeSelectionSurface(surface)}); cart is entered on checkout${cached ? " (probe answer reused from an earlier path of this run)" : ""}`,
      evidence: { checkout_selection_surface: surface, ...probeEvidence },
    };
  }
  // Same-page entry (campaigns-os#804): the checkout itself carries the
  // control its own script writes the cart from, marked data-qa-cart-entry.
  // The page declared it, so it is used ahead of an upstream entry page,
  // except that a --select-package ref goes to an upstream page's controls
  // when there is one (a marked control carries no package).
  const readCheckoutControls = () => page.evaluate(cartEntryControlsScript(), {
    selector: CART_ENTRY_CONTROL_SELECTOR,
    checkoutUrl: checkoutPage.url,
    scriptControlSelector: CART_ENTRY_SCRIPT_CONTROL_SELECTOR,
  }).then((controls) => (Array.isArray(controls) ? controls.filter((control) => control.kind === "script_cart") : []), () => []);
  let samePageMarkers = cached ? selectorProbeCache?.getMarkers?.(checkoutPage.url) || [] : await readCheckoutControls();
  if (!cached && probe === "loaded") selectorProbeCache?.setMarkers?.(checkoutPage.url, samePageMarkers);
  if (samePageMarkers.length && !(selectedPackages.length && entryPage?.url)) {
    if (cached) {
      // This path skipped the probe load; the checkout opens here, once, and
      // is not re-opened by opened_checkout.
      await gotoAndSettle(page, checkoutPage.url, args, tracking, currencyLoad, stepLeft);
      samePageMarkers = await readCheckoutControls();
    }
    return enterOnCheckoutPage({ page, checkoutPage, controls: samePageMarkers, selectedPackages, stepLeft, surface, probeEvidence, tracking });
  }
  if (!entryPage?.url && startsOnCheckoutStep) {
    // A path that begins on its first checkout_step has no page before it to
    // fill the cart from; the step page fills it (the family's main package).
    // The empty-cart guard before submit still refuses an empty cart by name.
    return {
      skip: "the checkout path begins on its first checkout step and no page routes into it; the step page fills the cart, and the guard before submit checks it",
      evidence: { checkout_selection_surface: surface, ...probeEvidence },
    };
  }
  if (!entryPage?.url) {
    throw codedError(
      CART_ENTRY_CODES.ENTRY_UNRESOLVED,
      "checkout carries no package selection surface and no landing/entry page resolves from the funnel topology to fill the cart from; the checkout would submit an empty cart",
    );
  }

  await gotoAndSettle(page, entryPage.url, args, tracking, currencyLoad, stepLeft);
  const sdkReady = await waitForSdkReady(page, Math.min(stepLeft(), DEFAULT_SETTLE_TIMEOUT_MS));
  await tracking?.readDocument(page);
  const readControls = () => page.evaluate(cartEntryControlsScript(), {
    selector: CART_ENTRY_ADD_SELECTOR,
    checkoutUrl: checkoutPage.url,
    checkoutButtonSelector: CART_ENTRY_CHECKOUT_BUTTON_SELECTOR,
    bundleCardSelector: CART_ENTRY_BUNDLE_CARD_SELECTOR,
    scriptControlSelector: CART_ENTRY_SCRIPT_CONTROL_SELECTOR,
  }).catch(() => []);
  let controls = await readControls();
  // A two-step select page can hold its checkout button in a second step that
  // a variant control reveals (olympus-mv-two-step: "Select Color & Size").
  // When no checkout button is visible yet, click that control once and read
  // the controls again, so a hidden decoy link is never chosen over the
  // button the reveal shows.
  const checkoutButtons = controls.filter((entry) => entry.kind === "checkout_button");
  if (checkoutButtons.length && !checkoutButtons.some((entry) => entry.visible)) {
    const reveal = page.locator('[data-next-action="select-variants"]:visible').first();
    if (await reveal.count().catch(() => 0)) {
      await clickControl(reveal, { timeout: 5000 }).catch(() => {});
      await page.locator(CART_ENTRY_CHECKOUT_BUTTON_SELECTOR).filter({ visible: true }).first()
        .waitFor({ state: "visible", timeout: Math.max(1000, Math.min(budget(), 8000)) }).catch(() => {});
      controls = await readControls();
    }
  }
  const choice = chooseCartEntryControl(controls, selectedPackages);
  if (!choice.control) {
    throw codedError(CART_ENTRY_CODES.ENTRY_CONTROL_MISSING, `${choice.reason} (entry page ${redactUrlQuery(entryPage.url)})`);
  }
  const control = choice.control;
  // The index is the control's position among what its own locator matches,
  // so it replays with nth(); no selector is rebuilt from an attribute value.
  const matches = page.locator({
    add_to_cart: CART_ENTRY_ADD_SELECTOR,
    checkout_button: CART_ENTRY_CHECKOUT_BUTTON_SELECTOR,
    script_cart: CART_ENTRY_SCRIPT_CONTROL_SELECTOR,
  }[control.kind] || "a[href]");
  const held = control.kind === "checkout_button" ? await holdCheckoutButton(page, control.index) : null;
  const entryUrl = safePageUrl(page);
  const atCheckout = checkoutUrlPredicate(checkoutPage.url);
  // A select page (#641): the bundle card is the cart. --select-package clicks
  // the matching data-next-bundle-card first, strictly, as on a checkout that
  // selects for itself; otherwise the page's pre-selected card stands.
  let cardSelection = null;
  const selectedCards = [];
  if (choice.select_card) {
    // Another offer or an add-on on the page can have the same card: only one
    // whose pick this button takes along will do.
    const takes = (card) => (control.selector_id ? card.selector_id === control.selector_id : !card.no_card && !card.deferred && !card.standalone_option);
    const card = resolvePackageCardCandidate((await renderedPackageCardCandidates(page)).filter(takes), choice.select_card);
    if (!card.waits) cardSelection = await selectPackageCard(page, choice.select_card, selectedCards, takes);
    if (card.waits || selectedCards[0].waiting) {
      throw new Error(`--select-package ${choice.select_card.packageId}: the pick of ${packageCardClickSelector(card)} waits for a button of its own, so "${control.text}" would not take it to the checkout`);
    }
  }
  // The package asked for, else the first one the control adds or takes along.
  control.package_id = selectedPackages[0]?.packageId || control.package_id
    || (control.kind === "checkout_button" ? await selectedBundleCardPackage(page, control.selector_id) : null);
  // Each bundle slot may need a variant (size, colour) before the page lets
  // Next through (campaigns-os#667). Fill every visible empty slot variant
  // select with its first in-stock option now, after the card that decides
  // the slots, and refuse by name when one has nothing to choose.
  const variantSelections = control.kind === "checkout_button" ? await fillSlotVariants(page) : [];
  const enteredCards = await entryPageCards(page, control);
  if (control.kind === "checkout_button") {
    const isCheckout = (url) => url !== entryUrl && atCheckout(url);
    if (!held || !await clickHeldButton(page, held, { isEntry: checkoutUrlPredicate(entryUrl), isCheckout, stepLeft })) {
      throw codedError(CART_ENTRY_CODES.ENTRY_CONTROL_MISSING, `"${control.text || "(no text)"}" is gone, hidden or disabled after the pick, and no button with the same address clearly took its place (entry page ${redactUrlQuery(entryPage.url)})`);
    }
  } else {
    const target = matches.nth(control.index);
    const perpetual = await scrollControlIntoView(target);
    await clickControl(target, { timeout: 8000, perpetual });
  }

  // The SDK owns the navigation (data-next-url, or the link the SDK reads
  // forcePackageId from on arrival). Waiting for the URL is what proves the
  // hand-off happened; a goto here would be the runner faking it.
  const navigationTimeout = Math.max(1000, Math.min(budget(), numberArg(args["browser-timeout"], DEFAULT_BROWSER_TIMEOUT_MS)));
  await page.waitForURL((url) => atCheckout(url.toString()), { timeout: navigationTimeout }).catch(() => {
    throw codedError(
      CART_ENTRY_CODES.ENTRY_NO_NAVIGATION,
      `clicked "${control.text || "(no text)"}" on the entry page but the page did not reach ${redactUrlQuery(checkoutPage.url)} within ${navigationTimeout}ms (now at ${redactUrlQuery(safePageUrl(page)) || "(unknown)"})`,
    );
  });
  await page.waitForLoadState("networkidle", { timeout: DEFAULT_SETTLE_TIMEOUT_MS }).catch(() => {});
  await page.waitForTimeout(750);

  const scripted = control.kind === "script_cart";
  const cartAfterEntry = scripted ? await scriptCartAfterEntry(page, stepLeft) : null;
  const handOff = scripted ? "the page's own script wrote the cart and navigated to checkout" : "SDK navigated to checkout";

  return {
    entered: true,
    package_id: control.package_id || null,
    // The card --select-package chose here, for the order check on checkout,
    // which renders no selector. Not recorded in the step.
    selected_cards: selectedCards,
    entered_cards: enteredCards,
    detail: `entered via ${entryPage.page_type || "entry"} page: clicked "${control.text || "(no text)"}"${control.package_id ? ` (package ${control.package_id})` : ""}, ${handOff}`,
    evidence: {
      landing_url: redactUrlQuery(entryPage.url),
      landing_page_id: entryPage.page_id,
      landing_page_type: entryPage.page_type,
      landing_resolution: entryPage.resolution,
      control_text: control.text || null,
      control_kind: control.kind,
      package_id: control.package_id || null,
      ...(cardSelection ? { bundle_card_selection: cardSelection } : {}),
      ...(variantSelections.length ? { variant_selections: variantSelections } : {}),
      ...(cartAfterEntry ? { cart_after_entry: cartAfterEntry } : {}),
      sdk_ready: sdkReady,
      arrived_url: redactUrlQuery(safePageUrl(page)),
      checkout_selection_surface: surface,
      ...probeEvidence,
    },
  };
}

// A page that wrote its own cart (campaigns-os#804) names no package in
// advance: the expected cart is what the page wrote, read once the click has
// settled with the same read the submit guard uses. Like the guard, the read
// waits (bounded) for the page's SDK, so a slow boot is not recorded as an
// unreadable or empty cart. The control still carries no package: one cart
// line is not proof of what was entered (it may be a surcharge), so the ids
// stay in cart_after_entry only.
async function scriptCartAfterEntry(page, stepLeft) {
  await waitForSdkReady(page, Math.max(0, Math.min(stepLeft(), DEFAULT_SETTLE_TIMEOUT_MS)));
  return page.evaluate(sdkCartSnapshotScript()).catch((error) => ({ readable: false, error: error?.message || String(error) }));
}

// Same-page entry body: click the checkout's own data-qa-cart-entry control
// (visible first, by chooseCartEntryControl), let the page's script write the
// cart, and stay on the checkout. A navigation the click causes is followed
// as long as it lands on the checkout URL; anywhere else is a named failure,
// since the checkout form the ladder drives is no longer there.
async function enterOnCheckoutPage({ page, checkoutPage, controls, selectedPackages, stepLeft, surface, probeEvidence, tracking }) {
  const choice = chooseCartEntryControl(controls, selectedPackages);
  if (!choice.control) {
    throw codedError(CART_ENTRY_CODES.ENTRY_CONTROL_MISSING, `${choice.reason} (checkout ${redactUrlQuery(checkoutPage.url)})`);
  }
  const control = choice.control;
  const sdkReady = await waitForSdkReady(page, Math.max(0, Math.min(stepLeft(), DEFAULT_SETTLE_TIMEOUT_MS)));
  await tracking?.readDocument(page);
  const target = page.locator(CART_ENTRY_SCRIPT_CONTROL_SELECTOR).nth(control.index);
  const perpetual = await scrollControlIntoView(target);
  await clickControl(target, { timeout: 8000, perpetual });
  await page.waitForLoadState("networkidle", { timeout: DEFAULT_SETTLE_TIMEOUT_MS }).catch(() => {});
  await page.waitForTimeout(750);
  if (!checkoutUrlPredicate(checkoutPage.url)(safePageUrl(page))) {
    throw codedError(
      CART_ENTRY_CODES.ENTRY_NO_NAVIGATION,
      `clicked "${control.text || "(no text)"}" on the checkout page but the page left ${redactUrlQuery(checkoutPage.url)} (now at ${redactUrlQuery(safePageUrl(page)) || "(unknown)"})`,
    );
  }
  const cartAfterEntry = await scriptCartAfterEntry(page, stepLeft);
  return {
    entered: true,
    same_page: true,
    package_id: null,
    selected_cards: [],
    detail: `entered on the checkout page itself: clicked "${control.text || "(no text)"}", the page's own script wrote the cart on the same page`,
    evidence: {
      landing_url: redactUrlQuery(checkoutPage.url),
      landing_page_id: checkoutPage.page_id || null,
      landing_page_type: checkoutPage.page_type || null,
      landing_resolution: "same_page",
      control_text: control.text || null,
      control_kind: control.kind,
      package_id: null,
      cart_after_entry: cartAfterEntry,
      sdk_ready: sdkReady,
      arrived_url: redactUrlQuery(safePageUrl(page)),
      checkout_selection_surface: surface,
      ...probeEvidence,
    },
  };
}

// Chooses a select page's slot variants one at a time (a choice can
// re-render its slot) and returns the choices. A field showing a dropdown UI
// is picked like a shopper, toggle then row, even when its select is
// pre-filled, because a page may count a field as chosen only when a row was
// clicked (campaigns-os#667). A select with no dropdown UI is filled only when
// empty; a pre-filled native-only page returns [] untouched. Throws
// ENTRY_VARIANT_UNFILLED, before any click on the checkout control, when a
// field has no in-stock row or option, a pick cannot be clicked, or the page
// keeps asking for more choices.
const SLOT_VARIANT_FILL_LIMIT = 40;
const SLOT_VARIANT_ROW_WAIT_MS = 2000;

// The slot variant field a pick names, found again by its slot identity
// (data-next-bundle-id, data-next-slot-index, variant code) so a re-render
// since the pick was planned does not leave a stale index; the planned index
// is the fallback for a field that carries no slot index.
async function slotVariantField(page, pick) {
  const fields = page.locator(SLOT_VARIANT_FIELD_SELECTOR);
  const index = await fields.evaluateAll((nodes, want) => {
    const clean = (value) => String(value || "").replace(/\s+/g, " ").trim();
    const found = nodes.findIndex((node) => {
      const slotIndex = Number.parseInt(node.getAttribute("data-next-slot-index") ?? "", 10);
      if (!Number.isFinite(slotIndex) || slotIndex + 1 !== want.slot) return false;
      if ((clean(node.getAttribute("data-next-bundle-id")) || null) !== want.bundle_id) return false;
      const select = node.querySelector("select");
      const code = clean(select?.getAttribute("data-next-variant-code") || select?.getAttribute("data-variant-code") || node.getAttribute("data-next-variant-code") || select?.name) || null;
      return code === want.variant_code;
    });
    return found >= 0 ? found : want.field_index;
  }, pick).catch(() => pick.field_index);
  return fields.nth(index);
}

// The pick's row, matched by its value among the field's rows (no selector is
// built from the value), once it is visible; null if it does not show in time.
async function visibleSlotVariantRow(page, pick, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const field = await slotVariantField(page, pick);
    const rows = field.locator(SLOT_VARIANT_DROPDOWN_ROW_SELECTOR);
    const index = await rows.evaluateAll((nodes, value) => nodes.findIndex((node) => {
      if (String(node.getAttribute("value") || "").replace(/\s+/g, " ").trim() !== value) return false;
      const rect = node.getBoundingClientRect();
      const style = getComputedStyle(node);
      return rect.width > 0 && rect.height > 0 && style.display !== "none" && style.visibility !== "hidden";
    }), pick.value).catch(() => -1);
    if (index >= 0) return rows.nth(index);
    if (Date.now() >= deadline) return null;
    await page.waitForTimeout(100);
  }
}
async function fillSlotVariants(page) {
  const selections = [];
  const picked = [];
  const step = () => page.evaluate(slotVariantStepScript(), {
    selector: SLOT_VARIANT_SELECT_SELECTOR,
    fieldSelector: SLOT_VARIANT_FIELD_SELECTOR,
    toggleSelector: SLOT_VARIANT_DROPDOWN_TOGGLE_SELECTOR,
    rowSelector: SLOT_VARIANT_DROPDOWN_ROW_SELECTOR,
    picked,
  }).catch(() => ({ done: true }));
  for (let pass = 0; pass < SLOT_VARIANT_FILL_LIMIT; pass += 1) {
    const result = await step();
    if (result?.done) {
      if (selections.length) await page.waitForLoadState("networkidle", { timeout: 3000 }).catch(() => {});
      return selections;
    }
    if (result?.unfillable?.detail) {
      throw codedError(CART_ENTRY_CODES.ENTRY_VARIANT_UNFILLED, `${slotVariantLabel(result.unfillable)}: ${result.unfillable.detail}; the page would refuse Next`);
    }
    if (result?.unfillable) {
      throw codedError(
        CART_ENTRY_CODES.ENTRY_VARIANT_UNFILLED,
        `${slotVariantLabel(result.unfillable)} has no in-stock ${result.unfillable.via === "dropdown" ? "dropdown row" : "option"} to choose (${result.unfillable.options} ${result.unfillable.via === "dropdown" ? "row" : "option"}(s), all disabled or placeholder); the page would refuse Next`,
      );
    }
    const choice = result.pick || result.filled;
    if (result.pick) {
      try {
        const field = await slotVariantField(page, result.pick);
        await clickControl(field.locator(SLOT_VARIANT_DROPDOWN_TOGGLE_SELECTOR).filter({ visible: true }).first(), { timeout: 5000 });
        // The menu may open late or re-render on toggle: re-resolve the field
        // and the row by its value, and wait for that row to show.
        const row = await visibleSlotVariantRow(page, result.pick, SLOT_VARIANT_ROW_WAIT_MS);
        if (!row) {
          throw codedError(
            CART_ENTRY_CODES.ENTRY_VARIANT_UNFILLED,
            `${slotVariantLabel(choice)} dropdown row "${choice.value}" did not show within ${SLOT_VARIANT_ROW_WAIT_MS}ms of opening the dropdown; the page would refuse Next`,
          );
        }
        await clickControl(row, { timeout: 5000 });
      } catch (error) {
        if (error?.code === CART_ENTRY_CODES.ENTRY_VARIANT_UNFILLED) throw error;
        throw codedError(
          CART_ENTRY_CODES.ENTRY_VARIANT_UNFILLED,
          `${slotVariantLabel(choice)} dropdown row "${choice.value}" could not be clicked (${String(error?.message || error).split("\n")[0]}); the page would refuse Next`,
        );
      }
      picked.push(slotVariantKey(choice));
    }
    selections.push({ bundle_id: choice.bundle_id, slot: choice.slot, variant_code: choice.variant_code, value: choice.value, via: result.pick ? "dropdown" : "select" });
    await page.waitForTimeout(250);
  }
  const pending = await step();
  if (pending?.done) return selections;
  throw codedError(
    CART_ENTRY_CODES.ENTRY_VARIANT_UNFILLED,
    `${slotVariantLabel(pending.pick || pending.filled || pending.unfillable)} still needed a choice after ${SLOT_VARIANT_FILL_LIMIT} variant choices; the page keeps clearing them`,
  );
}

// The package of the bundle card a select page shows as selected, or null.
// `selectorId` limits it to the SDK 0.5 selector the clicked button names;
// without one, a data-next-defer selector's pick is not in the cart.
async function selectedBundleCardPackage(page, selectorId = null) {
  return page.evaluate(({ cardSelector, selectorId }) => {
    const taken = (selector) => (selectorId
      ? (selector?.getAttribute("data-next-selector") || "default") === selectorId
      : !selector?.hasAttribute("data-next-defer"));
    const card = Array.from(document.querySelectorAll(cardSelector)).find((node) => (
      taken(node.closest("[data-next-selector]"))
      && (node.classList.contains("next-selected") || node.getAttribute("data-next-selected") === "true" || node.getAttribute("aria-checked") === "true")
    ));
    const holder = card && (card.hasAttribute("data-next-package-id") ? card : card.querySelector("[data-next-package-id]"));
    const value = holder ? String(holder.getAttribute("data-next-package-id") || "").trim() : /^\s*(\d+)/.exec(card?.getAttribute("data-next-items") || "")?.[1];
    return value || null;
  }, { cardSelector: CART_ENTRY_BUNDLE_CARD_SELECTOR, selectorId }).catch(() => null);
}

// The attributes that say where a checkout button leads, and whose pick it
// takes along.
const CHECKOUT_BUTTON_ADDRESS = ["data-next-action", "data-next-selector-id", "data-next-url", "data-next-go", "href"];

// The page's checkout buttons, in page order: where each one leads, what it
// says (or its picture), and whether a shopper can see it, by the rules of
// cartEntryControlsScript.
function checkoutButtons(page) {
  return page.evaluateHandle(({ selector, names }) => {
    const clean = (value) => String(value || "").replace(/\s+/g, " ").trim();
    const shown = (node) => getComputedStyle(node).visibility === "visible";
    return [...document.querySelectorAll(selector)].map((node) => {
      // An inline link around a floated picture has no box of its own.
      const parts = getComputedStyle(node).display === "inline" ? [node, ...node.querySelectorAll("*")] : [node];
      return {
        node,
        address: JSON.stringify(names.map((name) => node.getAttribute(name))),
        label: clean(node.textContent) || clean(node.getAttribute("aria-label")) || clean(node.getAttribute("value")) || clean(node.innerHTML),
        visible: shown(node) && parts.some((part) => {
          const box = part.getBoundingClientRect();
          return box.width > 0 && box.height > 0 && shown(part);
        }),
      };
    });
  }, { selector: CART_ENTRY_CHECKOUT_BUTTON_SELECTOR, names: CHECKOUT_BUTTON_ADDRESS });
}

// Takes hold of the entry page's checkout button before the card and the
// variants are picked. `twins` are it and the visible buttons with its address,
// `labels` is what they say, `place` is its place among them, and `drawn` holds
// every element of the page. Null when it has left the page since it was read.
async function holdCheckoutButton(page, index) {
  const before = await checkoutButtons(page);
  const button = (await before.evaluateHandle((before, index) => before[index]?.node, index)).asElement();
  if (!button) return null;
  const twins = await before.evaluateHandle((before, index) => before.filter((other, at) => at === index || (other.visible && other.address === before[index].address)), index);
  const known = await twins.evaluate((twins, button) => {
    const place = twins.findIndex(({ node }) => node === button);
    return { address: twins[place].address, labels: twins.map(({ label }) => label), place };
  }, button);
  const drawn = await page.evaluateHandle(() => new Set(document.querySelectorAll("*")));
  return { ...known, button, old: { before, twins, drawn } };
}

// The page's address and the button to press on it now, if any, read in one
// go: a button is never taken from another page than the address says. That is
// the held button while it is visible, else the one that takes its place. Only
// a button with the same address can do that, and it has to be new on the page,
// or to have been there out of sight and say what a missing one said: any other
// is another button, maybe another offer's. As many have to come as the picks
// have hidden or taken away, and what they say must not name another one than
// their order does: otherwise nothing tells whose they are. `sure` is false
// while the held button can still come back, and when the other one was there
// before or says something new. A disabled one cannot be pressed yet. `unseen`
// is a new one that is hidden, maybe until it is scrolled to: each in its turn.
async function heldButtonNow(page, { address, labels, place, old }, turn) {
  const now = await checkoutButtons(page);
  const state = await now.evaluateHandle((now, { address, labels, place, old: { before = [], twins, drawn }, turn }) => {
    const shown = (node) => now.some((button) => button.visible && button.node === node);
    const wasHidden = ({ node }) => before.some((button) => button.node === node && !button.visible);
    const isNew = ({ node }) => !drawn?.has(node);
    const alike = (button) => button.label === labels[place];
    // After a page load all the old ones are gone.
    const gone = [...labels.keys()].filter((at) => !twins || !shown(twins[at].node));
    const missed = (button) => wasHidden(button) && gone.some((at) => labels[at] === button.label);
    const come = now.filter((button) => button.visible && button.address === address && (isNew(button) || missed(button)));
    const next = come.length === gone.length ? come[gone.indexOf(place)] : null;
    const other = next && (alike(next) || !(come.some(alike) || labels.includes(next.label))) ? next : null;
    const held = twins?.[place].node;
    const target = shown(held) ? held : other?.node;
    const sure = target === held || Boolean(other && !held?.isConnected && isNew(other) && alike(other));
    const hidden = now.filter((button) => !button.visible && button.address === address && isNew(button));
    return { href: location.href, sure, target: target?.matches(":disabled") ? null : target, unseen: hidden[turn % hidden.length]?.node };
  }, { address, labels, place, old, turn });
  const parts = await state.getProperties();
  const [href, sure] = await Promise.all(["href", "sure"].map((name) => parts.get(name).jsonValue()));
  return { href, sure, target: parts.get("target")?.asElement(), unseen: parts.get("unseen")?.asElement() };
}

// Presses the held button after the picks. A pick can add or remove a link
// above the button, hide or disable it for a moment or draw it anew, so the
// element itself is pressed and never its old place, where another offer's link
// can lie by then. It is awaited for up to 8 seconds, and its click may take as
// long again. One that is not surely the same button is pressed only after the
// whole 8 seconds. Resolves to false when there is none to press, also because
// the page has opened the checkout by itself: nothing tells with which pick.
async function clickHeldButton(page, held, { isEntry, isCheckout, stepLeft }) {
  const timeLeft = () => Math.min(stepLeft() - 500, 8000);
  const start = Date.now();
  const deadline = start + timeLeft();
  let failure = null, last = false;
  // A page load takes the elements of before away. Only the entry page, loaded
  // again, can still have the button: one on another page is another button.
  const afterLoad = async (turn) => {
    const state = await heldButtonNow(page, { ...held, old: {} }, turn);
    return isEntry(state.href) ? state : { href: state.href };
  };
  // Some pages keep a button hidden until it is scrolled to.
  await scrollControlIntoView(held.button);
  for (let turn = 0; ; turn += 1) {
    const { href, sure, target, unseen } = await heldButtonNow(page, held, turn)
      .catch(() => afterLoad(turn))
      .catch(() => ({ href: safePageUrl(page) }));
    const left = isCheckout(href);
    if (failure && (left || (last && target))) throw failure;
    if (left || last) return false;
    last = Date.now() >= deadline;
    if (target && (sure || Date.now() >= start + 8000)) {
      try {
        await clickControl(target, { timeout: Math.max(timeLeft(), 1000), perpetual: await scrollControlIntoView(target) });
        return true;
      } catch (error) {
        failure = error;
        last = Date.now() >= deadline;
      }
    } else if (unseen) {
      await scrollControlIntoView(unseen);
    }
    await page.waitForTimeout(250);
  }
}

// What leaving the entry page puts in the cart, as cards: the packages a
// forcePackageId link names, those an add-to-cart control adds, or the
// card(s) selected on the page. A button takes the pick of a data-next-defer
// selector only when it names the selector; a page's own script may take any.
async function entryPageCards(page, control) {
  const forced = parseCart(forcedPackageIds(control.next_url));
  if (forced.length) return [{ items: forced.map(({ packageId, quantity }) => ({ package_id: packageId, quantity })) }];
  if (control.kind === "add_to_cart" && control.package_id) {
    return [{ items: control.items || [{ package_id: control.package_id, quantity: control.quantity }] }];
  }
  return selectedPageCards(page, (option) => control.kind === "script_cart" || option.selector_id === control.selector_id);
}

function forcedPackageIds(href) {
  try {
    return new URL(href || "", "http://entry.invalid/").searchParams.get("forcePackageId");
  } catch {
    return null;
  }
}

// The selected card(s) whose pick the cart carries on from this page. A
// data-next-defer selector only remembers its pick until something adds it.
async function selectedPageCards(page, addedDeferred = () => false) {
  const inCart = (option) => !option.deferred || addedDeferred(option);
  return (await checkoutDisplayEvidence(page, { counts: inCart })).selected_bundle_items || [];
}

// One checkout_step rung: the page must be on this step, its form's submit is
// clicked, and the page must land on the step's declared next page. Then the
// fields the arrived page renders are filled. The SDK owns the navigation
// (data-next-checkout-step on the form); the runner only waits for it.
async function submitCheckoutStepAndArrive({ page, step, index, args, email, budget, checkoutUrl, tracking = null }) {
  ensurePageFillable(page, checkoutUrl);
  const here = safePageUrl(page);
  if (!checkoutUrlPredicate(step.url)(here)) {
    throw new Error(`expected to be on checkout step "${step.page_id || index + 1}" (${redactUrlQuery(step.url)}) but the page is at ${redactUrlQuery(here) || "(unknown)"}`);
  }
  const expected = step.expected_next_url;
  if (!expected) throw new Error(`checkout step "${step.page_id || index + 1}" declares no next page; the spec must route it (next_page) toward its Checkout`);
  await tracking?.readDocument(page);
  await submitCheckoutStep(page);
  const atNext = checkoutUrlPredicate(expected);
  const timeout = Math.max(1000, Math.min(budget(), numberArg(args["browser-timeout"], DEFAULT_BROWSER_TIMEOUT_MS)));
  const arrived = await page.waitForURL((url) => atNext(url.toString()), { timeout }).then(() => true, () => false);
  if (!arrived) {
    throw new Error(`submitted checkout step "${step.page_id || index + 1}" but the page did not reach its declared next page ${redactUrlQuery(expected)} within ${timeout}ms (now at ${redactUrlQuery(safePageUrl(page)) || "(unknown)"}); a required field the step validates may be missing`);
  }
  await page.waitForLoadState("networkidle", { timeout: DEFAULT_SETTLE_TIMEOUT_MS }).catch(() => {});
  await page.waitForTimeout(500);
  ensurePageFillable(page, checkoutUrl);
  const fieldTrace = createFieldTrace();
  await fillCheckoutFields(page, args, email, { trace: fieldTrace, actionTimeoutMs: budget(), presentOnly: true });
  return {
    detail: `step ${index + 1} "${step.page_id || "(unnamed)"}": submitted and landed on its declared next page ${redactUrlQuery(expected)}`,
    evidence: {
      step_page_id: step.page_id || null,
      step_number: index + 1,
      expected_next_url: redactUrlQuery(expected),
      arrived_url: redactUrlQuery(safePageUrl(page)),
      fields: fieldTrace.summary(),
    },
  };
}

// A step form in SDK 0.5 markup. Both attributes are needed: without a next
// page in data-next-go, the SDK places the order when the form is submitted.
const SDK_05_STEP_FORM_SELECTOR = 'form[data-next-checkout][data-next-step][data-next-go]:not([data-next-go=""])';

// The submit control of a checkout_step form. The step contract puts
// data-next-checkout-step on the checkout form itself, or its SDK 0.5
// spelling, so a page without either is reported rather than submitted some
// other way.
async function submitCheckoutStep(page) {
  await closeAddressAutocomplete(page);
  const scope = "form[data-next-checkout-step]";
  const marked = page.locator([`button[type="submit"]`, "button:not([type])", `input[type="submit"]`]
    .map((control) => `${scope} ${control}${NOT_WALLET}${NOT_COUPON}`).join(", ")).first();
  const found = await marked.count().catch(() => 0) ? [{ button: marked }] : await checkoutSubmitButtons(page, SDK_05_STEP_FORM_SELECTOR);
  const labels = [...new Set(found.map(({ text }) => text))];
  if (labels.length > 1) {
    throw new Error(`the checkout step form has ${labels.length} buttons that submit it (${labels.map((text) => `"${text}"`).join(", ")}) and nothing says which one continues; put type="submit" on that one only`);
  }
  const submit = found[0]?.button;
  if (!submit) {
    throw new Error("checkout step page renders no form[data-next-checkout-step] with a visible submit control; the step form must carry data-next-checkout-step and data-next-step-number, or in SDK 0.5 markup data-next-step and the next page in data-next-go");
  }
  await submit.waitFor({ state: "visible" });
  const perpetual = await scrollControlIntoView(submit);
  await clickControl(submit, { forceFallback: false, perpetual });
}

// The checkout_step pages on the path into `checkoutPage`, read from the
// topology that holds it.
function checkoutStepPagesFor(topologies, checkoutPage) {
  if (!checkoutPage) return [];
  const owner = (Array.isArray(topologies) ? topologies : []).find((topology) => (topology?.pages || []).includes(checkoutPage))
    || (Array.isArray(topologies) ? topologies : []).find((topology) => (topology?.pages || []).some((page) => checkoutUrlPredicate(checkoutPage.url)(page?.url)));
  return owner ? checkoutStepPages(owner, checkoutPage) : [];
}

// The page the cart is entered from. Into a Checkout, the usual resolution.
// Into a first checkout_step, only a page that routes straight into it: the
// order-and-type fallbacks would pick another path's page in a campaign with
// parallel paths, and a path that starts on its step has none (#641).
function resolvePathEntryPage(topologies, formEntryPage, stepPages) {
  const resolved = resolveCartEntryPage(topologies, formEntryPage);
  if (!stepPages.length) return resolved;
  return resolved?.resolution === "routes_into_checkout" ? resolved : null;
}

// The SDK installs `window.next` late in boot. Bounded and tolerant: a page
// without the SDK (a plain forcePackageId link) still has a cart entry.
async function waitForSdkReady(page, timeoutMs) {
  return page.waitForFunction(() => typeof (window.next?.getCartCount || window.next?.snapshot) === "function", null, { timeout: Math.max(250, timeoutMs) })
    .then(() => true)
    .catch(() => false);
}

// The cart as the page holds it at submit time. Public SDK API first, debug
// stores second, the observed cart-API response third. The SDK installs
// `window.next` late in boot, so a page that is still mounting gets a bounded
// wait before it is read as "no SDK here" — an unreadable cart lets the submit
// proceed, and that must be earned, not hit by racing the mount.
async function cartStateBeforeSubmit(page, events, { responseOffset = 0, budget = () => DEFAULT_SETTLE_TIMEOUT_MS } = {}) {
  await waitForSdkReady(page, Math.min(budget(), DEFAULT_SETTLE_TIMEOUT_MS));
  const snapshot = await page.evaluate(sdkCartSnapshotScript()).catch(() => ({ readable: false }));
  const checkoutEvents = { ...events, responses: (events?.responses || []).slice(responseOffset) };
  return assessCartBeforeSubmit(snapshot, cartCreationEvidence(checkoutEvents));
}

// Hosted checkout is platform-owned: reaching it is the terminal step for the
// path in v0 — recorded as manual_review, not a hard fail.
async function hostedRedirectOutcome({ page, events, email, checkoutPage, args, path, ladder, hosted }) {
  ladder.ok("hosted_redirect_observed", `redirected to hosted checkout: ${hosted.redacted_url}`);
  skipRemainingSteps(
    ladder,
    ["coupon_applied", "order_submitted", "upsell_action", "receipt_reached", "receipt_rendered"],
    "hosted checkout flow is platform-owned; typed-card runner stops at the handoff",
  );
  let order;
  try {
    order = await buildOrderEvidence({ page, events, path, email, checkoutPage, args, allowLateWait: false });
  } catch {
    order = {
      path,
      ok: false,
      next_order_id: null,
      ref_id: null,
      qa_email: email ? "[redacted-qa-email]" : null,
      checkout_url: checkoutPage.url,
      final_url: safePageUrl(page),
      verification: { verified: false },
      evidence: {},
    };
  }
  order.ok = false;
  order.outcome = "manual_review";
  order.hosted_checkout_url = hosted.redacted_url;
  order.verification = { ...order.verification, verified: false, hosted_redirect: true };
  order.evidence = { ...order.evidence, steps: ladder.steps, events: sanitizedEvents(events) };
  return { ok: false, manual_review: true, error: null, order, events: sanitizedEvents(events) };
}

function failedTestOrderResult({ path, email, error, events, ladder, page }) {
  const message = error instanceof Error ? error.message : String(error);
  return {
    ok: false,
    error: message,
    ...(error?.code === ORDER_CREATION_BUDGET_EXHAUSTED ? { budget_exhausted: true } : {}),
    // A refusal the runner authored itself (cart entry, empty-cart guard) is
    // named on the result so a verdict reader can match the code rather than
    // the message.
    ...(isCartEntryCode(error?.code) ? { failure_code: error.code } : {}),
    order: {
      path,
      ok: false,
      next_order_id: null,
      ref_id: null,
      qa_email: email ? "[redacted-qa-email]" : null,
      final_url: page ? safePageUrl(page) : null,
      verification: { verified: false, error: message },
      evidence: { steps: ladder.steps, events: sanitizedEvents(events) },
    },
    events: sanitizedEvents(events),
  };
}

// Persisted order lines prove that the platform created the order. They do not
// prove that a buyer can see those lines on the receipt: a populated
// data-next-order-items node can still be hidden by cart-state presentation.
// Capture rendered truth separately and never include buyer/order copy in the
// evidence payload.
const RECEIPT_ORDER_ITEMS_SELECTOR = '[data-next-order-items], [data-next-each="order.lines"]';

async function receiptRenderingEvidence(page) {
  await page.waitForFunction(() => {
    const legacy = Array.from(document.querySelectorAll("[data-next-order-items]"));
    if (legacy.some((container) => container.classList.contains("order-has-items") && container.childElementCount > 0)) {
      return true;
    }
    const sdk05 = Array.from(document.querySelectorAll('[data-next-each="order.lines"]'));
    return sdk05.some((container) => (
      !container.hasAttribute("data-next-empty")
      && Array.from(container.children).some((child) => child.tagName.toLowerCase() !== "template")
    ));
  }, null, { timeout: 3000 }).catch(() => {});

  return page.evaluate((receiptSelector) => {
    const cleanLength = (value) => String(value || "").replace(/\s+/g, " ").trim().length;
    const visible = (element) => {
      if (!(element instanceof Element) || element.hidden) return false;
      if (element.closest('[hidden], [aria-hidden="true"]')) return false;
      const style = getComputedStyle(element);
      if (style.display === "none" || style.visibility === "hidden" || style.visibility === "collapse") return false;
      if (Number.parseFloat(style.opacity || "1") === 0) return false;
      const rect = element.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0 && element.getClientRects().length > 0;
    };
    const containers = Array.from(document.querySelectorAll(receiptSelector));
    const details = containers.map((container, index) => {
      const isEachOrderLines = container.getAttribute("data-next-each") === "order.lines";
      const directChildren = Array.from(container.children)
        .filter((child) => child.tagName.toLowerCase() !== "template");
      // Prefer one marker family at a time so nested aliases cannot inflate a
      // single rendered line into multiple candidates.
      const explicitItemGroups = [
        ["data-order-line-id", Array.from(container.querySelectorAll("[data-order-line-id]"))],
        ["data-next-order-item", Array.from(container.querySelectorAll("[data-next-order-item]"))],
        ["data-next-order-line", Array.from(container.querySelectorAll("[data-next-order-line]"))],
        ["data-next-line-item", Array.from(container.querySelectorAll("[data-next-line-item]"))],
        ["direct-listitem", Array.from(container.querySelectorAll(':scope > [role="listitem"]'))],
      ];
      const template = isEachOrderLines ? Array.from(container.children).find((child) => child.tagName.toLowerCase() === "template") : null;
      const templateWidth = template?.content?.children?.length || 0;
      const completeCopies = templateWidth > 0 && directChildren.length % templateWidth === 0;
      const explicitItemGroup = explicitItemGroups.find(([, items]) => items.length > 0);
      const explicitItems = explicitItemGroup?.[1] || [];
      // OrderItemListEnhancer owns `order-has-items` on 0.4; SDK 0.5's
      // `data-next-each="order.lines"` clones its child <template> once per
      // order line and toggles `data-next-empty` when empty.
      const hasItemsState = isEachOrderLines
        ? (completeCopies && !container.hasAttribute("data-next-empty") && directChildren.length > 0)
        : (container.classList.contains("order-has-items")
          && !container.classList.contains("order-loading")
          && !container.classList.contains("order-error")
          && !container.classList.contains("order-empty"));
      let itemCandidateCount = 0;
      let visibleItemCount = 0;
      let itemDetection = "none";
      if (explicitItems.length && !isEachOrderLines) {
        itemCandidateCount = explicitItems.length;
        visibleItemCount = explicitItems.filter(visible).length;
        itemDetection = explicitItemGroup[0];
      } else if (isEachOrderLines && hasItemsState) {
        for (let start = 0; start < directChildren.length; start += templateWidth) {
          const group = directChildren.slice(start, start + templateWidth);
          itemCandidateCount += 1;
          if (group.some(visible)) visibleItemCount += 1;
        }
        itemDetection = "each-order-lines-template-copies";
      } else if (hasItemsState) {
        itemCandidateCount = directChildren.length;
        visibleItemCount = directChildren.filter(visible).length;
        itemDetection = "order-has-items-direct-children";
      }
      const containerVisible = visible(container);
      const textLength = isEachOrderLines
        ? directChildren.reduce((total, child) => total + cleanLength(child.textContent), 0)
        : cleanLength(container.textContent);
      const visibleTextLength = containerVisible ? cleanLength(container.innerText) : 0;
      const populated = isEachOrderLines
        ? directChildren.length > 0
        : (container.childElementCount > 0 || textLength > 0);
      return {
        index,
        visible: containerVisible,
        child_element_count: isEachOrderLines ? directChildren.length : container.childElementCount,
        item_candidate_count: itemCandidateCount,
        visible_item_count: visibleItemCount,
        item_detection: itemDetection,
        has_items_state: hasItemsState,
        text_length: textLength,
        visible_text_length: visibleTextLength,
        populated,
        buyer_visible_content: containerVisible && visibleItemCount > 0,
      };
    });
    const sum = (field) => details.reduce((total, detail) => total + detail[field], 0);
    return {
      selector: receiptSelector,
      container_count: details.length,
      visible_container_count: details.filter((detail) => detail.visible).length,
      populated_container_count: details.filter((detail) => detail.populated).length,
      visible_populated_container_count: details.filter((detail) => detail.buyer_visible_content).length,
      rendered_item_count: sum("item_candidate_count"),
      visible_rendered_item_count: sum("visible_item_count"),
      max_visible_rendered_item_count: Math.max(0, ...details
        .filter((detail) => detail.visible)
        .map((detail) => detail.visible_item_count)),
      visible_text_length: sum("visible_text_length"),
      containers: details,
    };
  }, RECEIPT_ORDER_ITEMS_SELECTOR).catch((error) => ({
    selector: RECEIPT_ORDER_ITEMS_SELECTOR,
    container_count: 0,
    visible_container_count: 0,
    populated_container_count: 0,
    visible_populated_container_count: 0,
    rendered_item_count: 0,
    visible_rendered_item_count: 0,
    visible_text_length: 0,
    containers: [],
    inspection_error: error instanceof Error ? error.message : String(error),
  }));
}

function assessReceiptRendering(persistedLineCount, evidence = {}) {
  const persisted = Math.max(0, Number.parseInt(persistedLineCount, 10) || 0);
  const containerCount = Math.max(0, Number(evidence.container_count) || 0);
  const visibleContainerCount = Math.max(0, Number(evidence.visible_container_count) || 0);
  const visiblePopulatedCount = Math.max(0, Number(evidence.visible_populated_container_count) || 0);
  // Receipts commonly carry separate desktop/mobile copies. One complete
  // buyer-visible surface must cover the order; partial copies cannot be
  // added together to manufacture coverage.
  const visibleItemCount = Math.max(0, Number(
    evidence.max_visible_rendered_item_count ?? evidence.visible_rendered_item_count,
  ) || 0);
  const common = {
    persisted_line_count: persisted,
    rendered_container_count: containerCount,
    visible_container_count: visibleContainerCount,
    visible_populated_container_count: visiblePopulatedCount,
    visible_rendered_item_count: visibleItemCount,
  };
  if (persisted === 0) {
    return {
      ...common,
      required: false,
      ok: null,
      reason: "order read-back has no persisted lines; buyer-visible receipt-line assertion not applicable",
    };
  }
  if (evidence.inspection_error) {
    return {
      ...common,
      required: true,
      ok: false,
      reason: `receipt DOM inspection failed: ${evidence.inspection_error}`,
    };
  }
  if (containerCount === 0) {
    return {
      ...common,
      required: true,
      ok: false,
      reason: "persisted order has lines but [data-next-order-items] is missing",
    };
  }
  if (visibleContainerCount === 0) {
    return {
      ...common,
      required: true,
      ok: false,
      reason: "persisted order has lines but every [data-next-order-items] container is hidden",
    };
  }
  if (visiblePopulatedCount === 0) {
    return {
      ...common,
      required: true,
      ok: false,
      reason: "persisted order has lines but visible [data-next-order-items] containers have no buyer-visible line items",
    };
  }
  if (visibleItemCount < persisted) {
    return {
      ...common,
      required: true,
      ok: false,
      reason: `persisted order has ${persisted} line(s) but only ${visibleItemCount} buyer-visible receipt line item(s) rendered`,
    };
  }
  return {
    ...common,
    required: true,
    ok: true,
    reason: `${visibleItemCount} buyer-visible rendered item candidate(s) across ${visiblePopulatedCount} populated receipt container(s)`,
  };
}

// `qa run --currency <code>`, validated and upper-cased. qa-node.mjs sets it
// after its own check; a symbol, so no command-line flag can set it, and a
// command that never validates --currency (qa parity) never loads with one.
export const QA_RUN_CURRENCY = Symbol("qa run --currency");

// One order path's currency: added to the path's first runner load only —
// the checkout probe, the entry page when the probe answer was reused, or the
// checkout opened directly. Campaign Cart keeps a URL currency in session
// storage for the rest of the tab's session, so later loads in the tab are
// the plain URL; the receipt reload in recovery is not a path load at all.
function runCurrency(args) {
  const code = args?.[QA_RUN_CURRENCY];
  return typeof code === "string" && /^[A-Z]{3}$/.test(code) ? code : null;
}

function pathCurrencyLoad(args) {
  let pending = runCurrency(args);
  return (url) => {
    if (!pending) return url;
    const entered = withQueryParam(url, "currency", pending);
    pending = null;
    return entered;
  };
}

// With a tracking observer, the load is a runner navigation: before the
// attempt's first page-initiated hop it carries the run's synthetic seeds,
// after the path's currency when this is the load that carries one.
async function gotoAndSettle(page, url, args, tracking = null, currencyLoad = null, budget = null) {
  const entered = currencyLoad ? currencyLoad(url) : url;
  const target = tracking ? tracking.runnerUrl(entered, withQueryParam) : entered;
  await page.goto(target, { waitUntil: "domcontentloaded", timeout: numberArg(args["browser-timeout"], DEFAULT_BROWSER_TIMEOUT_MS) });
  await page.waitForLoadState("networkidle", { timeout: DEFAULT_SETTLE_TIMEOUT_MS }).catch(() => {});
  await waitForSdkDisplayReady(page, budget ? budget() : null);
  await page.waitForTimeout(750);
}

// Returns one note per --cart ref left unapplied beside a --select-package
// selection; the selected_bundle step reports them.
async function selectRequestedCart(page, args, { selectedPackages = [], selectedCards = [] } = {}) {
  const cart = parseCart(args.cart);
  if (!cart.length) return [];
  // A checkout reveal keeps its order bump in an inert panel until the
  // "Add to Cart" reveal is clicked, so a toggle clicked before it does nothing.
  await revealCheckoutForm(page);
  if (selectedPackages.length) return applyCartBesideSelection(page, cart, { selectedPackages, selectedCards });
  // A package a bundle card declares, asked for at an explicit quantity, is
  // chosen by the card whose items carry it at that quantity. The first
  // [data-next-package-id] for that package is usually the one-unit card's
  // inner node, so the plain click below would reset a multi-unit selection.
  // A bare ref names no quantity and clicks that first node, as it always has.
  // The cards are read again for each ref: a click may re-render the selector.
  for (const item of cart) {
    const ref = String(item.packageId);
    const bundleCards = (await renderedPackageCardCandidates(page))
      .filter((candidate) => (candidate.bundle_id || candidate.option_id !== undefined) && Array.isArray(candidate.items));
    if (item.quantityExplicit && bundleCards.some((card) => card.items.some((entry) => entry.package_id === ref))) {
      await selectCartBundleCard(page, bundleCards, item);
      continue;
    }
    const target = page.locator(packageCardClickSelector({ package_id: item.packageId })).first();
    if (await target.count().catch(() => 0)) {
      const perpetual = await scrollControlIntoView(target);
      await clickControl(target, { timeout: 5000, forceFallback: false, perpetual }).catch(() => {});
      continue;
    }
    if (bundleCards.some((card) => card.items.some((entry) => entry.package_id === ref))) {
      await selectCartBundleCard(page, bundleCards, item);
    }
  }
  return [];
}

function cardCarriesPackage(candidate, ref) {
  return String(candidate?.package_id || "") === ref
    || String(candidate?.bundle_id || "") === ref
    || (Array.isArray(candidate?.items) && candidate.items.some((entry) => String(entry?.package_id || "") === ref));
}

// --cart beside --select-package: the card --select-package chose stays
// selected. A --cart ref that card carries is already applied. Any other ref
// is applied through its own control (an order bump toggle, or a card in a
// selector group --select-package did not choose in), never by clicking
// another card in the chosen card's group. A ref only such a click could
// satisfy is left unapplied and named; the order check fails on it unless
// the chosen card sells that package.
async function applyCartBesideSelection(page, cart, { selectedPackages, selectedCards }) {
  const chosenIdentities = new Set(selectedCards.map(packageCardIdentity));
  const strictRefs = selectedPackages.map((item) => String(item.packageId));
  const unapplied = [];
  for (const item of cart) {
    const ref = String(item.packageId);
    const label = `--cart ${ref}:${item.quantity}`;
    const candidates = await renderedPackageCardCandidates(page, { placement: true });
    // Cards chosen on this page, or (when the choice was made on an entry
    // page) the selected cards that carry a --select-package ref.
    const chosen = candidates.filter((candidate) => !candidate.toggle && (
      chosenIdentities.has(packageCardIdentity(candidate))
      || (candidate.selected && strictRefs.some((strictRef) => cardCarriesPackage(candidate, strictRef)))
    ));
    const carrying = chosen.find((candidate) => cardCarriesPackage(candidate, ref));
    if (carrying) {
      const declared = carrying.items?.find((entry) => entry.package_id === ref)?.quantity;
      if (item.quantityExplicit && declared != null && declared !== item.quantity) {
        unapplied.push(`${label} not applied: the card --select-package chose declares ${ref}:${declared}`);
      }
      continue;
    }
    // A card in no recognised selector container may share the chosen card's
    // selection, so it is locked like a card in the chosen card's group.
    const lockedGroups = new Set(chosen.map((candidate) => candidate.group));
    const reachable = candidates.filter((candidate) => (
      cardCarriesPackage(candidate, ref)
      && (candidate.toggle || (candidate.group != null && !lockedGroups.has(candidate.group)))
    ));
    if (!reachable.length) {
      unapplied.push(candidates.some((candidate) => cardCarriesPackage(candidate, ref))
        ? `${label} not applied: only another card in the selector --select-package chose carries it`
        : `${label} not applied: no rendered card or control carries it`);
      continue;
    }
    let target = reachable.find((candidate) => candidate.toggle);
    if (!target) {
      const declaringCards = reachable.filter((candidate) => candidate.items?.some((entry) => entry.package_id === ref));
      try {
        target = declaringCards.length ? resolvePackageCardCandidate(declaringCards, item) : reachable[0];
      } catch (error) {
        unapplied.push(`${label} not applied: ${error.message}`);
        continue;
      }
    }
    if (target.toggle && target.option_id !== undefined && target.selected) continue;
    const control = page.locator(PACKAGE_CARD_QUERY).nth(target.element_index);
    const perpetual = await scrollControlIntoView(control);
    await clickControl(control, { timeout: 5000, forceFallback: false, perpetual }).catch(() => {});
  }
  return unapplied;
}

// Best-effort, like the rest of --cart: a ref no card satisfies leaves the
// selection alone, and reconciliation reports the quantity the order carried.
async function selectCartBundleCard(page, bundleCards, item) {
  const ref = String(item.packageId);
  const { selected_bundle_items: selected = [], active_toggle_package_ids: active = [] } = await checkoutDisplayEvidence(page);
  if (selected.some((card) => card.items?.some((entry) => entry.package_id === ref && entry.quantity === item.quantity))) return;
  let candidate;
  try {
    candidate = resolvePackageCardCandidate(bundleCards, item);
  } catch {
    return;
  }
  if (candidate.standalone_option && active.includes(ref)) return;
  const target = page.locator(packageCardClickSelector(candidate)).first();
  if (await target.count().catch(() => 0)) {
    const perpetual = await scrollControlIntoView(target);
    await clickControl(target, { timeout: 5000, forceFallback: false, perpetual }).catch(() => {});
  }
}

// --- Strict package/bundle card selection (--select-package) ---
// `--cart` is best-effort: a ref that matches no rendered card silently falls
// through to the funnel's default tier, so a multi-tier selector can only ever
// prove the pre-selected card. `--select-package <ref[:qty][,ref...]>` is the
// strict variant: the requested card must exist, be clickable, and an explicit
// quantity must visibly enter the selected state — otherwise the
// selected_bundle step fails instead of driving the wrong tier.
// `cards` collects the card each item selected, for --cart to leave alone.
async function selectRequestedPackages(page, requested, cards = []) {
  if (!requested.length) return null;
  const details = [];
  for (const item of requested) {
    details.push(await selectPackageCard(page, item, cards));
  }
  return details.join("; ");
}

// The pick of a data-next-selection-mode="select" or data-next-defer selector,
// or of an upsell's card, is in the cart only when a button or the page's own
// script puts it there. Without it the order would hold what was picked before,
// and it can push any other pick out. So with such a pick all of them have to
// be there at the same time. `cards` holds one card per requested item. A
// package that several of them sell counts for each. Resolves to false when
// there is no such pick.
async function requirePicksInCart(page, requested, cards, stepEnds) {
  const itemsOf = (card) => {
    if (card.items?.length) return card.items;
    return card.package_id ? [{ package_id: String(card.package_id), quantity: 1 }] : [];
  };
  // A card that serves two items counts once, and waits when one click found it so.
  const key = (card) => packageCardClickSelector(card) + packageCardProofIdentity({ ...card, items: itemsOf(card) });
  const chosen = [...new Map([...cards].sort((a, b) => a.waiting - b.waiting).map((card) => [key(card), card])).values()];
  const waiting = chosen.filter((card) => card.waiting);
  if (!waiting.length) return false;
  const refs = `--select-package ${requested.map((item) => item.packageId).join(",")}`;
  const unnamed = chosen.find((card) => !itemsOf(card).length);
  if (unnamed) throw new Error(`${refs}: ${packageCardClickSelector(unnamed)} names no package, so nothing shows whether its pick is in the cart`);
  const items = chosen.flatMap(itemsOf);
  const deadline = Math.min(Date.now() + DEFAULT_SETTLE_TIMEOUT_MS, stepEnds - 500);
  for (;;) {
    const units = await page.evaluate(sdkCartUnitsScript()).catch(() => null);
    if (cartHoldsItems(units, items)) return true;
    if (Date.now() >= deadline) {
      const held = units && Object.entries(units).map(([id, count]) => `${id}:${count}`).join(", ");
      const missing = chosen.filter((card) => !cartHoldsItems(units, itemsOf(card)));
      const named = missing.length ? missing : chosen;
      const pick = `the pick of ${named.map(packageCardClickSelector).join(" and ")}${named.some((card) => card.waiting) ? ", which a button of its own or the page's script has to put there" : ""}`;
      throw new Error(`${refs}: ${units ? `the cart holds ${held || "nothing"} and not` : "the cart's lines cannot be read to find"} ${pick}`);
    }
    await page.waitForTimeout(250);
  }
}

// The card that a click on this selector reaches now: the first on the page that
// holds a match, which can be another one than the card it was made for.
async function clickedCard(page, selector) {
  const index = await page.locator(PACKAGE_CARD_QUERY).evaluateAll((elements, selector) => {
    const cardOf = (element) => element.closest("[data-next-bundle-card], [data-next-selector-card], [data-next-option]") || element;
    const hit = elements.find((element) => element.matches(selector));
    return elements.findIndex((element) => hit && cardOf(element) === cardOf(hit));
  }, selector).catch(() => -1);
  const cards = await renderedPackageCardCandidates(page, { placement: true }).catch(() => []);
  return cards.find((card) => card.element_index === index);
}

// `takes` limits the search to the cards whose pick an entry page's button
// takes along. `waiting` says that the click may have left the cart as it was.
async function selectPackageCard(page, item, cards = [], takes = null) {
  const offered = async () => (await renderedPackageCardCandidates(page)).filter((card) => !takes || takes(card));
  const waits = (card) => card?.waits || (card?.deferred && !takes?.(card));
  const candidate = resolvePackageCardCandidate(await offered(), item);
  const selector = packageCardClickSelector(candidate);
  const target = page.locator(selector).first();
  const perpetual = await scrollControlIntoView(target);
  // Read on both sides of the click, which can change what comes first.
  const clicked = [await clickedCard(page, selector)];
  await clickControl(target, { timeout: 5000, perpetual });
  clicked.push(await clickedCard(page, selector));
  const state = await packageCardSelectionState(page, selector);
  if (state === "unselected") {
    throw new Error(`--select-package ${item.packageId}: card matched ${selector} but did not enter a selected state after click`);
  }
  if (item.quantityExplicit && state !== "selected") {
    throw new Error(`--select-package ${item.packageId}:${item.quantity}: cannot verify that the quantity-matched card entered its selected state`);
  }
  // Re-read after the click. Dynamic selectors may rewrite bundle contents;
  // the composition at submit time, not the pre-click markup, is the proof.
  const selected = resolvePackageCardCandidate(await offered(), item);
  if (packageCardIdentity(selected) !== packageCardIdentity(candidate)) {
    throw new Error(`--select-package ${item.packageId}: rendered selection changed to a different card after click`);
  }
  if (packageCardProofIdentity(selected) !== packageCardProofIdentity(candidate)) {
    throw new Error(`--select-package ${item.packageId}: rendered card composition changed after click`);
  }
  cards.push({ ...selected, waiting: [candidate, selected, ...clicked].some(waits) });
  const quantity = item.quantity || 1;
  return `${item.packageId}:${quantity} via ${selector}${state === "unknown" ? " (card exposes no selected-state marker; composition verified)" : ""}`;
}

const PACKAGE_CARD_QUERY = "[data-next-bundle-card], [data-next-selector-card], [data-next-package-id], [data-next-bundle-id], [data-next-option]";

function sdkOptionItems({ rawItems, quantity, min, max }) {
  const multiplier = Math.min(Math.max(Math.round(Number(quantity) || 1), Number(min) || 1), Number(max) || 999);
  const items = String(rawItems || "").split(",").flatMap((part) => {
    const match = /^\s*(\d+)\s*(?:x\s*(\d+))?\s*$/i.exec(part);
    if (!match) return [];
    const units = Number(match[2] ?? 1) * multiplier;
    return Number(match[1]) > 0 && Number.isFinite(units) && units > 0 ? [{ package_id: String(Number(match[1])), quantity: units }] : [];
  });
  return items.length ? items : null;
}

// `placement` adds where each card sits: its selector group (an index valid
// for this read only, null for a card in no recognised selector container,
// whose own wrapper says nothing about which cards it swaps with), whether it
// is selected, whether it is an order-bump
// style toggle rather than a selector card, and the index of its element in
// PACKAGE_CARD_QUERY so that one exact element can be clicked.
async function renderedPackageCardCandidates(page, { placement = false } = {}) {
  const candidates = await page.locator(PACKAGE_CARD_QUERY).evaluateAll((elements, withPlacement) => {
    const esc = (value) => (typeof CSS !== "undefined" && typeof CSS.escape === "function"
      ? CSS.escape(String(value))
      : String(value).replace(/["\\]/g, "\\$&"));
    const cards = [];
    const seen = new Set();
    const groups = new Map();
    const groupOf = (card) => {
      const container = card.closest("[data-next-bundle-selector], [data-next-selector-id], [data-next-cart-selector], [data-next-selector]");
      if (!container || container === card) return null;
      if (!groups.has(container)) groups.set(container, groups.size);
      return groups.get(container);
    };
    const isSelected = (card) => (
      card.classList.contains("next-selected")
      || (card.hasAttribute("data-next-selected") && card.getAttribute("data-next-selected") !== "false")
      || card.getAttribute("aria-checked") === "true"
      || card.getAttribute("aria-pressed") === "true"
      || card.querySelector('input[type="radio"], input[type="checkbox"]')?.checked === true
    );
    // Each item data-next-quantity times, within the card's min and max.
    const parseItems = (card) => {
      const value = card.getAttribute("data-next-bundle-items");
      if (!value) return null;
      try {
        const parsed = JSON.parse(value);
        if (!Array.isArray(parsed)) return null;
        const [times, min, max] = ["quantity", "min-quantity", "max-quantity"].map((name) => Number(card.getAttribute(`data-next-${name}`)));
        const units = Math.min(Math.max(Math.round(times || 1), min || 1), max || 999);
        return parsed.map((entry) => ({
          package_id: String(entry?.packageId ?? entry?.package_id ?? ""),
          quantity: Number(entry?.quantity ?? 1) * units,
        })).filter((entry) => entry.package_id && Number.isFinite(entry.quantity) && entry.quantity > 0);
      } catch {
        return null;
      }
    };
    for (const [index, element] of elements.entries()) {
      const holder = element.closest("[data-next-bundle-card], [data-next-selector-card], [data-next-option]");
      const card = holder || element;
      if (seen.has(card)) continue;
      seen.add(card);
      const isOptionCard = card.hasAttribute("data-next-option");
      const bundleNode = card.hasAttribute("data-next-bundle-id")
        ? card
        : card.querySelector("[data-next-bundle-id]");
      const bundleId = bundleNode?.getAttribute("data-next-bundle-id") || null;
      const packageNode = card.hasAttribute("data-next-package-id")
        ? card
        : card.querySelector("[data-next-package-id]");
      const packageId = packageNode?.getAttribute("data-next-package-id") || null;
      let items = isOptionCard && card.getAttribute("data-next-items") ? null : parseItems(card);
      const declaredQuantity = Number(card.getAttribute("data-next-quantity"));
      if (!items && !(isOptionCard && card.getAttribute("data-next-items")) && packageId && Number.isFinite(declaredQuantity) && declaredQuantity > 0) {
        items = [{ package_id: packageId, quantity: declaredQuantity }];
      }
      const candidate = { bundle_id: bundleId, package_id: packageId, items };
      // Names a package without being a card: an add-to-cart button, a price.
      if (!holder) candidate.no_card = true;
      // Its pick stays out of the cart until a button of its own adds it. SDK
      // 0.5 reads no selection mode for its options.
      if (card.closest(`${isOptionCard ? "" : '[data-next-selection-mode="select"], '}[data-next-upsell-context], [data-next-upsell]`)) candidate.waits = true;
      let standaloneOption = false;
      if (isOptionCard) {
        const optionId = card.getAttribute("data-next-option") || "";
        const rawItems = card.getAttribute("data-next-items") || "";
        const selectorParent = card.closest("[data-next-selector]");
        const inSelector = Boolean(selectorParent && selectorParent !== card);
        const upsellParent = card.closest("[data-next-upsell]");
        const inUpsell = Boolean(upsellParent && upsellParent !== card);
        standaloneOption = !inSelector && !inUpsell;
        candidate.option_id = optionId;
        if (inSelector) {
          candidate.selector_id = selectorParent.getAttribute("data-next-selector") || "default";
          candidate.deferred = selectorParent.hasAttribute("data-next-defer");
        }
        if (standaloneOption) candidate.standalone_option = true;
        if (!items && rawItems) candidate.option = {
          rawItems,
          quantity: inSelector ? declaredQuantity : 1,
          min: inSelector ? card.getAttribute("data-next-min-quantity") : null,
          max: inSelector ? card.getAttribute("data-next-max-quantity") : null,
        };
        if (inSelector || (!bundleId && !packageId)) {
          const optionAttr = `[data-next-option="${esc(optionId)}"]`;
          const itemsAttr = rawItems ? `[data-next-items="${esc(rawItems)}"]` : "";
          let quantityAttr = "";
          if (!optionId && inSelector) {
            quantityAttr = ["quantity", "min-quantity", "max-quantity"].map((name) => (card.hasAttribute(`data-next-${name}`)
              ? `[data-next-${name}="${esc(card.getAttribute(`data-next-${name}`))}"]`
              : `:not([data-next-${name}])`)).join("");
          }
          const optionSelector = optionId || rawItems ? `${optionAttr}${itemsAttr}${quantityAttr}` : null;
          if (optionSelector) {
            if (inSelector) {
              const selectorId = selectorParent.getAttribute("data-next-selector") || "";
              candidate.click_selector = `[data-next-selector="${esc(selectorId)}"] ${optionSelector}`;
            } else {
              candidate.click_selector = optionSelector;
            }
          }
        }
      }
      if (withPlacement) {
        const legacyToggleParent = element.closest("[data-next-package-toggle], [data-next-toggle-card], [data-next-bump]");
        const isLegacyToggle = Boolean(!isOptionCard && legacyToggleParent && (legacyToggleParent !== element || element.hasAttribute("data-next-package-toggle") || element.hasAttribute("data-next-toggle-card") || element.hasAttribute("data-next-bump")));
        Object.assign(candidate, {
          group: standaloneOption ? null : groupOf(card),
          selected: isSelected(card) || (standaloneOption && card.hasAttribute("data-next-in-cart") && card.getAttribute("data-next-in-cart") !== "false"),
          toggle: Boolean(isLegacyToggle || standaloneOption),
          element_index: index,
        });
      }
      cards.push(candidate);
    }
    return cards;
  }, placement).catch(() => []);
  return candidates.map(({ option, ...candidate }) => option ? { ...candidate, items: sdkOptionItems(option) } : candidate);
}

function packageCardIdentity(candidate) {
  if (candidate?.bundle_id) return `bundle:${candidate.bundle_id}`;
  if (candidate?.option_id !== undefined) return `option:${candidate.click_selector || candidate.option_id}`;
  return `package:${candidate?.package_id || ""}`;
}

function packageCardProofIdentity(candidate) {
  const items = Array.isArray(candidate?.items)
    ? candidate.items.map((item) => ({
        package_id: String(item?.package_id || ""),
        quantity: Number(item?.quantity),
      })).sort((left, right) => (
        left.package_id.localeCompare(right.package_id)
        || left.quantity - right.quantity
      ))
    : null;
  return JSON.stringify({ identity: packageCardIdentity(candidate), items });
}

function packageCardClickSelector(candidate) {
  if (candidate?.click_selector) return candidate.click_selector;
  if (candidate?.bundle_id) return `[data-next-bundle-id="${escapeCss(String(candidate.bundle_id))}"]`;
  const packageId = String(candidate?.package_id || "");
  if (!packageId) throw new Error("rendered package card has no package or bundle identity");
  const escaped = escapeCss(packageId);
  return `[data-next-selector-card][data-next-package-id="${escaped}"], [data-next-package-id="${escaped}"]`;
}

function resolvePackageCardCandidate(candidates, item) {
  const ref = String(item?.packageId || "");
  const quantity = Number(item?.quantity || 1);
  const identityMatches = (candidates || []).filter((candidate) => (
    String(candidate?.bundle_id || "") === ref
    || String(candidate?.package_id || "") === ref
    || (ref && String(candidate?.option_id || "") === ref)
  ));
  // A bundle card's package identity is also the package its
  // data-next-bundle-items declares, whether or not an inner node repeats it.
  const matchingRef = (candidates || []).filter((candidate) => (
    identityMatches.includes(candidate)
    || (Array.isArray(candidate?.items) && candidate.items.some((entry) => String(entry?.package_id || "") === ref))
  ));
  if (!matchingRef.length) {
    throw new Error(`--select-package ${ref}: no rendered card exposes that package or bundle identity`);
  }

  const packageRequest = matchingRef.some((candidate) =>
    candidate.package_id === ref || candidate.items?.some((entry) => entry.package_id === ref));
  const exactBundle = matchingRef.filter((candidate) => (
    String(candidate?.bundle_id || "") === ref
    || (!packageRequest && ref && String(candidate?.option_id || "") === ref)
  ));
  if (exactBundle.length === 1) return exactBundle[0];
  if (exactBundle.length > 1) {
    throw new Error(`--select-package ${ref}: rendered bundle identity is ambiguous across ${exactBundle.length} cards`);
  }

  // A card matches when one of its declared items is the package at that
  // quantity, however many items it declares. A card declaring that item
  // alone is preferred over one declaring it among others (a 2x tier over a
  // 2x-plus-accessory kit); the kit stays reachable by its bundle id.
  const declaringItem = matchingRef.filter((candidate) => (
    Array.isArray(candidate?.items)
    && candidate.items.some((entry) => String(entry?.package_id || "") === ref && Number(entry?.quantity) === quantity)
  ));
  const declaringOnlyItem = declaringItem.filter((candidate) => candidate.items.length === 1);
  const exactComposition = declaringOnlyItem.length ? declaringOnlyItem : declaringItem;
  if (exactComposition.length === 1) return exactComposition[0];
  if (exactComposition.length > 1) {
    throw new Error(`--select-package ${ref}:${quantity}: rendered package composition is ambiguous across ${exactComposition.length} cards`);
  }
  const unknownComposition = identityMatches.filter((candidate) => !Array.isArray(candidate?.items));
  if (quantity === 1 && identityMatches.length === 1 && unknownComposition.length === 1) return unknownComposition[0];
  throw new Error(`--select-package ${ref}:${quantity}: no rendered card has exactly package ${ref} at quantity ${quantity}`);
}

// Bounded retry instead of a single fixed wait: SPA selectors can propagate
// the selected-state marker asynchronously, so "unselected" is only final
// after the polling budget is spent. "unknown" (no marker contract exposed)
// and "selected" return immediately.
async function packageCardSelectionState(page, selector, { attempts = 4, intervalMs = 500 } = {}) {
  let state = "unknown";
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    await page.waitForTimeout(intervalMs);
    state = await page.locator(selector).first().evaluate((element) => {
      const card = element.closest("[data-next-selector-card], [data-next-bundle-card], [data-next-option]") || element;
      const isSelected = (node) => (
        (node.hasAttribute("data-next-selected") && node.getAttribute("data-next-selected") !== "false")
        || node.getAttribute("aria-pressed") === "true"
        || node.classList.contains("next-selected")
      );
      if (isSelected(card) || Array.from(card.querySelectorAll("*")).some(isSelected)) return "selected";
      const group = card.closest("[data-next-bundle-selector], [data-next-selector-id], [data-next-cart-selector], [data-next-selector]");
      if (group) {
        return group.querySelector('[data-next-selected]:not([data-next-selected="false"]), [aria-pressed="true"], .next-selected') ? "unselected" : "unknown";
      }
      // No known selector-group container: only same-kind sibling cards can
      // prove a selected-state contract exists. An arbitrary ancestor's
      // markers (a payment-method selector, another widget) must not turn an
      // honest "unknown" into a false "unselected".
      const siblingCards = Array.from(card.parentElement?.children || [])
        .filter((node) => node !== card && node.matches("[data-next-selector-card], [data-next-bundle-card], [data-next-package-id], [data-next-bundle-id], [data-next-option]"));
      const siblingMarker = siblingCards.some((node) => (
        (node.hasAttribute("data-next-selected") && node.getAttribute("data-next-selected") !== "false")
        || node.getAttribute("aria-pressed") === "true"
        || node.classList.contains("next-selected")
        || node.querySelector('[data-next-selected]:not([data-next-selected="false"]), [aria-pressed="true"], .next-selected')
      ));
      return siblingMarker ? "unselected" : "unknown";
    }).catch(() => "unknown");
    if (state !== "unselected") return state;
  }
  return state;
}

// --- Coupon application (--apply-coupon) ---
// The step drives the rendered promo/coupon surface like a shopper: reveal a
// collapsed disclosure if needed, type the code, click apply (or press Enter).
// It deliberately does NOT pass/fail on live DOM state — the authoritative
// proof is the persisted order carrying the voucher (assessCouponApplication),
// evaluated after the order read-back.
// The SDK declares two coupon activations: the checkout field
// `data-next-checkout-field="coupon"` and the coupon enhancer's
// `data-next-coupon="input"` / `data-next-coupon="apply"` pair (what the
// starter families render). The remaining input selectors are the
// hand-rolled shapes a shopper can still type into; no other `data-next-*`
// spelling is a coupon control the SDK wires.
const COUPON_INPUT_SELECTORS = Object.freeze([
  '[data-next-checkout-field="coupon"]',
  // SDK 0.5: the coupon input of a form[data-next-action="applyCoupon"].
  'form[data-next-action="applyCoupon"] [data-next-field="code"]',
  '[os-checkout-field="coupon"]',
  'input[data-next-coupon="input"]',
  'input[name*="coupon" i]',
  'input[name*="voucher" i]',
  'input[name*="promo" i]',
  'input[placeholder*="coupon" i]',
  'input[placeholder*="promo" i]',
  'input[placeholder*="discount" i]',
]);

async function applyRequestedCoupon(page, code) {
  let input = await firstUsableCouponInput(page);
  if (!input) {
    // A collapsed "Have a coupon?" disclosure is common; reveal and retry
    // once. Scoped to form containers so page chrome that merely mentions
    // promos/vouchers (nav links, marketing copy) is never clicked.
    await clickVisibleControlByText(page, /coupon|promo|discount code|voucher/i, { within: "form" }).catch(() => {});
    await page.waitForTimeout(750);
    input = await firstUsableCouponInput(page);
  }
  if (!input) {
    // Some funnels have no shopper-typable coupon surface at all — the code is
    // applied by page JS (e.g. an exit-intent overlay calling
    // window.next.applyCoupon("CODE")). Fall back to the SDK's own coupon API:
    // the persisted-order voucher read-back stays the proof, but the
    // shopper-facing trigger (exit-intent click, etc.) is NOT exercised, so the
    // step detail records the mechanism for the verdict reader.
    const sdkApplied = await applyCouponViaSdkApi(page, code);
    if (sdkApplied.available) {
      await page.waitForLoadState("networkidle", { timeout: DEFAULT_SETTLE_TIMEOUT_MS }).catch(() => {});
      await page.waitForTimeout(1000);
      const returned = sdkApplied.result_summary != null ? `; SDK returned ${sdkApplied.result_summary}` : "";
      return `no rendered coupon input; applied ${code} via SDK window.next.applyCoupon API (shopper-facing trigger not exercised)${returned}; proof deferred to persisted-order voucher read-back`;
    }
    throw new Error(`--apply-coupon ${code}: no coupon/promo input found on the checkout page (looked for ${COUPON_INPUT_SELECTORS.join(", ")}) and the SDK applyCoupon API is unavailable`);
  }
  await input.locator.click({ timeout: 5000 }).catch(() => {});
  await input.locator.fill("").catch(() => {});
  await input.locator.pressSequentially(code, { delay: 20 });
  const applied = await clickCouponApplyControl(page, input.locator);
  await page.waitForLoadState("networkidle", { timeout: DEFAULT_SETTLE_TIMEOUT_MS }).catch(() => {});
  await page.waitForTimeout(1000);
  return `typed ${code} into ${input.selector}, ${applied}; proof deferred to persisted-order voucher read-back`;
}

async function applyCouponViaSdkApi(page, code) {
  return page.evaluate(async (couponCode) => {
    const apply = window.next?.applyCoupon;
    if (typeof apply !== "function") return { available: false };
    const result = await apply.call(window.next, couponCode);
    // Surface the SDK's own verdict in the step detail — a resolved-but-falsy
    // or { ok: false } result means the pathway silently no-oped even though
    // nothing threw, and the read-back would otherwise be the only clue.
    let summary;
    try {
      summary = result === undefined ? "undefined" : JSON.stringify(result);
    } catch {
      summary = String(result);
    }
    return { available: true, result_summary: String(summary).slice(0, 200) };
  }, code).catch((error) => {
    throw new Error(`--apply-coupon ${code}: SDK applyCoupon API call failed: ${error instanceof Error ? error.message : String(error)}`);
  });
}

async function firstUsableCouponInput(page) {
  for (const selector of COUPON_INPUT_SELECTORS) {
    const locator = page.locator(selector).first();
    if (!await locator.count().catch(() => 0)) continue;
    if (await locator.isVisible().catch(() => false)) return { selector, locator };
  }
  return null;
}

// The SDK's own apply control for its coupon enhancer, and nothing else: a
// button spelled any other way is not wired by the SDK, so it is found (if at
// all) by its visible text like any hand-rolled control.
const COUPON_APPLY_CONTROL_SELECTOR = '[data-next-coupon="apply"]';
const COUPON_APPLY_TEXT = /^\s*apply\s*(?:code|coupon|discount)?\s*$/i;

// The explicit branch is taken only when the SDK control is visible and the
// click lands; a hidden or unclickable control (a collapsed disclosure, an
// overlay) falls through to the same fallbacks a page without one gets,
// rather than reporting a click that never applied the code.
async function clickCouponApplyControl(page, input) {
  const explicit = page.locator(COUPON_APPLY_CONTROL_SELECTOR).first();
  if (await explicit.count().catch(() => 0) && await explicit.isVisible().catch(() => false)) {
    const clicked = await explicit.click({ timeout: 5000 }).then(() => true, () => false);
    if (clicked) return "clicked explicit apply control";
  }
  const clicked = await clickVisibleControlByText(page, COUPON_APPLY_TEXT, { within: "form" }).catch(() => false);
  if (clicked) return "clicked visible apply control";
  await input.press("Enter").catch(() => {});
  return "pressed Enter in the coupon input";
}

function extractOrderVouchers(order) {
  const buckets = [order?.vouchers, order?.voucher_discounts, order?.discounts];
  const entries = [];
  for (const bucket of buckets) {
    if (!Array.isArray(bucket)) continue;
    for (const entry of bucket) {
      if (!entry || typeof entry !== "object") continue;
      const code = stringArg(entry.code) || stringArg(entry.voucher_code) || stringArg(entry?.voucher?.code) || null;
      const name = stringArg(entry.name) || stringArg(entry?.voucher?.name) || null;
      // Identity-less entries (bare amount rows) can neither prove nor
      // disprove a specific code; keeping them would only inflate
      // vouchers.length and suppress the discount_total fallback.
      if (!code && !name) continue;
      entries.push({ code, name, amount: entry.amount ?? entry.discount ?? null });
    }
  }
  return entries;
}

// total_discount_incl_tax deliberately last: it is tax-inflated relative to
// the coupon's face value, so it only speaks when no tax-neutral key exists.
function orderDiscountTotal(order) {
  for (const value of [order?.total_discounts, order?.discount_total, order?.total_discount_incl_tax]) {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

function assessCouponApplication(code, { vouchers = [], totalDiscount = null, lines = [], events = null } = {}) {
  const requested = normalizeLabel(code);
  const matched = vouchers.filter((voucher) => [voucher.code, voucher.name].some((value) => value && normalizeLabel(value) === requested));
  if (matched.length) {
    return { requested_code: code, ok: true, basis: "persisted_voucher_code", matched, reason: `voucher ${code} present in persisted order` };
  }
  if (vouchers.length) {
    return {
      requested_code: code,
      ok: false,
      basis: "missing",
      matched: [],
      reason: `persisted order voucher(s) (${vouchers.map((voucher) => voucher.code || voucher.name).join(", ")}) do not include ${code}`,
    };
  }
  const discount = Number(totalDiscount);
  if (Number.isFinite(discount) && discount > 0) {
    return {
      requested_code: code,
      ok: true,
      basis: "discount_total",
      weak_evidence: true,
      matched: [],
      reason: `persisted order exposes no voucher entries but carries a ${discount} discount total; treated as applied (weak evidence — the discount is not provably tied to the requested code)`,
    };
  }
  // Some platforms net the voucher into the line prices and itemize nothing:
  // no voucher collection under any key, discounts [], total_discounts "0.00",
  // and price_incl_tax already reduced. There the only persisted discount
  // signal is the delta between the charged line prices and the campaign
  // package list prices (which the run already captured from the campaign API
  // responses). Applied → charged < list; rejected → charged == list.
  const delta = linePriceDeltaEvidence(lines, events);
  if (delta) {
    if (delta.charged_total < delta.list_total - 0.009) {
      return {
        requested_code: code,
        ok: true,
        basis: "line_price_delta",
        weak_evidence: true,
        matched: [],
        evidence: delta,
        reason: `persisted order itemizes no vouchers, but charged line total ${delta.charged_total} is below the campaign package list total ${delta.list_total} (delta ${delta.delta}); treated as applied (weak evidence — the discount is not provably tied to the requested code)`,
      };
    }
    return {
      requested_code: code,
      ok: false,
      basis: "line_price_delta",
      matched: [],
      evidence: delta,
      reason: `persisted order itemizes no vouchers and charged line total ${delta.charged_total} equals the campaign package list total ${delta.list_total}; no discount evidence`,
    };
  }
  return {
    requested_code: code,
    ok: false,
    basis: "missing",
    matched: [],
    reason: "persisted order shows no voucher entries, no positive discount total, and campaign package list prices could not be resolved for a price-delta check",
  };
}

function linePriceDeltaEvidence(lines, events) {
  if (!events || !Array.isArray(lines) || !lines.length) return null;
  let listTotal = 0;
  let chargedTotal = 0;
  let unmatchedLineCount = 0;
  const matchedLines = [];
  for (const line of lines) {
    const pkg = campaignPackageMetaForLine(events, line);
    const listPrice = packageListTotal(pkg);
    const declaredPrice = Number(line.price_incl_tax ?? line.price);
    if (!pkg || !Number.isFinite(listPrice) || !Number.isFinite(declaredPrice)) {
      // Bonus/gift/trial lines with no campaign-package equivalent must not
      // defeat the delta for the lines that DO resolve.
      unmatchedLineCount += 1;
      continue;
    }
    // Persisted line-price semantics vary by platform shape: 29next stores the
    // line TOTAL in price_incl_tax, other shapes store a per-unit price. Read
    // it both ways and take the LARGEST reading that does not exceed the list
    // total — the conservative (smallest) claimed discount. A per-unit full
    // price (unit × qty == list) then correctly reads as undiscounted instead
    // of as a fake (qty−1)× discount.
    const quantity = Number(line.quantity || 1) || 1;
    const readings = [declaredPrice, round2(declaredPrice * quantity)];
    const notOverList = readings.filter((value) => value <= listPrice + 0.009);
    const chargedPrice = notOverList.length ? Math.max(...notOverList) : Math.min(...readings);
    listTotal += listPrice;
    chargedTotal += chargedPrice;
    matchedLines.push({ title: line.title, quantity: line.quantity, package_ref_id: pkg.ref_id ?? null, list_price: round2(listPrice), charged_price: round2(chargedPrice) });
  }
  if (!matchedLines.length) return null;
  return {
    list_total: round2(listTotal),
    charged_total: round2(chargedTotal),
    delta: round2(listTotal - chargedTotal),
    lines: matchedLines,
    ...(unmatchedLineCount ? { unmatched_line_count: unmatchedLineCount } : {}),
  };
}

function campaignPackageMetaForLine(events, line, options = {}) {
  return campaignPackageResolutionForLine(events, line, options)?.pkg || null;
}

function campaignPackageResolutionForLine(events, line, { selected_packages = [], preferred_refs = [] } = {}) {
  const selected = new Map((selected_packages || []).map((item) => [String(item.packageId), Number(item.quantity || 1)]));
  const preferred = new Set((preferred_refs || []).map(String));
  let packages = null;
  for (let index = events.responses.length - 1; index >= 0; index -= 1) {
    const candidate = events.responses[index]?.body?.packages;
    if (!Array.isArray(candidate)) continue;
    packages = candidate;
    break;
  }
  if (!packages) return null;

  const matches = packages.map((pkg) => {
    const ref = String(pkg?.ref_id ?? pkg?.package_id ?? pkg?.id ?? "");
    const purchaseMultiplier = selected.get(ref) || 1;
    return packageMatchesLine(pkg, line, { purchaseMultiplier })
      ? { pkg, ref, purchaseMultiplier }
      : null;
  }).filter(Boolean);
  const requestedMatches = matches.filter((entry) => selected.has(entry.ref));
  const preferredMatches = matches.filter((entry) => preferred.has(entry.ref));
  const resolved = requestedMatches.length ? requestedMatches : preferredMatches.length ? preferredMatches : matches;
  // The newest packages response is authoritative. Ambiguity must not fall
  // back to an older response with fewer candidates and manufacture a match.
  return resolved.length === 1 ? resolved[0] : null;
}

// A campaign typically carries several packages for the same product at
// different quantities (1x/3x/6x tiers), so a SKU/product match alone is
// ambiguous — the package quantity must match the persisted line quantity too.
function packageMatchesLine(pkg, line, { purchaseMultiplier = 1 } = {}) {
  const unitQuantity = Number(pkg?.qty ?? pkg?.quantity);
  const multiplier = Number(purchaseMultiplier);
  if (!Number.isFinite(unitQuantity) || !Number.isFinite(multiplier) || unitQuantity * multiplier !== Number(line?.quantity || 0)) return false;
  if (pkg?.product_sku && line?.sku) return normalizeLabel(pkg.product_sku) === normalizeLabel(line.sku);
  if (pkg?.product_variant_id != null && line?.variant_id != null) return Number(pkg.product_variant_id) === Number(line.variant_id);
  if (pkg?.product_id != null && line?.product_id != null) return Number(pkg.product_id) === Number(line.product_id);
  return false;
}

function packageListTotal(pkg) {
  const total = Number(pkg?.price_total);
  if (Number.isFinite(total) && total > 0) return total;
  const unit = Number(pkg?.price);
  const qty = Number(pkg?.qty ?? pkg?.quantity ?? 1);
  if (!Number.isFinite(unit)) return NaN;
  return unit * (Number.isFinite(qty) && qty > 0 ? qty : 1);
}

function round2(value) {
  return Math.round(value * 100) / 100;
}

async function advanceToCheckoutForm(page) {
  if (await hasVisibleCheckoutFields(page)) return;
  const explicit = page.locator(CART_ENTRY_CONTROL_SELECTOR).first();
  if (await explicit.count().catch(() => 0)) {
    await explicit.click({ timeout: 8000 }).catch(() => {});
  } else {
    await clickVisibleControlByText(page, /add to cart|checkout|continue|buy now/i);
  }
  await page.waitForTimeout(1500);
  if (!await hasVisibleCheckoutFields(page)) throw new Error("Checkout form did not become visible after cart selection.");
}

async function hasVisibleCheckoutFields(page) {
  return page.locator([...checkoutFieldSelectors("email"), ...checkoutFieldSelectors("cc-number"), "#spreedly-number"].map((selector) => `${selector}:visible`).join(", "))
    .count()
    .then((count) => count > 0)
    .catch(() => false);
}

async function fillCheckoutFields(page, args, email, options = {}) {
  const trace = options.trace || null;
  const actionTimeoutMs = options.actionTimeoutMs;
  await revealCheckoutForm(page, { actionTimeoutMs });
  // Field order, progressive-disclosure calls and optional/onlyVisible flags
  // below are unchanged; only the per-field recording wrapper is new.
  const track = (field, action, fn, opts = {}) => (trace ? trace.inspect(field, action, fn, opts) : fn());
  // presentOnly (a multi-step checkout page): every field optional and
  // visible-only, because each page of the path renders only its own.
  const present = options.presentOnly === true ? { optional: true, onlyVisible: true } : {};
  const fill = (field, value, opts = {}) =>
    track(field, "fill", () => fillByField(page, field, value, { ...opts, ...present, actionTimeoutMs }), { ...opts, ...present });
  const select = (field, value, opts = {}) =>
    track(field, "select", () => selectByField(page, field, value, { ...opts, ...present, actionTimeoutMs }), { ...opts, ...present });
  const address = {
    firstName: stringArg(args["test-first-name"]) || "QA",
    lastName: stringArg(args["test-last-name"]) || "Playwright",
    email,
    phone: args["test-phone"] === true ? "" : stringArg(args["test-phone"]) || "",
    country: stringArg(args["test-country"]) || "US",
    address1: stringArg(args["test-address1"]) || "1600 Amphitheatre Pkwy",
    city: stringArg(args["test-city"]) || "Mountain View",
    province: stringArg(args["test-province"]) || "CA",
    postal: stringArg(args["test-postal"]) || "94043",
  };

  await fill("fname", address.firstName);
  await fill("lname", address.lastName);
  await fill("email", address.email);
  await fill("phone", address.phone, { optional: true });
  await select("country", address.country);
  await fill("address1", address.address1);
  await settleAddressAutocomplete(page);
  await revealProgressiveLocationFields(page, address.address1);
  await fill("city", address.city);
  if (await provinceShownForCountry(page, address.country)) await select("province", address.province);
  else await track("province", "select", async () => false, { optional: true });
  await fill("postal", address.postal);
  await closeAddressAutocomplete(page);

  const sameAsShipping = page.locator('#use_shipping_address, [data-next-field="billing_same_as_shipping"]').first();
  if (await sameAsShipping.count().catch(() => 0)) {
    // Best-effort with a short timeout: funnels that collapse the billing
    // section leave this checkbox hidden (already checked), and a default
    // 30s wait on it would eat most of the step budget for nothing.
    await sameAsShipping.check({ timeout: 3000 }).catch(() => {});
  }

  // Canonical billing fields share one collapsed section. Probe that section
  // once so a checked "same as shipping" toggle cannot turn eight optional
  // fields into eight separate Playwright actionability waits.
  const billingCollapsed = await billingFieldsCollapsed(page);
  const fillBilling = (field, value) => (billingCollapsed
    ? track(field, "fill", async () => false, { optional: true })
    : fill(field, value, { optional: true, onlyVisible: true }));
  const selectBilling = (field, value) => (billingCollapsed
    ? track(field, "select", async () => false, { optional: true })
    : select(field, value, { optional: true, onlyVisible: true }));

  await fillBilling("billing-fname", address.firstName);
  await fillBilling("billing-lname", address.lastName);
  await fillBilling("billing-phone", address.phone);
  await selectBilling("billing-country", address.country);
  await fillBilling("billing-address1", address.address1);
  await fillBilling("billing-city", address.city);
  await selectBilling("billing-province", address.province);
  await fillBilling("billing-postal", address.postal);
}

async function revealCheckoutForm(page, options = {}) {
  const activeForm = page.locator('.checkout-form--reveal:not(.is-revealed)').first();
  if (!await activeForm.count().catch(() => 0)) return false;

  const trigger = activeForm.locator('[data-checkout-reveal-trigger]').first();
  if (!await trigger.count().catch(() => 0)) {
    throw new Error("Checkout reveal is active, but its reveal CTA is missing.");
  }

  const timeout = Number.isFinite(options.actionTimeoutMs) && options.actionTimeoutMs > 0
    ? Math.min(options.actionTimeoutMs, 8000)
    : 8000;
  if (!await trigger.isVisible().catch(() => false)) {
    throw new Error("Checkout reveal is active, but its reveal CTA is not visible.");
  }
  await trigger.click({ timeout }).catch((error) => {
    throw new Error(`Could not open checkout reveal: ${error?.message || error}`);
  });

  const panel = page.locator('.checkout-form--reveal.is-revealed [data-checkout-reveal-panel]').first();
  await panel.waitFor({ state: "visible", timeout }).catch((error) => {
    throw new Error(`Checkout reveal CTA was clicked, but the customer form did not reveal: ${error?.message || error}`);
  });
  return true;
}

async function fillPaymentFields(page, args, { readyTimeoutMs = CARD_READY_TIMEOUT_MS } = {}) {
  await clickCreditPaymentMethod(page);
  await fillCardExpiry(page, stringArg(args["test-exp-month"]) || DEFAULT_TEST_EXP_MONTH, stringArg(args["test-exp-year"]) || DEFAULT_TEST_EXP_YEAR);

  const card = normalizeCard(stringArg(args["test-card"]) || DEFAULT_TEST_CARD);
  const cvv = stringArg(args["test-cvv"]) || DEFAULT_TEST_CVV;
  const frames = await cardFrames(page);
  const readyWaitMs = await waitForCardFieldsReady(page, readyTimeoutMs);
  const numberInput = page.frameLocator(CARD_NUMBER_FRAME).locator("input").first();
  const cvvInput = page.frameLocator(CARD_CVV_FRAME).locator("input").first();
  const typed = async (input) => normalizeCard(await input.inputValue());
  let attempts = 0;
  let held = null;
  while (attempts < CARD_TYPE_ATTEMPTS) {
    attempts++;
    if (attempts > 1) {
      await numberInput.fill("");
      await cvvInput.fill("");
    }
    await numberInput.click();
    await numberInput.pressSequentially(card, { delay: 20 });
    await cvvInput.click();
    await cvvInput.pressSequentially(cvv, { delay: 20 });
    await page.locator("body").click({ position: { x: 20, y: 20 } }).catch(() => {});
    await page.waitForTimeout(500);
    held = { number: await typed(numberInput), cvv: await typed(cvvInput) };
    if (held.number === card && held.cvv === normalizeCard(cvv)) {
      return { evidence: { ...frames, ready_wait_ms: readyWaitMs, attempts } };
    }
  }
  throw new Error(`card fields did not keep the typed card after ${attempts} attempts: number field holds ${held.number.length} digit(s) ending ${held.number.slice(-4) || "(empty)"} (typed ${card.length} ending ${card.slice(-4)}), CVV field holds ${held.cvv.length} digit(s)`);
}

// Typing into the card fields before the SDK reports them ready can lose
// keystrokes: on SDK 0.4.41 the Spreedly-hosted number input exists before
// its script has loaded, and digits typed in that window are dropped (seen
// as a number missing its leading digits, which the SDK then refuses without
// tokenizing, so the order never posts). The checkout form carries
// next-loading-spreedly from before the card iframes mount until the fields
// are ready, in 0.4.38 through 0.4.41, so wait for it to clear. A page whose
// SDK never set it is ready at once. The SDK also clears it when the card
// script fails to load, so a class still set after the wait means the card
// script never answered; the step refuses by name rather than type into
// fields that may drop the number. `timeoutMs` is CARD_READY_TIMEOUT_MS in
// every production run; only an in-process test passes a shorter wait.
async function waitForCardFieldsReady(page, timeoutMs = CARD_READY_TIMEOUT_MS) {
  const started = Date.now();
  await page.waitForFunction(() => !document.querySelector(".next-loading-spreedly"), null, { timeout: timeoutMs }).catch((error) => {
    if (error?.name !== "TimeoutError") throw error;
    throw new Error(`card fields did not report ready within ${timeoutMs / 1000}s: the checkout form still carries next-loading-spreedly, so the card script never finished loading`);
  });
  return Date.now() - started;
}

// The card iframes the step is about to type into, once the SDK has mounted
// them. Exactly one of each, of one generation, or the step fails by name.
async function cardFrames(page) {
  await page.locator(CARD_NUMBER_FRAME).first().waitFor({ state: "attached" });
  await page.locator(CARD_CVV_FRAME).first().waitFor({ state: "attached" });
  const ids = async (selector) => page.locator(selector).evaluateAll((nodes) => nodes.map((node) => node.id));
  const number = await ids(CARD_NUMBER_FRAME);
  const cvv = await ids(CARD_CVV_FRAME);
  const all = [...number, ...cvv];
  const generation = all.every((id) => id.startsWith("spreedly-hosted-"))
    ? "spreedly-hosted"
    : all.every((id) => /^spreedly-(number|cvv)-frame/.test(id)) ? "spreedly-iframe-v1" : "mixed";
  if (number.length !== 1 || cvv.length !== 1 || generation === "mixed") {
    throw new Error(`expected one card number iframe and one CVV iframe of one generation; found number=[${number.join(", ")}] cvv=[${cvv.join(", ")}]`);
  }
  return { generation, number_frame_id: number[0], cvv_frame_id: cvv[0] };
}

async function clickCreditPaymentMethod(page) {
  const candidates = [
    "#combo_mode_credit",
    '[data-next-payment-method="credit"]',
    '[data-next-payment-method="card"]',
    'input[name="payment_method"][value="credit"]',
    'input[name="payment_method"][value="card"]',
    // SDK 0.5: the card radio of data-next-payment.
    '[data-next-field="payment_method"][value="card_token"]',
  ];
  for (const selector of candidates) {
    const target = page.locator(selector).first();
    if (await target.count().catch(() => 0)) {
      await target.click({ force: true }).catch(() => {});
      return;
    }
  }
}

// A checkout form in SDK 0.5 markup.
const SDK_05_CHECKOUT_FORM_SELECTOR = "form[data-next-checkout]:is([data-next-go], :has([data-next-field]))";

// A typed submit button, but not a wallet's, not the SDK's discount-code block's
// and not one in another form of a page that names its checkout form: a coupon's
// or a newsletter's button submits its own form.
const TYPED_SUBMIT_SELECTOR = `button[type="submit"]${NOT_WALLET}${NOT_COUPON}:not(:root:has(form[data-next-checkout]) form:not([data-next-checkout]) *)`;

// The button that pays. A page that marks or types it keeps that choice. The
// SDK 0.5 guide writes a plain <button> in the checkout form, which a browser
// submits the form with, so in such a form with neither it is that one, when it
// is the only one it can be, and the step's detail names it. Anything else is
// refused by name.
async function findPayButton(page) {
  await closeAddressAutocomplete(page);
  const marked = page.locator(`button.submit-button[os-checkout-payment="combo"], button[os-checkout-payment="combo"], ${TYPED_SUBMIT_SELECTOR}`).first();
  const plain = await marked.count() ? [] : await checkoutSubmitButtons(page, SDK_05_CHECKOUT_FORM_SELECTOR);
  if (plain.length > 1) {
    throw new Error(`the checkout form has ${plain.length} plain buttons (${plain.map(({ text }) => `"${text}"`).join(", ")}) and nothing says which one pays; add type="submit" to the pay button. The checkout was not submitted`);
  }
  const button = plain[0]?.button || marked;
  await button.waitFor({ state: "visible" }).catch((error) => {
    if (error?.name !== "TimeoutError") throw error;
    throw new Error('no visible pay button on the checkout: looked for a button with type="submit" (not in another form, a wallet or a discount-code block) or os-checkout-payment="combo" and, in an SDK 0.5 checkout form on a page with neither, a plain <button> that is not a wallet, option or discount-code button. The checkout was not submitted');
  });
  return { button, detail: plain.length ? `clicked "${plain[0].text || "(no text)"}", taken as the pay button` : null };
}

// What else a button in a checkout form can be for: an express wallet (it
// places its own order), an SDK action, the SDK's discount-code block, or a
// package card, option or bump.
const OTHER_FORM_BUTTONS = `[data-next-express-checkout], [data-next-express], [data-next-action], [data-next-coupon], [data-next-toggle-card], ${PACKAGE_CARD_QUERY}`;

// The buttons a browser submits `form` with, less the ones above and a
// hand-written discount code's apply button: the one straight after the code
// box, with no other field or button between them, or the one the coupon step
// would click by its text. Typed ones leave the plain ones out. A hidden one
// stays in when it says something no visible one says: it may be the one meant.
async function checkoutSubmitButtons(page, form) {
  const buttons = page.locator(`:is(${form}) :is(button[type="submit"], button:not([type]), input[type="submit"]):not(${OTHER_FORM_BUTTONS}, :is(${form}) :is(${OTHER_FORM_BUTTONS}) *)`);
  const codeBoxes = [...COUPON_INPUT_SELECTORS, '[data-next-field="code"]'].join(", ");
  const found = await buttons.evaluateAll((elements, { form, codeBoxes }) => elements.flatMap((element, index) => {
    const owner = element.form;
    if (!owner?.matches(form)) return [];
    const controls = Array.from(owner.querySelectorAll('input:not([type="hidden"]), select, textarea, button, iframe'));
    const before = controls[controls.indexOf(element) - 1];
    if (before?.matches(codeBoxes) && !["checkbox", "radio"].includes(before.type)) return [];
    return [{ index, typed: element.hasAttribute("type"), text: String(element.textContent || element.value || "").replace(/\s+/g, " ").trim() }];
  }), { form, codeBoxes });
  const own = found.filter(({ text }) => !COUPON_APPLY_TEXT.test(text));
  const typed = own.filter((entry) => entry.typed);
  const visible = [];
  const hidden = [];
  for (const { index, text } of typed.length ? typed : own) {
    const button = buttons.nth(index);
    (await button.isVisible() ? visible : hidden).push({ text, button });
  }
  if (!visible.length) return [];
  return [...visible, ...hidden.filter(({ text }) => !visible.some((entry) => entry.text === text))];
}

async function submitCheckout(submit) {
  const perpetual = await scrollControlIntoView(submit);
  await clickControl(submit, { forceFallback: false, perpetual });
}

// When events are supplied (the post-submit wait), a platform-rejected order
// create fails fast with the real cause instead of burning the full step
// budget and reporting a generic timeout: a 400 on POST /api/v1/orders/ never
// navigates the page, so without this check the only symptom was
// "step order_submitted timed out after 45000ms".
async function waitForCheckoutResult(page, events = null) {
  const outcomeUrl = /ref_id=|receipt|upsell|thank|order|payment_failed/i;
  const deadline = Date.now() + 60000;
  while (Date.now() < deadline) {
    if (page.isClosed()) throw new Error("checkout page closed during order submit");
    if (outcomeUrl.test(String(safePageUrl(page) || ""))) break;
    if (events) {
      const rejected = rejectedOrderCreateResponse(events);
      if (rejected) throw new Error(orderCreateRejectionMessage(rejected));
      const failed = failedOrderCreateRequest(events);
      if (failed) throw new Error(`order create request failed: ${failed.failure || "network failure"}`);
    }
    await page.waitForTimeout(250);
  }
  await page.waitForLoadState("domcontentloaded", { timeout: DEFAULT_SETTLE_TIMEOUT_MS }).catch(() => {});
  await page.waitForLoadState("networkidle", { timeout: DEFAULT_SETTLE_TIMEOUT_MS }).catch(() => {});
  await page.waitForTimeout(1500);
}

// The MOST RECENT create response decides the outcome: SDKs/platforms retry
// transient create failures, so [..., 400, 201] means the retry succeeded and
// the earlier rejection is history, not the result.
// The platform refuses an order whose customer, items and total match one it
// accepted or is still processing in the last 30 minutes, and reports it in
// `payment_details`. QA reuses one test customer, so two runs against the same
// campaign at once, or a rerun after an attempt that died mid-submit, trip it.
const DUPLICATE_ORDER_PATTERN = /duplicate order/i;
const DUPLICATE_ORDER_REMEDY =
  "duplicate_order: the platform refused an order matching a recent one from the same test customer with the same items and total, " +
  "for up to 30 minutes. Concurrent QA runs that share a test customer collide. Re-run with a different --test-email-prefix " +
  "(or --test-email), or wait. The shipping address is not part of the match";

function orderCreateRejectionMessage(rejected) {
  const body = rejected?.body;
  const reason = [body?.detail, body?.payment_details].find((value) => typeof value === "string" && value.trim());
  const base = `order create ${rejected?.status >= 500 ? "failed" : "rejected"}: HTTP ${rejected?.status}${reason ? `: ${trim(reason)}` : ""}`;
  return reason && DUPLICATE_ORDER_PATTERN.test(reason) ? `${base} (${DUPLICATE_ORDER_REMEDY})` : base;
}

function rejectedOrderCreateResponse(events) {
  const response = events.responses.findLast(isOrderCreate);
  return response?.status >= 400 ? response : null;
}

// Network-level failures (DNS, reset, abort) land in events.failed, not
// events.responses. Only meaningful when no create response succeeded — an
// aborted duplicate alongside a 2xx create is not a failed order.
function failedOrderCreateRequest(events) {
  const succeeded = events.responses.some((response) => isOrderCreate(response) && response.status >= 200 && response.status < 300);
  return succeeded ? null : events.failed.findLast(isOrderCreate) || null;
}

// The order an order API address names, or null.
function orderRefInUrl(url) {
  return /\/api\/v1\/orders\/([^/?#]+)/i.exec(String(url || ""))?.[1] || null;
}

// Matches the logged responses of one order API address: of the order
// `orderRef`, when that is known.
function isAbout(pattern, orderRef = null) {
  return (response) => pattern.test(response.url) && (!orderRef || orderRefInUrl(response.url) === orderRef);
}

async function buildOrderEvidence({ page, events, path, email, checkoutPage, args, preferredOrderBody = null, allowLateWait = true, orderRef = null }) {
  if (allowLateWait) await waitForLateOrderEvidence(page, events);
  const orderCreate = lastJsonResponse(events, isOrderCreate);
  // The next page can still read an older order, so only responses about the
  // created one count. Its address names it when the create's reply was lost.
  const createdRef = orderRef || stringArg(orderCreate?.body?.ref_id) || refIdFromUrl(page.url());
  const orderRead = lastJsonResponse(events, isAbout(ORDER_DETAIL_RESPONSE_PATTERN, createdRef));
  const upsellOrderResponse = lastJsonResponse(events, isAbout(ORDER_UPSELLS_RESPONSE_PATTERN, createdRef));
  const orderBody = preferredOrderBody || upsellOrderResponse?.body || orderRead?.body || orderCreate?.body || null;
  const refId = stringArg(orderBody?.ref_id) || refIdFromUrl(page.url());
  const number = stringArg(orderBody?.number) || stringArg(orderBody?.id) || null;
  const card = normalizeCard(stringArg(args["test-card"]) || DEFAULT_TEST_CARD);
  const proof = assessOrderCreation({ orderCreate, orderRead, upsellOrderResponse, refId });
  const ok = proof.ok;
  return {
    path,
    ok,
    next_order_id: number,
    ref_id: refId,
    qa_email: email ? "[redacted-qa-email]" : null,
    is_test: orderBody?.is_test ?? null,
    payment_method: orderBody?.payment_method || (ok ? "card_token" : null),
    card: { last4: card.slice(-4) },
    checkout_url: checkoutPage.url,
    final_url: page.url(),
    cart_state: cartStateFromOrder(orderBody) || cartStateFromArgs(args),
    receipt_line_items: extractReceiptLines(orderBody),
    vouchers: extractOrderVouchers(orderBody),
    discount_total: orderDiscountTotal(orderBody),
    verification: {
      verified: ok,
      order_create_status: orderCreate?.status || null,
      order_read_status: orderRead?.status || null,
      total_incl_tax: orderBody?.total_incl_tax || null,
      currency: orderBody?.currency || null,
      ...(proof.observation ? { order_create_observation: proof.observation } : {}),
      error: ok ? null : await visibleErrorText(page),
    },
    evidence: {
      order_request_seen: Boolean(orderCreate),
      spreedly_tokenized: events.requests.some((request) => /spreedly.*payment_methods/i.test(request.url)),
      events: sanitizedEvents(events),
    },
  };
}

// The live order-create observation is best-effort: the response listener reads
// bodies asynchronously and a fast post-submit navigation can drop or delay the
// capture even though the platform created the order (observed in migration QA
// as a flaky "order request not observed" abort after the order existed). The
// order read-back is authoritative, mirroring the accepted-upsell rule: a
// persisted order returned for the ref_id proves creation. An observed create
// with a non-2xx status is still a real failure.
function assessOrderCreation({ orderCreate, orderRead, upsellOrderResponse, refId }) {
  if (!refId) return { ok: false, observation: null };
  if (orderCreate) {
    const createOk = orderCreate.status >= 200 && orderCreate.status < 300;
    return { ok: createOk, observation: null };
  }
  const readBack = [orderRead, upsellOrderResponse].find((response) => (
    response
    && response.status >= 200 && response.status < 300
    && response.body && typeof response.body === "object"
  ));
  if (readBack) {
    return {
      ok: true,
      observation: "live order-create request not observed; confirmed via order read-back (persisted order returned for ref_id)",
    };
  }
  return { ok: false, observation: null };
}

// Bounded wait for the async response listener to catch up before concluding
// "order request not observed": when the page already redirected with a ref_id
// (the strongest live signal an order exists) but no order API evidence has
// landed in the event log yet, poll briefly for the late capture.
async function waitForLateOrderEvidence(page, events, { timeoutMs = 4000, intervalMs = 250 } = {}) {
  const refId = refIdFromUrl(safePageUrl(page));
  const hasOrderEvidence = () => Boolean(
    lastJsonResponse(events, isOrderCreate)
    || lastJsonResponse(events, isAbout(ORDER_DETAIL_RESPONSE_PATTERN, refId))
    || lastJsonResponse(events, isAbout(ORDER_UPSELLS_RESPONSE_PATTERN, refId)),
  );
  if (!refId || hasOrderEvidence()) return;
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, intervalMs));
    if (hasOrderEvidence()) return;
  }
}

// Playwright waits for an element to be "stable" (the same box on two
// consecutive animation frames) before scrollIntoViewIfNeeded() and click().
// A control under an infinite geometry animation never is: stock upsell accept
// buttons carry pb-animate="pulse-upsell", which the shared next-core.css
// scales forever with !important and no reduced-motion override. An unbounded
// scroll then burned the whole 30s default action timeout and a normal click
// another 10s before the forced fallback fired (#481). Scrolling through the
// DOM has no stability wait, and a perpetually animated control is clicked with
// force once visible, because waiting for it to settle can only time out.
const CONTROL_SCROLL_TIMEOUT_MS = 2000;
const UPSELL_CLICK_TIMEOUT_MS = 10000;
const UPSELL_MUTATION_TIMEOUT_MS = 20000;

// Runs in the page: optionally scrolls the control to the viewport centre
// (no stability wait), and reports whether the control or an ancestor runs an
// infinite animation over a property that moves or resizes its box.
// Paint-only loops (opacity, color, shadow) leave the box stable, so those
// still take the normal click. Self-contained so Playwright can serialize it.
function probeControlInPage(element, { scroll }) {
  if (scroll) element.scrollIntoView({ block: "center", inline: "nearest" });
  // Properties that move or resize the element's box, or its position
  // inside an animated ancestor. Paint-only properties are left out.
  const geometry = /^(transform|translate|scale|rotate|perspective|top|left|right|bottom|inset|width|height|blockSize|inlineSize|min|max|margin|padding|gap|rowGap|columnGap|fontSize|lineHeight|letterSpacing|textIndent|border(Top|Right|Bottom|Left|Block|Inline)?(Start|End)?Width)/;
  const movesBox = (animation) => {
    const timing = animation.effect?.getComputedTiming?.();
    if (animation.playState !== "running" || timing?.iterations !== Infinity) return false;
    const keyframes = animation.effect?.getKeyframes?.() || [];
    return keyframes.some((frame) => Object.keys(frame).some((property) => geometry.test(property)));
  };
  for (let node = element; node; node = node.parentElement) {
    if (typeof node.getAnimations === "function" && node.getAnimations().some(movesBox)) return true;
  }
  return false;
}

async function probeControl(locator, { scroll, timeout = CONTROL_SCROLL_TIMEOUT_MS }) {
  try {
    return await locator.evaluate(probeControlInPage, { scroll }, { timeout }) === true;
  } catch {
    // Best effort, as the scroll always was: the click still scrolls itself,
    // and an unprobed control takes the normal click.
    return false;
  }
}

// One page round trip per click: scrolls the control into view and returns
// the `perpetual` flag clickControl takes, so no call site probes twice.
async function scrollControlIntoView(locator, options = {}) {
  return probeControl(locator, { ...options, scroll: true });
}

async function isPerpetuallyAnimated(locator, options = {}) {
  return probeControl(locator, { ...options, scroll: false });
}

// `perpetual` is the flag scrollControlIntoView returned, so the click does
// not probe again; without it the click probes for itself. forceFallback: false keeps a caller's strict click
// for a control that can settle; a perpetually animated control is always
// forced, whatever forceFallback says, because a strict click on it can only
// time out. It must still become visible first, or the visibility error throws.
// One with visibility: hidden, or whose visibility cannot be read, is never
// forced: that presses whatever lies in its place. `locator` can be an element
// handle: the click then fails when that element has left the page.
async function clickControl(locator, { timeout, forceFallback = true, perpetual } = {}) {
  const animated = perpetual ?? await isPerpetuallyAnimated(locator);
  if (animated) {
    await (locator.waitForElementState?.("visible", { timeout }) ?? locator.waitFor({ state: "visible", timeout }));
    await locator.click({ force: true, timeout });
    return;
  }
  try {
    await locator.click({ timeout });
  } catch (error) {
    if (!forceFallback) throw error;
    const unseen = await locator.evaluate((element) => getComputedStyle(element).visibility !== "visible", null, { timeout: 1000 }).catch(() => true);
    if (unseen) throw error;
    await locator.click({ force: true, timeout });
  }
}

// The control a shopper would click. A page may keep the SDK action hidden in
// the offer and show a data-upsell-proxy button elsewhere that forwards its
// click to it (the starter templates' closing-card decline on a box-style
// single offer). Clicking the hidden action fails as not visible, so the
// visible proxy is clicked instead, but only while the offer holds an SDK action
// for it to forward to: otherwise the hidden action is clicked and fails as before.
// The proxy forwards to the action of its own spelling.
async function shopperUpsellControl(page, action) {
  const actions = page.locator(upsellActionSelector(action));
  if (!await actions.count().catch(() => 0)) return actions.first();
  const visibleAction = actions.filter({ visible: true }).first();
  if (await visibleAction.count().catch(() => 0)) return visibleAction;
  // The proxy forwards to `[data-next-upsell="offer"] [data-next-upsell-action]`
  // (upsells.js), so only an action inside the offer is a target.
  const inOffer = page.locator(`[data-next-upsell="offer"] ${upsellActionSelector(action)}`);
  const proxy = page.locator(`[data-upsell-proxy="${action}"]`).filter({ visible: true }).first();
  if (await inOffer.count().catch(() => 0) && await proxy.count().catch(() => 0)) return proxy;
  return actions.first();
}

// `clickTimeoutMs` and `mutationTimeoutMs` are UPSELL_CLICK_TIMEOUT_MS and
// UPSELL_MUTATION_TIMEOUT_MS in every production run; only an in-process test
// that waits one of them out passes a shorter bound. `destinationUrl` is the
// page the funnel declares this action leads to; when it is another page, the
// click waits (up to `destinationTimeoutMs`) until the browser is on it. Pages
// are compared as route matching compares them (canonicalHttpUrl: query,
// hash, trailing slash and index.html ignored). With `destinationRequired`,
// not arriving is the step's `error` and the checkout-result wait is skipped.
async function clickUpsellPath(page, path, { trace = null, clickTimeoutMs, mutationTimeoutMs, destinationUrl = null, destinationTimeoutMs = DEFAULT_BROWSER_TIMEOUT_MS, destinationRequired = false } = {}) {
  const clickMs = shorterBound(clickTimeoutMs, UPSELL_CLICK_TIMEOUT_MS);
  const mutationMs = shorterBound(mutationTimeoutMs, UPSELL_MUTATION_TIMEOUT_MS);
  const offerUrl = safePageUrl(page);
  const action = await presentUpsellAction(page, path === "accept" ? "accept" : "decline");
  const selector = upsellActionSelector(action);
  const control = await shopperUpsellControl(page, action);
  if (!await control.count().catch(() => 0)) {
    return { path, clicked: false, error: `Missing upsell control ${selector}` };
  }
  // What this offer sells: what an accept buys, and what a decline turns down.
  // The SDK's own model lists what an SDK 0.5 accept buys; a package id or an
  // action that older markup leaves on the page says nothing about it.
  const sdkAccept = path === "accept" && (action === SDK_05_UPSELL_ACTIONS.accept
    || await control.evaluate((element, name) => element.getAttribute("data-next-action") === name, SDK_05_UPSELL_ACTIONS.accept).catch(() => false));
  const expectedItems = sdkAccept ? [] : await selectedUpsellItems(page);
  const offerLines = sdkAccept ? await sdkOfferLines(control) : [];
  const perpetual = await scrollControlIntoView(control);
  // Armed at the click, not before the scroll, and budgeted to outlast a
  // normal attempt that times out into its forced fallback: the watch must
  // still be listening when the click that actually fires posts (#481).
  //
  // Only a request started at or after the watch was armed can be this
  // click's. An earlier step posts to the same order-upsells URL, and when
  // its own watch expired its response may still arrive during this click
  // (#505). armedAt and the request's start time are both epoch milliseconds
  // on the system clock (Date.now() here; Playwright's timing().startTime is
  // the browser's wall time at request start), and armedAt is read before the
  // click is sent, so this click's request starts at or after it. A request
  // with no known start time is not excluded: nothing shows it is stale.
  //
  // A redirected POST (307/308) is one mutation across several hops, and
  // Playwright gives each hop its own Request. The watch matches a hop by the
  // request that started its chain, and passes over a hop the browser follows,
  // so it resolves on the chain's final response: that is the one carrying the
  // order. A chain with no final response is not answered (#516).
  const armedAt = Date.now();
  const mutationPromise = path === "accept"
    ? page.waitForResponse((response) => {
        if (isFollowedRedirect(response)) return false;
        const root = responseRequest(response);
        if (!root || root.method() !== "POST" || !isOrderUpsellsUrl(root.url())) return false;
        const startedAt = responseRequestStartedAt(response);
        return startedAt === null || startedAt >= armedAt;
      }, { timeout: mutationMs + (perpetual ? 0 : clickMs) }).catch(() => null)
    : Promise.resolve(null);
  trace?.markClickAttempted();
  await clickControl(control, { timeout: clickMs, perpetual });
  trace?.markClickCompleted();
  const mutationResponse = await mutationPromise;
  const bodyRead = mutationResponse
    ? await readJsonResponseBodyBounded(mutationResponse, RESPONSE_BODY_READ_TIMEOUT_MS)
    : null;
  // The offer URL itself passes waitForCheckoutResult, so a decline that
  // navigates late would leave the next step clicking this offer again.
  const destinationKey = canonicalHttpUrl(destinationUrl);
  let destinationError = null;
  if (destinationKey && destinationKey !== canonicalHttpUrl(offerUrl)) {
    const reached = await page.waitForURL((url) => canonicalHttpUrl(url.href) === destinationKey, { timeout: Math.max(1, destinationTimeoutMs), waitUntil: "commit" })
      .then(() => true, () => false);
    if (!reached && destinationRequired) {
      destinationError = `the page did not reach ${redactUrlQuery(destinationUrl)} within ${destinationTimeoutMs}ms after the ${path}; the browser was still on ${redactUrlQuery(safePageUrl(page))}`;
    }
  }
  if (!destinationError) await waitForCheckoutResult(page);
  const record = {
    path,
    clicked: true,
    offer_url: offerUrl,
    final_url: page.url(),
    expected_items: expectedItems,
    api_response_seen: Boolean(mutationResponse),
    api_response_status: mutationResponse?.status() || null,
    api_response_url: mutationResponse?.url() || null,
    api_response_order_body: bodyRead?.body ?? null,
    ...(destinationError ? { error: destinationError } : {}),
    // When the mutation's response arrived (epoch ms, the browser's clock as
    // Date.now()). Only a read-back requested after this reflects the upsell.
    mutation_responded_at: mutationRespondedAt(mutationResponse),
    // How the bounded body read ended. A timed-out read means the mutation's
    // own evidence is missing, not that the upsell failed; the runner then
    // waits for a later read-back before it judges the step.
    ...(bodyRead ? { api_response_body_read: { outcome: bodyRead.outcome, timed_out: bodyRead.timed_out, waited_ms: bodyRead.waited_ms, bound_ms: bodyRead.bound_ms } } : {}),
  };
  // The request this click made (the root of its redirect chain). Another
  // step's upsell mutation posts to the same order-upsells URL, so a late body
  // is this step's only when it answers this request.
  const mutationRequest = mutationResponse ? responseRequest(mutationResponse) : null;
  if (mutationRequest) record[REQUEST_IDENTITY] = mutationRequest;
  if (sdkAccept) record[SDK_OFFER_LINES] = offerLines.length ? offerLines : postedUpsellLines(mutationRequest);
  return record;
}

// What an SDK 0.5 accept adds to the order, kept under a symbol key like the
// request identity: the proof reads it and the recorded step stays as it was.
const SDK_OFFER_LINES = Symbol("campaigns-os.sdk-offer-lines");

// The packages and quantities the SDK's own model lists for the offer this
// accept control names or sits in, looked up as the SDK does: its
// data-next-selector-id, or the nearest offer around it. Empty when the page
// lists none.
async function sdkOfferLines(control) {
  return control.evaluate(async (button) => {
    const around = button.closest('[data-next-for^="selector."], [data-next-selector], [data-next-option]');
    const selector = around?.closest("[data-next-selector]");
    const id = button.getAttribute("data-next-selector-id")
      || /^selector\.([^.]+)/.exec(around?.getAttribute("data-next-for") || "")?.[1]
      || (selector ? selector.getAttribute("data-next-selector") || "default" : around && (around.getAttribute("data-next-option") || "offer"));
    const lines = id ? await window.next.query(`selector.${id}.lines`) : null;
    return (lines || []).map(({ package_id, packageId, quantity }) => ({ package_id, packageId, quantity }));
  }).then(offerItems).catch(() => []);
}

// The packages and quantities the accept itself asked the order API to add.
function postedUpsellLines(request) {
  try {
    return offerItems(request.postDataJSON().lines);
  } catch {
    return [];
  }
}

// The offer those lines spell. A line that names no package leaves the offer
// unknown: the ones beside it are not the whole of it.
function offerItems(lines) {
  const items = lines.map((line) => ({ package_id: String(line.package_id ?? line.packageId ?? ""), quantity: Number(line.quantity ?? 1) }));
  return items.every((item) => item.package_id) ? items : [];
}

function receiptProofEvidence(order) {
  if (!order?.verification?.receipt_rendering && !order?.receipt_rendering) return null;
  return {
    persisted_order: {
      line_count: Array.isArray(order.receipt_line_items) ? order.receipt_line_items.length : 0,
      order_read_status: order.verification?.order_read_status ?? null,
    },
    buyer_visible_rendering: order.receipt_rendering || null,
    assessment: order.verification?.receipt_rendering || null,
  };
}

function receiptRenderingAssertion(page, path, order) {
  const assessment = order?.verification?.receipt_rendering;
  if (!assessment) return null;
  const proof = receiptProofEvidence(order);
  const receiptPage = {
    page_id: `${page.page_id || "checkout"}:receipt:${path}`,
    url: redactUrlQuery(order.final_url),
  };
  return assertion({
    id: `browser-receipt-rendering:${path}`,
    family: "browser-receipt-rendering",
    page: receiptPage,
    status: assessment.required ? (assessment.ok ? STATUS.PASS : STATUS.FAIL) : STATUS.SKIPPED,
    severity: assessment.required && !assessment.ok ? SEVERITY.BLOCKER : undefined,
    expected: "persisted order lines and a visible, populated [data-next-order-items] receipt surface",
    actual: assessment.reason,
    evidence: proof,
  });
}

// --- Checkout display vs persisted order reconciliation ---
// QA proved the checkout rendered the right prices, and it proved a typed-card
// order completed. Nothing joined the two, so a package could be in the cart,
// charged on the order, and absent from every price surface the assertions read
// (#272). The order read-back already happens for accepted-upsell proof, so
// this is a comparison, not a new fetch: capture what the checkout displayed at
// submit, then reconcile the persisted order's non-upsell lines against it.

// The rendered order summary is the display authority: `[data-summary-lines]`
// rows are what the shopper is told they are buying, and the SDK stamps each
// row's package ref id into `data-package-id` from `{item.packageId}`.
// SDK 0.5 writes the total into data-next-query="cart.total".
const CHECKOUT_TOTAL_SELECTORS = Object.freeze([
  '[data-next-display="cart.total"]',
  '[data-next-query="cart.total"]',
  "[data-next-cart-summary] .order-totals__value--total",
]);

function checkoutTotalSelectors() {
  return [...CHECKOUT_TOTAL_SELECTORS];
}

// `counts` says which selected SDK 0.5 options belong in it.
async function checkoutDisplayEvidence(browserPage, { counts = () => true } = {}) {
  const display = await browserPage.evaluate(async (totalSelectors) => {
    const clean = (value) => String(value || "").replace(/\s+/g, " ").trim();
    const ID_ATTRIBUTES = ["data-package-id", "data-next-package-id", "data-next-bundle-id"];
    const readId = (element) => {
      for (const attribute of ID_ATTRIBUTES) {
        const value = element.getAttribute(attribute);
        if (value && value.trim()) return value.trim();
      }
      return null;
    };
    const idOf = (element) => {
      const own = readId(element);
      if (own) return own;
      // Hand-rolled cards, toggles and rows hang the id on an inner node rather
      // than the root the selector matched. Dropping it there would push a
      // legitimately displayed package into `extra` — the false stray charge
      // this check exists to avoid. The root still wins when it carries one,
      // and querySelector does not descend into <template> content, so a row's
      // discount sub-template cannot supply an id.
      const nested = element.querySelector(ID_ATTRIBUTES.map((attribute) => `[${attribute}]`).join(","));
      return nested ? readId(nested) : null;
    };
    const isVisible = (element) => {
      const rect = element.getBoundingClientRect();
      const style = getComputedStyle(element);
      return rect.width > 0 && rect.height > 0 && style.display !== "none" && style.visibility !== "hidden";
    };

    // The SDK's list renderers clear rendered children but deliberately leave
    // the row `<template>` in place, so it is a sibling of every rendered row.
    // Counting it as a row would leave one id-less entry in every summary and
    // make an otherwise comparable checkout look uncomparable.
    const renderedChildren = (root, selector) => Array.from(root.querySelectorAll(selector))
      .flatMap((container) => Array.from(container.children))
      .filter((child) => child.tagName.toLowerCase() !== "template");

    const summaries = Array.from(document.querySelectorAll("[data-next-cart-summary]"));
    const rows = summaries.flatMap((summary) => renderedChildren(summary, "[data-summary-lines]"));
    const summaryRows = rows.map((row) => ({
      package_id: idOf(row),
      text: clean(row.textContent).slice(0, 160),
    }));

    // SDK 0.5 lists the cart as `data-next-each="cart.lines"`: one copy of the
    // row <template> per cart line, in the cart's order, with no package id
    // on the copy. Copy i is line i, so its package is the i-th line the SDK's
    // own model reports. When the copies do not divide into exactly one group
    // per line, no row gets an id and the summary reads as not comparable.
    const lineLists = Array.from(document.querySelectorAll('[data-next-each="cart.lines"]'));
    let sdkLines = null;
    if (lineLists.length) {
      try {
        const sdk = window.next;
        sdkLines = typeof sdk?.query === "function"
          ? await sdk.query("cart.lines")
          : sdk?.snapshot?.()?.cart?.lines ?? null;
      } catch {
        sdkLines = null;
      }
    }
    const unpairedLists = [];
    for (const list of lineLists) {
      const template = list.querySelector(":scope > template");
      const perLine = Math.max(1, template?.content?.children?.length || 1);
      const copies = Array.from(list.children).filter((child) => child.tagName.toLowerCase() !== "template");
      const paired = Array.isArray(sdkLines) && copies.length === sdkLines.length * perLine;
      if (!paired && copies.length) {
        unpairedLists.push({
          rendered_nodes: copies.length,
          nodes_per_line: perLine,
          sdk_line_count: Array.isArray(sdkLines) ? sdkLines.length : null,
        });
      }
      for (let start = 0; start < copies.length; start += perLine) {
        const group = copies.slice(start, start + perLine);
        const own = group.map(idOf).find(Boolean) || null;
        const line = paired ? sdkLines[start / perLine] : null;
        const modelId = line?.package_id ?? line?.packageId;
        summaryRows.push({
          package_id: own || (modelId == null || modelId === "" ? null : String(modelId)),
          text: clean(group.map((node) => node.textContent).join(" ")).slice(0, 160),
        });
      }
    }

    // A bundle card's packages are the ones its data-next-bundle-items
    // declares, at the per-package quantity the SDK puts in the cart: each
    // data-next-quantity times, within the card's min and max. Its
    // data-next-bundle-id names the tier, not a package an order line can
    // carry, so it stands in only for a card that declares no items.
    const declaredItems = (card) => {
      try {
        const parsed = JSON.parse(card.getAttribute("data-next-bundle-items") || "null");
        if (!Array.isArray(parsed)) return null;
        const [times, min, max] = ["quantity", "min-quantity", "max-quantity"].map((name) => Number(card.getAttribute(`data-next-${name}`)));
        const units = Math.min(Math.max(Math.round(times || 1), min || 1), max || 999);
        const items = parsed.map((entry) => ({
          package_id: String(entry?.packageId ?? entry?.package_id ?? ""),
          quantity: Number(entry?.quantity ?? 1) * units,
        })).filter((entry) => entry.package_id && Number.isFinite(entry.quantity) && entry.quantity > 0);
        return items.length ? items : null;
      } catch {
        return null;
      }
    };
    const isCardSelected = (card) => (
      card.classList.contains("next-selected")
      || (card.hasAttribute("data-next-selected") && card.getAttribute("data-next-selected") !== "false")
      || card.getAttribute("aria-checked") === "true"
      || card.getAttribute("aria-pressed") === "true"
      || card.querySelector('input[type="radio"], input[type="checkbox"]')?.checked === true
    );
    // An SDK 0.5 option can keep the attributes of the older card it was.
    const selectedBundleCards = Array.from(document.querySelectorAll("[data-next-bundle-card]"))
      .filter((card) => isCardSelected(card) && !card.hasAttribute("data-next-option"));
    const selectedSdk05Options = Array.from(document.querySelectorAll("[data-next-selector] [data-next-option]"))
      .filter(isCardSelected);
    const activeSdk05Bumps = Array.from(document.querySelectorAll("[data-next-option]"))
      .filter((option) => !option.closest("[data-next-selector], [data-next-upsell]"))
      .filter((toggle) => (
        isCardSelected(toggle)
        || toggle.classList.contains("next-active")
        || toggle.classList.contains("next-in-cart")
        || (toggle.hasAttribute("data-next-in-cart") && toggle.getAttribute("data-next-in-cart") !== "false")
      ));
    // A card whose data-next-bundle-items is malformed or empty is kept with
    // items: null, so reconciliation knows a selected card declared nothing.
    const selectedBundleItems = selectedBundleCards
      .filter((card) => card.hasAttribute("data-next-bundle-items"))
      .map((card) => ({ bundle_id: card.getAttribute("data-next-bundle-id") || null, items: declaredItems(card) }));
    const selectedBundles = selectedBundleCards
      .flatMap((card) => declaredItems(card)?.map((item) => item.package_id) || [idOf(card)])
      .filter(Boolean);
    const optionData = (card) => ({
      selector_id: card.closest("[data-next-selector]").getAttribute("data-next-selector") || "default",
      deferred: card.closest("[data-next-selector]").hasAttribute("data-next-defer"),
      bundle_id: card.getAttribute("data-next-option") || null,
      rawItems: card.getAttribute("data-next-items"),
      quantity: card.getAttribute("data-next-quantity"),
      min: card.getAttribute("data-next-min-quantity"),
      max: card.getAttribute("data-next-max-quantity"),
    });

    const activeToggles = Array.from(document.querySelectorAll("[data-next-package-toggle], [data-next-toggle-card], [data-next-bump]"))
      .filter((toggle) => (
        toggle.classList.contains("next-active")
        || toggle.classList.contains("next-in-cart")
        || toggle.classList.contains("next-selected")
        || toggle.getAttribute("aria-pressed") === "true"
        || toggle.querySelector('input[type="checkbox"]')?.checked === true
      ))
      .map(idOf)
      .filter(Boolean);

    const discountRows = summaries.flatMap((summary) => (
      renderedChildren(summary, "[data-next-discounts]")
        .filter(isVisible)
        .map((row) => ({
          scope: row.closest("[data-next-discounts]")?.getAttribute("data-next-discounts") || "",
          text: clean(row.textContent).slice(0, 160),
        }))
    ));

    const totalNode = document.querySelector(totalSelectors.join(","));
    return {
      summary_present: summaries.length > 0 || lineLists.length > 0,
      summary_rows: summaryRows.slice(0, 40),
      ...(unpairedLists.length ? { cart_lines_unpaired: unpairedLists } : {}),
      selected_bundle_package_ids: [...new Set(selectedBundles)],
      // Uncapped, like selected_bundle_package_ids: every selected card's
      // items are reconciled.
      selected_bundle_items: selectedBundleItems,
      options: selectedSdk05Options.map(optionData),
      bumps: activeSdk05Bumps.map((card) => ({ rawItems: card.getAttribute("data-next-items") })),
      active_toggle_package_ids: [...new Set(activeToggles)],
      discount_rows: discountRows.slice(0, 20),
      total_text: totalNode ? clean(totalNode.textContent) : null,
    };
  }, CHECKOUT_TOTAL_SELECTORS).catch((error) => ({
    summary_present: false,
    summary_rows: [],
    selected_bundle_package_ids: [],
    selected_bundle_items: [],
    active_toggle_package_ids: [],
    discount_rows: [],
    total_text: null,
    collector_error: error instanceof Error ? error.message : String(error),
  }));
  if (!display.options && !display.bumps) return display;
  const { options = [], bumps = [], ...evidence } = display;
  const optionCards = options.filter(counts).map((option) => ({ bundle_id: option.bundle_id, items: sdkOptionItems(option) }));
  const bumpItems = bumps.flatMap((option) => sdkOptionItems(option) || []);
  const selectedIds = optionCards.flatMap((card) => (card.items || []).map((item) => item.package_id));
  evidence.selected_bundle_items.push(...optionCards);
  evidence.selected_bundle_package_ids = [...new Set([...evidence.selected_bundle_package_ids, ...selectedIds])];
  evidence.active_toggle_package_ids = [...new Set([...evidence.active_toggle_package_ids, ...bumpItems.map((item) => item.package_id)])];
  return evidence;
}

function parseDisplayedMoney(text) {
  return displayedMoneyReadings(text)[0] ?? null;
}

// Every amount the text can mean, the likelier first. Take the last number in
// the string: totals render as "USD $139.00" or "$139.00" and the currency
// code must not be read as a value. A lone mark before exactly three digits
// ("1.234") is thousands in a two-decimal currency and the decimal in a
// three-decimal one (KWD, BHD), so it has both readings.
function displayedMoneyReadings(text) {
  const raw = String(text || "").replace(/[\s ]/g, "");
  if (!raw) return [];
  const matches = raw.match(/\d[\d.,]*/g);
  if (!matches) return [];
  const token = matches[matches.length - 1].replace(/[.,]+$/, "");
  const readings = [Number(normalizeDisplayedAmount(token))];
  if (/^\d{1,3}[.,]\d{3}$/.test(token)) readings.push(Number(token.replace(",", ".")));
  return readings.filter(Number.isFinite);
}

// Locales differ on which mark is the decimal: "1,139.00" and "1.139,00" are
// the same amount. When both marks appear, the last one is the decimal. A lone
// mark followed by exactly three digits groups thousands ("$1,139", "1.139 €");
// followed by one or two digits it is the decimal ("63,98 €"). A mark repeated
// with nothing else ("1.234.567") only groups.
function normalizeDisplayedAmount(token) {
  const lastDot = token.lastIndexOf(".");
  const lastComma = token.lastIndexOf(",");
  if (lastDot >= 0 && lastComma >= 0) {
    const decimal = lastDot > lastComma ? "." : ",";
    const grouping = decimal === "." ? "," : ".";
    return token.split(grouping).join("").replace(decimal, ".");
  }
  const mark = lastDot >= 0 ? "." : lastComma >= 0 ? "," : null;
  if (!mark) return token;
  const parts = token.split(mark);
  if (parts.length > 2) return parts.join("");
  return parts[1].length === 3 ? parts.join("") : parts.join(".");
}

// The summary is machine-comparable only when EVERY rendered row exposes its
// package id. A template that renders rows without `data-package-id` would
// otherwise make legitimately-displayed packages look like stray charges, so
// partial id coverage is reported as not-comparable rather than guessed at.
function displayedPackageIds(display) {
  const rows = Array.isArray(display?.summary_rows) ? display.summary_rows : [];
  const rowIds = rows.map((row) => (row?.package_id == null ? null : String(row.package_id)));
  const comparable = Boolean(display?.summary_present) && rows.length > 0 && rowIds.every(Boolean);
  const corroborating = [
    ...(display?.selected_bundle_package_ids || []),
    ...(display?.active_toggle_package_ids || []),
  ].map(String);
  return {
    comparable,
    row_count: rows.length,
    summary_package_ids: comparable ? [...new Set(rowIds)] : [],
    // Widens only the "charged but never displayed" direction, never the
    // "displayed but never charged" one.
    displayed_package_ids: comparable
      ? [...new Set([...rowIds, ...corroborating])]
      : [],
  };
}

// The packages and per-package quantities the selected bundle card(s)
// declare. A package two selected cards declare at different quantities is
// left out of `quantities`: the display itself does not say which one holds.
// A card whose items are malformed or empty declares nothing.
function selectedBundleDeclarations(display) {
  const declared = new Map();
  for (const card of display?.selected_bundle_items || []) {
    for (const item of card?.items || []) {
      const ref = String(item?.package_id ?? "");
      const quantity = Number(item?.quantity);
      if (!ref || !Number.isFinite(quantity) || quantity <= 0) continue;
      declared.set(ref, [...new Set([...(declared.get(ref) || []), quantity])]);
    }
  }
  return {
    refs: new Set(declared.keys()),
    quantities: [...declared]
      .filter(([, quantities]) => quantities.length === 1)
      .map(([packageId, [quantity]]) => ({ packageId, quantity })),
  };
}

// The quantities of the card(s) or link the cart was entered with before the
// checkout, for the lines of an order that carries them. A card counts only
// when every item it declares is charged on one line at its quantity;
// otherwise, or when two cards declare a package at different quantities, the
// order is judged without it. More of a picked product than was picked, on one
// line or on several, is a quantity mismatch, unless the checkout itself shows
// the package that line is (`shown`, at its quantity; one its selected card
// declares is `declared`). A free gift is neither.
function chargedCardQuantities(cards, lines, events, shown) {
  const packages = latestEventPackages(events) || [];
  const packageOf = (ref) => packages.find((pkg) => String(pkg?.ref_id ?? pkg?.package_id ?? pkg?.id ?? "") === ref);
  const picks = (cards || []).map((card) => {
    const pick = new Map();
    for (const item of card?.items || []) {
      const ref = String(item.package_id);
      pick.set(ref, (pick.get(ref) || 0) + Number(item.quantity));
    }
    return pick;
  });
  const picked = new Map(picks.flatMap((pick) => [...pick])
    .filter(([ref, quantity]) => picks.every((pick) => !pick.has(ref) || pick.get(ref) === quantity)));
  const unitsPicked = (ref) => Number(packageOf(ref)?.qty ?? packageOf(ref)?.quantity) * picked.get(ref);
  const isLineOf = (line, { packageId, quantity }) => packageMatchesLine(packageOf(packageId), line, { purchaseMultiplier: quantity });
  // The units of each picked package that no line has charged yet.
  const due = new Map();
  const left = lines.filter((line) => !isGift(line, lines));
  for (const [packageId, quantity] of picked) {
    const index = left.findIndex((line) => isLineOf(line, { packageId, quantity }));
    if (index >= 0) left.splice(index, 1);
    due.set(packageId, index >= 0 ? 0 : unitsPicked(packageId));
  }
  const whole = new Set([...picked.keys()].filter((ref) => due.get(ref) === 0));
  const explained = new Set(whole);
  const chargedAgain = new Map();
  for (const line of left.filter(lineCostsMoney)) {
    const refs = [...picked.keys()].filter((ref) => packageIdentityMatchesLine(packageOf(ref), line));
    if (!refs.length) continue;
    const other = shown.find((item) => !explained.has(item.packageId) && (item.declared || !picked.has(item.packageId)) && isLineOf(line, item));
    if (other) {
      explained.add(other.packageId);
      continue;
    }
    const units = Number(line.quantity);
    const ref = refs.find((key) => due.get(key) >= units);
    if (ref) due.set(ref, due.get(ref) - units);
    else chargedAgain.set(refs[0], (chargedAgain.get(refs[0]) || 0) + units);
  }
  return {
    quantities: picks.filter((pick) => [...pick.keys()].every((ref) => whole.has(ref)))
      .flatMap((pick) => [...pick].map(([packageId, quantity]) => ({ packageId, quantity }))),
    mismatches: [...chargedAgain].map(([ref, units]) => (
      packageQuantityMismatch(ref, unitsPicked(ref) / picked.get(ref), picked.get(ref), unitsPicked(ref) - due.get(ref) + units)
    )).filter(Boolean),
  };
}

const lineCostsMoney = (line) => Number(line.price) > 0;

// A free line beside a paid one of the same product: not what was bought.
function isGift(line, lines) {
  return !lineCostsMoney(line) && lines.some((other) => lineCostsMoney(other)
    && packageIdentityMatchesLine({ product_sku: other.sku, product_variant_id: other.variant_id, product_id: other.product_id }, line));
}

// A free gift can be the bought item itself, so a line that costs money is the
// one a purchase is matched with first.
function paidLinesFirst(lines) {
  return [...lines].sort((a, b) => Number(lineCostsMoney(b)) - Number(lineCostsMoney(a)));
}

function reconcileOrderAgainstDisplay({ lines = [], display = null, events = null, selected_packages = [], requested_cart = [], selected_cards = [], entered_cards = [] } = {}) {
  if (!display) {
    return { comparable: false, reason: "checkout display evidence was not captured for this order" };
  }
  if (display.collector_error) {
    return { comparable: false, reason: `checkout display evidence could not be read: ${display.collector_error}` };
  }
  const resolved = displayedPackageIds(display);
  if (!resolved.comparable) {
    const unpaired = Array.isArray(display.cart_lines_unpaired) ? display.cart_lines_unpaired : [];
    return {
      comparable: false,
      reason: unpaired.length
        ? `SDK 0.5 data-next-each="cart.lines" summary could not be paired with the SDK's cart lines: ${unpaired.map((list) => (
          list.sdk_line_count == null
            ? `${list.rendered_nodes} rendered node(s), cart lines unreadable from next.query`
            : `${list.rendered_nodes} rendered node(s) for ${list.sdk_line_count} cart line(s) at ${list.nodes_per_line} node(s) per line`
        )).join("; ")}. Render only the line template's copies inside the list (put headers, footers and empty states outside it); 0.4 data-package-id markers do not apply to a 0.5 summary`
        : display.summary_present
        ? (resolved.row_count
            ? `rendered order summary exposes a package id on only some of its ${resolved.row_count} row(s); per-row data-package-id is required to reconcile`
            : "rendered order summary contains no line rows to reconcile against")
        : 'checkout renders no [data-next-cart-summary] or data-next-each="cart.lines" order summary to reconcile against',
      row_count: resolved.row_count,
      discount_rows: display.discount_rows || [],
    };
  }

  const nonUpsellLines = (lines || []).filter((line) => !line?.is_upsell);
  // A two-unit bundle card puts its package in the cart at quantity two, so a
  // line resolves at the quantity the selected card declares; --select-package
  // still wins for the packages it names, except that a ref without a quantity
  // takes the one picked before the checkout. Several units entered there
  // resolve the same way, for a package the checkout displays.
  const declarations = selectedBundleDeclarations(display);
  const pickedRefs = new Set((entered_cards || []).flatMap((card) => (card?.items || []).map((item) => String(item.package_id))));
  const strictPackages = (selected_packages || []).filter((item) => item.quantityExplicit !== false || !pickedRefs.has(String(item.packageId)));
  const strictRefs = new Set(strictPackages.map((item) => String(item.packageId)));
  const shown = [
    ...resolved.displayed_package_ids.map((packageId) => ({ packageId, quantity: 1 })),
    ...declarations.quantities.map((item) => ({ ...item, declared: true })),
  ];
  const entered = chargedCardQuantities(entered_cards, nonUpsellLines, events, shown);
  const resolutionPackages = [
    ...strictPackages,
    ...declarations.quantities.filter((item) => !strictRefs.has(item.packageId)),
    ...entered.quantities.filter((item) => item.quantity > 1
      && resolved.displayed_package_ids.includes(item.packageId)
      && !strictRefs.has(item.packageId) && !declarations.refs.has(item.packageId)),
  ];
  // Every explicit --cart <pkg>:<qty> is judged on its own: the order must
  // carry that package at that quantity, whichever card, if any, declares it.
  // Beside --select-package, a ref for a package the selected card sells is
  // the flag conflict selected_bundle names (the order is the card's); any
  // other ref, such as an order bump, must still reach the order. A card
  // chosen on an entry page is not on the checkout display, so its items come
  // from where it was chosen.
  const askedRefs = (selected_packages || []).map((item) => String(item.packageId));
  const enteredRefs = (selected_cards || []).flatMap((card) => (card?.items || []).map((item) => String(item?.package_id ?? "")));
  const selectionRefs = askedRefs.length ? new Set([...askedRefs, ...declarations.refs, ...enteredRefs].filter(Boolean)) : new Set();
  const requestedCart = (requested_cart || [])
    .filter((item) => item?.quantityExplicit && !selectionRefs.has(String(item.packageId)));
  const requestedCartByRef = new Map(requestedCart.map((item) => [String(item.packageId), Number(item.quantity || 1)]));
  const displayed = new Set(resolved.displayed_package_ids);
  const summaryIds = new Set(resolved.summary_package_ids);
  const matchedSummaryIds = new Set();
  // Refs a non-upsell line resolved to. A line resolves to a package only at
  // the quantity --select-package names or the selected card declares, so
  // for a declared item this proves the quantity too.
  const chargedRefs = new Set();
  // --cart refs a line resolved to, or whose quantity mismatch is named.
  const answeredCartRefs = new Set();
  const unresolvedLines = [];
  const extra = [];
  const unresolved = [];
  const matchedQuantities = [];
  const quantityMismatches = [...entered.mismatches];
  const chargedAgain = new Set(entered.mismatches.map((entry) => entry.package_ref_id));
  // A checkout order bump persists with is_upsell: true (the platform's
  // reporting tag, intended on a bump), yet the checkout displays it. Such a
  // line charges the bump whether the summary shows its row, only its active
  // toggle shows, or --cart asked for it (F-251: a summary read that missed
  // the bump row must not turn the charged bump into "no line for it"). An
  // is_upsell line for a package the checkout neither displayed nor was asked
  // for is a post-purchase upsell, out of scope here, never a stray charge.
  let bumpLineCount = 0;
  for (const line of (lines || []).filter((entry) => entry?.is_upsell)) {
    const resolution = events ? campaignPackageResolutionForLine(events, line, {
      selected_packages: resolutionPackages,
      preferred_refs: resolved.summary_package_ids,
    }) : null;
    const ref = resolution?.pkg?.ref_id == null ? null : String(resolution.pkg.ref_id);
    if (ref && (displayed.has(ref) || requestedCartByRef.has(ref))) {
      if (summaryIds.has(ref)) matchedSummaryIds.add(ref);
      bumpLineCount += 1;
      if (requestedCartByRef.has(ref)) {
        answeredCartRefs.add(ref);
        const mismatch = packageQuantityMismatch(ref, Number(resolution.pkg.qty ?? resolution.pkg.quantity), requestedCartByRef.get(ref), Number(line.quantity));
        if (mismatch) quantityMismatches.push(mismatch);
      }
    }
  }

  for (const line of nonUpsellLines) {
    const resolution = events ? campaignPackageResolutionForLine(events, line, {
      selected_packages: resolutionPackages,
      preferred_refs: resolved.displayed_package_ids,
    }) : null;
    const meta = resolution?.pkg || null;
    const ref = meta?.ref_id == null ? null : String(meta.ref_id);
    if (!ref) {
      // Bonus, gift and trial lines carry no campaign-package equivalent (the
      // same tolerance linePriceDeltaEvidence applies). An unresolvable line
      // cannot prove a stray charge, so it is reported, never counted as one.
      unresolved.push({ title: line.title, quantity: line.quantity });
      unresolvedLines.push(line);
      const mismatch = isGift(line, nonUpsellLines) ? null : requestedPackageQuantityMismatch(events, line, [...strictPackages, ...requestedCart]);
      if (mismatch) {
        if (!chargedAgain.has(mismatch.package_ref_id)) quantityMismatches.push(mismatch);
        answeredCartRefs.add(mismatch.package_ref_id);
      }
      continue;
    }
    chargedRefs.add(ref);
    const unitQuantity = Number(meta.qty ?? meta.quantity);
    matchedQuantities.push({
      package_ref_id: ref,
      unit_quantity: unitQuantity,
      purchase_multiplier: resolution.purchaseMultiplier,
      persisted_quantity: Number(line.quantity),
    });
    // The line resolved at the quantity the page selected; --cart asked for
    // another, so the order is not the one requested.
    if (requestedCartByRef.has(ref) && !isGift(line, nonUpsellLines)) {
      answeredCartRefs.add(ref);
      const mismatch = packageQuantityMismatch(ref, unitQuantity, requestedCartByRef.get(ref), Number(line.quantity));
      if (mismatch) quantityMismatches.push(mismatch);
    }
    if (displayed.has(ref)) {
      if (summaryIds.has(ref)) matchedSummaryIds.add(ref);
      continue;
    }
    if (isGift(line, nonUpsellLines)) continue;
    extra.push({
      package_ref_id: ref,
      title: line.title,
      quantity: line.quantity,
      price: line.price,
    });
  }
  // An explicit --cart ref the order carries no line for is not the order
  // requested either, as when a swap-mode selector kept only the last --cart
  // ref's card. An unresolved line that is that package at that quantity
  // still answers it.
  const packages = latestEventPackages(events);
  if (packages) {
    for (const [ref, purchaseMultiplier] of requestedCartByRef) {
      if (answeredCartRefs.has(ref)) continue;
      const pkg = packages.find((candidate) => String(candidate?.ref_id ?? candidate?.package_id ?? candidate?.id ?? "") === ref);
      if (pkg && unresolvedLines.some((line) => packageMatchesLine(pkg, line, { purchaseMultiplier }))) continue;
      quantityMismatches.push(absentPackageMismatch(ref, Number(pkg?.qty ?? pkg?.quantity), purchaseMultiplier));
    }
  }

  // Every item a selected bundle card declares must be charged, whether or not
  // the summary renders a row for it.
  const missing = [
    ...[...summaryIds].filter((id) => !matchedSummaryIds.has(id)),
    ...[...declarations.refs].filter((id) => !summaryIds.has(id) && !chargedRefs.has(id)),
  ];
  return {
    comparable: true,
    ok: extra.length === 0 && missing.length === 0 && quantityMismatches.length === 0,
    displayed_package_ids: [...displayed],
    summary_package_ids: [...summaryIds],
    non_upsell_line_count: nonUpsellLines.length,
    ...(bumpLineCount ? { order_bump_line_count: bumpLineCount } : {}),
    extra,
    missing,
    matched_quantities: matchedQuantities,
    ...(quantityMismatches.length ? { quantity_mismatches: quantityMismatches } : {}),
    ...(unresolved.length ? { unresolved_lines: unresolved } : {}),
    ...(display.discount_rows?.length ? { discount_rows: display.discount_rows } : {}),
  };
}

function requestedPackageQuantityMismatch(events, line, selectedPackages) {
  if (!events || !selectedPackages?.length) return null;
  for (let index = events.responses.length - 1; index >= 0; index -= 1) {
    const packages = events.responses[index]?.body?.packages;
    if (!Array.isArray(packages)) continue;
    for (const selected of selectedPackages) {
      const ref = String(selected.packageId);
      const pkg = packages.find((candidate) => String(candidate?.ref_id ?? candidate?.package_id ?? candidate?.id ?? "") === ref);
      if (!pkg || !packageIdentityMatchesLine(pkg, line)) continue;
      const mismatch = packageQuantityMismatch(ref, Number(pkg.qty ?? pkg.quantity), Number(selected.quantity || 1), Number(line?.quantity || 0));
      if (mismatch) return mismatch;
    }
  }
  return null;
}

function packageQuantityMismatch(ref, unitQuantity, purchaseMultiplier, persistedQuantity) {
  const requestedQuantity = unitQuantity * purchaseMultiplier;
  if (!Number.isFinite(requestedQuantity) || requestedQuantity === persistedQuantity) return null;
  return {
    package_ref_id: ref,
    unit_quantity: unitQuantity,
    purchase_multiplier: purchaseMultiplier,
    requested_quantity: requestedQuantity,
    persisted_quantity: persistedQuantity,
    reason: `package ${ref} requested ${requestedQuantity} unit(s) (${unitQuantity} per package × ${purchaseMultiplier}) but persisted ${persistedQuantity}`,
  };
}

function absentPackageMismatch(ref, unitQuantity, purchaseMultiplier) {
  const known = Number.isFinite(unitQuantity);
  return {
    package_ref_id: ref,
    unit_quantity: known ? unitQuantity : null,
    purchase_multiplier: purchaseMultiplier,
    requested_quantity: known ? unitQuantity * purchaseMultiplier : null,
    persisted_quantity: 0,
    reason: known
      ? `package ${ref} requested ${unitQuantity * purchaseMultiplier} unit(s) (${unitQuantity} per package × ${purchaseMultiplier}) but the order carries no line for it`
      : `package ${ref} requested at quantity ${purchaseMultiplier} but the order carries no line for it`,
  };
}

function latestEventPackages(events) {
  const responses = events?.responses || [];
  for (let index = responses.length - 1; index >= 0; index -= 1) {
    const packages = responses[index]?.body?.packages;
    if (Array.isArray(packages)) return packages;
  }
  return null;
}

function packageIdentityMatchesLine(pkg, line) {
  if (pkg?.product_sku && line?.sku) return normalizeLabel(pkg.product_sku) === normalizeLabel(line.sku);
  if (pkg?.product_variant_id != null && line?.variant_id != null) return Number(pkg.product_variant_id) === Number(line.variant_id);
  if (pkg?.product_id != null && line?.product_id != null) return Number(pkg.product_id) === Number(line.product_id);
  return false;
}

function orderDisplayParityAssertion(page, planIdentifier, order) {
  const reconciliation = order?.verification?.display_reconciliation;
  const base = {
    id: `browser-order-display-parity:${planIdentifier}`,
    family: "browser-test-order",
    page,
    expected: "every non-upsell line on the persisted order corresponds to a package the checkout rendered as selected",
  };
  if (!reconciliation) {
    return null;
  }
  if (!reconciliation.comparable) {
    // Named absence rather than silence: a run that could not compare says so
    // in the verdict instead of reading as a clean pass.
    return assertion({
      ...base,
      status: STATUS.SKIPPED,
      actual: reconciliation.reason,
      evidence: reconciliation,
    });
  }
  if (reconciliation.ok) {
    return assertion({
      ...base,
      status: STATUS.PASS,
      actual: `${reconciliation.non_upsell_line_count} non-upsell line(s)${reconciliation.order_bump_line_count ? ` and ${reconciliation.order_bump_line_count} order bump line(s)` : ""} reconciled against ${reconciliation.summary_package_ids.length} displayed package(s)`,
      evidence: reconciliation,
    });
  }
  const parts = [];
  if (reconciliation.extra.length) {
    parts.push(`charged but never displayed: ${reconciliation.extra.map((entry) => `${entry.package_ref_id}${entry.title ? ` (${entry.title})` : ""}`).join(", ")}`);
  }
  if (reconciliation.missing.length) {
    parts.push(`displayed but never charged: ${reconciliation.missing.join(", ")}`);
  }
  if (reconciliation.quantity_mismatches?.length) {
    parts.push(`ordered quantity differs from the request: ${reconciliation.quantity_mismatches.map((entry) => entry.reason).join("; ")}`);
  }
  return assertion({
    ...base,
    status: STATUS.FAIL,
    severity: SEVERITY.BLOCKER,
    actual: parts.join("; "),
    evidence: reconciliation,
  });
}

function assessOrderTotalParity({ display, preUpsellTotal }) {
  if (!display) {
    return { comparable: false, reason: "checkout display evidence was not captured for this order" };
  }
  if (display.collector_error) {
    return { comparable: false, reason: `checkout display evidence could not be read: ${display.collector_error}` };
  }
  let displayedTotal = parseDisplayedMoney(display.total_text);
  if (displayedTotal == null) {
    return {
      comparable: false,
      reason: display.total_text
        ? `checkout total surface rendered "${display.total_text}", which carries no readable amount`
        : 'checkout renders no [data-next-display="cart.total"] surface to compare the order total against',
    };
  }
  // Number(null) is 0 and Number("") is 0: an absent total must not read as a
  // free order that then "mismatches" every displayed amount.
  const rawOrderTotal = typeof preUpsellTotal === "string" ? preUpsellTotal.trim() : preUpsellTotal;
  const orderTotal = rawOrderTotal === null || rawOrderTotal === undefined || rawOrderTotal === ""
    ? NaN
    : Number(rawOrderTotal);
  if (!Number.isFinite(orderTotal)) {
    return { comparable: false, reason: "persisted order carried no readable pre-upsell total" };
  }
  // An ambiguous "1.234" matches when either of its readings is the order total.
  const matching = displayedMoneyReadings(display.total_text)
    .find((value) => Math.abs(round2(orderTotal - value)) <= 0.01);
  if (matching !== undefined) displayedTotal = matching;
  const delta = round2(orderTotal - displayedTotal);
  return {
    comparable: true,
    ok: Math.abs(delta) <= 0.01,
    displayed_total: displayedTotal,
    displayed_total_text: display.total_text,
    order_pre_upsell_total: round2(orderTotal),
    delta,
  };
}

function orderTotalParityAssertion(page, planIdentifier, order) {
  const parity = order?.verification?.total_parity;
  if (!parity) return null;
  const base = {
    id: `browser-order-total-parity:${planIdentifier}`,
    family: "browser-test-order",
    page,
    expected: "the persisted order's pre-upsell total matches the summary total the checkout displayed at submit",
  };
  if (!parity.comparable) {
    // A comparison that did not happen is an exception the operator sees, not
    // a skipped row the exception list leaves out.
    return assertion({
      ...base,
      status: STATUS.WARN,
      severity: SEVERITY.WARN,
      actual: `${parity.reason}, so the order total was not compared with a displayed total`,
      evidence: parity,
    });
  }
  return assertion({
    ...base,
    status: parity.ok ? STATUS.PASS : STATUS.FAIL,
    severity: parity.ok ? undefined : SEVERITY.BLOCKER,
    actual: `displayed ${parity.displayed_total}; order ${parity.order_pre_upsell_total}; delta ${parity.delta}`,
    evidence: parity,
  });
}

// `qa run --currency <code>`: a created order must have been placed in the
// run currency. Campaign Cart falls back to the default currency when the
// requested one is not available, so an order recorded in any other currency
// blocks, and so does a verified order whose currency was not recorded. No run
// currency, or no order body read at all (the order's own row already says
// why), gives no row.
function orderCurrencyAssertion(page, planIdentifier, order, args) {
  const expected = runCurrency(args);
  if (!expected) return null;
  const recorded = stringArg(order?.verification?.currency);
  if (!recorded && order?.verification?.verified !== true) return null;
  const actual = recorded ? recorded.toUpperCase() : null;
  const ok = actual === expected;
  return assertion({
    id: `browser-order-currency:${planIdentifier}`,
    family: "browser-test-order",
    page,
    status: ok ? STATUS.PASS : STATUS.FAIL,
    severity: ok ? undefined : SEVERITY.BLOCKER,
    expected: `the order is placed in the run currency ${expected}`,
    actual: actual ? `order placed in ${actual}` : "the order's currency was not recorded",
    evidence: { requested: expected, order_currency: actual },
  });
}

// Whether a logged request or response is an order create: a POST to the orders
// address. One logged without its method counts as a POST.
function isOrderCreate(entry) {
  return ORDER_CREATE_RESPONSE_PATTERN.test(String(entry?.url || "")) && String(entry.method || "POST").toUpperCase() === "POST";
}

// --- What a failed attempt did to the store ----------------------------------
//
// This replaces the old `shouldRetryTestOrder` boolean, which asked only whether
// an attempt failed and, if so, re-ran the whole path — a fresh page, a refill,
// a second submit click. For a failure that happened AFTER the platform created
// the order (a receipt that did not render is the common one) that bought the
// same thing twice. A boolean cannot express the distinction that matters, so
// this returns the distinction instead:
//
//   not_created — provably no order was taken. Safe to re-run.
//   created     — an order exists and was read back. Never resubmit; inspect it.
//   ambiguous   — the submit may have created an order this runner cannot see.
//                 Never resubmit, and say what the operator should check.
//
// It fails CLOSED by construction: everything that is not provably not-created
// is ambiguous. Getting that default backwards reintroduces the duplicate
// purchase with extra machinery on top.
// Order-create activity counted from the FULL live event log, at the one moment
// the runner still holds it. `sanitizedEvents` keeps only the last 20 entries of
// each stream, which is the right bound for an evidence payload and the wrong
// one for a safety decision: on a multi-offer path the upsell and cart traffic
// that FOLLOWS a successful create evicts that create from the retained window,
// and a classifier reading the truncated copy would conclude that nothing
// reached the platform and re-run the submit against a store that already holds
// the order. So the counts are taken once, whole, and travel on the result.
function summarizeOrderCreateActivity(events) {
  const responses = Array.isArray(events?.responses) ? events.responses : [];
  const requests = Array.isArray(events?.requests) ? events.requests : [];
  const failed = Array.isArray(events?.failed) ? events.failed : [];
  const createResponses = responses.filter(isOrderCreate);
  const accepted = createResponses.filter((response) => response.status >= 200 && response.status < 300);
  // The ref id an accepted create announced, even when the attempt failed
  // afterwards and its order row carries none. It is what an operator searches
  // for when the runner refuses to re-run an ambiguous path.
  const observedRefId = accepted.map((response) => stringArg(response?.body?.ref_id)).find(Boolean) || null;
  return {
    create_requests: requests.filter(isOrderCreate).length,
    accepted_create_responses: accepted.length,
    // Only a 4xx refuses the order. A 5xx can follow an order the platform took.
    rejected_create_responses: createResponses.filter((response) => response.status >= 400 && response.status < 500).length,
    failed_create_requests: failed.filter(isOrderCreate).length,
    ...(observedRefId ? { observed_ref_id: observedRefId } : {}),
  };
}

// Orders the platform is OBSERVED to have accepted across a path's submitted
// attempts. Counted the same way the classifier counts: whichever view of the
// log saw more wins, because the copy that travels on the result has been
// truncated to the last 20 entries per stream and can only ever under-count.
function confirmedOrderCreates(attempts = []) {
  return attempts.reduce((total, attempt) => {
    const carried = Number(attempt?.order_creates?.accepted_create_responses) || 0;
    const derived = Number(summarizeOrderCreateActivity(attempt?.events || {}).accepted_create_responses) || 0;
    return total + Math.max(carried, derived);
  }, 0);
}

function orderCreationSignals(attempt) {
  const events = attempt?.events || attempt?.order?.evidence?.events || {};
  const steps = Array.isArray(attempt?.order?.evidence?.steps) ? attempt.order.evidence.steps : [];
  // Re-derived from whatever event log survived onto the result. Kept as a
  // floor, never as the answer: it can only ever under-count.
  const sanitized = summarizeOrderCreateActivity(events);
  const observed = attempt?.order_creates && typeof attempt.order_creates === "object" ? attempt.order_creates : null;
  // Whichever source saw more of the log wins. A signal that appears in either
  // one is a signal, and no count here may be talked DOWN by truncation.
  const creates = (key) => Math.max(Number(sanitized[key]) || 0, Number(observed?.[key]) || 0);
  // The submit seam is authoritative when the runner threaded it: it is set on
  // the far side of the budget check and immediately before the click. Without
  // it, an `order_submitted` step that merely STARTED counts as submitted —
  // the click may have landed before the step threw.
  const submitKnown = Boolean(attempt?.submit);
  return {
    ref_id: attempt?.order?.ref_id || observed?.observed_ref_id || sanitized.observed_ref_id || null,
    order_verified: attempt?.order?.ok === true,
    create_requests: creates("create_requests"),
    accepted_create_responses: creates("accepted_create_responses"),
    rejected_create_responses: creates("rejected_create_responses"),
    failed_create_requests: creates("failed_create_requests"),
    submitted: submitKnown ? attempt.submit.reserved === true : steps.some((entry) => entry.step === "order_submitted"),
    submit_observed: submitKnown,
    create_activity_observed: Boolean(observed),
    // Nothing to read is not the same as reading that nothing happened. An
    // attempt carrying neither a submit record nor a step ladder supports no
    // conclusion at all, and the classifier must not mistake that silence for
    // proof of a pre-submit failure.
    evidence_observed: submitKnown || steps.length > 0 || Boolean(observed),
  };
}

function classifyTestOrderCreation(attempt) {
  const signals = orderCreationSignals(attempt);
  const decide = (creation, reason) => ({ creation, reason, ref_id: signals.ref_id, signals });
  if (!attempt) return decide("ambiguous", "no attempt was recorded, so nothing can be proved about the store");
  // A budget stop happens before the click, and it is the one refusal this
  // runner authors itself, so it is the one case where "nothing was created"
  // is knowledge rather than inference.
  if (attempt.budget_exhausted) return decide("not_created", "the run stopped before the submit click, so this path created nothing");
  if (attempt.manual_review) {
    return decide("ambiguous", "the checkout handed off to a hosted flow; the platform may have created an order behind the redirect");
  }
  // A passing attempt created an order by definition. Stated explicitly so the
  // classifier is total over every result shape the runner produces, not only
  // over the failures the dispatch loop asks it about.
  if (attempt.ok === true || signals.order_verified) return decide("created", "the order was created and read back for this attempt");
  if (signals.ref_id) return decide("ambiguous", "an order ref id was observed but the order could not be verified");
  // The most recent create response decides the thrown error, so an SDK
  // sequence of [201, ..., 4xx] reports "order create rejected" while an order
  // exists. An accepted create anywhere in the log is enough to refuse a resubmit.
  if (signals.accepted_create_responses > 0) {
    return decide("ambiguous", "an order create returned 2xx earlier in the attempt but the order could not be verified");
  }
  if (signals.failed_create_requests > 0) {
    return decide("ambiguous", "an order create failed at the network level after it was sent, so the platform may still have processed it");
  }
  if (signals.submitted) {
    // A refusal speaks only for the create it answers.
    if (signals.rejected_create_responses > 0 && signals.rejected_create_responses >= signals.create_requests) {
      return decide("not_created", "the platform rejected every order create that was sent");
    }
    if (signals.create_requests > 0) {
      return decide("ambiguous", "an order create got no answer or a server error, so the platform may still have taken the order");
    }
    return decide("ambiguous", "the checkout was submitted and no order-create outcome was observed");
  }
  if (signals.create_requests > 0) return decide("ambiguous", "an order create was sent without a recorded submit");
  if (!signals.evidence_observed) {
    return decide("ambiguous", "the attempt carried no submit record and no step ladder, so nothing can be proved about the store");
  }
  return decide("not_created", "the path failed before the checkout was submitted and no order create was observed");
}

const AMBIGUOUS_CREATION_OPERATOR_CHECK =
  "Look for an existing order against this run's QA email (and the observed ref id, when there is one) before running this path again. The runner does not submit again, because a duplicate purchase is worse than an unproved path.";

// --- The actual-creation budget ----------------------------------------------
//
// `--max-test-orders` bounds PLANNED PATHS, and it is enforced before the
// browser launches. It never bounded real purchases: the old unconditional
// retry could double them. This bounds ACTUAL CREATIONS, is reserved
// immediately before the submit click rather than reconciled afterwards, and is
// built per call — never module-level, never file-backed — so two runs against
// two targets can never spend each other's budget.
//
// The default is the planned path count, which the runner can now honour by
// construction: a path that submits is never submitted again.
const ORDER_CREATION_BUDGET_EXHAUSTED = "order_creation_budget_exhausted";

// The flag's one definition, deliberately placed on the BUDGET rather than on a
// subcommand. Validating it at the `qa run` entry alone left `qa parity` — which
// reaches `runBrowserTestOrders` by its own route — falling through to the
// silent default this bound exists to remove, and any future browser caller
// would have inherited the same gap. Every path that can create a real order
// builds its budget here, so this is the only place the check cannot be
// bypassed by adding a caller.
//
// Returns the validated limit, or null when the flag was not supplied (the
// budget then defaults to the planned path count).
export function validatedOrderCreationLimit(args = {}) {
  const key = "max-order-creations";
  if (args?.[key] === undefined || args?.[key] === null) return null;
  const raw = String(args[key]).trim();
  const parsed = Number(raw);
  if (!raw || !Number.isInteger(parsed)) {
    throw new Error(`--${key} must be a whole number of real order creations (got ${JSON.stringify(String(args[key]))}).`);
  }
  if (parsed < 0) {
    throw new Error(`--${key} must not be negative (got ${parsed}). It bounds how many real orders this run may create.`);
  }
  if (parsed === 0) {
    throw new Error(`--${key} must be at least 1 (got 0). To place no real orders at all, use --test-order off.`);
  }
  return parsed;
}

function createOrderCreationBudget({ plans = [], args = {} } = {}) {
  const planned = Array.isArray(plans) ? plans.length : 0;
  const requested = validatedOrderCreationLimit(args);
  const limit = requested === null ? Math.max(0, planned) : requested;
  const reservations = [];
  let reserved = 0;
  const record = (context, kind) => {
    reserved += 1;
    reservations.push({
      plan_id: context?.plan_id ?? null,
      kind,
      ordinal: reserved,
      ...(context?.reason ? { reason: context.reason } : {}),
    });
    return reserved;
  };
  return {
    limit,
    get reserved() { return reserved; },
    remaining() { return Math.max(0, limit - reserved); },
    reservationsFor(planIdentifier) {
      return reservations.filter((entry) => entry.plan_id === planIdentifier);
    },
    reserve(context = {}) {
      if (reserved >= limit) {
        const error = new Error([
          `order-creation budget exhausted: ${reserved} of ${limit} real order creation(s) already reserved in this run.`,
          "The run stopped before submitting this checkout rather than creating another order.",
          "Raise --max-order-creations only after accounting for the orders this run already created.",
        ].join(" "));
        error.code = ORDER_CREATION_BUDGET_EXHAUSTED;
        throw error;
      }
      return record(context, context.kind || "submit");
    },
    // Accounting for a creation this runner did not submit itself: a hosted
    // checkout redirect hands the purchase to a platform-owned flow that may
    // create the order out of sight. Refusing after the fact would change
    // nothing, so this records rather than throws.
    consume(context = {}) {
      return record(context, context.kind || "external");
    },
    summary() {
      return { limit, reserved, reservations: reservations.slice() };
    },
  };
}

// --- Read-only recovery for an order that already exists ---------------------
//
// Reloads the receipt the created order already produced and re-runs only the
// checks that READ: the buyer-visible receipt surface, the persisted order
// read-back, and the voucher read-back. It clicks nothing, applies nothing and
// submits nothing. Re-driving an upsell or re-applying a coupon here would
// mutate the very order under inspection, which is a worse bug than the one
// this replaces — so an upsell-action failure is reported as surviving
// recovery rather than re-tested.
async function recoverCreatedOrder({ context, attempt, plan = null, checkoutPage, args = {} }) {
  const order = attempt?.order;
  const checks = [];
  // The per-plan effective args, exactly as the runner computed them for the
  // attempt being recovered. `--test-order tiers` REFUSES a run-level
  // `--apply-coupon` and carries each coupon on its plan instead, so recovering
  // against the run-level flags would find no coupon to re-check, leave
  // `remaining` empty, and clear a coupon blocker nobody re-verified.
  const planArgs = plan ? argsForPlan(args, normalizeTestOrderPlan(plan, args)) : args;
  const receiptUrl = order?.final_url || null;
  if (!context || !receiptUrl) {
    checks.push({
      check: "reload_receipt",
      ok: false,
      reason: receiptUrl ? "no browser context available for a recovery pass" : "no receipt URL was recorded for the created order",
    });
    return { attempts: 0, cleared: false, checks, result: attempt };
  }

  let page = null;
  try {
    page = await context.newPage();
    page.setDefaultTimeout(numberArg(planArgs["browser-timeout"], DEFAULT_BROWSER_TIMEOUT_MS));
    const events = captureCheckoutEvents(page);
    await gotoAndSettle(page, receiptUrl, planArgs);
    checks.push({ check: "reload_receipt", ok: true, reason: "receipt reloaded read-only; no control was clicked and nothing was submitted" });

    // `data_layer` rides along from the first attempt and is deliberately not
    // re-taken here: the SDK remembers reported purchases per browser and
    // drops dl_purchase on a reload of the same receipt, so a fresh reading
    // would say "absent" for an order that reported correctly the first time.
    const recovered = {
      ...order,
      verification: { ...(order.verification || {}) },
      evidence: { ...(order.evidence || {}) },
    };
    const remaining = [];

    // The receipt page's own load re-reads the persisted order. Recovery clears
    // a blocker without buying anything again, so it may only clear on evidence
    // it actually re-read: a read-back that failed, or never happened, is a
    // remaining failure rather than a check nobody counts. Re-deciding against
    // the ORIGINAL attempt's line items would re-assess the receipt using
    // numbers this pass never re-confirmed, which is the dishonest stop the
    // recovery contract exists to forbid.
    const orderRead = lastJsonResponse(events, isAbout(ORDER_DETAIL_RESPONSE_PATTERN, order.ref_id));
    const orderReadOk = Boolean(
      orderRead && orderRead.status >= 200 && orderRead.status < 300 && orderRead.body && typeof orderRead.body === "object",
    );
    if (orderReadOk) {
      recovered.receipt_line_items = extractReceiptLines(orderRead.body);
      recovered.vouchers = extractOrderVouchers(orderRead.body);
      recovered.discount_total = orderDiscountTotal(orderRead.body);
      recovered.verification.order_read_status = orderRead.status;
      checks.push({ check: "order_read_back", ok: true, reason: `persisted order re-read (HTTP ${orderRead.status})` });
    } else {
      const reason = orderRead
        ? `order read-back returned HTTP ${orderRead.status}`
        : "the receipt reload produced no order read-back";
      recovered.verification.order_read_status = orderRead?.status ?? null;
      remaining.push(`persisted order read-back: ${reason}`);
      checks.push({ check: "order_read_back", ok: false, reason });
    }

    // Nothing below may be re-decided without that fresh read-back. Rendered
    // lines only mean something against the persisted lines they are supposed
    // to show, and a voucher read-back is a read of the persisted order by
    // definition. Evidence is still captured; the verdict is not moved.
    const staleReadBack = "not re-assessed: the persisted order was not re-read on this pass, so there is no current persisted evidence to decide against";

    const receiptFailures = order.verification?.receipt_rendering_failures || [];
    if (receiptFailures.length) {
      const rendered = await receiptRenderingEvidence(page);
      recovered.receipt_rendering = rendered;
      recovered.evidence.receipt_rendering = rendered;
      if (!orderReadOk) {
        checks.push({ check: "receipt_rendering", ok: false, reason: staleReadBack });
      } else {
        const assessment = assessReceiptRendering((recovered.receipt_line_items || []).length, rendered);
        recovered.verification.receipt_rendering = assessment;
        if (assessment.required && !assessment.ok) {
          const failure = `buyer-visible receipt line items: ${assessment.reason}`;
          remaining.push(failure);
          recovered.verification.receipt_rendering_failures = [failure];
          checks.push({ check: "receipt_rendering", ok: false, reason: assessment.reason });
        } else {
          delete recovered.verification.receipt_rendering_failures;
          checks.push({ check: "receipt_rendering", ok: true, reason: assessment.reason });
        }
      }
    }

    const requestedCoupon = stringArg(planArgs["apply-coupon"]);
    if (requestedCoupon && order.verification?.coupon && order.verification.coupon.ok !== true) {
      if (!orderReadOk) {
        checks.push({ check: "coupon_read_back", ok: false, reason: staleReadBack });
      } else {
        const couponAssessment = assessCouponApplication(requestedCoupon, {
          vouchers: recovered.vouchers || [],
          totalDiscount: recovered.discount_total,
          lines: recovered.receipt_line_items || [],
          events,
        });
        recovered.verification.coupon = couponAssessment;
        if (!couponAssessment.ok) remaining.push(`coupon ${requestedCoupon}: ${couponAssessment.reason}`);
        checks.push({ check: "coupon_read_back", ok: couponAssessment.ok === true, reason: couponAssessment.reason });
      }
    }

    const upsellFailures = order.verification?.upsell_step_failures || [];
    if (upsellFailures.length) {
      remaining.push(...upsellFailures);
      checks.push({
        check: "upsell_steps",
        ok: false,
        reason: "an upsell-action failure cannot be re-checked read-only; re-clicking the offer would mutate the created order",
      });
    }

    const cleared = remaining.length === 0;
    // An unverified accepted upsell is not a failure recovery can clear, nor
    // one it can re-check: re-reading the order says nothing about which
    // mutation added what. With everything else cleared, the recovered result
    // is the same manual-review shape executeTestOrderPath returns (#505).
    const upsellUnverified = Array.isArray(order.verification?.upsell_unverified) && order.verification.upsell_unverified.length
      ? order.verification.upsell_unverified
      : null;
    if (upsellUnverified) recovered.verification.verified = false;
    return {
      attempts: 1,
      cleared,
      checks,
      result: {
        ...attempt,
        ok: cleared && !upsellUnverified,
        ...(cleared && upsellUnverified ? { upsell_unverified: upsellUnverified } : {}),
        error: cleared ? null : remaining.join("; "),
        order: recovered,
      },
    };
  } catch (error) {
    checks.push({ check: "recovery_pass", ok: false, reason: error instanceof Error ? error.message : String(error) });
    return { attempts: 1, cleared: false, checks, result: attempt };
  } finally {
    await page?.close().catch(() => {});
  }
}

// What the runner concluded about the store, recorded on the assertion whichever
// way the path went. A creation count that only the operator can reconcile by
// counting rows in test_orders[] is not evidence.
function orderCreationEvidence(record) {
  if (!record?.classification) return {};
  return {
    order_creation: {
      classification: record.classification.creation,
      reason: record.classification.reason,
      action: record.action,
      submissions_reserved: record.submissions_reserved ?? 0,
      orders_confirmed_created: record.orders_confirmed_created ?? 0,
      ...(record.rerun_skipped ? { rerun_skipped: record.rerun_skipped } : {}),
      ...(record.classification.ref_id ? { ref_id: record.classification.ref_id } : {}),
      ...(record.classification.creation === "ambiguous" ? { operator_check: AMBIGUOUS_CREATION_OPERATOR_CHECK } : {}),
    },
  };
}

// A created order that was inspected again rather than bought again. Passing
// after recovery must stay distinguishable from passing first time — the same
// property `retryEvidence` carries for the re-run it replaces.
function recoveryEvidence(recovery, firstAttempt) {
  if (!recovery) return {};
  return {
    recovery: {
      attempts: recovery.attempts ?? 0,
      cleared: recovery.cleared === true,
      checks: recovery.checks || [],
      original_error: firstAttempt?.error || firstAttempt?.order?.verification?.error || "order not created",
      original_ref_id: firstAttempt?.order?.ref_id || null,
      note: recovery.cleared === true
        ? "The order was created on the first submit and cleared on a read-only re-inspection. No second order was placed."
        : "The order was created on the first submit and the failure survived a read-only recovery pass. No second order was placed.",
    },
  };
}

// A first attempt that failed and was re-run. Recorded on the assertion whichever
// way the retry went: a path that passed on retry must never be indistinguishable
// from one that passed first time, and a path that failed twice should say so.
function retryEvidence(firstAttempt) {
  if (!firstAttempt) return {};
  return {
    retry: {
      attempts: 2,
      first_attempt_status: firstAttempt.manual_review ? "manual_review" : "failed",
      first_attempt_error:
        firstAttempt.error || firstAttempt.order?.verification?.error || "order not created",
      first_attempt_ref_id: firstAttempt.order?.ref_id || null,
      note: "One retry per path per run. Both orders are in test_orders[].",
    },
  };
}

function testOrderAssertion(page, plan, result, firstAttempt = null, creationRecord = null) {
  // Accepts a plan object or (legacy) a bare path string.
  const id = planId(plan);
  const path = typeof plan === "string" ? plan : plan.path;
  const planEvidence = typeof plan === "object" && plan?.source ? { plan: summarizeTestOrderPlan(plan) } : {};
  const retry = retryEvidence(firstAttempt);
  const creation = orderCreationEvidence(creationRecord);
  const recovery = recoveryEvidence(creationRecord?.recovery, creationRecord?.firstAttempt);

  // A safety stop this runner chose is not a checkout defect, and a supervisor
  // reading the verdict must not be able to confuse the two. It gets its own
  // text and its own evidence key, and it never carries a checkout failure
  // string it did not observe.
  //
  // It is also not a failure at all: nothing was submitted, so this path was
  // never exercised and the checkout was neither proved nor disproved. That is
  // the same shape as the hosted-checkout redirect below — manual_review at
  // warn severity, the vocabulary this runner already uses for a path a human
  // must decide. computeDisposition keeps such a run at
  // `ready_with_exceptions`: the unexercised path is visible in exceptions[]
  // and can never be mistaken for a clean `ready`, but a budget the operator
  // set on purpose no longer reports `blocked` as though the checkout broke.
  if (result.budget_exhausted) {
    return assertion({
      id: `browser-test-order:${id}`,
      family: "browser-test-order",
      page,
      status: STATUS.MANUAL_REVIEW,
      severity: SEVERITY.WARN,
      expected: "test order created through deployed checkout page",
      actual: `stopped before submit: this run's order-creation budget was already spent (${result.error || "budget exhausted"})`,
      evidence: {
        ...planEvidence,
        ...retry,
        ...creation,
        order_creation_budget: {
          limit: result.order_creation_budget?.limit ?? null,
          reserved: result.order_creation_budget?.reserved ?? null,
          exhausted: true,
          note: "A safety stop this runner chose, not evidence that the checkout is broken. Nothing was submitted for this path. Raise --max-order-creations only after accounting for the orders this run already created.",
        },
        steps: result.order?.evidence?.steps,
      },
    });
  }
  if (result.manual_review) {
    return assertion({
      id: `browser-test-order:${id}`,
      family: "browser-test-order",
      page,
      status: STATUS.MANUAL_REVIEW,
      severity: SEVERITY.WARN,
      expected: "test order created through deployed checkout page",
      actual: `hosted checkout redirect observed: ${result.order?.hosted_checkout_url || "(unknown)"}`,
      evidence: {
        ...planEvidence,
        ...retry,
        ...creation,
        hosted_checkout_url: result.order?.hosted_checkout_url || null,
        final_url: redactUrlQuery(result.order?.final_url),
        steps: result.order?.evidence?.steps,
        note: "Hosted checkout flow is platform-owned; verify the hosted completion manually.",
      },
    });
  }
  const failureText = result.error || result.order?.verification?.error || "order not created";
  // An ambiguous creation outcome is not just a failure: an order may exist,
  // and the operator needs to know that before they run the path again by hand.
  const orderMayExist = creationRecord?.classification?.creation === "ambiguous";
  // The order was created and nothing failed, but an accepted upsell could
  // not be checked: its mutation body never loaded and no read-back arrived.
  // Neither proved nor disproved, so a human decides, as for a hosted checkout.
  // The result is not ok (the path is not proven), but nothing failed either.
  // A result that says ok while its order still carries unverified reasons is
  // read the same way: never a pass. No current producer does that (both
  // executeTestOrderPath and recoverCreatedOrder clear ok when an upsell is
  // unverified); this arm stops a future ok-producing path, like the recovery
  // that once promoted an unverified upsell to pass, from doing it silently.
  const orderUnverified = result.order?.verification?.upsell_unverified;
  const upsellUnverified = Array.isArray(result.upsell_unverified) && result.upsell_unverified.length
    ? result.upsell_unverified
    : result.ok && Array.isArray(orderUnverified) && orderUnverified.length ? orderUnverified : null;
  const created = result.ok || Boolean(upsellUnverified);
  return assertion({
    id: `browser-test-order:${id}`,
    family: "browser-test-order",
    page,
    status: created ? (upsellUnverified ? STATUS.MANUAL_REVIEW : STATUS.PASS) : STATUS.FAIL,
    severity: created ? (upsellUnverified ? SEVERITY.WARN : undefined) : SEVERITY.BLOCKER,
    expected: "test order created through deployed checkout page",
    actual: created
      ? upsellUnverified
        ? `${result.order.next_order_id || result.order.ref_id}; ${upsellUnverified.join("; ")}`
        : result.order.next_order_id || result.order.ref_id
      : orderMayExist
        ? `${failureText} — ${creationRecord.action === "stopped" ? "not re-run: " : ""}${creationRecord.classification.reason}. Check for an existing order against this run's QA email before running this path again.`
        : failureText,
    evidence: created
      ? {
          ...planEvidence,
          ...retry,
          ...creation,
          ...recovery,
          ref_id: result.order.ref_id,
          order_number: result.order.next_order_id,
          final_url: redactUrlQuery(result.order.final_url),
          is_test: result.order.is_test,
          line_count: result.order.receipt_line_items.length,
          ...(receiptProofEvidence(result.order) ? { receipt_proof: receiptProofEvidence(result.order) } : {}),
          ...(path === "accept" ? { accepted_upsell_line_present: result.order.verification?.accepted_upsell_line_present } : {}),
          ...(upsellUnverified ? { upsell_unverified: upsellUnverified } : {}),
          ...(result.order.upsell ? { upsell_clicked: result.order.upsell.clicked, upsell_final_url: redactUrlQuery(result.order.upsell.final_url) } : {}),
          ...(result.order.upsell_steps ? { upsell_steps: result.order.upsell_steps.map(summarizeUpsellStep) } : {}),
          ...(result.order.verification?.accepted_upsell_matches ? { accepted_upsell_matches: result.order.verification.accepted_upsell_matches } : {}),
          ...(result.order.verification?.coupon ? { coupon: result.order.verification.coupon } : {}),
          card_last4: result.order.card.last4,
        }
      : {
          ...planEvidence,
          ...retry,
          ...creation,
          ...recovery,
          final_url: redactUrlQuery(result.order?.final_url),
          steps: result.order?.evidence?.steps,
          ...(receiptProofEvidence(result.order) ? { receipt_proof: receiptProofEvidence(result.order) } : {}),
          ...(result.order?.verification?.coupon ? { coupon: result.order.verification.coupon } : {}),
          events: result.events,
        },
  });
}

// When a response's headers arrived, in epoch milliseconds, or null.
function mutationRespondedAt(response) {
  try {
    const timing = response.request().timing();
    const at = timing.startTime + timing.responseStart;
    return Number.isFinite(at) && timing.startTime > 0 && timing.responseStart >= 0 ? at : null;
  } catch {
    return null;
  }
}

// The Playwright Request a response answers, kept under a symbol key so it
// never reaches serialized evidence (JSON and the sanitized event log skip
// it). Playwright hands every listener the same Request object for one
// request, and a different one for each request, even to the same URL: an
// upsell step matches its own mutation's late body by this identity (#505).
//
// A redirect gives each hop a new Request, so the identity is the request
// that started the chain (followed back through redirectedFrom()): every hop
// of one redirected POST carries the same identity, and two POSTs never do
// (#516).
const REQUEST_IDENTITY = Symbol("campaigns-os.request-identity");

function responseRequest(response) {
  try {
    return redirectChainRoot(response.request());
  } catch {
    return null;
  }
}

// Walks back to the chain's first request. A visited set ends the walk on any
// chain, however long, so every hop of one chain reports the same root.
function redirectChainRoot(request) {
  let root = request || null;
  const visited = new Set();
  while (root && typeof root.redirectedFrom === "function" && !visited.has(root)) {
    visited.add(root);
    const previous = root.redirectedFrom();
    if (!previous) break;
    root = previous;
  }
  return root;
}

// A 3xx hop the browser follows: it names a Location, and the chain's answer
// is a later hop's response. A 3xx with no Location is a final response.
function isFollowedRedirect(response) {
  try {
    const status = response.status();
    return status >= 300 && status < 400 && Boolean(response.headers()?.location);
  } catch {
    return false;
  }
}

// When the browser started a response's request, in epoch milliseconds (the
// same clock as Date.now()), or null when Playwright does not report it. For a
// redirected request this is when its chain's first hop started.
function responseRequestStartedAt(response) {
  try {
    const startTime = responseRequest(response).timing().startTime;
    return Number.isFinite(startTime) && startTime > 0 ? startTime : null;
  } catch {
    return null;
  }
}

function captureCheckoutEvents(page, tracking = null) {
  const events = { requests: [], responses: [], failed: [], console: [], pageErrors: [], navigations: [] };
  const interesting = /\/api\/v1\/(?:orders|upsells|carts)\/?|\/transactions|spreedly|campaigns\.apps/i;
  const isMainFrame = (frame) => typeof page.mainFrame !== "function" || frame === page.mainFrame();
  page.on("request", (request) => {
    if (!interesting.test(request.url())) return;
    // Tracking equality reads the create body before it is summarized below.
    if (tracking && ORDER_CREATE_RESPONSE_PATTERN.test(request.url()) && request.method() === "POST") {
      try {
        tracking.onCreateRequest(() => request.postData());
      } catch {
        // The order is never held up by a tracking read.
      }
    }
    events.requests.push({
      method: request.method(),
      url: request.url(),
      postData: summarizeRequestPostData(request.postData()),
    });
  });
  // Nothing awaits this listener, so its body read stays unbounded: an entry
  // lands whenever its body finishes loading, and waitForLateOrderEvidence
  // polls for it. A bound here would record a slow but successful order body
  // as null for good, and the order would read as not created.
  page.on("response", async (response) => {
    // A redirected chain is logged by where it started, so its final hop is
    // captured even when it answers from a URL this filter would not match
    // (#516): the late-body search finds it by request identity.
    const request = responseRequest(response);
    let chainUrl = null;
    let hopMethod = null;
    try {
      chainUrl = request?.url() ?? null;
      // A redirected POST can end in a GET.
      hopMethod = response.request().method();
    } catch { /* identity only */ }
    // Tracking: a script the page received is scanned for page-script
    // attribution calls, and an accepted create marks the post-order point.
    let orderSource = null;
    if (tracking) {
      try {
        const method = response.request().method();
        if (response.request().resourceType() === "script") tracking.onScriptResponse(response);
        if (method === "POST" && ORDER_CREATE_RESPONSE_PATTERN.test(response.url())) {
          tracking.onCreateResponseStatus(response.status());
          orderSource = "create_response";
        } else if (method === "GET" && ORDER_DETAIL_RESPONSE_PATTERN.test(response.url())) {
          orderSource = "readback";
        }
        if (orderSource && !(response.status() >= 200 && response.status() < 300)) orderSource = null;
      } catch {
        orderSource = null;
        try { tracking.onListenerError("response"); } catch { /* never breaks the order */ }
      }
    }
    if (!interesting.test(response.url()) && !(chainUrl && interesting.test(chainUrl))) return;
    // Taken before the body read: an entry lands in the log when its body
    // finishes, so its position says nothing about when it was requested.
    const requestStartedAt = responseRequestStartedAt(response);
    // Equality on the in-memory body, before summarizeResponseBody. For an
    // order response the observer starts the read itself (through its
    // observeRead) before anything awaits it, so a body still in flight when
    // the attempt's observation is taken is a failed extractor there, never a
    // pass. The log entry awaits that same read.
    let bodyRead = null;
    const readBody = () => {
      bodyRead ??= readJsonResponseBodyWhenLoaded(response);
      return bodyRead;
    };
    if (orderSource) {
      try { tracking.orderResponseBody(orderSource, readBody); } catch { /* never breaks the order */ }
    }
    const entry = {
      status: response.status(),
      method: hopMethod,
      url: response.url(),
      request_started_at: requestStartedAt,
      body: await readBody(),
    };
    if (request) entry[REQUEST_IDENTITY] = request;
    events.responses.push(entry);
  });
  page.on("requestfailed", (request) => {
    if (!interesting.test(request.url())) return;
    events.failed.push({ method: request.method(), url: request.url(), failure: request.failure()?.errorText || "request failed" });
  });
  page.on("framenavigated", (frame) => {
    try {
      if (typeof page.mainFrame === "function" && frame !== page.mainFrame()) return;
      events.navigations.push({ url: redactUrlQuery(frame.url()) });
    } catch {
      // Navigation evidence is diagnostic only; never break the order path.
    }
  });
  if (tracking) {
    // Tracking hops: a second listener beside the one above. Whether a hop
    // committed a new document is read only from the browser itself:
    // Playwright's main frame emits "navigated" with `newDocument` for a
    // document commit and without it for a same-document one, synchronously
    // just before "framenavigated" (pinned against the installed Playwright
    // in qa-tracking-params-hardening.test.mjs). It is an internal emitter;
    // where a page has none, every hop reads history. The signal is only held
    // here and handed to the observer with its hop.
    let commit = null;
    try {
      const emitter = typeof page.mainFrame === "function" ? page.mainFrame()?._eventEmitter : null;
      if (emitter && typeof emitter.on === "function") {
        emitter.on("navigated", (event) => {
          commit = event && !event.error ? { url: String(event.url), newDocument: Boolean(event.newDocument) } : null;
        });
      }
    } catch {
      // No signal: every hop reads history.
    }
    page.on("framenavigated", (frame) => {
      try {
        if (!isMainFrame(frame)) return;
        const signal = commit;
        commit = null;
        tracking.onFrameNavigated(frame.url(), signal);
      } catch {
        // The observer records the missed hop as a gap.
        try { tracking.onListenerError("hop"); } catch { /* never breaks the order */ }
      }
    });
    page.on("domcontentloaded", () => {
      try { tracking.readDocument(page, { awaited: false }); } catch { /* never breaks the order */ }
    });
    attachCreateResponseTap(page, tracking);
  }
  page.on("console", (message) => {
    if (["error", "warning"].includes(message.type())) events.console.push({ type: message.type(), text: trim(message.text()) });
  });
  page.on("pageerror", (error) => events.pageErrors.push(trim(error.message)));
  return events;
}

// The order create's response body for the tracking echo, read in memory
// before the page can leave it: the SDK navigates as soon as the create
// answers, and a body read after that navigation finds nothing. Only order
// responses are paused, at the response stage, and every one is continued
// unchanged; no request is added and nothing is persisted from the body.
// An accepted create is held at most TRACKING_ADDED_BOUND_MS, whatever the
// body read does: the observer's read is itself bounded by the attempt's
// remaining tracking budget (an overrun records the extractor as failed),
// and the timer here continues the response even if that bound misbehaves.
function attachCreateResponseTap(page, tracking) {
  let session = null;
  const onPaused = (event) => {
    let continued = false;
    let timer = null;
    const proceed = () => {
      if (continued) return;
      continued = true;
      clearTimeout(timer);
      session.send("Fetch.continueRequest", { requestId: event.requestId }).catch(() => {});
    };
    try {
      const status = Number(event.responseStatusCode);
      const isAcceptedCreate = event.request?.method === "POST"
        && ORDER_CREATE_RESPONSE_PATTERN.test(String(event.request?.url || ""))
        && status >= 200 && status < 300;
      if (!isAcceptedCreate) {
        proceed();
        return;
      }
      timer = setTimeout(proceed, TRACKING_ADDED_BOUND_MS);
      const readBody = () => session.send("Fetch.getResponseBody", { requestId: event.requestId }).then((read) => {
        const text = read?.base64Encoded ? Buffer.from(String(read.body || ""), "base64").toString("utf8") : read?.body;
        return parseMaybeJson(redactSensitive(text));
      });
      Promise.resolve(tracking.tapCreateResponse(readBody)).catch(() => {}).finally(proceed);
    } catch {
      proceed();
    }
  };
  // The session setup is itself a read the observer holds, like every other
  // asynchronous step that feeds a tracking row.
  try {
    return tracking.attachTap(async () => {
      session = await page.context().newCDPSession(page);
      session.on("Fetch.requestPaused", onPaused);
      await session.send("Fetch.enable", { patterns: [{ urlPattern: "*/api/v1/orders*", requestStage: "Response" }] });
    });
  } catch {
    return Promise.resolve();
  }
}

// Playwright's response.text() waits for the body to finish loading. A page
// that navigates away as soon as the headers land (an SDK that reads only the
// status before redirecting) can leave that wait pending forever. Only a
// caller that blocks the run on the body needs a bound: the upsell mutation
// read in clickUpsellPath. There the body is evidence, not the proof of the
// response, so an unread body is reported as null after a short bound instead
// of hanging the order run. Playwright has no way to cancel a pending body
// read; the abandoned read is a protocol callback, not a socket this process
// owns, and it is released when the run closes the browser context.
const RESPONSE_BODY_READ_TIMEOUT_MS = 3000;

// For callers that nothing awaits (the checkout event listener): a late body
// still arrives, and a body that never loads just never records an entry.
async function readJsonResponseBodyWhenLoaded(response) {
  const text = await Promise.resolve().then(() => response.text()).catch(() => null);
  return parseMaybeJson(redactSensitive(text));
}

// Callers that block on the read always get the fixed bound; only the test
// hook picks a shorter one.
async function readJsonResponseBody(response) {
  return readJsonResponseBodyWithin(response, RESPONSE_BODY_READ_TIMEOUT_MS);
}

async function readJsonResponseBodyWithin(response, timeoutMs) {
  return (await readJsonResponseBodyBounded(response, timeoutMs)).body;
}

// The bounded read, with a record of how it ended. `timed_out` is true only
// when the bound fired while the read was still pending, never when the read
// failed or returned nothing: a caller must be able to tell "the body was not
// read in time" (the mutation may still have succeeded) from "the body was
// read". `waited_ms` covers the read alone.
async function readJsonResponseBodyBounded(response, timeoutMs) {
  // A missing, zero or unbounded value would reintroduce the hang.
  if (!(Number.isFinite(timeoutMs) && timeoutMs > 0)) timeoutMs = RESPONSE_BODY_READ_TIMEOUT_MS;
  const started = Date.now();
  const TIMED_OUT = Symbol("timed out");
  const READ_FAILED = Symbol("read failed");
  let timer = null;
  const bounded = new Promise((resolve) => { timer = setTimeout(() => resolve(TIMED_OUT), timeoutMs); });
  const read = Promise.resolve()
    .then(() => response.text())
    .catch(() => READ_FAILED);
  try {
    const text = await Promise.race([read, bounded]);
    const timedOut = text === TIMED_OUT;
    const body = timedOut || text === READ_FAILED ? null : parseMaybeJson(redactSensitive(text));
    const outcome = timedOut ? "timed_out" : text === READ_FAILED ? "read_failed" : body === null || typeof body !== "object" ? "invalid_body" : "available";
    return {
      body,
      outcome,
      timed_out: timedOut,
      waited_ms: Date.now() - started,
      bound_ms: timeoutMs,
    };
  } finally {
    clearTimeout(timer);
  }
}

function lastJsonResponse(events, matches) {
  return events.responses.findLast((response) => (
    matches(response) && response.body && typeof response.body === "object" && !Array.isArray(response.body)
  )) || null;
}

// A persisted exit: every URL is origin+path; bodies are summarized; then
// every string and key goes through the persisted-value projection.
function sanitizedEvents(events) {
  return redactPersisted({
    requests: events.requests.slice(-20).map((request) => ({ ...request, url: redactUrlQuery(request.url) })),
    responses: events.responses.slice(-20).map((response) => ({
      status: response.status,
      ...(response.method ? { method: response.method } : {}),
      url: redactUrlQuery(response.url),
      body: summarizeResponseBody(response.body, { status: response.status }),
    })),
    failed: events.failed.slice(-20).map((failure) => ({ ...failure, url: redactUrlQuery(failure.url), failure: redactUrlQueriesInText(failure.failure) })),
    // Console and page-error text can quote URLs; their queries are dropped.
    console: events.console.slice(-20).map((entry) => ({ ...entry, text: redactUrlQueriesInText(entry.text) })),
    pageErrors: events.pageErrors.slice(-20).map((text) => redactUrlQueriesInText(text)),
    navigations: (events.navigations || []).slice(-20).map((navigation) => ({
      url: redactUrlQuery(navigation.url),
    })),
  });
}

function summarizeRequestPostData(value) {
  if (typeof value !== "string" || !value.trim()) return null;
  try {
    const parsed = JSON.parse(value);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return "[redacted-request-body]";
    return {
      redacted: true,
      keys: Object.keys(parsed).sort(),
      ...(Array.isArray(parsed.lines) ? { line_count: parsed.lines.length } : {}),
      ...(parsed.currency ? { currency: parsed.currency } : {}),
    };
  } catch {
    return "[redacted-request-body]";
  }
}

const RESPONSE_BODY_MARKER = "[redacted-response-body]";

function summarizeResponseBody(body, { status = null } = {}) {
  if (body === null || body === undefined) return null;
  // Raw body content (text, an array, a bare scalar) is never persisted.
  if (typeof body !== "object" || Array.isArray(body)) return RESPONSE_BODY_MARKER;
  return {
    ...(body.number ? { number: body.number } : {}),
    ...(body.ref_id ? { ref_id: body.ref_id } : {}),
    ...(body.is_test !== undefined ? { is_test: body.is_test } : {}),
    ...(body.total_incl_tax ? { total_incl_tax: body.total_incl_tax } : {}),
    ...(body.currency ? { currency: body.currency } : {}),
    ...(body.checkout_url ? { checkout_url: redactUrlQuery(body.checkout_url) } : {}),
    ...(Array.isArray(body.lines) ? { lines: extractReceiptLines(body) } : {}),
    ...(body.detail ? { detail: redactPersisted(body.detail) } : {}),
    // A rejected request names its reason here (for example the
    // duplicate-order refusal). Kept only on an error response, so a
    // successful create never carries payment_details into evidence.
    ...(Number(status) >= 400 && typeof body.payment_details === "string"
      ? { payment_details: redactUrlQueriesInText(trim(body.payment_details).slice(0, 300)) }
      : {}),
  };
}

async function clickVisibleControlByText(page, pattern, { within = null } = {}) {
  const root = within ? page.locator(within) : page;
  // Never a wallet button, nor the box around one: a press lands in its middle.
  const controls = root.locator(["button", "a", '[role="button"]', 'input[type="submit"]', 'input[type="button"]', 'div[class*="button"]', 'div[class*="btn"]']
    .map((control) => `${control}:visible${NOT_WALLET}:not(:has([data-next-express-checkout], [data-next-express]))`).join(", "));
  const count = await controls.count();
  for (let index = 0; index < count; index += 1) {
    const control = controls.nth(index);
    const text = trim((await control.innerText().catch(() => "")) || (await control.getAttribute("value").catch(() => "")));
    if (!pattern.test(text)) continue;
    const perpetual = await scrollControlIntoView(control);
    await clickControl(control, { timeout: 8000, forceFallback: false, perpetual });
    return true;
  }
  throw new Error(`No visible control matched ${pattern}`);
}

function parseMaybeJson(text) {
  if (typeof text !== "string" || !text.trim()) return null;
  try {
    return JSON.parse(text);
  } catch {
    return trim(text).slice(0, 1000);
  }
}

function redactSensitive(value) {
  if (typeof value !== "string") return value ?? null;
  return value
    .replace(/"number"\s*:\s*"\d{12,19}"/g, '"number":"[redacted-card]"')
    .replace(/"verification_value"\s*:\s*"[^"]+"/g, '"verification_value":"[redacted-cvv]"')
    .replace(/"card_token"\s*:\s*"[^"]+"/g, '"card_token":"[redacted-token]"')
    .replace(/01[A-Z0-9]{24}/g, "[redacted-token]");
}

async function visibleErrorText(page) {
  const messages = await page.locator('.next-error-label:visible, [class*="error"]:visible, [class*="alert"]:visible')
    .evaluateAll((elements) => elements.map((element) => element.textContent?.replace(/\s+/g, " ").trim()).filter(Boolean).slice(0, 10))
    .catch(() => []);
  return messages.join("; ") || "order request not observed";
}

async function fillByField(page, field, value, options = {}) {
  const locator = page.locator(checkoutFieldSelector(field)).first();
  if (!await fieldUsable(locator, options)) {
    if (options.optional) return false;
    throw new Error(`Missing checkout field: ${field}`);
  }
  // Optional fields are best-effort: a field that reports visible but cannot
  // accept input (covered by a collapsed section, disabled by the funnel's
  // billing toggle) must not eat the step budget with a full default wait —
  // the focusing click included.
  await locator.click(options.optional ? { timeout: 3000 } : requiredActionTimeout(options)).catch(() => {});
  if (options.optional) {
    return locator.fill(value, { timeout: 3000 }).then(() => true).catch(() => false);
  }
  await locator.fill(value, requiredActionTimeout(options));
  return true;
}

// Required checkout actions are bounded so one stuck field fails as that field
// rather than as an anonymous step timeout. Never LOOSER than Playwright's own
// 30s default: a caller-supplied budget only ever tightens the ceiling, so this
// cannot make a slow-but-working funnel wait longer than it does today.
const MAX_REQUIRED_ACTION_TIMEOUT_MS = 30000;
function requiredActionTimeout(options = {}) {
  const budget = options.actionTimeoutMs;
  if (!Number.isFinite(budget) || budget <= 0) return {};
  return { timeout: Math.min(budget, MAX_REQUIRED_ACTION_TIMEOUT_MS) };
}

async function selectByField(page, field, value, options = {}) {
  const locator = page.locator(checkoutFieldSelector(field)).first();
  // The SDK can mount a required select (country) after it reports ready. Give
  // it the SDK-ready allowance, inside the step's own budget, to appear.
  if (!options.optional) {
    const budget = Number.isFinite(options.actionTimeoutMs) && options.actionTimeoutMs > 0 ? options.actionTimeoutMs : Infinity;
    await locator.waitFor({ state: "attached", timeout: Math.min(SDK_DISPLAY_READY_TIMEOUT_MS, budget) }).catch(() => {});
  }
  if (!await fieldUsable(locator, options)) {
    if (options.optional) return false;
    throw new Error(`Missing checkout select: ${field}`);
  }
  if (options.optional) {
    return locator.selectOption(value, { timeout: 3000 }).then(() => true).catch(() => false);
  }
  await locator.selectOption(value, requiredActionTimeout(options));
  return true;
}

// SDK 0.5's card.expiry is one text input, typed as "MM / YY" (the SDK's own
// prompt; its parser also takes "MM/YY" and "MM/YYYY"). A page showing that
// input and no month select gets it typed. Every other page selects month and
// year as before.
async function fillCardExpiry(page, month, year) {
  const expiry = page.locator(checkoutFieldSelector("cc-expiry")).first();
  const monthSelect = page.locator(checkoutFieldSelector("exp-month")).first();
  if (!await fieldUsable(monthSelect, { onlyVisible: true }) && await fieldUsable(expiry)) {
    await expiry.fill(`${String(month).padStart(2, "0")} / ${String(year).slice(-2)}`);
    return;
  }
  await selectByField(page, "exp-month", month);
  await selectYear(page, year);
}

async function selectYear(page, value) {
  const locator = page.locator(checkoutFieldSelector("exp-year")).first();
  await locator.waitFor({ state: "visible" });
  const options = await locator.locator("option").evaluateAll((elements) => elements.map((option) => ({ value: option.value, text: option.textContent?.trim() })));
  const match = options.find((option) => option.value === value || option.text === value)
    || options.find((option) => option.value && !/year/i.test(option.text || ""));
  if (!match?.value) throw new Error("No usable expiration year option found.");
  await locator.selectOption(match.value);
}

async function fieldUsable(locator, options = {}) {
  const count = await locator.count().catch(() => 0);
  if (!count) return false;
  if (options.onlyVisible) return locator.isVisible().catch(() => false);
  await locator.waitFor({ state: "visible", timeout: 10000 }).catch(() => {});
  return locator.isVisible().catch(() => false);
}

// The Campaign Cart SDK drops or hides the state select for a country that has
// none (GB, DE). A US address (the ISO code the checkout's country select holds,
// or --test-country when that cannot be read) keeps the required wait-and-fail;
// any other country fills the select once it is shown and enabled, waiting the
// optional-field 3 s for the SDK's re-render after the country change, and
// skips it otherwise.
async function provinceShownForCountry(page, country) {
  const selected = await page.locator(checkoutFieldSelector("country")).first().inputValue({ timeout: 3000 }).catch(() => "");
  if (String(selected || country).toUpperCase() === "US") return true;
  return page.locator(checkoutFieldSelector("province")).first().and(page.locator(":enabled"))
    .waitFor({ state: "visible", timeout: 3000 }).then(() => true, () => false);
}

async function billingFieldsCollapsed(page) {
  const locator = page.locator(checkoutFieldSelector("billing-fname")).first();
  if (!await locator.count().catch(() => 0)) return false;
  if (!await locator.isVisible().catch(() => false)) return true;
  return locator.evaluate((element) => {
    for (let current = element; current; current = current.parentElement) {
      const ariaHidden = current.getAttribute("aria-hidden");
      if (current.hidden || current.inert || (ariaHidden !== null && ariaHidden.toLowerCase() !== "false")) return true;
      if (current.classList.contains("billing-form-collapsed")) return true;
      const style = current.ownerDocument.defaultView.getComputedStyle(current);
      if (style.display === "none" || style.visibility === "hidden" || style.pointerEvents === "none") return true;
    }
    return false;
  }).catch(() => false);
}

async function settleAddressAutocomplete(page) {
  await page.waitForTimeout(750);
  const suggestion = page.locator(".pac-item, .pac-container .pac-item, [role=option]").first();
  if (await suggestion.count().catch(() => 0) && await suggestion.isVisible().catch(() => false)) {
    await suggestion.click({ timeout: 5000 }).catch(() => {});
    await page.waitForTimeout(500);
  }
}

// Some funnels progressively disclose city/province/postal only after real
// keystrokes land in address1 (predictive-address UIs listen for key events,
// which locator.fill() does not synthesize). When the city field exists but
// stays hidden after a plain fill, re-enter address1 with typed keystrokes and
// wait for the disclosure — generic behavior, no funnel-specific hooks.
async function revealProgressiveLocationFields(page, address1) {
  const city = page.locator(checkoutFieldSelector("city")).first();
  if (!await city.count().catch(() => 0)) return;
  if (await city.isVisible().catch(() => false)) return;
  const input = page.locator(checkoutFieldSelector("address1")).first();
  await input.click().catch(() => {});
  await input.fill("").catch(() => {});
  await input.pressSequentially(address1, { delay: 25 }).catch(() => {});
  // Dismiss only a predictive-address dropdown the keystrokes opened; a global
  // Escape could close unrelated modals/drawers the funnel has open.
  const suggestions = page.locator(".pac-container, [role=listbox]").first();
  if (await suggestions.isVisible().catch(() => false)) {
    await input.press("Escape").catch(() => {});
  }
  await city.waitFor({ state: "visible", timeout: 5000 }).catch(() => {});
}

async function closeAddressAutocomplete(page) {
  const close = page.locator(".pac-close-button").first();
  if (await close.count().catch(() => 0) && await close.isVisible().catch(() => false)) {
    await close.click({ force: true }).catch(() => {});
  }
}

function testOrderPaths(mode, topologies = [], args = {}) {
  const normalized = String(mode || "off").toLowerCase();
  // `common` (also the bare `--test-order` flag, which parses to boolean true)
  // is the default: every actual terminal path when they fit under the flood
  // cap, otherwise the sample plus one decline path per uncovered offer page.
  // `full` is the explicit opt-in for every actual terminal path.
  if (isCommonTestOrderMode(normalized)) return commonOrderPathPlan(topologies, args).paths;
  if (normalized === "full") return fullTestOrderPaths(resolvePrimaryTestOrderTopology(topologies));
  if (normalized === "both") return ["accept", "decline"];
  if (["checkout", "accept", "decline"].includes(normalized)) return [normalized];
  if (/^(accept|decline)(-(accept|decline))+$/.test(normalized)) return [normalized];
  throw new Error(`Unknown --test-order mode: ${mode}`);
}

function resolvePrimaryTestOrderTopology(topologies = []) {
  const checkout = findPaymentPage(topologies);
  const topology = (topologies || []).find((candidate) => (candidate?.pages || []).includes(checkout)) || { pages: [] };
  return resolveTestOrderTopology(topology, checkout);
}

// --- Spec-driven order planning (--test-order tiers) ---
// Every planned order is a plan object: the ladder path plus the effective
// per-order --select-package / --apply-coupon values. Operator modes produce
// plans that carry the run-global flags unchanged, so the strict-selection and
// coupon read-back machinery is shared verbatim. `tiers` derives the plans
// from what the CampaignSpec itself declares on the checkout page:
//
//   tiers          one strict-selection checkout baseline per declared selector
//                  tier, plus one checkout order per declared coupon code
//   tiers:common   every declared tier crossed with the common path shapes
//   tiers:full     every declared tier crossed with the full set of actual
//                  terminal paths — single-run tier×path coverage
//
// Coupon plans stay single checkout orders on the default selection: coupon
// proof is persisted-order read-back and does not need upsell traversal.
// The --max-test-orders flood guard applies to the expanded plan count.
function testOrderPlans(mode, topologies = [], args = {}, options = {}) {
  const normalized = String(mode || "off").toLowerCase();
  const tiersMatch = /^tiers(?::(checkout|common|full))?$/.exec(normalized);
  if (tiersMatch) return specTierPlans(topologies, args, tiersMatch[1] || "checkout", options);
  const selectPackage = stringArg(args["select-package"]);
  const applyCoupon = stringArg(args["apply-coupon"]);
  const checkoutPage = findPaymentPage(topologies);
  const topologyPlan = resolvePrimaryTestOrderTopology(topologies);
  return testOrderPaths(mode, topologies, args).map((path) => ({
    path,
    select_package: selectPackage,
    apply_coupon: applyCoupon,
    checkout_page: checkoutPage,
    topology_plan: topologyPlan,
  }));
}

function specTierPlans(topologies, args, variant, { warn = (line) => process.stderr.write(`${line}\n`) } = {}) {
  if (stringArg(args["apply-coupon"])) {
    throw new Error("--test-order tiers derives coupon codes from the CampaignSpec; drop --apply-coupon or use an explicit mode (common/full/...) with it.");
  }
  // `--select-package <ref[:qty],...>` narrows a tiers run to the listed
  // declared tiers (exact `ref` / `ref:qty` identities) instead of iterating
  // every tier; coupon plans are not tiers and are unaffected.
  const narrowTo = selectorTierNarrowing(args["select-package"]);
  const declaredIdentities = new Set();
  const bumpRefs = new Set();
  // Narrowed tiers that matched only on a checkout page this run cannot drive
  // (secondary funnel, no resolvable URL): the refusal names them instead of
  // the generic "nothing to iterate".
  const undrivableMatches = [];
  // Every funnel's checkout page contributes plans, and each plan carries the
  // checkout page that declares its tier/coupon so the runner drives THAT
  // page — strict-selecting a ref on a checkout that doesn't render it would
  // fail for the wrong reason. A later funnel's checkout with declarations
  // but no resolvable URL cannot be driven; it is warned about, not dropped
  // silently.
  const primary = findPaymentPage(topologies);
  if (!primary) {
    throw new Error("--test-order tiers requires a CampaignSpec-driven run with a checkout page; this spec/topology has no checkout page to derive tiers or coupons from (non-packet --site runs have none by design).");
  }
  const plans = [];
  // Every Checkout of every funnel: split-test paths in one funnel each reach
  // their own (#641). A multi-step path declares its cart on the select page or
  // first step, not on the Checkout, so tiers and bumps are read from every
  // page of the path; coupons from the pages the runner fills (steps and the
  // Checkout), since a select page is left before any form is filled.
  const paymentPages = (Array.isArray(topologies) ? topologies : [])
    .flatMap((topology) => paymentPagesForTopology(topology).map((checkoutPage) => ({ topology, checkoutPage })));
  for (const { topology, checkoutPage } of paymentPages) {
    const pathPages = checkoutPathPages(topology, checkoutPage);
    const declaredTiers = uniqueTiers(pathPages.flatMap((page) => declaredSelectorTiers(page)));
    const bumps = [...new Set(pathPages.flatMap((page) => declaredOrderBumps(page)))];
    if (bumps.length) {
      warn(`[qa:test-order] checkout page "${checkoutPage.page_id || checkoutPage.label || "(unnamed)"}" declares order bump package(s) ${bumps.join(", ")} (is_order_bump or is_upsell) — not planned as selector tiers; bump coverage comes from --cart.`);
    }
    for (const tier of declaredTiers) declaredIdentities.add(selectorTierIdentity(tier));
    for (const ref of bumps) bumpRefs.add(ref);
    const tiers = narrowTo ? declaredTiers.filter((tier) => narrowTo.has(selectorTierIdentity(tier))) : declaredTiers;
    const coupons = mergeDeclaredCoupons(pathPages
      .filter((page) => page === checkoutPage || isCheckoutStepTopologyPage(page))
      .map((page) => declaredCheckoutCoupons(page)));
    if (!tiers.length && !coupons.length) continue;
    if (checkoutPage !== primary && !checkoutPage.url) {
      if (narrowTo && tiers.length) {
        undrivableMatches.push({
          page: checkoutPage.page_id || checkoutPage.label || "(unnamed)",
          identities: tiers.map((tier) => selectorTierIdentity(tier)),
        });
      }
      const declared = [
        ...(tiers.length ? [`tier(s) ${tiers.map((tier) => tier.ref).join(", ")}`] : []),
        ...(coupons.length ? [`coupon(s) ${coupons.map((coupon) => coupon.code).join(", ")}`] : []),
      ].join(" and ");
      warn(`[qa:test-order] checkout page "${checkoutPage.page_id || checkoutPage.label || "(unnamed)"}" declares ${declared} but has no resolvable URL — not covered by this run; fix the page URL/base-url to prove them.`);
      continue;
    }
    // Path shapes come from this checkout's own funnel: crossing tier plans
    // with another funnel's topology would plan unwalkable paths.
    const resolvedTopology = resolveTestOrderTopology(topology, checkoutPage);
    const paths = variant === "common"
      ? testOrderCommonPaths([topology])
      : variant === "full"
        ? fullTestOrderPaths(resolvedTopology)
        : ["checkout"];
    // Plans on the primary checkout keep bare ids (single-funnel specs stay
    // byte-identical); other funnels' plans are qualified by page id so the
    // same ref/code declared on two checkouts cannot collide.
    const qualifier = checkoutPage === primary ? "" : `#${checkoutPage.page_id || checkoutPage.label || "checkout"}`;
    for (const tier of tiers) {
      for (const path of paths) {
        plans.push({
          path,
          select_package: selectorTierIdentity(tier),
          apply_coupon: null,
          checkout_page: checkoutPage,
          topology_plan: resolvedTopology,
          id_qualifier: qualifier,
          source: {
            type: "selector_tier",
            ref: tier.ref,
            ...(tier.quantity === 1 ? {} : { quantity: tier.quantity }),
            declared_by: tier.declared_by,
            ...(qualifier ? { checkout_page_id: checkoutPage.page_id || checkoutPage.label || null } : {}),
          },
        });
      }
    }
    for (const coupon of coupons) {
      plans.push({
        path: "checkout",
        select_package: null,
        apply_coupon: coupon.code,
        checkout_page: checkoutPage,
        topology_plan: resolvedTopology,
        id_qualifier: qualifier,
        source: {
          type: "declared_coupon",
          code: coupon.code,
          surfaces: coupon.surfaces,
          ...(qualifier ? { checkout_page_id: checkoutPage.page_id || checkoutPage.label || null } : {}),
        },
      });
    }
  }
  // Every listed identity must name a declared tier: a list that is only
  // partly declared would run the matched tiers and quietly skip the rest,
  // and the verdict would read as proof of a tier that was never driven.
  const unmatched = narrowTo ? [...narrowTo].filter((identity) => !declaredIdentities.has(identity)) : [];
  if (unmatched.length) {
    // An unmatched identity whose ref is a declared bump row is the name the
    // operator just saw in the bump warning: say why it is not a tier rather
    // than letting "not a selector tier" read as "unknown ref".
    const namedBumps = unmatched.filter((identity) => bumpRefs.has(identity.split(":")[0]));
    throw new Error([
      `--select-package ${unmatched.join(",")}: ${unmatched.length === 1 ? "is not a selector tier" : "are not selector tiers"} the CampaignSpec declares${declaredIdentities.size ? ` (declared tiers: ${[...declaredIdentities].join(", ")}` : " (no tiers declared"}${bumpRefs.size ? `; order bump ref(s) excluded from tiers: ${[...bumpRefs].join(", ")}` : ""}).`,
      ...(namedBumps.length ? [`${namedBumps.join(",")} ${namedBumps.length === 1 ? "is an order bump (is_order_bump or is_upsell)" : "are order bumps (is_order_bump or is_upsell)"}, an add-on to a selected tier, not a tier; bump coverage comes from --cart.`] : []),
      "Name declared tiers only, as ref or ref:qty, or drop --select-package to iterate every tier.",
    ].join(" "));
  }
  if (!plans.length && undrivableMatches.length) {
    throw new Error([
      `--select-package ${undrivableMatches.flatMap((match) => match.identities).join(",")}: ${undrivableMatches.length === 1 && undrivableMatches[0].identities.length === 1 ? "names a tier declared only on" : "name tiers declared only on"} ${undrivableMatches.map((match) => `checkout page "${match.page}"`).join(" and ")}, which ${undrivableMatches.length === 1 ? "has" : "have"} no resolvable URL — nothing this run can drive.`,
      "Fix that page's URL/base-url to prove the tier, or name a tier the primary checkout declares.",
    ].join(" "));
  }
  if (!plans.length) {
    throw new Error([
      "--test-order tiers found nothing to iterate: no CampaignSpec checkout page declares selector-tier packages or an enabled exit_intent/promo_code_input offer code.",
      "Use --test-order common/full, or drive explicit refs with --select-package / --apply-coupon.",
    ].join(" "));
  }
  return plans;
}

// A tier's identity is the strict-selection value it is driven with: bare
// `ref` at purchase quantity 1, `ref:qty` for a repeated-ref multiplier.
function selectorTierIdentity(tier) {
  return tier.quantity === 1 ? tier.ref : `${tier.ref}:${tier.quantity}`;
}

// `--select-package 1,1:2` under a tiers mode → the set of tier identities to
// keep. `ref:1` normalises to `ref` so both spellings name the same tier.
function selectorTierNarrowing(value) {
  const raw = stringArg(value);
  if (!raw) return null;
  const identities = raw.split(",").map((item) => item.trim()).filter(Boolean).map((item) => {
    // Exactly `ref` or `ref:qty`, each segment trimmed; a blank qty slot
    // (`1:`, `1: `) is the default quantity, a third segment is malformed.
    const segments = item.split(":").map((segment) => segment.trim());
    const [ref, qty] = segments;
    const quantity = qty == null || qty === "" ? 1 : Number(qty);
    if (segments.length > 2 || !ref || !Number.isInteger(quantity) || quantity < 1) {
      throw new Error(`--select-package ${item}: expected <ref[:qty]> to name a declared selector tier.`);
    }
    return selectorTierIdentity({ ref, quantity });
  });
  return identities.length ? new Set(identities) : null;
}

// Declared coupons follow the repo's offer-surface rule (build-brief, cli
// exit-pop gates): a surface counts only when `enabled === true` and it maps
// an offer_code. Both surfaces mapping the same code collapse into one plan.
// Tiers read from several pages of one path, first declaration kept.
function uniqueTiers(tiers) {
  const seen = new Set();
  return tiers.filter((tier) => {
    const identity = selectorTierIdentity(tier);
    if (seen.has(identity)) return false;
    seen.add(identity);
    return true;
  });
}

// Coupon lists from several pages of one path, merged by code.
function mergeDeclaredCoupons(lists) {
  const merged = [];
  for (const coupon of lists.flat()) {
    const existing = merged.find((entry) => normalizeLabel(entry.code) === normalizeLabel(coupon.code));
    if (!existing) merged.push({ code: coupon.code, surfaces: [...coupon.surfaces] });
    else for (const surface of coupon.surfaces) if (!existing.surfaces.includes(surface)) existing.surfaces.push(surface);
  }
  return merged;
}

function declaredCheckoutCoupons(checkoutPage) {
  const coupons = [];
  const add = (surface, block) => {
    if (!block || typeof block !== "object" || block.enabled !== true) return;
    const code = stringArg(block.offer_code);
    if (!code) return;
    const existing = coupons.find((entry) => normalizeLabel(entry.code) === normalizeLabel(code));
    if (existing) {
      if (!existing.surfaces.includes(surface)) existing.surfaces.push(surface);
      return;
    }
    coupons.push({ code, surfaces: [surface] });
  };
  add("exit_intent", checkoutPage?.exit_intent);
  add("promo_code_input", checkoutPage?.promo_code_input);
  return coupons;
}

function planId(plan) {
  if (typeof plan === "string") return plan;
  const suffix = plan.source?.type === "selector_tier"
    ? `@tier:${plan.source.ref}${plan.source.quantity > 1 ? `x${plan.source.quantity}` : ""}`
    : plan.source?.type === "declared_coupon"
      ? `@coupon:${plan.source.code}`
      : "";
  return `${plan.path}${suffix}${plan.id_qualifier || ""}`;
}

function normalizeTestOrderPlan(plan, args = {}) {
  if (typeof plan === "string") {
    return { path: plan, select_package: stringArg(args["select-package"]), apply_coupon: stringArg(args["apply-coupon"]) };
  }
  return plan;
}

// Per-order effective args: the plan's selection/coupon values replace the
// run-global flags so every downstream step (strict selection, coupon apply,
// read-back assessment, cart-state echo) sees exactly this order's inputs.
function argsForPlan(args, plan) {
  const merged = { ...args };
  if (plan.select_package != null) merged["select-package"] = plan.select_package;
  else delete merged["select-package"];
  if (plan.apply_coupon != null) merged["apply-coupon"] = plan.apply_coupon;
  else delete merged["apply-coupon"];
  return merged;
}

function summarizeTestOrderPlan(plan) {
  return {
    id: planId(plan),
    path: plan.path,
    ...(plan.select_package ? { select_package: plan.select_package } : {}),
    ...(plan.apply_coupon ? { apply_coupon: plan.apply_coupon } : {}),
    ...(plan.source ? { source: plan.source } : {}),
  };
}

// The "common shapes" sample: checkout baseline, plus first-offer accept and
// decline when the checkout enters an offer graph, plus the shortest real
// receipt path when that adds coverage. 1-4 orders. `tiers:common` crosses
// each tier with this sample; the operator `common` depth builds on it through
// commonOrderPathPlan. Bundle/quantity and bump coverage come from `--cart`;
// every actual terminal path comes from `full`.
function testOrderCommonPaths(topologies = []) {
  return commonTestOrderPaths(resolvePrimaryTestOrderTopology(topologies));
}

function isCommonTestOrderMode(mode) {
  const normalized = String(mode ?? "off").toLowerCase();
  return normalized === "common" || normalized === "true";
}

// The operator `common` depth, planned against the same cap the flood guard
// enforces, so the plan that decides "full fits" is the plan that is checked.
function commonOrderPathPlan(topologies = [], args = {}) {
  return commonTestOrderPlan(resolvePrimaryTestOrderTopology(topologies), {
    cap: numberArg(args["max-test-orders"], DEFAULT_MAX_TEST_ORDERS),
  });
}

function describeCommonOrderPathPlan(plan) {
  const head = plan.effective_depth === "full"
    ? `[qa:test-order] common runs every actual terminal path (${plan.paths.length}, at or under the cap of ${plan.cap}).`
    : `[qa:test-order] common runs ${plan.paths.length} path(s): the sample${plan.coverage_paths.length ? ` plus ${plan.coverage_paths.join(", ")} to click through offer declines` : ""}${plan.full_path_count ? `; full would plan ${plan.full_path_count}, above the cap of ${plan.cap}` : ""}.`;
  if (!plan.uncovered_pages.length) return head;
  const pages = plan.uncovered_pages.map((page) => `${page.page_id || "(unnamed)"}${page.reason === "unreachable" ? " (unreachable from the checkout)" : ""}`);
  return `${head} No planned path clicks the decline on: ${pages.join(", ")}. Use --test-order full with the --max-test-orders it names to cover them.`;
}

// Which offer pages had their decline clicked by an order this run actually
// placed (#530). The unit is the decline control: an order that reached a page,
// or clicked only its accept, does not count, because a broken decline link is
// the failure this row exists to surface. Read from the click records the
// runner kept, never from the plan.
//
// The row is conservative by construction. It may be `pass` or `warn` only
// when coverage is certain: every funnel in the run lists its pages, every page
// is either a known non-offer type or an offer page with its own absolute URL
// (no URL shared with another page), every plan belongs to exactly one of those
// funnels (same checkout, same page list), and every click a placed order
// recorded lands on a declared offer page of that order's own funnel. A click
// credits only the funnel whose plan made it, never another funnel by URL. Any
// doubt, no placed order, or `--test-order off` makes the row `manual_review`
// naming the pages and the reasons. When certain, it is `warn` naming each
// page whose decline no order clicked, else `pass`. No row when coverage is
// certain and no funnel has an offer page, or when nothing was topologised,
// planned or placed. `orderPlans` holds the plan behind each entry in
// `orders`, index for index.
function upsellActionCoverageAssertion({ topologies = [], plans = [], orders = [], orderPlans = [], checkoutPage = null, orderPathPlan = null, testOrdersOff = false } = {}) {
  const funnels = (Array.isArray(topologies) ? topologies : []).map((topology, index) => ({
    index,
    funnel_id: topology?.funnel_id || null,
    pages: Array.isArray(topology?.pages) ? topology.pages : null,
  }));
  const funnelName = (funnel) => funnel.funnel_id || `(unnamed funnel ${funnel.index + 1})`;
  // Run-level reasons coverage is not certain; per-page reasons live on the
  // page entries.
  const doubts = [];

  // Every offer page of every funnel, and every page whose type does not rule
  // it out. The same declaration listed twice in one funnel is one page.
  const entries = [];
  for (const funnel of funnels) {
    if (!funnel.pages) {
      entries.push({ funnel, key: null, page_id: null, page_type: null, label: "(page list missing)", reason: "no_pages" });
      continue;
    }
    const rows = new Set();
    funnel.pages.forEach((page, index) => {
      const type = String(page?.page_type || "").toLowerCase().replace(/[-_]/g, "");
      if (NON_OFFER_PAGE_TYPES.has(type)) return;
      const key = canonicalHttpUrl(page?.url);
      const row = `${page?.page_id ?? ""}\u0000${key ?? `#${index}`}`;
      if (rows.has(row)) return;
      rows.add(row);
      entries.push({
        funnel,
        key,
        page_id: page?.page_id || null,
        page_type: page?.page_type || null,
        label: page?.page_id || `(unnamed page ${index + 1})`,
        reason: !OFFER_PAGE_TYPES.has(type)
          ? "unknown_page_type"
          : key ? null : (typeof page?.url === "string" && page.url.trim() ? "unresolvable_url" : "no_url"),
      });
    });
  }
  const entriesByKey = new Map();
  for (const entry of entries) {
    if (!entry.key) continue;
    if (!entriesByKey.has(entry.key)) entriesByKey.set(entry.key, []);
    entriesByKey.get(entry.key).push(entry);
  }
  for (const shared of entriesByKey.values()) {
    if (shared.length < 2) continue;
    for (const entry of shared) entry.reason ||= "shared_url";
  }

  // A plan belongs to a funnel only when its checkout is that funnel's own
  // checkout page (the same object, or failing that the one funnel whose
  // checkout has its URL) and the page list it planned over is that funnel's.
  const planOwners = new Map();
  const ownerOf = (plan) => {
    if (planOwners.has(plan)) return planOwners.get(plan);
    let owner = null;
    if (plan && typeof plan === "object") {
      let candidates = plan.checkout_page ? funnels.filter((funnel) => funnel.pages?.includes(plan.checkout_page)) : [];
      if (!candidates.length) {
        const checkoutKey = canonicalHttpUrl(plan.checkout_page?.url || plan.topology_plan?.checkout_url);
        candidates = checkoutKey
          ? funnels.filter((funnel) => funnel.pages?.some((page) => String(page?.page_type || "").toLowerCase() === "checkout" && canonicalHttpUrl(page?.url) === checkoutKey))
          : [];
      }
      const [candidate] = candidates;
      if (candidates.length === 1 && (!plan.topology_plan || plannedOverFunnel(plan.topology_plan, candidate))) owner = candidate;
    }
    planOwners.set(plan, owner);
    return owner;
  };
  const unattributedPlans = [...new Set([...plans, ...orderPlans])].filter((plan) => !ownerOf(plan));
  if (unattributedPlans.length) {
    doubts.push({ reason: "unattributed_plan", plans: unattributedPlans.map((plan) => (plan && typeof plan === "object") || typeof plan === "string" ? planId(plan) : String(plan)) });
  }

  const placedByFunnel = new Map();
  const undeclaredClicks = new Set();
  let unattributedClicks = 0;
  let placed = 0;
  orders.forEach((order, index) => {
    if (!isPlacedTestOrder(order)) return;
    placed += 1;
    const funnel = ownerOf(orderPlans[index]);
    if (funnel) placedByFunnel.set(funnel, (placedByFunnel.get(funnel) || 0) + 1);
    for (const step of Array.isArray(order.upsell_steps) ? order.upsell_steps : []) {
      if (step?.clicked !== true) continue;
      const key = canonicalHttpUrl(step?.offer_url);
      if (!key || !funnel) {
        unattributedClicks += 1;
        continue;
      }
      const entry = entries.find((candidate) => candidate.funnel === funnel && candidate.key === key);
      if (!entry) {
        undeclaredClicks.add(key);
        continue;
      }
      if (step.path === "accept") entry.accept_clicked = true;
      if (step.path === "decline") entry.decline_clicked = true;
    }
  });
  if (unattributedClicks) doubts.push({ reason: "unattributed_click", clicks: unattributedClicks });
  if (undeclaredClicks.size) doubts.push({ reason: "undeclared_click", urls: [...undeclaredClicks].map((key) => new URL(key).pathname) });

  if (!funnels.length) {
    // No funnel topology reached this row, so its pages cannot be listed. That
    // is unknown, not "no offer pages".
    if (!(plans.length || orders.length)) return null;
    doubts.unshift({ reason: "no_topology" });
  }
  if (!entries.length && !doubts.length) return null;

  const nameFunnels = funnels.length > 1;
  const pageName = (entry) => {
    const notes = [];
    if (nameFunnels) notes.push(`funnel ${funnelName(entry.funnel)}`);
    if (entry.reason) notes.push(UPSELL_COVERAGE_UNASSESSABLE[entry.reason]);
    return `${entry.label}${notes.length ? ` (${notes.join("; ")})` : ""}`;
  };
  const pages = entries.map((entry) => ({
    page_id: entry.page_id,
    page_type: entry.page_type,
    funnel_id: entry.funnel.funnel_id,
    accept_clicked: entry.accept_clicked === true,
    decline_clicked: entry.decline_clicked === true,
    ...(entry.reason ? { assessable: false, reason: entry.reason } : {}),
  }));
  const open = entries.filter((entry) => !entry.decline_clicked || entry.reason);
  const unassessable = entries.filter((entry) => entry.reason);
  const evidence = {
    basis: "decline_clicked",
    orders_placed: placed,
    pages,
    not_clicked_through: open.map((entry) => entry.label),
    not_assessable: unassessable.map((entry) => ({ page_id: entry.page_id, funnel_id: entry.funnel.funnel_id, reason: entry.reason })),
    uncertainty: doubts,
    funnels: funnels.map((funnel) => ({
      funnel_id: funnel.funnel_id,
      orders_placed: placedByFunnel.get(funnel) || 0,
      not_clicked_through: open.filter((entry) => entry.funnel === funnel).map((entry) => entry.label),
    })),
    ...(orderPathPlan ? {
      order_path_depth: orderPathPlan.requested_depth,
      order_path_depth_effective: orderPathPlan.effective_depth,
      order_path_depth_reason: orderPathPlan.reason,
      max_test_orders: orderPathPlan.cap,
      full_path_count: orderPathPlan.full_path_count,
      coverage_paths: orderPathPlan.coverage_paths,
      planned_uncovered_pages: orderPathPlan.uncovered_pages,
    } : {}),
  };
  const base = {
    id: "browser-test-order:upsell-action-coverage",
    family: "browser-test-order",
    page: checkoutPage || { page_id: "checkout" },
    expected: "every page with upsell actions has its decline clicked by at least one test order of its own funnel",
  };

  // The one predicate pass and warn depend on.
  const certain = placed > 0 && !testOrdersOff && !doubts.length && !unassessable.length;
  if (!certain) {
    const reason = doubts[0]?.reason === "no_topology"
      ? "no_topology"
      : testOrdersOff ? "test_orders_off" : !placed ? "no_order_recorded" : "not_assessable";
    const why = reason === "no_topology"
      ? "no funnel topology reached the coverage check, so the pages with upsell actions could not be listed"
      : reason === "test_orders_off"
        ? "browser test orders were off (--test-order off)"
        : reason === "no_order_recorded"
          ? "no test order was placed"
          : `coverage cannot be attributed with certainty (${[
            ...doubts.map(describeCoverageDoubt),
            ...(unassessable.length ? [`${unassessable.length} page(s) cannot be matched to a click`] : []),
          ].join("; ")})`;
    const named = open.length ? `, so ${open.length} of ${pages.length} page(s) with upsell actions are not proved clicked through: ${open.map(pageName).join(", ")}` : "";
    return assertion({
      ...base,
      status: STATUS.MANUAL_REVIEW,
      severity: SEVERITY.WARN,
      actual: `${why}${named}`,
      evidence: { ...evidence, reason },
    });
  }
  if (open.length) {
    const unrun = [...new Set(open.map((entry) => entry.funnel))].filter((funnel) => !placedByFunnel.get(funnel));
    return assertion({
      ...base,
      status: STATUS.WARN,
      severity: SEVERITY.WARN,
      actual: `no test order clicked the decline on ${open.length} of ${pages.length} page(s) with upsell actions: ${open.map(pageName).join(", ")}${unrun.length ? `. No test order ran through funnel(s) ${unrun.map(funnelName).join(", ")}` : ""}`,
      evidence,
    });
  }
  return assertion({
    ...base,
    status: STATUS.PASS,
    actual: `decline clicked on all ${pages.length} page(s) with upsell actions`,
    evidence,
  });
}

// True when a resolved topology plan was planned over exactly this funnel: the
// same funnel id and the same page list, page for page.
function plannedOverFunnel(topologyPlan, funnel) {
  if ((topologyPlan?.topology_id || null) !== (funnel.funnel_id || "default")) return false;
  const planned = Array.isArray(topologyPlan?.route_pages) ? topologyPlan.route_pages : null;
  if (!planned || planned.length !== funnel.pages.length) return false;
  return funnel.pages.every((page, index) => (page?.page_id || null) === planned[index]?.page_id
    && (page?.page_type || null) === planned[index]?.page_type
    && (page?.url || null) === planned[index]?.url);
}

function describeCoverageDoubt(doubt) {
  if (doubt.reason === "unattributed_plan") return `order plan(s) ${doubt.plans.join(", ")} cannot be matched to exactly one funnel's checkout and page list`;
  if (doubt.reason === "unattributed_click") return `${doubt.clicks} recorded click(s) carry no usable page URL or come from an order with no funnel`;
  if (doubt.reason === "undeclared_click") return `an order clicked page(s) its funnel does not declare: ${doubt.urls.join(", ")}`;
  return doubt.reason;
}

// Page types that never carry an upsell action. Any other type, or none, does
// not say either way.
const NON_OFFER_PAGE_TYPES = new Set(["presell", "landing", "select", "product", "checkout_step", "checkout", "thankyou", "receipt"]);
const UPSELL_COVERAGE_UNASSESSABLE = Object.freeze({
  no_url: "no URL",
  unresolvable_url: "URL is not an absolute http(s) address",
  unknown_page_type: "page type does not say whether it offers anything",
  shared_url: "URL shared with another page",
  no_pages: "funnel lists no pages",
});

// An attempt counts as a placed order only when it carries the order reference
// the runner read back; a failure placeholder has none.
function isPlacedTestOrder(order) {
  if (!order || typeof order !== "object") return false;
  return [order.ref_id, order.next_order_id].some((value) => value != null && String(value).trim() !== "");
}

// The coverage row for a run that drove no browser test order at all
// (`--test-order off`, or orders asked for but not started), so its verdict
// never reads as every decline clicked. Null when no funnel has offer pages,
// as in a run that placed orders.
export function upsellActionCoverageWithoutOrders(topologies = [], { testOrdersOff = true } = {}) {
  return upsellActionCoverageAssertion({
    topologies,
    orders: [],
    checkoutPage: findPaymentPage(topologies),
    testOrdersOff,
  });
}

function enforceTestOrderLimit(plans, args) {
  const maxOrders = numberArg(args["max-test-orders"], DEFAULT_MAX_TEST_ORDERS);
  if (plans.length <= maxOrders) return;
  // The listing is bounded, and the bound is stated: an operator deciding
  // whether to raise the cap sees the whole plan for any realistic spec, and
  // for a pathological one sees how many paths are unlisted and how to list
  // them (narrow with --select-package; plan ids are deterministic).
  const ids = plans.map((plan) => planId(plan));
  const shown = ids.slice(0, PLANNED_PATH_LIST_LIMIT);
  const hidden = ids.length - shown.length;
  const preview = hidden > 0
    ? `${shown.join(", ")}, and ${hidden} more (first ${shown.length} of ${ids.length} listed; narrow with --select-package <ref[:qty]> to list one tier's paths)`
    : shown.join(", ");
  throw new Error([
    `--test-order ${args["test-order"]} expands to ${plans.length} typed-card order(s), above --max-test-orders ${maxOrders}.`,
    `Planned paths: ${preview}.`,
    `This cap guards against an accidental order flood, not a permission gate. Use --test-order common for the default depth, or rerun with --max-test-orders ${plans.length} for this exhaustive proof.`,
    "The cap bounds planned paths. Actual order creations are bounded separately by --max-order-creations, which defaults to the planned path count and is reserved before each submit.",
  ].join(" "));
}

function testOrderSteps(path) {
  const normalized = String(path || "").toLowerCase();
  if (!normalized || normalized === "checkout") return [];
  const steps = normalized.split("-").filter(Boolean);
  if (!steps.every((step) => ["accept", "decline"].includes(step))) {
    throw new Error(`Unknown test-order path: ${path}`);
  }
  return steps;
}

export function testEmail(args) {
  const explicit = stringArg(args["test-email"]);
  if (explicit) return explicit;
  const configured = stringArg(process.env.CAMPAIGNS_OS_QA_TEST_EMAIL);
  if (configured) return configured;
  // Stable per-prefix and stable default — reuse one customer across runs.
  // (Previously appended runId + timestamp, which minted a fresh undeletable
  // customer on every run.)
  const prefix = stringArg(args["test-email-prefix"]);
  if (prefix) return prefix.includes("@") ? prefix : `${prefix}@campaigns-os.test`;
  return DEFAULT_QA_TEST_EMAIL;
}

function cartStateFromArgs(args) {
  const packages = [...parseCart(args.cart), ...parseCart(args["select-package"])]
    .map((item) => ({ ref_id: item.packageId, quantity: item.quantity }));
  return packages.length ? { packages } : { packages: [] };
}

function cartStateFromOrder(order) {
  if (!Array.isArray(order?.lines)) return null;
  return {
    packages: order.lines.map((line) => ({
      title: line.product_title || line.title || null,
      quantity: line.quantity ?? null,
      is_upsell: line.is_upsell ?? null,
    })),
  };
}

function extractReceiptLines(order) {
  if (!Array.isArray(order?.lines)) return [];
  return order.lines.map((line) => ({
    title: line.product_title || line.title || line.name || null,
    quantity: Number(line.quantity || 0),
    is_upsell: Boolean(line.is_upsell),
    price_incl_tax: line.price_incl_tax ?? null,
    price_excl_tax: line.price_excl_tax ?? null,
    price: line.price_incl_tax || line.price_excl_tax || line.price || null,
    sku: line.product_sku || line.sku || null,
    product_id: line.product_id ?? null,
    variant_id: line.variant_id ?? line.product_variant_id ?? null,
  }));
}

async function waitForUpsellPageReady(page, args) {
  const timeoutMs = numberArg(args["browser-timeout"], DEFAULT_BROWSER_TIMEOUT_MS);
  await page.locator(`[data-next-upsell], ${upsellActionSelector(...UPSELL_ACTION_SPELLINGS.accept, ...UPSELL_ACTION_SPELLINGS.decline)}`).first()
    .waitFor({ state: "visible", timeout: timeoutMs })
    .catch(() => {});
  await page.waitForLoadState("networkidle", { timeout: DEFAULT_SETTLE_TIMEOUT_MS }).catch(() => {});
  await page.waitForFunction(() => document.documentElement.classList.contains("next-display-ready") || document.documentElement.hasAttribute("data-next-ready"), null, { timeout: 10000 }).catch(() => {});
  await page.waitForTimeout(1500);
}

async function selectedUpsellItems(page) {
  return page.evaluate(() => {
    const offer = document.querySelector("[data-next-upsell]") || document;
    const selector = offer.querySelector("[data-next-bundle-selector][data-next-upsell-context]")
      || offer.querySelector("[data-next-bundle-selector]");
    const selectedCard = selector?.querySelector('[data-next-bundle-card][data-next-selected="true"], [data-next-bundle-card].next-selected')
      || selector?.querySelector("[data-next-bundle-card]");
    const parseJson = (value) => {
      if (!value) return null;
      try { return JSON.parse(value); } catch { return null; }
    };
    const clean = (value) => String(value || "").replace(/\s+/g, " ").trim();
    if (selectedCard) {
      const items = parseJson(selectedCard.getAttribute("data-next-bundle-items"));
      if (Array.isArray(items) && items.length) {
        return items.map((item) => {
          const packageId = String(item.packageId ?? item.package_id ?? "");
          const displayName = clean(document.querySelector(`[data-next-display="package.${packageId}.name"]`)?.textContent);
          return {
            package_id: packageId,
            quantity: Number(item.quantity || 1),
            display_name: displayName || null,
            selector_id: selector?.getAttribute("data-next-selector-id") || null,
            bundle_id: selectedCard.getAttribute("data-next-bundle-id") || null,
            vouchers: parseJson(selectedCard.getAttribute("data-next-bundle-vouchers")) || [],
          };
        }).filter((item) => item.package_id);
      }
    }

    const directPackageId = offer.getAttribute?.("data-next-package-id")
      || offer.querySelector?.("[data-next-package-id]")?.getAttribute("data-next-package-id");
    if (directPackageId) {
      const displayName = clean(document.querySelector(`[data-next-display="package.${directPackageId}.name"]`)?.textContent);
      return [{ package_id: String(directPackageId), quantity: 1, display_name: displayName || null, selector_id: null, bundle_id: null, vouchers: [] }];
    }
    return [];
  }).catch(() => []);
}

// Decide whether an accepted-upsell step should fail. The order read-back (proof.ok)
// is authoritative: the upsell line cannot appear in the persisted order unless the
// order-upsell API added it. The live network observation (apiResponseSeen) is a
// best-effort signal that can miss the request on fast stepper-accept client nav, so
// it must not block on its own. Block only when the read-back proof also fails.
//
// An unverified proof (the mutation answered 2xx but its body never loaded, and
// no later read-back arrived) is not a failure: nothing showed the line
// missing. It is reported for manual review instead (upsell_unverified).
function upsellAcceptStepFailures(stepIndex, proof, apiResponseSeen) {
  const failures = [];
  if (!proof.ok && !proof.unverified) {
    failures.push(`step ${stepIndex + 1}: ${proof.reason}`);
    if (!apiResponseSeen) {
      failures.push(`step ${stepIndex + 1}: upsell accept did not call order upsell API`);
    }
  }
  return failures;
}

function upsellActionStepFailures(stepIndex, action, upsell, proof) {
  const failures = [];
  if (upsell?.clicked === false) {
    failures.push(`step ${stepIndex + 1}: ${upsell.error || `upsell ${action} control was not clicked`}`);
  }
  if (action === "accept") {
    failures.push(...upsellAcceptStepFailures(stepIndex, proof, upsell?.api_response_seen));
  } else if (!proof?.ok) {
    failures.push(`step ${stepIndex + 1}: ${proof?.reason || "upsell decline could not be verified"}`);
  }
  return failures;
}

// How long an accept whose mutation body is unavailable waits for other evidence
// of that mutation, and the slice of the step budget kept for the read-back
// after it. The whole step stays inside its budget (45s by default).
const LATE_UPSELL_EVIDENCE_TIMEOUT_MS = 15000;
const LATE_UPSELL_EVIDENCE_RESERVE_MS = 3000;

// The raw body is removed before this runs. Keep its non-sensitive outcome
// in the read metadata; an absent raw body is not evidence of a failed read.
function upsellBodyUnavailable(upsell) {
  const status = Number(upsell?.api_response_status);
  return Boolean(upsell?.api_response_body_read)
    && (upsell.api_response_body_read.timed_out === true
      || ["read_failed", "invalid_body"].includes(upsell.api_response_body_read.outcome))
    && status >= 200 && status < 300;
}

// After a 2xx mutation body times out or becomes unreadable on navigation,
// the runner still holds checkout lines from before the accept. Judging
// the upsell against them would call a slow success "no new upsell line".
// Wait, within a bound, for evidence of this mutation captured after the
// click: its own body landing late in the event log (the unbounded listener
// keeps reading it), or an order read-back whose lines carry the accepted
// upsell. Returns the body to judge from, or source "none" when neither came.
//
// "Its own body" is the entry answering the very request this step's click
// made (mutationRequest, Playwright request identity), not any order-upsells
// URL: every upsell step in a path, on one page or on separate pages, posts
// to the same /orders/<ref>/upsells/ URL, and an earlier step's slow body can
// land during this step's wait. Taking it would judge this step by another
// step's lines. With no request identity no late body counts (#505).
//
// A read-back whose request started after the upsell mutation's response
// arrived (by the browser's request start time, not its position in the log,
// which reflects when its body finished) that shows the persisted order
// without the accepted line is a definitive negative, not an absence of
// evidence. Anchoring on the mutation, not the click attempt, also excludes a
// read-back started while the click was still waiting to fire. It does not end the wait early (a
// later read-back may still carry the line), but when the wait ends with no
// positive evidence the latest such read-back is returned as
// "order_read_back_missing_line", and the step fails instead of going to
// manual review. A read-back requested before that, or with no known start
// time, never counts as a negative.
//
// A read-back of another order than `orderRef` is no evidence at all.
async function waitForLateUpsellEvidence(events, { responseIndexBefore, mutationRequest = null, orderRef = null, mutationRespondedAt = null, initialLineItems, expectedItems, offerLines = [], timeoutMs, intervalMs = 250 }) {
  const isReadBack = isAbout(ORDER_DETAIL_RESPONSE_PATTERN, orderRef);
  const started = Date.now();
  const deadline = started + Math.max(0, Number(timeoutMs) || 0);
  const latestMissingLineReadBack = () => {
    const fresh = events.responses.slice(responseIndexBefore);
    for (let index = fresh.length - 1; index >= 0; index -= 1) {
      const response = fresh[index];
      if (!response.body || typeof response.body !== "object" || Array.isArray(response.body)) continue;
      if (!(response.status >= 200 && response.status < 300)) continue;
      if (!isReadBack(response)) continue;
      if (!(Number.isFinite(mutationRespondedAt) && Number.isFinite(response.request_started_at) && response.request_started_at >= mutationRespondedAt)) continue;
      const lines = extractReceiptLines(response.body);
      if (!Array.isArray(lines) || lines.length === 0) continue;
      return response.body;
    }
    return null;
  };
  const find = () => {
    const fresh = events.responses.slice(responseIndexBefore);
    for (let index = fresh.length - 1; index >= 0; index -= 1) {
      const response = fresh[index];
      if (!response.body || typeof response.body !== "object" || Array.isArray(response.body)) continue;
      if (!(response.status >= 200 && response.status < 300)) continue;
      // A redirected mutation's final hop may answer from another URL; its
      // identity, the root of its chain, is what ties it to this step (#516).
      if (mutationRequest && response[REQUEST_IDENTITY] === mutationRequest) return { source: "late_upsell_body", body: response.body };
    }
    for (let index = fresh.length - 1; index >= 0; index -= 1) {
      const response = fresh[index];
      if (!response.body || typeof response.body !== "object" || Array.isArray(response.body)) continue;
      if (!(response.status >= 200 && response.status < 300)) continue;
      if (!isReadBack(response)) continue;
      // Whether it carries more than the offer is for the proof to judge.
      const proof = acceptedUpsellProof(extractReceiptLines(response.body), initialLineItems, expectedItems, events, offerLines, { allowOtherLines: true });
      if (proof.ok) return { source: "order_read_back", body: response.body };
    }
    return null;
  };
  for (;;) {
    const found = find();
    if (found) return { ...found, waited_ms: Date.now() - started };
    if (Date.now() >= deadline) {
      const missing = latestMissingLineReadBack();
      if (missing) return { source: "order_read_back_missing_line", body: missing, waited_ms: Date.now() - started };
      return { source: "none", body: null, waited_ms: Date.now() - started };
    }
    await new Promise((resolve) => setTimeout(resolve, Math.min(intervalMs, Math.max(1, deadline - Date.now()))));
  }
}

// SDK 0.5 does not read the order again after an accept, so when the accept's
// reply is lost no later page shows what it added. The page the accept led to
// is made to ask for the order, with the key the accept was sent with. Nothing
// here waits for the answer: the event log records it like any other
// read-back, and without one the step stays unverified.
function requestOrderReadBack(page, acceptRequest) {
  try {
    const url = acceptRequest.url().replace(/upsells\/?(?:[?#].*)?$/i, "");
    const { authorization } = acceptRequest.headers();
    page.evaluate(([orderUrl, headers]) => {
      fetch(orderUrl, { headers }).catch(() => {});
    }, [url, authorization ? { authorization } : {}]).catch(() => {});
  } catch {
    // No accept request to read the order's address from.
  }
}

// The order evidence an upsell step is judged against. An accept whose
// mutation body is unavailable first waits for later evidence of that
// mutation (waitForLateUpsellEvidence), and judges from that body when one
// arrives: the runner's last order body is the checkout's otherwise.
//
// `orderRef` is the order the checkout created, else the one the accept names.
// An offer page can hold on to an older order: an accept that went to one shows
// nothing about this order, whatever its body carries.
async function refreshUpsellStepEvidence({ page, events, path, email, checkoutPage, args, step, upsell, preferredOrderBody = null, initialLineItems, responseIndexBefore, orderRef = null, lateWaitMs = LATE_UPSELL_EVIDENCE_TIMEOUT_MS }) {
  let lateUpsellEvidence = null;
  let judgedBody = preferredOrderBody;
  const acceptedOn = orderRefInUrl(upsell[REQUEST_IDENTITY]?.url?.() || upsell.api_response_url);
  if (orderRef && acceptedOn && acceptedOn !== orderRef) {
    judgedBody = null;
    lateUpsellEvidence = { source: "other_order", body: null, waited_ms: 0 };
    upsell.late_evidence = { source: "other_order", waited_ms: 0 };
  } else if (step === "accept" && upsellBodyUnavailable(upsell)) {
    if (upsell[SDK_OFFER_LINES]) requestOrderReadBack(page, upsell[REQUEST_IDENTITY]);
    lateUpsellEvidence = await waitForLateUpsellEvidence(events, {
      responseIndexBefore,
      mutationRequest: upsell[REQUEST_IDENTITY] || null,
      orderRef: orderRef || acceptedOn,
      mutationRespondedAt: upsell.mutation_responded_at,
      initialLineItems,
      expectedItems: upsell.expected_items,
      offerLines: upsell[SDK_OFFER_LINES],
      timeoutMs: lateWaitMs,
    });
    upsell.late_evidence = { source: lateUpsellEvidence.source, waited_ms: lateUpsellEvidence.waited_ms };
    if (lateUpsellEvidence.body) judgedBody = lateUpsellEvidence.body;
  }
  const refreshed = await buildOrderEvidence({ page, events, path, email, checkoutPage, args, preferredOrderBody: judgedBody, orderRef: orderRef || acceptedOn });
  return { refreshed, lateUpsellEvidence };
}

// The accepted-upsell proof for one step, given how its evidence arrived. A
// failed proof stands as a failure unless the mutation answered 2xx, its body
// is unavailable, and no later evidence of it arrived: then the lines judged
// are stale, and the step is unverified rather than missing its upsell. A
// post-click read-back without the line ("order_read_back_missing_line") is
// such evidence, so the failure stands.
//
// A passing proof from those stale lines is no more evidence than a failing
// one: lines on hand before this step's mutation answered cannot carry its
// upsell, and can carry an earlier step's (whose body may have landed on the
// same order-upsells URL meanwhile), so it is unverified too (#505).
//
// An accept that went to another order fails, whatever this order's lines say.
function acceptedUpsellStepProof(upsell, lateEvidence, proof) {
  if (lateEvidence?.source === "other_order") {
    return { ...proof, ok: false, reason: "the accept went to another order than the one this checkout created", matched_lines: [] };
  }
  if (!upsellBodyUnavailable(upsell)) return proof;
  if (lateEvidence && lateEvidence.source !== "none") return proof;
  const read = upsell.api_response_body_read;
  return {
    ...proof,
    ok: false,
    unverified: true,
    reason: `accepted upsell unverified: the order upsell API answered HTTP ${upsell.api_response_status} but its body ${read.timed_out ? `did not load within ${read.bound_ms}ms` : `was unavailable after ${read.waited_ms}ms`}, and no later order read-back showed the accepted line within ${lateEvidence?.waited_ms ?? 0}ms`,
    matched_lines: [],
    stale_reason: proof.ok
      ? "the order lines on hand predate this step's upsell mutation, so a match in them is not evidence of it"
      : proof.reason,
  };
}

function acceptedUpsellProof(lines, initialLines, expectedItems, events, offerLines = [], { allowOtherLines = false } = {}) {
  if (!Array.isArray(lines) || lines.length === 0) {
    return { ok: false, reason: "final order lines were empty", expected_items: expectedItems || [], matched_lines: [] };
  }

  const expected = Array.isArray(expectedItems) ? expectedItems.filter((item) => item?.package_id) : [];
  if (expected.length) {
    const matchedLines = [];
    const missing = [];
    for (const item of expected) {
      const match = lines.find((line) => (
        line.is_upsell
        && Number(line.quantity || 0) === Number(item.quantity || 1)
        && lineMatchesExpectedUpsell(line, item, events)
      ));
      if (match) matchedLines.push(match);
      else missing.push(item);
    }
    return {
      ok: missing.length === 0,
      reason: missing.length ? `expected upsell package(s) not found in final order lines: ${missing.map((item) => item.package_id).join(", ")}` : null,
      expected_items: expected,
      matched_lines: matchedLines,
    };
  }

  const newLines = addedLines(lines, initialLines);
  const matchedLines = newLines.filter((line) => line.is_upsell);
  if (!matchedLines.length) {
    return { ok: false, reason: "no new upsell line appeared after accept", expected_items: [], matched_lines: [] };
  }
  // SDK 0.5 markup: every package the accept adds needs its own new line, and
  // no other new line may cost money (a free gift is no charge). A package
  // missing from the campaign's own list cannot be judged, and may be any line.
  const known = offerLines.filter((item) => campaignPackageMeta(events, item.package_id));
  const unclaimed = paidLinesFirst(matchedLines);
  const missing = known.filter((item) => {
    const index = unclaimed.findIndex((line) => offerItemCanBeLine(item, line, events));
    if (index >= 0) unclaimed.splice(index, 1);
    return index < 0;
  });
  const extra = known.length && known.length === offerLines.length && !allowOtherLines
    ? unclaimed.filter(lineCostsMoney)
    : [];
  const listed = (charged) => charged.map((line) => `${line.title || "(no title)"} x${line.quantity}`).join(", ");
  const reason = missing.length
    ? `accepted upsell package(s) ${missing.map((item) => `${item.package_id} x${item.quantity}`).join(", ")} not found in the upsell line(s) the order gained: ${listed(matchedLines)}`
    : extra.length ? `the order also gained ${listed(extra)}, which the accepted offer does not list` : null;
  return { ok: !reason, reason, expected_items: [], matched_lines: reason ? [] : matchedLines };
}

// Whether an order line can be this package of an SDK 0.5 offer. A line counts
// units, so a three-unit package added once is a line of three. A package the
// campaign's own list does not have can be any line.
function offerItemCanBeLine(item, line, events) {
  const pkg = campaignPackageMeta(events, item.package_id);
  return !pkg || packageMatchesLine({ quantity: 1, ...pkg }, line, { purchaseMultiplier: item.quantity });
}

// The page a planned path declares step `stepIndex` leads to: the next offer
// it clicks, or the terminal the path ends on. Null when the topology does not
// declare one.
function declaredStepDestination(topologyPlan, path, stepIndex) {
  const clicks = testOrderPathClicks(topologyPlan, path);
  if (clicks.length > stepIndex + 1) return clicks[stepIndex + 1].key;
  if (clicks.length !== stepIndex + 1) return null;
  const walked = clicks.map((click) => click.action).join("-");
  return (topologyPlan?.terminal_paths || []).find((candidate) => candidate.path === walked)?.terminal?.url || null;
}

// The path says which offers were declined. A final order upsell line that
// matches a declined offer's package fails the path, unless an accept on
// another offer page explains it (a downsell of the same product). An accept
// that landed on the declined offer, because the runner outran its decline,
// explains nothing.
function declinedUpsellLineFailures(steps, lines, events) {
  const upsellLines = (lines || []).filter((line) => line.is_upsell);
  const failures = [];
  steps.forEach((step, index) => {
    if (step.path !== "decline" || !step.expected_items?.length) return;
    const offerKey = canonicalHttpUrl(step.offer_url);
    // An accept explains a line it bought, at its quantity (as
    // acceptedUpsellProof matches). One whose items are unknown may have
    // bought anything.
    const explained = (line) => steps.some((other) => {
      if (other.path !== "accept" || canonicalHttpUrl(other.offer_url) === offerKey) return false;
      if (other[SDK_OFFER_LINES]?.length) return other[SDK_OFFER_LINES].some((item) => offerItemCanBeLine(item, line, events));
      return !other.expected_items?.length || other.expected_items.some((item) => (
        Number(line.quantity || 0) === Number(item.quantity || 1) && lineMatchesExpectedUpsell(line, item, events)
      ));
    });
    const carried = step.expected_items.filter((item) => upsellLines.some((line) => !explained(line) && lineIsDeclinedItem(line, item, events)));
    if (carried.length) {
      failures.push(`step ${index + 1}: the order carries upsell package(s) ${carried.map((item) => item.package_id).join(", ")} from the offer this path declined (${redactUrlQuery(step.offer_url)})`);
    }
  });
  return failures;
}

// lineMatchesExpectedUpsell, without its loose fallbacks: where the package and
// the line both carry an id, the ids decide; an empty title never matches.
function lineIsDeclinedItem(line, item, events) {
  const meta = campaignPackageMeta(events, item.package_id);
  const pairs = [
    [meta?.product_sku, line.sku, normalizeLabel],
    [meta?.product_variant_id, line.variant_id, Number],
    [meta?.product_id, line.product_id, Number],
  ].filter(([known, seen]) => known != null && known !== "" && seen != null && seen !== "");
  if (pairs.length) return pairs.some(([known, seen, normalize]) => normalize(known) === normalize(seen));
  return Boolean(normalizeLabel(line.title)) && lineMatchesExpectedUpsell(line, item, events);
}

function declinedUpsellProof(lines, initialLines, events, initialUpsellMutationCount = 0) {
  const mutationSeen = upsellMutationCount(events) > initialUpsellMutationCount;
  if (mutationSeen) return { ok: false, reason: "decline path called order upsell API" };
  const newLines = addedLines(lines, initialLines);
  if (newLines.some((line) => line.is_upsell)) return { ok: false, reason: "decline path added an upsell line", added_lines: newLines };
  return { ok: true, reason: null };
}

function addedLines(lines, initialLines) {
  const remaining = (initialLines || []).map(lineSignature);
  return (lines || []).filter((line) => {
    const signature = lineSignature(line);
    const index = remaining.indexOf(signature);
    if (index >= 0) {
      remaining.splice(index, 1);
      return false;
    }
    return true;
  });
}

function lineMatchesExpectedUpsell(line, expected, events) {
  const meta = campaignPackageMeta(events, expected.package_id);
  if (meta?.product_sku && line.sku && normalizeLabel(meta.product_sku) === normalizeLabel(line.sku)) return true;
  if (meta?.product_variant_id && Number(line.variant_id) === Number(meta.product_variant_id)) return true;
  if (meta?.product_id && Number(line.product_id) === Number(meta.product_id)) return true;

  const lineTitle = normalizeLabel(line.title);
  const names = [
    expected.display_name,
    meta?.name,
    meta?.product_name,
    meta?.product_variant_name,
  ].map(normalizeLabel).filter(Boolean);
  return names.some((name) => lineTitle.includes(name) || name.includes(lineTitle));
}

function campaignPackageMeta(events, packageId) {
  const target = String(packageId);
  for (let index = events.responses.length - 1; index >= 0; index -= 1) {
    const body = events.responses[index]?.body;
    if (!Array.isArray(body?.packages)) continue;
    const match = body.packages.find((pkg) => String(pkg?.ref_id ?? pkg?.package_id ?? pkg?.id ?? "") === target);
    if (match) return match;
  }
  return null;
}

function upsellMutationCount(events) {
  return (events.responses || []).filter((response) => isOrderUpsellsUrl(response.url)).length;
}

function isOrderUpsellsUrl(url) {
  return ORDER_UPSELLS_RESPONSE_PATTERN.test(String(url || ""));
}

function summarizeUpsellStep(step) {
  return {
    path: step.path,
    clicked: step.clicked,
    final_url: redactUrlQuery(step.final_url),
    expected_items: step.expected_items,
    api_response_seen: step.api_response_seen,
    api_response_status: step.api_response_status,
    ...(step.api_response_body_read ? { api_response_body_read: step.api_response_body_read } : {}),
    ...(step.late_evidence ? { late_evidence: step.late_evidence } : {}),
    accepted_upsell_line_present: step.verification?.accepted_upsell_line_present,
  };
}

function lineSignature(line) {
  return [
    normalizeLabel(line?.title),
    Number(line?.quantity || 0),
    normalizeLabel(line?.sku),
    normalizeLabel(line?.price),
    line?.is_upsell === true ? "upsell" : "base",
  ].join("|");
}

function normalizeLabel(value) {
  return String(value || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function refIdFromUrl(value) {
  try {
    return new URL(value).searchParams.get("ref_id");
  } catch {
    return null;
  }
}

function withQueryParam(value, key, paramValue) {
  try {
    const url = new URL(value);
    url.searchParams.set(key, paramValue);
    return url.toString();
  } catch {
    const separator = String(value || "").includes("?") ? "&" : "?";
    return `${value}${separator}${encodeURIComponent(key)}=${encodeURIComponent(paramValue)}`;
  }
}

// A test order as it is persisted: its URLs as origin+path, an upsell's raw
// response body as its summary, and no URL query in any string or key (the
// one persisted-value projection, redactPersisted). The order events were
// already summarized where they were captured.
function persistedTestOrder(order) {
  if (!order || typeof order !== "object") return order;
  const projected = { ...order };
  if (Object.hasOwn(order, "checkout_url")) projected.checkout_url = redactUrlQuery(order.checkout_url);
  if (Object.hasOwn(order, "final_url")) projected.final_url = redactUrlQuery(order.final_url);
  if (order.upsell && typeof order.upsell === "object") projected.upsell = persistedUpsellStep(order.upsell);
  if (Array.isArray(order.upsell_steps)) projected.upsell_steps = order.upsell_steps.map(persistedUpsellStep);
  return redactPersisted(projected);
}

function persistedUpsellStep(step) {
  if (!step || typeof step !== "object") return step;
  const projected = { ...step };
  for (const field of ["offer_url", "final_url", "api_response_url"]) {
    if (Object.hasOwn(step, field)) projected[field] = redactUrlQuery(step[field]);
  }
  if (Object.hasOwn(step, "api_response_order_body")) projected.api_response_order_body = summarizeResponseBody(step.api_response_order_body);
  return projected;
}

function parseCart(value) {
  if (!value) return [];
  return String(value).split(",").map((part) => {
    const [packageId, quantity] = part.split(":").map((item) => item.trim());
    return {
      packageId,
      quantity: Number.parseInt(quantity || "1", 10) || 1,
      quantityExplicit: Boolean(quantity),
    };
  }).filter((item) => item.packageId);
}

function normalizeCard(value) {
  return String(value || "").replace(/[^\d]/g, "");
}

function stringArg(value) {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function escapeCss(value) {
  return value.replace(/["\\]/g, "\\$&");
}

function runtimeIssueAssertion(page, kind, messages) {
  return assertion({
    id: `${kind}:${page.page_id}`,
    family: "browser-runtime",
    page,
    status: STATUS.WARN,
    severity: SEVERITY.WARN,
    expected: "clean browser runtime",
    actual: `${messages.length} issue(s)`,
    evidence: { messages: messages.slice(0, 10) },
  });
}

function assertion({ id, family, page, status, severity, expected, actual, evidence }) {
  return {
    id,
    family,
    page: page.page_id || page.label || "campaign",
    url: page.url || undefined,
    status,
    ...(severity ? { severity } : {}),
    ...(expected !== undefined ? { expected } : {}),
    ...(actual !== undefined ? { actual } : {}),
    ...(evidence ? { evidence } : {}),
  };
}

function viewportFromArgs(args) {
  const width = numberArg(args["browser-width"], 1440);
  const height = numberArg(args["browser-height"], 1200);
  return { width, height };
}

function numberArg(value, fallback) {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

// A bound an in-process test seam passes, as the Polish deadlines take one
// (boundedPolishDeadline): `value` when it is a positive safe integer no
// larger than the production `fallback`, else `fallback`. A seam can shorten
// a production wait, never lengthen it or switch it off (Playwright reads a
// 0 timeout as none).
const shorterBound = boundedPolishDeadline;

// The content parameter leg's limits with options.contentParamLimits (an
// in-process test seam, never set from argv) applied field by field, each
// only where it is no larger than CONTENT_PARAM_LIMITS: a time bound is a
// shorterBound, and maxPairs may also be zero, as runContentParamChecks
// allows.
function contentParamLimitsFrom(overrides) {
  return Object.fromEntries(Object.entries(CONTENT_PARAM_LIMITS).map(([field, production]) => {
    const value = overrides?.[field];
    if (field !== "maxPairs") return [field, shorterBound(value, production)];
    return [field, Number.isSafeInteger(value) && value >= 0 && value <= production ? value : production];
  }));
}

function trim(value) {
  return String(value || "").replace(/\s+/g, " ").trim();
}

// Every browser QA leg launches here, so on a test-order run every context it
// opens answers the vendor beacon endpoints locally (qa-vendor-beacons.mjs).
async function launchChromium(args) {
  const browser = await launchPackageChromium({ headed: args.headed, onMissing: qaBrowserMissing });
  return withVendorBeaconRouting(browser, vendorBeaconLedgerFor(args));
}

function qaBrowserMissing(kind, error) {
  return new Error(kind === "package"
    ? [
      "Playwright is not installed for Campaigns OS.",
      PLAYWRIGHT_INSTALL_HINT,
      "Then rerun QA.",
      `Original error: ${error instanceof Error ? error.message : String(error)}`,
    ].join(" ")
    : [
      "Playwright Chromium is not installed for Campaigns OS browser QA.",
      installBrowserHint("qa"),
      "This is required before using `--browser` or `--test-order`.",
    ].join(" "));
}

export const __qaBrowserTestHooks = Object.freeze({
  inspectCheckoutBehaviour,
  waitForSdkDisplayReady,
  fillCardExpiry,
  hasVisibleCheckoutFields,
  findPayButton,
  renderedUpsellControlAssertions,
  orderCurrencyAssertion,
  qaBrowserMissing,
  PRIMARY_CTA_SELECTOR,
  COUPON_INPUT_SELECTORS,
  COUPON_APPLY_CONTROL_SELECTOR,
  analyticsCorrectnessCaptureAssertions,
  analyticsCorrectnessRunnerFailureAssertion,
  captureAnalyticsCorrectnessInContext,
  captureAnalyticsParityInContext,
  analyticsParityCaptureAssertions,
  analyticsParityRunnerFailureAssertion,
  acceptedUpsellProof,
  declinedUpsellLineFailures,
  upsellAcceptStepFailures,
  upsellActionStepFailures,
  commerceStructureAssertionFromEvidence,
  primaryCtaAssertionFromEvidence,
  inspectPrimaryCta,
  primaryCtaInspectionScript,
  primaryCtaDeclaredRoutes,
  primaryCtaRoutelessForms,
  clickCouponApplyControl,
  isOrderUpsellsUrl,
  clickUpsellPath,
  waitForUpsellPageReady,
  isPerpetuallyAnimated,
  readJsonResponseBody,
  readJsonResponseBodyWithin,
  readJsonResponseBodyBounded,
  RESPONSE_BODY_READ_TIMEOUT_MS,
  waitForLateUpsellEvidence,
  refreshUpsellStepEvidence,
  acceptedUpsellStepProof,
  REQUEST_IDENTITY,
  SDK_OFFER_LINES,
  captureCheckoutEvents,
  buildOrderEvidence,
  testEmail,
  testOrderPaths,
  testOrderPlans,
  commonOrderPathPlan,
  describeCommonOrderPathPlan,
  upsellActionCoverageAssertion,
  planId,
  argsForPlan,
  enforceTestOrderLimit,
  declaredSelectorTiers,
  declaredCheckoutCoupons,
  PACKAGE_CARD_QUERY,
  packageCardClickSelector,
  selectPackageCard,
  selectRequestedCart,
  renderedPackageCardCandidates,
  resolvePackageCardCandidate,
  assessCouponApplication,
  linePriceDeltaEvidence,
  packageMatchesLine,
  rejectedOrderCreateResponse,
  orderCreateRejectionMessage,
  summarizeResponseBody,
  failedOrderCreateRequest,
  extractOrderVouchers,
  orderDiscountTotal,
  assessOrderCreation,
  TEST_ORDER_STEP_LADDER,
  createStepLadder,
  createFieldTrace,
  createUpsellActionTrace,
  fillCheckoutFields,
  cartCreationEvidence,
  cartStateBeforeSubmit,
  cartLineCount,
  requiredActionTimeout,
  recordTestOrderTerminalEvidence,
  collectOrderAnalytics,
  journeyAnalyticsAttempt,
  receiptAnalyticsAttempt,
  waitForPurchaseDataLayer,
  purchaseDataLayerApplies,
  purchaseDataLayerRecord,
  stampTestOrderPlan,
  formatStepEvent,
  hostedRedirectInfo,
  redactUrlQuery,
  enterCartViaLanding,
  openCheckoutForPath,
  pathCurrencyLoad,
  createSelectorProbeCache,
  RESIDUE_PAGE_TYPES,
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
  withSdkPriceDisplaySelectors,
  readRenderedPackagePrices,
  recordSdkPriceReads,
  upsellPriceVisibilityAssertion,
  checkoutPriceVisibilityAssertion,
  receiptRenderingEvidence,
  assessReceiptRendering,
  receiptRenderingAssertion,
  placeholderTextResidueAssertion,
  demoAssetResidueAssertion,
  testOrderAssertion,
  retryEvidence,
  recoveryEvidence,
  orderCreationEvidence,
  classifyTestOrderCreation,
  orderCreationSignals,
  summarizeOrderCreateActivity,
  confirmedOrderCreates,
  validatedOrderCreationLimit,
  ORDER_DETAIL_RESPONSE_PATTERN,
  createOrderCreationBudget,
  dispatchTestOrderPlans,
  recoverCreatedOrder,
  persistedTestOrder,
  sanitizedEvents,
  summarizeResponseBody,
  attachCreateResponseTap,
  extractReceiptLines,
  EXIT_INTENT_SURFACE_SELECTORS,
  COUPON_INPUT_SELECTORS,
  declaredOfferSurface,
  offerSurfaceEvidence,
  checkoutDisplayEvidence,
  checkoutTotalSelectors,
  exitIntentSurfaceAssertion,
  promoCodeSurfaceAssertion,
  displayedPackageIds,
  reconcileOrderAgainstDisplay,
  orderDisplayParityAssertion,
  assessOrderTotalParity,
  orderTotalParityAssertion,
  parseDisplayedMoney,
});

// The browser-install step spelled for the install this package runs from:
// the checkout script from a checkout, otherwise `qa install-browser` through
// the prefix that runs THIS copy (see install-mode.mjs).
function installBrowserHint(kind) {
  const prefix = invocationPrefixFor(PACKAGE_ROOT);
  const rerun = kind === "polish" ? `then rerun \`${prefix} polish capture\`.` : "then rerun the QA command.";
  const install = prefix === "campaigns-os"
    ? "Run `npm run qa:install-browser` from the checkout (or `campaigns-os qa install-browser`),"
    : `Run \`${prefix} qa install-browser\`,`;
  return `${install} ${rerun}`;
}
