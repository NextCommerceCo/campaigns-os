import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import {
  markupView,
  visibleText,
  scanRenderedHtml,
  scanBuiltOutputContentResidue,
  evaluateProofAssets,
  attestationBlockers,
  briefUrgencyVerified,
  designCopiedPageIds,
} from "./content-residue.mjs";

test("a page is design-copied only when the build recorded it and the packet maps a source file (F-252)", () => {
  const packet = { source_html: { pages: [
    { page_id: "checkout", path: "checkout.html" },
    { page_id: "stock", skip_reason: "Template stock." },
    { page_id: "stock-with-path", path: "stock.html", skip_reason: "Template stock." },
    { page_id: "added", origin: "repo" },
  ] } };
  const recorded = (value) => ({ adapter_decisions: { commerce_shell_adoption: value } });
  assert.deepEqual(designCopiedPageIds(packet, recorded("sdk_surfaces_preserved")), ["checkout"]);
  // A starter's own pages are mapped by path too, and an unrecorded build
  // keeps the seeded not_required: neither says the design was copied.
  for (const value of ["not_required", "template_clone_first_required", "template_clone_first_verified", "custom_html_experimental", undefined]) {
    assert.deepEqual(designCopiedPageIds(packet, recorded(value)), [], String(value));
  }
  assert.deepEqual(designCopiedPageIds(packet, null), []);
  assert.deepEqual(designCopiedPageIds(null, recorded("sdk_surfaces_preserved")), []);
});

test("needs-merchant-input marker is a hard finding", () => {
  const { hard } = scanRenderedHtml("<p>⚠ NEEDS MERCHANT INPUT: author_name ⚠</p>");
  assert.equal(hard.length, 1);
  assert.equal(hard[0].id, "needs_merchant_input_marker");
});

test("countdown chrome without verified urgency is hard; with verified urgency it is clean", () => {
  const html = '<span data-countdown-hrs>02</span>';
  assert.equal(scanRenderedHtml(html).hard[0].id, "unverified_urgency_countdown");
  assert.equal(scanRenderedHtml(html, { urgencyVerified: true }).hard.length, 0);
});

test("bracket stubs and demo residue are review findings; CSS attribute selectors are not", () => {
  const { review } = scanRenderedHtml("<h2>[Real Review Proof Goes Here]</h2><style>[data-x]{color:red}</style>");
  assert.ok(review.some((f) => f.id === "bracket_placeholder_stub"));
  const clean = scanRenderedHtml("<style>span[data-countdown-label]{display:none}</style>");
  assert.ok(!clean.review.some((f) => f.id === "bracket_placeholder_stub"));
  const demo = scanRenderedHtml("<em>by Sarah Mitchell · Wellness Insider</em>");
  assert.ok(demo.review.filter((f) => f.id === "demo_residue_term").length >= 2);
});

test("proof and urgency copy is not a finding unless it is a starter demo string", () => {
  const { hard, review } = scanRenderedHtml(
    "<p>Backed by 1,200 reviews. Verified Purchase. Only 172 left in stock. Offer expires tonight. Clinically proven. As Seen On TV.</p>",
  );
  assert.deepEqual(hard, []);
  assert.deepEqual(review, []);
});

test("clean generated copy produces no findings", () => {
  const { hard, review } = scanRenderedHtml(
    "<h1>Why Your Neck Hurts Every Morning</h1><p>Instead of one big jolt, the formula spreads support across the morning.</p>",
  );
  assert.equal(hard.length, 0);
  assert.deepEqual(review, []);
});

test("scanBuiltOutputContentResidue walks pages and skips _includes", () => {
  const dir = mkdtempSync(join(tmpdir(), "residue-"));
  mkdirSync(join(dir, "presell"));
  mkdirSync(join(dir, "_includes"));
  writeFileSync(join(dir, "presell", "index.html"), "<p>NEEDS MERCHANT INPUT: x</p>");
  writeFileSync(join(dir, "_includes", "part.html"), "<p>NEEDS MERCHANT INPUT: ignored</p>");
  const findings = scanBuiltOutputContentResidue(dir);
  assert.equal(findings.length, 1);
  assert.equal(findings[0].file, join("presell", "index.html"));
});

