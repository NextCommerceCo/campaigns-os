import assert from "node:assert/strict";
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  chmodSync,
  existsSync,
  linkSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  renameSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { createServer } from "node:http";
import { homedir, tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import Ajv2020 from "ajv/dist/2020.js";

import {
  computeDesignSourcePackageMaterialFingerprint,
  evaluateDesignSourcePackageReadiness,
  generateDesignSourcePackageReadback,
} from "./design-source-package.mjs";
import { portableArtifactPaths } from "./cli-helpers.mjs";
import { LOCK_FORMAT } from "./directory-lock.mjs";
import { doctorPacket } from "./doctor/inspect.mjs";
import { buildQcHandoff, qcHandoffTextLines } from "./qc-accept.mjs";
import { resultTextLines } from "./cli.mjs";

test("P1-W1: start and next preserve doctor status and stage while rendering design access coverage", () => withFixture((fixture) => {
  const manifest = readJson(manifestAt(fixture));
  manifest.pages.forEach((page) => { page.screenshot_refs = ["desktop", "mobile"].map((viewport) => ({ viewport, path: "assets/product.png", width: viewport === "desktop" ? 1440 : 390, height: 900, sha256: "a".repeat(64) })); });
  writeJson(manifestAt(fixture), manifest);
  assert.equal(declarationPrepare(fixture).status, 0);
  const packetPath = join(fixture.target, "campaign-runtime.build.json");
  const baselineDoctor = doctorPacket(packetPath);
  const baselineNext = runCli(["next", "--packet", packetPath, "--no-write", "--no-remit"], fixture.dir).json;
  declare(fixture, "manifest", DESIGN_A);
  const started = runCli(["start", "--spec", fixture.specPath, "--source", fixture.source, "--target", fixture.target, "--template-family", "olympus", "--force", "--no-run-session", "--no-remit"], fixture.dir);
  assert.ok(started.json, started.stderr);
  const currentDoctor = doctorPacket(packetPath);
  assert.equal(currentDoctor.status, baselineDoctor.status);
  assert.deepEqual(currentDoctor.errors, baselineDoctor.errors);
  assert.deepEqual(currentDoctor.derived.checkpoint_gates, baselineDoctor.derived.checkpoint_gates);
  const next = runCli(["next", "--packet", packetPath, "--no-write", "--no-remit"], fixture.dir).json;
  assert.equal(next.status, baselineNext.status);
  assert.equal(typeof next.stage, "string");
  assert.equal(next.stage, baselineNext.stage);
  assert.deepEqual(resultTextLines(next).filter((line) => line.includes("design.access")), [`  - doctor design.access: unexercised (design_access_missing) x1 on landing — ${MISSING_TEXT}`]);
  const brief = readJson(join(fixture.target, ".campaign-runtime/input/campaign-build-brief.normalized.json"));
  assert.equal(brief.design_authority.landing.source, "design_file");
}));

const DESIGN_A = "https://www.figma.com/design/SYNTHKEYA0001/synthetic-file?node-id=1-2";
const DESIGN_B = "https://www.figma.com/design/SYNTHKEYB0002/synthetic-other";
const NOT_RECORDED_TEXT = "This page names a design file that the Design Source Package does not record. Rerun intake with `--force` to record it (this resets stage evidence), or continue: element parity still runs against the source HTML.";
const CHANGED_TEXT = "The design file named for this page differs from the one the Design Source Package records. Rerun intake with `--force` to record the current one.";
const MISSING_TEXT = "A design file is recorded for this page, but this version of Campaigns OS cannot read design files. Element parity compares the built page with the page's source HTML export instead, so differences between the export and the design file are not checked. Nothing needs to change to continue. Where it matters, compare the export with the design file by hand.";
// Baseline outputs captured once from 505aada92c94cecf9106bb1fb1e818d9dadee46d.
function basePrepare(fixture) {
  const manifest = readJson(manifestAt(fixture));
  const key = sha256(JSON.stringify(manifest));
  const output = JSON.parse(readFileSync(join(ROOT, `fixtures/design-file-baseline/prepare-${key.slice(0, 16)}.json`), "utf8").replaceAll("<fixture>", fixture.dir));
  assert.deepEqual(output.manifest, manifest);
  for (const [path, bytes] of Object.entries(output.files)) {
    mkdirSync(dirname(join(fixture.target, path)), { recursive: true });
    writeFileSync(join(fixture.target, path), bytes);
  }
  return { status: output.status, stdout: output.stdout, stderr: output.stderr, json: output.status === 0 ? JSON.parse(output.stdout) : null };
}
function nextDesignLines(fixture) {
  const next = runCli(["next", "--packet", join(fixture.target, "campaign-runtime.build.json"), "--no-write", "--no-remit"], fixture.dir);
  assert.ok(next.json, next.stderr);
  return resultTextLines(next.json).filter((line) => line.includes("design.access"));
}
const declarationPrepare = (fixture, force = false) => runPrepare(fixture, { extraArgs: force ? ["--force"] : [], env: { CAMPAIGNS_OS_TELEMETRY: "off" } });
const manifestAt = (fixture) => join(fixture.source, ".campaigns-os/source-html-manifest.json");
function declare(fixture, channel, url) {
  const path = channel === "spec" ? fixture.specPath : manifestAt(fixture);
  const value = readJson(path);
  const page = channel === "spec" ? value.funnels[0].pages[0] : value.pages[0];
  page[channel === "spec" ? "design_source" : "design_file"] = { type: "figma", file_url: url };
  writeJson(path, value);
}
function accessOf(fixture) {
  const doctor = doctorPacket(join(fixture.target, "campaign-runtime.build.json"));
  const row = doctor.derived.qc_results.find((row) => row.check === "design.access");
  const handoff = buildQcHandoff({ results: [row] });
  return { doctor, row, handoff, text: qcHandoffTextLines(handoff).join("\n") };
}

test("P1-B3: a manifest declaration reads as unrecorded until a plain rerun regenerates the package", () => withFixture((fixture) => {
  const base = basePrepare(fixture);
  assert.equal(base.status, 0, base.stderr);
  declare(fixture, "manifest", DESIGN_A);
  const before = accessOf(fixture);
  assert.equal(before.row.result, "unexercised");
  assert.equal(before.row.reason_code, "design_reference_not_recorded");
  assert.deepEqual(nextDesignLines(fixture), [`  - doctor design.access: unexercised (design_reference_not_recorded) x1 on landing — ${NOT_RECORDED_TEXT}`]);
  const rerun = declarationPrepare(fixture);
  assert.equal(rerun.status, 0, rerun.stderr);
  assert.equal(rerun.json.designSourcePackageMode, "regenerated");
  assert.equal(accessOf(fixture).row.reason_code, "design_access_missing");
}));

test("P1-B3b: a later spec declaration reuses exact package bytes and reports the force remedy", () => withFixture((fixture) => {
  supplyFigmaProvenance(fixture);
  const base = basePrepare(fixture);
  assert.equal(base.status, 0, base.stderr);
  const path = join(fixture.target, DSP_REL_PATH);
  const original = readFileSync(path);
  assert.equal(readJson(path).contributions.some((entry) => entry.provenance?.source_type === "design_file"), false);
  declare(fixture, "spec", DESIGN_A);
  const result = declarationPrepare(fixture);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.json.designSourcePackageMode, "reused");
  assert.deepEqual(readFileSync(path), original);
  const access = accessOf(fixture);
  assert.equal(access.row.result, "unexercised");
  assert.equal(access.row.reason_code, "design_reference_not_recorded");
  assert.ok(access.doctor.derived.checkpoint_gates.some((gate) => gate.id === "source_html.producer_provenance" && gate.status === "pass"));
  assert.deepEqual(nextDesignLines(fixture), [`  - doctor design.access: unexercised (design_reference_not_recorded) x1 on landing — ${NOT_RECORDED_TEXT}`]);
}));

function supplyFigmaProvenance(fixture, includeFileKey = true) {
  const manifest = readJson(manifestAt(fixture));
  const section = "<section>synthetic section</section>";
  writeFileSync(join(fixture.source, "section.html"), section);
  manifest.generator = "figma-sections-export";
  manifest.producer_provenance = {
    source_type: "semantic_figma_export", screenshot_fallback_used: false,
    semantic_section_count: 1, material_fingerprint: "a".repeat(64), figma_file_key: "SYNTHKEYA0001",
    section_exports: [{ section: "hero", type: "html", node_ids: { desktop: "1:2" } }],
  };
  if (!includeFileKey) delete manifest.producer_provenance.figma_file_key;
  manifest.files.push({ path: "section.html", role: "partial", sha256: sha256(section) });
  writeJson(manifestAt(fixture), manifest);
}

for (const [id, channel] of [["P1-B6", "spec"], ["P1-B6b", "manifest"]]) {
  test(`${id}: changed design identity preserves existing currency rules and renders the review remedy`, () => withFixture((fixture) => {
    if (channel === "spec") supplyFigmaProvenance(fixture, false);
    declare(fixture, channel, DESIGN_A);
    assert.equal(declarationPrepare(fixture).status, 0);
    const original = readFileSync(join(fixture.target, DSP_REL_PATH));
    declare(fixture, channel, DESIGN_B);
    if (channel === "spec") {
      const result = declarationPrepare(fixture);
      assert.equal(result.status, 0, result.stderr);
      assert.deepEqual(readFileSync(join(fixture.target, DSP_REL_PATH)), original);
    }
    const access = accessOf(fixture);
    assert.equal(access.row.result, "review");
    assert.equal(access.row.reason_code, "design_reference_changed");
    assert.equal(access.handoff.review[0].summary, CHANGED_TEXT);
    assert.deepEqual(qcHandoffTextLines(access.handoff).filter((line) => line.includes("design.access:")), [`  - design.access:landing:file@${access.row.state_fingerprint.slice(7, 19)} ${CHANGED_TEXT}`]);
    const hashIdentity = (key) => sha256(JSON.stringify({ file_key: key, type: "figma" }));
    assert.deepEqual(access.row.state, { reason_code: "design_reference_changed", recorded_identity_sha256: hashIdentity("SYNTHKEYA0001"), declared_identity_sha256: hashIdentity("SYNTHKEYB0002"), conflict_identities: [], conflict_frames: [] });
    if (channel === "manifest") {
      const rerun = declarationPrepare(fixture);
      assert.equal(rerun.status, 0, rerun.stderr);
      assert.equal(rerun.json.designSourcePackageMode, "regenerated");
      assert.equal(accessOf(fixture).row.reason_code, "design_access_missing");
    }
  }));
}

for (const [id, variant] of [["P1-B4", "malformed"], ["P1-B7", "ambiguous"], ["P1-B7", "unique-path"]]) {
  test(`${id}: prepare-build publishes exact package, brief and QC behavior for ${variant}`, () => withFixture((fixture) => {
    const manifest = readJson(manifestAt(fixture));
    const file = { file_url: DESIGN_A };
    manifest.pages[0].design_file = variant === "malformed" ? { file_url: 42 } : file;
    if (variant !== "malformed") manifest.pages.push({ ...manifest.pages[0], path: variant === "ambiguous" ? "landing.html" : "landing-old.html", design_file: { file_url: DESIGN_B } });
    const baseManifest = structuredClone(manifest);
    if (variant === "unique-path") baseManifest.pages.forEach((page) => { delete page.design_file; });
    writeJson(manifestAt(fixture), baseManifest);
    const base = basePrepare(fixture);
    assert.equal(base.status, 0, base.stderr);
    const baselineDsp = readJson(join(fixture.target, DSP_REL_PATH));
    const briefPath = join(fixture.target, ".campaign-runtime/input/campaign-build-brief.normalized.json");
    const baselineBrief = readJson(briefPath);
    writeJson(manifestAt(fixture), manifest);
    const current = declarationPrepare(fixture, true);
    assert.equal(current.status, 0, current.stderr);
    const dsp = readJson(join(fixture.target, DSP_REL_PATH));
    const brief = readJson(briefPath);
    const doctor = doctorPacket(join(fixture.target, "campaign-runtime.build.json"));
    const rows = doctor.derived.qc_results.filter((row) => row.check === "design.access");
    assert.deepEqual(current.json.context.prompts_required.filter((prompt) => prompt.code === "MANIFEST_DUPLICATE_PAGE"), base.json.context.prompts_required.filter((prompt) => prompt.code === "MANIFEST_DUPLICATE_PAGE"));
    if (variant !== "unique-path") {
      assert.deepEqual(dsp.contributions, baselineDsp.contributions);
      assert.equal(dsp.material_fingerprint, baselineDsp.material_fingerprint);
      assert.deepEqual(brief.design_authority, baselineBrief.design_authority);
      assert.deepEqual(rows, []);
      assert.deepEqual(nextDesignLines(fixture), []);
    } else {
      const sha = sha256('{"file_key":"SYNTHKEYA0001","type":"figma"}');
      const cid = `design-file-${sha.slice(0, 12)}`;
      assert.deepEqual(dsp.contributions.filter((entry) => entry.provenance.source_type === "design_file").map((entry) => ({ id: entry.id, source_refs: entry.source_refs, mappings: entry.mappings })), [{ id: cid, source_refs: [{ id: `${cid}-file`, kind: "url", url: DESIGN_A, role: "design_file" }], mappings: [{ id: `${cid}-landing-coverage`, surface_id: "landing", coverage_role: "reference_only", confidence: "high", source_refs: [`${cid}-file`], screenshot_refs: [], reference_refs: [] }] }]);
      assert.equal(dsp.contributions[0].mappings[0].derived_from, cid);
      assert.deepEqual(brief.design_authority.landing, { source: "design_file", reference: DESIGN_A, frames: {}, derived_artifact: { source: "provided_design_export", reference: "landing.html" } });
      assert.equal(rows.length, 1);
      assert.equal(rows[0].result, "unexercised");
      assert.equal(rows[0].reason_code, "design_access_missing");
      assert.deepEqual(rows[0].state, { reason_code: "design_access_missing", recorded_identity_sha256: sha, declared_identity_sha256: sha, conflict_identities: [], conflict_frames: [] });
      assert.deepEqual(nextDesignLines(fixture), [`  - doctor design.access: unexercised (design_access_missing) x1 on landing — ${MISSING_TEXT}`]);
    }
  }));
}

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const CLI = resolve(ROOT, "bin/campaigns-os.mjs");
const DSP_REL_PATH = ".campaign-runtime/input/design-source-package.json";
const CONFIGURABLE_OUTPUT_FLAGS = ["--out", "--context-out", "--report-out", "--doctor-out", "--brief-out"];
const FIXED_THEME_OUTPUTS = [
  ".campaign-runtime/theme/theme-report.json",
  ".campaign-runtime/theme/brand-theme.css",
];
const ajv = new Ajv2020({ strict: false, allErrors: true });
const validateDsp = ajv.compile(readSchema("campaign-design-source-package.v0.schema.json"));
const validatePacket = ajv.compile(readSchema("campaign-runtime-build-packet.v0.schema.json"));
const validateContext = ajv.compile(readSchema("campaign-runtime-build-context.v0.schema.json"));
const validateReport = ajv.compile(readSchema("campaign-runtime-assembly-report.v0.schema.json"));

function readSchema(name) {
  return JSON.parse(readFileSync(resolve(ROOT, "schemas", name), "utf8"));
}

function sha256(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

function writeJson(path, value, spaces = 2) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `${JSON.stringify(value, null, spaces)}\n`);
}

function readJson(path) {
  return JSON.parse(readFileSync(path, "utf8"));
}

function reverseKeys(value) {
  if (Array.isArray(value)) return value.map(reverseKeys);
  if (!value || typeof value !== "object") return value;
  return Object.fromEntries(Object.entries(value).reverse().map(([key, entry]) => [key, reverseKeys(entry)]));
}

function refreshDerived(value) {
  value.readiness = evaluateDesignSourcePackageReadiness(value, {
    generatedAt: value.generated_at,
    now: Date.parse(value.generated_at),
  });
  value.readback = generateDesignSourcePackageReadback(value);
  value.material_fingerprint = computeDesignSourcePackageMaterialFingerprint(value);
  return value;
}

function withFixture(run) {
  const dir = mkdtempSync(join(tmpdir(), "campaigns-os-dsp-prepare-"));
  const source = join(dir, "source");
  const target = join(dir, "target");
  const specPath = join(dir, "campaignspec.json");
  mkdirSync(join(source, ".campaigns-os"), { recursive: true });
  mkdirSync(join(source, "assets"), { recursive: true });
  mkdirSync(target, { recursive: true });

  const sourceFiles = {
    "landing.html": "<main><h1>Landing</h1><img src=\"assets/product.png\"></main>\n",
    "checkout.html": "<main><h1>Checkout</h1></main>\n",
  };
  for (const [path, content] of Object.entries(sourceFiles)) writeFileSync(join(source, path), content);
  writeFileSync(join(source, "assets/product.png"), "fixture-product-image");
  writeJson(join(source, ".campaigns-os/source-html-manifest.json"), {
    schema_version: "source-html-manifest/v0",
    generated_at: "2026-08-22T10:00:00.000Z",
    generator: "fixture-exporter@1.0.0",
    campaign_slug: "dsp-fixture",
    producer_provenance: {
      source_type: "agency_html_export",
      generator_version: "1.0.0",
      material_fingerprint: "9".repeat(64),
    },
    files: [
      { path: "landing.html", role: "page", sha256: sha256(sourceFiles["landing.html"]) },
      { path: "checkout.html", role: "page", sha256: sha256(sourceFiles["checkout.html"]) },
      { path: "assets/product.png", role: "asset", sha256: sha256("fixture-product-image") },
    ],
    pages: [
      { page_id: "landing", page_type: "landing", page_url: "landing/", path: "landing.html", source_hash: sha256(sourceFiles["landing.html"]) },
      { page_id: "checkout", page_type: "checkout", page_url: "checkout/", path: "checkout.html", source_hash: sha256(sourceFiles["checkout.html"]) },
    ],
  });
  writeJson(specPath, {
    spec_identity: {
      map_id: "map-dsp-fixture",
      public_route_slug: "dsp-fixture",
    },
    campaign: { id: "dsp-fixture", slug: "dsp-fixture" },
    funnels: [{
      id: "default",
      weight: 100,
      pages: [
        { id: "landing", type: "landing", label: "Landing", page_url: "landing/", next_page: "checkout" },
        { id: "checkout", type: "checkout", label: "Checkout", page_url: "checkout/" },
      ],
    }],
  });
  writeJson(join(target, "package.json"), { private: true });

  let result;
  try {
    result = run({ dir, source, target, specPath });
  } catch (error) {
    rmSync(dir, { recursive: true, force: true });
    throw error;
  }
  if (result && typeof result.then === "function") {
    return result.finally(() => rmSync(dir, { recursive: true, force: true }));
  }
  rmSync(dir, { recursive: true, force: true });
  return result;
}

function runPrepare({ dir, source, target, specPath }, {
  templateFamily = "olympus",
  extraArgs = [],
  env = {},
} = {}) {
  const result = spawnSync("node", [
    CLI,
    "prepare-build",
    "--spec", specPath,
    "--source", source,
    "--target", target,
    "--template-family", templateFamily,
    "--no-run-session",
    ...extraArgs,
    "--json",
  ], { cwd: dir, encoding: "utf8", env: { ...process.env, ...env } });
  return {
    status: result.status,
    stdout: String(result.stdout || ""),
    stderr: String(result.stderr || ""),
    json: result.status === 0 ? JSON.parse(result.stdout) : null,
  };
}

function runPrepareAsync({ dir, source, target, specPath }, {
  templateFamily = "olympus",
  extraArgs = [],
  env = {},
} = {}) {
  return new Promise((done) => {
    const child = spawn(process.execPath, [
      CLI,
      "prepare-build",
      "--spec", specPath,
      "--source", source,
      "--target", target,
      "--template-family", templateFamily,
      "--no-run-session",
      ...extraArgs,
      "--json",
    ], { cwd: dir, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...env } });
    let stdout = "";
    let stderr = "";
    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");
    child.stdout.on("data", (chunk) => { stdout += chunk; });
    child.stderr.on("data", (chunk) => { stderr += chunk; });
    child.on("close", (status) => {
      done({
        status,
        stdout,
        stderr,
        json: status === 0 ? JSON.parse(stdout) : null,
      });
    });
  });
}

function runCli(args, cwd) {
  const result = spawnSync("node", [CLI, ...args, "--json"], { cwd, encoding: "utf8" });
  const stdout = String(result.stdout || "");
  return {
    status: result.status,
    stdout,
    stderr: String(result.stderr || ""),
    json: stdout.trim() ? JSON.parse(stdout) : null,
  };
}

