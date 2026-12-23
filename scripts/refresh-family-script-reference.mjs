#!/usr/bin/env node
// Refresh contracts/family-script-reference.v0.json and its blobs: the bundled
// reference doctor's family script divergence advisory compares against
// (#729, #730 finding 7). See src/family-script-reference.mjs for the contract.
//
// The source is campaign-cart-starter-templates up to the commit the vendored
// commerce-surface catalog was synced from (`_synced_from_sha`), and no further:
// a reference at any other commit would describe families the catalog does not.
// It is read from Git objects, so the checkout's working tree and HEAD never
// matter.
//
// The explicit list: every `src/<family>/assets/js/**/*.js` of each certified
// public family (in the catalog and carrying a brand contract), recorded under
// the path page-kit builds it to (`js/...`, under the campaign directory). The
// family's `config.js` is generated configuration and is recorded by rule, not
// bundled. A family in contracts/private-template-sources.json is never
// bundled, even if it appears in the catalog.
//
// Every version of those scripts stays in the reference (F-253): campaign-init
// copies whatever starter main holds that day and records no commit, so a
// campaign's unedited script may be any of them. A refresh keeps what is
// recorded and appends each change main made between the recorded pin and the
// new one, with its commit; a family with nothing recorded is walked from its
// first commit under src/. That walk needs the starter's history. --check reads
// the pinned commit only, so CI's single-commit checkout is enough.
//
// Usage: node scripts/refresh-family-script-reference.mjs [--check]
//   --check  regenerate in memory and fail if the committed files differ.

import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import {
  FAMILY_SCRIPT_REFERENCE_BLOB_DIR,
  FAMILY_SCRIPT_REFERENCE_FILE,
  FAMILY_SCRIPT_REFERENCE_SCHEMA,
  familyScriptReferenceBlobPath,
  familyScriptVersions,
  sha256Hex,
  splitLines,
} from "../src/family-script-reference.mjs";
import { resolveStarterTemplatesRoot } from "./starter-templates-path.mjs";

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
const check = process.argv.slice(2).includes("--check");
const catalog = JSON.parse(readFileSync(join(root, "contracts", "commerce-surface-catalog.json"), "utf8"));
const privateFamilies = Object.keys(JSON.parse(readFileSync(join(root, "contracts", "private-template-sources.json"), "utf8")).sources || {}).sort();
const SOURCE_REPO = "NextCommerceCo/campaign-cart-starter-templates";

const sha = catalog._synced_from_sha;
if (!/^[0-9a-f]{40}$/.test(String(sha || ""))) throw new Error(`The catalog's _synced_from_sha is ${JSON.stringify(sha)}; the reference is only generated from the catalog pin.`);
const templates = resolveStarterTemplatesRoot(root);
const git = (args, options = {}) => execFileSync("git", ["-C", templates, ...args], { maxBuffer: 1 << 28, stdio: ["ignore", "pipe", "pipe"], ...options });
try {
  git(["cat-file", "-e", `${sha}^{commit}`]);
} catch {
  throw new Error(`${templates} does not have the catalog pin ${sha}; fetch it there (or set STARTER_TEMPLATES_PATH to a checkout that has it).`);
}

const families = Object.keys(catalog.families || {})
  .filter((family) => existsSync(join(root, "contracts", `template-brand-contract.${family}.v0.json`)))
  .filter((family) => !privateFamilies.includes(family))
  .sort();
const campaigns = JSON.parse(git(["show", `${sha}:_data/campaigns.json`], { encoding: "utf8" }));
const referencePath = join(root, FAMILY_SCRIPT_REFERENCE_FILE);
const recorded = existsSync(referencePath) ? JSON.parse(readFileSync(referencePath, "utf8")) : null;

const blobs = new Map();
const digests = new Map();
// The family's scripts at one starter commit: source path -> SHA-256. Each
// distinct Git blob is read once, into `blobs`.
function scriptsAt(commit, family) {
  const assets = `src/${family}/assets/`;
  const scripts = git(["ls-tree", "-r", commit, "--", assets], { encoding: "utf8" })
    .split("\n")
    .map((line) => line.split("\t"))
    .filter(([, path]) => path?.startsWith(`${assets}js/`) && path.endsWith(".js"))
    .sort(([, a], [, b]) => (a < b ? -1 : 1));
  return new Map(scripts.map(([object, path]) => {
    const id = object.split(" ")[2];
    if (!digests.has(id)) {
      const bytes = git(["cat-file", "blob", id]);
      digests.set(id, sha256Hex(bytes));
      blobs.set(digests.get(id), bytes);
    }
    return [path, digests.get(id)];
  }));
}

// Every version of the family's scripts, oldest first: source path ->
// [{ sha256, starter_sha }]. First parents only: those are the states main has
// had; a commit on a merged branch was never what a scaffold copied.
function versionsOf(family) {
  const versions = new Map();
  for (const script of [...(recorded?.families?.[family]?.scripts || []), ...(recorded?.families?.[family]?.retired_scripts || [])]) {
    if (script.versions) versions.set(script.source_path, script.versions);
  }
  const since = versions.size ? recorded.source.sha : null;
  if (check || since === sha) return versions;
  if (git(["rev-parse", "--is-shallow-repository"], { encoding: "utf8" }).trim() === "true") {
    throw new Error(`${templates} is a shallow checkout, and recording every version of ${family}'s scripts needs its history${since ? ` since ${since.slice(0, 7)}` : ""}. Run: git -C ${templates} fetch --unshallow`);
  }
  const changes = git(["rev-list", "--first-parent", "--reverse", since ? `${since}..${sha}` : sha, "--", `src/${family}/assets/js`], { encoding: "utf8" });
  for (const commit of changes.split("\n").filter(Boolean)) {
    for (const [path, digest] of scriptsAt(commit, family)) {
      const known = versions.get(path) || [];
      if (known.at(-1)?.sha256 !== digest) versions.set(path, [...known, { sha256: digest, starter_sha: commit }]);
    }
  }
  return versions;
}