test("proof attestation: usable states ship freely; shipped pending/non-attestable block", () => {
  const assets = [
    { id: "pa-1", modality: "count", content: "89% reported better sleep", verified: false, attestable: true, attestation_status: "accepted" },
    { id: "pa-2", modality: "study", content: "developed with NASA scientists", verified: false, attestable: false, attestation_status: "none" },
    { id: "pa-3", modality: "count", content: "546,000+ happy sleepers", verified: false, attestable: true, attestation_status: "pending" },
  ];
  const shippedAll = "In the brand's own survey, 89% reported better sleep. Developed with NASA scientists. 546,000+ happy sleepers.";
  const findings = evaluateProofAssets(assets, shippedAll);
  const { shippedNonAttestable, shippedPending } = attestationBlockers(findings);
  assert.deepEqual(shippedNonAttestable.map((f) => f.assetId), ["pa-2"]);
  assert.deepEqual(shippedPending.map((f) => f.assetId), ["pa-3"]);

  const excluded = evaluateProofAssets(assets, "In the brand's own survey, 89% reported better sleep. Nothing else.");
  const blockers = attestationBlockers(excluded);
  assert.equal(blockers.shippedNonAttestable.length, 0, "excluded non-attestable content must not block");
  assert.equal(blockers.shippedPending.length, 0);
});

test("comments and scripts never trigger hard findings; attributes still do", () => {
  const commentOnly = "<!-- NEEDS MERCHANT INPUT docs --><script>document.querySelector('[data-countdown-hrs]')</script>";
  const { hard } = scanRenderedHtml(commentOnly);
  assert.equal(hard.length, 0);
  const inAlt = '<img alt="⚠ NEEDS MERCHANT INPUT: author_name ⚠">';
  assert.equal(scanRenderedHtml(inAlt).hard[0].id, "needs_merchant_input_marker");
});

test("short proof claims match on token boundaries, not bare substrings", () => {
  const assets = [
    { id: "pa-short", modality: "count", content: "4.9", verified: false, attestable: false, attestation_status: "none" },
  ];
  const noise = evaluateProofAssets(assets, "<p>Only $14.99 today. Version 4.95 shipped.</p>");
  assert.equal(attestationBlockers(noise).shippedNonAttestable.length, 0, "4.9 must not fire inside 14.99 / 4.95");
  const real = evaluateProofAssets(assets, "<p>Rated 4.9 by our customers.</p>");
  assert.equal(attestationBlockers(real).shippedNonAttestable.length, 1);
});

test("attestation matching survives entity encoding, inline tags, and short claims", () => {
  const assets = [
    { id: "pa-a", modality: "study", content: "Smith & Jones study", verified: false, attestable: true, attestation_status: "pending" },
    { id: "pa-b", modality: "count", content: "89%", verified: false, attestable: false, attestation_status: "none" },
  ];
  const html = "<p>Backed by the Smith &amp; Jones <strong>study</strong>. 89% agreed.</p>";
  const { shippedNonAttestable, shippedPending } = attestationBlockers(evaluateProofAssets(assets, html));
  assert.deepEqual(shippedPending.map((f) => f.assetId), ["pa-a"]);
  assert.deepEqual(shippedNonAttestable.map((f) => f.assetId), ["pa-b"]);
});

test("briefUrgencyVerified reads offer.urgency.verified", () => {
  assert.equal(briefUrgencyVerified({ offer: { urgency: { verified: true } } }), true);
  assert.equal(briefUrgencyVerified({ offer: { urgency: { verified: false } } }), false);
  assert.equal(briefUrgencyVerified(null), false);
});

test("visibleText drops attribute values, script/style bodies and comments; keepLines maps indexes to source lines", () => {
  const html = [
    "<html><head><style>/* TODO */</style>",
    '<script>var s = "Lorem";</script></head>',
    "<body><!-- Placeholder -->",
    '<input placeholder="Placeholder" data-hint="Product Name">',
    '<p>Real &amp; <img alt="Hero shot"> copy</p>',
    "<p>Lorem ipsum</p>",
    "</body></html>",
  ].join("\n");
  const flat = visibleText(html);
  assert.equal(flat.includes("Placeholder"), false);
  assert.equal(flat.includes("Product Name"), false);
  assert.equal(flat.includes("TODO"), false);
  assert.match(flat, /Real & copy/);
  assert.match(flat, /Lorem ipsum/);
  assert.match(flat, /Hero shot/);

  const lined = visibleText(html, { keepLines: true });
  assert.equal(lined.split("\n").length, html.split("\n").length, "every source newline survives");
  const index = lined.indexOf("Lorem ipsum");
  assert.equal(lined.slice(0, index).split("\n").length, 6, "the match index resolves to its source line");
  assert.equal(lined.split("\n")[4].trim(), "Real & Hero shot copy", "alt text is inlined where its tag stood");
  assert.equal(markupView(html, { keepLines: true }).split("\n").length, html.split("\n").length);
  assert.equal(markupView(html, { keepLines: true }).includes("var s"), false);
});