const NEXT_STAGE_REQUESTS = [null, "setup", "build", "polish", "deploy", "qa"];

function makePrepareGateTerminal(report) {
  report.status = "prepared";
  report.blockers = [];
  report.stages.prepare_build.status = "completed";
  report.stages.prepare_build.blockers = [];
  return report;
}

function assertPrepareOnlyNextMatrix(fixture, packetPath, {
  errorCode = null,
  extraArgs = [],
  actionIds = ["rerun_prepare_build"],
} = {}) {
  for (const stage of NEXT_STAGE_REQUESTS) {
    const next = runCli([
      "next", ...(stage ? [stage] : []), "--packet", packetPath, ...extraArgs, "--no-write",
    ], fixture.dir);
    assert.notEqual(next.status, 0, `${stage || "automatic"}: ${next.stdout || next.stderr}`);
    assert.equal(next.json.stage, "prepare-build", stage || "automatic");
    assert.equal(next.json.status, "blocked", stage || "automatic");
    assert.equal(next.json.gates.find((gate) => gate.id === "prepare_build")?.status, "blocked", stage || "automatic");
    if (errorCode) {
      assert.ok(next.json.errors.some((error) => error.code === errorCode), `${stage || "automatic"}: ${JSON.stringify(next.json.errors, null, 2)}`);
    }
    assert.deepEqual(next.json.next_actions.map((action) => action.id), actionIds, stage || "automatic");
  }
}

function targetArtifactPaths(target) {
  return [
    join(target, DSP_REL_PATH),
    join(target, "campaign-runtime.build.json"),
    join(target, ".campaign-runtime/build-context.json"),
    join(target, ".campaign-runtime/assembly-report.json"),
    join(target, ".campaign-runtime/doctor-output.json"),
    join(target, ".campaign-runtime/input/campaign-build-brief.normalized.json"),
    join(target, ".campaign-runtime/theme/theme-report.json"),
    join(target, ".campaign-runtime/theme/brand-theme.css"),
  ];
}

test("default persisted handoff paths remain portable after doctor and next refresh", () => {
  withFixture((fixture) => {
    const prepared = runPrepare(fixture);
    assert.equal(prepared.status, 0, prepared.stderr);
    for (const path of targetArtifactPaths(fixture.target)) {
      if (!existsSync(path)) continue;
      const content = readFileSync(path, "utf8");
      assert.ok(!content.includes(fixture.target), `${path} retained the absolute target path after prepare-build`);
      assert.ok(!content.includes(homedir()), `${path} retained the home directory after prepare-build`);
    }
    const packetPath = join(fixture.target, "campaign-runtime.build.json");
    const inspected = runCli(["doctor", "--packet", packetPath, "--write", "--no-live-refs"], fixture.dir);
    assert.ok(inspected.json, inspected.stderr);
    const stripped = runCli(["doctor", "--packet", packetPath, "--strip-paths", "--no-live-refs"], fixture.dir);
    assert.ok(stripped.json, stripped.stderr);
    assert.ok(!JSON.stringify(stripped.json).includes(fixture.target));
    const advanced = runCli(["next", "--packet", packetPath], fixture.dir);
    assert.ok(advanced.json, advanced.stderr);
    const reportPath = join(fixture.target, ".campaign-runtime/assembly-report.json");
    const report = readJson(reportPath);
    Object.assign(report.stages.prepare_build, { status: "completed", blockers: [] });
    report.blockers = [];
    report.status = "prepared";
    writeJson(reportPath, report);
    const contextPath = join(fixture.target, ".campaign-runtime/build-context.json");
    const context = readJson(contextPath);
    context.source.root = fixture.source;
    writeJson(contextPath, context);
    mkdirSync(join(fixture.target, "src", "dsp-fixture"), { recursive: true });
    const setup = runCli(["record", "setup", "--packet", packetPath], fixture.dir);
    assert.equal(setup.status, 0, setup.stdout || setup.stderr);

    const paths = [packetPath];
    const collect = (dir) => {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const path = join(dir, entry.name);
        if (entry.isDirectory()) {
          if (!["run-records", "fetched-specs", "polish-evidence", "evidence"].includes(entry.name)) collect(path);
        } else if (!["run-session.json", "command-lifecycle.jsonl", "agent-deviations.jsonl", "workflow-findings.jsonl"].includes(entry.name)
          && !/\.(?:log|tmp)$/.test(entry.name)) paths.push(path);
      }
    };
    collect(join(fixture.target, ".campaign-runtime"));
    for (const path of paths) {
      const content = readFileSync(path, "utf8");
      assert.ok(!content.includes(fixture.target), `${path} retained the absolute target path`);
      assert.ok(!content.includes(homedir()), `${path} retained the home directory`);
    }
    const sidecar = readJson(join(fixture.target, ".campaign-runtime/doctor-output.json"));
    const command = sidecar.next.command;
    assert.match(command, /--packet (?:\.\/)?campaign-runtime\.build\.json/);
    const packetArg = command.match(/--packet (\S+)/)?.[1];
    const runnable = runCli(["next", "--packet", packetArg, "--no-write"], fixture.target);
    assert.ok(runnable.json, runnable.stderr);
  });
});

test("prepare-build keeps manifest evidence portable when HOME contains target and source", () => {
  for (const sourceInsideTarget of [false, true]) {
    withFixture((fixture) => {
      if (sourceInsideTarget) {
        const moved = join(fixture.target, "design-export");
        renameSync(fixture.source, moved);
        fixture.source = moved;
      }
      const prepared = runPrepare(fixture, { env: { HOME: fixture.dir } });
      assert.equal(prepared.status, 0, prepared.stderr);
      for (const path of [
        join(fixture.target, ".campaign-runtime/build-context.json"),
        join(fixture.target, ".campaign-runtime/assembly-report.json"),
      ]) {
        const content = readFileSync(path, "utf8");
        assert.ok(!content.includes(fixture.dir), `${path} retained HOME in decisions[].evidence`);
        const artifact = JSON.parse(content);
        const evidence = artifact.decisions.find((decision) => decision.id === "dec_page_map_landing")?.evidence[0];
        const manifest = sourceInsideTarget
          ? "./design-export/.campaigns-os/source-html-manifest.json"
          : "../source/.campaigns-os/source-html-manifest.json";
        assert.ok(evidence?.includes(`from ${manifest}`), `${path} did not retain the relative source manifest path`);
      }
    });
  }
});

test("record brief preserves an older absolute target in a packet under config", () => {
  withFixture((fixture) => {
    const packetPath = join(fixture.target, "config/campaign-runtime.build.json");
    const prepared = runPrepare(fixture, { extraArgs: ["--out", packetPath] });
    assert.equal(prepared.status, 0, prepared.stderr);
    const packet = readJson(packetPath);
    packet.assembly.target_repo = fixture.target;
    writeJson(packetPath, packet);
    const briefPath = join(fixture.target, "campaign-build-brief.json");
    writeJson(briefPath, readJson(join(fixture.target, ".campaign-runtime/input/campaign-build-brief.normalized.json")));
    const recorded = runCli(["record", "brief", "--packet", packetPath, "--brief", briefPath], fixture.dir);
    assert.equal(recorded.status, 0, recorded.stderr || recorded.stdout);
    const after = readJson(packetPath);
    assert.equal(resolve(dirname(packetPath), after.assembly.target_repo), fixture.target);
  });
});

test("root-served prepare-build preserves routes and page output paths", () => {
  withFixture((fixture) => {
    const prepared = runPrepare(fixture, { extraArgs: ["--live-url-path", "/"] });
    assert.equal(prepared.status, 0, prepared.stderr);
    const packet = readJson(join(fixture.target, "campaign-runtime.build.json"));
    const context = readJson(join(fixture.target, ".campaign-runtime/build-context.json"));
    assert.equal(packet.campaign.live_url_path, "/");
    assert.equal(packet.deploy.live_url_path, "/");
    assert.deepEqual(packet.source_html.pages.map((page) => page.page_kit.output_path), [
      "src/dsp-fixture/landing.html", "src/dsp-fixture/checkout.html",
    ]);
    assert.deepEqual(packet.source_html.pages.map((page) => page.page_kit.public_route), [
      "/dsp-fixture/landing/", "/dsp-fixture/checkout/",
    ]);
    assert.deepEqual(context.page_map.map((page) => page.page_kit.public_route), [
      "/dsp-fixture/landing/", "/dsp-fixture/checkout/",
    ]);
    assert.equal(context.page_map[0].page_kit.frontmatter.next_url, "/dsp-fixture/checkout/");
  });
});

test("declared route root survives prepare-build", () => {
  withFixture((fixture) => {
    const spec = readJson(fixture.specPath);
    spec.campaign.route_root = "/dsp-fixture/";
    writeJson(fixture.specPath, spec);
    const prepared = runPrepare(fixture);
    assert.equal(prepared.status, 0, prepared.stderr);
    const packetPath = join(fixture.target, "campaign-runtime.build.json");
    const packetBefore = readJson(packetPath);
    assert.equal(packetBefore.campaign.route_root, "/dsp-fixture/");
    assert.equal(packetBefore.campaign.live_url_path, "/dsp-fixture/");
    assert.equal(packetBefore.source_html.pages[0].page_kit.public_route, "/dsp-fixture/landing/");
  });
});

test("an existing correct route root survives record setup, next, and doctor write", () => {
  withFixture((fixture) => {
    const prepared = runPrepare(fixture);
    assert.equal(prepared.status, 0, prepared.stderr);
    const packetPath = join(fixture.target, "campaign-runtime.build.json");
    const packetBefore = readJson(packetPath);
    packetBefore.campaign.route_root = "/dsp-fixture/";
    writeJson(packetPath, packetBefore);
    const reportPath = join(fixture.target, ".campaign-runtime/assembly-report.json");
    const report = readJson(reportPath);
    const reportRoute = report.identity.live_url_path;
    const contextPath = join(fixture.target, ".campaign-runtime/build-context.json");
    const contextRoutes = readJson(contextPath).page_map.map((page) => page.page_kit.public_route);
    Object.assign(report.stages.prepare_build, { status: "completed", blockers: [] });
    report.blockers = [];
    report.status = "prepared";
    writeJson(reportPath, report);
    mkdirSync(join(fixture.target, "src", "dsp-fixture"), { recursive: true });
    const setup = runCli(["record", "setup", "--packet", packetPath], fixture.dir);
    assert.equal(setup.status, 0, setup.stdout || setup.stderr);
    const next = runCli(["next", "--packet", packetPath], fixture.dir);
    assert.ok(next.json, next.stderr);
    const doctor = runCli(["doctor", "--packet", packetPath, "--write", "--no-live-refs"], fixture.dir);
    assert.ok(doctor.json, doctor.stderr);
    const packetAfter = readJson(packetPath);
    assert.equal(packetAfter.campaign.route_root, packetBefore.campaign.route_root);
    assert.equal(packetAfter.campaign.live_url_path, packetBefore.campaign.live_url_path);
    assert.equal(packetAfter.source_html.pages[0].page_kit.public_route, packetBefore.source_html.pages[0].page_kit.public_route);
    assert.equal(readJson(reportPath).identity.live_url_path, reportRoute);
    assert.deepEqual(readJson(contextPath).page_map.map((page) => page.page_kit.public_route), contextRoutes);
  });
});

test("portable paths leave sibling names and file URLs intact", () => {
  withFixture((fixture) => {
    const sibling = `${fixture.target}-other/a.json`;
    const url = `file://${fixture.target}/index.html`;
    const actual = portableArtifactPaths({ message: `read ${sibling}; open ${url}`, route: "/" }, fixture.target);
    assert.equal(actual.message, `read ${sibling}; open ${url}`);
    assert.equal(actual.route, "/");
    const sidecar = portableArtifactPaths({
      schema_version: "campaigns-os-doctor-output/v0",
      next: { command: `read ${sibling}; open ${url}; campaigns-os next --packet ${fixture.target}/campaign-runtime.build.json` },
    }, fixture.target);
    assert.equal(sidecar.next.command,
      `read ${sibling}; open ${url}; campaigns-os next --packet ./campaign-runtime.build.json`);
    const delimited = portableArtifactPaths({
      schema_version: "campaigns-os-doctor-output/v0",
      next: { command: `cd ${fixture.target}; inspect ${fixture.target},${fixture.target}/a.json` },
    }, fixture.target);
    assert.equal(delimited.next.command, "cd .; inspect .,./a.json");
  });
});

test("portable whole-token paths accept backticks, colon, period, brackets and angle brackets", () => {
  withFixture((fixture) => {
    const root = fixture.target;
    const command = `\`${root}/a.json\` ${root}. ${root}:12 [${root}/b] <${root}/c> <<${root}/d>`;
    const actual = portableArtifactPaths({ schema_version: "campaigns-os-doctor-output/v0", next: { command } }, root);
    assert.equal(actual.next.command, "`./a.json` .. .:12 [./b] <./c> <<./d>");
  });
});

test("portable fields use the directories their readers use", () => {
  withFixture((fixture) => {
    const packetPath = join(fixture.target, "config/campaign-runtime.build.json");
    const contextPath = join(fixture.target, ".campaign-runtime/build-context.json");
    const briefPath = join(fixture.target, ".campaign-runtime/input/campaign-build-brief.normalized.json");
    const manifestPage = join(fixture.source, "landing.html");
    const packagePath = join(fixture.target, DSP_REL_PATH);
    const packet = portableArtifactPaths({
      schema_version: "campaign-runtime-build-packet/v0",
      spec: { local_path: fixture.specPath },
      assembly: { target_repo: fixture.target, output_dir: join(fixture.target, "src/dsp-fixture") },
      source_html: { root: fixture.source, pages: [{ path: manifestPage }] },
    }, fixture.target, { artifactPath: packetPath });
    assert.equal(resolve(dirname(packetPath), packet.spec.local_path), fixture.specPath);
    assert.equal(resolve(dirname(packetPath), packet.assembly.target_repo), fixture.target);
    assert.equal(resolve(fixture.target, packet.assembly.output_dir), join(fixture.target, "src/dsp-fixture"));
    assert.equal(resolve(fixture.source, packet.source_html.pages[0].path), manifestPage);
    const context = portableArtifactPaths({
      schema_version: "campaign-runtime-build-context/v0",
      source: { root: fixture.source },
      page_map: [{ source_path: manifestPage }],
      design_source_package: { path: packagePath },
    }, fixture.target, { artifactPath: contextPath });
    assert.equal(resolve(fixture.source, context.page_map[0].source_path), manifestPage);
    assert.equal(resolve(dirname(contextPath), context.design_source_package.path), packagePath);
    const brief = portableArtifactPaths({
      schema_version: "campaigns-os-build-brief/v1",
      _meta: { input_path: fixture.specPath },
    }, fixture.target, { artifactPath: briefPath });
    assert.equal(resolve(dirname(briefPath), brief._meta.input_path), fixture.specPath);
    assert.equal(portableArtifactPaths({ schema_version: "campaign-runtime-build-packet/v0", assembly: { target_repo: fixture.target } }, fixture.target).assembly.target_repo, fixture.target);
  });
});

test("source intake free text removes absolute manifest paths from saved mappings", () => {
  withFixture((fixture) => {
    const manifestPath = join(fixture.source, ".campaigns-os/source-html-manifest.json");
    const packet = portableArtifactPaths({
      schema_version: "campaign-runtime-build-packet/v0",
      source_html: {
        root: fixture.source,
        pages: [{ page_id: "landing", skip_reason: `No entry in source-html manifest at ${manifestPath}; add this page.` }],
      },
    }, fixture.target, { artifactPath: join(fixture.target, "config/campaign-runtime.build.json") });
    assert.ok(!packet.source_html.pages[0].skip_reason.includes(fixture.dir));
  });
});

function snapshotArtifacts(paths) {
  return new Map(paths.map((path) => [path, existsSync(path) ? readFileSync(path) : null]));
}

function assertArtifactsUnchanged(snapshot) {
  for (const [path, before] of snapshot) {
    if (before == null) {
      assert.equal(existsSync(path), false, `${path} must remain absent`);
    } else {
      assert.ok(readFileSync(path).equals(before), `${path} must remain byte-identical`);
    }
  }
}

function assertSchema(validate, value, label) {
  assert.equal(validate(value), true, `${label}: ${JSON.stringify(validate.errors, null, 2)}`);
}

test("prepare-build emits a schema-valid DSP and carries one exact-byte reference across packet, context, and report", () => {
  withFixture((fixture) => {
    const result = runPrepare(fixture);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.json.designSourcePackageMode, "emitted");

    const dspPath = join(fixture.target, DSP_REL_PATH);
    const packetPath = join(fixture.target, "campaign-runtime.build.json");
    const contextPath = join(fixture.target, ".campaign-runtime/build-context.json");
    const reportPath = join(fixture.target, ".campaign-runtime/assembly-report.json");
    const rawBytes = readFileSync(dspPath);
    const dsp = JSON.parse(rawBytes.toString("utf8"));
    const packet = readJson(packetPath);
    const context = readJson(contextPath);
    const report = readJson(reportPath);

    assertSchema(validateDsp, dsp, "Design Source Package");
    assertSchema(validatePacket, packet, "Build Packet");
    assertSchema(validateContext, context, "Build Context");
    assertSchema(validateReport, report, "Assembly Report");

    // Downstream freshness (campaigns-agent readback staleness, multi-packet
    // selection) reads the packet's own generated_at, never file mtime.
    assert.equal(typeof packet.generated_at, "string");
    assert.ok(!Number.isNaN(Date.parse(packet.generated_at)), `packet generated_at must be parseable ISO-8601, got ${packet.generated_at}`);
    assert.ok(packet.generated_at.endsWith("Z"), "packet generated_at must be UTC with a Z suffix");
    // Packets generated before the field existed stay schema-valid.
    const legacyPacket = { ...packet };
    delete legacyPacket.generated_at;
    assertSchema(validatePacket, legacyPacket, "legacy Build Packet without generated_at");

    assert.deepEqual(packet.design_source_package, {
      path: DSP_REL_PATH,
      schema_version: "campaign-design-source-package/v0",
      sha256: `sha256:${sha256(rawBytes)}`,
      material_fingerprint: dsp.material_fingerprint,
    });
    assert.equal(context.design_source_package.path, "input/design-source-package.json");
    assert.equal(report.design_source_package.path, "input/design-source-package.json");
    // The report alone also records who produced the bytes (#485); the packet
    // and context references stay the strict four fields.
    assert.equal(report.design_source_package.origin, "synthesized");
    const { origin: _origin, ...reportRef } = report.design_source_package;
    for (const ref of [context.design_source_package, reportRef]) {
      assert.deepEqual({ ...ref, path: packet.design_source_package.path }, packet.design_source_package);
    }

    assert.equal(dsp.readiness.status, "blocked");
    assert.deepEqual(
      new Set(dsp.source_todos.flatMap((todo) => todo.required_viewports || [])),
      new Set(["desktop", "mobile"]),
    );
    assert.deepEqual(
      new Set(dsp.surface_identity.filter((surface) => surface.kind === "page")
        .map((surface) => surface.mappings.campaign_spec_page_id)),
      new Set(["landing", "checkout"]),
    );
    const html = dsp.contributions.find((contribution) => contribution.id === "html-funnel");
    assert.equal(html.provenance.manifest_schema_version, "source-html-manifest/v0");
    assert.equal(html.provenance.generator, "fixture-exporter@1.0.0");
    assert.equal(
      html.provenance.manifest_sha256,
      `sha256:${sha256(readFileSync(join(fixture.source, ".campaigns-os/source-html-manifest.json")))}`,
    );
    assert.equal(html.provenance.asset_crawl_schema_version, "source-asset-crawl/v0");
    assert.equal(resolve(dirname(dspPath), html.provenance.source_root), fixture.source);
    assert.ok(html.source_refs.some((ref) => ref.path === "assets/product.png"));
    const template = dsp.contributions.find((contribution) => contribution.id === "template-baseline");
    assert.equal(Object.hasOwn(template, "template_reference"), false, "family selection is not Template Reference proof");
    assert.deepEqual(template.mappings, []);

    assert.equal(context.status, "blocked");
    assert.equal(report.status, "blocked");
    assert.equal(report.stages.prepare_build.status, "blocked");
    assert.ok(report.blockers.some((blocker) => /capture-landing-desktop/.test(blocker.message)));
    assert.ok(report.stages.prepare_build.blockers.some((blocker) => /capture-landing-desktop/.test(blocker.message)));
    assert.equal(Object.hasOwn(report.stages.assembly, "source_package_material_fingerprint"), false);
    for (const artifact of [packet, context, report]) {
      assert.equal(JSON.stringify(artifact).includes('"surface_identity"'), false, "DSP must be referenced, not embedded");
    }
  });
});

