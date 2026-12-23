// The family script reference keeps every version starter main had of each
// script (F-253). The script runs as shipped, copied into a synthetic toolkit
// beside a synthetic starter repository.

import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import test from "node:test";
import { pathToFileURL } from "node:url";

import { sha256Hex } from "../src/family-script-reference.mjs";

const ROOT = resolve(new URL("..", import.meta.url).pathname);
const UPSELLS = "src/alpha/assets/js/upsells.js";
const PROMO = "src/alpha/assets/js/promo.js";

function workspace(t) {
  const tmp = realpathSync(mkdtempSync(join(tmpdir(), "family-script-reference-")));
  t.after(() => rmSync(tmp, { recursive: true, force: true }));
  const toolkit = join(tmp, "toolkit");
  const starter = join(tmp, "starter");
  const write = (root, path, text) => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  };
  for (const path of ["scripts/refresh-family-script-reference.mjs", "scripts/starter-templates-path.mjs", "src/family-script-reference.mjs"]) {
    mkdirSync(dirname(join(toolkit, path)), { recursive: true });
    copyFileSync(join(ROOT, path), join(toolkit, path));
  }
  write(toolkit, "contracts/template-brand-contract.alpha.v0.json", "{}\n");
  write(toolkit, "contracts/template-brand-contract.secret.v0.json", "{}\n");
  write(toolkit, "contracts/private-template-sources.json", '{"sources":{"secret":{}}}\n');
  mkdirSync(starter);
  const git = (...args) => execFileSync("git", ["-C", starter, "-c", "user.name=fixture", "-c", "user.email=fixture@example.test", ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
  git("init", "-q", "-b", "main");
  write(starter, "_data/campaigns.json", '{"alpha":{"sdk_version":"0.5.3"},"secret":{"sdk_version":"0.5.3"}}\n');
  write(starter, "src/secret/assets/js/upsells.js", "private();\n");
  const commit = (files) => {
    for (const [path, text] of Object.entries(files)) {
      if (text === null) git("rm", "-q", path);
      else write(starter, path, text);
    }
    git("add", "-A");
    git("commit", "-q", "-m", "change");
    return git("rev-parse", "HEAD");
  };
  const run = (pin, { templates = starter, args = [] } = {}) => {
    write(toolkit, "contracts/commerce-surface-catalog.json", JSON.stringify({ _synced_from_sha: pin, families: { alpha: {}, secret: {} } }));
    return spawnSync(process.execPath, [join(toolkit, "scripts/refresh-family-script-reference.mjs"), ...args], { encoding: "utf8", env: { ...process.env, STARTER_TEMPLATES_PATH: templates } });
  };
  return { tmp, starter, git, commit, run, file: join(toolkit, "contracts/family-script-reference.v0.json"), blobDir: join(toolkit, "contracts/family-script-reference") };
}

const version = (text, starterSha) => ({ sha256: sha256Hex(text), starter_sha: starterSha });
const blobNames = (...texts) => texts.map((text) => `${sha256Hex(text)}.js.txt`).sort();

test("a refresh appends every version starter main had since the last pin, each with its commit, and drops none", (t) => {
  const { git, commit, run, file, blobDir } = workspace(t);
  const first = commit({ [UPSELLS]: "v1();\n", [PROMO]: "promo();\n" });
  assert.equal(run(first).status, 0);
  const second = commit({ [UPSELLS]: "v2();\n" });
  // main never had the branch's draft: only the merge changed main.
  git("switch", "-q", "-c", "branch");
  commit({ [UPSELLS]: "draft();\n" });
  commit({ [UPSELLS]: "v3();\n" });
  git("switch", "-q", "main");
  git("merge", "-q", "--no-ff", "-m", "merge", "branch");
  const merge = git("rev-parse", "HEAD");
  const pin = commit({ [PROMO]: null });

  const refreshed = run(pin);
  assert.equal(refreshed.status, 0, refreshed.stderr);
  const text = readFileSync(file, "utf8");
  const { source, families } = JSON.parse(text);
  assert.equal(source.sha, pin);
  assert.deepEqual(Object.keys(families), ["alpha"], "a private family is never bundled");
  assert.deepEqual(families.alpha.scripts, [
    { built_path: "js/upsells.js", source_path: UPSELLS, sha256: sha256Hex("v3();\n"), bytes: 6, lines: 1, versions: [version("v1();\n", first), version("v2();\n", second), version("v3();\n", merge)] },
  ]);
  assert.deepEqual(families.alpha.retired_scripts, [{ built_path: "js/promo.js", source_path: PROMO, versions: [version("promo();\n", first)] }]);
  assert.deepEqual(readdirSync(blobDir).sort(), blobNames("v1();\n", "v2();\n", "v3();\n", "promo();\n"));
  assert.equal(run(pin, { args: ["--check"] }).status, 0);

  // A missing blob fails the check, and a refresh restores it from its commit.
  rmSync(join(blobDir, `${sha256Hex("v1();\n")}.js.txt`));
  assert.equal(run(pin, { args: ["--check"] }).status, 1);
  assert.equal(run(pin).status, 0);
  assert.equal(readFileSync(join(blobDir, `${sha256Hex("v1();\n")}.js.txt`), "utf8"), "v1();\n");

  // A reference that recorded only its own pin is backfilled from the family's
  // first commit, and reads the same as one refreshed all along.
  const pinOnly = JSON.parse(text);
  delete pinOnly.families.alpha.retired_scripts;
  delete pinOnly.families.alpha.scripts[0].versions;
  writeFileSync(file, JSON.stringify(pinOnly));
  rmSync(blobDir, { recursive: true });
  assert.equal(run(pin, { args: ["--check"] }).status, 1);
  assert.equal(run(pin).status, 0);
  assert.equal(readFileSync(file, "utf8"), text);
  assert.deepEqual(readdirSync(blobDir).sort(), blobNames("v1();\n", "v2();\n", "v3();\n", "promo();\n"));
});

test("a shallow starter checkout is refused by a refresh that needs history, and is enough to check a current reference", (t) => {
  const { tmp, starter, commit, run, file } = workspace(t);
  assert.equal(run(commit({ [UPSELLS]: "v1();\n" })).status, 0);
  commit({ [UPSELLS]: "v2();\n" });
  const pin = commit({ [UPSELLS]: "v3();\n" });
  const shallow = join(tmp, "shallow");
  execFileSync("git", ["clone", "-q", "--depth=1", pathToFileURL(starter).href, shallow], { stdio: "ignore" });
  const before = readFileSync(file, "utf8");
  const refused = run(pin, { templates: shallow });
  assert.notEqual(refused.status, 0, "v2 would be missing from the reference");
  assert.match(refused.stderr, /shallow/);
  assert.equal(readFileSync(file, "utf8"), before);
  assert.equal(run(pin).status, 0);
  const checked = run(pin, { templates: shallow, args: ["--check"] });
  assert.equal(checked.status, 0, checked.stderr);
});
