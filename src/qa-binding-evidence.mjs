import { parse as parseHtml } from 'parse5';
import { parse as parseJs } from 'acorn';
import { createPageSourceLoader, resolveCommercialApiKey } from './qa-commercial-parity.mjs';
import { demoBoundPageMessage, isDemoCampaignKey } from './demo-campaign-keys.mjs';
import { HTML_NAMESPACE, baseInEffect, documentBases, endsUnclosed, frozenBaseUrl, parseFailureDiagnostic, scriptKind } from './built-script-syntax.mjs';

export const BINDING_SCHEMA = 'campaigns-os-page-binding/v0';
export const BINDING_LIMITS = Object.freeze({ scripts_per_page: 6, scripts_per_run: 24, script_bytes: 262144, timeout_ms: 5000 });
const SDK = /^https:\/\/cdn\.jsdelivr\.net\/gh\/NextCommerceCo\/campaign-cart@[^/]+\/(?:dist\/(?:index|loader)\.js|public\/loader\.js)(?:\?[^#]*)?$/;
const str = value => typeof value === 'string' && value.length ? value : null;

// The expected credential uses the existing producer resolver. Disagreement
// among authored inputs is still unknown, even where that resolver has priority.
export function expectedBinding(resolved, env = process.env) {
  const spec = resolved.rawSpec || resolved.spec || {};
  const values = [resolved.packet?.campaign?.campaigns_api_key, resolved.packet?.campaign?.api_key,
    spec.campaign?.campaigns_api_key, spec.campaigns_api_key, spec.campaign?.api_key].filter(str);
  const { value: selected, source } = resolveCommercialApiKey(resolved, env);
  if (selected) values.push(selected);
  return { value: selected, source: source || null, conflict: new Set(values).size > 1 };
}

// Auth-free, no redirects, no nested imports/crawl. Reuses the canonical
// streaming byte/deadline/aggregate loader, with a tighter config budget.
export function createBindingScriptLoader({ fetchImpl = globalThis.fetch } = {}) {
  const cache = new Map();
  const loader = createPageSourceLoader({ limits: {
    max_html_bytes: BINDING_LIMITS.script_bytes,
    max_aggregate_html_bytes: BINDING_LIMITS.script_bytes * BINDING_LIMITS.scripts_per_run,
    request_timeout_ms: BINDING_LIMITS.timeout_ms,
  }, fetchImpl: (url, options) => fetchImpl(url, { ...options, redirect: 'manual', credentials: 'omit', headers: { Accept: 'application/javascript' } }) });
  return async (src, pageUrl) => {
    let url;
    try {
      const base = new URL(pageUrl);
      url = new URL(src, base);
      // URL resolution preserves a fragment supplied by src; refuse it before fetch/cache.
      // A path reference such as /config.js does not inherit the page URL fragment.
      if (!['http:', 'https:'].includes(url.protocol) || url.origin !== base.origin || url.username || url.password || url.hash) return { ok: false };
    } catch { return { ok: false }; }
    const key = url.href;
    if (!cache.has(key)) {
      if (cache.size >= BINDING_LIMITS.scripts_per_run) return { ok: false };
      // Do not allow loader exceptions (which may contain URLs/credentials) out.
      cache.set(key, loader({ url: key }).then(source => source.ok ? { ok: true, html: source.html } : { ok: false }, () => ({ ok: false })));
    }
    return cache.get(key);
  };
}

function isConfig(node) {
  return node?.type === 'MemberExpression' && !node.computed && node.object?.name === 'window' && node.property?.name === 'nextConfig';
}
function literalObject(node) {
  if (node?.type === 'Literal') return typeof node.value !== 'object' || node.value === null;
  if (node?.type === 'ArrayExpression') return node.elements.every(literalObject);
  if (node?.type === 'ObjectExpression') return node.properties.every(p => p.type === 'Property' && !p.computed && p.kind === 'init' && !p.method && !p.shorthand && literalObject(p.value));
  return false;
}
function declarations(text, { module = false } = {}) {
  // Only whole, unconditional literal assignments are accepted. No evaluation,
  // constant propagation, getters, spreads, callbacks, aliases, or branch guesses.
  // A script that does not parse is not dynamic: the browser throws on it and
  // nothing in it runs. It is its own state, reported with its position (#480).
  let ast;
  try { ast = parseJs(text, { ecmaVersion: 'latest', sourceType: module ? 'module' : 'script', locations: true }); }
  // The message is a fixed category: acorn echoes source text into some.
  catch (error) { return { values: [], dynamic: false, unparsable: parseFailureDiagnostic(error) }; }
  const values = [];
  let dynamic = false;
  for (const statement of ast.body) {
    if (statement.type === 'EmptyStatement' || statement.directive) continue;
    const assignment = statement.expression;
    if (statement.type !== 'ExpressionStatement' || assignment?.type !== 'AssignmentExpression' || assignment.operator !== '=') { dynamic = true; continue; }
    if (isConfig(assignment.left) && assignment.right.type === 'ObjectExpression' && literalObject(assignment.right)) {
      const keys = assignment.right.properties.filter(p => (p.key.name ?? p.key.value) === 'apiKey');
      if (keys.length !== 1 || typeof keys[0].value.value !== 'string') dynamic = true;
      else values.push(keys[0].value.value);
    } else if (assignment.left?.type === 'MemberExpression' && !assignment.left.computed && isConfig(assignment.left.object) && assignment.left.property.name === 'apiKey' && assignment.right.type === 'Literal' && typeof assignment.right.value === 'string') {
      values.push(assignment.right.value);
    } else dynamic = true;
  }
  return { values, dynamic };
}

// A path for a script, for findings: never a full URL, query or fragment. A
// script served from another origin keeps its host, so same-named files on two
// CDNs stay distinguishable.
function scriptPath(src, pageUrl) {
  try {
    const url = new URL(src, pageUrl);
    let pageOrigin = null;
    try { pageOrigin = new URL(pageUrl).origin; } catch {}
    return pageOrigin && url.origin !== pageOrigin ? `${url.host}${url.pathname}` : url.pathname;
  } catch { return null; }
}

// `parseFailures`, when given, receives one record per page script that does
// not parse ({ source_kind, script, line, column, message }). It is kept off
// the page-binding evidence, whose shape is a closed contract; the caller
// reports it as its own assertion.
// `demoBound`, when given, receives the source kinds that declared a
// starter-template demo campaign key (#701). Like parseFailures it is kept off
// the closed page-binding evidence; the caller reports it as its own blocker.
export async function observeBinding({ source, page, expected, scriptLoader, parseFailures = null, demoBound = null }) {
  const kinds = new Set();
  const result = (outcome, reason) => ({ schema_version: BINDING_SCHEMA, observation: 'static_declaration',
    outcome, reason, source_kinds: [...kinds].sort(), identity: 'not_verified' });
  if (!source?.ok) return result('unknown', 'page_unavailable');
  let pageUrl = page.url;
  if (source.final_url) {
    try {
      const final = new URL(source.final_url);
      if (final.origin !== new URL(page.url).origin) return result('unknown', 'page_unavailable');
      pageUrl = final.href;
    } catch { return result('unknown', 'page_unavailable'); }
  }
  const values = [];
  // The source kinds whose declared value is a demo key, kept per value so an
  // operator is sent only to the source to repair.
  const demoKinds = new Set();
  const declare = (value, kind) => { values.push(value); if (isDemoCampaignKey(value)) demoKinds.add(kind); };
  const scripts = [];
  let dynamic = false;
  let bases = [];
  const walk = node => {
    const attrs = Object.fromEntries((node.attrs || []).map(a => [a.name, a.value]));
    if (node.tagName === 'base' || Object.entries(attrs).some(([name, value]) => /^on/i.test(name) || /^\s*javascript:/i.test(value))) dynamic = true;
    if (node.tagName === 'meta' && attrs.name === 'next-api-key') { declare(attrs.content ?? '', 'meta'); kinds.add('meta'); }
    // Each script keeps the <base href> in effect when the parser prepares it
    // at its end tag (see baseInEffect; #502).
    // Only an HTML-namespace <script> loads `src`. An SVG script runs from
    // href / xlink:href or its inline text, which this static read does not
    // model: it is not fetched and leaves the binding dynamic.
    // A script the file ends inside never reaches its end tag, so the parser
    // never prepares it: the browser neither fetches nor runs it (#515).
    if (node.tagName === 'script' && node.namespaceURI !== HTML_NAMESPACE) dynamic = true;
    else if (node.tagName === 'script' && !endsUnclosed(node)) scripts.push({ attrs, base: baseInEffect(bases, node), text: (node.childNodes || []).map(n => n.value || '').join('') });
    // parse5 keeps template content separate; it is inert, as is noscript at boot.
    if (node.tagName !== 'noscript') for (const child of node.childNodes || []) walk(child);
  };
  try {
    const document = parseHtml(source.html, { sourceCodeLocationInfo: true });
    bases = documentBases(document);
    walk(document);
  } catch { return result('unknown', 'dynamic_unresolved'); }
  // A script src resolves against the base in effect when the script is
  // prepared: the frozen base URL of that <base href>, where a
  // data:, javascript: or unparsable base falls back to the page URL (HTML
  // "set the frozen base URL"), else the page URL. The loader still scopes
  // the result to the page origin, so a cross-origin base leaves those
  // scripts unavailable.
  const scriptRef = (src, base) => { try { return new URL(src, frozenBaseUrl(base, pageUrl)).href; } catch { return null; } };
  let count = 0, unavailable = false;
  for (const script of scripts) {
    const { attrs } = script;
    // Classified as the browser does (type trimmed of ASCII whitespace,
    // case-insensitive). A module script ignores nomodule; a classic nomodule
    // script is never fetched or run by a module-capable browser, so it cannot
    // fail on load there: not fetched, not parsed, still not static.
    const scriptType = scriptKind(attrs);
    const { nomodule: _nomodule, ...withoutNomodule } = attrs;
    const classicNomodule = scriptType === null && 'nomodule' in attrs && scriptKind(withoutNomodule) === 'classic';
    // Data-block types (e.g. JSON-LD) are not fetched and consume no config-request budget.
    if (scriptType === null && !classicNomodule) continue;
    // Matched on the URL as the parser reads it (tab and newline removed,
    // host case-folded), against the base in effect for this script.
    // The SDK loader itself is not read as a script. On SDK 0.5 its
    // data-campaign names the key, ahead of nextConfig.apiKey and the meta;
    // it is a markup declaration, so it reports under the `meta` source kind
    // (the verdict schema's source kinds are a closed set).
    if (attrs.src && SDK.test(scriptRef(attrs.src, script.base) ?? attrs.src)) {
      const campaign = typeof attrs['data-campaign'] === 'string' ? attrs['data-campaign'].trim() : '';
      if (campaign) { declare(campaign, 'meta'); kinds.add('meta'); }
      continue;
    }
    if (classicNomodule) { dynamic = true; continue; }
    let text = script.text;
    let kind = 'inline';
    if (attrs.src) {
      kind = 'config_script';
      if (++count > BINDING_LIMITS.scripts_per_page) { unavailable = true; continue; }
      const ref = script.base === null ? attrs.src : scriptRef(attrs.src, script.base);
      const loaded = ref ? await scriptLoader(ref, pageUrl) : { ok: false };
      if (!loaded.ok) { unavailable = true; continue; }
      text = loaded.html;
    }
    const found = declarations(text, { module: scriptType === 'module' });
    if (found.unparsable) {
      // The declarations in an unparsable script are unavailable, not dynamic.
      unavailable = true;
      if (Array.isArray(parseFailures)) parseFailures.push({ source_kind: kind, script: attrs.src ? scriptPath(scriptRef(attrs.src, script.base) ?? attrs.src, pageUrl) : null, ...found.unparsable });
      continue;
    }
    if (found.values.length) { kinds.add(kind); for (const value of found.values) declare(value, kind); }
    if (found.dynamic || 'async' in attrs || scriptType === 'module') dynamic = true;
  }
  if (Array.isArray(demoBound) && demoKinds.size) demoBound.push(...[...demoKinds].sort());
  if (new Set(values).size > 1) return result('unknown', 'conflicting_declarations');
  if (expected?.conflict) return result('unknown', 'conflicting_expected');
  if (!expected?.value) return result('unknown', 'expected_unavailable');
  if (unavailable) return result('unknown', 'script_unavailable_or_limit');
  if (dynamic) return result('unknown', 'dynamic_unresolved');
  if (!values.length) return result('unknown', 'no_source');
  return result(values[0] === expected.value ? 'match' : 'mismatch', 'credential_comparison');
}

// The Campaign Cart SDK sends the page's raw key, with no scheme, as
// `Authorization` on every Campaigns API call, so the browser pass can see the
// key a page actually uses, whatever its scripts look like. The value is
// compared as sent: if the SDK ever adds a scheme, every page reads mismatch
// rather than passing. The API host is matched by its shape,
// campaigns.apps.<name>.com, without naming it.
const SDK_API_HOST = /^campaigns\.apps\.[a-z0-9-]+\.com$/;
export function isSdkApiRequest(url) {
  try { const parsed = new URL(url); return parsed.protocol === 'https:' && SDK_API_HOST.test(parsed.hostname) && parsed.pathname.startsWith('/api/'); } catch { return false; }
}

// The keys a page sent are compared here and dropped; only the outcome is
// kept. With nothing sent, or no single expected key, the static read stands
// (null).
export function sentBinding(sentKeys, expected) {
  if (!sentKeys.length || expected?.conflict || !expected?.value) return null;
  return { schema_version: BINDING_SCHEMA, observation: 'sdk_request',
    outcome: sentKeys.every(value => value === expected.value) ? 'match' : 'mismatch',
    reason: 'credential_comparison', source_kinds: ['sdk_request'], identity: 'not_verified' };
}

export function bindingAssertion(page, evidence) {
  // No source URLs, values, hashes, masked fragments, or inferred App IDs.
  return { id: `page-binding:${page.page_id}`, family: 'api-metadata', page: page.page_id,
    status: evidence.outcome === 'match' ? 'pass' : evidence.outcome === 'mismatch' ? 'fail' : 'manual_review',
    ...(evidence.outcome === 'match' ? {} : { severity: evidence.outcome === 'mismatch' ? 'blocker' : 'warn' }),
    expected: 'expected credential declaration', actual: evidence.outcome, evidence };
}

// A page script that does not parse throws a SyntaxError on every load (#480).
// One blocker per page, naming each script and the parse position.
export function scriptParseAssertion(page, failures) {
  if (!Array.isArray(failures) || failures.length === 0) return null;
  const where = failures.map(f => `${f.script || 'inline script'}:${f.line}:${f.column}`).join(', ');
  return { id: `script-parse:${page.page_id}`, family: 'api-metadata', page: page.page_id, status: 'fail', severity: 'blocker',
    expected: 'every page script parses', actual: `unparsable: ${where}`,
    evidence: { observation: 'static_parse', scripts: failures.map(f => ({ source_kind: f.source_kind, script: f.script, line: f.line, column: f.column, message: f.message })) } };
}

// A page bound to a starter-template demo key runs against NEXT's demo
// campaign, so nothing QA observes on it is proof about the merchant's (#701).
// `observation` is static_declaration (what the page declares) or
// sdk_request (what the SDK sent); the key itself is public but not recorded.
export function demoBoundAssertion(page, observation, sourceKinds = []) {
  const id = observation === 'sdk_request' ? `demo-campaign-key-sent:${page.page_id}` : `demo-campaign-key:${page.page_id}`;
  return { id, family: 'api-metadata', page: page.page_id, status: 'fail', severity: 'blocker',
    expected: 'the merchant campaign\'s own key', actual: demoBoundPageMessage('This page'),
    evidence: { observation, source_kinds: [...new Set(sourceKinds)].sort(), contract: 'contracts/demo-campaign-keys.v0.json' } };
}

// The packet or spec names a demo key as the campaign's key: every row of the
// run would describe NEXT's demo campaign under the merchant's name.
const EXPECTED_SOURCE_NAMES = { packet: 'from the Build Packet', spec: 'from the CampaignSpec' };
export function demoExpectedAssertion(expected) {
  if (!expected?.value || !isDemoCampaignKey(expected.value)) return null;
  return { id: 'demo-campaign-key:expected', family: 'api-metadata', page: 'campaign', status: 'fail', severity: 'blocker',
    expected: 'the merchant campaign\'s own key in the packet or CampaignSpec',
    actual: `The campaign's key (${EXPECTED_SOURCE_NAMES[expected.source] || expected.source || 'its declared source'}) is a starter-template demo campaign key, so this run would test NEXT's demo campaign, not the merchant's. Put the merchant campaign's own key there.`,
    evidence: { observation: 'expected_credential', source: expected.source || null, contract: 'contracts/demo-campaign-keys.v0.json' } };
}

// The key given by hand for the direct API order, which no page or packet
// names; `named` is where it came from, never the key itself.
export function demoOrderKeyAssertion(key, named) {
  if (!isDemoCampaignKey(key)) return null;
  return { id: 'demo-campaign-key:legacy-api-test-order', family: 'api-metadata', page: 'campaign', status: 'fail', severity: 'blocker',
    expected: `the merchant campaign's own key in ${named}`,
    actual: `The key in ${named} is a starter-template demo campaign key, so the direct API order would land on NEXT's demo campaign, not the merchant's. Put the merchant campaign's own key there. No test order was started.`,
    evidence: { observation: 'order_credential', source: named, contract: 'contracts/demo-campaign-keys.v0.json' } };
}

// Any of the demo-key blockers: the campaign's expected key, a page that
// declares one, a page whose SDK sent one, or the direct API order's key.
export function isDemoKeyBlocker(row) {
  return row?.status === 'fail' && /^demo-campaign-key(?:-sent)?:/.test(String(row.id));
}

export function sentDemoKey(sentKeys) {
  return Array.isArray(sentKeys) && sentKeys.some(isDemoCampaignKey);
}

// The rows the browser pass adds for the keys a page's SDK requests carried:
// the page-binding comparison, and the demo-key blocker when one was a demo key.
export function sentKeyAssertions(page, sentKeys, expected) {
  const rows = [];
  const sent = sentBinding(sentKeys, expected);
  if (sent) rows.push(bindingAssertion(page, sent));
  if (sentDemoKey(sentKeys)) rows.push(demoBoundAssertion(page, 'sdk_request', ['sdk_request']));
  return rows;
}