test("prepare-build consumes Apollo Template Reference proof from the commerce catalog", () => {
  withFixture((fixture) => {
    const manifestPath = join(fixture.source, ".campaigns-os/source-html-manifest.json");
    const manifest = readJson(manifestPath);
    manifest.pages = manifest.pages.filter((page) => page.page_id !== "checkout");
    manifest.files = manifest.files.filter((file) => file.path !== "checkout.html");
    writeJson(manifestPath, manifest);
    rmSync(join(fixture.source, "checkout.html"));

    const result = runPrepare(fixture, { templateFamily: "apollo" });
    assert.equal(result.status, 0, result.stderr);

    const dsp = readJson(join(fixture.target, DSP_REL_PATH));
    const template = dsp.contributions.find((contribution) => contribution.id === "template-baseline");
    assert.equal(template.template_reference.family, "apollo");
    // The proof is the catalog's own Apollo reference, whichever stamp the starter last recorded.
    const catalog = readJson(join(ROOT, "contracts/commerce-surface-catalog.json"));
    assert.equal(template.template_reference.version, catalog.families.apollo.templateReference.version);
    assert.match(template.template_reference.version, /^sdk-\d+\.\d+\.\d+-/);
    assert.deepEqual(
      new Set(template.template_reference.standard_viewport_refs.map((ref) => ref.viewport)),
      new Set(["desktop", "mobile"]),
    );
    assert.ok(template.mappings.some((mapping) =>
      mapping.coverage_role === "template_baseline" && mapping.surface_id === "checkout"));
    assert.equal(dsp.source_todos.some((todo) => todo.kind === "missing_template_reference"), false);
  });
});

test("packet and context schemas keep the DSP reference optional but make all four reference fields strict", () => {
  for (const name of [
    "campaign-runtime-build-packet.v0.schema.json",
    "campaign-runtime-build-context.v0.schema.json",
  ]) {
    const ref = readSchema(name).properties.design_source_package;
    assert.equal(ref.additionalProperties, false);
    assert.deepEqual(ref.required, ["path", "schema_version", "sha256", "material_fingerprint"]);
  }
});

test("prepare-build reconciles duplicate manifest pages only through resolved source-intake mappings", () => {
  withFixture((fixture) => {
    const manifestPath = join(fixture.source, ".campaigns-os/source-html-manifest.json");
    const manifest = readJson(manifestPath);
    const extraFiles = {
      "landing-shadow.html": "<main>Shadow landing</main>\n",
      "orphan-first.html": "<main>Orphan first</main>\n",
      "orphan-shadow.html": "<main>Orphan shadow</main>\n",
    };
    for (const [path, content] of Object.entries(extraFiles)) {
      writeFileSync(join(fixture.source, path), content);
      manifest.files.push({ path, role: "page", sha256: sha256(content) });
    }
    manifest.pages.push(
      {
        page_id: "landing",
        page_type: "landing",
        page_url: "landing-shadow/",
        path: "landing-shadow.html",
        source_hash: sha256(extraFiles["landing-shadow.html"]),
      },
      { page_id: "orphan", page_type: "landing", page_url: "orphan/", path: "orphan-first.html" },
      { page_id: "orphan", page_type: "landing", page_url: "orphan-shadow/", path: "orphan-shadow.html" },
    );
    writeJson(manifestPath, manifest);
    const rawManifestBytes = readFileSync(manifestPath);

    const result = runPrepare(fixture);
    assert.equal(result.status, 0, result.stderr);
    assert.ok(result.json.context.prompts_required.some((prompt) => (
      prompt.code === "MANIFEST_DUPLICATE_PAGE" && prompt.page_id === "landing"
    )));
    assert.ok(result.json.context.prompts_required.some((prompt) => (
      prompt.code === "MANIFEST_DUPLICATE_PAGE" && prompt.page_id === "orphan"
    )));

    const dsp = readJson(join(fixture.target, DSP_REL_PATH));
    assertSchema(validateDsp, dsp, "Design Source Package");
    const html = dsp.contributions.find((contribution) => contribution.id === "html-funnel");
    assert.equal(html.provenance.manifest_sha256, `sha256:${sha256(rawManifestBytes)}`);
    const landingSurface = dsp.surface_identity.find((surface) => (
      surface.mappings.campaign_spec_page_id === "landing"
    ));
    const landingCoverage = html.mappings.find((mapping) => mapping.surface_id === landingSurface.id);
    const landingCoveragePaths = landingCoverage.source_refs
      .map((id) => html.source_refs.find((ref) => ref.id === id)?.path)
      .filter(Boolean);
    assert.ok(landingCoveragePaths.includes("landing.html"));
    assert.equal(landingCoveragePaths.includes("landing-shadow.html"), false);
  });
});

test("prepare-build validates and reuses harmlessly reformatted DSP bytes without rewriting", () => {
  withFixture((fixture) => {
    const first = runPrepare(fixture);
    assert.equal(first.status, 0, first.stderr);
    const dspPath = join(fixture.target, DSP_REL_PATH);
    const packageValue = readJson(dspPath);
    packageValue.notes.push("Administrative review note; intentionally non-material.");
    const seededBytes = Buffer.from(`${JSON.stringify(reverseKeys(packageValue), null, 4)}\n`);
    writeFileSync(dspPath, seededBytes);
    const before = statSync(dspPath);

    const second = runPrepare(fixture);
    assert.equal(second.status, 0, second.stderr);
    assert.equal(second.json.designSourcePackageMode, "reused");
    const afterBytes = readFileSync(dspPath);
    const after = statSync(dspPath);
    assert.ok(afterBytes.equals(seededBytes), "reuse must preserve the original raw bytes");
    assert.equal(after.mtimeMs, before.mtimeMs, "reuse must not touch artifact mtime");
    assert.equal(second.json.packet.design_source_package.sha256, `sha256:${sha256(seededBytes)}`);
    assert.equal(
      second.json.packet.design_source_package.material_fingerprint,
      packageValue.material_fingerprint,
      "administrative bytes must not alter the validated material fingerprint",
    );
  });
});

test("prepare-build contextualizes unreadable existing DSP artifacts and leaves every sidecar untouched", async (t) => {
  await t.test("malformed JSON", () => withFixture((fixture) => {
    const dspPath = join(fixture.target, DSP_REL_PATH);
    mkdirSync(dirname(dspPath), { recursive: true });
    writeFileSync(dspPath, "{ malformed\n");
    const snapshot = snapshotArtifacts(targetArtifactPaths(fixture.target));

    const result = runPrepare(fixture);
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /Design Source Package at .*design-source-package\.json is not valid JSON/);
    assertArtifactsUnchanged(snapshot);
  }));

  await t.test("directory at the artifact path", () => withFixture((fixture) => {
    const dspPath = join(fixture.target, DSP_REL_PATH);
    mkdirSync(dspPath, { recursive: true });
    const sidecarPaths = targetArtifactPaths(fixture.target).filter((path) => path !== dspPath);
    const snapshot = snapshotArtifacts(sidecarPaths);

    const result = runPrepare(fixture);
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /Design Source Package artifact at .*design-source-package\.json.*(?:EISDIR|directory|regular file)/i);
    assertArtifactsUnchanged(snapshot);
    assert.equal(lstatSync(dspPath).isDirectory(), true);
    assert.deepEqual(readdirSync(dspPath), []);
  }));

  await t.test("permission denial", (t) => withFixture((fixture) => {
    if (process.platform === "win32" || (typeof process.getuid === "function" && process.getuid() === 0)) {
      t.skip("portable chmod-based EACCES probe is unavailable on this platform/user");
      return;
    }
    const first = runPrepare(fixture);
    assert.equal(first.status, 0, first.stderr);
    const dspPath = join(fixture.target, DSP_REL_PATH);
    const dspBytes = readFileSync(dspPath);
    const sidecarPaths = targetArtifactPaths(fixture.target).filter((path) => path !== dspPath);
    const snapshot = snapshotArtifacts(sidecarPaths);

    chmodSync(dspPath, 0o000);
    let result;
    try {
      result = runPrepare(fixture);
    } finally {
      chmodSync(dspPath, 0o600);
    }
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /Design Source Package artifact at .*design-source-package\.json.*EACCES/i);
    assert.ok(readFileSync(dspPath).equals(dspBytes));
    assertArtifactsUnchanged(snapshot);
  }));
});

// Preload a process-local fs shim that holds each CLI at its first call of
// `barrierFn` on `barrierPath`, and releases them only after all have reached
// that point. The default, creating the directory that holds the per-target
// prepare-build lock, is the last step before the lock, so every run is
// released into the same instant and they contend for it together. (A barrier
// inside the lock would deadlock: only the holder could ever reach it.) This
// synchronizes the real multi-process seam without adding any test hook to
// production code.
function publicationBarrierEnv(fixture, processCount, {
  barrierFn = "mkdirSync",
  barrierPath = dirname(join(fixture.target, DSP_REL_PATH)),
} = {}) {
  const barrierDir = join(fixture.dir, "dsp-publication-barrier");
  const preloadPath = join(fixture.dir, "dsp-publication-barrier.cjs");
  mkdirSync(barrierDir, { recursive: true });
  writeFileSync(preloadPath, `
const fs = require("node:fs");
const path = require("node:path");
const { syncBuiltinESMExports } = require("node:module");
const barrierFn = process.env.DSP_BARRIER_FN;
const original = fs[barrierFn];
let observed = false;
fs[barrierFn] = function guardedAtBarrier(candidate, ...rest) {
  const result = original.call(fs, candidate, ...rest);
  if (!observed && path.resolve(String(candidate)) === path.resolve(process.env.DSP_BARRIER_PATH)) {
    observed = true;
    fs.writeFileSync(path.join(process.env.DSP_BARRIER_DIR, String(process.pid)), "ready");
    const deadline = Date.now() + 10000;
    while (fs.readdirSync(process.env.DSP_BARRIER_DIR).length < Number(process.env.DSP_BARRIER_COUNT)) {
      if (Date.now() > deadline) throw new Error("DSP publication barrier timed out");
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 10);
    }
  }
  return result;
};
syncBuiltinESMExports();
`);
  const env = {
    NODE_OPTIONS: `${process.env.NODE_OPTIONS || ""} --require=${preloadPath}`.trim(),
    DSP_BARRIER_PATH: barrierPath,
    DSP_BARRIER_DIR: barrierDir,
    DSP_BARRIER_COUNT: String(processCount),
    DSP_BARRIER_FN: barrierFn,
  };
  return env;
}

test("concurrent prepare-build publishes one complete DSP and every process binds to the winning exact bytes", () => withFixture(async (fixture) => {
  const processCount = 8;
  const env = publicationBarrierEnv(fixture, processCount);
  const results = await Promise.all(Array.from({ length: processCount }, () => runPrepareAsync(fixture, { env })));
  for (const result of results) assert.equal(result.status, 0, result.stderr);
  assert.equal(results.filter((result) => result.json.designSourcePackageMode === "emitted").length, 1);
  assert.equal(results.filter((result) => result.json.designSourcePackageMode === "reused").length, processCount - 1);

  const dspPath = join(fixture.target, DSP_REL_PATH);
  const rawBytes = readFileSync(dspPath);
  const dsp = JSON.parse(rawBytes.toString("utf8"));
  const expectedHash = `sha256:${sha256(rawBytes)}`;
  for (const result of results) {
    assert.equal(result.json.packet.design_source_package.sha256, expectedHash);
    assert.equal(result.json.packet.design_source_package.material_fingerprint, dsp.material_fingerprint);
  }
  for (const artifactPath of [
    join(fixture.target, "campaign-runtime.build.json"),
    join(fixture.target, ".campaign-runtime/build-context.json"),
    join(fixture.target, ".campaign-runtime/assembly-report.json"),
  ]) {
    const reference = readJson(artifactPath).design_source_package;
    assert.equal(reference.sha256, expectedHash);
    assert.equal(reference.material_fingerprint, dsp.material_fingerprint);
  }
  assert.deepEqual(
    readdirSync(dirname(dspPath)).filter((name) => name.includes(".tmp")),
    [],
    "exclusive publication must clean every staging name",
  );
}));

test("unsupported hard-link publication fails closed or reuses a concurrent winner without renaming", async (t) => {
  async function runWithUnsupportedLink(fixture, winnerPath = null) {
    const preloadPath = join(fixture.dir, "dsp-unsupported-link.cjs");
    writeFileSync(preloadPath, `
const fs = require("node:fs");
const path = require("node:path");
const { syncBuiltinESMExports } = require("node:module");
const originalLinkSync = fs.linkSync;
fs.linkSync = function unsupportedDspLink(source, destination) {
  if (path.resolve(String(destination)) === path.resolve(process.env.DSP_UNSUPPORTED_LINK_PATH)) {
    if (process.env.DSP_CONCURRENT_WINNER_PATH) {
      fs.writeFileSync(destination, fs.readFileSync(process.env.DSP_CONCURRENT_WINNER_PATH), { flag: "wx" });
    }
    const error = new Error("simulated filesystem without hard-link publication");
    error.code = "EOPNOTSUPP";
    throw error;
  }
  return originalLinkSync(source, destination);
};
syncBuiltinESMExports();
`);
    return runPrepareAsync(fixture, {
      env: {
        NODE_OPTIONS: `${process.env.NODE_OPTIONS || ""} --require=${preloadPath}`.trim(),
        DSP_UNSUPPORTED_LINK_PATH: join(fixture.target, DSP_REL_PATH),
        ...(winnerPath ? { DSP_CONCURRENT_WINNER_PATH: winnerPath } : {}),
      },
    });
  }

  await t.test("no winner fails closed before any artifact publication", () => withFixture(async (fixture) => {
    const dspPath = join(fixture.target, DSP_REL_PATH);
    const snapshot = snapshotArtifacts(targetArtifactPaths(fixture.target));

    const result = await runWithUnsupportedLink(fixture);
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /exclusive hard-link publication failed.*unsafe rename fallback.*concurrent winner/i);
    assertArtifactsUnchanged(snapshot);
    assert.deepEqual(
      existsSync(dirname(dspPath))
        ? readdirSync(dirname(dspPath)).filter((name) => name.includes(".tmp"))
        : [],
      [],
    );
  }));

  await t.test("a winner appearing at the failed link seam is validated and reused byte-for-byte", () => withFixture(async (fixture) => {
    const seeded = runPrepare(fixture);
    assert.equal(seeded.status, 0, seeded.stderr);
    const dspPath = join(fixture.target, DSP_REL_PATH);
    const winnerPath = join(fixture.dir, "concurrent-winner-design-source-package.json");
    const winnerBytes = readFileSync(dspPath);
    writeFileSync(winnerPath, winnerBytes);
    for (const path of targetArtifactPaths(fixture.target)) rmSync(path, { force: true });

    const result = await runWithUnsupportedLink(fixture, winnerPath);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.json.designSourcePackageMode, "reused");
    assert.ok(readFileSync(dspPath).equals(winnerBytes));
    assert.equal(result.json.packet.design_source_package.sha256, `sha256:${sha256(winnerBytes)}`);
    assert.equal(
      result.json.packet.design_source_package.material_fingerprint,
      JSON.parse(winnerBytes.toString("utf8")).material_fingerprint,
    );
  }));
});

test("prepare-build refuses stale or contradictory existing packages and leaves their bytes untouched", async (t) => {
  await t.test("stale material fingerprint", () => withFixture((fixture) => {
    const first = runPrepare(fixture);
    assert.equal(first.status, 0, first.stderr);
    const dspPath = join(fixture.target, DSP_REL_PATH);
    const packageValue = readJson(dspPath);
    packageValue.material_fingerprint = `sha256:${"0".repeat(64)}`;
    const seededBytes = Buffer.from(`${JSON.stringify(packageValue, null, 2)}\n`);
    writeFileSync(dspPath, seededBytes);

    const rerun = runPrepare(fixture);
    assert.notEqual(rerun.status, 0);
    assert.match(rerun.stderr, /material_fingerprint_stale/);
    assert.ok(readFileSync(dspPath).equals(seededBytes));
  }));

  await t.test("missing current active page", () => withFixture((fixture) => {
    const first = runPrepare(fixture);
    assert.equal(first.status, 0, first.stderr);
    const dspPath = join(fixture.target, DSP_REL_PATH);
    const packageValue = readJson(dspPath);
    packageValue.surface_identity = packageValue.surface_identity.filter((surface) =>
      surface.mappings?.campaign_spec_page_id !== "checkout");
    for (const contribution of packageValue.contributions) {
      contribution.mappings = contribution.mappings.filter((mapping) => mapping.surface_id !== "checkout");
    }
    packageValue.source_todos = packageValue.source_todos.filter((todo) => !todo.applies_to.includes("checkout"));
    refreshDerived(packageValue);
    const seededBytes = Buffer.from(`${JSON.stringify(packageValue, null, 2)}\n`);
    writeFileSync(dspPath, seededBytes);

    const rerun = runPrepare(fixture);
    assert.notEqual(rerun.status, 0);
    assert.match(rerun.stderr, /current_page_missing/);
    assert.ok(readFileSync(dspPath).equals(seededBytes));
  }));

  await t.test("forged ready state with missing coverage", () => withFixture((fixture) => {
    const first = runPrepare(fixture);
    assert.equal(first.status, 0, first.stderr);
    const dspPath = join(fixture.target, DSP_REL_PATH);
    const packageValue = readJson(dspPath);
    for (const contribution of packageValue.contributions) contribution.mappings = [];
    packageValue.source_todos = [];
    packageValue.readiness = {
      status: "ready",
      blocking_reasons: [],
      gap_count: 0,
      todo_count: 0,
      waiver_count: 0,
      generated_at: packageValue.generated_at,
    };
    packageValue.readback = generateDesignSourcePackageReadback(packageValue);
    packageValue.material_fingerprint = computeDesignSourcePackageMaterialFingerprint(packageValue);
    const seededBytes = Buffer.from(`${JSON.stringify(packageValue, null, 2)}\n`);
    writeFileSync(dspPath, seededBytes);

    const rerun = runPrepare(fixture);
    assert.notEqual(rerun.status, 0);
    assert.match(rerun.stderr, /readiness_(?:contradiction|blockers)/);
    assert.ok(readFileSync(dspPath).equals(seededBytes));
  }));
});

// F-254: a package prepare-build synthesized, unchanged since, only restates
// the design source and pages it was given. When those move, a plain rerun
// regenerates it: no --force, and no deleting the file by hand.
test("a plain prepare-build rerun regenerates its own unchanged DSP when its inputs move", async (t) => {
  const regeneratesAfter = (change, { firstFamily = "olympus" } = {}) => withFixture((fixture) => {
    const first = runPrepare(fixture, { templateFamily: firstFamily });
    assert.equal(first.status, 0, first.stderr);
    change(fixture);

    const rerun = runPrepare(fixture);
    assert.equal(rerun.status, 0, rerun.stderr);
    assert.equal(rerun.json.designSourcePackageMode, "regenerated");
    assertFreshPackageBoundEverywhere(fixture, rerun, manifestAt(fixture));
  });

  await t.test("source HTML bytes without a manifest update", () => regeneratesAfter((fixture) => {
    writeFileSync(join(fixture.source, "landing.html"), "<main><h1>Unannounced source edit</h1></main>\n");
  }));

  await t.test("referenced asset bytes", () => regeneratesAfter((fixture) => {
    writeFileSync(join(fixture.source, "assets/product.png"), "revised-fixture-product-image");
  }));

  await t.test("source bytes and updated manifest hashes", () => regeneratesAfter((fixture) => {
    const revised = "<main><h1>Revised Landing</h1><img src=\"assets/product.png\"></main>\n";
    writeFileSync(join(fixture.source, "landing.html"), revised);
    editManifest(fixture, (manifest) => {
      manifest.files.find((file) => file.path === "landing.html").sha256 = sha256(revised);
      manifest.pages.find((page) => page.page_id === "landing").source_hash = sha256(revised);
    });
  }));

  await t.test("manifest provenance", () => regeneratesAfter((fixture) => {
    editManifest(fixture, (manifest) => {
      manifest.generator = "fixture-exporter@2.0.0";
      manifest.producer_provenance.generator_version = "2.0.0";
      manifest.producer_provenance.material_fingerprint = "8".repeat(64);
    });
  }));

  await t.test("a relabelled CampaignSpec page", () => regeneratesAfter((fixture) => {
    const spec = readJson(fixture.specPath);
    spec.funnels[0].pages[0].label = "Relabelled landing";
    writeJson(fixture.specPath, spec);
  }));

  await t.test("a template family chosen after a run that recorded none", () => regeneratesAfter(() => {}, { firstFamily: "undecided" }));

  // The blocked run names its own next step, and that step works as printed.
  await t.test("screenshot proof added as the blocked run asks", () => withFixture((fixture) => {
    const proofBlockers = (result) => result.json.report.blockers.filter((blocker) => /source_screenshot proof\./.test(blocker.message));
    const first = runPrepare(fixture);
    assert.equal(first.status, 0, first.stderr);
    assert.ok(proofBlockers(first).length > 0, JSON.stringify(first.json.report.blockers));
    for (const { message } of proofBlockers(first)) {
      assert.match(message, /then rerun prepare-build\/start, which regenerates the Design Source Package/);
      assert.doesNotMatch(message, /remove|delete|--force/);
    }

    editManifest(fixture, (manifest) => {
      for (const page of manifest.pages) {
        page.screenshots = ["desktop", "mobile"].map((viewport) => ({ id: `${page.page_id}-${viewport}`, viewport, path: `shots/${page.page_id}-${viewport}.png` }));
      }
    });
    const rerun = runPrepare(fixture);
    assert.equal(rerun.status, 0, rerun.stderr);
    assert.equal(rerun.json.designSourcePackageMode, "regenerated");
    assert.deepEqual(proofBlockers(rerun), []);
  }));
});

