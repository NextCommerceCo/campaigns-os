// Cross-page campaign identity (#301).
//
// Every page of a built campaign tells the Campaign Cart SDK which campaign it
// belongs to through three signals, and the SDK reads each of them per page
// with no cross-page reconciliation:
//
//   API key      <meta name="next-api-key"> beats window.nextConfig.apiKey
//                (inline, or in the config.js the page loads). Selects the
//                campaign whose packages, prices and orders the page acts on.
//                SDK 0.5 also reads data-campaign on its loader <script>, and
//                that beats both (0.5 loader-script.md).
//   next-funnel  <meta name="next-funnel">. Attributed onto the order. On
//                0.5, data-funnel on the loader <script> names it first.
//   setAttribution({ funnel })  A script call that overrides the funnel tag.
//
// The failure this module gates is a page borrowed from another funnel: a
// copied upsell or receipt page that still carries the other campaign's API
// key, funnel tag, or setAttribution call. Nothing else notices. The SDK binds
// each page happily, the build succeeds, the page renders, and the order is
// created against (or attributed to) the wrong campaign. It has shipped twice
// and been written up as advice both times; advice is not a gate.
//
// Hence a static blocker over built output that asserts CONSISTENCY only:
//
//   - every API key observed anywhere in the campaign is the same key;
//   - every next-funnel meta is the same value, and once any page carries one,
//     every page that declares a next-page-type (so the SDK is bootstrapped on
//     it) carries one too;
//   - every setAttribution({ funnel }) agrees with the next-funnel of the page
//     that calls it.
//
// Presence is deliberately NOT asserted. Whether a checkout page must call
// setAttribution is a separate question (the SDK reads ?funnel=, then the
// remembered funnel, then the tag, and the platform fills the campaign name
// when the tag is absent), and a campaign whose pages carry no key at all is a
// different defect with its own check.
//
// Not waivable. The two values in a finding cannot both be right, so there is
// no bounded human decision to record — the fix is a one-line edit, and the
// message names the two files and the two values so it is exactly that.
//
// Pure: callers read the built HTML and the local scripts each page loads and
// hand them in. Nothing here touches the filesystem, so the packet doctor path
// and the built-site-only path (`doctor --built`) drive the same evaluator.

import { DEMO_CAMPAIGN_KEY_FIX, demoBoundPageMessage, isDemoCampaignKey, isStarterFamilyDemoKey } from "./demo-campaign-keys.mjs";

export const CAMPAIGN_IDENTITY = "built_output.campaign_identity";

// Finding kinds, each with its own issue code under the gate id.
export const CAMPAIGN_IDENTITY_KINDS = Object.freeze({
  api_key_drift: `${CAMPAIGN_IDENTITY}.api_key_drift`,
  api_key_mismatch: `${CAMPAIGN_IDENTITY}.api_key_mismatch`,
  demo_key_bound: `${CAMPAIGN_IDENTITY}.demo_key_bound`,
  funnel_drift: `${CAMPAIGN_IDENTITY}.funnel_drift`,
  funnel_missing: `${CAMPAIGN_IDENTITY}.funnel_missing`,
  attribution_drift: `${CAMPAIGN_IDENTITY}.attribution_drift`,
});

