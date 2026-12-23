import assert from "node:assert/strict";
import { execFile, execFileSync, spawnSync } from "node:child_process";
import { createServer } from "node:http";
import { chmodSync, cpSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

import { createHash } from "node:crypto";

import { checkpointWaive, specDeriveCommand, specDeriveTextLines, specDeriveWithMapWriteback, specDeriveWriteMapTextLines } from "./cli.mjs";
import { doctorPacket } from "./doctor/inspect.mjs";
import { specMaterialHash } from "./spec-identity.mjs";
import { DOCTOR_SIDECAR_REL_PATH } from "./doctor-sidecar.mjs";
import { entryInScaffoldState, evaluatePageKitSdkVersion, SPEC_DERIVE_COMMAND } from "./page-kit-sdk-version.mjs";
import { stageRealPackageInstall } from "./package-install-fixture.mjs";
import {
  ANALYTICS_ID_FIELDS,
  ANALYTICS_VENDOR_ID_FIELDS,
  applySpecDerive,
  derivedRouteProblem,
  formatDeriveValue,
  frontmatterPermalink,
  frontmatterScalars,
  isPageTreeIgnoredDir,
  isPageTreeIgnoredPath,
  pageRouteForFile,
  permalinkRoute,
  planSpecDerive,
  SPEC_DERIVE_FIELDS,
  staleRoutingHints,
} from "./spec-derive.mjs";
import { campaignMirrorDrift, planCampaignMirrorDerive } from "./spec-derive-campaign.mjs";
import { extractRenderedPackageRefs } from "./live-campaign-refs.mjs";

const ROOT = resolve(fileURLToPath(new URL("..", import.meta.url)));
const CLI = resolve(ROOT, "bin/campaigns-os.mjs");
const EXAMPLES = new URL("../examples/", import.meta.url);

for (const route of ["a/b/upsell/", "upsell/", "/short/upsell/"]) {
  test(`equal binding leaves derive and stale hints unchanged for ${route}`, () => {
    const spec = { spec_identity: { public_route_slug: "short" }, funnels: [{ id: "example", pages: [
      { id: "checkout", type: "checkout", page_url: "checkout/", next_page: "upsell", sdk_hints: { meta_tags: { "next-success-url": route } } },
      { id: "upsell", type: "upsell", page_url: route },
    ] }] };
    const options = { spec, entry: {}, publicRouteSlug: "short", pageFiles: [
      { path: "checkout.html", basename: "checkout", route: "checkout/" },
      { path: "upsell.html", basename: "upsell", route: route.replace(/^\/short\//, "") },
    ] };
    const unbound = planSpecDerive(options);
    assert.deepEqual(unbound.stale_hints, []);
    assert.deepEqual(planSpecDerive({ ...options, mapPublicRouteSlug: "short" }), unbound);
    for (const handedOff of [false, true]) {
      const repointed = { ...options, handedOff,
        packetBindings: new Map([["checkout", "checkout.html"], ["upsell", "upsell.html"]]),
        pageFiles: options.pageFiles.map((file) => ({ ...file, page_type: file.basename, next_url: "/short/new-offer/" })).concat([
          { path: "new-offer.html", basename: "new-offer", route: "new-offer/", page_type: "upsell" },
        ]),
      };
      assert.deepEqual(planSpecDerive({ ...repointed, mapPublicRouteSlug: "short" }), planSpecDerive(repointed));
    }
    const hintOptions = { publicRouteSlug: "short", routeByPageId: new Map([["upsell", route]]) };
    assert.deepEqual(staleRoutingHints(spec, { ...hintOptions, mapPublicRouteSlug: "short" }), staleRoutingHints(spec, hintOptions));
  });
}

function readJson(path) {
  return JSON.parse(readFileSync(path, "utf8"));
}

function writeJson(path, value) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`);
}

// A configured entry (no starter demo residue) whose pin and analytics ids
// the repo states; the example spec pins 0.4.18 and declares no analytics.
const CONFIGURED_ENTRY = Object.freeze({
  name: "Runtime Packet Demo",
  description: "Olympus checkout funnel",
  entry_url: "landing",
  sdk_version: "0.4.38",
  store_name: "Example Store",
  store_url: "https://store.example.com",
  store_terms: "https://store.example.com/terms",
  store_privacy: "https://store.example.com/privacy",
  store_contact: "https://store.example.com/contact",
  store_returns: "https://store.example.com/returns",
  store_shipping: "https://store.example.com/shipping",
  store_phone: "1-800-555-0100",
  store_phone_tel: "tel:+18005550100",
  gtm_id: "GTM-ABC1234",
  fb_pixel_id: "123456789012345",
  og_image: "",
});

// What campaign-init seeds: the starter's demo profile beside its pin.
const SCAFFOLD_ENTRY = Object.freeze({
  ...CONFIGURED_ENTRY,
  store_url: "https://demo.29next.com/",
  store_phone_tel: "tel:+18888316810",
  gtm_id: "",
  fb_pixel_id: "",
});

const PAGE_FILES = Object.freeze([
  { path: "checkout.html", basename: "checkout", route: "checkout/", permalink: null },
  { path: "landing.html", basename: "landing", route: "landing/", permalink: null },
  { path: "receipt.html", basename: "receipt", route: "receipt/", permalink: null },
  { path: "upsell.html", basename: "upsell", route: "upsell/", permalink: null },
]);

function specFixture(patch = null) {
  const spec = readJson(new URL("campaignspec.v42.basic.json", EXAMPLES));
  if (patch) patch(spec);
  return spec;
}

// The example spec's four pages carry the routes the tree states, so a
// plan against the configured entry moves only the pin and the two ids.
test("planSpecDerive diffs the pin and the analytics ids, and leaves routes the tree already states unchanged", () => {
  const plan = planSpecDerive({ spec: specFixture(), entry: CONFIGURED_ENTRY, pageFiles: PAGE_FILES, publicRouteSlug: "runtime-packet-demo" });
  assert.deepEqual(plan.changes.map((row) => [row.field, row.before, row.after]), [
    ["global_config.sdk_version", "0.4.18", "0.4.38"],
    ["analytics.providers.gtm.containerId", undefined, "GTM-ABC1234"],
    ["analytics.providers.facebook.pixelId", undefined, "123456789012345"],
  ]);
  assert.equal(plan.changes[0].source, "_data/campaigns.json[runtime-packet-demo].sdk_version");
  assert.equal(plan.changes[1].source, "_data/campaigns.json[runtime-packet-demo].gtm_id");
  assert.deepEqual(plan.unchanged.map((row) => row.field), [
    "funnels[0].pages[0].page_url", "funnels[0].pages[1].page_url", "funnels[0].pages[2].page_url", "funnels[0].pages[3].page_url",
  ]);
  assert.deepEqual(plan.unchanged.map((row) => row.source), ["landing.html", "checkout.html", "upsell.html", "receipt.html"]);
  assert.deepEqual(plan.not_derived, []);
  assert.deepEqual(plan.not_in_target, []);
  assert.deepEqual(plan.stale_hints, []);
});

test("planSpecDerive writes the alias pin too when the spec declares it, and leaves a spec pin ahead of the repo to page-kit sync", () => {
  const spec = specFixture((draft) => {
    draft.global_config.sdk_version = "0.4.20";
    draft.runtime = { sdk_version: "0.4.20" };
  });
  const plan = planSpecDerive({ spec, entry: CONFIGURED_ENTRY, pageFiles: PAGE_FILES });
  assert.deepEqual(plan.changes.filter((row) => row.field.endsWith("sdk_version")).map((row) => [row.field, row.before, row.after]), [
    ["global_config.sdk_version", "0.4.20", "0.4.38"],
    ["runtime.sdk_version", "0.4.20", "0.4.38"],
  ]);
  // A spec pin AHEAD of the repo is doctor's blocked state with page-kit sync
  // as the repair (#413); derive does not move the spec backwards.
  const ahead = specFixture((draft) => { draft.global_config.sdk_version = "0.4.40"; draft.runtime = { sdk_version: "0.4.40" }; });
  const refused = planSpecDerive({ spec: ahead, entry: CONFIGURED_ENTRY, pageFiles: PAGE_FILES });
  assert.deepEqual(refused.not_derived.map((row) => [row.field, row.reason]), [["global_config.sdk_version", "spec_ahead"]]);
  assert.match(refused.not_derived[0].detail, /page-kit sync/);
  assert.equal(refused.changes.some((row) => row.field.endsWith("sdk_version")), false);
  // A conflicting pair is resolved by the repo pin, not refused: both end equal.
  const conflicting = specFixture((draft) => { draft.runtime = { sdk_version: "0.4.20" }; });
  const resolved = planSpecDerive({ spec: conflicting, entry: CONFIGURED_ENTRY, pageFiles: PAGE_FILES });
  assert.deepEqual(resolved.changes.filter((row) => row.field.endsWith("sdk_version")).map((row) => [row.field, row.after]), [
    ["global_config.sdk_version", "0.4.38"],
    ["runtime.sdk_version", "0.4.38"],
  ]);
});

test("planSpecDerive derives a renamed route from the tree, mirrors it into funnel_pages, and flags the routing hint that now points at the old route", () => {
  const spec = specFixture((draft) => {
    draft.funnel_pages = draft.funnels[0].pages.map((page) => ({ ...page, _funnel_id: draft.funnels[0].id }));
  });
  const tree = PAGE_FILES.map((file) => (file.path === "upsell.html" ? { ...file, route: "upsell-1/", permalink: "/runtime-packet-demo/upsell-1/" } : file));
  const plan = planSpecDerive({ spec, entry: CONFIGURED_ENTRY, pageFiles: tree, publicRouteSlug: "runtime-packet-demo" });
  const routes = plan.changes.filter((row) => row.field.endsWith("page_url"));
  assert.deepEqual(routes.map((row) => [row.field, row.page_id, row.before, row.after, row.source]), [
    ["funnels[0].pages[2].page_url", "upsell", "upsell/", "upsell-1/", "upsell.html (permalink)"],
    ["funnel_pages[2].page_url", "upsell", "upsell/", "upsell-1/", "mirror of funnels[0].pages[2].page_url"],
  ]);
  // The checkout's next-success-url hint names the upsell's old route.
  assert.deepEqual(plan.stale_hints, [{ page_id: "checkout", tag: "next-success-url", value: "upsell/", target_page_id: "upsell", derived_route: "upsell-1/" }]);
});

test("planSpecDerive binds a page by the packet projection first, then by route or id, and refuses an ambiguous or unbound page", () => {
  const spec = specFixture((draft) => { draft.funnels[0].pages[2].page_url = "offer/"; });
  // The packet says the upsell page was written to upsell-1.html.
  const tree = [...PAGE_FILES.filter((file) => file.path !== "upsell.html"), { path: "upsell-1.html", basename: "upsell-1", route: "upsell-1/", permalink: null }];
  const bound = planSpecDerive({ spec, entry: CONFIGURED_ENTRY, pageFiles: tree, packetBindings: new Map([["upsell", "upsell-1.html"]]) });
  assert.deepEqual(bound.changes.filter((row) => row.page_id).map((row) => [row.page_id, row.after, row.source]), [["upsell", "upsell-1/", "upsell-1.html"]]);
  // Without the projection nothing binds: not derived, page left as it is.
  const unbound = planSpecDerive({ spec, entry: CONFIGURED_ENTRY, pageFiles: tree });
  assert.deepEqual(unbound.not_derived.map((row) => [row.field, row.page_id, row.reason]), [["funnels[0].pages[2].page_url", "upsell", "page_file_not_found"]]);
  assert.match(unbound.not_derived[0].detail, /"offer\/"/);
  // Two files that could both be the page: refused by name.
  const twice = [...tree, { path: "offers/upsell.html", basename: "upsell", route: "offers/upsell/", permalink: null }];
  const ambiguous = planSpecDerive({ spec, entry: CONFIGURED_ENTRY, pageFiles: [...twice, { path: "offer.html", basename: "offer", route: "offer/", permalink: null }] });
  assert.deepEqual(ambiguous.not_derived.map((row) => [row.page_id, row.reason]), [["upsell", "page_file_ambiguous"]]);
  assert.match(ambiguous.not_derived[0].detail, /offer\.html, offers\/upsell\.html/);
  // A route that differs only in spelling is the same route: unchanged.
  const spelled = specFixture((draft) => { draft.funnels[0].pages[1].page_url = "/checkout"; });
  const same = planSpecDerive({ spec: spelled, entry: CONFIGURED_ENTRY, pageFiles: PAGE_FILES });
  assert.ok(same.unchanged.some((row) => row.page_id === "checkout"));
  // No page tree at all: every page is reported, none invented.
  const noTree = planSpecDerive({ spec: specFixture(), entry: CONFIGURED_ENTRY, pageFiles: null });
  assert.deepEqual(noTree.not_derived.map((row) => row.reason), ["page_tree_missing", "page_tree_missing", "page_tree_missing", "page_tree_missing"]);
});

test("planSpecDerive names why the pin cannot be derived: missing, unreleased, a scaffold's seed, or a named-human waiver", () => {
  const spec = specFixture();
  const missing = planSpecDerive({ spec, entry: { ...CONFIGURED_ENTRY, sdk_version: undefined }, pageFiles: PAGE_FILES });
  assert.deepEqual(missing.not_derived.map((row) => [row.field, row.reason]), [["global_config.sdk_version", "target_missing"]]);
  const invalid = planSpecDerive({ spec, entry: { ...CONFIGURED_ENTRY, sdk_version: "0.4.38-beta.1" }, pageFiles: PAGE_FILES });
  assert.deepEqual(invalid.not_derived.map((row) => row.reason), ["target_invalid"]);
  assert.ok(entryInScaffoldState(SCAFFOLD_ENTRY));
  const scaffold = planSpecDerive({ spec, entry: SCAFFOLD_ENTRY, pageFiles: PAGE_FILES });
  assert.deepEqual(scaffold.not_derived.map((row) => row.reason), ["scaffold_seed"]);
  assert.match(scaffold.not_derived[0].detail, /page-kit sync/);
  const waived = planSpecDerive({ spec, entry: CONFIGURED_ENTRY, pageFiles: PAGE_FILES, waivedGates: [{ scope: "page_kit.sdk_version", waived_by: "Jordan Lee" }] });
  assert.deepEqual(waived.not_derived.map((row) => row.reason), ["waived"]);
  assert.match(waived.not_derived[0].detail, /Jordan Lee/);
  assert.equal(waived.changes.some((row) => row.field.endsWith("sdk_version")), false);
});

test("planSpecDerive never deletes a spec analytics id, and refuses a malformed repo id", () => {
  const spec = specFixture((draft) => {
    draft.analytics = { providers: { gtm: { enabled: true, containerId: "GTM-OLD0000" }, facebook: { enabled: true, pixelId: "999999999" } } };
  });
  const empty = planSpecDerive({ spec, entry: { ...CONFIGURED_ENTRY, gtm_id: "", fb_pixel_id: "  " }, pageFiles: PAGE_FILES });
  assert.deepEqual(empty.not_derived.map((row) => [row.field, row.reason]), [
    ["analytics.providers.gtm.containerId", "target_empty"],
    ["analytics.providers.facebook.pixelId", "target_empty"],
  ]);
  assert.match(empty.not_derived[0].detail, /"GTM-OLD0000"/);
  const malformed = planSpecDerive({ spec, entry: { ...CONFIGURED_ENTRY, gtm_id: "not a container", fb_pixel_id: ["1"] }, pageFiles: PAGE_FILES });
  assert.deepEqual(malformed.not_derived.map((row) => [row.field, row.reason]), [
    ["analytics.providers.gtm.containerId", "target_invalid"],
    ["analytics.providers.facebook.pixelId", "target_invalid"],
  ]);
  assert.match(malformed.not_derived[1].detail, /is an array/);
  // An id the repo carries overwrites an authored-looking spec id: the
  // field is derived, and the diff line says so.
  const moved = planSpecDerive({ spec, entry: CONFIGURED_ENTRY, pageFiles: PAGE_FILES });
  assert.deepEqual(moved.changes.filter((row) => row.field.startsWith("analytics")).map((row) => [row.before, row.after]), [["GTM-OLD0000", "GTM-ABC1234"], ["999999999", "123456789012345"]]);
  // Absent on both sides: the field is simply not in the target.
  const neither = planSpecDerive({ spec: specFixture(), entry: { ...CONFIGURED_ENTRY, gtm_id: undefined, fb_pixel_id: null }, pageFiles: PAGE_FILES });
  assert.deepEqual(neither.not_in_target, ANALYTICS_ID_FIELDS.map((row) => `analytics.providers.${row.provider}.${row.property}`));
});

test("applySpecDerive edits only the named paths, creates missing containers, and refuses anything outside the derived fields", () => {
  const spec = specFixture();
  delete spec.global_config;
  const before = JSON.stringify(spec);
  const plan = planSpecDerive({ spec: JSON.parse(before), entry: CONFIGURED_ENTRY, pageFiles: PAGE_FILES });
  applySpecDerive(spec, plan);
  assert.deepEqual(spec.global_config, { sdk_version: "0.4.38" });
  assert.deepEqual(spec.analytics, { providers: { gtm: { enabled: true, containerId: "GTM-ABC1234" }, facebook: { enabled: true, pixelId: "123456789012345" } } });
  // Key order of an existing page survives an in-place route write.
  const renamed = specFixture();
  const keys = Object.keys(renamed.funnels[0].pages[2]);
  applySpecDerive(renamed, { changes: [{ field: "funnels[0].pages[2].page_url", path: ["funnels", 0, "pages", 2, "page_url"], after: "upsell-1/" }] });
  assert.equal(renamed.funnels[0].pages[2].page_url, "upsell-1/");
  assert.deepEqual(Object.keys(renamed.funnels[0].pages[2]), keys);
  // The store-derived fields are inside the boundary (slice 2); a mirrored or
  // authored field beside them is not.
  const storeWrite = specFixture();
  applySpecDerive(storeWrite, { changes: [{ field: "campaign.store_url", path: ["campaign", "store_url"], after: "https://x.example/" }] });
  assert.equal(storeWrite.campaign.store_url, "https://x.example/");
  assert.throws(() => applySpecDerive(specFixture(), { changes: [{ field: "campaign.name", path: ["campaign", "name"], after: "Renamed" }] }), /Refusing to write "campaign.name"/);
  assert.throws(() => applySpecDerive(specFixture(), { changes: [{ field: "campaign.campaigns_api_key", path: ["campaign", "campaigns_api_key"], after: "k" }] }), /Refusing to write "campaign.campaigns_api_key"/);
  assert.throws(() => applySpecDerive(specFixture(), { changes: [{ field: "funnels[0].pages[9].page_url", path: ["funnels", 0, "pages", 9, "page_url"], after: "x/" }] }), /is not an object/);
  assert.throws(() => applySpecDerive(specFixture((draft) => { draft.analytics = "off"; }), { changes: [{ field: "analytics.providers.gtm.containerId", path: ["analytics", "providers", "gtm", "containerId"], after: "GTM-ABC1234" }] }), /analytics is not an object/);
  assert.deepEqual(SPEC_DERIVE_FIELDS, [
    "global_config.sdk_version", "runtime.sdk_version", "funnels[].pages[].page_url", "funnel_pages[].page_url", "analytics.providers.gtm.containerId", "analytics.providers.facebook.pixelId",
    "analytics.vendors.ga4.id", "analytics.vendors.axon.id", "analytics.vendors.taboola.id", "analytics.vendors.triplewhale.id",
    "analytics.vendors.tiktok.id", "analytics.vendors.northbeam.id", "analytics.vendors.snap.id", "analytics.vendors.pinterest.id",
    "campaign.store_name", "campaign.store_url", "campaign.store_terms", "campaign.store_privacy", "campaign.store_contact", "campaign.store_returns", "campaign.store_shipping", "campaign.store_phone", "campaign.store_phone_tel",
  ]);
  assert.equal(formatDeriveValue(undefined), "(absent)");
  assert.equal(formatDeriveValue(""), "\"\"");
});

// The starter-template vendor ids mirror the way GTM and Meta do: the repo
// key is the authority for analytics.vendors.<vendor>.id (#689).
test("planSpecDerive mirrors each template vendor id from its campaigns.json key, with the GTM and Meta empty-value and placeholder rules", () => {
  assert.deepEqual(ANALYTICS_VENDOR_ID_FIELDS.map((row) => [row.key, row.vendor]), [
    ["ga4_id", "ga4"], ["axon_event_key", "axon"], ["taboola_account_id", "taboola"], ["triplewhale_name", "triplewhale"],
    ["tiktok_pixel_id", "tiktok"], ["northbeam_client_id", "northbeam"], ["snap_pixel_id", "snap"], ["pinterest_tag_id", "pinterest"],
  ]);
  const entry = {
    ...CONFIGURED_ENTRY,
    ga4_id: " G-AB12CD34EF ",
    taboola_account_id: "1234567",
    triplewhale_name: "acme.myshopify.com",
    triplewhale_platform: "SHOPIFY",
    triplewhale_blocked_events: "dl_purchase,dl_upsell_purchase",
    tiktok_pixel_id: "",
  };
  const spec = specFixture((draft) => {
    draft.analytics = { providers: {}, vendors: { triplewhale: { enabled: true, id: "old-store.myshopify.com", platform: "SHOPIFY" }, tiktok: { enabled: true, id: "CABCDEFGHIJ1234567890" } } };
  });
  const plan = planSpecDerive({ spec, entry, pageFiles: PAGE_FILES, publicRouteSlug: "runtime-packet-demo" });
  assert.deepEqual(plan.changes.filter((row) => row.field.startsWith("analytics.vendors")).map((row) => [row.field, row.before, row.after, row.source]), [
    ["analytics.vendors.ga4.id", undefined, "G-AB12CD34EF", "_data/campaigns.json[runtime-packet-demo].ga4_id"],
    ["analytics.vendors.taboola.id", undefined, "1234567", "_data/campaigns.json[runtime-packet-demo].taboola_account_id"],
    ["analytics.vendors.triplewhale.id", "old-store.myshopify.com", "acme.myshopify.com", "_data/campaigns.json[runtime-packet-demo].triplewhale_name"],
  ]);
  // An empty repo key never deletes a spec vendor id.
  assert.deepEqual(plan.not_derived.map((row) => [row.field, row.reason]), [["analytics.vendors.tiktok.id", "target_empty"]]);
  assert.match(plan.not_derived[0].detail, /tiktok_pixel_id is empty but the spec declares analytics\.vendors\.tiktok\.id/);
  // Vendors neither side carries are opt-in and stay out of not_in_target.
  assert.deepEqual(plan.not_in_target, []);
  assert.deepEqual(plan.created_blocks, ["analytics.providers.gtm", "analytics.providers.facebook"]);
  assert.deepEqual(plan.created_vendor_blocks, ["analytics.vendors.ga4", "analytics.vendors.taboola"]);
  assert.equal(plan.analytics_created, false);

  applySpecDerive(spec, plan);
  assert.deepEqual(spec.analytics.vendors, {
    triplewhale: { enabled: true, id: "acme.myshopify.com", platform: "SHOPIFY" },
    tiktok: { enabled: true, id: "CABCDEFGHIJ1234567890" },
    ga4: { enabled: true, id: "G-AB12CD34EF" },
    taboola: { enabled: true, id: "1234567" },
  }, "only the id is derived; the platform and event lists stay authored in the Map");

  // Placeholders and malformed ids are refused, never written.
  const refused = planSpecDerive({
    spec: specFixture(),
    entry: { ...CONFIGURED_ENTRY, ga4_id: "G-XXXXXXXXXX", triplewhale_name: "store.example.com", taboola_account_id: "acct-12", snap_pixel_id: "abc def", pinterest_tag_id: ["1"] },
    pageFiles: PAGE_FILES,
  });
  assert.deepEqual(refused.changes.filter((row) => row.field.startsWith("analytics.vendors")), []);
  assert.deepEqual(refused.not_derived.map((row) => [row.field, row.reason]), [
    ["analytics.vendors.ga4.id", "target_invalid"],
    ["analytics.vendors.taboola.id", "target_invalid"],
    ["analytics.vendors.triplewhale.id", "target_invalid"],
    ["analytics.vendors.snap.id", "target_invalid"],
    ["analytics.vendors.pinterest.id", "target_invalid"],
  ]);
  assert.match(refused.not_derived[0].detail, /"G-XXXXXXXXXX" is a placeholder/);
  assert.match(refused.not_derived[1].detail, /not a Taboola account id \(digits only\)/);
  assert.match(refused.not_derived[2].detail, /"store\.example\.com" is a placeholder/);
  assert.match(refused.not_derived[3].detail, /not a Snapchat id/);
  assert.match(refused.not_derived[4].detail, /is an array/);

  // A vendor id on a spec with no analytics block creates the block.
  const fresh = planSpecDerive({ spec: specFixture(), entry: { ...CONFIGURED_ENTRY, gtm_id: "", fb_pixel_id: "", northbeam_client_id: "nb-client-1" }, pageFiles: PAGE_FILES });
  assert.deepEqual(fresh.created_vendor_blocks, ["analytics.vendors.northbeam"]);
  assert.equal(fresh.analytics_created, true);
  const written = applySpecDerive(specFixture(), fresh);
  assert.deepEqual(written.analytics, { vendors: { northbeam: { enabled: true, id: "nb-client-1" } } });
});

test("spec derive warns when it creates a vendor block, and says QA's analytics leg turns on when the spec had no analytics", () => {
  const { dir, packetPath, specPath } = fixture({ entry: { ...CONFIGURED_ENTRY, gtm_id: "", fb_pixel_id: "", ga4_id: "G-AB12CD34EF" } });
  try {
    const dry = specDeriveCommand({ _: ["spec", "derive"], packet: packetPath, "dry-run": true });
    const created = dry.warnings.filter((issue) => issue.code === "spec.derive.analytics_vendor_created");
    assert.equal(created.length, 1);
    assert.doesNotMatch(created[0].message, /tag is checked on a production build|development-build tag rule/);
    assert.match(created[0].message, /^analytics\.vendors\.ga4 would be created from the repo's id: doctor would then read that vendor's campaigns\.json key against the spec, and the spec would then carry an analytics block, so QA runs its analytics leg/);
    assert.equal(readJson(specPath).analytics, undefined, "dry run writes nothing");
    const run = specDeriveCommand({ _: ["spec", "derive"], packet: packetPath });
    assert.doesNotMatch(run.warnings.find((issue) => issue.code === "spec.derive.analytics_vendor_created").message, /tag is checked on a production build|development-build tag rule/);
    assert.ok(run.changes.some((row) => row.field === "analytics.vendors.ga4.id"));
    assert.deepEqual(readJson(specPath).analytics, { vendors: { ga4: { enabled: true, id: "G-AB12CD34EF" } } });
    assert.ok(specDeriveTextLines(run).some((line) => line.includes("analytics.vendors.ga4.id") && line.includes("G-AB12CD34EF")), "the diff names the vendor field");
    const again = specDeriveCommand({ _: ["spec", "derive"], packet: packetPath, "dry-run": true });
    assert.equal(again.warnings.some((issue) => issue.code === "spec.derive.analytics_vendor_created"), false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("pageRouteForFile follows page-kit's basename rule, permalinkRoute accepts only the /<slug>/<route>/ form, and YAML idioms read as page-kit reads them", () => {
  assert.equal(pageRouteForFile("checkout.html"), "checkout/");
  assert.equal(pageRouteForFile("index.html"), "");
  assert.equal(pageRouteForFile("offers/upsell.html"), "upsell/", "page-kit routes by filename and ignores the directory");
  assert.equal(pageRouteForFile("offers/index.html"), null, "a nested index.html collides with the campaign root");
  assert.equal(pageRouteForFile("_includes/header.html"), null);
  assert.equal(pageRouteForFile("_layouts/base.html"), null);
  assert.equal(pageRouteForFile("assets/x.html"), "x/", "page-kit 0.2.x renders .html under assets/ too");
  assert.equal(pageRouteForFile("_draft.html"), "_draft/");
  assert.equal(pageRouteForFile("notes.md"), null);
  assert.deepEqual(permalinkRoute("/acme/upsell-1/", "acme"), { route: "upsell-1/" });
  assert.deepEqual(permalinkRoute("acme/", "acme"), { route: "" });
  assert.deepEqual(permalinkRoute("/acme/offers/upsell/", "acme"), { route: "offers/upsell/" });
  assert.match(permalinkRoute("upsell-1/", "acme").problem, /served at \/upsell-1\/, outside the campaign root \/acme\//);
  assert.match(permalinkRoute("/other/checkout/", "acme").problem, /outside the campaign root/);
  assert.match(permalinkRoute("/acme/upsell-1/index.html", "acme").problem, /not a page-kit route/);
  assert.match(permalinkRoute("/acme/../x/", "acme").problem, /not a page-kit route/);
  assert.match(permalinkRoute("/acme/a\u001b/", "acme").problem, /control characters/);
  const permalinkOf = (value) => frontmatterPermalink(`---\npermalink: ${value}\n---\n`);
  assert.equal(permalinkOf("false"), null);
  assert.equal(permalinkOf("~"), null);
  assert.equal(permalinkOf("null"), null);
  assert.equal(permalinkOf("/acme/x/ # moved"), "/acme/x/");
  assert.equal(permalinkOf("\"/acme/x/\""), "/acme/x/");
  assert.equal(permalinkOf("\"false\""), "false");
  assert.equal(permalinkOf("\"/acme/checkout/\" # checkout route"), "/acme/checkout/");
  assert.equal(permalinkOf("'/acme/x/'"), "/acme/x/");
  assert.equal(permalinkOf(""), null);
  // page-kit reads frontmatter as YAML, so a flow mapping states its keys too.
  assert.deepEqual(frontmatterScalars("---\n{permalink: /slug/, page_type: upsell}\n---\n", ["permalink", "page_type"]), { permalink: "/slug/", page_type: "upsell" });
});

// A campaign folder with a target page-kit repo whose page tree carries the
// example spec's four pages, a configured entry, and an assembly report.
function fixture({ entry = CONFIGURED_ENTRY, spec: specPatch = null, tree = ["landing", "checkout", "upsell", "receipt"] } = {}) {
  const dir = mkdtempSync(join(tmpdir(), "spec-derive-"));
  for (const file of ["build-packet.basic.json", "campaignspec.v42.basic.json"]) {
    cpSync(new URL(file, EXAMPLES), join(dir, file));
  }
  cpSync(new URL("source-html", EXAMPLES), join(dir, "source-html"), { recursive: true });
  cpSync(new URL("target-page-kit", EXAMPLES), join(dir, "target-page-kit"), { recursive: true });
  mkdirSync(join(dir, "contracts"), { recursive: true });
  cpSync(new URL("../contracts/commerce-surface-catalog.json", import.meta.url), join(dir, "contracts/commerce-surface-catalog.json"));

  const packetPath = join(dir, "build-packet.basic.json");
  const packet = readJson(packetPath);
  packet.assembly.commerce_catalog.path = "contracts/commerce-surface-catalog.json";
  packet.assembly.commerce_catalog.required = false;
  packet.deploy.preview_url = "https://preview.merchant-shop.com/runtime-packet-demo/";
  const targetRepo = join(dir, "target-page-kit");
  const specPath = join(dir, "campaignspec.v42.basic.json");
  const spec = readJson(specPath);
  if (specPatch) specPatch(spec);
  writeJson(specPath, spec);

  const briefRelPath = "target-page-kit/.campaign-runtime/input/campaign-build-brief.normalized.json";
  packet.build_brief = { normalized_path: briefRelPath, status: "complete" };
  writeJson(packetPath, packet);
  writeJson(join(dir, briefRelPath), {
    schema_version: "campaigns-os-build-brief/v1",
    status: "complete",
    _meta: { mode: "guided_draft" },
    questions: [],
    gates: [],
    commerce_surfaces: { payment_methods_allowed: ["card"], hidden_payment_methods: [] },
    promo_urgency: { forbid_placeholders: true },
    template_residue_policy: { block_placeholders: true },
  });

  const slug = packet.campaign.public_route_slug;
  const campaignsPath = join(targetRepo, "_data/campaigns.json");
  const campaigns = readJson(campaignsPath);
  if (entry) campaigns[slug] = { ...entry };
  else delete campaigns[slug];
  campaigns["other-route"] = { name: "Other", store_url: "https://demo.29next.com/", sdk_version: "0.4.38" };
  writeJson(campaignsPath, campaigns);
  const pageTree = join(targetRepo, "src", slug);
  mkdirSync(join(pageTree, "_includes"), { recursive: true });
  writeFileSync(join(pageTree, "_includes", "header.html"), "<header></header>\n");
  for (const name of tree) writeFileSync(join(pageTree, `${name}.html`), `---\npage_layout: base.html\npage_type: product\n---\n<h1>${name}</h1>\n`);

  const reportPath = join(targetRepo, ".campaign-runtime/assembly-report.json");
  const report = readJson(new URL("assembly-report.example.json", EXAMPLES));
  report.identity.map_id = packet.spec.map_id;
  report.identity.public_route_slug = slug;
  // Bound to the spec as written, the way prepare-build binds it.
  report.identity.spec_hash = createHash("sha256").update(readFileSync(specPath)).digest("hex");
  report.identity.spec_material_hash = specMaterialHash(spec);
  report.inputs = { ...(report.inputs || {}), spec_path: "../campaignspec.v42.basic.json" };
  report.stages.setup.status = "skipped";
  report.stages.deploy.status = "skipped";
  report.evidence = [];
  writeJson(reportPath, report);
  return { dir, packetPath, targetRepo, specPath, campaignsPath, pageTree, reportPath, slug };
}

function sdkGate(result) {
  return result.derived.checkpoint_gates.find((gate) => gate.id === "page_kit.sdk_version");
}

test("spec derive writes the repo pin and ids into the spec, touches nothing else, and clears the repo_newer advisory", () => {
  const { dir, packetPath, specPath } = fixture();
  try {
    const original = readJson(specPath);
    const before = doctorPacket(packetPath);
    assert.equal(sdkGate(before).code, "page_kit.sdk_version.repo_newer", "a configured repo ahead of the spec is advisory (#413)");
    assert.deepEqual(sdkGate(before).advisory_actions.map((action) => [action.id, action.kind, action.command]), [["refresh_spec", "command", SPEC_DERIVE_COMMAND]]);

    const result = specDeriveCommand({ _: ["spec", "derive"], packet: packetPath });
    assert.equal(result.ok, true);
    assert.equal(result.status, "derived");
    assert.equal(result.written, true);
    assert.deepEqual(result.changes.map((row) => [row.field, row.before, row.after]), [
      ["global_config.sdk_version", "0.4.18", "0.4.38"],
      ["analytics.providers.gtm.containerId", undefined, "GTM-ABC1234"],
      ["analytics.providers.facebook.pixelId", undefined, "123456789012345"],
    ]);
    assert.equal(result.spec_path, realpathSync(specPath));
    assert.equal(result.page_tree, "src/runtime-packet-demo");
    assert.equal(result.next, `campaigns-os record spec --packet ${packetPath} to bind the derived spec (it keeps stage history), then campaigns-os next --packet ${packetPath}`);

    const written = readJson(specPath);
    assert.equal(written.global_config.sdk_version, "0.4.38");
    assert.deepEqual(written.analytics, { providers: { gtm: { enabled: true, containerId: "GTM-ABC1234" }, facebook: { enabled: true, pixelId: "123456789012345" } } });
    assert.deepEqual(Object.keys(written), [...Object.keys(original), "analytics"]);
    delete written.analytics;
    written.global_config.sdk_version = original.global_config.sdk_version;
    assert.deepEqual(written, original, "nothing outside the derived fields moved");

    const after = doctorPacket(packetPath);
    assert.equal(sdkGate(after).code, "page_kit.sdk_version.pass");
    const again = specDeriveCommand({ _: ["spec", "derive"], packet: packetPath });
    assert.equal(again.status, "unchanged");
    assert.equal(again.written, false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("spec derive --dry-run prints the diff and writes nothing; the CLI text and --json agree", () => {
  const { dir, packetPath, specPath } = fixture();
  try {
    const before = readFileSync(specPath, "utf8");
    const result = specDeriveCommand({ _: ["spec", "derive"], packet: packetPath, "dry-run": true });
    assert.equal(result.status, "dry_run");
    assert.equal(result.written, false);
    assert.equal(result.changes.length, 3);
    assert.equal(readFileSync(specPath, "utf8"), before);
    const lines = specDeriveTextLines(result);
    assert.equal(lines[0], "Status: DRY RUN");
    assert.ok(lines.includes("Changes (dry run, nothing written): 3"));
    assert.ok(lines.includes("- global_config.sdk_version: \"0.4.18\" -> \"0.4.38\"  (from _data/campaigns.json[runtime-packet-demo].sdk_version)"));
    assert.ok(lines.some((line) => line.startsWith("Unchanged: funnels[0].pages[0].page_url")));

    const cli = execFileSync("node", [CLI, "spec", "derive", "--packet", packetPath, "--dry-run"], { encoding: "utf8" });
    assert.equal(cli, `${lines.join("\n")}\n`);
    const json = JSON.parse(execFileSync("node", [CLI, "spec", "derive", "--packet", packetPath, "--json", "--dry-run"], { encoding: "utf8" }));
    assert.equal(json.action, "spec derive");
    assert.equal(json.status, "dry_run");
    assert.deepEqual(json.changes.map((row) => row.field), result.changes.map((row) => row.field));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("spec derive exits 2 with a result document when the spec, the packet or the entry is missing, and writes nothing", () => {
  const { dir, packetPath, specPath, campaignsPath, slug } = fixture();
  try {
    const packet = readJson(packetPath);
    packet.spec.local_path = "missing.json";
    writeJson(packetPath, packet);
    const noSpec = spawnSync("node", [CLI, "spec", "derive", "--packet", packetPath, "--json"], { encoding: "utf8" });
    assert.equal(noSpec.status, 2);
    const parsed = JSON.parse(noSpec.stdout);
    assert.equal(parsed.ok, false);
    assert.deepEqual(parsed.errors.map((issue) => issue.code), ["spec.derive.spec_missing"]);
    assert.match(parsed.errors[0].message, /missing\.json/);

    delete packet.spec.local_path;
    writeJson(packetPath, packet);
    const noPath = specDeriveCommand({ _: ["spec", "derive"], packet: packetPath });
    assert.deepEqual(noPath.errors.map((issue) => issue.code), ["spec.derive.spec_missing"]);
    assert.match(noPath.errors[0].message, /spec\.local_path/);

    packet.spec.local_path = "campaignspec.v42.basic.json";
    writeJson(packetPath, packet);
    const before = readFileSync(specPath, "utf8");
    const campaigns = readJson(campaignsPath);
    delete campaigns[slug];
    writeJson(campaignsPath, campaigns);
    const noEntry = specDeriveCommand({ _: ["spec", "derive"], packet: packetPath });
    assert.equal(noEntry.ok, false);
    assert.deepEqual(noEntry.errors.map((issue) => issue.code), ["spec.derive.entry_missing"]);
    assert.equal(noEntry.errors[0].detail.target_status, "entry_missing");
    assert.equal(readFileSync(specPath, "utf8"), before);

    writeFileSync(packetPath, "{not json");
    const bad = specDeriveCommand({ _: ["spec", "derive"], packet: packetPath });
    assert.deepEqual(bad.errors.map((issue) => issue.code), ["spec.derive.packet_invalid"]);
    const text = specDeriveTextLines(bad);
    assert.equal(text[0], "Status: BLOCKED");
    assert.ok(text.includes("Errors:"));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("spec derive refuses a spec that identifies another campaign, and a non-object spec, writing nothing", () => {
  const { dir, packetPath, specPath } = fixture({ spec: (spec) => { spec.spec_identity.public_route_slug = "someone-else"; } });
  try {
    const before = readFileSync(specPath, "utf8");
    const result = specDeriveCommand({ _: ["spec", "derive"], packet: packetPath });
    assert.equal(result.ok, false);
    assert.deepEqual(result.errors.map((issue) => issue.code), ["spec.derive.spec_identity_mismatch"]);
    assert.match(result.errors[0].message, /"someone-else"/);
    assert.equal(readFileSync(specPath, "utf8"), before);

    writeFileSync(specPath, "[]\n");
    const array = specDeriveCommand({ _: ["spec", "derive"], packet: packetPath });
    assert.deepEqual(array.errors.map((issue) => issue.code), ["spec.derive.spec_invalid"]);
    assert.match(array.errors[0].message, /not an array/);
    writeFileSync(specPath, "{\n");
    const broken = specDeriveCommand({ _: ["spec", "derive"], packet: packetPath });
    assert.deepEqual(broken.errors.map((issue) => issue.code), ["spec.derive.spec_invalid"]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("spec derive is partial, not blocked, when a page cannot be bound, and still writes what the repo states", () => {
  const { dir, packetPath, specPath } = fixture({ tree: ["landing", "checkout", "upsell-1", "receipt"] });
  try {
    const result = specDeriveCommand({ _: ["spec", "derive"], packet: packetPath });
    assert.equal(result.ok, true);
    assert.equal(result.status, "partial");
    assert.equal(result.written, true);
    assert.deepEqual(result.not_derived.map((row) => [row.page_id, row.reason]), [["upsell", "page_file_not_found"]]);
    assert.equal(result.warnings[0].code, "spec.derive.page_file_not_found");
    assert.equal(result.warnings[0].detail.page_id, "upsell");
    assert.equal(readJson(specPath).global_config.sdk_version, "0.4.38");
    assert.equal(readJson(specPath).funnels[0].pages[2].page_url, "upsell/", "the unbound page keeps its route");
    const lines = specDeriveTextLines(result);
    assert.equal(lines[0], "Status: PARTIAL");
    assert.ok(lines.some((line) => line.startsWith("Partial: funnels[0].pages[2].page_url could not be derived")));

    // The packet's own projection binds the renamed file, and the route moves.
    const packet = readJson(packetPath);
    packet.source_html.pages.find((page) => page.page_id === "upsell").page_kit.target_path = "upsell-1.html";
    writeJson(packetPath, packet);
    const bound = specDeriveCommand({ _: ["spec", "derive"], packet: packetPath });
    assert.equal(bound.status, "derived");
    assert.deepEqual(bound.changes.map((row) => [row.field, row.before, row.after, row.source]), [["funnels[0].pages[2].page_url", "upsell/", "upsell-1/", "upsell-1.html"]]);
    assert.deepEqual(bound.warnings.map((issue) => issue.code), ["spec.derive.routing_hint_stale", "spec.derive.projection_stale"]);
    assert.match(bound.warnings[0].message, /page "checkout" carries sdk_hints\.meta_tags\.next-success-url "upsell\/"/);
    assert.match(bound.warnings[1].message, /campaigns-os prepare-build/);
    assert.deepEqual(result.warnings.map((issue) => issue.code), ["spec.derive.page_file_not_found", "spec.derive.analytics_block_created", "spec.derive.analytics_block_created"], "the first run created both provider blocks and said so");
    for (const block of ["analytics.providers.gtm", "analytics.providers.facebook"]) {
      const warning = result.warnings.find((issue) => issue.code === "spec.derive.analytics_block_created" && issue.message.startsWith(`${block} `));
      assert.ok(warning, `${block} creation is reported`);
      assert.match(warning.message, /tag is checked on a production build/);
      assert.match(warning.message, /recorded development build.*not measured/);
    }
    assert.equal(readJson(specPath).funnels[0].pages[2].page_url, "upsell-1/");
    // The hint stays reported on every later run until the Map is re-saved.
    const later = specDeriveCommand({ _: ["spec", "derive"], packet: packetPath, "dry-run": true });
    assert.equal(later.status, "unchanged");
    assert.deepEqual(later.warnings.map((issue) => issue.code), ["spec.derive.routing_hint_stale"]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("spec derive removes a page only while its latest recorded rebuild event is a removal", () => {
  const { dir, packetPath, reportPath } = fixture({ tree: ["landing", "checkout", "receipt"] });
  try {
    const packet = readJson(packetPath);
    packet.source_html.pages = packet.source_html.pages.filter((page) => page.page_id !== "upsell");
    writeJson(packetPath, packet);
    const rebuild = (code) => ({ reasons: [{ code, path: "upsell/index.html" }] });
    const derive = (buildChanges) => {
      const report = readJson(reportPath);
      report.stages.deploy.status = "completed";
      report.stages.assembly.build_changes = buildChanges;
      writeJson(reportPath, report);
      return specDeriveCommand({ _: ["spec", "derive"], packet: packetPath, "dry-run": true }).page_scope.removed.map((row) => row.page_id);
    };
    assert.deepEqual(derive([rebuild("page_removed")]), ["upsell"]);
    assert.deepEqual(derive([rebuild("page_removed"), rebuild("page_added")]), [], "a later rebuild re-added it");
    assert.deepEqual(derive([rebuild("page_added"), rebuild("page_removed")]), ["upsell"]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  // A capped entry can drop the re-add: while the tree still has the page's
  // file, the page binds by route and a stale removal record never reaches the
  // removal pass (pinned at the planSpecDerive level below).
  const kept = fixture();
  try {
    const packet = readJson(kept.packetPath);
    packet.source_html.pages = packet.source_html.pages.filter((page) => page.page_id !== "upsell");
    writeJson(kept.packetPath, packet);
    const report = readJson(kept.reportPath);
    report.stages.deploy.status = "completed";
    report.stages.assembly.build_changes = [{ reasons: [{ code: "page_removed", path: "upsell/index.html" }] }];
    writeJson(kept.reportPath, report);
    assert.deepEqual(specDeriveCommand({ _: ["spec", "derive"], packet: kept.packetPath, "dry-run": true }).page_scope.removed, [], "the tree still holds it");
  } finally {
    rmSync(kept.dir, { recursive: true, force: true });
  }
});

// F-244: a template stock page (no projection) the recorded build wrote, whose
// file was then deleted and the site rebuilt without a recorded rebuild, is
// removed by derive on its own; its page_url row does not keep it.
test("spec derive removes, after handoff, a page the recorded build wrote whose file is gone", () => {
  const { dir, packetPath, reportPath, specPath, pageTree } = fixture({ tree: ["landing", "checkout", "receipt"] });
  try {
    // The checkout now links past the deleted upsell, as the agent left it.
    writeFileSync(join(pageTree, "checkout.html"), "---\npage_layout: base.html\npage_type: checkout\nnext_url: /runtime-packet-demo/receipt/\n---\n<h1>checkout</h1>\n");
    const packet = readJson(packetPath);
    packet.source_html.pages = packet.source_html.pages.filter((page) => page.page_id !== "upsell");
    writeJson(packetPath, packet);
    const report = readJson(reportPath);
    report.stages.deploy.status = "completed";
    delete report.stages.assembly.build_changes;
    report.stages.assembly.commerce_signature = { pages: Object.fromEntries(["index.html", "checkout/index.html", "upsell/index.html", "receipt/index.html"].map((path) => [path, "x"])) };
    writeJson(reportPath, report);
    const result = specDeriveCommand({ _: ["spec", "derive"], packet: packetPath });
    assert.deepEqual(result.page_scope.removed, [{ page_id: "upsell", file: "upsell/index.html" }]);
    assert.equal(result.not_derived.some((row) => row.page_id === "upsell"), false, "the removed page is not also reported as not found");
    assert.notEqual(result.status, "partial", JSON.stringify(result.not_derived));
    assert.equal(result.written, true);
    assert.equal(readJson(specPath).funnels[0].pages.some((page) => page.id === "upsell"), false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("spec derive reports a missing page tree per page and a scaffold's seeded pin, and writes the ids it can", () => {
  const { dir, packetPath, pageTree, specPath } = fixture({ entry: { ...SCAFFOLD_ENTRY, gtm_id: "GTM-ABC1234" } });
  try {
    rmSync(pageTree, { recursive: true, force: true });
    const result = specDeriveCommand({ _: ["spec", "derive"], packet: packetPath });
    assert.equal(result.status, "partial");
    assert.deepEqual(result.not_derived.map((row) => row.reason), ["scaffold_seed", "page_tree_missing", "page_tree_missing", "page_tree_missing", "page_tree_missing"]);
    assert.deepEqual(result.changes.map((row) => row.field), ["analytics.providers.gtm.containerId"]);
    assert.deepEqual(result.not_in_target, ["analytics.providers.facebook.pixelId"]);
    assert.equal(readJson(specPath).global_config.sdk_version, "0.4.18", "the seeded pin never reaches the spec");
    assert.equal(readJson(specPath).analytics.providers.gtm.containerId, "GTM-ABC1234");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("spec derive leaves the pin alone while a named-human waiver covers it, and says who waived it", () => {
  // The repo is BEHIND the spec, so the gate is a waivable exact mismatch.
  const { dir, packetPath, specPath, targetRepo } = fixture({ entry: { ...CONFIGURED_ENTRY, sdk_version: "0.4.16" } });
  try {
    mkdirSync(join(targetRepo, ".campaign-runtime"), { recursive: true });
    const recorded = checkpointWaive({
      _: ["checkpoint", "waive"],
      packet: packetPath,
      gate: "page_kit.sdk_version",
      reason: "Intentional pin for compatibility testing",
      "waived-by": "Jordan Lee",
      "review-condition": "Re-evaluate before production launch",
    });
    assert.equal(recorded.gate, "page_kit.sdk_version");
    const result = specDeriveCommand({ _: ["spec", "derive"], packet: packetPath });
    assert.equal(result.status, "partial");
    assert.deepEqual(result.not_derived.map((row) => [row.field, row.reason]), [["global_config.sdk_version", "waived"]]);
    assert.match(result.not_derived[0].detail, /Jordan Lee/);
    assert.equal(readJson(specPath).global_config.sdk_version, "0.4.18", "the waived pair is exactly as the human accepted it");
    assert.ok(result.report_path.endsWith("assembly-report.json"));
    assert.equal(sdkGate(doctorPacket(packetPath)).status, "waived", "derive did not disturb the waiver");

    // Without the waiver the state is the one page-kit sync repairs (the
    // spec is ahead); derive names it and leaves the spec alone.
    writeJson(result.report_path, { ...readJson(result.report_path), waivers: [] });
    const derived = specDeriveCommand({ _: ["spec", "derive"], packet: packetPath });
    assert.equal(derived.status, "partial");
    assert.deepEqual(derived.not_derived.map((row) => [row.field, row.reason]), [["global_config.sdk_version", "spec_ahead"]]);
    assert.equal(derived.written, false, "the ids were derived by the waived run; nothing else is owed");
    assert.equal(readJson(specPath).global_config.sdk_version, "0.4.18");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("spec derive keeps the file's indentation, line endings, trailing newline and permission bits", () => {
  const { dir, packetPath, specPath } = fixture();
  try {
    const spec = readJson(specPath);
    writeFileSync(specPath, JSON.stringify(spec, null, "\t").replace(/\n/g, "\r\n"));
    chmodSync(specPath, 0o600);
    const result = specDeriveCommand({ _: ["spec", "derive"], packet: packetPath });
    assert.equal(result.status, "derived");
    assert.equal(result.warnings.some((issue) => issue.code === "spec.derive.file_reformatted"), false, "a tab-indented CRLF file round-trips exactly");
    const text = readFileSync(specPath, "utf8");
    assert.match(text, /^\{\r\n\t"schema_version"/);
    assert.ok(!text.includes("\n\n") && !/[^\r]\n/.test(text), "every line ending stays CRLF");
    assert.doesNotMatch(text, /\r\n$/, "no trailing newline was added");
    assert.equal(JSON.parse(text).global_config.sdk_version, "0.4.38");
    assert.equal(statSync(specPath).mode & 0o777, 0o600);
    assert.equal(JSON.parse(text).funnels[0].pages[2].page_url, "upsell/");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("spec derive refuses to write through a symlink that leaves the campaign's boundary, and follows one that stays inside", () => {
  const { dir, packetPath, specPath, targetRepo } = fixture();
  try {
    const outside = mkdtempSync(join(tmpdir(), "spec-derive-outside-"));
    const outsideFile = join(outside, "spec.json");
    const original = readFileSync(specPath, "utf8");
    writeFileSync(outsideFile, original);
    rmSync(specPath);
    symlinkSync(outsideFile, specPath);
    const result = specDeriveCommand({ _: ["spec", "derive"], packet: packetPath });
    assert.equal(result.ok, false);
    assert.deepEqual(result.errors.map((issue) => issue.code), ["spec.derive.spec_escapes_boundary"]);
    assert.equal(readFileSync(outsideFile, "utf8"), original);
    assert.ok(lstatSync(specPath).isSymbolicLink(), "the link itself is untouched");
    rmSync(outside, { recursive: true, force: true });

    // A link into the target repo is followed: the destination is rewritten
    // and the link stays a link.
    rmSync(specPath);
    const insideFile = join(targetRepo, ".campaigns-os", "campaign.spec.json");
    mkdirSync(dirname(insideFile), { recursive: true });
    writeFileSync(insideFile, original);
    symlinkSync(insideFile, specPath);
    const ok = specDeriveCommand({ _: ["spec", "derive"], packet: packetPath });
    assert.equal(ok.status, "derived");
    assert.equal(ok.spec_path, realpathSync(insideFile));
    assert.ok(lstatSync(specPath).isSymbolicLink());
    assert.equal(readJson(insideFile).global_config.sdk_version, "0.4.38");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("spec derive stamps the retained doctor sidecar stale after a write, warns about a terminal build, and leaves both alone on dry-run", () => {
  const { dir, packetPath, targetRepo, reportPath } = fixture();
  try {
    const sidecarPath = join(targetRepo, DOCTOR_SIDECAR_REL_PATH);
    const sidecar = { schema_version: "campaigns-os-doctor-output/v1", ok: true, status: "ready_with_warnings", warnings: [{ code: "page_kit.sdk_version.repo_newer" }] };
    writeJson(sidecarPath, sidecar);
    const dry = specDeriveCommand({ _: ["spec", "derive"], packet: packetPath, "dry-run": true });
    assert.equal(dry.status, "dry_run");
    assert.deepEqual(readJson(sidecarPath), sidecar, "a dry run changes no doctor input, so the snapshot stays as it was");

    const report = readJson(reportPath);
    report.stages.assembly.status = "completed";
    writeJson(reportPath, report);
    const result = specDeriveCommand({ _: ["spec", "derive"], packet: packetPath });
    assert.equal(result.status, "derived");
    const stamped = readJson(sidecarPath);
    assert.equal(stamped.stale, true);
    assert.equal(stamped.stale_marked_by, "spec derive");
    assert.match(stamped.stale_reason, /spec derive rewrote the CampaignSpec/);
    assert.deepEqual(stamped.warnings, sidecar.warnings, "the original fields survive the stamp");
    assert.ok(result.warnings.some((issue) => issue.code === "spec.derive.build_stale"));
    assert.match(result.warnings.find((issue) => issue.code === "spec.derive.build_stale").message, /record spec \(it keeps stage history\)/);
    assert.match(result.next, /^campaigns-os record spec --packet /);
    assert.doesNotMatch(result.next, /stages\.assembly\.status/, "no hand edit of the Assembly Report is suggested");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("spec derive rejects unknown flags and a valued --dry-run, and names the subcommand form", () => {
  const { dir, packetPath, specPath } = fixture();
  try {
    const before = readFileSync(specPath, "utf8");
    assert.throws(() => specDeriveCommand({ _: ["spec", "derive"], packet: packetPath, dryrun: true }), /Unknown flag for spec derive: --dryrun\..*Known flags: --packet, --dry-run, --json, --report/);
    assert.throws(() => specDeriveCommand({ _: ["spec", "derive"], packet: packetPath, "dry-run": "true" }), /--dry-run takes no value/);
    assert.throws(() => specDeriveCommand({ _: ["spec", "derive"] }), /Missing required --packet/);
    assert.equal(readFileSync(specPath, "utf8"), before);
    const bare = spawnSync("node", [CLI, "spec"], { encoding: "utf8" });
    assert.notEqual(bare.status, 0);
    assert.match(`${bare.stdout}${bare.stderr}`, /Unknown spec subcommand\. Use: campaigns-os spec derive --packet/);
    const explicit = specDeriveCommand({ _: ["spec", "derive"], packet: packetPath, report: join(dir, "nope.json"), "dry-run": true });
    assert.ok(explicit.warnings.some((issue) => issue.code === "spec.derive.report_unreadable"));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("spec derive spells its doctor pointer with the consumer install's npx prefix", () => {
  const installRoot = realpathSync(mkdtempSync(join(tmpdir(), "campaigns-os-pkg-derive-")));
  const { dir, packetPath } = fixture();
  try {
    const pkgCli = join(stageRealPackageInstall(installRoot), "bin", "campaigns-os.mjs");
    const env = { ...process.env, PATH: "/usr/bin:/bin" };
    const run = spawnSync(process.execPath, [pkgCli, "spec", "derive", "--packet", packetPath, "--dry-run"], { cwd: installRoot, encoding: "utf8", env });
    assert.equal(run.status, 0, run.stderr);
    assert.match(run.stdout, /^Next: npx --no-install campaigns-os record spec --packet .* then npx --no-install campaigns-os next --packet /m);
    assert.doesNotMatch(run.stdout, /(?<!npx --no-install )campaigns-os (record|next|doctor)/);
    const checkout = spawnSync("node", [CLI, "spec", "derive", "--packet", packetPath, "--dry-run"], { encoding: "utf8" });
    assert.match(checkout.stdout, /^Next: campaigns-os record spec --packet /m);
  } finally {
    rmSync(installRoot, { recursive: true, force: true });
    rmSync(dir, { recursive: true, force: true });
  }
});

test("the sdk gate's repo_newer advisory names spec derive as a command, and QA projects it unchanged", () => {
  const gate = evaluatePageKitSdkVersion({
    spec: { global_config: { sdk_version: "0.4.37" } },
    targetLoad: { status: "ok", public_route_slug: "demo", target_path: "_data/campaigns.json", entry: { ...CONFIGURED_ENTRY, sdk_version: "0.4.38" } },
  });
  assert.equal(gate.code, "page_kit.sdk_version.repo_newer");
  assert.deepEqual(gate.advisory_actions.map((action) => [action.id, action.kind, action.command]), [["refresh_spec", "command", SPEC_DERIVE_COMMAND]]);
  assert.match(gate.advisory_actions[0].description, /0\.4\.38/);
  assert.doesNotMatch(gate.reason, /campaigns-os /, "the printed reason carries no bare command; the action does");
});

// Second pass from the ship coverage audit: the branches the first suite left
// to inference.

test("planSpecDerive binds by terminal segment, falls through a packet binding that names no file, and skips disabled or id-less pages", () => {
  // A nested spec value binds by its terminal segment, and is rewritten to
  // the route the tree states: prepare-build projects the full route.
  const nested = specFixture((draft) => { draft.funnels[0].pages[2].page_url = "offers/upsell/"; });
  const byTerminal = planSpecDerive({ spec: nested, entry: CONFIGURED_ENTRY, pageFiles: PAGE_FILES });
  assert.deepEqual(byTerminal.changes.filter((row) => row.page_id === "upsell").map((row) => [row.before, row.after, row.source]), [["offers/upsell/", "upsell/", "upsell.html"]]);
  const prefixed = specFixture((draft) => { draft.funnels[0].pages[1].page_url = "/runtime-packet-demo/checkout/"; });
  const same = planSpecDerive({ spec: prefixed, entry: CONFIGURED_ENTRY, pageFiles: PAGE_FILES, publicRouteSlug: "runtime-packet-demo" });
  assert.ok(same.unchanged.some((row) => row.page_id === "checkout"), "a slug-prefixed spelling is the same route to doctor");
  const gone = planSpecDerive({ spec: specFixture(), entry: CONFIGURED_ENTRY, pageFiles: PAGE_FILES, packetBindings: new Map([["upsell", "gone.html"]]) });
  assert.equal(gone.unchanged.find((row) => row.page_id === "upsell").source, "upsell.html", "an absent projection target falls through to the tree");
  const skipped = specFixture((draft) => {
    draft.funnels[0].pages[2].enabled = false;
    draft.funnels[0].pages.push({ type: "landing", page_url: "nameless/" });
  });
  const plan = planSpecDerive({ spec: skipped, entry: CONFIGURED_ENTRY, pageFiles: PAGE_FILES.filter((file) => file.path !== "upsell.html") });
  assert.deepEqual(plan.not_derived, [], "a disabled page and a page without an id are not active pages");
  assert.deepEqual([...plan.changes, ...plan.unchanged].filter((row) => row.page_id).map((row) => row.page_id), ["landing", "checkout", "receipt"]);
});

test("planSpecDerive reads funnel_pages[] as the source only when funnels[] is absent, and skips a mirror that already matches", () => {
  const legacy = specFixture((draft) => {
    draft.funnel_pages = draft.funnels[0].pages.map((page) => ({ ...page, page_url: page.id === "upsell" ? "upsell/" : page.page_url }));
    delete draft.funnels;
  });
  const tree = PAGE_FILES.map((file) => (file.path === "upsell.html" ? { ...file, route: "upsell-1/", permalink: "upsell-1/" } : file));
  const plan = planSpecDerive({ spec: legacy, entry: CONFIGURED_ENTRY, pageFiles: tree });
  assert.deepEqual(plan.changes.filter((row) => row.page_id).map((row) => [row.field, row.after]), [["funnel_pages[2].page_url", "upsell-1/"]]);
  assert.ok(plan.unchanged.every((row) => !row.field.startsWith("funnels")));
  // With both blocks, a mirror already at the derived route gets no row.
  const both = specFixture((draft) => {
    draft.funnel_pages = draft.funnels[0].pages.map((page) => ({ ...page, page_url: page.id === "upsell" ? "upsell-1/" : page.page_url }));
  });
  const one = planSpecDerive({ spec: both, entry: CONFIGURED_ENTRY, pageFiles: tree });
  assert.deepEqual(one.changes.filter((row) => row.page_id).map((row) => row.field), ["funnels[0].pages[2].page_url"]);
  // A page with no page_url at all prints an (absent) before.
  const absent = specFixture((draft) => { delete draft.funnels[0].pages[1].page_url; });
  const row = planSpecDerive({ spec: absent, entry: CONFIGURED_ENTRY, pageFiles: PAGE_FILES }).unchanged.find((entry) => entry.page_id === "checkout");
  assert.equal(row, undefined);
  const written = planSpecDerive({ spec: absent, entry: CONFIGURED_ENTRY, pageFiles: PAGE_FILES }).changes.find((entry) => entry.page_id === "checkout");
  assert.equal(written.before, undefined);
  assert.equal(formatDeriveValue(written.before), "(absent)");
});

test("planSpecDerive flags accept/decline hints, skips a hint that already names the derived route, and trims or refuses analytics ids", () => {
  const spec = specFixture((draft) => {
    draft.funnels[0].pages[1].sdk_hints.meta_tags["next-success-url"] = "upsell-1/";
    draft.funnels[0].pages[2].sdk_hints.meta_tags["next-upsell-accept-url"] = "receipt/";
  });
  const tree = PAGE_FILES.map((file) => {
    if (file.path === "upsell.html") return { ...file, route: "upsell-1/", permalink: "upsell-1/" };
    if (file.path === "receipt.html") return { ...file, route: "thanks/", permalink: "thanks/" };
    return file;
  });
  const plan = planSpecDerive({ spec, entry: CONFIGURED_ENTRY, pageFiles: tree, publicRouteSlug: "runtime-packet-demo" });
  assert.deepEqual(plan.stale_hints.map((hint) => [hint.page_id, hint.tag, hint.derived_route]), [
    ["upsell", "next-upsell-accept-url", "thanks/"],
    ["upsell", "next-upsell-decline-url", "thanks/"],
  ], "the checkout hint already names upsell-1/ and is not stale");
  const trimmed = planSpecDerive({ spec: specFixture(), entry: { ...CONFIGURED_ENTRY, gtm_id: " GTM-ABC1234 ", fb_pixel_id: "1234567\n" }, pageFiles: PAGE_FILES });
  assert.equal(trimmed.changes.find((row) => row.field.endsWith("containerId")).after, "GTM-ABC1234");
  assert.deepEqual(trimmed.not_derived.map((row) => [row.field, row.reason]), [["analytics.providers.facebook.pixelId", "target_invalid"]]);
  assert.throws(() => applySpecDerive([], { changes: [] }), /must be a JSON object/);
  assert.throws(() => applySpecDerive({}, { changes: [{ field: "funnels[0].pages[0].page_url", path: ["funnels", 0, "pages", 0, "page_url"], after: "x/" }] }), /funnels is not an array/);
});

test("spec derive reads the page tree from assembly.output_dir, refuses a tree linked outside the repo, and reads a permalink from real frontmatter", () => {
  const { dir, packetPath, targetRepo, pageTree, slug } = fixture();
  try {
    const packet = readJson(packetPath);
    packet.assembly.output_dir = "pages/demo";
    writeJson(packetPath, packet);
    const moved = join(targetRepo, "pages", "demo");
    mkdirSync(dirname(moved), { recursive: true });
    cpSync(pageTree, moved, { recursive: true });
    mkdirSync(join(moved, "offers"));
    writeFileSync(join(moved, "offers", "index.html"), "---\npage_type: product\n---\n");
    writeFileSync(join(moved, "notes.md"), "not a page\n");
    mkdirSync(join(moved, "assets"));
    writeFileSync(join(moved, "assets", "x.html"), "<p/>\n");
    writeFileSync(join(moved, "upsell.html"), "---\npage_type: upsell\npermalink: \"/runtime-packet-demo/upsell-1/\"\n---\n<h1>upsell</h1>\n");
    const result = specDeriveCommand({ _: ["spec", "derive"], packet: packetPath, "dry-run": true });
    assert.equal(result.page_tree, "pages/demo");
    assert.deepEqual(result.changes.filter((row) => row.page_id).map((row) => [row.page_id, row.after, row.source]), [["upsell", "upsell-1/", "upsell.html (permalink)"]]);
    assert.deepEqual(result.not_derived, [], "offers/index.html, assets/ and notes.md bind to nothing and break nothing");

    // The declared tree resolving outside the repo reads as no tree at all.
    rmSync(moved, { recursive: true, force: true });
    const outside = mkdtempSync(join(tmpdir(), "spec-derive-tree-"));
    cpSync(pageTree, outside, { recursive: true });
    symlinkSync(outside, moved);
    const escaped = specDeriveCommand({ _: ["spec", "derive"], packet: packetPath, "dry-run": true });
    assert.ok(escaped.warnings.some((issue) => issue.code === "spec.derive.page_tree_escapes_repo"));
    assert.deepEqual(escaped.not_derived.map((row) => row.reason), ["page_tree_missing", "page_tree_missing", "page_tree_missing", "page_tree_missing"]);
    assert.equal(escaped.status, "partial");
    assert.equal(escaped.public_route_slug, slug);
    rmSync(outside, { recursive: true, force: true });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("spec derive binds a page to an assets/ file only while the installed page-kit still builds one (0.2.x, not 0.3.0)", () => {
  const { dir, packetPath, targetRepo, pageTree } = fixture({ tree: ["landing", "checkout", "receipt"] });
  try {
    mkdirSync(join(pageTree, "assets"));
    writeFileSync(join(pageTree, "assets", "upsell.html"), "---\npage_type: upsell\npermalink: \"/runtime-packet-demo/upsell-1/\"\n---\n<h1>upsell</h1>\n");
    const installPageKit = (version) => writeJson(join(targetRepo, "node_modules", "next-campaign-page-kit", "package.json"), { name: "next-campaign-page-kit", version });
    const upsell = (result) => [...result.changes, ...result.not_derived].filter((row) => row.page_id === "upsell").map((row) => [row.after ?? null, row.source ?? row.reason]);

    // No install read, or 0.2.x: page-kit renders .html under assets/, so the file binds.
    assert.deepEqual(upsell(specDeriveCommand({ _: ["spec", "derive"], packet: packetPath, "dry-run": true })), [["upsell-1/", "assets/upsell.html (permalink)"]]);
    installPageKit("0.2.0");
    assert.deepEqual(upsell(specDeriveCommand({ _: ["spec", "derive"], packet: packetPath, "dry-run": true })), [["upsell-1/", "assets/upsell.html (permalink)"]]);

    // 0.3.0 neither builds nor copies it, so it is no page to bind.
    installPageKit("0.3.0");
    assert.deepEqual(upsell(specDeriveCommand({ _: ["spec", "derive"], packet: packetPath, "dry-run": true })), [[null, "page_file_not_found"]]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("doctor resolves a page's built path past a source copy under assets/ only on page-kit 0.3.0", () => {
  const { dir, packetPath, targetRepo, pageTree, slug } = fixture();
  try {
    // The page and a design-export copy under assets/ state the same permalink.
    // 0.2.x builds both, so the permalink is ambiguous and doctor falls back to
    // the spec route; 0.3.0 builds only the page, so its permalink is the route.
    const upsell = `---\npage_type: upsell\npermalink: "/${slug}/offer/upsell/"\n---\n<h1>upsell</h1>\n`;
    writeFileSync(join(pageTree, "upsell.html"), upsell);
    mkdirSync(join(pageTree, "assets"));
    writeFileSync(join(pageTree, "assets", "upsell.html"), upsell);
    for (const route of ["landing", "checkout", "receipt", "offer/upsell"]) {
      mkdirSync(join(targetRepo, "_site", slug, route), { recursive: true });
      writeFileSync(join(targetRepo, "_site", slug, route, "index.html"), "<html><body></body></html>\n");
    }
    const upsellMissing = () => Object.values(doctorPacket(packetPath)).filter(Array.isArray).flat()
      .filter((issue) => issue.code === "built_output.page_missing" && issue.detail?.page_id === "upsell")
      .map((issue) => issue.message);
    const installPageKit = (version) => writeJson(join(targetRepo, "node_modules", "next-campaign-page-kit", "package.json"), { name: "next-campaign-page-kit", version });

    installPageKit("0.2.0");
    assert.deepEqual(upsellMissing(), [`Built HTML is missing for CampaignSpec page "upsell" at ./_site/${slug}/upsell/index.html.`]);
    installPageKit("0.3.0");
    assert.deepEqual(upsellMissing(), [], "the assets/ copy is not built, so the page's permalink resolves");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("spec derive names every malformed target state, a map_id mismatch, a missing route slug and a non-object packet", () => {
  const { dir, packetPath, campaignsPath, specPath, slug } = fixture();
  try {
    const before = readFileSync(specPath, "utf8");
    const original = readFileSync(campaignsPath, "utf8");
    const cases = [
      ["file_missing", () => rmSync(campaignsPath), /Scaffold the campaign first/],
      ["invalid_json", () => writeFileSync(campaignsPath, "{bad"), /not valid JSON/],
      ["root_not_object", () => writeFileSync(campaignsPath, "[]\n"), /root must be an object/],
      ["entry_not_object", () => writeJson(campaignsPath, { [slug]: "x" }), /must be an object/],
    ];
    for (const [status, mutate, pattern] of cases) {
      writeFileSync(campaignsPath, original);
      mutate();
      const result = specDeriveCommand({ _: ["spec", "derive"], packet: packetPath });
      assert.deepEqual(result.errors.map((issue) => [issue.code, issue.detail.target_status]), [["spec.derive.entry_missing", status]]);
      assert.match(result.errors[0].message, pattern);
    }
    writeFileSync(campaignsPath, original);
    const packet = readJson(packetPath);
    packet.assembly.target_repo = "nowhere";
    writeJson(packetPath, packet);
    const noRepo = specDeriveCommand({ _: ["spec", "derive"], packet: packetPath });
    assert.equal(noRepo.errors[0].detail.target_status, "target_repo_missing");
    assert.match(noRepo.errors[0].message, /Target repo does not exist: nowhere/);

    packet.assembly.target_repo = "target-page-kit";
    packet.spec.map_id = "another-map";
    writeJson(packetPath, packet);
    const mapId = specDeriveCommand({ _: ["spec", "derive"], packet: packetPath });
    assert.deepEqual(mapId.errors.map((issue) => issue.code), ["spec.derive.spec_identity_mismatch"]);
    assert.match(mapId.errors[0].message, /spec_identity\.map_id/);

    delete packet.spec.map_id;
    delete packet.campaign.public_route_slug;
    writeJson(packetPath, packet);
    const noSlug = specDeriveCommand({ _: ["spec", "derive"], packet: packetPath });
    assert.equal(noSlug.public_route_slug, null);
    assert.ok(noSlug.errors.some((issue) => issue.code === "spec.derive.route_slug_missing"));

    writeFileSync(packetPath, "[]\n");
    const array = specDeriveCommand({ _: ["spec", "derive"], packet: packetPath });
    assert.deepEqual(array.errors.map((issue) => issue.code), ["spec.derive.packet_invalid"]);
    assert.match(array.errors[0].message, /must be a JSON object/);
    assert.equal(readFileSync(specPath, "utf8"), before, "no precondition failure touched the spec");
    assert.throws(() => specDeriveCommand({ _: ["spec", "derive"], packet: packetPath, "dry-run=true": true }), /Unknown flag for spec derive: --dry-run=true\./);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("spec derive reports a lossy round trip, keeps dry-run partial and a no-change dry run unchanged, and prints every text line", () => {
  const { dir, packetPath, specPath } = fixture({ tree: ["landing", "checkout", "upsell-1", "receipt"] });
  try {
    // Inline arrays do not survive JSON.stringify: the write lands and says so.
    writeFileSync(specPath, readFileSync(specPath, "utf8").replace(/\[\n\s+"card"\n\s+\]/, "[\"card\"]"));
    const partialDry = specDeriveCommand({ _: ["spec", "derive"], packet: packetPath, "dry-run": true });
    assert.equal(partialDry.status, "partial");
    assert.equal(partialDry.written, false);
    const beforeWrite = readFileSync(specPath, "utf8");
    const written = specDeriveCommand({ _: ["spec", "derive"], packet: packetPath });
    assert.ok(written.warnings.some((issue) => issue.code === "spec.derive.file_reformatted"));
    assert.notEqual(readFileSync(specPath, "utf8"), beforeWrite);
    const lines = specDeriveTextLines(written);
    assert.ok(lines.includes("Changes written: 3"));
    assert.ok(lines.some((line) => line === "Warnings:"));
    assert.ok(lines.some((line) => line.startsWith("- [spec.derive.page_file_not_found]")));

    const again = specDeriveCommand({ _: ["spec", "derive"], packet: packetPath, "dry-run": true });
    assert.equal(again.status, "partial", "the unbound page keeps the run partial");
    const packet = readJson(packetPath);
    packet.source_html.pages.find((page) => page.page_id === "upsell").page_kit.target_path = "upsell-1.html";
    writeJson(packetPath, packet);
    specDeriveCommand({ _: ["spec", "derive"], packet: packetPath });
    const settled = specDeriveCommand({ _: ["spec", "derive"], packet: packetPath, "dry-run": true });
    assert.equal(settled.status, "unchanged", "a dry run with nothing to write is unchanged, not dry_run");
    assert.equal(settled.dry_run, true);
    const settledLines = specDeriveTextLines(settled);
    assert.ok(settledLines.includes("Changes: none (every derived field the repo states already matches)"));
    assert.ok(settledLines.some((line) => line.startsWith("Unchanged: global_config.sdk_version")));

  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("spec derive prints the not-in-target line and survives an unreadable report or an unwritable doctor sidecar", { skip: process.getuid?.() === 0 ? "permission tests need a non-root user" : false }, () => {
  const unwritable = fixture({ entry: { ...CONFIGURED_ENTRY, gtm_id: "", fb_pixel_id: "" } });
  const unreadable = fixture();
  try {
    const first = specDeriveCommand({ _: ["spec", "derive"], packet: unwritable.packetPath, "dry-run": true });
    assert.ok(specDeriveTextLines(first).includes("Not in target (left as they are): analytics.providers.gtm.containerId, analytics.providers.facebook.pixelId"));

    // A sidecar that exists in a directory nobody may write to: the spec is
    // still written, and the failed stale stamp is a warning, not a crash.
    const sidecarPath = join(unwritable.targetRepo, DOCTOR_SIDECAR_REL_PATH);
    writeJson(sidecarPath, { schema_version: "campaigns-os-doctor-output/v1", ok: true, status: "ready" });
    chmodSync(dirname(sidecarPath), 0o555);
    try {
      const result = specDeriveCommand({ _: ["spec", "derive"], packet: unwritable.packetPath });
      assert.equal(result.written, true);
      assert.ok(result.warnings.some((issue) => issue.code === "spec.derive.doctor_sidecar_not_marked"), JSON.stringify(result.warnings));
    } finally {
      chmodSync(dirname(sidecarPath), 0o755);
    }

    // A runtime directory nobody may read: the Assembly Report (and its
    // waivers) cannot be consulted, and derive says so and proceeds.
    const runtimeDir = join(unreadable.targetRepo, ".campaign-runtime");
    chmodSync(runtimeDir, 0o000);
    try {
      const result = specDeriveCommand({ _: ["spec", "derive"], packet: unreadable.packetPath });
      assert.equal(result.written, true);
      assert.ok(result.warnings.some((issue) => issue.code === "spec.derive.report_unreadable"), JSON.stringify(result.warnings));
    } finally {
      chmodSync(runtimeDir, 0o755);
    }
  } finally {
    rmSync(unwritable.dir, { recursive: true, force: true });
    rmSync(unreadable.dir, { recursive: true, force: true });
  }
});

test("planSpecDerive refuses a numeric analytics id instead of coercing it", () => {
  const plan = planSpecDerive({ spec: specFixture(), entry: { ...CONFIGURED_ENTRY, fb_pixel_id: 123456789012345 }, pageFiles: PAGE_FILES });
  const row = plan.not_derived.find((entry) => entry.field === "analytics.providers.facebook.pixelId");
  assert.equal(row.reason, "target_invalid");
  assert.match(row.detail, /is a number/);
  assert.equal(plan.changes.some((entry) => entry.field.endsWith("pixelId")), false);
});

test("planSpecDerive binds the entry page to the top-level index.html and writes the empty route idempotently", () => {
  const spec = specFixture((draft) => { const page = draft.funnels[0].pages[0]; delete page.page_url; page.is_entry = true; });
  const tree = [{ path: "index.html", basename: "index", route: "", permalink: null }, ...PAGE_FILES.filter((file) => file.path !== "landing.html")];
  const plan = planSpecDerive({ spec, entry: CONFIGURED_ENTRY, pageFiles: tree });
  const row = plan.changes.find((entry) => entry.page_id === "landing");
  assert.deepEqual([row.before, row.after, row.source], [undefined, "", "index.html"]);
  applySpecDerive(spec, plan);
  assert.equal(spec.funnels[0].pages[0].page_url, "");
  const again = planSpecDerive({ spec, entry: CONFIGURED_ENTRY, pageFiles: tree });
  assert.equal(again.changes.some((entry) => entry.page_id === "landing"), false);
  assert.ok(again.unchanged.some((entry) => entry.page_id === "landing"));
});

test("a permalink the tree states must be a relative page-kit route before it becomes the spec's", () => {
  assert.equal(derivedRouteProblem(""), null);
  assert.equal(derivedRouteProblem("checkout/"), null);
  assert.equal(derivedRouteProblem("offers/upsell/"), null);
  assert.match(derivedRouteProblem("https://attacker.example/"), /absolute URL/);
  assert.match(derivedRouteProblem("../../x/"), /`\.\.` segment/);
  assert.match(derivedRouteProblem("a//b/"), /empty/);
  assert.match(derivedRouteProblem("/rooted/"), /not a relative/);
  assert.match(derivedRouteProblem("bad\u001b/"), /control characters/);
  assert.match(derivedRouteProblem(42), /not a string/);
  // Through the plan: a permalink derive cannot read as a campaign route
  // lands in not_derived, never in changes, and the file still binds by id.
  const resolved = permalinkRoute("https://attacker.example/", "runtime-packet-demo");
  const tree = PAGE_FILES.map((file) => (file.path === "upsell.html" ? { ...file, route: resolved.route ?? null, permalink: "https://attacker.example/", problem: resolved.problem } : file));
  const plan = planSpecDerive({ spec: specFixture(), entry: CONFIGURED_ENTRY, pageFiles: tree, publicRouteSlug: "runtime-packet-demo" });
  assert.deepEqual(plan.not_derived.map((row) => [row.page_id, row.reason]), [["upsell", "target_invalid"]]);
  assert.match(plan.not_derived[0].detail, /upsell\.html \(permalink\).*outside the campaign root/);
  assert.equal(plan.changes.some((row) => row.page_id === "upsell"), false);
  assert.equal(readJson(new URL("campaignspec.v42.basic.json", EXAMPLES)).funnels[0].pages[2].page_url, "upsell/");
  // The walker and the file rule share page-kit's own ignore list.
  assert.ok(isPageTreeIgnoredDir("_includes") && isPageTreeIgnoredDir("_layouts") && isPageTreeIgnoredDir("node_modules") && isPageTreeIgnoredDir(".git"));
  assert.equal(isPageTreeIgnoredDir("assets"), false);
  assert.equal(isPageTreeIgnoredDir("offers"), false);
  assert.equal(pageRouteForFile("node_modules/x.html"), null);
  assert.equal(pageRouteForFile(".git/x.html"), null);
  // page-kit 0.3.0 also skips the campaign's top-level assets/, and only that one.
  assert.equal(isPageTreeIgnoredPath("assets/x.html"), false);
  assert.equal(isPageTreeIgnoredPath("assets/x.html", { assetsHtmlIgnored: true }), true);
  assert.equal(isPageTreeIgnoredPath("offers/assets/x.html", { assetsHtmlIgnored: true }), false);
  assert.equal(isPageTreeIgnoredPath("assets.html", { assetsHtmlIgnored: true }), false);
  assert.equal(isPageTreeIgnoredPath("/assets/x.html", { assetsHtmlIgnored: true }), true, "a leading slash does not bypass the rule");
  assert.equal(isPageTreeIgnoredPath("assets\\x.html", { assetsHtmlIgnored: true }), true);
  assert.equal(pageRouteForFile("assets/x.html", { assetsHtmlIgnored: true }), null);
});

test("planSpecDerive refuses the entry route on a page not flagged is_entry, a placeholder id, and a container of the wrong type in both modes", () => {
  const tree = [{ path: "index.html", basename: "index", route: "", permalink: null }, ...PAGE_FILES.filter((file) => file.path !== "landing.html")];
  const spec = specFixture((draft) => { const page = draft.funnels[0].pages[0]; delete page.page_url; delete page.is_entry; });
  const plan = planSpecDerive({ spec, entry: CONFIGURED_ENTRY, pageFiles: tree, packetBindings: new Map([["landing", "index.html"]]) });
  assert.deepEqual(plan.not_derived.map((row) => [row.page_id, row.reason]), [["landing", "entry_route_undeclared"]]);
  assert.equal(plan.changes.some((row) => row.page_id === "landing"), false);

  const placeholder = planSpecDerive({ spec: specFixture(), entry: { ...CONFIGURED_ENTRY, gtm_id: "GTM-XXXXXXX", fb_pixel_id: "000000000000000" }, pageFiles: PAGE_FILES });
  assert.deepEqual(placeholder.not_derived.map((row) => [row.field, row.reason]), [
    ["analytics.providers.gtm.containerId", "target_invalid"],
    ["analytics.providers.facebook.pixelId", "target_invalid"],
  ]);
  assert.match(placeholder.not_derived[0].detail, /placeholder/);

  const broken = specFixture((draft) => { draft.analytics = "off"; draft.global_config = []; });
  const container = planSpecDerive({ spec: broken, entry: CONFIGURED_ENTRY, pageFiles: PAGE_FILES });
  assert.deepEqual(container.not_derived.map((row) => [row.field, row.reason]), [
    ["global_config.sdk_version", "spec_container_invalid"],
    ["analytics.providers.gtm.containerId", "spec_container_invalid"],
    ["analytics.providers.facebook.pixelId", "spec_container_invalid"],
  ]);
  assert.match(container.not_derived[0].detail, /global_config is not an object/);
  assert.deepEqual(container.changes, [], "nothing planned that apply would refuse: a dry run and a real run agree");
  // A long repo value is quoted short in the reason.
  const long = planSpecDerive({ spec: specFixture(), entry: { ...CONFIGURED_ENTRY, gtm_id: `https://example.test/?token=${"a".repeat(80)}` }, pageFiles: PAGE_FILES });
  assert.ok(long.not_derived[0].detail.length < 260, long.not_derived[0].detail);
  assert.doesNotMatch(long.not_derived[0].detail, /a{50}/);
});

test("spec derive writes the spec alone: the sidecars keep the spec identity they bound, and the result names record spec", () => {
  const { dir, packetPath, specPath, reportPath, targetRepo } = fixture();
  try {
    const contextPath = join(targetRepo, ".campaign-runtime", "build-context.json");
    const before = readJson(reportPath).identity;
    const context = { schema_version: "campaign-runtime-build-context/v0", report_path: ".campaign-runtime/assembly-report.json", spec: { path: "../campaignspec.v42.basic.json", hash: before.spec_hash, material_hash: before.spec_material_hash } };
    writeJson(contextPath, context);
    const contextBytes = readFileSync(contextPath);
    const reportBytes = readFileSync(reportPath);
    const result = specDeriveCommand({ _: ["spec", "derive"], packet: packetPath });
    assert.equal(result.status, "derived");
    assert.equal(Object.hasOwn(result, "rebound"), false, "no sidecar is re-bound");
    const written = readFileSync(specPath);
    const rawHash = createHash("sha256").update(written).digest("hex");
    const materialHash = specMaterialHash(JSON.parse(written.toString("utf8")));
    assert.notEqual(rawHash, before.spec_hash, "setup: the spec was rewritten");
    assert.notEqual(materialHash, before.spec_material_hash, "setup: its material changed");
    assert.ok(readFileSync(reportPath).equals(reportBytes), "the Assembly Report is byte-equal: its identity still names the spec it bound");
    assert.ok(readFileSync(contextPath).equals(contextBytes), "the Build Context is byte-equal");
    assert.equal(result.warnings.some((issue) => issue.code === "spec.derive.identity_not_rebound"), false);
    assert.match(result.next, new RegExp(`^campaigns-os record spec --packet ${packetPath.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")} `));
    assert.ok(specDeriveTextLines(result).some((line) => /^Next: campaigns-os record spec --packet /.test(line)), "the text result names record spec");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("record_spec_required is true for a changed derive with a loaded report, in preview and write, and false when unchanged or the report is not loaded (#771)", () => {
  const { dir, packetPath } = fixture();
  const missing = fixture();
  try {
    const preview = specDeriveCommand({ _: ["spec", "derive"], packet: packetPath, "dry-run": true });
    assert.ok(preview.changes.length, "setup: the fixture has fields to derive");
    assert.equal(preview.written, false);
    assert.equal(preview.record_spec_required, true, "a preview of a change still owes record spec");
    const written = specDeriveCommand({ _: ["spec", "derive"], packet: packetPath });
    assert.equal(written.written, true);
    assert.equal(written.record_spec_required, true);
    const unchanged = specDeriveCommand({ _: ["spec", "derive"], packet: packetPath });
    assert.equal(unchanged.changes.length, 0);
    assert.equal(unchanged.record_spec_required, false);
    // A report path that loads nothing is not a loaded report.
    const unloaded = specDeriveCommand({ _: ["spec", "derive"], packet: missing.packetPath, report: join(missing.dir, "nope.json"), "dry-run": true });
    assert.ok(unloaded.changes.length, "setup: the change is still planned");
    assert.equal(unloaded.record_spec_required, false);
    assert.doesNotMatch(unloaded.next, /record spec/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
    rmSync(missing.dir, { recursive: true, force: true });
  }
});

test("spec derive survives a malformed Build Context after the write and still stamps the doctor sidecar", () => {
  const { dir, packetPath, targetRepo } = fixture();
  try {
    writeFileSync(join(targetRepo, ".campaign-runtime", "build-context.json"), "{not json");
    writeJson(join(targetRepo, DOCTOR_SIDECAR_REL_PATH), { schema_version: "campaigns-os-doctor-output/v1", ok: true, status: "ready" });
    const result = specDeriveCommand({ _: ["spec", "derive"], packet: packetPath });
    assert.equal(result.ok, true);
    assert.equal(result.written, true);
    assert.equal(readFileSync(join(targetRepo, ".campaign-runtime", "build-context.json"), "utf8"), "{not json", "the Build Context is not read or written");
    assert.equal(readJson(join(targetRepo, DOCTOR_SIDECAR_REL_PATH)).stale, true);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("planSpecDerive refuses a conflicting pair with any declaration ahead of the repo, and reconciles a stale mirror behind an unchanged page", () => {
  const conflict = specFixture((draft) => { draft.global_config.sdk_version = "0.4.40"; draft.runtime = { sdk_version: "0.4.20" }; });
  const plan = planSpecDerive({ spec: conflict, entry: CONFIGURED_ENTRY, pageFiles: PAGE_FILES });
  assert.deepEqual(plan.not_derived.map((row) => [row.field, row.reason]), [["global_config.sdk_version", "spec_ahead"]]);
  assert.equal(plan.changes.some((row) => row.field.endsWith("sdk_version")), false);
  const staleMirror = specFixture((draft) => {
    draft.funnel_pages = draft.funnels[0].pages.map((page) => ({ ...page, page_url: page.id === "checkout" ? "old-checkout/" : page.page_url }));
  });
  const mirrored = planSpecDerive({ spec: staleMirror, entry: CONFIGURED_ENTRY, pageFiles: PAGE_FILES });
  assert.ok(mirrored.unchanged.some((row) => row.page_id === "checkout" && row.field.startsWith("funnels")));
  assert.deepEqual(mirrored.changes.filter((row) => row.page_id).map((row) => [row.field, row.before, row.after]), [["funnel_pages[1].page_url", "old-checkout/", "checkout/"]]);
});

test("spec derive reads a CRLF permalink and reports an unreadable spec as a structured error", { skip: process.getuid?.() === 0 ? "permission tests need a non-root user" : false }, () => {
  const { dir, packetPath, specPath, pageTree } = fixture();
  try {
    writeFileSync(join(pageTree, "upsell.html"), "---\r\npage_type: upsell\r\npermalink: \"/runtime-packet-demo/offer/\"\r\n---\r\n<h1>upsell</h1>\r\n");
    const dry = specDeriveCommand({ _: ["spec", "derive"], packet: packetPath, "dry-run": true });
    assert.deepEqual(dry.changes.filter((row) => row.page_id).map((row) => [row.page_id, row.after, row.source]), [["upsell", "offer/", "upsell.html (permalink)"]]);

    chmodSync(specPath, 0o000);
    try {
      const unreadable = specDeriveCommand({ _: ["spec", "derive"], packet: packetPath });
      assert.equal(unreadable.ok, false);
      assert.deepEqual(unreadable.errors.map((issue) => issue.code), ["spec.derive.spec_missing"]);
      assert.match(unreadable.errors[0].message, /could not be read/);
    } finally {
      chmodSync(specPath, 0o644);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("spec derive treats an unreadable report as unknown waivers, rejects a bare --report, warns in dry-run as it would on a write, and refuses duplicate page ids", () => {
  const { dir, packetPath, reportPath, specPath } = fixture();
  try {
    assert.throws(() => specDeriveCommand({ _: ["spec", "derive"], packet: packetPath, report: true }), /Missing value for --report/);
    // Dry run carries the write's warnings, phrased conditionally.
    writeFileSync(specPath, readFileSync(specPath, "utf8").replace(/\[\n\s+"card"\n\s+\]/, "[\"card\"]"));
    const report = readJson(reportPath);
    report.stages.assembly.status = "completed";
    writeJson(reportPath, report);
    const dry = specDeriveCommand({ _: ["spec", "derive"], packet: packetPath, "dry-run": true });
    assert.deepEqual(dry.warnings.map((issue) => issue.code).sort(), ["spec.derive.analytics_block_created", "spec.derive.analytics_block_created", "spec.derive.build_stale", "spec.derive.file_reformatted"]);
    assert.match(dry.warnings.find((issue) => issue.code === "spec.derive.file_reformatted").message, /would be re-serialized/);
    assert.match(dry.warnings.find((issue) => issue.code === "spec.derive.build_stale").message, /this would rewrite/);
    assert.match(dry.next, /^campaigns-os record spec --packet .* after the write to bind the derived spec/);
    // A torn report: waivers unknown, the pin waits, the ids still derive.
    writeFileSync(reportPath, "{torn");
    const torn = specDeriveCommand({ _: ["spec", "derive"], packet: packetPath, "dry-run": true });
    assert.ok(torn.warnings.some((issue) => issue.code === "spec.derive.report_unreadable"));
    assert.deepEqual(torn.not_derived.map((row) => [row.field, row.reason]), [["global_config.sdk_version", "waivers_unknown"]]);
    assert.ok(torn.changes.some((row) => row.field.startsWith("analytics")));
    writeJson(reportPath, report);
    const explicit = specDeriveCommand({ _: ["spec", "derive"], packet: packetPath, report: join(dir, "missing-report.json"), "dry-run": true });
    assert.deepEqual(explicit.not_derived.map((row) => row.reason), ["waivers_unknown"]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  const dup = specFixture((draft) => { draft.funnels[0].pages.push({ ...draft.funnels[0].pages[2] }); });
  const plan = planSpecDerive({ spec: dup, entry: CONFIGURED_ENTRY, pageFiles: PAGE_FILES });
  assert.deepEqual(plan.not_derived.map((row) => [row.field, row.reason]), [["funnels[0].pages[2].page_url", "page_id_duplicate"], ["funnels[0].pages[4].page_url", "page_id_duplicate"]]);
});

test("the page-tree walker follows symlinked pages inside the repo, drops a BOM, and honours permalink: false", () => {
  const { dir, packetPath, pageTree } = fixture({ tree: ["landing", "checkout", "receipt"] });
  try {
    const real = join(dir, "target-page-kit", "shared-upsell.html");
    writeFileSync(real, "\uFEFF---\npage_type: upsell\npermalink: false\n---\n<h1>upsell</h1>\n");
    symlinkSync(real, join(pageTree, "upsell.html"));
    const result = specDeriveCommand({ _: ["spec", "derive"], packet: packetPath, "dry-run": true });
    assert.deepEqual(result.not_derived, []);
    assert.ok(result.unchanged.some((row) => row.page_id === "upsell" && row.source === "upsell.html"));
    // A nested index.html WITH a permalink is a page page-kit serves there.
    mkdirSync(join(pageTree, "offers"));
    writeFileSync(join(pageTree, "offers", "index.html"), "---\npage_type: product\npermalink: \"/runtime-packet-demo/offers/\" # the offers hub\n---\n");
    const packet = readJson(packetPath);
    packet.source_html.pages.find((page) => page.page_id === "receipt").page_kit.target_path = "offers/index.html";
    writeJson(packetPath, packet);
    const nested = specDeriveCommand({ _: ["spec", "derive"], packet: packetPath, "dry-run": true });
    assert.deepEqual(nested.changes.filter((row) => row.page_id === "receipt").map((row) => [row.after, row.source]), [["offers/", "offers/index.html (permalink)"]]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// --- Map write-back (#415) -------------------------------------------------

const MAP_PROXY = "https://proxy.example";

// The saved Map as the proxy hands it back for the fixture packet: the
// example spec (pinned 0.4.18, key fixture-campaigns-key) under its envelope.
function mapRecordFixture(patch = null) {
  const record = readJson(new URL("campaignspec.v42.basic.json", EXAMPLES));
  record.slug = "runtime-packet-demo-k9x2";
  record.map_id = "runtime-packet-demo-k9x2";
  record.saved_at = "2026-09-10T10:00:00.000Z";
  record.spec_identity = { ...(record.spec_identity || {}), map_id: "runtime-packet-demo-k9x2", spec_hash: "map-hash-before", saved_at: "2026-09-10T10:00:00.000Z" };
  if (patch) patch(record);
  return record;
}

function mapProxyMock({ record = mapRecordFixture(), putStatus = 200, putBody = null } = {}) {
  const calls = [];
  const fetchImpl = async (url, init = {}) => {
    const method = init.method || "GET";
    calls.push({ url: String(url), method, headers: init.headers || {}, body: init.body ? JSON.parse(init.body) : null });
    const respond = (body, status = 200) => ({ ok: status < 300, status, statusText: status < 300 ? "OK" : "Refused", json: async () => body });
    if (method === "GET") return respond({ ok: true, data: record, expires_at: null });
    if (putStatus !== 200) return respond(putBody || { ok: false, error: `refused ${putStatus}` }, putStatus);
    return respond(putBody || { ok: true, map_id: record.map_id, updated: true, spec_identity: { map_id: record.map_id, spec_hash: "map-hash-after", saved_at: "2026-09-17T09:00:00.000Z" }, warnings: [] });
  };
  return { calls, fetchImpl };
}

test("spec derive --write-map writes the derived pin to the Map after the local write, records it on the Assembly Report, and prints it", async () => {
  const { dir, packetPath, specPath, targetRepo, reportPath } = fixture();
  try {
    const sidecarPath = join(targetRepo, DOCTOR_SIDECAR_REL_PATH);
    writeJson(sidecarPath, { schema_version: "campaigns-os-doctor-output/v1", ok: true, status: "ready_with_warnings", warnings: [] });
    const proxy = mapProxyMock();
    const result = await specDeriveWithMapWriteback({ _: ["spec", "derive"], packet: packetPath, "write-map": true, "proxy-base": MAP_PROXY }, { fetchImpl: proxy.fetchImpl });
    assert.equal(result.ok, true);
    assert.equal(result.status, "derived");
    assert.equal(result.write_map, true);
    assert.equal(readJson(specPath).global_config.sdk_version, "0.4.38", "the local write happened first");
    assert.equal(result.map.status, "written");
    assert.equal(result.map.map_id, "runtime-packet-demo-k9x2");
    assert.equal(result.map.before, "0.4.18");
    assert.equal(result.map.after, "0.4.38");
    assert.equal(result.map.proxy_base, MAP_PROXY);
    assert.equal(result.map.recorded, "assembly_report");
    assert.deepEqual(proxy.calls.map((call) => [call.method, call.url]), [
      ["GET", `${MAP_PROXY}/api/spec/runtime-packet-demo-k9x2`],
      ["PUT", `${MAP_PROXY}/api/maps/runtime-packet-demo-k9x2`],
    ]);
    const put = proxy.calls[1];
    assert.equal(put.headers["X-Campaign-Key"], "fixture-campaigns-key", "the packet-local spec's key");
    assert.equal(put.headers["X-Spec-Hash"], "map-hash-before");
    assert.equal(put.body.global_config.sdk_version, "0.4.38");
    // The Map is re-stated from its own read-back, not from the local spec:
    // the analytics block derive just created locally does not travel.
    assert.equal(put.body.analytics, undefined);
    assert.equal(put.body.spec_identity.spec_hash, "map-hash-before");

    const report = readJson(reportPath);
    assert.equal(report.evidence.length, 1);
    assert.match(report.evidence[0], /^Map write-back: global_config\.sdk_version 0\.4\.18 -> 0\.4\.38 on Map runtime-packet-demo-k9x2 at \d{4}-\d{2}-\d{2}T.* via spec derive --write-map \(Map spec_hash map-hash-before -> map-hash-after\)$/);
    const stamped = readJson(sidecarPath);
    assert.equal(stamped.stale, true);
    assert.equal(stamped.stale_marked_by, "spec derive --write-map");

    const lines = specDeriveWriteMapTextLines(result);
    assert.ok(lines.includes("Changes written: 3"));
    assert.ok(lines.includes('Map runtime-packet-demo-k9x2 written: global_config.sdk_version: "0.4.18" -> "0.4.38" (saved 2026-09-17T09:00:00.000Z)'), lines.join("\n"));
    assert.equal(lines.some((line) => line.startsWith("Errors:")), false);

    // A second run: the spec and the Map both carry the pin; nothing moves.
    const again = mapProxyMock({ record: mapRecordFixture((draft) => { draft.global_config.sdk_version = "0.4.38"; }) });
    const same = await specDeriveWithMapWriteback({ _: ["spec", "derive"], packet: packetPath, "write-map": true, "proxy-base": MAP_PROXY }, { fetchImpl: again.fetchImpl });
    assert.equal(same.status, "unchanged");
    assert.equal(same.map.status, "unchanged");
    assert.deepEqual(again.calls.map((call) => call.method), ["GET"]);
    assert.equal(readJson(reportPath).evidence.length, 1, "an unchanged Map records nothing");
    assert.ok(specDeriveWriteMapTextLines(same).includes('Map runtime-packet-demo-k9x2 unchanged: already "0.4.38"'));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("spec derive --write-map refuses a Map pin ahead of the repo (warning, exit 0), keeps the local write, and PUTs nothing", async () => {
  const { dir, packetPath, specPath, reportPath } = fixture();
  try {
    const proxy = mapProxyMock({ record: mapRecordFixture((draft) => { draft.global_config.sdk_version = "0.4.40"; }) });
    const result = await specDeriveWithMapWriteback({ _: ["spec", "derive"], packet: packetPath, "write-map": true, "proxy-base": MAP_PROXY }, { fetchImpl: proxy.fetchImpl });
    assert.equal(result.ok, true);
    assert.equal(result.status, "derived");
    assert.equal(readJson(specPath).global_config.sdk_version, "0.4.38");
    assert.equal(result.map.status, "refused");
    assert.equal(result.map.reason, "ahead");
    assert.equal(result.map.before, "0.4.40");
    assert.deepEqual(proxy.calls.map((call) => call.method), ["GET"]);
    const warning = result.warnings.find((issue) => issue.code === "spec.derive.map_ahead");
    assert.ok(warning, JSON.stringify(result.warnings));
    assert.match(warning.message, /records 0\.4\.40, ahead of the repo pin 0\.4\.38/);
    assert.deepEqual(warning.detail, { reason: "ahead", map_pin: "0.4.40", repo_pin: "0.4.38" });
    assert.equal(readJson(reportPath).evidence.length, 0);
    assert.ok(specDeriveWriteMapTextLines(result).includes("Map runtime-packet-demo-k9x2 not written (ahead): see Warnings"));

    // A Map pin the rule cannot order is refused the same way.
    const odd = mapProxyMock({ record: mapRecordFixture((draft) => { draft.global_config.sdk_version = "latest"; }) });
    const held = await specDeriveWithMapWriteback({ _: ["spec", "derive"], packet: packetPath, "write-map": true, "proxy-base": MAP_PROXY }, { fetchImpl: odd.fetchImpl });
    assert.equal(held.ok, true);
    assert.equal(held.map.reason, "pin_unreadable");
    assert.ok(held.warnings.some((issue) => issue.code === "spec.derive.map_pin_unreadable"));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("spec derive --write-map is an error (exit 2) when the Map refuses the write, and the diff still prints beside the error", async () => {
  const { dir, packetPath, specPath, reportPath } = fixture();
  try {
    const proxy = mapProxyMock({ putStatus: 403, putBody: { ok: false, error: "X-Campaign-Key does not match this map's campaign." } });
    const result = await specDeriveWithMapWriteback({ _: ["spec", "derive"], packet: packetPath, "write-map": true, "proxy-base": MAP_PROXY }, { fetchImpl: proxy.fetchImpl });
    assert.equal(result.ok, false);
    assert.equal(result.status, "derived", "the local write stood");
    assert.equal(readJson(specPath).global_config.sdk_version, "0.4.38");
    assert.equal(result.map.status, "failed");
    assert.equal(result.map.reason, "key_mismatch");
    assert.deepEqual(result.errors.map((issue) => issue.code), ["spec.derive.map_key_mismatch"]);
    assert.equal(readJson(reportPath).evidence.length, 0);
    const lines = specDeriveWriteMapTextLines(result);
    assert.equal(lines[0], "Status: DERIVED");
    assert.ok(lines.includes("Changes written: 3"));
    assert.ok(lines.includes("Map runtime-packet-demo-k9x2 not written (key_mismatch): see Errors"));
    assert.ok(lines.some((line) => line.startsWith("- [spec.derive.map_key_mismatch] Map runtime-packet-demo-k9x2 not written: the Map's stored campaign key does not match")));

    const raced = mapProxyMock({ putStatus: 409, putBody: { ok: false, error: "Map changed since you loaded it." } });
    const conflict = await specDeriveWithMapWriteback({ _: ["spec", "derive"], packet: packetPath, "write-map": true, "proxy-base": MAP_PROXY }, { fetchImpl: raced.fetchImpl });
    assert.equal(conflict.ok, false);
    assert.equal(conflict.map.reason, "changed_underneath");

    // No key anywhere: refused before any request.
    const packet = readJson(packetPath);
    const spec = readJson(specPath);
    delete spec.campaign.campaigns_api_key;
    writeJson(specPath, spec);
    delete packet.campaign.api_key_source;
    writeJson(packetPath, packet);
    const keyless = mapProxyMock();
    const noKey = await specDeriveWithMapWriteback({ _: ["spec", "derive"], packet: packetPath, "write-map": true, "proxy-base": MAP_PROXY }, { fetchImpl: keyless.fetchImpl, env: {} });
    assert.equal(noKey.ok, false);
    assert.equal(noKey.map.reason, "key_missing");
    assert.deepEqual(keyless.calls, []);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("spec derive --write-map sends nothing when the pin was not derived, when the local derive is blocked, or without the flag; --dry-run previews the Map write", async () => {
  const { dir, packetPath, campaignsPath, slug } = fixture({ entry: SCAFFOLD_ENTRY });
  try {
    const proxy = mapProxyMock();
    const scaffold = await specDeriveWithMapWriteback({ _: ["spec", "derive"], packet: packetPath, "write-map": true, "proxy-base": MAP_PROXY }, { fetchImpl: proxy.fetchImpl });
    assert.equal(scaffold.ok, true);
    assert.equal(scaffold.status, "partial");
    assert.equal(scaffold.map.status, "skipped");
    assert.equal(scaffold.map.reason, "pin_scaffold_seed");
    assert.deepEqual(proxy.calls, [], "no pin, no request");
    const skipped = scaffold.warnings.find((issue) => issue.code === "spec.derive.map_skipped");
    assert.match(skipped.message, /not derived \(scaffold_seed\)/);
    assert.ok(specDeriveWriteMapTextLines(scaffold).includes("Map not written (pin_scaffold_seed): see Warnings"));

    // Without the flag the Map is never read.
    const plain = await specDeriveWithMapWriteback({ _: ["spec", "derive"], packet: packetPath }, { fetchImpl: proxy.fetchImpl });
    assert.equal(plain.write_map, false);
    assert.equal(plain.map, null);
    assert.deepEqual(proxy.calls, []);

    // A configured entry, dry run: the Map is read and the write previewed.
    const campaigns = readJson(campaignsPath);
    campaigns[slug] = { ...CONFIGURED_ENTRY };
    writeJson(campaignsPath, campaigns);
    const preview = await specDeriveWithMapWriteback({ _: ["spec", "derive"], packet: packetPath, "write-map": true, "proxy-base": MAP_PROXY, "dry-run": true }, { fetchImpl: proxy.fetchImpl });
    assert.equal(preview.status, "dry_run");
    assert.equal(preview.map.status, "would_write");
    assert.equal(preview.map.before, "0.4.18");
    assert.deepEqual(proxy.calls.map((call) => call.method), ["GET"]);
    assert.ok(specDeriveWriteMapTextLines(preview).includes('Map runtime-packet-demo-k9x2 (dry run, nothing sent): would write global_config.sdk_version: "0.4.18" -> "0.4.38"'));

    // A blocked local derive never reaches the Map.
    const blocked = await specDeriveWithMapWriteback({ _: ["spec", "derive"], packet: join(dir, "missing.json"), "write-map": true }, { fetchImpl: proxy.fetchImpl });
    assert.equal(blocked.ok, false);
    assert.equal(blocked.status, "blocked");
    assert.equal(blocked.map.reason, "derive_blocked");
    assert.deepEqual(proxy.calls.map((call) => call.method), ["GET"]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("spec derive rejects a valued --write-map, a bare --proxy-base and a valued --no-live-refs before reading anything, and takes --proxy-base for the live campaign read", async () => {
  const { dir, packetPath, specPath } = fixture();
  try {
    const before = readFileSync(specPath, "utf8");
    await assert.rejects(specDeriveWithMapWriteback({ _: ["spec", "derive"], packet: packetPath, "write-map": "yes" }), /--write-map takes no value \(got "yes"\)/);
    await assert.rejects(specDeriveWithMapWriteback({ _: ["spec", "derive"], packet: packetPath, "write-map": true, "proxy-base": true }), /--proxy-base needs a URL/);
    await assert.rejects(specDeriveWithMapWriteback({ _: ["spec", "derive"], packet: packetPath, "no-live-refs": "yes" }), /--no-live-refs takes no value \(got "yes"\)/);
    // --proxy-base also names the proxy of the live campaign read (#721); with
    // no built _site/ nothing is due, so nothing is sent and the derive runs.
    const fetchCalls = [];
    const proxied = await specDeriveWithMapWriteback({ _: ["spec", "derive"], packet: packetPath, "proxy-base": MAP_PROXY, "dry-run": true }, { fetchImpl: async (url) => { fetchCalls.push(url); throw new Error("no request is due"); } });
    assert.equal(proxied.ok, true);
    assert.equal(proxied.live_campaign, null);
    assert.deepEqual(fetchCalls, []);
    // The local command itself still knows nothing of the two flags.
    assert.throws(() => specDeriveCommand({ _: ["spec", "derive"], packet: packetPath, "write-map": true }), /Unknown flag for spec derive: --write-map/);
    assert.equal(readFileSync(specPath, "utf8"), before);
    const cli = spawnSync("node", [CLI, "spec", "derive", "--packet", packetPath, "--write-map", "now"], { encoding: "utf8" });
    assert.notEqual(cli.status, 0);
    assert.match(cli.stderr, /--write-map takes no value/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("spec derive --write-map end to end: the CLI PUTs the pin to a loopback proxy over http with the clear-text warning, and --json carries the map result", async () => {
  const { dir, packetPath, reportPath } = fixture();
  const received = [];
  const record = mapRecordFixture();
  const server = createServer((req, res) => {
    let body = "";
    req.on("data", (chunk) => { body += chunk; });
    req.on("end", () => {
      received.push({ method: req.method, url: req.url, key: req.headers["x-campaign-key"], hash: req.headers["x-spec-hash"], body: body ? JSON.parse(body) : null });
      res.setHeader("Content-Type", "application/json");
      if (req.method === "GET") {
        res.end(JSON.stringify({ ok: true, data: record, expires_at: null }));
        return;
      }
      res.end(JSON.stringify({ ok: true, map_id: record.map_id, updated: true, spec_identity: { map_id: record.map_id, spec_hash: "map-hash-after", saved_at: "2026-09-17T09:00:00.000Z" }, warnings: [] }));
    });
  });
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  try {
    const base = `http://127.0.0.1:${server.address().port}`;
    // Spawned asynchronously: the mock proxy lives on this test's event loop,
    // and a synchronous spawn would block the very loop the CLI is calling.
    const cli = await new Promise((done) => {
      execFile("node", [CLI, "spec", "derive", "--packet", packetPath, "--write-map", "--proxy-base", base, "--json"], { encoding: "utf8" }, (error, stdout, stderr) => {
        done({ status: error ? error.code : 0, stdout, stderr });
      });
    });
    assert.equal(cli.status, 0, cli.stderr);
    const json = JSON.parse(cli.stdout);
    assert.equal(json.status, "derived");
    assert.equal(json.map.status, "written");
    assert.equal(json.map.proxy_base, base);
    assert.equal(json.map.recorded, "assembly_report");
    assert.match(cli.stderr, /spec derive --write-map: http:\/\/127\.0\.0\.1:\d+ is plain http — the Campaigns API key travels in clear/);
    assert.deepEqual(received.map((call) => [call.method, call.url]), [
      ["GET", "/api/spec/runtime-packet-demo-k9x2"],
      ["PUT", "/api/maps/runtime-packet-demo-k9x2"],
    ]);
    assert.equal(received[1].key, "fixture-campaigns-key");
    assert.equal(received[1].hash, "map-hash-before");
    assert.equal(received[1].body.global_config.sdk_version, "0.4.38");
    assert.equal(readJson(reportPath).evidence.length, 1);
  } finally {
    server.closeAllConnections?.();
    await new Promise((done) => server.close(done));
    rmSync(dir, { recursive: true, force: true });
  }
});

// The record step after a Map write answers three ways when the Assembly
// Report commit throws. The mock proxy's PUT handler runs between the local
// derive and that commit, so it is where the report is perturbed.
test("spec derive --write-map reports the record as unknown when the Assembly Report cannot be read back after a failed commit, without claiming the line is absent", async () => {
  const { dir, packetPath, reportPath } = fixture();
  try {
    const proxy = mapProxyMock();
    const torn = { calls: [], fetchImpl: async (url, init = {}) => {
      if ((init.method || "GET") === "PUT") writeFileSync(reportPath, "{torn");
      return proxy.fetchImpl(url, init);
    } };
    const result = await specDeriveWithMapWriteback({ _: ["spec", "derive"], packet: packetPath, "write-map": true, "proxy-base": MAP_PROXY }, { fetchImpl: torn.fetchImpl });
    assert.equal(result.ok, true);
    assert.equal(result.map.status, "written", "the Map write itself succeeded");
    assert.equal(result.map.recorded, "unknown");
    const warning = result.warnings.find((issue) => issue.code === "spec.derive.map_recorded_status_unknown");
    assert.ok(warning, JSON.stringify(result.warnings));
    assert.match(warning.message, /could not be read back .* whether the line landed is unknown/);
    assert.match(warning.message, /Map write-back: global_config\.sdk_version 0\.4\.18 -> 0\.4\.38/);
    assert.equal(result.warnings.some((issue) => issue.code === "spec.derive.map_not_recorded"), false, "unknown is never flattened into absent");
    assert.ok(specDeriveWriteMapTextLines(result).some((line) => line.startsWith("Map runtime-packet-demo-k9x2 written:") && line.includes("Assembly Report record unverified")));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("spec derive --write-map tells a line that landed (doctor stamp failed) from one that did not (report unwritable)", { skip: process.getuid?.() === 0 ? "permission tests need a non-root user" : false }, async () => {
  const landed = fixture();
  const absent = fixture();
  try {
    // Landed: the report lives outside the runtime directory (--report), the
    // doctor sidecar inside it; the directory turns read-only after the Map
    // write, so the evidence line is written and only the stale stamp fails.
    const elsewhere = join(landed.dir, "elsewhere", "assembly-report.json");
    mkdirSync(dirname(elsewhere), { recursive: true });
    writeFileSync(elsewhere, readFileSync(landed.reportPath));
    const runtimeDir = join(landed.targetRepo, ".campaign-runtime");
    writeJson(join(landed.targetRepo, DOCTOR_SIDECAR_REL_PATH), { schema_version: "campaigns-os-doctor-output/v1", ok: true, status: "ready" });
    const proxyA = mapProxyMock();
    const lockAfterPut = { fetchImpl: async (url, init = {}) => {
      if ((init.method || "GET") === "PUT") chmodSync(runtimeDir, 0o555);
      return proxyA.fetchImpl(url, init);
    } };
    let first;
    try {
      first = await specDeriveWithMapWriteback({ _: ["spec", "derive"], packet: landed.packetPath, report: elsewhere, "write-map": true, "proxy-base": MAP_PROXY }, { fetchImpl: lockAfterPut.fetchImpl });
    } finally {
      chmodSync(runtimeDir, 0o755);
    }
    assert.equal(first.map.status, "written");
    assert.equal(first.map.recorded, "assembly_report");
    assert.ok(readJson(elsewhere).evidence.some((line) => line.startsWith("Map write-back: global_config.sdk_version 0.4.18 -> 0.4.38")), "the line is on disk");
    assert.ok(first.warnings.some((issue) => issue.code === "spec.derive.map_doctor_sidecar_not_marked"), JSON.stringify(first.warnings));
    assert.equal(first.warnings.some((issue) => issue.code === "spec.derive.map_not_recorded" || issue.code === "spec.derive.map_recorded_status_unknown"), false);

    // Absent: the report itself sits in the directory that turns read-only,
    // so the commit fails before writing; the read-back finds no line.
    const absentDir = join(absent.targetRepo, ".campaign-runtime");
    const proxyB = mapProxyMock();
    const lockReport = { fetchImpl: async (url, init = {}) => {
      if ((init.method || "GET") === "PUT") chmodSync(absentDir, 0o555);
      return proxyB.fetchImpl(url, init);
    } };
    let second;
    try {
      second = await specDeriveWithMapWriteback({ _: ["spec", "derive"], packet: absent.packetPath, "write-map": true, "proxy-base": MAP_PROXY }, { fetchImpl: lockReport.fetchImpl });
    } finally {
      chmodSync(absentDir, 0o755);
    }
    assert.equal(second.map.status, "written");
    assert.equal(second.map.recorded, null);
    assert.deepEqual(readJson(absent.reportPath).evidence, [], "nothing landed");
    const warning = second.warnings.find((issue) => issue.code === "spec.derive.map_not_recorded");
    assert.ok(warning, JSON.stringify(second.warnings));
    assert.match(warning.message, /Keep this result: Map write-back/);
    assert.ok(specDeriveWriteMapTextLines(second).some((line) => line.includes("not recorded on the Assembly Report")));
  } finally {
    rmSync(landed.dir, { recursive: true, force: true });
    rmSync(absent.dir, { recursive: true, force: true });
  }
});

// ----- #721: pages from the page tree, offers and packages from the live campaign

// The example spec's four pages as page-kit files, with the frontmatter
// prepare-build projects (page_type and the links between pages).
const TREE_WITH_LINKS = Object.freeze([
  { path: "landing.html", basename: "landing", route: "landing/", permalink: null, page_type: "product", next_url: "/runtime-packet-demo/checkout/" },
  { path: "checkout.html", basename: "checkout", route: "checkout/", permalink: null, page_type: "checkout", next_url: "/runtime-packet-demo/upsell/" },
  { path: "upsell.html", basename: "upsell", route: "upsell/", permalink: null, page_type: "upsell", next_url: "/runtime-packet-demo/receipt/", decline_url: "/runtime-packet-demo/receipt/" },
  { path: "receipt.html", basename: "receipt", route: "receipt/", permalink: null, page_type: "receipt" },
]);
const PROJECTED = new Map([["landing", "landing.html"], ["checkout", "checkout.html"], ["upsell", "upsell.html"], ["receipt", "receipt.html"]]);

function neverBuiltUpsell() {
  return specFixture((draft) => {
    const page = draft.funnels[0].pages[2];
    page.id = "planned-offer";
    page.page_url = "unused-offer/";
    page.packages = [{ ref_id: "42", name: "Example package", price: "19.00", qty: 1 }];
    page.offers = [{ ref_id: "7", code: "EXTRA" }];
    draft.funnels[0].pages[1].success_url = page.id;
    draft.funnels[0].pages[1].sdk_hints.meta_tags["next-success-url"] = page.page_url;
    draft.funnel_pages = structuredClone(draft.funnels[0].pages);
  });
}

const PACKAGE_TREE = TREE_WITH_LINKS.map((file) => file.basename === "upsell" ? { ...file, package_refs: ["42"] } : file);
const NEVER_BUILT_BINDINGS = new Map([...PROJECTED].filter(([id]) => id !== "upsell"));
const neverBuiltPlan = (spec = neverBuiltUpsell(), pageFiles = PACKAGE_TREE, extra = {}) => planSpecDerive({
  spec, entry: CONFIGURED_ENTRY, pageFiles, packetBindings: NEVER_BUILT_BINDINGS, publicRouteSlug: "runtime-packet-demo", handedOff: true, ...extra,
});

test("planSpecDerive re-points a never-built upsell on a unique exact package match without inserting a page", () => {
  const original = neverBuiltUpsell();
  const plan = neverBuiltPlan(original);
  assert.deepEqual(plan.page_scope.added, [], "the built upsell must not be inserted beside the never-built page");
  assert.equal(plan.changes.some((row) => row.op), false);
  assert.deepEqual(plan.changes.filter((row) => row.page_id === "planned-offer").map((row) => [row.field, row.before, row.after]), [
    ["funnels[0].pages[2].page_url", "unused-offer/", "upsell/"],
    ["funnel_pages[2].page_url", "unused-offer/", "upsell/"],
  ]);
  assert.match(plan.changes.find((row) => row.field === "funnels[0].pages[2].page_url").source, /upsell.html.*matched by the packages it sells/);
  assert.equal(plan.not_derived.some((row) => row.page_id === "planned-offer"), false);
  assert.deepEqual(plan.stale_hints.map((row) => [row.page_id, row.target_page_id, row.derived_route]), [["checkout", "planned-offer", "upsell/"]]);
  const written = applySpecDerive(structuredClone(original), plan);
  assert.equal(written.funnels[0].pages.filter((page) => page.type === "upsell").length, 1);
  assert.deepEqual(written.funnels[0].pages[2], { ...original.funnels[0].pages[2], page_url: "upsell/" });
  assert.deepEqual(written.funnel_pages[2], { ...original.funnel_pages[2], page_url: "upsell/" });
  assert.deepEqual(neverBuiltPlan(written).page_scope.added, [], "a second derive uses the route binding");
});

test("planSpecDerive holds two exact files for one never-built page", () => {
  const tree = [...PACKAGE_TREE, { ...PACKAGE_TREE[2], path: "alternate.html", basename: "alternate", route: "alternate/" }];
  const plan = neverBuiltPlan(neverBuiltUpsell(), tree);
  assert.deepEqual(plan.page_scope.added, []);
  assert.equal(plan.changes.some((row) => row.page_id === "planned-offer"), false);
  const pairs = plan.not_derived.filter((row) => row.reason === "page_likely_pair");
  assert.deepEqual(pairs.map((row) => [row.field, row.page_id]), [["page file upsell.html", "planned-offer"], ["page file alternate.html", "planned-offer"]]);
  for (const row of pairs) assert.match(row.detail, /not one-to-one.*page_url.*by hand.*remove the page.*derive again/);
});

test("planSpecDerive compares package refs as sets across the existing spec ref spellings", () => {
  const spec = neverBuiltUpsell();
  spec.funnels[0].pages[2].packages = [{ ref_id: 42 }, { package_ref_id: "43" }, { package_id: "44" }, { id: "45" }, { ref_id: "42" }];
  const tree = PACKAGE_TREE.map((file) => file.basename === "upsell" ? { ...file, package_refs: ["45", "44", "43", "42", "42"] } : file);
  const plan = neverBuiltPlan(spec, tree);
  assert.deepEqual(plan.page_scope.added, []);
  assert.equal(plan.changes.find((row) => row.field === "funnels[0].pages[2].page_url").after, "upsell/");
  assert.deepEqual(applySpecDerive(structuredClone(spec), plan).funnels[0].pages[2].packages, spec.funnels[0].pages[2].packages);
});

test("planSpecDerive holds one exact file for two never-built pages", () => {
  const spec = neverBuiltUpsell();
  spec.funnels[0].pages.push({ ...structuredClone(spec.funnels[0].pages[2]), id: "other-offer", page_url: "other-unused/" });
  const plan = neverBuiltPlan(spec);
  assert.deepEqual(plan.page_scope.added, []);
  assert.equal(plan.changes.some((row) => row.page_id === "planned-offer" || row.page_id === "other-offer"), false);
  assert.deepEqual(plan.not_derived.filter((row) => row.reason === "page_likely_pair").map((row) => [row.field, row.page_id]), [["page file upsell.html", "planned-offer"], ["page file upsell.html", "other-offer"]]);
});

test("planSpecDerive includes offers' package refs in the exact set, excluding offer ids and codes", () => {
  for (const field of ["package_id", "package_ref_id"]) {
    const spec = neverBuiltUpsell();
    spec.funnels[0].pages[2].offers = [{ [field]: "43", ref_id: "7", id: "8", code: "EXTRA" }];
    const partial = neverBuiltPlan(spec);
    assert.deepEqual(partial.page_scope.added.map((row) => row.page_id), ["upsell"]);
    assert.equal(partial.changes.some((row) => row.page_id === "planned-offer"), false);
    assert.match(partial.not_derived.find((row) => row.reason === "page_likely_pair").detail, /share package refs.*still added/);
    const tree = PACKAGE_TREE.map((file) => file.basename === "upsell" ? { ...file, package_refs: ["42", "43"] } : file);
    const exact = neverBuiltPlan(spec, tree);
    assert.deepEqual(exact.page_scope.added, []);
    assert.equal(exact.changes.find((row) => row.field === "funnels[0].pages[2].page_url").after, "upsell/");
    assert.deepEqual(applySpecDerive(structuredClone(spec), exact).funnels[0].pages[2].offers, spec.funnels[0].pages[2].offers);
  }
});

test("planSpecDerive re-points an offers-only package set and combines both offer package fields", () => {
  for (const offer of [{ package_id: "42" }, { package_ref_id: 42 }, { package_id: "42", package_ref_id: "43" }]) {
    const spec = neverBuiltUpsell();
    const page = spec.funnels[0].pages[2];
    delete page.packages;
    page.offers = [{ ...offer, ref_id: "7", id: "8", code: "EXTRA" }];
    const refs = [...new Set(Object.values(offer).map(String))];
    const tree = PACKAGE_TREE.map((file) => file.basename === "upsell" ? { ...file, package_refs: refs } : file);
    const plan = neverBuiltPlan(spec, tree);
    assert.deepEqual(plan.page_scope.added, []);
    assert.equal(plan.not_derived.some((row) => row.page_id === page.id), false);
    assert.deepEqual(applySpecDerive(structuredClone(spec), plan).funnels[0].pages[2], { ...page, page_url: "upsell/" });
  }
});

test("planSpecDerive adds a partial package overlap and notes the possible pair", () => {
  const tree = PACKAGE_TREE.map((file) => file.basename === "upsell" ? { ...file, package_refs: ["42", "43"] } : file);
  const plan = neverBuiltPlan(neverBuiltUpsell(), tree);
  assert.deepEqual(plan.page_scope.added.map((row) => row.page_id), ["upsell"]);
  assert.equal(plan.changes.some((row) => row.page_id === "planned-offer"), false);
  const note = plan.not_derived.find((row) => row.reason === "page_likely_pair");
  assert.deepEqual([note.field, note.page_id], ["page file upsell.html", "planned-offer"]);
  assert.match(note.detail, /share package refs.*still added.*page_url.*by hand/);
});

test("planSpecDerive package matching leaves pre-handoff and unrelated trees byte-for-byte unchanged", () => {
  const withoutRefs = PACKAGE_TREE.map(({ package_refs, ...file }) => file);
  assert.equal(JSON.stringify(neverBuiltPlan(neverBuiltUpsell(), PACKAGE_TREE, { handedOff: false })), JSON.stringify(neverBuiltPlan(neverBuiltUpsell(), withoutRefs, { handedOff: false })));
  for (const refs of [[], ["99"]]) {
    const tree = PACKAGE_TREE.map((file) => file.basename === "upsell" ? { ...file, package_refs: refs } : file);
    assert.equal(JSON.stringify(neverBuiltPlan(neverBuiltUpsell(), tree)), JSON.stringify(neverBuiltPlan(neverBuiltUpsell(), withoutRefs)));
  }
  const noPackages = neverBuiltUpsell();
  noPackages.funnels[0].pages[2].packages = [];
  assert.equal(JSON.stringify(neverBuiltPlan(noPackages)), JSON.stringify(neverBuiltPlan(noPackages, withoutRefs)));
  const otherType = PACKAGE_TREE.map((file) => file.basename === "upsell" ? { ...file, page_type: "product" } : file);
  assert.equal(JSON.stringify(neverBuiltPlan(neverBuiltUpsell(), otherType)), JSON.stringify(neverBuiltPlan(neverBuiltUpsell(), otherType.map(({ package_refs, ...file }) => file))));
  assert.equal(JSON.stringify(neverBuiltPlan(specFixture())), JSON.stringify(neverBuiltPlan(specFixture(), withoutRefs)), "no stale page");
});

test("planSpecDerive gives the gone-page rename hold priority over package matches", () => {
  const spec = neverBuiltUpsell();
  spec.funnels[0].pages.push({ id: "gone-offer", type: "upsell", page_url: "gone/", packages: [{ ref_id: "42" }] });
  const plan = neverBuiltPlan(spec, PACKAGE_TREE, { packetBindings: new Map([...NEVER_BUILT_BINDINGS, ["gone-offer", "gone.html"]]) });
  assert.deepEqual(plan.page_scope.added, []);
  assert.equal(plan.changes.some((row) => row.page_id === "planned-offer" || row.page_id === "gone-offer"), false);
  assert.equal(plan.not_derived.some((row) => row.reason === "page_likely_pair"), false);
  assert.deepEqual(plan.not_derived.filter((row) => row.reason === "page_renamed").map((row) => row.page_id), ["upsell", "gone-offer"]);
});

test("spec derive reads literal package refs from page files, previews the re-point and writes it", async () => {
  const fx = fixture({ spec: (draft) => Object.assign(draft, neverBuiltUpsell()) });
  try {
    const packet = readJson(fx.packetPath);
    packet.source_html.pages = packet.source_html.pages.filter((page) => page.page_id !== "upsell");
    writeJson(fx.packetPath, packet);
    const report = readJson(fx.reportPath);
    report.stages.deploy.status = "completed";
    writeJson(fx.reportPath, report);
    const pageTree = join(fx.targetRepo, "src", "runtime-packet-demo");
    writeFileSync(join(pageTree, "upsell.html"), '---\npage_type: upsell\n---\n<button data-next-package-id="{{ package.ref_id }}">Dynamic</button>\n');
    const dynamic = await specDeriveCommand({ packet: fx.packetPath, "dry-run": true });
    assert.equal(dynamic.changes.some((row) => row.page_id === "planned-offer"), false, "Liquid is not a literal package ref");
    writeFileSync(join(pageTree, "upsell.html"), '---\npage_type: upsell\n---\n<button data-next-package-id="42">Accept</button>\n<button data-package-id="42">Accept again</button>\n');
    const before = readFileSync(fx.specPath, "utf8");
    const preview = await specDeriveCommand({ packet: fx.packetPath, "dry-run": true });
    assert.deepEqual(preview.page_scope.added, []);
    assert.equal(preview.changes.find((row) => row.page_id === "planned-offer").after, "upsell/");
    assert.equal(readFileSync(fx.specPath, "utf8"), before);
    assert.match(specDeriveTextLines(preview).join("\n"), /unused-offer\/.*upsell\/.*matched by the packages it sells/);
    const result = await specDeriveCommand({ packet: fx.packetPath });
    assert.equal(result.written, true);
    assert.deepEqual(result.changes, preview.changes);
    const written = readJson(fx.specPath);
    assert.deepEqual(written.funnels[0].pages[2], { ...neverBuiltUpsell().funnels[0].pages[2], page_url: "upsell/" });
    assert.equal(written.funnels[0].pages.length, 4);
  } finally {
    rmSync(fx.dir, { recursive: true, force: true });
  }
});

const LITERAL_PACKAGE_CASES = [
  ["quoted attribute", '<button data-next-package-id="42">Accept</button>', ["42"]],
  ["unquoted legacy attribute", '<button data-package-id=42>Accept</button>', ["42"]],
  ["entity-encoded attribute", '<button DATA-NEXT-PACKAGE-ID="&#52;2">Accept</button>', ["42"]],
  ["integer config", '<script>const config = {packageId: 42};</script>', ["42"]],
  ["quoted config key and id", '<script>const config = {"packageId": "42"};</script>', ["42"]],
  ["single-quoted inline config", '<button onclick="accept({packageId: \'42\'})">Accept</button>', ["42"]],
  ["Liquid output attribute", '<button data-next-package-id="{{ package.ref_id }}">Dynamic</button>', []],
  ["embedded Liquid output attribute", '<button data-package-id="42{{ suffix }}">Dynamic</button>', []],
  ["Liquid tag attribute", '<button data-next-package-id="{% if enabled %}42{% endif %}">Dynamic</button>', []],
  ["embedded Liquid tag attribute", '<button data-package-id="42{% assign value = 1 %}">Dynamic</button>', []],
  ["config arithmetic", '<script>const config = {packageId: 42 + 1};</script>', []],
  ["config identifier", '<script>const config = {packageId: base42};</script>', []],
  ["config indexed value", '<script>const config = {packageId: ids[0]};</script>', []],
  ["config template literal", '<script>const config = {packageId: `42`};</script>', []],
  ["config interpolated template", '<script>const config = {packageId: `42${suffix}`};</script>', []],
  ["quoted config continuation", '<script>const config = {packageId: "42" + suffix};</script>', []],
  ["config property continuation", '<script>const config = {packageId: 42..toString()};</script>', []],
  ["config call continuation", '<script>const config = {packageId: 42()};</script>', []],
  ["inline config expression", '<button onclick="accept({packageId: 42 + 1})">Accept</button>', []],
  ["Liquid config value", '<script>const config = {packageId: "{{ package.ref_id }}"};</script>', []],
  ["Liquid comment attribute", '{% comment %}<button data-next-package-id="42">Hidden</button>{% endcomment %}', []],
  ["Liquid raw attribute", '{% raw %}<button data-package-id="42">Raw</button>{% endraw %}', []],
  ["Liquid comment config", '{%- comment -%}<script>const config = {packageId: 42};</script>{%- endcomment -%}', []],
  ["Liquid raw config", '{%- raw -%}<script>const config = {packageId: 42};</script>{%- endraw -%}', []],
];

test("spec derive page-file rows require every package value to be a complete literal", async (t) => {
  const fx = fixture({ spec: (draft) => Object.assign(draft, neverBuiltUpsell()) });
  try {
    const packet = readJson(fx.packetPath);
    packet.source_html.pages = packet.source_html.pages.filter((page) => page.page_id !== "upsell");
    writeJson(fx.packetPath, packet);
    const report = readJson(fx.reportPath);
    report.stages.deploy.status = "completed";
    writeJson(fx.reportPath, report);
    for (const [name, markup, refs] of LITERAL_PACKAGE_CASES) {
      await t.test(name, async () => {
        // A second literal proves a dynamic value poisons the entire file's
        // set, rather than leaving a misleading partial match on package 42.
        const content = `---\npage_type: upsell\n---\n<button data-next-package-id="42">Literal</button>\n${markup}`;
        assert.deepEqual([...extractRenderedPackageRefs(markup, { literalPackages: true })], refs);
        assert.deepEqual([...extractRenderedPackageRefs(content, { literalPackages: true })], refs);
        writeFileSync(join(fx.targetRepo, "src", "runtime-packet-demo", "upsell.html"), content);
        const plan = await specDeriveCommand({ packet: fx.packetPath, "dry-run": true });
        if (refs.length) {
          assert.deepEqual(plan.page_scope.added, []);
          assert.equal(plan.changes.find((row) => row.page_id === "planned-offer").after, "upsell/");
        } else {
          assert.deepEqual(plan.page_scope.added.map((row) => row.page_id), ["upsell"]);
          assert.equal(plan.changes.some((row) => row.page_id === "planned-offer"), false);
          assert.equal(plan.not_derived.some((row) => row.reason === "page_likely_pair"), false);
          assert.ok(plan.not_derived.some((row) => row.page_id === "planned-offer" && row.reason === "page_file_not_found"));
        }
      });
    }
  } finally {
    rmSync(fx.dir, { recursive: true, force: true });
  }
});

test("planSpecDerive adds a page the tree builds after handoff, appended by id, with its routing from the frontmatter links, and order reported as not derived", () => {
  const tree = [
    ...TREE_WITH_LINKS.map((file) => (file.basename === "upsell" ? { ...file, next_url: "/runtime-packet-demo/upsell-2/" } : file)),
    { path: "upsell-2.html", basename: "upsell-2", route: "upsell-2/", permalink: null, page_type: "upsell", next_url: "/runtime-packet-demo/receipt/", decline_url: "/runtime-packet-demo/receipt/" },
  ];
  const plan = planSpecDerive({ spec: specFixture(), entry: CONFIGURED_ENTRY, pageFiles: tree, packetBindings: PROJECTED, publicRouteSlug: "runtime-packet-demo", handedOff: true });
  assert.deepEqual(plan.page_scope.added, [{ page_id: "upsell-2", file: "upsell-2.html", type: "upsell", route: "upsell-2/" }]);
  const insert = plan.changes.find((row) => row.op === "insert");
  assert.deepEqual([insert.field, insert.after], ["funnels[0].pages[4]", { id: "upsell-2", type: "upsell", page_url: "upsell-2/", on_accept: "receipt", on_decline: "receipt" }]);
  assert.deepEqual(plan.changes.filter((row) => row.field === "funnels[0].pages[2].on_accept").map((row) => [row.before, row.after, row.source]), [["receipt", "upsell-2", "upsell.html frontmatter next_url"]]);
  assert.deepEqual(plan.not_derived.map((row) => [row.field, row.reason]), [["funnels[0].pages[4].packages", "page_packages_not_derived"], ["funnels[0].pages[4].order", "page_order_not_derived"]]);
  // The hint on the re-pointed edge moves with it, spelled as it was; the
  // decline edge kept its target, so its hint is left alone.
  assert.deepEqual(plan.changes.filter((row) => row.field.includes(".sdk_hints.")).map((row) => [row.field, row.before, row.after]), [["funnels[0].pages[2].sdk_hints.meta_tags.next-upsell-accept-url", "receipt/", "upsell-2/"]]);
  assert.deepEqual(plan.stale_hints, [], "no hint is left stale by the plan");
  const spec = applySpecDerive(specFixture(), plan);
  assert.deepEqual(spec.funnels[0].pages.map((page) => page.id), ["landing", "checkout", "upsell", "receipt", "upsell-2"]);
  assert.equal(spec.funnels[0].pages[2].on_accept, "upsell-2");
  assert.equal(spec.funnels[0].pages[2].sdk_hints.meta_tags["next-upsell-accept-url"], "upsell-2/");
  assert.deepEqual(staleRoutingHints(spec, { publicRouteSlug: "runtime-packet-demo" }), [], "doctor's check passes on the written spec");

  // Before handoff the design source decides the pages: the file is listed,
  // nothing is added.
  const before = planSpecDerive({ spec: specFixture(), entry: CONFIGURED_ENTRY, pageFiles: tree, packetBindings: PROJECTED, publicRouteSlug: "runtime-packet-demo", handedOff: false });
  assert.deepEqual(before.page_scope.unclaimed, ["upsell-2.html"]);
  assert.equal(before.changes.some((row) => row.op), false);
  assert.equal(before.changes.some((row) => row.field.endsWith(".on_accept")), false);
});

test("planSpecDerive removes, after handoff, a page whose projected file is gone, re-points the edge that named it, and never removes a page the build did not write", () => {
  const tree = TREE_WITH_LINKS
    .filter((file) => file.basename !== "upsell")
    .map((file) => (file.basename === "checkout" ? { ...file, next_url: "/runtime-packet-demo/receipt/" } : file));
  const plan = planSpecDerive({ spec: specFixture(), entry: CONFIGURED_ENTRY, pageFiles: tree, packetBindings: PROJECTED, publicRouteSlug: "runtime-packet-demo", handedOff: true });
  assert.deepEqual(plan.page_scope.removed, [{ page_id: "upsell", file: "upsell.html" }]);
  assert.deepEqual(plan.changes.filter((row) => row.op === "remove").map((row) => row.field), ["funnels[0].pages[2]"]);
  assert.deepEqual(plan.changes.filter((row) => row.field.endsWith(".success_url")).map((row) => [row.before, row.after]), [["upsell", "receipt"]]);
  assert.equal(plan.not_derived.some((row) => row.page_id === "upsell"), false, "a removed page is not also reported as not found");
  const spec = applySpecDerive(specFixture(), plan);
  assert.deepEqual(spec.funnels[0].pages.map((page) => page.id), ["landing", "checkout", "receipt"]);
  assert.equal(spec.funnels[0].pages[1].success_url, "receipt");
  assert.equal(spec.funnels[0].pages[1].sdk_hints.meta_tags["next-success-url"], "receipt/");
  assert.deepEqual(staleRoutingHints(spec, { publicRouteSlug: "runtime-packet-demo" }), []);

  // No projection named the file: the page was never built, so it is only
  // not found.
  const unbuilt = planSpecDerive({ spec: specFixture(), entry: CONFIGURED_ENTRY, pageFiles: tree, packetBindings: new Map(), publicRouteSlug: "runtime-packet-demo", handedOff: true });
  assert.deepEqual(unbuilt.page_scope.removed, []);
  assert.deepEqual(unbuilt.not_derived.filter((row) => row.page_id === "upsell").map((row) => row.reason), ["page_file_not_found"]);
  // The guard: a page op only ever touches a page list.
  assert.throws(() => applySpecDerive(specFixture(), { changes: [{ field: "campaign", path: ["campaign"], op: "remove" }] }), /Refusing to remove "campaign"/);
});

test("planSpecDerive removes, after handoff, a page with no projection whose built page a recorded rebuild removed", () => {
  const tree = TREE_WITH_LINKS
    .filter((file) => file.basename !== "upsell")
    .map((file) => (file.basename === "checkout" ? { ...file, next_url: "/runtime-packet-demo/receipt/" } : file));
  // A template stock page: no projection names its file, so only the
  // recorded rebuild that removed upsell/index.html says it was built.
  const plan = planSpecDerive({ spec: specFixture(), entry: CONFIGURED_ENTRY, pageFiles: tree, packetBindings: new Map(), removedBuiltPaths: ["upsell/index.html"], publicRouteSlug: "runtime-packet-demo", handedOff: true });
  assert.deepEqual(plan.page_scope.removed, [{ page_id: "upsell", file: "upsell/index.html" }]);
  assert.deepEqual(plan.changes.filter((row) => row.op === "remove").map((row) => [row.field, row.source]), [["funnels[0].pages[2]", "upsell/index.html (removed from the build by a recorded rebuild)"]]);
  assert.equal(plan.not_derived.some((row) => row.page_id === "upsell"), false, "a removed page is not also reported as not found");
  assert.deepEqual(applySpecDerive(specFixture(), plan).funnels[0].pages.map((page) => page.id), ["landing", "checkout", "receipt"]);
  // A page_url that carries the served slug names the same built page.
  const slugged = specFixture((draft) => { draft.funnels[0].pages[2].page_url = "/runtime-packet-demo/upsell/"; });
  assert.deepEqual(planSpecDerive({ spec: slugged, entry: CONFIGURED_ENTRY, pageFiles: tree, packetBindings: new Map(), removedBuiltPaths: ["upsell/index.html"], publicRouteSlug: "runtime-packet-demo", handedOff: true }).page_scope.removed, [{ page_id: "upsell", file: "upsell/index.html" }]);
  // Before handoff, or with no recorded removal, the page is only not found.
  for (const extra of [{ handedOff: false }, { removedBuiltPaths: [] }]) {
    const kept = planSpecDerive({ spec: specFixture(), entry: CONFIGURED_ENTRY, pageFiles: tree, packetBindings: new Map(), removedBuiltPaths: ["upsell/index.html"], publicRouteSlug: "runtime-packet-demo", handedOff: true, ...extra });
    assert.deepEqual(kept.page_scope.removed, []);
    assert.deepEqual(kept.not_derived.filter((row) => row.page_id === "upsell").map((row) => row.reason), ["page_file_not_found"]);
  }
  // A page whose file the tree still has binds first: neither a stale removal
  // record nor the recorded build's own path removes it.
  const bound = planSpecDerive({ spec: specFixture(), entry: CONFIGURED_ENTRY, pageFiles: TREE_WITH_LINKS, packetBindings: new Map(), removedBuiltPaths: ["upsell/index.html"], recordedBuiltPaths: ["upsell/index.html"], publicRouteSlug: "runtime-packet-demo", handedOff: true });
  assert.deepEqual(bound.page_scope.removed, []);
  assert.equal(bound.not_derived.some((row) => row.page_id === "upsell"), false);
});

test("planSpecDerive keeps a rooted routing hint rooted when it re-points the edge, and reports a hint an added page leaves stale", () => {
  const rooted = () => specFixture((draft) => { draft.funnels[0].pages[2].sdk_hints.meta_tags["next-upsell-accept-url"] = "/runtime-packet-demo/receipt/"; });
  const tree = [
    ...TREE_WITH_LINKS.map((file) => (file.basename === "upsell" ? { ...file, next_url: "/runtime-packet-demo/upsell-2/" } : file)),
    { path: "upsell-2.html", basename: "upsell-2", route: "upsell-2/", permalink: null, page_type: "upsell", next_url: "/runtime-packet-demo/receipt/", decline_url: "/runtime-packet-demo/receipt/" },
  ];
  const plan = planSpecDerive({ spec: rooted(), entry: CONFIGURED_ENTRY, pageFiles: tree, packetBindings: PROJECTED, publicRouteSlug: "runtime-packet-demo", handedOff: true });
  assert.equal(plan.changes.find((row) => row.field.endsWith("next-upsell-accept-url")).after, "/runtime-packet-demo/upsell-2/");

  // The checkout's hint names the upsell's old route, which the tree moved:
  // a hint derive did not re-point is still reported, read off the planned spec.
  const moved = TREE_WITH_LINKS.map((file) => (file.basename === "upsell" ? { ...file, path: "upsell.html", route: "upsell-1/", permalink: "/runtime-packet-demo/upsell-1/" } : file));
  const stale = planSpecDerive({ spec: specFixture(), entry: CONFIGURED_ENTRY, pageFiles: moved, packetBindings: PROJECTED, publicRouteSlug: "runtime-packet-demo", handedOff: true });
  assert.deepEqual(stale.stale_hints.map((hint) => [hint.page_id, hint.tag, hint.derived_route]), [["checkout", "next-success-url", "upsell-1/"]]);
});

test("planSpecDerive holds a page whose file is gone and a new file of the same type as a probable rename, and writes neither", () => {
  const tree = [
    ...TREE_WITH_LINKS.filter((file) => file.basename !== "upsell").map((file) => (file.basename === "checkout" ? { ...file, next_url: "/runtime-packet-demo/upsell-1/" } : file)),
    { path: "upsell-1.html", basename: "upsell-1", route: "upsell-1/", permalink: null, page_type: "upsell", next_url: "/runtime-packet-demo/receipt/", decline_url: "/runtime-packet-demo/receipt/" },
  ];
  const plan = planSpecDerive({ spec: specFixture(), entry: CONFIGURED_ENTRY, pageFiles: tree, packetBindings: PROJECTED, publicRouteSlug: "runtime-packet-demo", handedOff: true });
  assert.deepEqual([plan.page_scope.added, plan.page_scope.removed], [[], []]);
  assert.equal(plan.changes.some((row) => row.op), false);
  assert.equal(plan.changes.some((row) => row.field.endsWith(".success_url")), false, "no edge is re-pointed at a page that was not added");
  assert.deepEqual(plan.not_derived.filter((row) => row.reason === "page_renamed").map((row) => row.page_id).sort(), ["upsell", "upsell-1"]);
  assert.match(plan.not_derived.find((row) => row.page_id === "upsell-1").detail, /set that page's page_url to "upsell-1\/"/);
  const spec = applySpecDerive(specFixture(), plan);
  assert.deepEqual(spec.funnels[0].pages[2].packages, specFixture().funnels[0].pages[2].packages, "the upsell's authored packages are kept");

  // A downsell's file is page_type upsell, so a renamed downsell file is held
  // the same way: the hold compares page-kit types, not spec types.
  const downsell = () => specFixture((draft) => { draft.funnels[0].pages[2].type = "downsell"; });
  const renamed = tree.map((file) => (file.basename === "upsell-1" ? { ...file, path: "downsell-1.html", basename: "downsell-1", route: "downsell-1/" } : file));
  const held = planSpecDerive({ spec: downsell(), entry: CONFIGURED_ENTRY, pageFiles: renamed, packetBindings: PROJECTED, publicRouteSlug: "runtime-packet-demo", handedOff: true });
  assert.deepEqual([held.page_scope.added, held.page_scope.removed], [[], []]);
  assert.deepEqual(held.not_derived.filter((row) => row.reason === "page_renamed").map((row) => row.page_id).sort(), ["downsell-1", "upsell"]);
  assert.deepEqual(applySpecDerive(downsell(), held).funnels[0].pages[2].packages, downsell().funnels[0].pages[2].packages, "the downsell's authored packages are kept");
});

test("planSpecDerive adds a checkout file that carries next_step as a step or a select page routed by next_step, never by the Checkout's next_url", () => {
  const withStep = (facts) => [
    ...TREE_WITH_LINKS.map((file) => (file.basename === "landing" ? { ...file, next_url: "/runtime-packet-demo/step-2/" } : file)),
    { path: "step-2.html", basename: "step-2", route: "step-2/", permalink: null, page_type: "checkout", next_url: "/runtime-packet-demo/upsell/", next_step: "/runtime-packet-demo/checkout/", ...facts },
  ];
  const insertOf = (spec, tree) => {
    const plan = planSpecDerive({ spec, entry: CONFIGURED_ENTRY, pageFiles: tree, packetBindings: PROJECTED, publicRouteSlug: "runtime-packet-demo", handedOff: true });
    return [plan, plan.changes.find((row) => row.op === "insert").after];
  };
  // prepare-build writes step_number only on a checkout_step.
  const v5 = () => specFixture((draft) => { draft.schema_version = "5.0"; });
  const [plan, step] = insertOf(v5(), withStep({ step_number: "1" }));
  assert.deepEqual(plan.page_scope.added, [{ page_id: "step-2", file: "step-2.html", type: "checkout_step", route: "step-2/" }]);
  assert.deepEqual(step, { id: "step-2", type: "checkout_step", page_url: "step-2/", next_page: "checkout" });
  assert.deepEqual(plan.changes.filter((row) => row.field === "funnels[0].pages[0].next_page").map((row) => [row.before, row.after]), [["checkout", "step-2"]]);
  assert.deepEqual(insertOf(v5(), withStep({}))[1], { id: "step-2", type: "select", page_url: "step-2/", next_page: "checkout" });
  // A v4 spec has no checkout_step type: the step is a checkout that forwards
  // to the Checkout, which the v5 upgrade reads back as a checkout_step.
  assert.deepEqual(insertOf(specFixture(), withStep({ step_number: "1" }))[1], { id: "step-2", type: "checkout", page_url: "step-2/", next_page: "checkout" });

  // A v4 step kept on a later derive forwards by its file's next_step: its
  // next_url is the Checkout's destination, never its own link.
  const v4WithStep = () => specFixture((draft) => {
    draft.funnels[0].pages[0].next_page = "step";
    draft.funnels[0].pages.push({ id: "step", type: "checkout", page_url: "step/", next_page: "checkout" });
  });
  const kept = planSpecDerive({
    spec: v4WithStep(),
    entry: CONFIGURED_ENTRY,
    pageFiles: [
      ...TREE_WITH_LINKS.map((file) => (file.basename === "checkout" ? { ...file, next_url: "/runtime-packet-demo/upsell-2/" } : file)),
      { path: "step.html", basename: "step", route: "step/", permalink: null, page_type: "checkout", next_url: "/runtime-packet-demo/upsell-2/", next_step: "/runtime-packet-demo/checkout/", step_number: "1" },
      { path: "upsell-2.html", basename: "upsell-2", route: "upsell-2/", permalink: null, page_type: "upsell", next_url: "/runtime-packet-demo/upsell/", decline_url: "/runtime-packet-demo/upsell/" },
    ],
    packetBindings: new Map([...PROJECTED, ["step", "step.html"]]),
    publicRouteSlug: "runtime-packet-demo",
    handedOff: true,
  });
  assert.deepEqual(kept.page_scope.added.map((row) => row.page_id), ["upsell-2"]);
  assert.equal(kept.changes.some((row) => row.page_id === "step" && row.field.endsWith(".next_page")), false, "the step still forwards to the Checkout");

  const odd = planSpecDerive({ spec: specFixture(), entry: CONFIGURED_ENTRY, pageFiles: [...TREE_WITH_LINKS, { path: "odd.html", basename: "odd", route: "odd/", permalink: null, page_type: "toString" }], packetBindings: PROJECTED, publicRouteSlug: "runtime-packet-demo", handedOff: true });
  assert.deepEqual([odd.page_scope.added, odd.not_derived.map((row) => row.reason)], [[], ["page_type_unknown"]]);
});

test("planSpecDerive re-points a checkout that forwards through next_page, and reports it when its target is removed", () => {
  const viaNextPage = () => specFixture((draft) => { delete draft.funnels[0].pages[1].success_url; draft.funnels[0].pages[1].next_page = "upsell"; });
  const withoutUpsell = (checkoutNext) => TREE_WITH_LINKS
    .filter((file) => file.basename !== "upsell")
    .map((file) => (file.basename === "checkout" ? { ...file, next_url: checkoutNext } : file));
  const plan = planSpecDerive({ spec: viaNextPage(), entry: CONFIGURED_ENTRY, pageFiles: withoutUpsell("/runtime-packet-demo/receipt/"), packetBindings: PROJECTED, publicRouteSlug: "runtime-packet-demo", handedOff: true });
  assert.deepEqual(plan.changes.filter((row) => row.field === "funnels[0].pages[1].next_page").map((row) => [row.before, row.after]), [["upsell", "receipt"]]);
  assert.equal(plan.changes.some((row) => row.field === "funnels[0].pages[1].success_url"), false, "no success_url is invented");
  assert.equal(applySpecDerive(viaNextPage(), plan).funnels[0].pages[1].next_page, "receipt");

  const dangling = planSpecDerive({ spec: viaNextPage(), entry: CONFIGURED_ENTRY, pageFiles: withoutUpsell("/runtime-packet-demo/nowhere/"), packetBindings: PROJECTED, publicRouteSlug: "runtime-packet-demo", handedOff: true });
  assert.deepEqual(dangling.not_derived.filter((row) => row.reason === "routing_target_removed").map((row) => row.field), ["funnels[0].pages[1].next_page"]);
});

test("staleRoutingHints compares each routing hint with the current route of the page its routing field names", () => {
  const spec = specFixture((draft) => { draft.funnels[0].pages[2].page_url = "upsell-1/"; });
  assert.deepEqual(staleRoutingHints(spec, { publicRouteSlug: "runtime-packet-demo" }), [
    { page_id: "checkout", tag: "next-success-url", value: "upsell/", target_page_id: "upsell", derived_route: "upsell-1/" },
  ]);
  assert.deepEqual(staleRoutingHints(specFixture(), { publicRouteSlug: "runtime-packet-demo" }), []);
});

// The Campaigns App campaign the example spec names (ref 424242), with the
// checkout package repriced and one offer.
function liveCampaignBody({ price = "39.00", offers = [{ ref_id: "7", name: "Bundle saver", type: "offer", code: "SAVE10", condition: { type: "any", value: null }, benefit: { type: "package_percentage", value: "10.00" }, packages: [{ package_id: 1 }] }] } = {}) {
  return {
    ok: true,
    status: 200,
    endpoint: "campaigns",
    retrieved_at: "2026-10-30T00:00:00.000Z",
    data: {
      ref_id: 424242,
      name: "Runtime Packet Demo",
      packages: [{ ref_id: 1, name: "Demo Bundle", price, product_name: "Demo Product" }],
      shipping_methods: [{ ref_id: 1, code: "standard", price: "0.00" }],
      ...(offers ? { offers } : {}),
    },
  };
}

test("planCampaignMirrorDerive refreshes a package's mirrored fields and the offer records, and never touches what a page carries", () => {
  const spec = specFixture();
  const plan = planCampaignMirrorDerive({ spec, campaign: liveCampaignBody().data, campaignRef: "424242" });
  assert.deepEqual(plan.changes.map((row) => [row.field, row.before, row.after]), [
    ["funnels[0].pages[1].packages[0].price", "49.00", "39.00"],
    ["funnels[0].pages[1].packages[0].product_name", undefined, "Demo Product"],
    ["funnels[0].pages[2].packages[0].name", "Demo Upsell", "Demo Bundle"],
    ["funnels[0].pages[2].packages[0].price", "19.00", "39.00"],
    ["funnels[0].pages[2].packages[0].product_name", undefined, "Demo Product"],
    ["offers[0]", undefined, { ref_id: "7", name: "Bundle saver", type: "offer", code: "SAVE10", condition: { type: "any", value: null }, benefit: { type: "package_percentage", value: "10.00" }, packages: [{ package_id: 1 }] }],
  ]);
  assert.equal(plan.changes[0].source, "the Campaigns App campaign 424242 (GET /api/campaign)");
  const written = applySpecDerive(specFixture(), plan);
  assert.equal(written.funnels[0].pages[1].packages[0].price, "39.00");
  assert.equal(written.funnels[0].pages[1].packages[0].ref_id, "1", "the ref a page carries is authored and kept");
  assert.equal(written.offers[0].code, "SAVE10");
  // A package the live campaign does not serve is reported, never removed.
  const gone = planCampaignMirrorDerive({ spec, campaign: { ...liveCampaignBody().data, packages: [] } });
  assert.deepEqual(gone.not_derived.map((row) => [row.field, row.reason]), [["funnels[0].pages[1].packages[0]", "package_not_live"], ["funnels[0].pages[2].packages[0]", "package_not_live"]]);
  assert.throws(() => applySpecDerive(specFixture(), { changes: [{ field: "funnels[0].pages[1].packages[0].qty", path: ["funnels", 0, "pages", 1, "packages", 0, "qty"], after: 9 }] }), /Refusing to write/);
});

test("planCampaignMirrorDerive keeps an offer's packages when the campaign sends an empty list, and writes a list that really changed", () => {
  const saved = { ...liveCampaignBody().data.offers[0], packages: [{ package_id: 1 }, { package_id: 2 }] };
  const spec = specFixture((draft) => { draft.offers = [structuredClone(saved)]; });
  const offerRows = (live) => {
    const plan = planCampaignMirrorDerive({ spec, campaign: liveCampaignBody({ offers: [{ ...saved, ...live }] }).data });
    return [plan.changes.filter((row) => row.path[0] === "offers").map((row) => row.field), applySpecDerive(structuredClone(spec), plan).offers[0].packages];
  };
  assert.deepEqual(offerRows({}), [[], saved.packages]);
  assert.deepEqual(offerRows({ packages: [] }), [[], saved.packages], "an empty list was not sent: nothing is out of date or emptied");
  // The rest of an offer sent without its packages is still compared.
  assert.deepEqual(offerRows({ packages: [], code: "SAVE15" }), [["offers[0].code"], saved.packages]);
  // One package fewer, or another one, is a change.
  assert.deepEqual(offerRows({ packages: [{ package_id: 1 }] }), [["offers[0].packages"], [{ package_id: 1 }]]);
  assert.deepEqual(offerRows({ packages: [{ package_id: 1 }, { package_id: 3 }] }), [["offers[0].packages"], [{ package_id: 1 }, { package_id: 3 }]]);
});

test("planCampaignMirrorDerive mirrors a subscription package's recurring price and its variant attributes, and does not pad a one-time package", () => {
  const spec = specFixture();
  const live = liveCampaignBody().data;
  const recurring = { ...live, packages: [{ ...live.packages[0], is_recurring: true, price_recurring: "29.00", interval: "month", interval_count: 1, product_variant_attribute_values: [{ code: "size", value: "L" }] }] };
  const plan = planCampaignMirrorDerive({ spec, campaign: recurring });
  const rows = plan.changes.filter((row) => row.field.startsWith("funnels[0].pages[1].packages[0]."));
  assert.deepEqual(rows.map((row) => [row.field.split(".").at(-1), row.after]).filter(([field]) => ["is_recurring", "price_recurring", "interval", "interval_count", "variant_attributes"].includes(field)), [
    ["is_recurring", true], ["price_recurring", "29.00"], ["interval", "month"], ["interval_count", 1], ["variant_attributes", [{ code: "size", value: "L" }]],
  ]);
  const written = applySpecDerive(specFixture(), plan);
  assert.equal(written.funnels[0].pages[1].packages[0].price_recurring, "29.00");
  // The package went back to one-time: the spec's recurring fields follow.
  const oneTime = planCampaignMirrorDerive({ spec: written, campaign: { ...live, packages: [{ ...live.packages[0], is_recurring: false, price_recurring: null, interval: null, interval_count: null, product_variant_attribute_values: [] }] } });
  assert.deepEqual(oneTime.changes.filter((row) => row.field.startsWith("funnels[0].pages[1].packages[0].")).map((row) => [row.field.split(".").at(-1), row.after]).filter(([field]) => field !== "price"), [
    ["is_recurring", false], ["price_recurring", null], ["interval", null], ["interval_count", null], ["variant_attributes", []],
  ]);
  // A one-time package the spec never marked recurring gains no empty keys.
  const plain = planCampaignMirrorDerive({ spec, campaign: { ...live, packages: [{ ...live.packages[0], is_recurring: false, price_recurring: null, product_variant_attribute_values: [] }] } });
  assert.equal(plain.changes.some((row) => /is_recurring|price_recurring|variant_attributes/.test(row.field)), false);
});

// F-214: the campaign states interval "month" and interval_count 1 on a
// one-time package too (is_recurring false, price_recurring null). That
// cadence is not a term of the package, so derive never writes it, and a spec
// that still carries one from a subscription past has it cleared.
test("planCampaignMirrorDerive derives no interval for a package the campaign marks non-recurring", () => {
  const spec = specFixture();
  const live = liveCampaignBody().data;
  const oneTime = { ...live, packages: [{ ...live.packages[0], is_recurring: false, price_recurring: null, interval: "month", interval_count: 1 }] };
  const plan = planCampaignMirrorDerive({ spec, campaign: oneTime });
  assert.equal(plan.changes.some((row) => /\.(interval|interval_count|is_recurring|price_recurring)$/.test(row.field)), false, plan.changes.map((row) => row.field).join("\n"));
  const stated = specFixture();
  Object.assign(stated.funnels[0].pages[1].packages[0], { is_recurring: true, interval: "month", interval_count: 1 });
  const cleared = planCampaignMirrorDerive({ spec: stated, campaign: oneTime }).changes.filter((row) => row.field.startsWith("funnels[0].pages[1].packages[0]."));
  assert.deepEqual(cleared.filter((row) => /\.(interval|interval_count|is_recurring)$/.test(row.field)).map((row) => [row.field.split(".").at(-1), row.after]), [
    ["is_recurring", false], ["interval", null], ["interval_count", null],
  ]);
  assert.equal(campaignMirrorDrift({ spec, campaign: oneTime }).counts.recurring, 0, "doctor counts no recurring drift either");
});

test("spec derive reads the live campaign when the built site exists, names the changed offer and price in its diff, and --no-live-refs sends nothing", async () => {
  const { dir, packetPath, specPath, targetRepo, slug } = fixture();
  try {
    mkdirSync(join(targetRepo, "_site", slug), { recursive: true });
    writeFileSync(join(targetRepo, "_site", slug, "index.html"), "<html><body></body></html>\n");
    const calls = [];
    const fetchImpl = async (url, init) => {
      calls.push({ url, key: init.headers["X-Campaign-Key"] });
      return new Response(JSON.stringify(liveCampaignBody()), { status: 200, headers: { "Content-Type": "application/json" } });
    };
    const offline = await specDeriveWithMapWriteback({ _: ["spec", "derive"], packet: packetPath, "no-live-refs": true, "dry-run": true }, { fetchImpl });
    assert.deepEqual(calls, []);
    assert.deepEqual(offline.live_campaign, { status: "not_run", reason_code: "disabled", reason: "--no-live-refs was given, so the live campaign was not read.", key_source: null });
    assert.equal(offline.changes.some((row) => row.field.includes(".packages[")), false);

    const result = await specDeriveWithMapWriteback({ _: ["spec", "derive"], packet: packetPath, "proxy-base": MAP_PROXY }, { fetchImpl });
    assert.equal(result.ok, true, JSON.stringify(result.errors));
    assert.deepEqual(calls.map((call) => [call.url, call.key]), [[`${MAP_PROXY}/api/campaign?ref_id=424242`, "fixture-campaigns-key"]]);
    assert.equal(result.live_campaign.status, "read");
    const lines = specDeriveWriteMapTextLines(result);
    assert.ok(lines.includes("- funnels[0].pages[1].packages[0].price: \"49.00\" -> \"39.00\"  (from the Campaigns App campaign 424242 (GET /api/campaign))"), lines.join("\n"));
    assert.ok(lines.some((line) => line.startsWith("- offers[0]: (absent) -> {\"ref_id\":\"7\"")), lines.join("\n"));
    const written = readJson(specPath);
    assert.equal(written.funnels[0].pages[1].packages[0].price, "39.00");
    assert.equal(written.offers[0].code, "SAVE10");

    // The offer changed in the Campaigns App: the next derive names it.
    const changedOffer = liveCampaignBody({ offers: [{ ...liveCampaignBody().data.offers[0], code: "SAVE15", benefit: { type: "package_percentage", value: "15.00" } }] });
    const again = await specDeriveWithMapWriteback({ _: ["spec", "derive"], packet: packetPath, "proxy-base": MAP_PROXY }, {
      fetchImpl: async () => new Response(JSON.stringify(changedOffer), { status: 200, headers: { "Content-Type": "application/json" } }),
    });
    assert.deepEqual(again.changes.filter((row) => row.field.startsWith("offers[0].")).map((row) => [row.field, row.before, row.after]), [
      ["offers[0].code", "SAVE10", "SAVE15"],
      ["offers[0].benefit", { type: "package_percentage", value: "10.00" }, { type: "package_percentage", value: "15.00" }],
    ]);
    assert.equal(readJson(specPath).offers[0].code, "SAVE15");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