// A manifest that is there but cannot be used is a broken input, not a moved
// one. Regenerating over it would trade the pages it declares for filename
// matches, before the theme step stops the run on the same file.
test("a plain rerun over a source manifest it cannot use changes nothing until the manifest is fixed", async (t) => {
  const waitsForTheManifest = (breakManifest) => withFixture((fixture) => {
    const first = runPrepare(fixture);
    assert.equal(first.status, 0, first.stderr);
    const good = readFileSync(manifestAt(fixture), "utf8");
    breakManifest(fixture, good);
    const snapshot = snapshotArtifacts(targetArtifactPaths(fixture.target));

    const broken = runPrepare(fixture);
    assert.notEqual(broken.status, 0);
    assert.match(broken.stderr, /could not use the source-html manifest at \S+source-html-manifest\.json/);
    assert.match(broken.stderr, /Fix the manifest, then rerun\.\s*$/);
    assertArtifactsUnchanged(snapshot);

    writeFileSync(manifestAt(fixture), good);
    editManifest(fixture, (manifest) => { manifest.wrapper_policy = "preserve_document_wrappers"; });
    const fixed = runPrepare(fixture);
    assert.equal(fixed.status, 0, fixed.stderr);
    assert.equal(fixed.json.designSourcePackageMode, "regenerated");
    assertFreshPackageBoundEverywhere(fixture, fixed, manifestAt(fixture));
  });

  await t.test("broken JSON", () => waitsForTheManifest((fixture, good) => {
    writeFileSync(manifestAt(fixture), good.replace("{", "{,"));
  }));

  await t.test("JSON that is not a source-html manifest", () => waitsForTheManifest((fixture) => {
    editManifest(fixture, (manifest) => { manifest.pages = "landing"; });
  }));
});

// The same refusal guards two choices a person made that no other check does:
// which campaign the target holds and the template family it records.
test("replacing the campaign or template family a DSP records still takes --force", async (t) => {
  const takesForce = (code, change, rerunOptions = {}) => withFixture((fixture) => {
    const first = runPrepare(fixture);
    assert.equal(first.status, 0, first.stderr);
    change(fixture);
    const snapshot = snapshotArtifacts(targetArtifactPaths(fixture.target));

    const plain = runPrepare(fixture, rerunOptions);
    assert.notEqual(plain.status, 0);
    assert.ok(plain.stderr.includes(`[design_source_package.${code}]`), plain.stderr);
    assert.match(plain.stderr, /a plain rerun does not replace the campaign, template family or built-first pages it records\. Rerun with --force/);
    assertArtifactsUnchanged(snapshot);

    const forced = runPrepare(fixture, { ...rerunOptions, extraArgs: ["--force"] });
    assert.equal(forced.status, 0, forced.stderr);
    assert.equal(forced.json.designSourcePackageMode, "regenerated");
  });

  await t.test("another Map ID on the same route", () => takesForce("current_campaign_identity", (fixture) => {
    const spec = readJson(fixture.specPath);
    spec.spec_identity.map_id = "map-dsp-other";
    writeJson(fixture.specPath, spec);
  }));

  // The package names no local spec, so the campaign the report records decides.
  const relabelAs = (identity) => (fixture) => {
    const spec = readJson(fixture.specPath);
    delete spec.map_id;
    spec.spec_identity = { ...identity, public_route_slug: spec.spec_identity.public_route_slug };
    spec.funnels[0].pages[0].label = `Landing of ${Object.values(identity)[0]}`;
    writeJson(fixture.specPath, spec);
  };
  await t.test("a local spec over a saved Map, with other pages", () => takesForce("current_page_mapping_stale", relabelAs({ local_spec_id: "campaign-b" })));

  await t.test("another local spec, with other pages", () => withFixture((fixture) => {
    relabelAs({ local_spec_id: "campaign-a" })(fixture);
    const first = runPrepare(fixture);
    assert.equal(first.status, 0, first.stderr);

    relabelAs({ local_spec_id: "campaign-b" })(fixture);
    const snapshot = snapshotArtifacts(targetArtifactPaths(fixture.target));
    const plain = runPrepare(fixture);
    assert.notEqual(plain.status, 0);
    assert.match(plain.stderr, /The Assembly Report here records another campaign than this CampaignSpec\. .*Rerun with --force/);
    assertArtifactsUnchanged(snapshot);
    assert.equal(runPrepare(fixture, { extraArgs: ["--force"] }).json?.designSourcePackageMode, "regenerated");

    // The same local campaign with other pages is still a plain rerun.
    const spec = readJson(fixture.specPath);
    spec.funnels[0].pages[0].label = "Relabelled landing of campaign-b";
    writeJson(fixture.specPath, spec);
    assert.equal(runPrepare(fixture).json?.designSourcePackageMode, "regenerated");
  }));

  await t.test("another template family", () => takesForce("current_template_material_stale", () => {}, { templateFamily: "shop-three-step" }));

  await t.test("no template family", () => takesForce("current_template_material_stale", () => {}, { templateFamily: "undecided" }));
});

// #485: a package prepare-build itself synthesized, unchanged since, is the
// producer's own stale output once its inputs move, so prepare-build
// regenerates it; an operator-supplied or hand-edited package is still
// refused, and every refusal names the file and the recovery.
function editManifest(fixture, edit) {
  const manifestPath = join(fixture.source, ".campaigns-os/source-html-manifest.json");
  const manifest = readJson(manifestPath);
  edit(manifest);
  writeJson(manifestPath, manifest);
  return manifestPath;
}

function assertFreshPackageBoundEverywhere(fixture, result, manifestPath) {
  const dspPath = join(fixture.target, DSP_REL_PATH);
  const rawBytes = readFileSync(dspPath);
  const dsp = JSON.parse(rawBytes.toString("utf8"));
  assertSchema(validateDsp, dsp, "regenerated Design Source Package");
  const html = dsp.contributions.find((contribution) => contribution.id === "html-funnel");
  assert.equal(html.provenance.manifest_sha256, `sha256:${sha256(readFileSync(manifestPath))}`);
  const report = readJson(join(fixture.target, ".campaign-runtime/assembly-report.json"));
  const context = readJson(join(fixture.target, ".campaign-runtime/build-context.json"));
  for (const ref of [result.json.packet.design_source_package, context.design_source_package, report.design_source_package]) {
    assert.equal(ref.sha256, `sha256:${sha256(rawBytes)}`);
    assert.equal(ref.material_fingerprint, dsp.material_fingerprint);
  }
  assert.equal(report.design_source_package.origin, "synthesized");
  assertSchema(validateReport, report, "Assembly Report");
  return rawBytes;
}

test("prepare-build regenerates its own stale synthesized DSP after the source manifest changes", async (t) => {
  await t.test("a manifest edit after a first run", () => withFixture((fixture) => {
    const first = runPrepare(fixture);
    assert.equal(first.status, 0, first.stderr);
    assert.equal(first.json.designSourcePackageMode, "emitted");
    const dspPath = join(fixture.target, DSP_REL_PATH);
    const firstBytes = readFileSync(dspPath);
    const reportPath = join(fixture.target, ".campaign-runtime/assembly-report.json");
    assert.equal(readJson(reportPath).design_source_package.origin, "synthesized");

    const manifestPath = editManifest(fixture, (manifest) => {
      manifest.generated_at = "2026-08-22T11:00:00.000Z";
    });

    // The plain rerun replaces the stale package and says which file it replaced.
    const plain = runPrepare(fixture);
    assert.equal(plain.status, 0, plain.stderr);
    assert.equal(plain.json.designSourcePackageMode, "regenerated");
    assert.ok(plain.stderr.includes(`regenerated the stale Design Source Package at ${dspPath}`), plain.stderr);
    const freshBytes = assertFreshPackageBoundEverywhere(fixture, plain, manifestPath);
    assert.equal(freshBytes.equals(firstBytes), false, "the rerun must emit a fresh package");

    // The regenerated package is again the producer's own: the next rerun reuses it.
    const rerun = runPrepare(fixture);
    assert.equal(rerun.status, 0, rerun.stderr);
    assert.equal(rerun.json.designSourcePackageMode, "reused");
    assert.equal(readJson(reportPath).design_source_package.origin, "synthesized");
    assert.ok(readFileSync(dspPath).equals(freshBytes));
  }));

  await t.test("an invalid path-plus-skip_reason manifest corrected after a first run", () => withFixture((fixture) => {
    const manifestPath = editManifest(fixture, (manifest) => {
      manifest.pages.find((page) => page.page_id === "checkout").skip_reason = "Template stock page.";
    });
    const first = runPrepare(fixture);
    assert.equal(first.status, 0, first.stderr);
    assert.equal(first.json.designSourcePackageMode, "emitted");

    editManifest(fixture, (manifest) => {
      delete manifest.pages.find((page) => page.page_id === "checkout").skip_reason;
    });
    const plain = runPrepare(fixture);
    assert.equal(plain.status, 0, plain.stderr);
    assert.equal(plain.json.designSourcePackageMode, "regenerated");
    assertFreshPackageBoundEverywhere(fixture, plain, manifestPath);
  }));
});

test("concurrent prepare-build --force runs regenerate the stale DSP once and the rest reuse it as synthesized", () => withFixture(async (fixture) => {
  const first = runPrepare(fixture);
  assert.equal(first.status, 0, first.stderr);
  const dspPath = join(fixture.target, DSP_REL_PATH);
  const staleBytes = readFileSync(dspPath);
  editManifest(fixture, (manifest) => {
    manifest.generated_at = "2026-08-22T11:00:00.000Z";
  });

  // Released together just before the per-target lock: the first run through
  // regenerates, and each later run judges the package against the report the
  // previous run wrote, so it reuses the fresh bytes as prepare-build's own.
  const processCount = 6;
  const env = publicationBarrierEnv(fixture, processCount);
  const results = await Promise.all(Array.from({ length: processCount }, () => runPrepareAsync(fixture, { env, extraArgs: ["--force"] })));
  for (const result of results) assert.equal(result.status, 0, result.stderr);
  assert.equal(results.filter((result) => result.json.designSourcePackageMode === "regenerated").length, 1);
  assert.equal(results.filter((result) => result.json.designSourcePackageMode === "reused").length, processCount - 1);
  for (const result of results) assert.equal(result.json.report.design_source_package.origin, "synthesized");

  assert.equal(readFileSync(dspPath).equals(staleBytes), false, "the stale package was replaced");
  assertEveryRunBoundToThePackageOnDisk(fixture, results);
  assertStillRegeneratesAfterAnotherEdit(fixture);
}));

// Deterministic interleavings for concurrent --force runs. A preloaded fs shim
// gives one run a role: it signals when it reaches a point in the DSP decision
// and then holds there until the state it waits for appears on disk, or until
// `DSP_CHOREO_WAIT_MS` passes.
//
// With the per-target lock these interleavings cannot happen: a held run is
// the lock holder, so no sibling can produce the state it waits for. The shim
// sees that (it owns the lock directory) and does not wait, and the tests then
// assert the serialized outcome. Without the lock nothing is held, the waits
// reproduce the races, and the same assertions fail. That is what these tests
// guard: removing or narrowing the lock turns them red.
function choreographyEnv(fixture, role, staleBytes, { waitMs = 3000 } = {}) {
  const signalDir = join(fixture.dir, "dsp-choreography");
  const preloadPath = join(fixture.dir, "dsp-choreography.cjs");
  mkdirSync(signalDir, { recursive: true });
  writeFileSync(preloadPath, `
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { syncBuiltinESMExports } = require("node:module");
const role = process.env.DSP_CHOREO_ROLE;
const dsp = path.resolve(process.env.DSP_CHOREO_DSP);
const report = path.resolve(process.env.DSP_CHOREO_REPORT);
const stale = process.env.DSP_CHOREO_STALE;
const waitMs = Number(process.env.DSP_CHOREO_WAIT_MS);
const readFile = fs.readFileSync, rename = fs.renameSync;
const signal = (name) => fs.writeFileSync(path.join(process.env.DSP_CHOREO_SIGNALS, name), String(process.pid));
// The lock directory prepare-build holds around the DSP decision.
const lockOwner = path.join(path.dirname(dsp), "." + path.basename(dsp) + ".lock", "owner.json");
const holdsLock = () => {
  try { return JSON.parse(readFile.call(fs, lockOwner, "utf8")).pid === process.pid; } catch { return false; }
};
const until = (ready) => {
  // A lock holder waits for nothing: no other run can act until it is done.
  if (holdsLock()) return;
  const deadline = Date.now() + waitMs;
  while (Date.now() < deadline) {
    try { if (ready()) return; } catch {}
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 10);
  }
};
const hashAt = (file) => crypto.createHash("sha256").update(readFile.call(fs, file)).digest("hex");
const dspReplaced = () => fs.existsSync(dsp) && hashAt(dsp) !== stale;
let readSeen = false;
fs.readFileSync = function choreographedRead(file, ...rest) {
  const result = readFile.call(fs, file, ...rest);
  if (role === "late-reuser" && !readSeen && path.resolve(String(file)) === dsp) {
    // Has judged the package stale against the report it read; waits for
    // another run to regenerate before going on.
    readSeen = true;
    signal("late-reuser-read");
    until(dspReplaced);
  }
  return result;
};
fs.renameSync = function choreographedRename(from, to, ...rest) {
  if (role === "late-reuser" && path.resolve(String(to)) === report) {
    // Writes its report only after the regenerating run has written its own.
    until(() => JSON.parse(readFile.call(fs, report, "utf8")).design_source_package.sha256 !== "sha256:" + stale);
  }
  if (role === "claimer" && path.resolve(String(from)) === dsp) {
    // About to claim the stale bytes: first let another run replace them,
    // then, once claimed, let a third run publish at the vacant path.
    signal("claimer-at-claim");
    until(dspReplaced);
    const result = rename.call(fs, from, to, ...rest);
    signal("claimer-claimed");
    until(() => fs.existsSync(dsp));
    return result;
  }
  return rename.call(fs, from, to, ...rest);
};
syncBuiltinESMExports();
`);
  return {
    signalDir,
    env: {
      NODE_OPTIONS: `${process.env.NODE_OPTIONS || ""} --require=${preloadPath}`.trim(),
      DSP_CHOREO_ROLE: role,
      DSP_CHOREO_DSP: join(fixture.target, DSP_REL_PATH),
      DSP_CHOREO_REPORT: join(fixture.target, ".campaign-runtime/assembly-report.json"),
      DSP_CHOREO_STALE: sha256(staleBytes),
      DSP_CHOREO_WAIT_MS: String(waitMs),
      DSP_CHOREO_SIGNALS: signalDir,
    },
  };
}

async function waitForSignal(signalDir, name, timeoutMs = 20000) {
  const deadline = Date.now() + timeoutMs;
  while (!existsSync(join(signalDir, name)) && Date.now() < deadline) {
    await new Promise((done) => setTimeout(done, 10));
  }
}

function assertEveryRunBoundToThePackageOnDisk(fixture, results) {
  const dspPath = join(fixture.target, DSP_REL_PATH);
  const onDisk = `sha256:${sha256(readFileSync(dspPath))}`;
  for (const result of results) {
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.json.packet.design_source_package.sha256, onDisk, "a run bound to a package that is no longer on disk");
    assert.equal(result.json.report.design_source_package.sha256, onDisk);
  }
  const report = readJson(join(fixture.target, ".campaign-runtime/assembly-report.json"));
  assert.equal(report.design_source_package.sha256, onDisk);
  assert.deepEqual(
    readdirSync(dirname(dspPath)).filter((name) => name.includes(".tmp") || name.includes(".stale") || name.includes(".lock")),
    [],
  );
}

function assertStillRegeneratesAfterAnotherEdit(fixture) {
  const reportPath = join(fixture.target, ".campaign-runtime/assembly-report.json");
  assert.equal(readJson(reportPath).design_source_package.origin, "synthesized",
    "a package prepare-build produced itself must stay recorded as synthesized");
  const manifestPath = editManifest(fixture, (manifest) => {
    manifest.generated_at = "2026-08-22T12:00:00.000Z";
  });
  const again = runPrepare(fixture, { extraArgs: ["--force"] });
  assert.equal(again.status, 0, again.stderr);
  assert.equal(again.json.designSourcePackageMode, "regenerated");
  assertFreshPackageBoundEverywhere(fixture, again, manifestPath);
}

test("a --force run that reuses a concurrently regenerated DSP keeps it recorded as synthesized", () => withFixture(async (fixture) => {
  const first = runPrepare(fixture);
  assert.equal(first.status, 0, first.stderr);
  const staleBytes = readFileSync(join(fixture.target, DSP_REL_PATH));
  editManifest(fixture, (manifest) => {
    manifest.generated_at = "2026-08-22T11:00:00.000Z";
  });

  // The late reuser reads the prior report and judges the package stale, then
  // another run regenerates it; the late reuser's report is written last.
  const late = choreographyEnv(fixture, "late-reuser", staleBytes);
  const lateRun = runPrepareAsync(fixture, { env: late.env, extraArgs: ["--force"] });
  await waitForSignal(late.signalDir, "late-reuser-read");
  const regenerator = runPrepareAsync(fixture, { extraArgs: ["--force"] });
  const results = await Promise.all([lateRun, regenerator]);
  assertEveryRunBoundToThePackageOnDisk(fixture, results);
  assertStillRegeneratesAfterAnotherEdit(fixture);
}));

test("a late stale-DSP claim never deletes a package another --force run already published", () => withFixture(async (fixture) => {
  const first = runPrepare(fixture);
  assert.equal(first.status, 0, first.stderr);
  const staleBytes = readFileSync(join(fixture.target, DSP_REL_PATH));
  editManifest(fixture, (manifest) => {
    manifest.generated_at = "2026-08-22T11:00:00.000Z";
  });

  // The claimer judges the bytes stale and pauses before claiming them; a
  // second run replaces them; the claimer moves the fresh package aside; a
  // third run publishes at the vacant path. Every run must still end bound to
  // the package on disk.
  const claimer = choreographyEnv(fixture, "claimer", staleBytes);
  const claimerRun = runPrepareAsync(fixture, { env: claimer.env, extraArgs: ["--force"] });
  await waitForSignal(claimer.signalDir, "claimer-at-claim");
  const replacer = runPrepareAsync(fixture, { extraArgs: ["--force"] });
  await waitForSignal(claimer.signalDir, "claimer-claimed");
  const publisher = runPrepareAsync(fixture, { extraArgs: ["--force"] });
  const results = await Promise.all([claimerRun, replacer, publisher]);
  assertEveryRunBoundToThePackageOnDisk(fixture, results);
  assertStillRegeneratesAfterAnotherEdit(fixture);
}));

