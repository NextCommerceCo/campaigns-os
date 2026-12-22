import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

import { DOCTOR_NEXT_STAGE_OWNERS } from "./doctor/next-step.mjs";
import { NEXT_STAGE_ORDER } from "./orchestration-stage-contract.mjs";

const ROOT = resolve(fileURLToPath(new URL("..", import.meta.url)));
const CLI = resolve(ROOT, "bin/campaigns-os.mjs");
const UNPREPARED_FIXTURES = resolve(ROOT, "fixtures/source-prep/unprepared");

function readJson(path) {
  return JSON.parse(readFileSync(path, "utf8"));
}

function writeJson(path, value) {
  writeFileSync(path, JSON.stringify(value, null, 2));
}

function runCliJson(args) {
  try {
    return JSON.parse(execFileSync(process.execPath, [CLI, ...args], {
      cwd: ROOT,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
      env: { ...process.env, CAMPAIGNS_API_KEY: "" },
    }));
  } catch (error) {
    if (typeof error.stdout === "string" && error.stdout.trim()) return JSON.parse(error.stdout);
    throw error;
  }
}

const PREPARED_PAGES = {
  landing: '---\npage_type: product\n---\n<section>Landing</section>\n<a href="{% campaign_link "checkout" %}">Buy</a>',
  checkout: '<section data-commerce-zone="checkout-form">Checkout</section>',
  upsell: '<section data-commerce-zone="upsell-offer">Upsell</section>',
  receipt: '<section data-commerce-zone="receipt-summary">Receipt</section>',
};