const HTML_COMMENT = /<!--[\s\S]*?-->/g;
const INLINE_SCRIPT = /<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi;
const SET_ATTRIBUTION_FUNNEL = /setAttribution\s*\(\s*\{[^}]*?\bfunnel\s*:\s*(["'`])([^"'`]*)\1/g;

// A page that is a parked copy rather than a served page: `checkout-backup-2`,
// `upsell-old`, `old-receipt`. The issue names `*-backup-*` and `*-old-*`; the
// segment-anchored form also catches the marker at either end of a segment so
// `upsell-old/` and `old-upsell/` are both skipped, while `bold-claims/` and
// `holdout/` are not. Skipped pages are reported, never silently dropped.
const PARKED_SEGMENT = /(^|-)(backup|old)(-|$)/i;

export function isParkedPage(routeOrFile) {
  const value = String(routeOrFile || "").replace(/\\/g, "/").replace(/\/index\.html?$/i, "").replace(/\.html?$/i, "");
  return value.split("/").some((segment) => PARKED_SEGMENT.test(segment));
}

function metaContent(html, name) {
  const tag = new RegExp(`<meta\\b(?=[^>]*\\bname=["']${name}["'])([^>]*)>`, "i").exec(html);
  if (!tag) return null;
  const content = /\bcontent=["']([^"']*)["']/i.exec(tag[1]);
  return content ? content[1].trim() : "";
}

// An attribute of the page's Campaign Cart loader <script> (data-campaign,
// data-funnel: SDK 0.5), or null. Only a script whose src is the loader is
// read; a 0.4.x loader carries neither attribute.
const LOADER_SCRIPT_TAG = /<script\b(?=[^>]*\bsrc\s*=\s*["'][^"']*campaign-cart[^"']*\/dist\/loader(?:\.min)?\.js[^"']*["'])([^>]*)>/i;
function loaderAttribute(html, name) {
  const tag = LOADER_SCRIPT_TAG.exec(html);
  if (!tag) return null;
  const value = new RegExp(`(?:^|\\s)${name}\\s*=\\s*(["'])([^"']*)\\1`, "i").exec(tag[1]);
  return value ? value[2].trim() : null;
}

function hasSrcAttribute(attrs) {
  return /(?:^|\s)src\s*=/i.test(attrs || "");
}

/**
 * The `src` of every external `<script>` on a page, in document order, with
 * HTML comments stripped first so a commented-out loader is not followed.
 * The caller resolves and reads them (that needs the filesystem) and hands
 * them back as `page.scripts[]`.
 */
export function externalScriptSources(html) {
  const source = String(html || "").replace(HTML_COMMENT, "");
  return [...source.matchAll(/<script\b[^>]*\bsrc=["']([^"']+)["'][^>]*>/gi)].map((match) => match[1]);
}

/**
 * Inline `<script>` bodies of a page, in document order. External scripts are
 * the caller's to resolve (they need the filesystem); they arrive as
 * `page.scripts[]`.
 */
export function inlineScriptBodies(html) {
  const source = String(html || "").replace(HTML_COMMENT, "");
  const bodies = [];
  for (const match of source.matchAll(INLINE_SCRIPT)) {
    if (hasSrcAttribute(match[1])) continue;
    if (match[2].trim()) bodies.push(match[2]);
  }
  return bodies;
}

// Walk a JS object literal from its opening brace and return the string value
// of a given key at depth 1, skipping strings, template literals and comments
// so a commented-out `apiKey: "your-api-key"` or a nested
// `googleMaps: { apiKey: "" }` (both present in the starter config.js) cannot
// be read as the campaign key. Returns null when the key is absent or its
// value is not a plain string literal (a computed value is not something a
// static check can compare).
function depthOneStringValue(js, openIndex, key) {
  let depth = 0;
  let i = openIndex;
  const n = js.length;
  // Sticky, so a test at position i reads from i without slicing the source.
  const keyPattern = new RegExp(`(?:${key}|["']${key}["'])\\s*:\\s*(["'\`])((?:\\\\.|(?!\\1)[^\\\\])*)\\1`, "y");
  const identifier = /[A-Za-z0-9_$]*/y;
  const tryKey = (at) => {
    keyPattern.lastIndex = at;
    const hit = keyPattern.exec(js);
    return hit ? hit[2] : null;
  };
  while (i < n) {
    const ch = js[i];
    const next = js[i + 1];
    if (ch === "/" && next === "/") {
      const end = js.indexOf("\n", i);
      i = end === -1 ? n : end + 1;
      continue;
    }
    if (ch === "/" && next === "*") {
      const end = js.indexOf("*/", i + 2);
      i = end === -1 ? n : end + 2;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === "`") {
      // At depth 1 a string may be the quoted key itself; test before skipping.
      if (depth === 1) {
        const value = tryKey(i);
        if (value != null) return value;
      }
      i += 1;
      while (i < n && js[i] !== ch) {
        if (js[i] === "\\") i += 1;
        i += 1;
      }
      i += 1;
      continue;
    }
    if (ch === "{") {
      depth += 1;
      i += 1;
      continue;
    }
    if (ch === "}") {
      depth -= 1;
      if (depth <= 0) return null;
      i += 1;
      continue;
    }
    if (/[A-Za-z_$]/.test(ch)) {
      // An identifier: test it as the key once (at depth 1, and only when it
      // starts a word) and then step past the whole identifier in one jump
      // rather than re-testing at every character inside it.
      if (depth === 1 && (i === 0 || !/[A-Za-z0-9_$.]/.test(js[i - 1]))) {
        const value = tryKey(i);
        if (value != null) return value;
      }
      identifier.lastIndex = i;
      identifier.exec(js);
      i = Math.max(identifier.lastIndex, i + 1);
      continue;
    }
    i += 1;
  }
  return null;
}

/**
 * Every campaign API key a script text declares, with the spelling it used.
 *
 *   window.nextConfig = { apiKey: "…" }      -> "nextConfig.apiKey"
 *   window.nextConfig.apiKey = "…"           -> "nextConfig.apiKey"
 *   nextCampaign.config({ apiKey: "…" })     -> "nextCampaign.config apiKey" (legacy)
 */
export function collectScriptApiKeys(js) {
  const source = String(js || "");
  const keys = [];
  for (const match of source.matchAll(/\bnextConfig\s*=\s*\{/g)) {
    const value = depthOneStringValue(source, match.index + match[0].length - 1, "apiKey");
    if (value != null) keys.push({ source: "nextConfig.apiKey", value: value.trim() });
  }
  for (const match of source.matchAll(/\bnextConfig\s*\.\s*apiKey\s*=\s*(["'`])((?:\\.|(?!\1)[^\\])*)\1/g)) {
    keys.push({ source: "nextConfig.apiKey", value: match[2].trim() });
  }
  for (const match of source.matchAll(/\bnextCampaign\s*\.\s*config\s*\(\s*\{/g)) {
    const value = depthOneStringValue(source, match.index + match[0].length - 1, "apiKey");
    if (value != null) keys.push({ source: "nextCampaign.config apiKey", value: value.trim() });
  }
  return keys;
}

export function collectSetAttributionFunnels(js) {
  return [...String(js || "").matchAll(SET_ATTRIBUTION_FUNNEL)].map((match) => match[2].trim());
}

/**
 * The identity signals one built page carries.
 *
 * @param {{ page_id: string, file?: string|null, content: string,
 *   scripts?: Array<{ src: string, file?: string|null, content: string }> }} page
 */
export function collectPageIdentity(page) {
  const html = String(page?.content || "");
  const stripped = html.replace(HTML_COMMENT, "");
  // Normalized once: an empty content="" is "no meta", here and on the record.
  const apiKeyMeta = metaContent(stripped, "next-api-key") || null;
  const loaderCampaign = loaderAttribute(stripped, "data-campaign") || null;
  const apiKeys = [];
  if (loaderCampaign) apiKeys.push({ source: "loader data-campaign", where: page.file || page.page_id, value: loaderCampaign });
  if (apiKeyMeta) apiKeys.push({ source: 'meta name="next-api-key"', where: page.file || page.page_id, value: apiKeyMeta });
  const attributions = [];

  for (const body of inlineScriptBodies(html)) {
    for (const key of collectScriptApiKeys(body)) apiKeys.push({ ...key, source: `inline ${key.source}`, where: page.file || page.page_id });
    for (const funnel of collectSetAttributionFunnels(body)) attributions.push({ where: page.file || page.page_id, value: funnel });
  }
  for (const script of Array.isArray(page?.scripts) ? page.scripts : []) {
    const where = script.file || script.src;
    for (const key of collectScriptApiKeys(script.content)) apiKeys.push({ ...key, source: `${script.src} ${key.source}`, where });
    for (const funnel of collectSetAttributionFunnels(script.content)) attributions.push({ where, value: funnel });
  }

  return {
    page_id: page.page_id,
    file: page.file || null,
    api_key_meta: apiKeyMeta,
    api_keys: apiKeys,
    funnel: loaderAttribute(stripped, "data-funnel") || metaContent(stripped, "next-funnel"),
    page_type: metaContent(stripped, "next-page-type"),
    attributions,
  };
}

function quote(value) {
  return value == null ? "(none)" : `"${value}"`;
}

function gateBase(subject) {
  return {
    id: CAMPAIGN_IDENTITY,
    scope: CAMPAIGN_IDENTITY,
    waivable: false,
    subject: subject && typeof subject === "object" ? subject : {},
    waiver: null,
  };
}

/**
 * Evaluate cross-page campaign identity over built pages.
 *
 * A page marked `spec_page: false` is built output that no CampaignSpec page
 * builds to. It is still scanned, because it is still served, but a finding
 * that names it says so: such a file is usually left in `_site/` by an earlier
 * build, or built from an HTML file copied into the source, and the repair is
 * to remove it, not to retag it. Both are page-kit 0.2.x behaviour (no
 * `_site/` pruning; a design export's `index.html` under `assets/` builds as
 * a page). 0.3.0 cleans `_site/<slug>/` and ignores `.html` under `assets/`,
 * so there a stray is a source page no spec page claims.
 *
 * @param {{ subject: object, pages: Array<{ page_id: string, route?: string|null,
 *   file?: string|null, content: string, spec_page?: boolean,
 *   scripts?: Array<{ src: string, file?: string|null, content: string }> }> }} input
 */
export function evaluateCampaignIdentity({ subject, pages = [], expectedApiKey = null, refuseDemoKeys = false, allowStarterFamilySlug = null } = {}) {
  const all = Array.isArray(pages) ? pages : [];
  const skipped = all
    .filter((page) => isParkedPage(page.route ?? page.file ?? page.page_id))
    .map((page) => page.file || page.page_id);
  const scanned = all.filter((page) => !isParkedPage(page.route ?? page.file ?? page.page_id));

  if (scanned.length === 0) {
    return {
      ...gateBase(subject),
      status: "not_applicable",
      code: `${CAMPAIGN_IDENTITY}.not_applicable`,
      reason: "No built page was available to scan; campaign identity becomes mandatory once pages are built.",
      findings: [],
      pages_scanned: 0,
      pages_skipped: skipped,
      identity: null,
      required_actions: [],
    };
  }

  const identities = scanned.map(collectPageIdentity);
  const findings = [];

  // 1. API key: every observed key, from every source on every page, is one
  //    value. Meta and config are compared together on purpose: a page whose
  //    meta names one campaign while its config.js names another is drift
  //    inside a single page, and the SDK's precedence rule only hides it.
  const keyObservations = identities.flatMap((identity) => identity.api_keys.map((key) => ({ page_id: identity.page_id, page_file: identity.file || identity.page_id, ...key })));
  const firstKey = keyObservations[0] || null;
  for (const observation of keyObservations.slice(1)) {
    if (observation.value === firstKey.value) continue;
    findings.push({
      kind: "api_key_drift",
      code: CAMPAIGN_IDENTITY_KINDS.api_key_drift,
      a: { page_id: firstKey.page_id, file: firstKey.where, source: firstKey.source, value: firstKey.value },
      b: { page_id: observation.page_id, file: observation.where, source: observation.source, value: observation.value },
      evidence: `API key differs across pages: ${firstKey.where} has ${quote(firstKey.value)} (${firstKey.source}) but ${observation.where} has ${quote(observation.value)} (${observation.source}).`,
      message: `API key differs across pages: ${firstKey.where} has ${quote(firstKey.value)} (${firstKey.source}) but ${observation.where} has ${quote(observation.value)} (${observation.source}). One of these pages was borrowed from another campaign; make both name the same key.`,
    });
    break; // one finding per kind names the first pair; the rest follow from the same edit
  }
  const wrongKeys = new Map();
  // A demo key as the expected key is refused on its own (campaign.api_key_demo);
  // comparing pages against it would tell the operator to copy it into them.
  if (expectedApiKey?.key && !isDemoCampaignKey(expectedApiKey.key)) {
    for (const observation of keyObservations) {
      if (observation.value === expectedApiKey.key) continue;
      if (!wrongKeys.has(observation.value)) wrongKeys.set(observation.value, new Map());
      const sources = wrongKeys.get(observation.value);
      const sourceId = `${observation.where}\u0000${observation.source}`;
      if (!sources.has(sourceId)) sources.set(sourceId, { file: observation.where, source: observation.source, pages: new Set() });
      sources.get(sourceId).pages.add(observation.page_file);
    }
  }
  // A page bound to a starter-template demo key runs against NEXT's demo
  // campaign (#701). Packet doctor and `doctor --built` refuse it on merchant
  // pages; a raw starter family render (`_site/<family>/`) carries its own
  // family's demo key on purpose. When every wrong key is a demo key, this
  // finding is the whole story and the mismatch below is not repeated.
  const demoObservations = refuseDemoKeys
    ? keyObservations.filter((observation) => isDemoCampaignKey(observation.value) && !isStarterFamilyDemoKey(observation.value, allowStarterFamilySlug))
    : [];
  if (demoObservations.length) {
    const files = [...new Set(demoObservations.map((observation) => observation.where))];
    const first = demoObservations[0];
    const named = files.length > 2 ? `${files.slice(0, -1).join(", ")}, and ${files.at(-1)}` : files.join(" and ");
    const message = demoBoundPageMessage(named);
    findings.push({
      kind: "demo_key_bound",
      code: CAMPAIGN_IDENTITY_KINDS.demo_key_bound,
      a: { page_id: null, file: "contracts/demo-campaign-keys.v0.json", value: first.value },
      b: { page_id: first.page_id, file: first.where, source: first.source, value: first.value },
      evidence: message.slice(0, message.indexOf(". ") + 1),
      message,
    });
    for (const value of new Set(demoObservations.map((observation) => observation.value))) wrongKeys.delete(value);
  }
  const wrongSourceFiles = [...new Set([...wrongKeys.values()].flatMap((sources) => [...sources.values()].map((source) => source.file)))];
  if (wrongKeys.size) {
    const firstWrong = keyObservations.find((observation) => wrongKeys.has(observation.value));
    const wrongDetails = [...wrongKeys].map(([value, sources]) =>
      `${[...sources.values()].map(({ file, source, pages }) => `${file} (${source}; used by ${[...pages].join(", ")})`).join(" and ")} has ${quote(value)}`,
    ).join("; ");
    findings.push({
      kind: "api_key_mismatch",
      code: CAMPAIGN_IDENTITY_KINDS.api_key_mismatch,
      a: { page_id: null, file: expectedApiKey.source, value: expectedApiKey.key },
      b: { page_id: firstWrong.page_id, file: firstWrong.where, source: firstWrong.source, value: firstWrong.value },
      evidence: `Built API key in ${wrongDetails} differs from the Campaigns API key in ${expectedApiKey.source}.`,
      message: `Built API key in ${wrongDetails} differs from the Campaigns API key ${quote(expectedApiKey.key)} in ${expectedApiKey.source}. Replace the built key in the named source with the campaign's own key, then rebuild.`,
    });
  }

  // 2. next-funnel: one value across pages, and present wherever the SDK is
  //    bootstrapped (a page that declares next-page-type is SDK-bound).
  const funnelPages = identities.filter((identity) => identity.funnel);
  const firstFunnel = funnelPages[0] || null;
  for (const identity of funnelPages.slice(1)) {
    if (identity.funnel === firstFunnel.funnel) continue;
    findings.push({
      kind: "funnel_drift",
      code: CAMPAIGN_IDENTITY_KINDS.funnel_drift,
      a: { page_id: firstFunnel.page_id, file: firstFunnel.file || firstFunnel.page_id, value: firstFunnel.funnel },
      b: { page_id: identity.page_id, file: identity.file || identity.page_id, value: identity.funnel },
      evidence: `next-funnel differs across pages: ${firstFunnel.file || firstFunnel.page_id} has ${quote(firstFunnel.funnel)} but ${identity.file || identity.page_id} has ${quote(identity.funnel)}.`,
      message: `next-funnel differs across pages: ${firstFunnel.file || firstFunnel.page_id} has ${quote(firstFunnel.funnel)} but ${identity.file || identity.page_id} has ${quote(identity.funnel)}. Orders from the second page attribute to the other funnel; set the same <meta name="next-funnel"> on both.`,
    });
    break;
  }
  //    "Missing" is judged against the campaign, not in the abstract: a
  //    campaign that tags no page at all is consistent (the platform fills the
  //    campaign name when the tag is absent), and blocking it would be the
  //    presence assertion this check deliberately does not make. Once ANY
  //    page carries the tag, an SDK-bound page without it attributes its
  //    orders differently from the rest, which is drift.
  //    One finding, like the other kinds: the repair is the same edit on every
  //    untagged page, and a run should not be dominated by it repeated N times.
  if (firstFunnel) {
    for (const identity of identities) {
      if (identity.funnel || !identity.page_type) continue;
      findings.push({
        kind: "funnel_missing",
        code: CAMPAIGN_IDENTITY_KINDS.funnel_missing,
        a: { page_id: identity.page_id, file: identity.file || identity.page_id, value: null },
        b: { page_id: firstFunnel.page_id, file: firstFunnel.file || firstFunnel.page_id, value: firstFunnel.funnel },
        evidence: `${identity.file || identity.page_id} declares next-page-type=${quote(identity.page_type)} but no <meta name="next-funnel">, while ${firstFunnel.file || firstFunnel.page_id} carries ${quote(firstFunnel.funnel)}.`,
        message: `${identity.file || identity.page_id} declares next-page-type=${quote(identity.page_type)} but no <meta name="next-funnel">, while ${firstFunnel.file || firstFunnel.page_id} carries ${quote(firstFunnel.funnel)}. Orders from the untagged page attribute differently from the rest; add the same next-funnel meta.`,
      });
      break;
    }
  }

  // 3. setAttribution({ funnel }) agrees with the page's own tag. A page with
  //    no tag of its own is held to the campaign's tag (the one every other
  //    page agrees on) so a borrowed script on an untagged page still fails.
  for (const identity of identities) {
    const expected = identity.funnel || (firstFunnel ? firstFunnel.funnel : null);
    if (!expected) continue;
    const expectedWhere = identity.funnel ? identity.file || identity.page_id : firstFunnel.file || firstFunnel.page_id;
    for (const attribution of identity.attributions) {
      if (attribution.value === expected) continue;
      findings.push({
        kind: "attribution_drift",
        code: CAMPAIGN_IDENTITY_KINDS.attribution_drift,
        // a is the page the expected tag came from: this page's own tag, or,
        // when it has none, the campaign's first tagged page.
        a: { page_id: identity.funnel ? identity.page_id : firstFunnel.page_id, file: expectedWhere, value: expected },
        b: { page_id: identity.page_id, file: attribution.where, value: attribution.value },
        evidence: `setAttribution({ funnel: ${quote(attribution.value)} }) in ${attribution.where} disagrees with next-funnel ${quote(expected)} in ${expectedWhere}.`,
        message: `setAttribution({ funnel: ${quote(attribution.value)} }) in ${attribution.where} disagrees with next-funnel ${quote(expected)} in ${expectedWhere}. The call overrides the tag, so orders attribute to ${quote(attribution.value)}; change the call to ${quote(expected)} or remove it.`,
      });
    }
  }

  const strayFiles = new Map(scanned
    .filter((page) => page.spec_page === false)
    .map((page) => [page.page_id, page.file || page.page_id]));
  for (const finding of findings) {
    const stray = [...new Set([finding.a?.page_id, finding.b?.page_id]
      .filter((pageId) => strayFiles.has(pageId))
      .map((pageId) => strayFiles.get(pageId)))];
    if (!stray.length) continue;
    finding.stray_files = stray;
    // The stray is the repair, whichever side of the finding it is on, so it
    // leads, and the drift it causes follows as evidence only. The finding's
    // own instruction (retag, or add a missing tag to a real page) is dropped:
    // that edit would land on the wrong file.
    const named = stray.length > 2 ? `${stray.slice(0, -1).join(", ")}, and ${stray.at(-1)}` : stray.join(" and ");
    finding.message = `${named} ${stray.length === 1 ? "is" : "are"} not the built page of any CampaignSpec page: built output left by an earlier build, or an HTML file copied into the source (on page-kit 0.2.x a design export's index.html under assets/ builds as its own page). Remove the source file if there is one, delete the built file, then rebuild and record the build again; do not retag either page. What it causes: ${finding.evidence}`;
  }

  // evidence is the message's first sentence, kept apart only so a stray
  // repair can quote it without the finding's own instruction.
  for (const finding of findings) delete finding.evidence;

  const identity = {
    api_key: firstKey ? firstKey.value : null,
    api_key_source: firstKey ? firstKey.source : null,
    funnel: firstFunnel ? firstFunnel.funnel : null,
  };

  if (findings.length === 0) {
    return {
      ...gateBase(subject),
      status: "pass",
      code: `${CAMPAIGN_IDENTITY}.pass`,
      reason: `All ${scanned.length} built page(s) agree on campaign identity (API key ${identity.api_key ? "present" : "not declared"}, next-funnel ${quote(identity.funnel)}).`,
      findings: [],
      pages_scanned: scanned.length,
      pages_skipped: skipped,
      identity,
      required_actions: [],
    };
  }

  return {
    ...gateBase(subject),
    status: "blocked",
    code: CAMPAIGN_IDENTITY,
    // Short on purpose; the per-edit prose is findings[].message, which is
    // what each doctor error carries. A reason that concatenates them is
    // truncated by every single-line renderer.
    reason: `${findings.length} campaign identity ${findings.every((finding) => finding.kind === "api_key_mismatch") ? "API key mismatch" : "drift"} finding(s) across ${scanned.length} built page(s) (${[...new Set(findings.map((finding) => finding.kind))].join(", ")}); see findings[] for the sources and values to repair.`,
    findings,
    pages_scanned: scanned.length,
    pages_skipped: skipped,
    identity,
    required_actions: [
      {
        id: "repair_identity",
        kind: "edit",
        command: null,
        description: findings.map((finding) => finding.kind === "api_key_mismatch"
          ? `Replace the built key in ${wrongSourceFiles.join(", ")} with the campaign's key, then rebuild.`
          : finding.kind === "demo_key_bound"
            ? DEMO_CAMPAIGN_KEY_FIX
            : `Make every page name the same campaign: ${finding.b?.file || finding.a.file} (${finding.kind.replace(/_/g, " ")}).`).join(" "),
      },
    ],
  };
}