test("a DSP momentarily absent while another run replaces it is not mistaken for an output alias", () => withFixture(async (fixture) => {
  const first = runPrepare(fixture);
  assert.equal(first.status, 0, first.stderr);
  // Before taking the lock, this run canonicalizes the DSP path. The first
  // realpath fails as if the locked run had just moved the stale package aside.
  const preloadPath = join(fixture.dir, "dsp-vanishing-realpath.cjs");
  writeFileSync(preloadPath, `
const fs = require("node:fs");
const path = require("node:path");
const { syncBuiltinESMExports } = require("node:module");
const originalRealpathSync = fs.realpathSync;
let vanished = false;
fs.realpathSync = function vanishOnce(candidate, ...rest) {
  if (!vanished && path.resolve(String(candidate)) === path.resolve(process.env.DSP_PATH)) {
    vanished = true;
    const error = new Error("ENOENT: no such file or directory, realpath");
    error.code = "ENOENT";
    throw error;
  }
  return originalRealpathSync.call(fs, candidate, ...rest);
};
syncBuiltinESMExports();
`);
  const result = await runPrepareAsync(fixture, {
    env: {
      NODE_OPTIONS: `${process.env.NODE_OPTIONS || ""} --require=${preloadPath}`.trim(),
      DSP_PATH: join(fixture.target, DSP_REL_PATH),
    },
  });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.json.designSourcePackageMode, "reused");
}));

// Holds the per-target prepare-build lock from the test process (a live pid
// of this release, so no waiter recovers or refuses it) and preloads a shim that signals when a run finds
// the lock taken. Whatever the test changes between that signal and release()
// happened while the run was waiting for the lock, after it started.
function holdPrepareBuildLock(fixture) {
  const dspPath = join(fixture.target, DSP_REL_PATH);
  const lockPath = join(dirname(dspPath), `.${basename(dspPath)}.lock`);
  mkdirSync(lockPath, { recursive: true });
  writeFileSync(join(lockPath, "owner.json"), `${JSON.stringify({ pid: process.pid, token: "test-held", lock_format: LOCK_FORMAT })}\n`);
  const signalPath = join(fixture.dir, "prepare-build-lock-wait.signal");
  const preloadPath = join(fixture.dir, "prepare-build-lock-wait.cjs");
  writeFileSync(preloadPath, `
const fs = require("node:fs");
const path = require("node:path");
const { syncBuiltinESMExports } = require("node:module");
const originalMkdirSync = fs.mkdirSync;
// Each acquisition attempt stages its owner in <lock>.staging-<token> before
// publishing it at the lock path. A second staging means the first attempt
// found the lock taken: the run is waiting.
const stagingPrefix = path.resolve(process.env.PB_LOCK_PATH) + ".staging-";
let attempts = 0;
fs.mkdirSync = function signalLockWait(candidate, ...rest) {
  if (path.resolve(String(candidate)).startsWith(stagingPrefix) && ++attempts === 2) {
    fs.writeFileSync(process.env.PB_LOCK_WAIT_SIGNAL, String(process.pid));
  }
  return originalMkdirSync.call(fs, candidate, ...rest);
};
syncBuiltinESMExports();
`);
  return {
    env: {
      NODE_OPTIONS: `${process.env.NODE_OPTIONS || ""} --require=${preloadPath}`.trim(),
      PB_LOCK_PATH: lockPath,
      PB_LOCK_WAIT_SIGNAL: signalPath,
    },
    waiting: async (timeoutMs = 20000) => {
      const deadline = Date.now() + timeoutMs;
      while (!existsSync(signalPath)) {
        if (Date.now() > deadline) throw new Error("prepare-build never reached the held lock");
        await new Promise((done) => setTimeout(done, 10));
      }
    },
    release: () => rmSync(lockPath, { recursive: true, force: true }),
  };
}

// Records completed work on a report stage the way a stage producer commits it.
function recordStageEvidence(reportPath) {
  const report = readJson(reportPath);
  report.stages.assembly.status = "completed";
  report.stages.assembly.outputs = ["_site/checkout/index.html"];
  report.stages.assembly.commands = ["page-kit build"];
  report.stages.assembly.evidence = ["page-kit build log: 4 pages built"];
  writeJson(reportPath, report);
  return readFileSync(reportPath);
}

test("a run that waited for the lock publishes the inputs it read under the lock, not the ones it saw first", () => withFixture(async (fixture) => {
  const first = runPrepare(fixture);
  assert.equal(first.status, 0, first.stderr);
  const staleBytes = readFileSync(join(fixture.target, DSP_REL_PATH));
  const revisedLanding = "<main><h1>Landing v2</h1><img src=\"assets/product.png\"></main>\n";
  writeFileSync(join(fixture.source, "landing-v2.html"), revisedLanding);

  // The run starts with the manifest mapping landing to landing.html, then
  // waits on the lock while the mapping moves to landing-v2.html (both files
  // stay on disk).
  const lock = holdPrepareBuildLock(fixture);
  const run = runPrepareAsync(fixture, { env: lock.env, extraArgs: ["--force"] });
  let result;
  let manifestPath;
  try {
    await lock.waiting();
    manifestPath = editManifest(fixture, (manifest) => {
      manifest.files = manifest.files.map((file) => file.path === "landing.html"
        ? { ...file, path: "landing-v2.html", sha256: sha256(revisedLanding) }
        : file);
      const landing = manifest.pages.find((page) => page.page_id === "landing");
      landing.path = "landing-v2.html";
      landing.source_hash = sha256(revisedLanding);
    });
  } finally {
    lock.release();
    result = await run;
  }
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.json.designSourcePackageMode, "regenerated");
  assert.equal(
    result.json.packet.source_html.pages.find((page) => page.page_id === "landing").path,
    "landing-v2.html",
    "the packet must carry the mapping read under the lock",
  );
  const freshBytes = assertFreshPackageBoundEverywhere(fixture, result, manifestPath);
  assert.equal(freshBytes.equals(staleBytes), false);
  const html = JSON.parse(freshBytes.toString("utf8")).contributions.find((contribution) => contribution.id === "html-funnel");
  assert.ok(JSON.stringify(html).includes("landing-v2.html"), "the package must be built from the new mapping");

  // Self-consistent: the package validates against the inputs on disk, so a
  // plain rerun reuses it instead of calling it stale.
  const rerun = runPrepare(fixture);
  assert.equal(rerun.status, 0, rerun.stderr);
  assert.equal(rerun.json.designSourcePackageMode, "reused");
  assert.ok(readFileSync(join(fixture.target, DSP_REL_PATH)).equals(freshBytes));
}));

test("stage evidence committed while a run waits for the lock still stops it without --force", () => withFixture(async (fixture) => {
  const first = runPrepare(fixture);
  assert.equal(first.status, 0, first.stderr);
  const reportPath = join(fixture.target, ".campaign-runtime/assembly-report.json");

  const lock = holdPrepareBuildLock(fixture);
  const run = runPrepareAsync(fixture, { env: lock.env });
  let result;
  let evidenceBytes;
  try {
    await lock.waiting();
    evidenceBytes = recordStageEvidence(reportPath);
  } finally {
    lock.release();
    result = await run;
  }
  assert.notEqual(result.status, 0, "a run must not reset stage evidence recorded before it held the lock");
  assert.match(result.stderr, /already carries stage evidence \(assembly\)/);
  assert.ok(readFileSync(reportPath).equals(evidenceBytes), "the report keeps its stage evidence");
}));

test("stage evidence committed while a run holds the lock is caught before the report is replaced", async (t) => {
  // Stage producers do not take the prepare-build lock. This shim commits
  // evidence the moment the run writes its theme report: after the theme
  // artifacts are replaced but before the JSON outputs are published. That is
  // the one window the re-checks cannot close (the theme files are already
  // written); closing it needs stage writers to take the lock (#501).
  function evidenceMidRunEnv(fixture) {
    const preloadPath = join(fixture.dir, "stage-evidence-mid-run.cjs");
    writeFileSync(preloadPath, `
const fs = require("node:fs");
const path = require("node:path");
const { syncBuiltinESMExports } = require("node:module");
const originalRenameSync = fs.renameSync;
let committed = false;
fs.renameSync = function commitEvidenceMidRun(from, to, ...rest) {
  const result = originalRenameSync.call(fs, from, to, ...rest);
  if (!committed && path.resolve(String(to)) === path.resolve(process.env.PB_THEME_REPORT)) {
    committed = true;
    const report = JSON.parse(fs.readFileSync(process.env.PB_REPORT, "utf8"));
    report.stages.assembly.status = "completed";
    report.stages.assembly.outputs = ["_site/checkout/index.html"];
    fs.writeFileSync(process.env.PB_REPORT, JSON.stringify(report, null, 2) + "\\n");
  }
  return result;
};
syncBuiltinESMExports();
`);
    return {
      NODE_OPTIONS: `${process.env.NODE_OPTIONS || ""} --require=${preloadPath}`.trim(),
      PB_THEME_REPORT: join(fixture.target, ".campaign-runtime/theme/theme-report.json"),
      PB_REPORT: join(fixture.target, ".campaign-runtime/assembly-report.json"),
    };
  }

  await t.test("without --force the run refuses and publishes no JSON output", () => withFixture(async (fixture) => {
    const first = runPrepare(fixture);
    assert.equal(first.status, 0, first.stderr);
    const reportPath = join(fixture.target, ".campaign-runtime/assembly-report.json");
    const packetPath = join(fixture.target, "campaign-runtime.build.json");
    const packetBytes = readFileSync(packetPath);

    const result = await runPrepareAsync(fixture, { env: evidenceMidRunEnv(fixture) });
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /gained stage evidence while prepare-build was running \(assembly\)/);
    const report = readJson(reportPath);
    assert.equal(report.stages.assembly.status, "completed", "the report keeps its stage evidence");
    assert.ok(readFileSync(packetPath).equals(packetBytes), "no JSON output is published after the refusal");
    assert.deepEqual(readdirSync(dirname(reportPath)).filter((name) => name.includes(".tmp")), []);
  }));

  await t.test("evidence that lands before the theme write refuses the run with nothing written", () => withFixture(async (fixture) => {
    const first = runPrepare(fixture);
    assert.equal(first.status, 0, first.stderr);
    const reportPath = join(fixture.target, ".campaign-runtime/assembly-report.json");
    const packetPath = join(fixture.target, "campaign-runtime.build.json");
    const themeReportPath = join(fixture.target, ".campaign-runtime/theme/theme-report.json");
    const packetBytes = readFileSync(packetPath);
    const themeBytes = readFileSync(themeReportPath);
    // Commits evidence when the run reads its Design Source Package: after
    // the first guard, before any theme or JSON output is written.
    const preloadPath = join(fixture.dir, "stage-evidence-before-theme.cjs");
    writeFileSync(preloadPath, `
const fs = require("node:fs");
const path = require("node:path");
const { syncBuiltinESMExports } = require("node:module");
const originalReadFileSync = fs.readFileSync;
let committed = false;
fs.readFileSync = function commitEvidenceBeforeTheme(file, ...rest) {
  const result = originalReadFileSync.call(fs, file, ...rest);
  if (!committed && path.resolve(String(file)) === path.resolve(process.env.PB_DSP)) {
    committed = true;
    const report = JSON.parse(originalReadFileSync.call(fs, process.env.PB_REPORT, "utf8"));
    report.stages.assembly.status = "completed";
    report.stages.assembly.outputs = ["_site/checkout/index.html"];
    fs.writeFileSync(process.env.PB_REPORT, JSON.stringify(report, null, 2) + "\\n");
  }
  return result;
};
syncBuiltinESMExports();
`);
    const result = await runPrepareAsync(fixture, {
      env: {
        NODE_OPTIONS: `${process.env.NODE_OPTIONS || ""} --require=${preloadPath}`.trim(),
        PB_DSP: join(fixture.target, DSP_REL_PATH),
        PB_REPORT: reportPath,
      },
    });
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /gained stage evidence while prepare-build was running \(assembly\)/);
    assert.equal(readJson(reportPath).stages.assembly.status, "completed", "the report keeps its stage evidence");
    assert.ok(readFileSync(themeReportPath).equals(themeBytes), "the theme report is not rewritten");
    assert.ok(readFileSync(packetPath).equals(packetBytes), "no JSON output is published");
  }));

  await t.test("with --force the run overwrites and names the stage it clears", () => withFixture(async (fixture) => {
    const first = runPrepare(fixture);
    assert.equal(first.status, 0, first.stderr);
    const result = await runPrepareAsync(fixture, { env: evidenceMidRunEnv(fixture), extraArgs: ["--force"] });
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stderr, /clearing stage evidence for: assembly/);
    const report = readJson(join(fixture.target, ".campaign-runtime/assembly-report.json"));
    assert.equal(report.stages.assembly.status, "pending");
  }));
});

test("a --force regeneration whose publication fails puts the stale DSP back instead of deleting it", () => withFixture(async (fixture) => {
  const first = runPrepare(fixture);
  assert.equal(first.status, 0, first.stderr);
  const dspPath = join(fixture.target, DSP_REL_PATH);
  const staleBytes = readFileSync(dspPath);
  editManifest(fixture, (manifest) => {
    manifest.generated_at = "2026-08-22T11:00:00.000Z";
  });

  // Only publication of the staged replacement fails; putting the claimed
  // bytes back is an ordinary link and still works.
  const preloadPath = join(fixture.dir, "dsp-staged-link-fails.cjs");
  writeFileSync(preloadPath, `
const fs = require("node:fs");
const path = require("node:path");
const { syncBuiltinESMExports } = require("node:module");
const originalLinkSync = fs.linkSync;
fs.linkSync = function failStagedPublication(source, destination) {
  if (path.resolve(String(destination)) === path.resolve(process.env.DSP_PATH) && String(source).endsWith(".tmp")) {
    const error = new Error("simulated publication failure");
    error.code = "EIO";
    throw error;
  }
  return originalLinkSync(source, destination);
};
syncBuiltinESMExports();
`);
  const result = await runPrepareAsync(fixture, {
    extraArgs: ["--force"],
    env: { NODE_OPTIONS: `${process.env.NODE_OPTIONS || ""} --require=${preloadPath}`.trim(), DSP_PATH: dspPath },
  });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /simulated publication failure/);
  assert.ok(readFileSync(dspPath).equals(staleBytes), "the stale package is back in place, byte for byte");
  assert.deepEqual(
    readdirSync(dirname(dspPath)).filter((name) => name.includes(".tmp") || name.includes(".stale")),
    [],
  );
}));

test("a --force regeneration that loses to a concurrent stale package keeps its claimed bytes and names them", () => withFixture(async (fixture) => {
  const first = runPrepare(fixture);
  assert.equal(first.status, 0, first.stderr);
  const dspPath = join(fixture.target, DSP_REL_PATH);
  const staleBytes = readFileSync(dspPath);
  editManifest(fixture, (manifest) => {
    manifest.generated_at = "2026-08-22T11:00:00.000Z";
  });
  // Another publisher lands a package this run cannot accept (stale against
  // its inputs) in the instant between the claim and this run's link.
  const winnerBytes = Buffer.concat([staleBytes, Buffer.from("\n")]);
  const winnerPath = join(fixture.dir, "concurrent-stale-winner.json");
  writeFileSync(winnerPath, winnerBytes);
  const preloadPath = join(fixture.dir, "dsp-concurrent-stale-winner.cjs");
  writeFileSync(preloadPath, `
const fs = require("node:fs");
const path = require("node:path");
const { syncBuiltinESMExports } = require("node:module");
const originalLinkSync = fs.linkSync;
fs.linkSync = function concurrentStaleWinner(source, destination) {
  if (path.resolve(String(destination)) === path.resolve(process.env.DSP_PATH) && String(source).endsWith(".tmp")) {
    fs.writeFileSync(destination, fs.readFileSync(process.env.DSP_WINNER_PATH), { flag: "wx" });
    const error = new Error("EEXIST: file already exists");
    error.code = "EEXIST";
    throw error;
  }
  return originalLinkSync(source, destination);
};
syncBuiltinESMExports();
`);
  const result = await runPrepareAsync(fixture, {
    extraArgs: ["--force"],
    env: {
      NODE_OPTIONS: `${process.env.NODE_OPTIONS || ""} --require=${preloadPath}`.trim(),
      DSP_PATH: dspPath,
      DSP_WINNER_PATH: winnerPath,
    },
  });
  assert.notEqual(result.status, 0);
  assert.ok(readFileSync(dspPath).equals(winnerBytes), "the other publisher's package is left alone");
  const kept = readdirSync(dirname(dspPath)).filter((name) => name.endsWith(".stale"));
  assert.equal(kept.length, 1, "the claimed stale bytes are kept, not deleted");
  assert.ok(readFileSync(join(dirname(dspPath), kept[0])).equals(staleBytes));
  assert.ok(result.stderr.includes(join(dirname(dspPath), kept[0])), "the error names where they are kept");
}));

// #501 item 1: the package goes out before the Assembly Report that records
// it as prepare-build's own. A run that fails or dies between the two must
// not leave that package unprovable: the retry still records it as
// "synthesized", and a later --force after a manifest edit regenerates it
// instead of refusing it.
function reportPublicationFailureEnv(fixture, how) {
  const preloadPath = join(fixture.dir, `report-publication-${how}.cjs`);
  writeFileSync(preloadPath, `
const fs = require("node:fs");
const path = require("node:path");
const { syncBuiltinESMExports } = require("node:module");
const originalRenameSync = fs.renameSync;
fs.renameSync = function failReportPublication(from, to, ...rest) {
  if (path.resolve(String(to)) === path.resolve(process.env.PB_REPORT) && String(from).endsWith(".tmp")) {
    if (process.env.PB_REPORT_FAILURE === "kill") process.kill(process.pid, "SIGKILL");
    const error = new Error("simulated report publication failure");
    error.code = "EIO";
    throw error;
  }
  return originalRenameSync.call(fs, from, to, ...rest);
};
syncBuiltinESMExports();
`);
  return {
    NODE_OPTIONS: `${process.env.NODE_OPTIONS || ""} --require=${preloadPath}`.trim(),
    PB_REPORT: join(fixture.target, ".campaign-runtime/assembly-report.json"),
    PB_REPORT_FAILURE: how,
  };
}

test("a package published before a failed or interrupted report publication stays recorded as synthesized", async (t) => {
  for (const how of ["throw", "kill"]) {
    await t.test(`--force regeneration, report publication ${how === "kill" ? "killed" : "fails"}`, () => withFixture(async (fixture) => {
      const first = runPrepare(fixture);
      assert.equal(first.status, 0, first.stderr);
      const dspPath = join(fixture.target, DSP_REL_PATH);
      const reportPath = join(fixture.target, ".campaign-runtime/assembly-report.json");
      const staleBytes = readFileSync(dspPath);
      const priorReport = readFileSync(reportPath);
      editManifest(fixture, (manifest) => { manifest.generated_at = "2026-08-22T11:00:00.000Z"; });

      const failed = await runPrepareAsync(fixture, { extraArgs: ["--force"], env: reportPublicationFailureEnv(fixture, how) });
      assert.notEqual(failed.status, 0);
      if (how === "throw") assert.match(failed.stderr, /simulated report publication failure/);
      const regeneratedBytes = readFileSync(dspPath);
      assert.equal(regeneratedBytes.equals(staleBytes), false, "the regenerated package was published");
      assert.ok(readFileSync(reportPath).equals(priorReport), "the report still records the retired package");

      const retry = runPrepare(fixture);
      assert.equal(retry.status, 0, retry.stderr);
      assert.equal(retry.json.designSourcePackageMode, "reused");
      assert.ok(readFileSync(dspPath).equals(regeneratedBytes));
      assert.equal(readJson(reportPath).design_source_package.origin, "synthesized",
        "the package this producer regenerated must not be recorded as adopted");
      assertStillRegeneratesAfterAnotherEdit(fixture);
      assert.deepEqual(readdirSync(dirname(dspPath)).filter((name) => name.includes("pending")), [],
        "the pending provenance record is cleared once a report records the package");
    }));
  }

  await t.test("first emit, report publication fails", () => withFixture(async (fixture) => {
    const failed = await runPrepareAsync(fixture, { env: reportPublicationFailureEnv(fixture, "throw") });
    assert.notEqual(failed.status, 0);
    assert.match(failed.stderr, /simulated report publication failure/);
    const dspPath = join(fixture.target, DSP_REL_PATH);
    assert.ok(existsSync(dspPath), "the package was published before the report failed");
    assert.equal(existsSync(join(fixture.target, ".campaign-runtime/assembly-report.json")), false);

    const retry = runPrepare(fixture);
    assert.equal(retry.status, 0, retry.stderr);
    assert.equal(retry.json.designSourcePackageMode, "reused");
    assertStillRegeneratesAfterAnotherEdit(fixture);
  }));

  await t.test("a pending record never vouches for bytes changed after the failure", () => withFixture(async (fixture) => {
    const failed = await runPrepareAsync(fixture, { env: reportPublicationFailureEnv(fixture, "throw") });
    assert.notEqual(failed.status, 0);
    const dspPath = join(fixture.target, DSP_REL_PATH);
    // Same material, different bytes: a valid package the producer did not write.
    writeFileSync(dspPath, `${JSON.stringify(reverseKeys(readJson(dspPath)), null, 4)}\n`);
    const retry = runPrepare(fixture);
    assert.equal(retry.status, 0, retry.stderr);
    assert.equal(readJson(join(fixture.target, ".campaign-runtime/assembly-report.json")).design_source_package.origin, "adopted");
  }));
});