const familyEntries = {};
for (const family of families) {
  const assets = `src/${family}/assets/`;
  const scripts = scriptsAt(sha, family);
  if (!scripts.size) throw new Error(`Certified family "${family}" has no ${assets}js/**/*.js at ${sha.slice(0, 7)}; the catalog and the templates source disagree.`);
  const sdkVersion = campaigns[family]?.sdk_version;
  if (typeof sdkVersion !== "string" || !sdkVersion) throw new Error(`Certified family "${family}" has no sdk_version in _data/campaigns.json at ${sha.slice(0, 7)}.`);
  const versions = versionsOf(family);
  familyEntries[family] = {
    sdk_version: sdkVersion,
    scripts: [...scripts].map(([path, digest]) => {
      const bytes = blobs.get(digest);
      return { built_path: path.slice(assets.length), source_path: path, sha256: digest, bytes: bytes.length, lines: splitLines(bytes.toString("utf8")).length, versions: versions.get(path) || [] };
    }),
    retired_scripts: [...versions.keys()].filter((path) => !scripts.has(path)).sort().map((path) => ({ built_path: path.slice(assets.length), source_path: path, versions: versions.get(path) })),
  };
}

const contract = {
  schema_version: FAMILY_SCRIPT_REFERENCE_SCHEMA,
  purpose: "Bytes, SHA-256 and provenance of the public starter-family scripts, in every version starter main has had, that doctor's family script divergence advisory compares a campaign's built copies against. Hashes establish equality; the blobs give line and hunk deltas. A filename or path match nominates a candidate; it does not prove the campaign copy descends from the family file.",
  source: {
    repo: SOURCE_REPO,
    sha,
    pin: "contracts/commerce-surface-catalog.json _synced_from_sha",
  },
  generated_by: "scripts/refresh-family-script-reference.mjs",
  blob_path: `${FAMILY_SCRIPT_REFERENCE_BLOB_DIR}/<sha256>.js.txt`,
  compared: "Every src/<family>/assets/js/**/*.js of each certified public family at source.sha, under the path page-kit builds it to below the campaign directory. versions[] lists every version of the script on starter main, oldest first, each with the main commit that introduced it (starter_sha), from the family's first commit under src/; sha256, bytes and lines describe the one at source.sha. retired_scripts[] lists the same for scripts the family no longer has at source.sha.",
  sdk_applicability: "Each family's sdk_version is the Campaign Cart SDK its _data/campaigns.json entry pins at source.sha: the SDK its scripts at source.sha are written against.",
  generated_configuration: [
    {
      built_path: "config.js",
      source_path: "src/<family>/assets/config.js",
      rule: "Not bundled and not compared: page-kit renders campaign values (API key, store details, analytics) into it, so a campaign copy differs from the family file by design.",
    },
  ],
  private_families: {
    families: privateFamilies,
    rule: "Never bundled. Doctor reports the comparison for a private family as unavailable.",
  },
  families: familyEntries,
};

const contractText = `${JSON.stringify(contract, null, 2)}\n`;
const blobDir = join(root, FAMILY_SCRIPT_REFERENCE_BLOB_DIR);
const versions = Object.values(familyEntries).flatMap(familyScriptVersions);
const wanted = new Map(versions.map((version) => [familyScriptReferenceBlobPath(version.sha256), version]));
const intact = (path, { sha256 }) => existsSync(join(root, path)) && sha256Hex(readFileSync(join(root, path))) === sha256;
const counts = `${families.length} families, ${versions.length} script versions, ${wanted.size} blobs at ${sha.slice(0, 7)}`;

if (check) {
  const problems = [];
  if (!existsSync(referencePath) || readFileSync(referencePath, "utf8") !== contractText) problems.push(`${FAMILY_SCRIPT_REFERENCE_FILE} is stale`);
  for (const [path, version] of wanted) if (!intact(path, version)) problems.push(`${path} is missing or differs`);
  const present = existsSync(blobDir) ? readdirSync(blobDir).map((name) => `${FAMILY_SCRIPT_REFERENCE_BLOB_DIR}/${name}`) : [];
  for (const path of present) if (!wanted.has(path)) problems.push(`${path} is not named by the reference`);
  if (problems.length) {
    console.error(`family script reference check FAILED at catalog pin ${sha.slice(0, 7)}:\n- ${problems.join("\n- ")}\nRun: node scripts/refresh-family-script-reference.mjs`);
    process.exit(1);
  }
  console.log(`family script reference current: ${counts}`);
} else {
  mkdirSync(blobDir, { recursive: true });
  for (const name of readdirSync(blobDir)) if (!wanted.has(`${FAMILY_SCRIPT_REFERENCE_BLOB_DIR}/${name}`)) rmSync(join(blobDir, name), { recursive: true });
  for (const [path, version] of wanted) {
    if (!intact(path, version)) writeFileSync(join(root, path), blobs.get(version.sha256) ?? git(["show", `${version.starter_sha}:${version.source_path}`]));
  }
  writeFileSync(referencePath, contractText);
  console.log(`Refreshed ${FAMILY_SCRIPT_REFERENCE_FILE}: ${counts}`);
}
