#!/usr/bin/env node
// ADR-003 (D5 shape-first): prove the package is registry-ready WITHOUT a
// registry. `npm pack` the package, extract the tarball, and confirm the
// campaign-spec subpath ships its compiled artifact (dist/index.js + .d.ts),
// that the exports map points there, that the bundle is importable and runs,
// and that no source .ts / tests / fixtures leak into the tarball. We extract
// rather than `npm install` the tarball so this stays offline and fast (a full
// install would fetch every dependency from the registry, playwright included).
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, statSync, symlinkSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { checkPackedDocLinks } from "./check-packed-doc-links.mjs";
import { packedTarballName } from "./npm-pack-json.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const fail = (msg) => {
  // Throw so the enclosing finally also cleans expected validation failures.
  throw new Error(`pack check FAILED: ${msg}`);
};

const args = process.argv.slice(2);
if (args.length && (args.length !== 1 || args[0] !== "--skip-prepare")) {
  fail("usage: node scripts/check-pack.mjs [--skip-prepare]");
}
// The full check pipeline already compiled once. Standalone check:pack keeps
// npm's prepare lifecycle, so it still verifies a fresh build from source.
const skipPrepare = args[0] === "--skip-prepare";
const workingDist = ["campaign-spec/dist/index.js", "campaign-spec/dist/index.d.ts"].map((rel) => join(ROOT, rel));
let distMtimeBeforePack = null;
const distBeforePack = new Map();
if (skipPrepare) {
  // --ignore-scripts suppresses all pack hooks, not just prepare. Fail closed
  // if future packaging starts depending on a hook this fast path would omit.
  const scripts = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8")).scripts ?? {};
  const omittedHooks = ["prepack", "postpack"].filter(name => scripts[name]);
  if (omittedHooks.length) fail(`--skip-prepare cannot omit packaging hooks: ${omittedHooks.join(", ")}; use standalone check:pack`);
  // The pipeline's build is the thing under test. Refuse to pack without it
  // rather than let a prepare re-run (below) manufacture one on the way.
  for (const path of workingDist) {
    if (!existsSync(path)) fail(`${path.slice(ROOT.length + 1)} missing from the working tree; --skip-prepare packs the build the pipeline already made`);
  }
  // npm before 11 (pacote < 21) runs the prepare script during `npm pack` even
  // under --ignore-scripts, overwriting the working-tree build on the way.
  // Snapshot the pipeline's build now so the tarball is compared against what
  // the suite actually ran on, and so a re-run is reported rather than hidden.
  for (const path of workingDist) distBeforePack.set(path, readFileSync(path));
  distMtimeBeforePack = statSync(workingDist[0]).mtimeMs;
}