// A package whose only proof of origin is the pending record keeps that proof
// through a --force regeneration that fails or dies before it publishes.
function pendingRecordEnv(fixture, how) {
  const preloadPath = join(fixture.dir, `pending-record-${how}.cjs`);
  writeFileSync(preloadPath, `
const fs = require("node:fs");
const path = require("node:path");
const { syncBuiltinESMExports } = require("node:module");
const originalRenameSync = fs.renameSync, originalLinkSync = fs.linkSync;
const dsp = path.resolve(process.env.PB_DSP);
const pending = path.join(path.dirname(dsp), "." + path.basename(dsp) + ".pending-provenance.json");
fs.renameSync = function killAfterPendingRecord(from, to, ...rest) {
  const result = originalRenameSync.call(fs, from, to, ...rest);
  if (process.env.PB_HOW === "kill-after-pending" && path.resolve(String(to)) === pending) process.kill(process.pid, "SIGKILL");
  return result;
};
fs.linkSync = function failStagedPublication(source, destination) {
  if (process.env.PB_HOW === "fail-publication" && path.resolve(String(destination)) === dsp && String(source).endsWith(".tmp")) {
    const error = new Error("simulated publication failure");
    error.code = "EIO";
    throw error;
  }
  return originalLinkSync.call(fs, source, destination);
};
syncBuiltinESMExports();
`);
  return {
    NODE_OPTIONS: `${process.env.NODE_OPTIONS || ""} --require=${preloadPath}`.trim(),
    PB_DSP: join(fixture.target, DSP_REL_PATH),
    PB_HOW: how,
  };
}

test("a --force regeneration that fails or dies keeps the pending proof for the package it leaves in place", async (t) => {
  for (const how of ["fail-publication", "kill-after-pending"]) {
    await t.test(how, () => withFixture(async (fixture) => {
      const failed = await runPrepareAsync(fixture, { env: reportPublicationFailureEnv(fixture, "throw") });
      assert.notEqual(failed.status, 0);
      const dspPath = join(fixture.target, DSP_REL_PATH);
      const emittedBytes = readFileSync(dspPath);
      editManifest(fixture, (manifest) => { manifest.generated_at = "2026-08-22T11:00:00.000Z"; });

      const interrupted = await runPrepareAsync(fixture, { extraArgs: ["--force"], env: pendingRecordEnv(fixture, how) });
      assert.notEqual(interrupted.status, 0);
      assert.ok(readFileSync(dspPath).equals(emittedBytes), "the package prepare-build emitted is still in place");

      const forced = runPrepare(fixture, { extraArgs: ["--force"] });
      assert.equal(forced.status, 0, forced.stderr);
      assert.equal(forced.json.designSourcePackageMode, "regenerated");
      assert.equal(readJson(join(fixture.target, ".campaign-runtime/assembly-report.json")).design_source_package.origin, "synthesized");
    }));
  }
});

// The pending record names bytes a run intends to publish. When the run loses
// publication to identical bytes some other writer put there first, it adopts
// them, and the record must not later vouch for them as the producer's own.
test("a pending record does not vouch for a package the run adopted instead of publishing", () => withFixture(async (fixture) => {
  const preloadPath = join(fixture.dir, "identical-winner.cjs");
  writeFileSync(preloadPath, `
const fs = require("node:fs");
const path = require("node:path");
const { syncBuiltinESMExports } = require("node:module");
const originalLinkSync = fs.linkSync, originalRenameSync = fs.renameSync;
const dsp = path.resolve(process.env.PB_DSP);
fs.linkSync = function identicalWinner(source, destination) {
  if (path.resolve(String(destination)) === dsp && String(source).endsWith(".tmp")) {
    // Another writer puts the same bytes at the path first.
    fs.writeFileSync(dsp, fs.readFileSync(source));
  }
  return originalLinkSync.call(fs, source, destination);
};
fs.renameSync = function failReportPublication(from, to, ...rest) {
  if (path.resolve(String(to)) === path.resolve(process.env.PB_REPORT) && String(from).endsWith(".tmp")) {
    const error = new Error("simulated report publication failure");
    error.code = "EIO";
    throw error;
  }
  return originalRenameSync.call(fs, from, to, ...rest);
};
syncBuiltinESMExports();
`);
  const lost = await runPrepareAsync(fixture, {
    env: {
      NODE_OPTIONS: `${process.env.NODE_OPTIONS || ""} --require=${preloadPath}`.trim(),
      PB_DSP: join(fixture.target, DSP_REL_PATH),
      PB_REPORT: join(fixture.target, ".campaign-runtime/assembly-report.json"),
    },
  });
  assert.notEqual(lost.status, 0);
  assert.match(lost.stderr, /simulated report publication failure/);

  const retry = runPrepare(fixture);
  assert.equal(retry.status, 0, retry.stderr);
  assert.equal(readJson(join(fixture.target, ".campaign-runtime/assembly-report.json")).design_source_package.origin, "adopted",
    "bytes another writer published are adopted, not claimed through the run's pending record");
}));

function pendingRecordPath(fixture) {
  const dspPath = join(fixture.target, DSP_REL_PATH);
  return join(dirname(dspPath), `.${basename(dspPath)}.pending-provenance.json`);
}

// A malformed pending record is no proof at all: any entry that is not a
// sha256 digest discards the whole record rather than trusting the rest.
test("a malformed pending record vouches for nothing", async (t) => {
  for (const [label, content] of [
    ["a non-digest entry beside a valid one", (hash) => JSON.stringify({ origin: "synthesized", sha256: [null, hash] })],
    ["a torn write", (hash) => JSON.stringify({ origin: "synthesized", sha256: [hash] }).slice(0, 40)],
    ["a bare string", (hash) => JSON.stringify({ origin: "synthesized", sha256: hash })],
  ]) {
    await t.test(label, () => withFixture(async (fixture) => {
      const failed = await runPrepareAsync(fixture, { env: reportPublicationFailureEnv(fixture, "throw") });
      assert.notEqual(failed.status, 0);
      const hash = `sha256:${sha256(readFileSync(join(fixture.target, DSP_REL_PATH)))}`;
      writeFileSync(pendingRecordPath(fixture), content(hash));
      const retry = runPrepare(fixture);
      assert.equal(retry.status, 0, retry.stderr);
      assert.equal(readJson(join(fixture.target, ".campaign-runtime/assembly-report.json")).design_source_package.origin, "adopted");
    }));
  }
});

// Before the report goes out, the pending record is narrowed to the package
// the report records, so a candidate that was never published cannot outlive
// the report (a kill between report publication and record removal).
test("the pending record is narrowed to the recorded package before the report is published", () => withFixture(async (fixture) => {
  const first = runPrepare(fixture);
  assert.equal(first.status, 0, first.stderr);
  const dspPath = join(fixture.target, DSP_REL_PATH);
  const keptHash = `sha256:${sha256(readFileSync(dspPath))}`;
  const manifestPath = join(fixture.source, ".campaigns-os/source-html-manifest.json");
  const originalManifest = readFileSync(manifestPath);
  editManifest(fixture, (manifest) => { manifest.generated_at = "2026-08-22T11:00:00.000Z"; });
  const failed = await runPrepareAsync(fixture, { extraArgs: ["--force"], env: pendingRecordEnv(fixture, "fail-publication") });
  assert.notEqual(failed.status, 0);
  assert.equal(readJson(pendingRecordPath(fixture)).sha256.length, 2, "the failed regeneration left its candidate and the kept package");

  // Inputs restored: the retry reuses the kept package and is killed right
  // after its report is published, before the record is removed.
  writeFileSync(manifestPath, originalManifest);
  const killed = await runPrepareAsync(fixture, { env: reportPublishedThenKilledEnv(fixture) });
  assert.notEqual(killed.status, 0);
  assert.equal(readJson(join(fixture.target, ".campaign-runtime/assembly-report.json")).design_source_package.sha256, keptHash);
  assert.deepEqual(readJson(pendingRecordPath(fixture)).sha256, [keptHash],
    "only the recorded package may survive in the pending record");
}));

function reportPublishedThenKilledEnv(fixture) {
  const preloadPath = join(fixture.dir, "report-published-then-killed.cjs");
  writeFileSync(preloadPath, `
const fs = require("node:fs");
const path = require("node:path");
const { syncBuiltinESMExports } = require("node:module");
const originalRenameSync = fs.renameSync;
fs.renameSync = function killAfterReport(from, to, ...rest) {
  const result = originalRenameSync.call(fs, from, to, ...rest);
  if (path.resolve(String(to)) === path.resolve(process.env.PB_REPORT)) process.kill(process.pid, "SIGKILL");
  return result;
};
syncBuiltinESMExports();
`);
  return {
    NODE_OPTIONS: `${process.env.NODE_OPTIONS || ""} --require=${preloadPath}`.trim(),
    PB_REPORT: join(fixture.target, ".campaign-runtime/assembly-report.json"),
  };
}

// #501 item 6: the manifest hash recorded in the Design Source Package is the
// hash of the bytes source intake parsed, even when the file is rewritten
// between the parse and the hash.
test("the recorded manifest hash is the hash of the exact bytes that were parsed", () => withFixture(async (fixture) => {
  const manifestPath = join(fixture.source, ".campaigns-os/source-html-manifest.json");
  const parsedBytes = readFileSync(manifestPath);
  const edited = readJson(manifestPath);
  edited.generated_at = "2026-08-22T13:00:00.000Z";
  const editedBytes = `${JSON.stringify(edited, null, 2)}\n`;
  const preloadPath = join(fixture.dir, "manifest-edit-after-parse.cjs");
  writeFileSync(preloadPath, `
const fs = require("node:fs");
const path = require("node:path");
const { syncBuiltinESMExports } = require("node:module");
const originalReadFileSync = fs.readFileSync;
let edited = false;
fs.readFileSync = function editManifestAfterRead(file, ...rest) {
  const result = originalReadFileSync.call(fs, file, ...rest);
  if (!edited && path.resolve(String(file)) === path.resolve(process.env.PB_MANIFEST)) {
    edited = true;
    fs.writeFileSync(process.env.PB_MANIFEST, process.env.PB_MANIFEST_EDIT);
  }
  return result;
};
syncBuiltinESMExports();
`);
  const result = await runPrepareAsync(fixture, {
    env: {
      NODE_OPTIONS: `${process.env.NODE_OPTIONS || ""} --require=${preloadPath}`.trim(),
      PB_MANIFEST: manifestPath,
      PB_MANIFEST_EDIT: editedBytes,
    },
  });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(readFileSync(manifestPath, "utf8"), editedBytes, "the manifest was rewritten mid-run");
  assert.equal(result.json.context.source.manifest.generated_at, "2026-08-22T10:00:00.000Z", "intake parsed the original bytes");
  const dsp = readJson(join(fixture.target, DSP_REL_PATH));
  const html = dsp.contributions.find((contribution) => contribution.id === "html-funnel");
  assert.equal(html.provenance.manifest_sha256, `sha256:${sha256(parsedBytes)}`,
    "the recorded hash must describe the bytes that were parsed, not the file as it was later");
}));

// #501 item 7: with --map-id the Map fetch and the write of the shared
// fetched-spec cache happen under the per-target lock. Run A holds the lock
// and has parsed revision 1 when run B starts against an edited Map
// (revision 2). B must not overwrite the cache A is recording until A is
// done, so A records the hash of the revision it parsed.
test("a --map-id run records the Map revision it parsed while another run waits to fetch the next one", () => withFixture(async (fixture) => {
  const revision1 = readJson(fixture.specPath);
  const revision2 = cloneForRevision(revision1);
  revision2.funnels[0].pages[0].label = "Landing revision 2";
  let served = revision1;
  let requests = 0;
  const server = createServer((_request, response) => {
    requests += 1;
    response.writeHead(200, { "content-type": "application/json" });
    response.end(JSON.stringify({ ok: true, data: served }));
  });
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  try {
    const proxyBase = `http://127.0.0.1:${server.address().port}`;
    const mapId = revision1.spec_identity.map_id;
    const cachePath = join(fixture.target, ".campaign-runtime/fetched-specs", `${mapId}.json`);
    const lockPath = join(dirname(join(fixture.target, DSP_REL_PATH)), `.${basename(DSP_REL_PATH)}.lock`);
    const signalDir = join(fixture.dir, "map-fetch-signals");
    mkdirSync(signalDir, { recursive: true });
    // Role "reader": after parsing the cached spec, hold until the other run
    // is waiting for the lock. Role "waiter": signal when the lock is taken.
    const preloadPath = join(fixture.dir, "map-fetch-choreography.cjs");
    writeFileSync(preloadPath, `
const fs = require("node:fs");
const path = require("node:path");
const { syncBuiltinESMExports } = require("node:module");
const role = process.env.MAP_ROLE;
const cache = path.resolve(process.env.MAP_CACHE);
const waiting = path.join(process.env.MAP_SIGNALS, "waiter-at-lock");
const originalReadFileSync = fs.readFileSync, originalMkdirSync = fs.mkdirSync;
let held = false;
fs.readFileSync = function holdAfterSpecRead(file, ...rest) {
  const result = originalReadFileSync.call(fs, file, ...rest);
  if (role === "reader" && !held && path.resolve(String(file)) === cache) {
    held = true;
    fs.writeFileSync(path.join(process.env.MAP_SIGNALS, "reader-read"), String(process.pid));
    const deadline = Date.now() + 20000;
    while (!fs.existsSync(waiting) && Date.now() < deadline) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 10);
  }
  return result;
};
fs.mkdirSync = function signalLockWait(candidate, ...rest) {
  try {
    return originalMkdirSync.call(fs, candidate, ...rest);
  } catch (error) {
    if (role === "waiter" && error?.code === "EEXIST" && path.resolve(String(candidate)) === path.resolve(process.env.MAP_LOCK)) {
      fs.writeFileSync(waiting, String(process.pid));
    }
    throw error;
  }
};
syncBuiltinESMExports();
`);
    const run = (role) => new Promise((done) => {
      const child = spawn(process.execPath, [
        CLI, "prepare-build",
        "--map-id", mapId,
        "--proxy-base", proxyBase,
        "--source", fixture.source,
        "--target", fixture.target,
        "--template-family", "olympus",
        "--no-run-session",
        "--force",
        "--json",
      ], {
        cwd: fixture.dir,
        stdio: ["ignore", "pipe", "pipe"],
        env: {
          ...process.env,
          CAMPAIGNS_OS_TELEMETRY: "off",
          NODE_OPTIONS: `${process.env.NODE_OPTIONS || ""} --require=${preloadPath}`.trim(),
          MAP_ROLE: role,
          MAP_CACHE: cachePath,
          MAP_LOCK: lockPath,
          MAP_SIGNALS: signalDir,
        },
      });
      let stdout = "";
      let stderr = "";
      child.stdout.setEncoding("utf8");
      child.stderr.setEncoding("utf8");
      child.stdout.on("data", (chunk) => { stdout += chunk; });
      child.stderr.on("data", (chunk) => { stderr += chunk; });
      child.on("close", (status) => done({ status, stderr, json: status === 0 ? JSON.parse(stdout) : null }));
    });

    const reader = run("reader");
    const deadline = Date.now() + 20000;
    while (!existsSync(join(signalDir, "reader-read"))) {
      if (Date.now() > deadline) throw new Error("the reader never parsed the cached spec");
      await new Promise((done) => setTimeout(done, 10));
    }
    served = revision2;
    const waiter = run("waiter");
    const [a, b] = await Promise.all([reader, waiter]);
    assert.equal(a.status, 0, a.stderr);
    assert.equal(b.status, 0, b.stderr);
    assert.equal(requests, 2);

    const revisionBytes = (spec) => `${JSON.stringify(spec, null, 2)}\n`;
    assert.equal(a.json.context.spec.active_pages[0].label, "Landing", "run A parsed revision 1");
    assert.equal(a.json.context.spec.hash, sha256(revisionBytes(revision1)),
      "run A must record the hash of the revision it parsed, not the one run B fetched meanwhile");
    assert.equal(a.json.report.identity.spec_hash, a.json.context.spec.hash);
    assert.equal(b.json.context.spec.active_pages[0].label, "Landing revision 2");
    assert.equal(b.json.context.spec.hash, sha256(revisionBytes(revision2)));
    assert.equal(sha256(readFileSync(cachePath)), b.json.context.spec.hash, "the cache holds what the last run recorded");
  } finally {
    await new Promise((done) => server.close(done));
  }
}));

function cloneForRevision(value) {
  return JSON.parse(JSON.stringify(value));
}

test("prepare-build, with or without --force, refuses a stale DSP it cannot show it synthesized", async (t) => {
  const assertRefusedWithDeleteRecovery = (fixture) => {
    const dspPath = join(fixture.target, DSP_REL_PATH);
    const snapshot = snapshotArtifacts(targetArtifactPaths(fixture.target));
    for (const extraArgs of [[], ["--force"]]) {
      const refused = runPrepare(fixture, { extraArgs });
      assert.notEqual(refused.status, 0);
      assert.match(refused.stderr, /invalid, stale, or contradictory/);
      assert.ok(refused.stderr.includes(`will not overwrite them, with or without --force. To replace the package, delete ${dspPath} and rerun this command`), refused.stderr);
      assert.doesNotMatch(refused.stderr, /regenerated/);
      assertArtifactsUnchanged(snapshot);
    }
  };

  await t.test("a hand-edited package", () => withFixture((fixture) => {
    const first = runPrepare(fixture);
    assert.equal(first.status, 0, first.stderr);
    const dspPath = join(fixture.target, DSP_REL_PATH);
    const packageValue = readJson(dspPath);
    packageValue.notes.push("Operator note; the bytes are no longer the producer's.");
    writeFileSync(dspPath, `${JSON.stringify(packageValue, null, 2)}\n`);
    editManifest(fixture, (manifest) => { manifest.generated_at = "2026-08-22T11:00:00.000Z"; });
    assertRefusedWithDeleteRecovery(fixture);

    // The one step the refusal names is enough: no --force.
    rmSync(dspPath);
    const replaced = runPrepare(fixture);
    assert.equal(replaced.status, 0, replaced.stderr);
    assert.equal(replaced.json.designSourcePackageMode, "emitted");
  }));

  await t.test("an operator-supplied package with no report of its own", () => withFixture((fixture) => {
    const first = runPrepare(fixture);
    assert.equal(first.status, 0, first.stderr);
    const dspPath = join(fixture.target, DSP_REL_PATH);
    const supplied = readFileSync(dspPath);
    for (const path of targetArtifactPaths(fixture.target)) rmSync(path, { force: true });
    writeFileSync(dspPath, supplied);
    editManifest(fixture, (manifest) => { manifest.generated_at = "2026-08-22T11:00:00.000Z"; });
    assertRefusedWithDeleteRecovery(fixture);
  }));

  await t.test("an operator-supplied package adopted by a run, then left stale", () => withFixture((fixture) => {
    const first = runPrepare(fixture);
    assert.equal(first.status, 0, first.stderr);
    const dspPath = join(fixture.target, DSP_REL_PATH);
    const packageValue = readJson(dspPath);
    // Reformatted by hand: same material, different bytes, so the run that
    // validates it adopts it rather than claiming it.
    writeFileSync(dspPath, `${JSON.stringify(reverseKeys(packageValue), null, 4)}\n`);
    const adopted = runPrepare(fixture);
    assert.equal(adopted.status, 0, adopted.stderr);
    assert.equal(adopted.json.designSourcePackageMode, "reused");
    assert.equal(readJson(join(fixture.target, ".campaign-runtime/assembly-report.json")).design_source_package.origin, "adopted");
    editManifest(fixture, (manifest) => { manifest.generated_at = "2026-08-22T11:00:00.000Z"; });
    assertRefusedWithDeleteRecovery(fixture);
  }));

  await t.test("a report written before origin was recorded", () => withFixture((fixture) => {
    const first = runPrepare(fixture);
    assert.equal(first.status, 0, first.stderr);
    const reportPath = join(fixture.target, ".campaign-runtime/assembly-report.json");
    const report = readJson(reportPath);
    delete report.design_source_package.origin;
    writeJson(reportPath, report);
    editManifest(fixture, (manifest) => { manifest.generated_at = "2026-08-22T11:00:00.000Z"; });
    assertRefusedWithDeleteRecovery(fixture);
  }));
});