function withStartedBuild(sourcePages, run, { command = "prepare-build", extraArgs = [], manifest = null } = {}) {
  const dir = mkdtempSync(join(tmpdir(), "campaigns-os-source-prep-doctor-"));
  try {
    const sourceRoot = resolve(dir, "source-html");
    const targetRepo = resolve(dir, "target-page-kit");
    mkdirSync(sourceRoot, { recursive: true });
    mkdirSync(targetRepo, { recursive: true });
    writeFileSync(resolve(targetRepo, "package.json"), JSON.stringify({ dependencies: { "next-campaign-page-kit": "fixture" } }));
    for (const [page, content] of Object.entries(sourcePages)) {
      writeFileSync(resolve(sourceRoot, `${page}.html`), content);
    }
    const specPath = resolve(dir, "campaignspec.json");
    writeJson(specPath, readJson(resolve(ROOT, "examples/campaignspec.v42.basic.json")));

    if (manifest) {
      mkdirSync(resolve(sourceRoot, ".campaigns-os"), { recursive: true });
      writeJson(resolve(sourceRoot, ".campaigns-os/source-html-manifest.json"), manifest);
    }

    const intake = () => runCliJson([
      command,
      "--spec", specPath,
      "--source", sourceRoot,
      "--target", targetRepo,
      "--template-family", "olympus",
      "--no-run-session",
      ...extraArgs,
      "--json",
    ]);
    const started = intake();
    const packetPath = resolve(targetRepo, "campaign-runtime.build.json");
    return run({ dir, sourceRoot, packetPath, started, rerun: intake });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test("every stage the next picker can name has a doctor owner", () => {
  // The picker's vocabulary: the two pre-ladder states, the ladder, and done.
  const pickerStages = ["prepare-build", "doctor-blocked", ...NEXT_STAGE_ORDER, "done"];
  assert.deepEqual(Object.keys(DOCTOR_NEXT_STAGE_OWNERS).sort(), [...pickerStages].sort());
});

test("the Next block does not order a wrapper strip the accepted wrapper policy makes wrong", () => {
  const wrapped = {
    ...PREPARED_PAGES,
    landing: readFileSync(resolve(UNPREPARED_FIXTURES, "full-document.html"), "utf8"),
  };
  withStartedBuild(wrapped, ({ packetPath }) => {
    const doctor = runCliJson(["doctor", "--packet", packetPath, "--json"]);
    const errorCodes = new Set((doctor.errors || []).map((issue) => issue.code));
    const warningCodes = new Set((doctor.warnings || []).map((issue) => issue.code));
    assert.equal(errorCodes.has("source_html.prep.document_wrapper"), false);
    assert.equal(warningCodes.has("source_html.prep.document_wrapper"), true);
    // The warning names the decision; the Next block must not contradict it.
    assert.ok(!doctor.next.actions.some((action) => action.includes("strip document wrappers")), JSON.stringify(doctor.next.actions));
  }, { extraArgs: ["--wrapper-policy", "preserve_document_wrappers"] });

  // Under the default strip policy the same source still gets the strip step.
  withStartedBuild(wrapped, ({ packetPath }) => {
    const doctor = runCliJson(["doctor", "--packet", packetPath, "--json"]);
    assert.ok(doctor.next.actions.some((action) => action.includes("strip document wrappers")));
    assert.ok(!doctor.next.actions.some((action) => action.includes("repair leftover frontmatter")), "names only the repairs the findings ask for");
  });
});

test("the theme-gate ready line states the fact the gate passed on, never the other one", () => {
  // A token-less campaign: the gate passes on theme_gate.nothing_generatable,
  // so ready[] must not say a brand layer was applied.
  withStartedBuild(PREPARED_PAGES, ({ packetPath }) => {
    const doctor = runCliJson(["doctor", "--packet", packetPath, "--json"]);
    assert.equal(doctor.derived.theme_gate.status, "pass");
    assert.equal(doctor.derived.theme_gate.code, "theme_gate.nothing_generatable");
    const line = (doctor.ready || []).find((entry) => entry.startsWith("Theme gate passed:"));
    assert.ok(line, JSON.stringify(doctor.ready));
    assert.equal(line, `Theme gate passed: ${doctor.derived.theme_gate.reason}`);
    assert.ok(!/brand layer applied/i.test(line), line);
  });
});

test("doctor blocks unprepared source with actionable preparation codes", () => {
  const unprepared = {
    ...PREPARED_PAGES,
    landing: readFileSync(resolve(UNPREPARED_FIXTURES, "full-document.html"), "utf8"),
    upsell: readFileSync(resolve(UNPREPARED_FIXTURES, "embedded-frontmatter.html"), "utf8"),
    receipt: '<section>Receipt</section>\n<a href="landing.html">Back to landing</a>',
  };
  withStartedBuild(unprepared, ({ packetPath }) => {
    const doctor = runCliJson(["doctor", "--packet", packetPath, "--json"]);
    const errorCodes = new Set((doctor.errors || []).map((issue) => issue.code));
    const warningCodes = new Set((doctor.warnings || []).map((issue) => issue.code));

    assert.equal(doctor.ok, false);
    assert.equal(doctor.status, "blocked");
    assert.equal(errorCodes.has("source_html.prep.document_wrapper"), true);
    assert.equal(errorCodes.has("source_html.prep.frontmatter_residue"), true);
    assert.equal(warningCodes.has("source_html.prep.internal_link_unrooted"), true);

    // Doctor's next block is a projection of the `next` command's picker, so
    // the two name the same stage for the same packet.
    const next = runCliJson(["next", "--packet", packetPath, "--json"]);
    assert.equal(doctor.next.stage, next.stage);
    assert.equal(doctor.next.status, "blocked");
    assert.equal(typeof doctor.next.command, "string");
    assert.ok(!doctor.next.blocked_stages.includes(doctor.next.stage), "the picked stage is never inside its own blocked_stages");
    assert.ok(doctor.next.actions.some((action) => action.includes("Prepare Raw HTML Source")));

    const wrapperError = doctor.errors.find((issue) => issue.code === "source_html.prep.document_wrapper");
    assert.match(wrapperError.message, /docs\/quickstart\.md/);
    assert.ok(Array.isArray(wrapperError.detail?.pages));
    assert.equal(wrapperError.detail.pages[0].path, "landing.html");

    assert.deepEqual(doctor.derived.source_preparation.finding_codes, [
      "source_html.prep.document_wrapper",
      "source_html.prep.frontmatter_residue",
      "source_html.prep.internal_link_unrooted",
    ]);
    assert.ok(doctor.derived.doctor_checks.includes("source_html.preparation"));
  });
});

test("doctor passes prepared source and records the preparation check as ready", () => {
  withStartedBuild(PREPARED_PAGES, ({ packetPath }) => {
    const doctor = runCliJson(["doctor", "--packet", packetPath, "--json"]);
    const allCodes = new Set([...(doctor.errors || []), ...(doctor.warnings || [])].map((issue) => issue.code));

    for (const code of ["source_html.prep.document_wrapper", "source_html.prep.frontmatter_residue", "source_html.prep.internal_link_unrooted"]) {
      assert.equal(allCodes.has(code), false, `unexpected ${code}`);
    }
    assert.equal(doctor.derived.source_preparation.checked_page_count, 4);
    assert.deepEqual(doctor.derived.source_preparation.finding_codes, []);
    assert.ok(doctor.ready.some((line) => line.includes("page-kit preparation check")));
  });
});

test("a recorded preserve_document_wrappers decision reports wrappers without blocking", () => {
  const unprepared = {
    ...PREPARED_PAGES,
    landing: readFileSync(resolve(UNPREPARED_FIXTURES, "full-document.html"), "utf8"),
  };
  withStartedBuild(unprepared, ({ packetPath }) => {
    const packet = readJson(packetPath);
    packet.source_html.adapter_contract.wrapper_policy = "preserve_document_wrappers";
    writeJson(packetPath, packet);

    const doctor = runCliJson(["doctor", "--packet", packetPath, "--json"]);
    const errorCodes = new Set((doctor.errors || []).map((issue) => issue.code));
    const warningCodes = new Set((doctor.warnings || []).map((issue) => issue.code));

    assert.equal(errorCodes.has("source_html.prep.document_wrapper"), false);
    assert.equal(warningCodes.has("source_html.prep.document_wrapper"), true);
  });
});

test("source edits after start are re-checked on the next doctor run", () => {
  withStartedBuild(PREPARED_PAGES, ({ sourceRoot, packetPath }) => {
    const clean = runCliJson(["doctor", "--packet", packetPath, "--json"]);
    assert.deepEqual(clean.derived.source_preparation.finding_codes, []);

    writeFileSync(
      resolve(sourceRoot, "landing.html"),
      readFileSync(resolve(UNPREPARED_FIXTURES, "full-document.html"), "utf8")
    );
    const regressed = runCliJson(["doctor", "--packet", packetPath, "--json"]);
    assert.equal(
      (regressed.errors || []).some((issue) => issue.code === "source_html.prep.document_wrapper"),
      true
    );
  });
});

// The wrapper policy has two operator channels — a source-html manifest key and
// a prepare-build flag — because the policy is documented as a choice and was
// previously selectable only by editing the packet the build stage writes.
function manifestWithWrapperPolicy(wrapperPolicy) {
  return {
    schema_version: "source-html-manifest/v0",
    generator: "fixture-producer@1.0.0",
    ...(wrapperPolicy === null ? {} : { wrapper_policy: wrapperPolicy }),
    pages: Object.keys(PREPARED_PAGES).map((page) => ({ page_id: page, path: `${page}.html` })),
  };
}

const WRAPPED_LANDING = {
  ...PREPARED_PAGES,
  landing: readFileSync(resolve(UNPREPARED_FIXTURES, "full-document.html"), "utf8"),
};

test("a manifest wrapper_policy clears the document_wrapper gate at prepare-build", () => {
  withStartedBuild(WRAPPED_LANDING, ({ packetPath }) => {
    assert.equal(readJson(packetPath).source_html.adapter_contract.wrapper_policy, "preserve_document_wrappers");

    const doctor = runCliJson(["doctor", "--packet", packetPath, "--json"]);
    const errorCodes = new Set((doctor.errors || []).map((issue) => issue.code));
    const warningCodes = new Set((doctor.warnings || []).map((issue) => issue.code));

    assert.equal(errorCodes.has("source_html.prep.document_wrapper"), false);
    assert.equal(warningCodes.has("source_html.prep.document_wrapper"), true);
  }, { manifest: manifestWithWrapperPolicy("preserve_document_wrappers") });
});

// F-254: the gate tells the operator to set wrapper_policy in the manifest and
// re-run. The stopped run has already recorded a Design Source Package from the
// manifest as it was, so that plain re-run must take the edit, not refuse it.
test("a wrapper_policy added to the manifest after a stopped start needs one plain re-run", () => {
  const wrapperBlocks = (result) => result.doctor.errors.some((issue) => issue.code === "source_html.prep.document_wrapper");
  withStartedBuild(WRAPPED_LANDING, ({ sourceRoot, packetPath, started, rerun }) => {
    assert.equal(wrapperBlocks(started), true);

    writeJson(resolve(sourceRoot, ".campaigns-os/source-html-manifest.json"), manifestWithWrapperPolicy("preserve_document_wrappers"));
    const second = rerun();
    assert.equal(second.designSourcePackageMode, "regenerated");
    assert.equal(wrapperBlocks(second), false);
    assert.equal(readJson(packetPath).source_html.adapter_contract.wrapper_policy, "preserve_document_wrappers");
  }, { command: "start", extraArgs: ["--no-remit"], manifest: manifestWithWrapperPolicy(null) });
});

test("the same source without the manifest key still blocks on document wrappers", () => {
  withStartedBuild(WRAPPED_LANDING, ({ packetPath }) => {
    assert.equal(readJson(packetPath).source_html.adapter_contract.wrapper_policy, "strip_document_wrappers");

    const doctor = runCliJson(["doctor", "--packet", packetPath, "--json"]);
    assert.equal(
      (doctor.errors || []).some((issue) => issue.code === "source_html.prep.document_wrapper"),
      true,
    );
  }, { manifest: manifestWithWrapperPolicy(null) });
});

test("the --wrapper-policy flag clears the document_wrapper gate with no manifest", () => {
  withStartedBuild(WRAPPED_LANDING, ({ packetPath }) => {
    assert.equal(readJson(packetPath).source_html.adapter_contract.wrapper_policy, "preserve_document_wrappers");

    const doctor = runCliJson(["doctor", "--packet", packetPath, "--json"]);
    const errorCodes = new Set((doctor.errors || []).map((issue) => issue.code));
    const warningCodes = new Set((doctor.warnings || []).map((issue) => issue.code));

    assert.equal(errorCodes.has("source_html.prep.document_wrapper"), false);
    assert.equal(warningCodes.has("source_html.prep.document_wrapper"), true);
  }, { extraArgs: ["--wrapper-policy", "preserve_document_wrappers"] });
});

test("the --wrapper-policy flag wins over the manifest key", () => {
  withStartedBuild(WRAPPED_LANDING, ({ packetPath }) => {
    assert.equal(readJson(packetPath).source_html.adapter_contract.wrapper_policy, "strip_document_wrappers");

    const doctor = runCliJson(["doctor", "--packet", packetPath, "--json"]);
    assert.equal(
      (doctor.errors || []).some((issue) => issue.code === "source_html.prep.document_wrapper"),
      true,
    );
  }, {
    manifest: manifestWithWrapperPolicy("preserve_document_wrappers"),
    extraArgs: ["--wrapper-policy", "strip_document_wrappers"],
  });
});

test("an unrecognized manifest wrapper_policy keeps the manifest and warns", () => {
  const dir = mkdtempSync(join(tmpdir(), "campaigns-os-wrapper-policy-manifest-"));
  try {
    const sourceRoot = resolve(dir, "source-html");
    const targetRepo = resolve(dir, "target-page-kit");
    mkdirSync(sourceRoot, { recursive: true });
    mkdirSync(targetRepo, { recursive: true });
    writeFileSync(resolve(targetRepo, "package.json"), JSON.stringify({ dependencies: { "next-campaign-page-kit": "fixture" } }));
    for (const [page, content] of Object.entries(PREPARED_PAGES)) {
      writeFileSync(resolve(sourceRoot, `${page}.html`), content);
    }
    // A manifest that binds pages by a path the filesystem matcher would never
    // choose, so "the manifest was used" is provable rather than incidental.
    writeFileSync(resolve(sourceRoot, "landing-v2.html"), PREPARED_PAGES.landing);
    mkdirSync(resolve(sourceRoot, ".campaigns-os"), { recursive: true });
    writeJson(resolve(sourceRoot, ".campaigns-os/source-html-manifest.json"), {
      schema_version: "source-html-manifest/v0",
      generator: "fixture-producer@1.0.0",
      wrapper_policy: "keep_them_i_guess",
      pages: [
        { page_id: "landing", path: "landing-v2.html" },
        ...Object.keys(PREPARED_PAGES).filter((page) => page !== "landing").map((page) => ({ page_id: page, path: `${page}.html` })),
      ],
    });
    const specPath = resolve(dir, "campaignspec.json");
    writeJson(specPath, readJson(resolve(ROOT, "examples/campaignspec.v42.basic.json")));

    const run = execFileSync(process.execPath, [
      CLI,
      "prepare-build",
      "--spec", specPath,
      "--source", sourceRoot,
      "--target", targetRepo,
      "--template-family", "olympus",
      "--no-run-session",
      "--json",
    ], { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, CAMPAIGNS_API_KEY: "" } });
    assert.ok(run);

    const packet = readJson(resolve(targetRepo, "campaign-runtime.build.json"));
    const landing = packet.source_html.pages.find((page) => page.page_id === "landing");
    // The manifest survived: its pages[] still bound the source files.
    assert.equal(landing.path, "landing-v2.html");
    assert.equal(packet.source_html.pages.length, Object.keys(PREPARED_PAGES).length);
    // The bad key was treated as unset, not as a reason to drop the manifest.
    assert.equal(packet.source_html.adapter_contract.wrapper_policy, "strip_document_wrappers");

    const doctor = runCliJson(["doctor", "--packet", resolve(targetRepo, "campaign-runtime.build.json"), "--json"]);
    const manifestWarning = (doctor.warnings || []).find((issue) => issue.code === "source_html.manifest");
    assert.ok(manifestWarning, "doctor should warn about the unrecognized wrapper_policy");
    assert.match(manifestWarning.message, /wrapper_policy/);
    assert.match(manifestWarning.message, /keep_them_i_guess/);
    assert.match(manifestWarning.message, /preserve_document_wrappers/);
    assert.doesNotMatch(manifestWarning.message, /Falling back to filesystem matching/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a hand-authored screenshot record with a bad field is reported, not silently dropped", () => {
  const dir = mkdtempSync(join(tmpdir(), "campaigns-os-screenshot-record-"));
  try {
    const sourceRoot = resolve(dir, "source-html");
    const targetRepo = resolve(dir, "target-page-kit");
    mkdirSync(sourceRoot, { recursive: true });
    mkdirSync(targetRepo, { recursive: true });
    writeFileSync(resolve(targetRepo, "package.json"), JSON.stringify({ dependencies: { "next-campaign-page-kit": "fixture" } }));
    for (const [page, content] of Object.entries(PREPARED_PAGES)) {
      writeFileSync(resolve(sourceRoot, `${page}.html`), content);
    }
    mkdirSync(resolve(sourceRoot, ".campaigns-os"), { recursive: true });
    writeJson(resolve(sourceRoot, ".campaigns-os/source-html-manifest.json"), {
      schema_version: "source-html-manifest/v0",
      generator: "fixture-producer@1.0.0",
      pages: Object.keys(PREPARED_PAGES).map((page) => (page === "landing"
        ? {
          page_id: page,
          path: `${page}.html`,
          screenshots: [
            { id: "landing-desktop", viewport: "desktop", path: "shots/landing-desktop.png" },
            { id: "landing-mobile", viewport: "mobil", path: "shots/landing-mobile.png" },
          ],
        }
        : { page_id: page, path: `${page}.html` })),
    });
    const specPath = resolve(dir, "campaignspec.json");
    writeJson(specPath, readJson(resolve(ROOT, "examples/campaignspec.v42.basic.json")));

    const run = spawnSync(process.execPath, [
      CLI,
      "prepare-build",
      "--spec", specPath,
      "--source", sourceRoot,
      "--target", targetRepo,
      "--template-family", "olympus",
      "--no-run-session",
      "--json",
    ], { cwd: ROOT, encoding: "utf8", env: { ...process.env, CAMPAIGNS_API_KEY: "" } });
    assert.equal(run.status, 0, run.stderr);
    // prepare-build says it on the operator's console, naming record and field.
    const warned = run.stderr.split("\n").filter((line) => line.includes("screenshots[1]"));
    assert.equal(warned.length, 1, run.stderr);
    assert.match(warned[0], /viewport/);
    assert.match(warned[0], /"mobil"/);

    // The manifest was still used as written: the good record stays proof.
    const packetPath = resolve(targetRepo, "campaign-runtime.build.json");
    const packet = readJson(packetPath);
    assert.equal(packet.source_html.pages.length, Object.keys(PREPARED_PAGES).length);

    const doctor = runCliJson(["doctor", "--packet", packetPath, "--json"]);
    const manifestWarnings = (doctor.warnings || []).filter((issue) => issue.code === "source_html.manifest");
    const recordWarnings = manifestWarnings.filter((issue) => issue.message.includes("screenshots[1]"));
    assert.equal(recordWarnings.length, 1, JSON.stringify(manifestWarnings));
    assert.match(recordWarnings[0].message, /page_id "landing"/);
    assert.match(recordWarnings[0].message, /viewport/);
    assert.doesNotMatch(recordWarnings[0].message, /Falling back to filesystem matching/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a manifest whose screenshot records are all well-formed draws no record warning", () => {
  const dir = mkdtempSync(join(tmpdir(), "campaigns-os-screenshot-record-clean-"));
  try {
    const sourceRoot = resolve(dir, "source-html");
    const targetRepo = resolve(dir, "target-page-kit");
    mkdirSync(sourceRoot, { recursive: true });
    mkdirSync(targetRepo, { recursive: true });
    writeFileSync(resolve(targetRepo, "package.json"), JSON.stringify({ dependencies: { "next-campaign-page-kit": "fixture" } }));
    for (const [page, content] of Object.entries(PREPARED_PAGES)) {
      writeFileSync(resolve(sourceRoot, `${page}.html`), content);
    }
    mkdirSync(resolve(sourceRoot, ".campaigns-os"), { recursive: true });
    writeJson(resolve(sourceRoot, ".campaigns-os/source-html-manifest.json"), {
      schema_version: "source-html-manifest/v0",
      generator: "fixture-producer@1.0.0",
      pages: Object.keys(PREPARED_PAGES).map((page) => (page === "landing"
        ? {
          page_id: page,
          path: `${page}.html`,
          screenshots: [
            { id: "landing-desktop", viewport: "desktop", path: "shots/landing-desktop.png" },
            { id: "landing-mobile", viewport: "mobile", path: "shots/landing-mobile.png" },
          ],
        }
        : { page_id: page, path: `${page}.html` })),
    });
    const specPath = resolve(dir, "campaignspec.json");
    writeJson(specPath, readJson(resolve(ROOT, "examples/campaignspec.v42.basic.json")));

    const run = spawnSync(process.execPath, [
      CLI,
      "prepare-build",
      "--spec", specPath,
      "--source", sourceRoot,
      "--target", targetRepo,
      "--template-family", "olympus",
      "--no-run-session",
      "--json",
    ], { cwd: ROOT, encoding: "utf8", env: { ...process.env, CAMPAIGNS_API_KEY: "" } });
    assert.equal(run.status, 0, run.stderr);
    assert.equal(run.stderr.includes("ignored as source screenshot proof"), false, run.stderr);

    const doctor = runCliJson(["doctor", "--packet", resolve(targetRepo, "campaign-runtime.build.json"), "--json"]);
    const recordWarnings = (doctor.warnings || [])
      .filter((issue) => issue.code === "source_html.manifest" && issue.message.includes("screenshot"));
    assert.deepEqual(recordWarnings, []);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a refused --wrapper-policy leaves no Design Source Package or build state behind", () => {
  const dir = mkdtempSync(join(tmpdir(), "campaigns-os-wrapper-policy-state-"));
  try {
    const sourceRoot = resolve(dir, "source-html");
    const targetRepo = resolve(dir, "target-page-kit");
    mkdirSync(sourceRoot, { recursive: true });
    mkdirSync(targetRepo, { recursive: true });
    writeFileSync(resolve(targetRepo, "package.json"), JSON.stringify({ dependencies: { "next-campaign-page-kit": "fixture" } }));
    for (const [page, content] of Object.entries(PREPARED_PAGES)) {
      writeFileSync(resolve(sourceRoot, `${page}.html`), content);
    }
    const specPath = resolve(dir, "campaignspec.json");
    writeJson(specPath, readJson(resolve(ROOT, "examples/campaignspec.v42.basic.json")));

    for (const badFlag of [["--wrapper-policy", "keep_them_i_guess"], ["--wrapper-policy"]]) {
      assert.throws(() => execFileSync(process.execPath, [
        CLI,
        "prepare-build",
        "--spec", specPath,
        "--source", sourceRoot,
        "--target", targetRepo,
        "--template-family", "olympus",
        ...badFlag,
        "--no-run-session",
        "--json",
      ], { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }));

      // The Design Source Package is published partway through prepare-build:
      // a later refusal would strand a package the operator never asked for.
      assert.equal(existsSync(resolve(targetRepo, ".campaign-runtime")), false, `${badFlag.join(" ")} wrote build state`);
      assert.equal(existsSync(resolve(targetRepo, "campaign-runtime.build.json")), false, `${badFlag.join(" ")} wrote a packet`);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("an unrecognized --wrapper-policy value is refused with the accepted vocabulary", () => {
  const dir = mkdtempSync(join(tmpdir(), "campaigns-os-wrapper-policy-"));
  try {
    const sourceRoot = resolve(dir, "source-html");
    const targetRepo = resolve(dir, "target-page-kit");
    mkdirSync(sourceRoot, { recursive: true });
    mkdirSync(targetRepo, { recursive: true });
    writeFileSync(resolve(targetRepo, "package.json"), JSON.stringify({ dependencies: { "next-campaign-page-kit": "fixture" } }));
    for (const [page, content] of Object.entries(PREPARED_PAGES)) {
      writeFileSync(resolve(sourceRoot, `${page}.html`), content);
    }
    const specPath = resolve(dir, "campaignspec.json");
    writeJson(specPath, readJson(resolve(ROOT, "examples/campaignspec.v42.basic.json")));

    assert.throws(() => execFileSync(process.execPath, [
      CLI,
      "prepare-build",
      "--spec", specPath,
      "--source", sourceRoot,
      "--target", targetRepo,
      "--template-family", "olympus",
      "--wrapper-policy", "keep_them_i_guess",
      "--no-run-session",
      "--json",
    ], { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }), (error) => {
      assert.match(String(error.stderr), /Unsupported --wrapper-policy/);
      assert.match(String(error.stderr), /preserve_document_wrappers/);
      return true;
    });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// #535: a page with no source mapping. Hand-written HTML has no exporter, so
// a page without a Figma design_source is told the manifest path, the schema
// and a minimal entry to write by hand; a Figma page (or any page in a spec
// with one) is told the provenance gate needs the exporter's handoff manifest,
// because a hand-written manifest fails that gate.
function unmappedLandingFixture(dir, figmaPageId = null) {
  const sourceRoot = resolve(dir, "source-html");
  const targetRepo = resolve(dir, "target-page-kit");
  mkdirSync(sourceRoot, { recursive: true });
  mkdirSync(resolve(targetRepo, "src", "runtime-packet-demo"), { recursive: true });
  writeFileSync(resolve(targetRepo, "package.json"), JSON.stringify({ dependencies: { "next-campaign-page-kit": "fixture" } }));
  for (const page of ["checkout", "upsell", "receipt"]) writeFileSync(resolve(sourceRoot, `${page}.html`), `<section>${page}</section>`);
  const spec = readJson(resolve(ROOT, "examples/campaignspec.v42.basic.json"));
  if (figmaPageId) spec.funnels[0].pages.find((page) => page.id === figmaPageId).design_source = { type: "figma", file_url: "https://design.example.com/file/abc" };
  const specPath = resolve(dir, "campaignspec.json");
  writeJson(specPath, spec);
  const packet = readJson(resolve(ROOT, "examples/build-packet.basic.json"));
  packet.spec.local_path = specPath;
  packet.source_html.root = sourceRoot;
  packet.assembly.target_repo = targetRepo;
  packet.assembly.commerce_catalog.path = resolve(ROOT, "contracts/commerce-surface-catalog.json");
  packet.source_html.pages = packet.source_html.pages.filter((page) => page.page_id !== "landing");
  const packetPath = resolve(dir, "campaign-runtime.build.json");
  writeJson(packetPath, packet);
  return { sourceRoot, packetPath };
}

function coverageMessage(packetPath) {
  const doctor = runCliJson(["doctor", "--packet", packetPath, "--json"]);
  const coverage = doctor.errors.find((issue) => issue.code === "source_html.pages.coverage");
  assert.ok(coverage, JSON.stringify(doctor.errors.map((issue) => issue.code)));
  return coverage.message;
}

const HAND_WRITTEN_ENTRY = '{"schema_version": "source-html-manifest/v0", "pages": [{"page_id": "landing", "path": "<file>.html"}]}';
const PROVENANCE_CODES = /^source_html\.(producer_provenance|files\.)/;

test("coverage error for an unmapped hand-authored page gives the manifest path, schema and a hand-written entry that doctor accepts", () => {
  const dir = mkdtempSync(join(tmpdir(), "campaigns-os-coverage-message-"));
  try {
    const { sourceRoot, packetPath } = unmappedLandingFixture(dir);
    const message = coverageMessage(packetPath);
    assert.match(message, /<source-root>\/\.campaigns-os\/source-html-manifest\.json/);
    assert.match(message, /schemas\/source-html-manifest\.v0\.schema\.json/);
    assert.ok(message.includes(HAND_WRITTEN_ENTRY), message);
    assert.match(message, /"wrapper_policy": "preserve_document_wrappers"/);
    assert.match(message, /No exporter is required/);

    // The advice holds: the suggested manifest, written by hand, adds no
    // manifest or provenance error.
    mkdirSync(resolve(sourceRoot, ".campaigns-os"), { recursive: true });
    writeFileSync(resolve(sourceRoot, "landing.html"), "<!doctype html><html><head><title>offer</title></head><body><section>landing</section></body></html>");
    writeJson(resolve(sourceRoot, ".campaigns-os/source-html-manifest.json"), JSON.parse(HAND_WRITTEN_ENTRY.replace("<file>.html", "landing.html")));
    const doctor = runCliJson(["doctor", "--packet", packetPath, "--json"]);
    const blocking = doctor.errors.map((issue) => issue.code).filter((code) => PROVENANCE_CODES.test(code) || code === "source_html.manifest");
    assert.deepEqual(blocking, []);
    assert.equal(doctor.warnings.some((issue) => issue.code === "source_html.manifest"), false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("coverage error for an unmapped Figma page says the provenance gate needs the exporter's handoff manifest", () => {
  const dir = mkdtempSync(join(tmpdir(), "campaigns-os-coverage-message-"));
  try {
    const { packetPath } = unmappedLandingFixture(dir, "landing");
    const message = coverageMessage(packetPath);
    assert.match(message, /Design is in Figma at https:\/\/design\.example\.com\/file\/abc/);
    assert.match(message, /Figma provenance gate \(source_html\.producer_provenance\) needs the exporter's handoff manifest/);
    assert.match(message, /<source-root>\/\.campaigns-os\/source-html-manifest\.json/);
    assert.doesNotMatch(message, /No exporter is required|write the file yourself/);
    assert.equal(message.includes(HAND_WRITTEN_ENTRY), false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("coverage error for an unmapped hand-authored page in a spec with a Figma page names the provenance gate, not a hand-written manifest", () => {
  const dir = mkdtempSync(join(tmpdir(), "campaigns-os-coverage-message-"));
  try {
    const { packetPath } = unmappedLandingFixture(dir, "checkout");
    const message = coverageMessage(packetPath);
    assert.match(message, /<source-root>\/\.campaigns-os\/source-html-manifest\.json/);
    assert.match(message, /active page whose design_source is Figma, so this manifest must also pass the Figma provenance gate/);
    assert.doesNotMatch(message, /No exporter is required|write the file yourself/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