const work = mkdtempSync(join(tmpdir(), "campaigns-os-pack-"));
let tarball;
try {
  // Standalone npm pack refreshes dist; the pipeline opts into its prior build.
  const packed = JSON.parse(
    execFileSync("npm", ["pack", "--json", "--pack-destination", work, ...(skipPrepare ? ["--ignore-scripts"] : [])], { cwd: ROOT, encoding: "utf8" })
  );
  tarball = join(work, packedTarballName(packed));
  execFileSync("tar", ["-xzf", tarball, "-C", work]);
  const pkgRoot = join(work, "package");
  if (skipPrepare) {
    // Honesty of the fast path: what got packed is the build the pipeline
    // already tested, byte for byte, compared against the snapshot taken
    // before npm had any chance to rebuild it.
    for (const [path, before] of distBeforePack) {
      const rel = path.slice(ROOT.length + 1);
      if (!existsSync(join(pkgRoot, rel))) fail(`${rel} missing from tarball`);
      if (!before.equals(readFileSync(join(pkgRoot, rel)))) fail(`packed ${rel} differs from the build the pipeline already made`);
    }
    if (statSync(workingDist[0]).mtimeMs !== distMtimeBeforePack) {
      const npmVersion = execFileSync("npm", ["--version"], { encoding: "utf8" }).trim();
      console.warn(
        `pack check note: npm ${npmVersion} re-ran the prepare script during npm pack despite --ignore-scripts ` +
          `(npm before 11 does not honour it for prepare), so build:spec ran a second time; its output matched the build the pipeline already made. ` +
          `npm 11+ packs the prior build without rebuilding.`,
      );
    }
  }

  // 1. Compiled artifact + types are present.
  const distEntry = join(pkgRoot, "campaign-spec/dist/index.js");
  const distTypes = join(pkgRoot, "campaign-spec/dist/index.d.ts");
  if (!existsSync(distEntry)) fail("campaign-spec/dist/index.js missing from tarball");
  if (!existsSync(distTypes)) fail("campaign-spec/dist/index.d.ts missing from tarball");

  // 2. exports map resolves the subpath to the shipped artifact.
  const pkg = JSON.parse(readFileSync(join(pkgRoot, "package.json"), "utf8"));
  const sub = pkg.exports?.["./campaign-spec"];
  if (sub?.import !== "./campaign-spec/dist/index.js") fail(`exports['./campaign-spec'].import is ${sub?.import}`);
  if (sub?.types !== "./campaign-spec/dist/index.d.ts") fail(`exports['./campaign-spec'].types is ${sub?.types}`);
  // A default/require condition keeps CJS consumers (e.g. require(subpath)) able
  // to resolve it via require(ESM) — without it, a require() call fails to
  // resolve the subpath at all.
  if (!sub?.default && !sub?.require) fail("exports['./campaign-spec'] needs a default/require condition for CJS require() resolution");

  // 3. No dev cruft leaked into the published surface.
  const specFiles = walk(join(pkgRoot, "campaign-spec"));
  const leaked = specFiles.filter(
    (f) => /\.ts$/.test(f) && !/\.d\.ts$/.test(f) || /(^|\/)(test|fixtures)\//.test(f)
  );
  if (leaked.length) fail(`dev files leaked into tarball: ${leaked.slice(0, 8).join(", ")}`);

  // 3b. The rest of the tarball is as lean as files[] and the nested
  // .npmignore files (src/, contracts/fixtures/) promise: no tests beside the
  // sources, no checkers, no examples, none of the check-only fixture
  // directories, and docs/ is exactly the set files[] names — so a lost
  // .npmignore or a files[] edit shows up here rather than on npmjs.com.
  const packedAll = walk(pkgRoot);
  const stray = packedAll.filter((f) =>
    /\.test\.mjs$/.test(f) ||
    /^(scripts|examples)\//.test(f) ||
    /^contracts\/fixtures\/(campaign-specs|expected|legacy-migration|template-residue)\//.test(f)
  );
  if (stray.length) fail(`check-only files leaked into tarball: ${stray.slice(0, 8).join(", ")}`);
  const declaredDocs = pkg.files.filter((entry) => entry.startsWith("docs/")).sort();
  const packedDocs = packedAll.filter((f) => f.startsWith("docs/")).sort();
  if (JSON.stringify(declaredDocs) !== JSON.stringify(packedDocs)) {
    fail(`docs/ in tarball differs from files[]: packed ${packedDocs.length}, declared ${declaredDocs.length}`);
  }
  // Check the extracted package, not the checkout: a valid source link can
  // still strand installed users when its destination was omitted by files[].
  const docLinks = checkPackedDocLinks(pkgRoot, ["README.md", "AGENTS.md", "CONTEXT.md", "CHANGELOG.md", ...packedDocs]);
  if (docLinks.length) fail(`installed documentation links do not resolve:\n${docLinks.join("\n")}`);
  if (pkg.private) fail("package.json is still private: true — npm publish would refuse it");
  if (pkg.dependencies?.playwright) fail("playwright is back in dependencies; it must stay an optionalDependency");
  if (!pkg.optionalDependencies?.playwright) fail("playwright is missing from optionalDependencies");

  // Saved commerce-signature/v1 records must survive installing the tarball
  // without this repository's lockfile. Run the extracted implementation with
  // its bundled parser and decoder; unrelated dependencies come from the checkout.
  for (const [name, version] of [["parse5", "8.1.1"], ["entities", "9.0.0"]]) {
    if (pkg.dependencies[name] !== version) fail(`${name} must be exactly pinned for v1 signatures`);
    if (!pkg.bundledDependencies?.includes(name)) fail(`${name} must be bundled for consumer installs`);
    const bundledManifest = join(pkgRoot, "node_modules", name, "package.json");
    if (!existsSync(bundledManifest)) fail(`${name} is not bundled in the packed tarball`);
    const bundled = JSON.parse(readFileSync(bundledManifest, "utf8"));
    if (bundled.version !== version) fail(`packed ${name} version drifted`);
  }
  const packedRequire = createRequire(join(pkgRoot, "src/change-scope.mjs"));
  const parserPath = packedRequire.resolve("parse5");
  const decoderPath = createRequire(parserPath).resolve("entities/decode");
  for (const [name, resolved] of [["parse5", parserPath], ["entities", decoderPath]]) {
    if (!realpathSync(resolved).startsWith(realpathSync(join(pkgRoot, "node_modules", name)) + sep)) {
      fail(`the packed ${name} resolved outside its bundled directory`);
    }
  }
  // Supply unrelated dependencies offline from the prepared checkout. The
  // parser and its decoder must resolve inside the tarball (checked above),
  // never through this parent fallback. Exercise the shipped implementation.
  symlinkSync(join(ROOT, "node_modules"), join(work, "node_modules"), process.platform === "win32" ? "junction" : "dir");
  const { pageCommerceFacts } = await import(pathToFileURL(join(pkgRoot, "src/change-scope.mjs")).href);
  const frozen = "sha256:b7ef29d46fe19ce25b41a5f3082a244a30e342a62f4233823ce3753b6b9233e5";
  for (const html of [
    '<svg><desc><b data-next-package-id="1">New copy</desc><p>More copy',
    '<template><svg><desc><b data-next-package-id="1">New copy</desc><p>More copy</template>',
  ]) {
    if (pageCommerceFacts(html).signature !== frozen) fail("packed implementation changed a saved commerce-signature/v1");
  }

  // 4. The packed bundle imports and runs (ESM consumer path).
  const mod = await import(distEntry);
  for (const name of ["validateSpec", "normalize", "runRules", "allRules"]) {
    if (typeof mod[name] === "undefined") fail(`packed bundle missing export: ${name}`);
  }
  const violations = mod.validateSpec({});
  if (!Array.isArray(violations) || violations[0]?.ruleId !== "Normalize") {
    fail("packed bundle validateSpec({}) did not behave as expected");
  }

  // 4b. CJS consumer path: the `default` export condition is only useful if
  // `require()` actually resolves the ESM bundle on the running node. require(ESM)
  // is supported on node >=20.19 / >=22.12 (see engines.node). This exercises it
  // for real instead of trusting the condition exists. (Codex review.)
  try {
    const requireFromPack = createRequire(join(pkgRoot, "package.json"));
    const required = requireFromPack(distEntry);
    if (typeof required.validateSpec !== "function") {
      fail("require() of the packed bundle did not expose validateSpec");
    }
  } catch (err) {
    fail(`require() of the packed bundle failed (require(ESM) on node ${process.version}): ${err.message}`);
  }

  // 5. Supported surface ships in the REAL tarball. check-supported-surface.mjs
  // verifies files[] declarations structurally; this closes the gap between
  // declaration and reality (nested .npmignore, npm's mandatory excludes, glob
  // semantics) by asserting against the extracted pack itself. Also covers the
  // bin entry, which nothing above touches.
  const surface = JSON.parse(readFileSync(join(ROOT, "contracts/supported-surface.json"), "utf8"));
  const surfacePaths = [
    ...Object.keys(surface.hashed ?? {}),
    ...(surface.named ?? []),
    ...Object.values(pkg.bin ?? {}),
  ];
  const missingSurface = surfacePaths.filter((p) => !existsSync(join(pkgRoot, p)));
  if (missingSurface.length) {
    fail(`supported-surface files missing from the packed tarball: ${missingSurface.join(", ")}`);
  }

  // 5b. Doctor's family script divergence advisory (#729) reads the bundled
  // family script reference at run time. Load it the way an installed doctor
  // does, through the packed module from the packed tree, and read every blob
  // it names: each read verifies the recorded SHA-256, so a blob dropped or
  // altered by packing fails here. No generated configuration and no private
  // family may ship in it.
  const referenceModule = await import(join(pkgRoot, "src/family-script-reference.mjs"));
  const reference = referenceModule.loadFamilyScriptReference();
  // Compare real paths: on macOS the temp dir sits behind the /var -> /private/var link.
  if (realpathSync(reference.root) !== realpathSync(pkgRoot)) fail(`the packed family script reference resolved outside the tarball: ${reference.root}`);
  const privateFamilies = Object.keys(JSON.parse(readFileSync(join(pkgRoot, "contracts/private-template-sources.json"), "utf8")).sources ?? {});
  let referenceScripts = 0;
  for (const [family, entry] of Object.entries(reference.families ?? {})) {
    if (privateFamilies.includes(family)) fail(`private family ${family} ships in the family script reference`);
    for (const script of referenceModule.familyScriptVersions(entry)) {
      if (script.built_path === "config.js") fail(`generated configuration ${script.source_path} ships in the family script reference`);
      try {
        referenceModule.familyScriptReferenceText(reference, script);
      } catch (err) {
        fail(`family script reference: ${err.message}`);
      }
      referenceScripts += 1;
    }
  }
  if (!referenceScripts) fail("the packed family script reference names no scripts");

  // 6. Bundle-size visibility (Codex: a registry does nothing for bundle size).
  const kb = (statSync(distEntry).size / 1024).toFixed(1);
  console.log(`pack check passed: campaign-spec subpath ships dist (${kb} KB entry), imports clean, surface shipped, no dev cruft`);
} finally {
  rmSync(work, { recursive: true, force: true });
}

function walk(dir, base = dir, out = []) {
  if (!existsSync(dir)) return out;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) walk(full, base, out);
    else out.push(full.slice(base.length + 1));
  }
  return out;
}