test("DSP template material follows the family the packet locks, and a changed lock is material drift", async (t) => {
  await t.test("a --template-family override names the locked family, not the CampaignSpec hint", () => withFixture((fixture) => {
    const spec = readJson(fixture.specPath);
    spec.spec_identity.preferred_template_family = "olympus";
    writeJson(fixture.specPath, spec);
    const run = runPrepare(fixture, { templateFamily: "shop-three-step" });
    assert.equal(run.status, 0, run.stderr);
    assert.equal(run.json.packet.assembly.template_family, "shop-three-step");
    const dsp = readJson(join(fixture.target, DSP_REL_PATH));
    const template = dsp.contributions.find((contribution) => contribution.id === "template-baseline");
    assert.match(template.presentation_intent.summary, /shop-three-step/);
    assert.doesNotMatch(template.presentation_intent.summary, /olympus/);
    for (const todo of dsp.source_todos.filter((entry) => entry.kind === "missing_template_reference")) {
      assert.match(todo.description, /shop-three-step/);
      assert.doesNotMatch(todo.description, /olympus/);
    }
  }));

  await t.test("a hint change under a stable lock is not drift", () => withFixture((fixture) => {
    const spec = readJson(fixture.specPath);
    spec.spec_identity.preferred_template_family = "olympus";
    writeJson(fixture.specPath, spec);
    const first = runPrepare(fixture, { templateFamily: "shop-three-step" });
    assert.equal(first.status, 0, first.stderr);
    const dspPath = join(fixture.target, DSP_REL_PATH);
    const before = readFileSync(dspPath);

    spec.spec_identity.preferred_template_family = "demeter";
    writeJson(fixture.specPath, spec);
    const rerun = runPrepare(fixture, { templateFamily: "shop-three-step" });
    assert.equal(rerun.status, 0, rerun.stderr);
    assert.equal(rerun.json.designSourcePackageMode, "reused");
    assert.ok(readFileSync(dspPath).equals(before));
  }));

  await t.test("changing the locked family is material drift", () => withFixture((fixture) => {
    const first = runPrepare(fixture, { templateFamily: "olympus" });
    assert.equal(first.status, 0, first.stderr);
    const snapshot = snapshotArtifacts(targetArtifactPaths(fixture.target));

    const rerun = runPrepare(fixture, { templateFamily: "shop-three-step" });
    assert.notEqual(rerun.status, 0);
    assert.match(rerun.stderr, /current_template_material_stale/);
    assertArtifactsUnchanged(snapshot);
  }));
});

test("prepare-build rejects every DSP/output collision before mutating artifacts", async (t) => {
  for (const flag of CONFIGURABLE_OUTPUT_FLAGS) {
    await t.test(flag, () => withFixture((fixture) => {
      const first = runPrepare(fixture);
      assert.equal(first.status, 0, first.stderr);
      const paths = targetArtifactPaths(fixture.target);
      const snapshot = snapshotArtifacts(paths);
      const dspPath = join(fixture.target, DSP_REL_PATH);

      const collision = runPrepare(fixture, { extraArgs: [flag, dspPath] });
      assert.notEqual(collision.status, 0);
      assert.match(collision.stderr, /output path collision/i);
      assertArtifactsUnchanged(snapshot);
    }));
  }
});

test("prepare-build rejects every configurable output collision with fixed theme artifacts", async (t) => {
  for (const themeOutput of FIXED_THEME_OUTPUTS) {
    for (const flag of CONFIGURABLE_OUTPUT_FLAGS) {
      await t.test(`${flag} -> ${themeOutput}`, () => withFixture((fixture) => {
        const snapshot = snapshotArtifacts(targetArtifactPaths(fixture.target));
        const collisionPath = join(fixture.target, themeOutput);

        const collision = runPrepare(fixture, { extraArgs: [flag, collisionPath] });
        assert.notEqual(collision.status, 0);
        assert.match(collision.stderr, /output path collision/i);
        assertArtifactsUnchanged(snapshot);
      }));
    }
  }

  await t.test("case-only Theme Report alias", () => withFixture((fixture) => {
    const snapshot = snapshotArtifacts(targetArtifactPaths(fixture.target));
    const collisionPath = join(fixture.target, ".campaign-runtime/theme/THEME-REPORT.JSON");

    const collision = runPrepare(fixture, { extraArgs: ["--out", collisionPath] });
    assert.notEqual(collision.status, 0);
    assert.match(collision.stderr, /output path collision/i);
    assertArtifactsUnchanged(snapshot);
  }));
});

test("prepare-build rejects symlink and hard-link DSP/output aliases before mutating artifacts", async (t) => {
  const cases = CONFIGURABLE_OUTPUT_FLAGS.flatMap((flag) => [
    { label: `${flag} symlink`, flag, link: "symlink" },
    { label: `${flag} hard link`, flag, link: "hard" },
  ]);
  for (const entry of cases) {
    await t.test(entry.label, () => withFixture((fixture) => {
      const first = runPrepare(fixture);
      assert.equal(first.status, 0, first.stderr);
      const paths = targetArtifactPaths(fixture.target);
      const dspPath = join(fixture.target, DSP_REL_PATH);
      const aliasPath = join(fixture.target, `.campaign-runtime/aliases/${entry.flag.slice(2)}-${entry.link}.json`);
      mkdirSync(dirname(aliasPath), { recursive: true });
      if (entry.link === "hard") linkSync(dspPath, aliasPath);
      else symlinkSync(dspPath, aliasPath);
      const snapshot = snapshotArtifacts([...paths, aliasPath]);

      const collision = runPrepare(fixture, { extraArgs: [entry.flag, aliasPath] });
      assert.notEqual(collision.status, 0);
      assert.match(collision.stderr, /output path collision/i);
      assertArtifactsUnchanged(snapshot);
    }));
  }
});

test("fresh prepare-build rejects dangling and parent-directory symlink aliases before creating the DSP", async (t) => {
  for (const flag of CONFIGURABLE_OUTPUT_FLAGS) {
    await t.test(`${flag} dangling leaf`, () => withFixture((fixture) => {
      const paths = targetArtifactPaths(fixture.target);
      const snapshot = snapshotArtifacts(paths);
      const dspPath = join(fixture.target, DSP_REL_PATH);
      const aliasPath = join(fixture.target, `.campaign-runtime/aliases/fresh-${flag.slice(2)}.json`);
      mkdirSync(dirname(aliasPath), { recursive: true });
      symlinkSync(dspPath, aliasPath);

      const collision = runPrepare(fixture, { extraArgs: [flag, aliasPath] });
      assert.notEqual(collision.status, 0);
      assert.match(collision.stderr, /output path collision/i);
      assertArtifactsUnchanged(snapshot);
      assert.equal(lstatSync(aliasPath).isSymbolicLink(), true);
    }));
  }

  for (const flag of CONFIGURABLE_OUTPUT_FLAGS) {
    await t.test(`${flag} symlinked parent directory`, () => withFixture((fixture) => {
      const paths = targetArtifactPaths(fixture.target);
      const snapshot = snapshotArtifacts(paths);
      const inputDir = join(fixture.target, ".campaign-runtime/input");
      const aliasDir = join(fixture.target, `.campaign-runtime/input-alias-${flag.slice(2)}`);
      mkdirSync(inputDir, { recursive: true });
      symlinkSync(inputDir, aliasDir);
      const aliasPath = join(aliasDir, "design-source-package.json");

      const collision = runPrepare(fixture, { extraArgs: [flag, aliasPath] });
      assert.notEqual(collision.status, 0);
      assert.match(collision.stderr, /output path collision/i);
      assertArtifactsUnchanged(snapshot);
      assert.equal(lstatSync(aliasDir).isSymbolicLink(), true);
    }));
  }
});

// The target lock directory is removed recursively when the lock is
// released, so an output written inside it would vanish on success and leave
// the packet and context pointing at a missing file (#501).
test("prepare-build rejects configurable outputs inside the target lock directory, directly or through a directory alias", async (t) => {
  const lockRel = ".campaign-runtime/input/.design-source-package.json.lock";
  for (const flag of CONFIGURABLE_OUTPUT_FLAGS) {
    await t.test(`${flag} inside the lock directory`, () => withFixture((fixture) => {
      const first = runPrepare(fixture);
      assert.equal(first.status, 0, first.stderr);
      const snapshot = snapshotArtifacts(targetArtifactPaths(fixture.target));
      const inside = join(fixture.target, lockRel, `${flag.slice(2)}.json`);

      const collision = runPrepare(fixture, { extraArgs: [flag, inside] });
      assert.notEqual(collision.status, 0, "an output inside the lock directory is refused");
      assert.match(collision.stderr, /output path collision.*inside the prepare-build target lock directory/i);
      assertArtifactsUnchanged(snapshot);
      assert.equal(existsSync(join(fixture.target, lockRel)), false, "the lock is released");
    }));
  }

  await t.test("--report-out in a staging sibling of the lock", () => withFixture((fixture) => {
    const snapshot = snapshotArtifacts(targetArtifactPaths(fixture.target));
    const sibling = join(fixture.target, `${lockRel}.staging-0123/report.json`);
    const collision = runPrepare(fixture, { extraArgs: ["--report-out", sibling] });
    assert.notEqual(collision.status, 0);
    assert.match(collision.stderr, /output path collision.*inside the prepare-build target lock directory/i);
    assertArtifactsUnchanged(snapshot);
  }));

  await t.test("--report-out named like the lock but outside its tree is an ordinary output", () => withFixture((fixture) => {
    const beside = join(fixture.target, `${lockRel}.report.json`);
    const result = runPrepare(fixture, { extraArgs: ["--report-out", beside] });
    assert.equal(result.status, 0, result.stderr);
    assert.equal(existsSync(beside), true, "the report survives the lock release");
  }));

  for (const flag of ["--report-out", "--context-out"]) {
    await t.test(`${flag} through a symlinked input directory`, () => withFixture((fixture) => {
      const inputDir = join(fixture.target, ".campaign-runtime/input");
      mkdirSync(inputDir, { recursive: true });
      const aliasDir = join(fixture.target, ".campaign-runtime/input-alias");
      symlinkSync(inputDir, aliasDir);
      const snapshot = snapshotArtifacts(targetArtifactPaths(fixture.target));
      const aliased = join(aliasDir, ".design-source-package.json.lock", "report.json");

      const collision = runPrepare(fixture, { extraArgs: [flag, aliased] });
      assert.notEqual(collision.status, 0, "the alias reaches the lock directory");
      assert.match(collision.stderr, /output path collision.*inside the prepare-build target lock directory/i);
      assertArtifactsUnchanged(snapshot);
    }));
  }

  await t.test("--report-out through a case-only alias of the lock directory", () => withFixture((fixture) => {
    const snapshot = snapshotArtifacts(targetArtifactPaths(fixture.target));
    const caseAlias = join(fixture.target, ".campaign-runtime/input/.DESIGN-SOURCE-PACKAGE.JSON.LOCK/report.json");
    const collision = runPrepare(fixture, { extraArgs: ["--report-out", caseAlias] });
    assert.notEqual(collision.status, 0);
    assert.match(collision.stderr, /output path collision/i);
    assertArtifactsUnchanged(snapshot);
  }));
});

test("fresh prepare-build conservatively rejects case-only DSP aliases for every configurable output", async (t) => {
  for (const flag of CONFIGURABLE_OUTPUT_FLAGS) {
    await t.test(flag, () => withFixture((fixture) => {
      const snapshot = snapshotArtifacts(targetArtifactPaths(fixture.target));
      const caseOnlyAlias = join(fixture.target, ".campaign-runtime/input/DESIGN-SOURCE-PACKAGE.JSON");

      const collision = runPrepare(fixture, { extraArgs: [flag, caseOnlyAlias] });
      assert.notEqual(collision.status, 0);
      assert.match(collision.stderr, /output path collision/i);
      assertArtifactsUnchanged(snapshot);
    }));
  }
});

test("an invalid later output target cannot leave a DSP or sidecars partially published", async (t) => {
  await t.test("fresh target remains absent", () => withFixture((fixture) => {
    const reportDirectory = join(fixture.target, ".campaign-runtime/reports/not-a-file.json");
    mkdirSync(reportDirectory, { recursive: true });
    const snapshot = snapshotArtifacts(targetArtifactPaths(fixture.target));

    const result = runPrepare(fixture, { extraArgs: ["--report-out", reportDirectory] });
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /Assembly Report.*(?:directory|regular file)|output target/i);
    assertArtifactsUnchanged(snapshot);
    assert.equal(lstatSync(reportDirectory).isDirectory(), true);
  }));

  await t.test("existing target remains byte-identical", () => withFixture((fixture) => {
    const first = runPrepare(fixture);
    assert.equal(first.status, 0, first.stderr);
    const reportDirectory = join(fixture.target, ".campaign-runtime/reports/not-a-file.json");
    mkdirSync(reportDirectory, { recursive: true });
    const snapshot = snapshotArtifacts(targetArtifactPaths(fixture.target));

    const result = runPrepare(fixture, { extraArgs: ["--report-out", reportDirectory] });
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /Assembly Report.*(?:directory|regular file)|output target/i);
    assertArtifactsUnchanged(snapshot);
    assert.equal(lstatSync(reportDirectory).isDirectory(), true);
  }));

  await t.test("an unwritable report ancestor leaves fresh artifacts absent and existing sidecars byte-identical", (t) => withFixture((fixture) => {
    const lockedDirectory = join(fixture.target, "locked-output");
    const reportPath = join(lockedDirectory, "assembly-report.json");
    const probePath = join(lockedDirectory, ".permission-probe");
    const existingDoctorPath = join(fixture.target, ".campaign-runtime/doctor-output.json");
    mkdirSync(lockedDirectory, { recursive: true });
    mkdirSync(dirname(existingDoctorPath), { recursive: true });
    writeFileSync(existingDoctorPath, "pre-existing user sidecar\n");
    chmodSync(lockedDirectory, 0o500);

    let permissionEnforced = false;
    try {
      writeFileSync(probePath, "probe", { flag: "wx" });
    } catch (error) {
      if (["EACCES", "EPERM", "EROFS"].includes(error?.code)) permissionEnforced = true;
      else throw error;
    } finally {
      if (existsSync(probePath)) rmSync(probePath, { force: true });
    }
    if (!permissionEnforced) {
      chmodSync(lockedDirectory, 0o700);
      t.skip("current platform/user demonstrably ignores the directory permission bit");
      return;
    }

    const snapshot = snapshotArtifacts([...targetArtifactPaths(fixture.target), reportPath]);
    let result;
    try {
      result = runPrepare(fixture, { extraArgs: ["--report-out", reportPath] });
    } finally {
      chmodSync(lockedDirectory, 0o700);
    }
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /permission denied|EACCES|Assembly Report.*writ/i);
    assertArtifactsUnchanged(snapshot);
  }));
});

test("atomic theme publication does not require existing theme files to be writable", async (t) => {
  for (const readOnlyThemeOutput of FIXED_THEME_OUTPUTS) {
    await t.test(readOnlyThemeOutput, (t) => withFixture((fixture) => {
      const themePaths = FIXED_THEME_OUTPUTS.map((relativePath) => join(fixture.target, relativePath));
      const [themeReportPath, themeCssPath] = themePaths;
      writeJson(themeReportPath, {
        schema_version: "campaign-runtime-brand-theme/v0",
        selected_source: null,
      });
      writeFileSync(themeCssPath, "/* pre-existing brand theme */\n");

      const readOnlyPath = join(fixture.target, readOnlyThemeOutput);
      const permissionProbe = join(dirname(readOnlyPath), `.permission-probe-${readOnlyThemeOutput.endsWith(".css") ? "css" : "report"}`);
      writeFileSync(permissionProbe, "before\n");
      chmodSync(readOnlyPath, 0o444);
      chmodSync(permissionProbe, 0o444);

      let permissionEnforced = false;
      try {
        writeFileSync(permissionProbe, "after\n");
      } catch (error) {
        if (["EACCES", "EPERM", "EROFS"].includes(error?.code)) permissionEnforced = true;
        else throw error;
      } finally {
        chmodSync(permissionProbe, 0o600);
        rmSync(permissionProbe, { force: true });
      }
      if (!permissionEnforced) {
        chmodSync(readOnlyPath, 0o600);
        t.skip("current platform/user demonstrably ignores the existing-file permission bit");
        return;
      }

      const beforeBytes = readFileSync(readOnlyPath);
      const beforeInode = statSync(readOnlyPath).ino;
      let result;
      try {
        result = runPrepare(fixture);
      } finally {
        if (existsSync(readOnlyPath)) chmodSync(readOnlyPath, 0o600);
      }
      assert.equal(result.status, 0, result.stderr);
      const dspPath = join(fixture.target, DSP_REL_PATH);
      assertSchema(validateDsp, readJson(dspPath), "Design Source Package");
      assert.equal(existsSync(join(fixture.target, "campaign-runtime.build.json")), true);
      if (readOnlyThemeOutput.endsWith("theme-report.json")) {
        assert.notEqual(statSync(readOnlyPath).ino, beforeInode);
        assert.equal(readJson(readOnlyPath).schema_version, "campaign-runtime-brand-theme/v0");
      } else {
        assert.equal(statSync(readOnlyPath).ino, beforeInode);
        assert.ok(readFileSync(readOnlyPath).equals(beforeBytes));
      }
      assert.deepEqual(
        readdirSync(dirname(readOnlyPath)).filter((name) => name.includes(".tmp")),
        [],
      );
    }));
  }
});

test("atomic theme publication replaces a post-preflight hard-link alias without mutating the DSP", () => withFixture(async (fixture) => {
  const dspPath = join(fixture.target, DSP_REL_PATH);
  const themeReportPath = join(fixture.target, FIXED_THEME_OUTPUTS[0]);
  const swapMarkerPath = join(fixture.dir, "theme-hard-link-swap-complete");
  mkdirSync(dirname(themeReportPath), { recursive: true });
  writeJson(themeReportPath, {
    schema_version: "campaign-runtime-brand-theme/v0",
    selected_source: null,
  });

  const preloadPath = join(fixture.dir, "theme-post-preflight-hard-link-swap.cjs");
  writeFileSync(preloadPath, `
const fs = require("node:fs");
const path = require("node:path");
const { syncBuiltinESMExports } = require("node:module");
const originalMkdirSync = fs.mkdirSync;
let swapped = false;
fs.mkdirSync = function swapThemeAfterFinalPreflight(candidate, ...args) {
  const result = originalMkdirSync(candidate, ...args);
  if (!swapped
      && path.resolve(String(candidate)) === path.dirname(path.resolve(process.env.THEME_REPORT_PATH))
      && fs.existsSync(process.env.DSP_PATH)) {
    swapped = true;
    fs.unlinkSync(process.env.THEME_REPORT_PATH);
    fs.linkSync(process.env.DSP_PATH, process.env.THEME_REPORT_PATH);
    fs.writeFileSync(process.env.SWAP_MARKER_PATH, "swapped\\n", { flag: "wx" });
  }
  return result;
};
syncBuiltinESMExports();
`);
  const result = await runPrepareAsync(fixture, {
    env: {
      NODE_OPTIONS: `${process.env.NODE_OPTIONS || ""} --require=${preloadPath}`.trim(),
      DSP_PATH: dspPath,
      THEME_REPORT_PATH: themeReportPath,
      SWAP_MARKER_PATH: swapMarkerPath,
    },
  });

  assert.equal(result.status, 0, result.stderr);
  assert.equal(existsSync(swapMarkerPath), true, "the real filesystem hard-link swap must execute");
  const dspBytes = readFileSync(dspPath);
  const dsp = JSON.parse(dspBytes.toString("utf8"));
  const themeReportBytes = readFileSync(themeReportPath);
  assertSchema(validateDsp, dsp, "Design Source Package after hard-link swap");
  assert.equal(JSON.parse(themeReportBytes.toString("utf8")).schema_version, "campaign-runtime-brand-theme/v0");
  assert.equal(themeReportBytes.equals(dspBytes), false);
  assert.notEqual(statSync(themeReportPath).ino, statSync(dspPath).ino);

  const expectedHash = `sha256:${sha256(dspBytes)}`;
  for (const artifactPath of [
    join(fixture.target, "campaign-runtime.build.json"),
    join(fixture.target, ".campaign-runtime/build-context.json"),
    join(fixture.target, ".campaign-runtime/assembly-report.json"),
  ]) {
    assert.equal(existsSync(artifactPath), true);
    assert.equal(readJson(artifactPath).design_source_package.sha256, expectedHash);
  }
  for (const artifactDir of [dirname(dspPath), dirname(themeReportPath)]) {
    assert.deepEqual(readdirSync(artifactDir).filter((name) => name.includes(".tmp")), []);
  }

  const recovery = runPrepare(fixture);
  assert.equal(recovery.status, 0, recovery.stderr);
  assert.equal(recovery.json.designSourcePackageMode, "reused");
  assert.ok(readFileSync(dspPath).equals(dspBytes));
  assert.equal(recovery.json.packet.design_source_package.sha256, expectedHash);
  assert.equal(recovery.json.packet.design_source_package.material_fingerprint, dsp.material_fingerprint);
}));

// The workspace resolver follows a context's report_path only for the packet
// its packet_path names, so prepare-build must keep writing both, relative to
// the target repo. This pins that contract directly rather than through the
// packet-only next matrix.
test("prepare-build records packet_path beside report_path on the Build Context, relative to the target repo", () => {
  withFixture((fixture) => {
    const reportPath = join(fixture.target, ".campaign-runtime/reports/nested/assembly-report.json");
    const result = runPrepare(fixture, { extraArgs: ["--report-out", reportPath] });
    assert.equal(result.status, 0, result.stderr);
    const context = readJson(join(fixture.target, ".campaign-runtime/build-context.json"));
    assert.equal(typeof context.packet_path, "string");
    assert.equal(resolve(fixture.target, context.packet_path), join(fixture.target, "campaign-runtime.build.json"));
    assert.equal(resolve(fixture.target, context.report_path), reportPath);
  });
});

test("a nested custom report keeps the DSP reference canonical and omits duplicate blocker paths", () => {
  withFixture((fixture) => {
    const reportPath = join(fixture.target, ".campaign-runtime/reports/nested/assembly-report.json");
    const result = runPrepare(fixture, { extraArgs: ["--report-out", reportPath] });
    assert.equal(result.status, 0, result.stderr);
    const report = readJson(reportPath);
    assert.equal(resolve(dirname(reportPath), report.design_source_package.path), join(fixture.target, DSP_REL_PATH));
    for (const blocker of report.stages.prepare_build.blockers) {
      assert.equal(Object.hasOwn(blocker.detail || {}, "design_source_package_path"), false);
    }
  });
});

test("automatic and every explicit downstream next stage refuse a blocked Design Source Package with recovery-only output", async (t) => {
  for (const customReport of [false, true]) {
    await t.test(customReport ? "packet-only next discovers a nested custom report" : "default report", () => withFixture((fixture) => {
      const reportPath = customReport
        ? join(fixture.target, ".campaign-runtime/reports/nested/assembly-report.json")
        : join(fixture.target, ".campaign-runtime/assembly-report.json");
      const prepared = runPrepare(fixture, {
        extraArgs: customReport ? ["--report-out", reportPath] : [],
      });
      assert.equal(prepared.status, 0, prepared.stderr);
      const packetPath = join(fixture.target, "campaign-runtime.build.json");

      const automatic = runCli([
        "next", "--packet", packetPath, ...(customReport ? [] : ["--report", reportPath]), "--no-write",
      ], fixture.dir);
      assert.notEqual(automatic.status, 0);
      assert.equal(automatic.json.stage, "prepare-build");
      assert.equal(automatic.json.status, "blocked");
      assert.equal(automatic.json.gates.find((gate) => gate.id === "prepare_build")?.status, "blocked");
      assert.ok(automatic.json.errors.some((error) => error.code === "DESIGN_SOURCE_PACKAGE_NOT_READY"));
      assert.deepEqual(automatic.json.next_actions.map((action) => action.id), ["rerun_prepare_build"]);

      for (const stage of ["setup", "build", "polish", "deploy", "qa"]) {
        const explicit = runCli([
          "next", stage, "--packet", packetPath, ...(customReport ? [] : ["--report", reportPath]), "--no-write",
        ], fixture.dir);
        assert.notEqual(explicit.status, 0);
        assert.equal(explicit.json.stage, "prepare-build");
        assert.equal(explicit.json.status, "blocked");
        assert.equal(explicit.json.gates.find((gate) => gate.id === "prepare_build")?.status, "blocked");
        assert.ok(explicit.json.errors.some((error) => error.code === "DESIGN_SOURCE_PACKAGE_NOT_READY"));
        assert.match(explicit.json.prompt, /Resolve the prepare-build blockers/);
        assert.deepEqual(explicit.json.next_actions.map((action) => action.id), ["rerun_prepare_build"]);
      }
    }));
  }
});

test("packet-only next retains normal selection when a nested custom report records a terminal prepare gate", () => {
  withFixture((fixture) => {
    const spec = readJson(join(ROOT, "examples/campaignspec.v42.basic.json"));
    writeJson(fixture.specPath, spec);
    writeFileSync(join(fixture.source, "upsell.html"), '<section data-commerce-zone="upsell-offer"></section>');
    writeFileSync(join(fixture.source, "receipt.html"), '<section data-commerce-zone="receipt-summary"></section>');
    rmSync(join(fixture.source, ".campaigns-os/source-html-manifest.json"));
    writeJson(join(fixture.target, "package.json"), { dependencies: { "next-campaign-page-kit": "fixture" } });
    const reportPath = join(fixture.target, ".campaign-runtime/reports/nested/assembly-report.json");
    const prepared = runPrepare(fixture, { extraArgs: ["--report-out", reportPath] });
    assert.equal(prepared.status, 0, prepared.stderr);
    mkdirSync(join(fixture.target, "_data"), { recursive: true });
    const campaignEntry = Object.fromEntries([
      "store_name", "store_url", "store_terms", "store_privacy", "store_contact",
      "store_returns", "store_shipping", "store_phone", "store_phone_tel",
    ].map((field) => [field, spec.campaign[field]]));
    campaignEntry.sdk_version = spec.runtime?.sdk_version || spec.global_config?.sdk_version;
    writeJson(join(fixture.target, "_data/campaigns.json"), {
      [spec.campaign.slug]: campaignEntry,
    });
    const report = readJson(reportPath);
    report.status = "prepared";
    report.blockers = [];
    report.stages.prepare_build.status = "completed";
    report.stages.prepare_build.blockers = [];
    writeJson(reportPath, report);
    const packetPath = join(fixture.target, "campaign-runtime.build.json");

    const next = runCli(["next", "--packet", packetPath, "--no-write"], fixture.dir);
    assert.equal(next.status, 0, JSON.stringify(next.json, null, 2));
    assert.equal(next.json.stage, "setup");
    assert.equal(next.json.status, "ready_with_warnings");
    assert.equal(next.json.gates.find((gate) => gate.id === "prepare_build")?.status, "pass");
    assert.deepEqual(next.json.next_actions.map((action) => action.id), ["setup_skill"]);
  });
});

test("packet-only next fails closed when a DSP lifecycle report is unavailable", () => {
  withFixture((fixture) => {
    const reportPath = join(fixture.target, ".campaign-runtime/reports/nested/assembly-report.json");
    const prepared = runPrepare(fixture, { extraArgs: ["--report-out", reportPath] });
    assert.equal(prepared.status, 0, prepared.stderr);
    rmSync(reportPath);
    const packetPath = join(fixture.target, "campaign-runtime.build.json");

    for (const stage of [null, "setup", "build", "polish", "deploy", "qa"]) {
      const next = runCli([
        "next", ...(stage ? [stage] : []), "--packet", packetPath, "--no-write",
      ], fixture.dir);
      assert.notEqual(next.status, 0);
      assert.equal(next.json.stage, "prepare-build");
      assert.equal(next.json.status, "blocked");
      assert.equal(next.json.gates.find((gate) => gate.id === "prepare_build")?.status, "blocked");
      assert.match(next.json.reason, /report.*unavailable/i);
      assert.match(next.json.prompt, /report.*unavailable/i);
      assert.deepEqual(next.json.next_actions.map((action) => action.id), ["rerun_prepare_build"]);
    }
  });
});

// The doctor sidecar `next` writes must say what `next` says. With the Build
// Context absent, `next` blocks on next.prepare_build.context_missing; the
// doctor it wrote in the same call used to compute no binding issues at all
// (it only did so when a context was present) and name a ladder stage.
test("packet-only next and the doctor sidecar it writes agree that a missing Build Context blocks prepare-build", () => {
  withFixture((fixture) => {
    const prepared = runPrepare(fixture);
    assert.equal(prepared.status, 0, prepared.stderr);
    const packetPath = join(fixture.target, "campaign-runtime.build.json");
    const contextPath = join(fixture.target, ".campaign-runtime/build-context.json");
    rmSync(contextPath);

    const next = runCli(["next", "--packet", packetPath], fixture.dir);
    assert.notEqual(next.status, 0);
    assert.equal(next.json.stage, "prepare-build");
    assert.equal(next.json.status, "blocked");
    assert.ok(next.json.errors.some((error) => error.code === "next.prepare_build.context_missing"), JSON.stringify(next.json.errors));
    assert.match(next.json.reason, /context_missing/);

    const sidecar = readJson(join(fixture.target, ".campaign-runtime/doctor-output.json"));
    assert.equal(sidecar.next.stage, "prepare-build", "the sidecar names the same stage next answered");
    assert.equal(sidecar.next.reason, next.json.reason, "for the same reason");
    assert.equal(sidecar.derived.prepare_build_gate?.status, "mismatched");
    assert.deepEqual(sidecar.derived.prepare_build_gate.issues.map((issue) => issue.code), ["next.prepare_build.context_missing"]);
    // The gate is stored beside the other gates, and is null on a clean packet.
    const clean = runCli(["doctor", "--packet", join(ROOT, "examples/build-packet.basic.json"), "--no-write"], fixture.dir);
    assert.equal(clean.json.derived.prepare_build_gate, null);
  });
});

test("packet-only next treats a mismatched context packet binding as blocking even with a planted ready default report", () => {
  withFixture((fixture) => {
    const customReportPath = join(fixture.target, ".campaign-runtime/reports/nested/assembly-report.json");
    const prepared = runPrepare(fixture, { extraArgs: ["--report-out", customReportPath] });
    assert.equal(prepared.status, 0, prepared.stderr);
    const packetPath = join(fixture.target, "campaign-runtime.build.json");
    const contextPath = join(fixture.target, ".campaign-runtime/build-context.json");
    const defaultReportPath = join(fixture.target, ".campaign-runtime/assembly-report.json");

    const customReport = makePrepareGateTerminal(readJson(customReportPath));
    writeJson(customReportPath, customReport);
    const plantedDefault = structuredClone(customReport);
    plantedDefault.design_source_package.path = "input/design-source-package.json";
    writeJson(defaultReportPath, plantedDefault);
    const context = readJson(contextPath);
    context.packet_path = "./foreign-packet.json";
    writeJson(contextPath, context);

    assertPrepareOnlyNextMatrix(fixture, packetPath, {
      errorCode: "next.prepare_build.context_packet_mismatch",
      actionIds: ["restore_prepare_build_binding", "recheck"],
    });
  });
});

test("packet-only next refuses a terminal foreign report selected by the current context", () => {
  withFixture((fixture) => {
    const originalReportPath = join(fixture.target, ".campaign-runtime/reports/nested/assembly-report.json");
    const prepared = runPrepare(fixture, { extraArgs: ["--report-out", originalReportPath] });
    assert.equal(prepared.status, 0, prepared.stderr);
    const packetPath = join(fixture.target, "campaign-runtime.build.json");
    const contextPath = join(fixture.target, ".campaign-runtime/build-context.json");
    const foreignReportPath = join(dirname(originalReportPath), "foreign-report.json");

    const report = makePrepareGateTerminal(readJson(originalReportPath));
    report.inputs.packet_path = "./foreign-packet.json";
    report.inputs.context_path = "./foreign-context.json";
    report.identity.map_id = "map-foreign";
    report.identity.public_route_slug = "foreign-campaign";
    report.design_source_package = {
      path: "foreign-design-source-package.json",
      schema_version: "campaign-design-source-package/v9",
      sha256: `sha256:${"f".repeat(64)}`,
      material_fingerprint: `sha256:${"e".repeat(64)}`,
    };
    writeJson(foreignReportPath, report);
    const context = readJson(contextPath);
    context.report_path = "./.campaign-runtime/reports/nested/foreign-report.json";
    writeJson(contextPath, context);

    assertPrepareOnlyNextMatrix(fixture, packetPath, {
      errorCode: "next.prepare_build.report_packet_mismatch",
      actionIds: ["restore_prepare_build_binding", "recheck"],
    });
  });
});

test("each report identity and DSP binding independently blocks an otherwise terminal prepare gate", async (t) => {
  const cases = [
    ["context DSP hash", "next.prepare_build.context_dsp_mismatch", ({ context }) => { context.design_source_package.sha256 = `sha256:${"f".repeat(64)}`; }],
    ["report packet", "next.prepare_build.report_packet_mismatch", ({ report }) => { report.inputs.packet_path = "./foreign-packet.json"; }],
    ["report context", "next.prepare_build.report_context_mismatch", ({ report }) => { report.inputs.context_path = "./foreign-context.json"; }],
    ["campaign map", "next.prepare_build.report_campaign_mismatch", ({ report }) => { report.identity.map_id = "map-foreign"; }],
    ["campaign slug", "next.prepare_build.report_campaign_mismatch", ({ report }) => { report.identity.public_route_slug = "foreign-campaign"; }],
    ["DSP schema", "next.prepare_build.report_dsp_mismatch", ({ report }) => { report.design_source_package.schema_version = "campaign-design-source-package/v9"; }],
    ["DSP hash", "next.prepare_build.report_dsp_mismatch", ({ report }) => { report.design_source_package.sha256 = `sha256:${"f".repeat(64)}`; }],
    ["DSP fingerprint", "next.prepare_build.report_dsp_mismatch", ({ report }) => { report.design_source_package.material_fingerprint = `sha256:${"e".repeat(64)}`; }],
    ["DSP path", "next.prepare_build.report_dsp_mismatch", ({ report }) => { report.design_source_package.path = "foreign-design-source-package.json"; }],
  ];
  for (const [label, errorCode, mutate] of cases) {
    await t.test(label, () => withFixture((fixture) => {
      const reportPath = join(fixture.target, ".campaign-runtime/reports/nested/assembly-report.json");
      const prepared = runPrepare(fixture, { extraArgs: ["--report-out", reportPath] });
      assert.equal(prepared.status, 0, prepared.stderr);
      const packetPath = join(fixture.target, "campaign-runtime.build.json");
      const context = readJson(join(fixture.target, ".campaign-runtime/build-context.json"));
      const report = makePrepareGateTerminal(readJson(reportPath));
      mutate({ context, report });
      writeJson(join(fixture.target, ".campaign-runtime/build-context.json"), context);
      writeJson(reportPath, report);

      const next = runCli(["next", "--packet", packetPath, "--no-write"], fixture.dir);
      assert.notEqual(next.status, 0);
      assert.equal(next.json.stage, "prepare-build");
      assert.ok(next.json.errors.some((error) => error.code === errorCode), JSON.stringify(next.json.errors, null, 2));
      assert.deepEqual(next.json.next_actions.map((action) => action.id), ["restore_prepare_build_binding", "recheck"]);
      for (const action of next.json.next_actions) {
        assert.doesNotMatch(String(action.command || ""), /campaigns-os (?:start|prepare-build)/);
      }
    }));
  }
});

test("a terminal prepare status cannot override retained DSP blocker evidence", () => {
  withFixture((fixture) => {
    const prepared = runPrepare(fixture);
    assert.equal(prepared.status, 0, prepared.stderr);
    const packetPath = join(fixture.target, "campaign-runtime.build.json");
    const reportPath = join(fixture.target, ".campaign-runtime/assembly-report.json");
    const report = readJson(reportPath);
    report.stages.prepare_build.status = "completed";
    writeJson(reportPath, report);

    assertPrepareOnlyNextMatrix(fixture, packetPath, {
      errorCode: "DESIGN_SOURCE_PACKAGE_NOT_READY",
    });
  });
});

test("each contradictory prepare ledger signal independently blocks a terminal stage", async (t) => {
  const cases = [
    ["blocked report status", (report) => {
      report.status = "blocked";
      report.blockers = [];
      report.stages.prepare_build.blockers = [];
    }],
    ["stage blockers", (report, dspBlocker) => {
      report.status = "prepared";
      report.blockers = [];
      report.stages.prepare_build.blockers = [dspBlocker];
    }],
    ["top-level DSP blockers", (report, dspBlocker) => {
      report.status = "prepared";
      report.blockers = [dspBlocker];
      report.stages.prepare_build.blockers = [];
    }],
  ];
  for (const [label, mutate] of cases) {
    await t.test(label, () => withFixture((fixture) => {
      const prepared = runPrepare(fixture);
      assert.equal(prepared.status, 0, prepared.stderr);
      const packetPath = join(fixture.target, "campaign-runtime.build.json");
      const reportPath = join(fixture.target, ".campaign-runtime/assembly-report.json");
      const report = readJson(reportPath);
      const dspBlocker = report.blockers.find((blocker) => blocker.code === "DESIGN_SOURCE_PACKAGE_NOT_READY");
      assert.ok(dspBlocker);
      report.stages.prepare_build.status = "completed";
      mutate(report, dspBlocker);
      writeJson(reportPath, report);

      const next = runCli(["next", "--packet", packetPath, "--no-write"], fixture.dir);
      assert.notEqual(next.status, 0);
      assert.equal(next.json.stage, "prepare-build");
      assert.equal(next.json.gates.find((gate) => gate.id === "prepare_build")?.status, "blocked");
      assert.deepEqual(next.json.next_actions.map((action) => action.id), ["rerun_prepare_build"]);
    }));
  }
});

test("prepare blocker deduplication preserves distinct evidence and collapses exact mirrored copies", async (t) => {
  await t.test("exact stage/top-level mirrors collapse", () => withFixture((fixture) => {
    const prepared = runPrepare(fixture);
    assert.equal(prepared.status, 0, prepared.stderr);
    const packetPath = join(fixture.target, "campaign-runtime.build.json");
    const reportPath = join(fixture.target, ".campaign-runtime/assembly-report.json");
    const report = readJson(reportPath);
    const blocker = structuredClone(report.blockers.find((entry) => entry.code === "DESIGN_SOURCE_PACKAGE_NOT_READY"));
    report.status = "blocked";
    report.stages.prepare_build.status = "completed";
    report.blockers = [blocker];
    report.stages.prepare_build.blockers = [structuredClone(blocker)];
    writeJson(reportPath, report);

    const next = runCli(["next", "--packet", packetPath, "--no-write"], fixture.dir);
    const surfaced = next.json.errors.filter((error) => error.code === blocker.code);
    assert.equal(surfaced.length, 1, JSON.stringify(surfaced, null, 2));
    assert.deepEqual(surfaced[0].detail, blocker);
  }));

  await t.test("same header with distinct detail and field remains distinct", () => withFixture((fixture) => {
    const prepared = runPrepare(fixture);
    assert.equal(prepared.status, 0, prepared.stderr);
    const packetPath = join(fixture.target, "campaign-runtime.build.json");
    const reportPath = join(fixture.target, ".campaign-runtime/assembly-report.json");
    const report = readJson(reportPath);
    const first = structuredClone(report.blockers.find((entry) => entry.code === "DESIGN_SOURCE_PACKAGE_NOT_READY"));
    const second = {
      ...structuredClone(first),
      field: "design_source_package.readiness.secondary",
      detail: { ...first.detail, blocker_index: first.detail.blocker_index + 100, evidence: { viewport: "mobile" } },
    };
    report.status = "blocked";
    report.stages.prepare_build.status = "completed";
    report.blockers = [first, second];
    report.stages.prepare_build.blockers = [structuredClone(first), structuredClone(second)];
    writeJson(reportPath, report);

    const next = runCli(["next", "--packet", packetPath, "--no-write"], fixture.dir);
    const surfaced = next.json.errors.filter((error) => error.code === first.code);
    assert.equal(surfaced.length, 2, JSON.stringify(surfaced, null, 2));
    assert.deepEqual(
      surfaced.map((error) => error.detail.detail.blocker_index).sort((left, right) => left - right),
      [first.detail.blocker_index, second.detail.blocker_index].sort((left, right) => left - right),
    );
    assert.ok(surfaced.some((error) => error.detail.field === second.field));
  }));
});
