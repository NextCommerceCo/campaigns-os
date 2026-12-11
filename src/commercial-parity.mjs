/**
 * Dependency-free extraction and Exact-only commercial parity comparison.
 *
 * Checkout bundle prices retain their authored claims. Upsell bundle prices
 * use the rendered tier when available, because their source is a placeholder.
 * package.price is similar: its authored text is a
 * template placeholder no shopper is meant to read, so only its rendered value
 * is compared and the source merely says the claim exists.
 */

import {
  CALCULATED_PAIR_EVIDENCE,
  PricingState,
  centsToUsd,
  moneyToCents,
} from "./commercial-journey.mjs";
import { discountClaimAboveMax, discountClaimsInText, formatDiscountPercent } from "./discount-claims.mjs";

export const COMMERCIAL_PARITY_SCHEMA_VERSION = "campaigns-os-commercial-parity/v0";

export const COMMERCIAL_PARITY_LIMITS = Object.freeze({
  max_html_bytes: 2 * 1024 * 1024,
  max_nodes: 50_000,
  max_depth: 128,
  max_claims: 500,
});

export class CommercialParityLimitError extends Error {
  constructor(kind, limit, actual) {
    super(`Commercial HTML ${kind} limit exceeded (${actual} > ${limit}).`);
    this.name = "CommercialParityLimitError";
    this.code = `commercial_html_${kind}_limit`;
    this.kind = kind;
    this.limit = limit;
    this.actual = actual;
  }
}

const VOID_TAGS = new Set([
  "area", "base", "br", "col", "embed", "hr", "img", "input", "link",
  "meta", "param", "source", "track", "wbr",
]);
const RAW_TAGS = new Set(["script", "style", "template", "textarea"]);
const COMPARISON_TAGS = new Set(["del", "s", "strike"]);
const COUNT_WORDS = Object.freeze({
  a: 1,
  an: 1,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  twelve: 12,
});
const MONEY_SOURCE = String.raw`((?:(?:USD|US\$)\s*)?\$\s*\d[\d,]*(?:\.\d{1,2})?)`;
const COUNT_SOURCE = String.raw`(\d+|a|an|one|two|three|four|five|six|seven|eight|nine|ten|twelve)`;
const INTERVAL_SOURCE = String.raw`(days?|d|weeks?|wks?|wk|months?|mos?|mo|years?|yrs?|yr)`;

function array(value) {
  return Array.isArray(value) ? value : [];
}

function present(value) {
  return value !== undefined && value !== null && String(value).trim() !== "";
}

function decodeEntities(value) {
  const named = {
    amp: "&",
    apos: "'",
    dollar: "$",
    euro: "€",
    gt: ">",
    ldquo: "“",
    lt: "<",
    mdash: "—",
    minus: "−",
    nbsp: " ",
    ndash: "–",
    pound: "£",
    quot: '"',
    rdquo: "”",
  };
  return String(value || "").replace(/&(#x[\da-f]+|#\d+|[a-z][\da-z]+);/gi, (match, entity) => {
    if (entity[0] === "#") {
      const hexadecimal = entity[1]?.toLowerCase() === "x";
      const parsed = Number.parseInt(entity.slice(hexadecimal ? 2 : 1), hexadecimal ? 16 : 10);
      const validScalar = Number.isInteger(parsed)
        && parsed >= 0
        && parsed <= 0x10FFFF
        && !(parsed >= 0xD800 && parsed <= 0xDFFF);
      return validScalar ? String.fromCodePoint(parsed) : match;
    }
    return named[entity.toLowerCase()] ?? match;
  });
}

function findTagEnd(source, start) {
  let quote = null;
  for (let index = start + 1; index < source.length; index += 1) {
    const character = source[index];
    if (quote) {
      if (character === quote) quote = null;
      continue;
    }
    if (character === '"' || character === "'") {
      quote = character;
      continue;
    }
    if (character === ">") return index;
  }
  return -1;
}

function findRawClosingTag(source, tag, start) {
  let cursor = start;
  while (cursor < source.length) {
    const candidate = source.indexOf("</", cursor);
    if (candidate < 0) return -1;
    const name = source.slice(candidate + 2, candidate + 2 + tag.length);
    const boundary = source[candidate + 2 + tag.length];
    if (name.toLowerCase() === tag && (boundary === ">" || boundary === "/" || /\s/.test(boundary || ""))) {
      return candidate;
    }
    cursor = candidate + 2;
  }
  return -1;
}

function parseAttributes(source) {
  const attributes = Object.create(null);
  const pattern = /([^\s"'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  let match;
  while ((match = pattern.exec(source)) !== null) {
    const name = match[1].toLowerCase();
    attributes[name] = decodeEntities(match[2] ?? match[3] ?? match[4] ?? "");
  }
  return attributes;
}

function extractionLimits(options = {}) {
  const requested = options.limits && typeof options.limits === "object" ? options.limits : {};
  const value = (field) => {
    const candidate = Number(requested[field] ?? COMMERCIAL_PARITY_LIMITS[field]);
    return Number.isInteger(candidate) && candidate > 0
      ? candidate
      : COMMERCIAL_PARITY_LIMITS[field];
  };
  return {
    max_html_bytes: value("max_html_bytes"),
    max_nodes: value("max_nodes"),
    max_depth: value("max_depth"),
    max_claims: value("max_claims"),
  };
}

function parseHtml(sourceValue, limits) {
  const source = String(sourceValue || "");
  const byteLength = new TextEncoder().encode(source).byteLength;
  if (byteLength > limits.max_html_bytes) {
    throw new CommercialParityLimitError("bytes", limits.max_html_bytes, byteLength);
  }
  const root = { tag: "#root", attrs: Object.create(null), children: [], parent: null };
  const stack = [root];
  const openIndexesByTag = new Map();
  let nodeCount = 0;
  let index = 0;

  const appendText = (text) => {
    if (text) stack.at(-1).children.push(text);
  };

  const pushOpenNode = (node) => {
    const stackIndex = stack.length;
    stack.push(node);
    const indexes = openIndexesByTag.get(node.tag) || [];
    indexes.push(stackIndex);
    openIndexesByTag.set(node.tag, indexes);
  };

  const closeOpenNode = (tag) => {
    const indexes = openIndexesByTag.get(tag);
    if (!indexes?.length) return;
    const stackIndex = indexes.at(-1);
    for (let openIndex = stack.length - 1; openIndex >= stackIndex; openIndex -= 1) {
      const openNode = stack[openIndex];
      const openIndexes = openIndexesByTag.get(openNode.tag);
      openIndexes.pop();
      if (openIndexes.length === 0) openIndexesByTag.delete(openNode.tag);
    }
    stack.length = stackIndex;
  };

  while (index < source.length) {
    const nextTag = source.indexOf("<", index);
    if (nextTag < 0) {
      appendText(source.slice(index));
      break;
    }
    if (nextTag > index) appendText(source.slice(index, nextTag));

    if (source.startsWith("<!--", nextTag)) {
      const commentEnd = source.indexOf("-->", nextTag + 4);
      index = commentEnd < 0 ? source.length : commentEnd + 3;
      continue;
    }

    const end = findTagEnd(source, nextTag);
    if (end < 0) {
      appendText(source.slice(nextTag));
      break;
    }
    const token = source.slice(nextTag + 1, end).trim();
    index = end + 1;
    if (!token || token[0] === "!" || token[0] === "?") continue;

    if (token[0] === "/") {
      const closing = token.slice(1).trim().match(/^([a-z][^\s/>]*)/i)?.[1]?.toLowerCase();
      if (!closing) continue;
      closeOpenNode(closing);
      continue;
    }

    const selfClosing = /\/\s*$/.test(token);
    const opening = token.match(/^([a-z][^\s/>]*)/i);
    if (!opening) {
      appendText(source.slice(nextTag, end + 1));
      continue;
    }
    const tag = opening[1].toLowerCase();
    nodeCount += 1;
    if (nodeCount > limits.max_nodes) {
      throw new CommercialParityLimitError("nodes", limits.max_nodes, nodeCount);
    }
    if (stack.length > limits.max_depth) {
      throw new CommercialParityLimitError("depth", limits.max_depth, stack.length);
    }
    const attributeSource = token.slice(opening[0].length).replace(/\/\s*$/, "");
    const node = {
      tag,
      attrs: parseAttributes(attributeSource),
      children: [],
      parent: stack.at(-1),
    };
    stack.at(-1).children.push(node);

    if (RAW_TAGS.has(tag)) {
      const closeStart = findRawClosingTag(source, tag, index);
      if (closeStart < 0) {
        index = source.length;
      } else {
        const closeEnd = findTagEnd(source, closeStart);
        index = closeEnd < 0 ? source.length : closeEnd + 1;
      }
      continue;
    }
    if (!selfClosing && !VOID_TAGS.has(tag)) pushOpenNode(node);
  }

  return root;
}

function indexNodes(root) {
  const nodes = [];
  const packageAncestor = new Map();
  const nearestToggle = new Map();
  const hidden = new Map();
  const comparison = new Map();
  const pending = [...root.children].reverse();
  while (pending.length) {
    const value = pending.pop();
    if (!value || typeof value === "string") continue;
    nodes.push(value);
    const parent = value.parent;
    packageAncestor.set(value, hasAttribute(parent, "data-next-package-id")
      || packageAncestor.get(parent) === true);
    nearestToggle.set(value, hasAttribute(value, "data-next-package-toggle")
      ? value
      : nearestToggle.get(parent) || null);
    hidden.set(value, nodeIsHidden(value) || hidden.get(parent) === true);
    comparison.set(value, COMPARISON_TAGS.has(value.tag) || comparison.get(parent) === true);
    for (let index = value.children.length - 1; index >= 0; index -= 1) {
      pending.push(value.children[index]);
    }
  }

  const packageCounts = new Map();
  for (let index = nodes.length - 1; index >= 0; index -= 1) {
    const node = nodes[index];
    let count = hasAttribute(node, "data-next-package-id") ? 1 : 0;
    array(node.children).forEach((child) => {
      if (child && typeof child !== "string") count += packageCounts.get(child) || 0;
    });
    packageCounts.set(node, count);
  }

  return {
    nodes,
    packageAncestor,
    nearestToggle,
    hidden,
    comparison,
    packageCounts,
  };
}

function hasAttribute(node, name) {
  return Object.prototype.hasOwnProperty.call(node?.attrs || {}, name);
}

function nodeIsHidden(node) {
  if (!node) return false;
  if (hasAttribute(node, "hidden")) return true;
  if (String(node.attrs?.["aria-hidden"] || "").toLowerCase() === "true") return true;
  const style = String(node.attrs?.style || "");
  return /(?:^|;)\s*(?:display\s*:\s*none|visibility\s*:\s*hidden)(?:\s*!important)?\s*(?:;|$)/i.test(style);
}

function textContent(node, options = {}) {
  if (options.excludeComparison && COMPARISON_TAGS.has(node?.tag)) return "";
  let result = "";
  const pending = [...array(node?.children)].reverse();
  while (pending.length) {
    const value = pending.pop();
    if (typeof value === "string") {
      result += value;
      continue;
    }
    if (!value || nodeIsHidden(value)) continue;
    if (options.excludeComparison && COMPARISON_TAGS.has(value.tag)) continue;
    for (let index = value.children.length - 1; index >= 0; index -= 1) {
      pending.push(value.children[index]);
    }
  }
  return decodeEntities(result).replace(/\s+/g, " ").trim();
}

function normalizeMoney(value) {
  const text = decodeEntities(value).replace(/[\u00a0\s]+/g, " ").trim();
  const match = text.match(/^(?:(?:USD|US\$)\s*|\$\s*)?([+-]?)(\d{1,3}(?:,\d{3})*|\d+)(?:\.(\d{1,2}))?$/i);
  if (!match) return null;
  const integer = match[2].replace(/,/g, "");
  const normalized = `${match[1]}${integer}.${String(match[3] || "").padEnd(2, "0")}`;
  const cents = moneyToCents(normalized);
  return cents === null ? null : centsToUsd(cents);
}

function positiveInteger(value) {
  if (!present(value)) return null;
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}

function intervalUnit(value) {
  const unit = String(value || "").toLowerCase();
  if (["d", "day", "days"].includes(unit)) return "day";
  if (["wk", "wks", "week", "weeks"].includes(unit)) return "week";
  if (["mo", "mos", "month", "months"].includes(unit)) return "month";
  if (["yr", "yrs", "year", "years"].includes(unit)) return "year";
  return null;
}

function intervalCount(value, fallback = null) {
  if (!present(value)) return fallback;
  const lower = String(value).toLowerCase();
  return positiveInteger(lower) ?? COUNT_WORDS[lower] ?? null;
}

function recurrenceClaims(textValue) {
  const text = decodeEntities(textValue).replace(/\s+/g, " ");
  const claims = [];
  const decorativeContext = (start, end) => {
    const before = text.slice(Math.max(0, start - 64), start);
    const after = text.slice(end, Math.min(text.length, end + 48));
    const comparisonBefore = /\b(?:save|saving|savings|discount|discounted|off|compare|compared|comparison|versus|vs|was|retail|regular(?:ly)?|normally|worth)\b[^.!?;:]{0,32}$/i;
    const comparisonAfter = /^[^.!?;:]{0,24}\b(?:in savings|savings?|discount|off)\b/i;
    return comparisonBefore.test(before) || comparisonAfter.test(after);
  };
  const add = (amountValue, countValue, unitValue, start, end) => {
    if (decorativeContext(start, end)) return;
    const amount = normalizeMoney(amountValue);
    const count = intervalCount(countValue, 1);
    const interval = intervalUnit(unitValue);
    if (amount && count && interval) claims.push({ amount, interval_count: count, interval });
  };

  const slash = new RegExp(`${MONEY_SOURCE}\\s*\\/\\s*${COUNT_SOURCE}?\\s*${INTERVAL_SOURCE}\\b`, "gi");
  const repeating = new RegExp(`${MONEY_SOURCE}\\s*(?:every|per)\\s*${COUNT_SOURCE}?\\s*${INTERVAL_SOURCE}\\b`, "gi");
  const adverb = new RegExp(`${MONEY_SOURCE}\\s+(daily|weekly|monthly|yearly|annually)\\b`, "gi");
  let match;
  while ((match = slash.exec(text)) !== null) add(match[1], match[2], match[3], match.index, slash.lastIndex);
  while ((match = repeating.exec(text)) !== null) add(match[1], match[2], match[3], match.index, repeating.lastIndex);
  while ((match = adverb.exec(text)) !== null) {
    const units = { daily: "day", weekly: "week", monthly: "month", yearly: "year", annually: "year" };
    add(match[1], 1, units[match[2].toLowerCase()], match.index, adverb.lastIndex);
  }

  const seen = new Set();
  return claims.filter((claim) => {
    const key = `${claim.amount}:${claim.interval_count}:${claim.interval}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function governedRecurrenceRoot(packageNode, nodeIndex) {
  if (nodeIndex.packageAncestor.get(packageNode) === true) return null;
  const toggle = nodeIndex.nearestToggle.get(packageNode);
  if (toggle) return nodeIndex.packageCounts.get(toggle) === 1 ? toggle : null;
  return nodeIndex.packageCounts.get(packageNode) === 1 ? packageNode : null;
}

function governedPriceBinding(value) {
  return typeof value === "string" && /^bundle\.[^.]+\.price$/.test(value.trim());
}

// The SDK's own package.price paths: an id in the path, or none and the nearest
// package id around the node. No other package.* field is a price claim here.
const PACKAGE_PRICE_BINDING = /^package\.(?:([1-9]\d*)\.)?price$/;
const PACKAGE_CONTEXT_ATTRIBUTES = Object.freeze(["data-next-package-id", "data-next-package", "data-package-id"]);

export const PACKAGE_PRICE_NOT_RENDERED = "package_price_not_rendered";
export const PACKAGE_PRICE_NOT_FILLED = "package_price_not_filled";
export const PACKAGE_PRICE_UNRESOLVED = "package_price_unresolved";
export const SDK_05_QUERY_PRICE_NOT_COMPARED = "sdk_05_query_price_not_compared";

const QUERY_PRICE_FIELDS = new Set(["price", "subtotal", "total", "total_before_shipping"]);

function extractQueryPrices(nodeIndex, consumeClaim) {
  const seen = new Set();
  const claims = [];
  nodeIndex.nodes.forEach((node) => {
    const binding = String(node.attrs?.["data-next-query"] || "").trim();
    if (!binding
      || nodeIndex.hidden.get(node) === true
      || nodeIndex.comparison.get(node) === true) return;
    const format = String(node.attrs?.["data-next-format"] || "").trim().toLowerCase();
    const moneyFormat = ["currency", "currency_code", "currency_rounded", "amount"].includes(format);
    if (format && !moneyFormat) return;
    const firstPath = binding.split(/\s*[-+*/]\s*/)[0]?.trim() || "";
    const parts = firstPath.split(".").filter(Boolean);
    if (!parts.length || parts[0] === "order") return;
    const field = parts.at(-1).toLowerCase();
    if (/^(?:compare_at|original)_/.test(field)) return;
    if (!QUERY_PRICE_FIELDS.has(field) && !moneyFormat) return;
    const scope = parts[0] === "cart" || parts[0] === "shipping_method" ? "cart" : "offer";
    const key = `${binding}\u0000${scope}`;
    if (seen.has(key)) return;
    seen.add(key);
    consumeClaim();
    claims.push({ binding, scope });
  });
  return claims;
}

function packageContextId(node) {
  for (let current = node; current; current = current.parent) {
    for (const attribute of PACKAGE_CONTEXT_ATTRIBUTES) {
      const id = positiveInteger(current.attrs?.[attribute]);
      if (id !== null) return id;
    }
  }
  return null;
}

// Lists the claims, deliberately without their text: what the source holds is
// the template's placeholder, and comparing it would report every starter page.
function extractPackagePrices(nodeIndex, consumeClaim) {
  const seen = new Set();
  const claims = [];
  nodeIndex.nodes.forEach((node) => {
    const binding = String(node.attrs?.["data-next-display"] || "").trim();
    const match = PACKAGE_PRICE_BINDING.exec(binding);
    const format = String(node.attrs?.["data-next-format"] || "currency").trim().toLowerCase();
    if (!match
      || format !== "currency"
      || nodeIndex.hidden.get(node) === true
      || nodeIndex.comparison.get(node) === true) return;
    const packageId = positiveInteger(match[1]) ?? packageContextId(node);
    const key = `${binding}\u0000${packageId}`;
    if (seen.has(key)) return;
    seen.add(key);
    consumeClaim();
    claims.push({ binding, package_id: packageId });
  });
  return claims;
}

function extractPrices(nodeIndex, consumeClaim) {
  const seen = new Set();
  const prices = [];
  const candidates = nodeIndex.nodes.filter((node) => {
    const binding = String(node.attrs?.["data-next-display"] || "").trim();
    const format = String(node.attrs?.["data-next-format"] || "").trim().toLowerCase();
    return governedPriceBinding(binding)
      && format === "currency"
      && nodeIndex.hidden.get(node) !== true
      && nodeIndex.comparison.get(node) !== true;
  });
  const candidateSet = new Set(candidates);
  const candidateCounts = new Map();
  for (let index = nodeIndex.nodes.length - 1; index >= 0; index -= 1) {
    const node = nodeIndex.nodes[index];
    let count = candidateSet.has(node) ? 1 : 0;
    array(node.children).forEach((child) => {
      if (child && typeof child !== "string") count += candidateCounts.get(child) || 0;
    });
    candidateCounts.set(node, count);
  }

  candidates.forEach((node) => {
    const binding = String(node.attrs?.["data-next-display"] || "").trim();
    const format = String(node.attrs?.["data-next-format"] || "").trim().toLowerCase();
    if (!governedPriceBinding(binding)
      || format !== "currency"
      || nodeIndex.hidden.get(node) === true
      || nodeIndex.comparison.get(node) === true
      || candidateCounts.get(node) !== 1) return;
    const value = normalizeMoney(textContent(node, { excludeComparison: true }));
    if (!value) return;
    const key = `${binding}\u0000${value}`;
    if (seen.has(key)) return;
    seen.add(key);
    consumeClaim();
    prices.push({ binding, value });
  });
  return prices;
}

function extractRecurrences(nodeIndex, errors, consumeClaim) {
  const seenRoots = new Set();
  const seenClaims = new Set();
  const recurrences = [];
  nodeIndex.nodes.forEach((node) => {
    if (hasAttribute(node, "data-next-package-id")
      && positiveInteger(node.attrs["data-next-package-id"]) === null) {
      errors.push({ type: "malformed-package-id" });
      return;
    }
    const packageId = positiveInteger(node.attrs?.["data-next-package-id"]);
    if (packageId === null) return;
    const root = governedRecurrenceRoot(node, nodeIndex);
    if (!root || nodeIndex.hidden.get(root) === true || nodeIndex.comparison.get(root) === true) return;
    if (seenRoots.has(root)) return;
    seenRoots.add(root);
    recurrenceClaims(textContent(root, { excludeComparison: true })).forEach((claim) => {
      const key = `${packageId}:${claim.amount}:${claim.interval_count}:${claim.interval}`;
      if (seenClaims.has(key)) return;
      seenClaims.add(key);
      consumeClaim();
      recurrences.push({ package_id: packageId, ...claim });
    });
  });
  return recurrences;
}

function extractVouchers(nodeIndex, errors, consumeClaim, { offerPage = false } = {}) {
  const seen = new Set();
  const vouchers = [];
  const add = (value) => {
    const code = value.trim();
    const key = code.toUpperCase();
    if (!code || seen.has(key)) return;
    seen.add(key);
    consumeClaim();
    vouchers.push({ code });
  };
  nodeIndex.nodes.forEach((node) => {
    // On an upsell or downsell page the SDK's auto-render bundle config can
    // carry the offer's voucher, and SDK 0.5 cards a comma-separated
    // data-next-vouchers. Only those pages price a carried voucher, so other
    // pages read only data-next-bundle-vouchers.
    if (offerPage && hasAttribute(node, "data-next-bundles")) {
      let bundles = null;
      try { bundles = JSON.parse(node.attrs["data-next-bundles"]); } catch (_error) { /* not a voucher claim */ }
      array(bundles).forEach((bundle) => array(bundle?.vouchers).forEach((value) => typeof value === "string" && add(value)));
    }
    if (offerPage && hasAttribute(node, "data-next-vouchers")) String(node.attrs["data-next-vouchers"]).split(",").forEach(add);
    if (!hasAttribute(node, "data-next-bundle-vouchers")) return;
    // Read as the SDK reads it: a JSON list when the value starts with "[",
    // otherwise comma-separated codes (`data-next-bundle-vouchers="FIRE"`).
    const raw = String(node.attrs["data-next-bundle-vouchers"]).trim();
    if (!raw.startsWith("[")) {
      raw.split(",").forEach(add);
      return;
    }
    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch (_error) {
      errors.push({ type: "malformed-voucher-json" });
      return;
    }
    if (!Array.isArray(parsed)
      || parsed.some((value) => typeof value !== "string" || !value.trim())) {
      errors.push({ type: "malformed-voucher-shape" });
      return;
    }
    parsed.forEach(add);
  });
  return vouchers;
}

// Promo percentage copy ("Claim Your 60% Discount", "60% Off"), read from the
// whole source the way doctor's built-output scan reads it, one entry per
// distinct percentage with how often it appears. Held against the CampaignSpec
// maximum discount (F-258); it is never a price claim.
function extractDiscountClaims(html) {
  const byPercent = new Map();
  discountClaimsInText(html).forEach(({ text, claimed_percent: percent }) => {
    const entry = byPercent.get(percent);
    if (entry) entry.occurrences += 1;
    else byPercent.set(percent, { claimed_percent: percent, text: text.replace(/\s+/g, " "), occurrences: 1 });
  });
  return [...byPercent.values()];
}

/**
 * Extract only contract-governed authored claims from one page's source HTML.
 */
export function extractCommercialClaims(html, options = {}) {
  const limits = extractionLimits(options);
  const root = parseHtml(html, limits);
  const nodeIndex = indexNodes(root);
  const extractionErrors = [];
  let claimCount = 0;
  const consumeClaim = () => {
    claimCount += 1;
    if (claimCount > limits.max_claims) {
      throw new CommercialParityLimitError("claims", limits.max_claims, claimCount);
    }
  };
  const priceClaims = extractPrices(nodeIndex, consumeClaim);
  const packagePriceClaims = extractPackagePrices(nodeIndex, consumeClaim);
  const queryPriceClaims = extractQueryPrices(nodeIndex, consumeClaim);
  const recurrenceClaims = extractRecurrences(nodeIndex, extractionErrors, consumeClaim);
  const vouchers = extractVouchers(nodeIndex, extractionErrors, consumeClaim, { offerPage: options.pageType === "upsell" || options.pageType === "downsell" });
  const discountClaims = extractDiscountClaims(html);
  return {
    page_id: present(options.pageId) ? String(options.pageId) : null,
    ...(present(options.url) ? { url: String(options.url) } : {}),
    price_claims: priceClaims,
    recurrence_claims: recurrenceClaims,
    vouchers,
    ...(discountClaims.length ? { discount_claims: discountClaims } : {}),
    ...(packagePriceClaims.length ? { package_price_claims: packagePriceClaims } : {}),
    ...(queryPriceClaims.length ? { query_price_claims: queryPriceClaims } : {}),
    ...(extractionErrors.length ? { extraction_errors: extractionErrors } : {}),
  };
}

function record(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function validPriceClaim(claim) {
  return record(claim)
    && governedPriceBinding(claim.binding)
    && normalizeMoney(claim.value) !== null;
}

function validRecurrenceClaim(claim) {
  return record(claim)
    && positiveInteger(claim.package_id) !== null
    && normalizeMoney(claim.amount) !== null
    && positiveInteger(claim.interval_count) !== null
    && intervalUnit(claim.interval) !== null;
}

function validVoucherClaim(claim) {
  return record(claim) && typeof claim.code === "string" && present(claim.code);
}

function validPackagePriceClaim(claim) {
  return record(claim)
    && typeof claim.binding === "string"
    && PACKAGE_PRICE_BINDING.test(claim.binding)
    && (claim.package_id === null || positiveInteger(claim.package_id) !== null);
}

function validRenderedPackagePrice(claim) {
  return validPackagePriceClaim(claim)
    && typeof claim.filled === "boolean"
    && (claim.text === null || typeof claim.text === "string");
}

function validRenderedBundlePrice(claim) {
  return record(claim) && governedPriceBinding(claim.binding)
    && (claim.package_id === null || positiveInteger(claim.package_id) !== null)
    && (claim.quantity === null || positiveInteger(claim.quantity) !== null)
    && typeof claim.filled === "boolean"
    && (claim.text === null || typeof claim.text === "string");
}

function validQueryPriceClaim(claim) {
  return record(claim)
    && typeof claim.binding === "string"
    && present(claim.binding)
    && (claim.scope === undefined || claim.scope === "cart" || claim.scope === "offer");
}

function validCaptureEnvelope(capture) {
  if (!record(capture)) return false;
  if (capture.package_price_claims !== undefined && !Array.isArray(capture.package_price_claims)) return false;
  if (capture.query_price_claims !== undefined && !Array.isArray(capture.query_price_claims)) return false;
  if (capture.rendered_package_prices !== undefined && !Array.isArray(capture.rendered_package_prices)) return false;
  if (capture.rendered_bundle_prices !== undefined && !Array.isArray(capture.rendered_bundle_prices)) return false;
  if (capture.page_id !== undefined
    && capture.page_id !== null
    && (typeof capture.page_id !== "string" || !present(capture.page_id))) return false;
  if (capture.url !== undefined && (typeof capture.url !== "string" || !present(capture.url))) return false;
  if (capture.extraction_errors !== undefined
    && (!Array.isArray(capture.extraction_errors) || capture.extraction_errors.length > 0)) return false;
  return Array.isArray(capture.price_claims)
    && Array.isArray(capture.recurrence_claims)
    && Array.isArray(capture.vouchers);
}

function validCapture(capture) {
  return validCaptureEnvelope(capture)
    && capture.price_claims.every(validPriceClaim)
    && capture.recurrence_claims.every(validRecurrenceClaim)
    && capture.vouchers.every(validVoucherClaim)
    && array(capture.package_price_claims).every(validPackagePriceClaim)
    && array(capture.query_price_claims).every(validQueryPriceClaim)
    && array(capture.rendered_package_prices).every(validRenderedPackagePrice)
    && array(capture.rendered_bundle_prices).every(validRenderedBundlePrice);
}

function captureCandidates(capturesValue) {
  if (Array.isArray(capturesValue)) return capturesValue;
  return capturesValue === undefined || capturesValue === null ? [] : [capturesValue];
}

// Why a capture was refused, as a code the run can print: the first
// extraction error the page reported, or the claims themselves failing shape.
function invalidCaptureReason(capture) {
  const type = record(capture) && Array.isArray(capture.extraction_errors) ? capture.extraction_errors[0]?.type : null;
  return typeof type === "string" && /^[a-z0-9_-]{1,64}$/i.test(type) ? type : "unreadable_claims";
}

function partitionCaptures(capturesValue, { countsOnly = false } = {}) {
  const valid = [];
  const invalid = [];
  captureCandidates(capturesValue).forEach((capture, index) => {
    if ((countsOnly ? validCaptureEnvelope : validCapture)(capture)) {
      valid.push(capture);
      return;
    }
    invalid.push({
      index,
      ...(record(capture) && present(capture.page_id) ? { page_id: String(capture.page_id) } : {}),
      ...(record(capture) && present(capture.url) ? { url: String(capture.url) } : {}),
      reason: invalidCaptureReason(capture),
    });
  });
  return { valid, invalid };
}

export function bundlePriceClaimCount(capture) {
  return array(capture?.rendered_bundle_prices).length || array(capture?.price_claims).length;
}

function priceComparisonClaims(capture, page, context = null) {
  const rendered = array(capture?.rendered_bundle_prices);
  const claims = rendered.length ? rendered : array(capture?.price_claims);
  if (rendered.length) {
    const compared = [];
    const unresolvedClaims = [];
    const voucherUnpriced = voucherComparisonClaims(capture, page).unresolved > 0;
    rendered.forEach((claim) => {
      const rows = array(page?.rows).filter((row) => row.state === PricingState.Exact
        && String(row.package_id) === String(claim.package_id)
        && Number(row.quantity) === claim.quantity);
      const truth = rows.length === 1 ? exactMoneyFact(rows[0].final) : null;
      const read = claim.filled ? renderedClaimMoney(claim.text, context) : null;
      const value = read?.value;
      if (!voucherUnpriced && truth && value) {
        compared.push({ binding: claim.binding, value, truth });
        return;
      }
      unresolvedClaims.push(namedClaim("price", claim, voucherUnpriced ? "voucher_unpriced"
        : !claim.filled ? PACKAGE_PRICE_NOT_FILLED
          : read?.reason ? read.reason
            : !value ? "text_not_money"
              : "no_single_exact_row"));
    });
    return { compared, unresolved: unresolvedClaims.length, unresolvedClaims };
  }
  // A voucher on the page that the plan cannot price (no calculated pair for
  // its code) can move the shown price away from the planned total, so a
  // difference there says nothing about the page. Its price claims stay
  // unresolved, which already keeps coverage incomplete, rather than being
  // reported as mismatches against the list-price total.
  const sourceReason = staticReason(context);
  if (sourceReason) {
    return { compared: [], unresolved: claims.length, unresolvedClaims: claims.map((claim) => namedClaim("price", claim, sourceReason)) };
  }
  if (!exactMoneyFact(page?.representative_total) || voucherComparisonClaims(capture, page).unresolved > 0) {
    const reason = exactMoneyFact(page?.representative_total) ? "voucher_unpriced" : "page_total_not_exact";
    return { compared: [], unresolved: claims.length, unresolvedClaims: claims.map((claim) => namedClaim("price", claim, reason)) };
  }
  const bindings = [...new Set(claims.map((claim) => String(claim.binding)))];
  const explicit = present(page?.representative_price_binding)
    ? String(page.representative_price_binding)
    : null;
  const binding = explicit
    ? (bindings.includes(explicit) ? explicit : null)
    : (bindings.length === 1 ? bindings[0] : null);
  const compared = binding ? claims.filter((claim) => String(claim.binding) === binding)
    .map((claim) => ({ ...claim, truth: exactMoneyFact(page.representative_total) })) : [];
  const unresolvedClaims = claims.filter((claim) => String(claim.binding) !== binding)
    .map((claim) => namedClaim("price", claim, explicit ? "not_the_page_price_binding" : "more_than_one_price_binding"));
  return { compared, unresolved: unresolvedClaims.length, unresolvedClaims };
}

// One uncompared claim as the run names it: the kind, the claim's binding (the
// data-next-display path that locates its node on the page), the package and
// quantity it was tied to, the text it showed, and why it was not compared.
function namedClaim(kind, claim, reason) {
  const text = claim?.text ?? claim?.value ?? null;
  return {
    kind,
    ...(present(claim?.binding) ? { binding: String(claim.binding) } : {}),
    ...(positiveInteger(claim?.package_id) !== null ? { package_id: positiveInteger(claim.package_id) } : {}),
    ...(positiveInteger(claim?.quantity) !== null ? { quantity: positiveInteger(claim.quantity) } : {}),
    ...(present(text) ? { text: String(text).slice(0, 80) } : {}),
    reason,
  };
}

// Printed money as the SDK formats it: a symbol or code around one amount.
// With no currency context a decimal comma or anything else stays unread, so
// it is unresolved, not wrong.
function renderedMoney(text) {
  const match = decodeEntities(String(text ?? "")).replace(/[\u00a0\s]+/g, " ").trim()
    .match(/^[^\d-]*(\d[\d,]*(?:\.\d{1,2})?)\s*[A-Za-z]*$/);
  return match ? normalizeMoney(match[1]) : null;
}

export const STATIC_SOURCE_NOT_IN_RUN_CURRENCY = "static_source_not_in_run_currency";
export const CLAIM_CURRENCY_NOT_RUN_CURRENCY = "claim_currency_not_run_currency";
const CURRENCY_REASONS = new Set([STATIC_SOURCE_NOT_IN_RUN_CURRENCY, CLAIM_CURRENCY_NOT_RUN_CURRENCY]);

// Symbols a formatted price can carry, each with the currencies it may mean.
// Read longest first, so "US$" is read before "$"; a symbol spelled in letters
// ("kr", "R") is read only as a word of its own.
const CURRENCY_SYMBOLS = Object.freeze([
  ["US$", ["USD"]], ["CA$", ["CAD"]], ["AU$", ["AUD"]], ["NZ$", ["NZD"]], ["HK$", ["HKD"]],
  ["MX$", ["MXN"]], ["R$", ["BRL"]], ["C$", ["CAD"]], ["A$", ["AUD"]], ["S$", ["SGD"]],
  ["zł", ["PLN"]], ["kr", ["SEK", "NOK", "DKK", "ISK"]], ["Kč", ["CZK"]], ["Ft", ["HUF"]],
  ["lei", ["RON"]], ["лв", ["BGN"]], ["Rp", ["IDR"]], ["RM", ["MYR"]], ["Rs", ["INR", "PKR", "LKR", "NPR"]],
  ["R", ["ZAR"]],
  ["€", ["EUR"]], ["£", ["GBP"]], ["¥", ["JPY", "CNY"]], ["₹", ["INR"]], ["₩", ["KRW"]],
  ["₱", ["PHP"]], ["฿", ["THB"]], ["₺", ["TRY"]], ["₪", ["ILS"]], ["₫", ["VND"]],
  ["₽", ["RUB"]], ["₦", ["NGN"]], ["₴", ["UAH"]], ["₸", ["KZT"]], ["₵", ["GHS"]],
  ["$", ["USD", "CAD", "AUD", "NZD", "SGD", "HKD", "MXN"]],
].sort(([left], [right]) => right.length - left.length));
const ISO_CURRENCIES = new Set(typeof Intl.supportedValuesOf === "function" ? Intl.supportedValuesOf("currency") : []);
const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const wordBound = (symbol) => (/\p{L}/u.test(symbol) ? `(?<!\\p{L})${escapeRegExp(symbol)}(?!\\p{L})` : escapeRegExp(symbol));
const CURRENCY_MARKER = new RegExp(`\\b[A-Z]{3}\\b|${CURRENCY_SYMBOLS.map(([symbol]) => wordBound(symbol)).join("|")}`, "gu");

// The currencies the text around an amount names: null when it names none,
// an empty list when its markers contradict each other or it carries a
// currency sign this table does not know, so an unknown currency is never
// taken for the Map's.
function printedCurrencies(text) {
  let candidates = null;
  for (const [marker] of String(text).matchAll(CURRENCY_MARKER)) {
    const named = /^[A-Z]{3}$/.test(marker)
      ? (ISO_CURRENCIES.has(marker) ? [marker] : null)
      : CURRENCY_SYMBOLS.find(([symbol]) => symbol === marker)?.[1];
    if (!named) continue;
    candidates = candidates === null ? [...named] : candidates.filter((code) => named.includes(code));
  }
  if (/\p{Sc}/u.test(String(text).replace(CURRENCY_MARKER, ""))) return [];
  return candidates;
}

// One amount with grouping and a decimal point or comma, read once the
// currency is known: the last separator is the decimal one when it leaves one
// or two digits, and groups of three are thousands either way.
function localeAmount(digits) {
  const compact = digits.replace(/[\s\u00a0\u202f'’]/g, "");
  if (/^\d+$/.test(compact)) return normalizeMoney(compact);
  const at = Math.max(compact.lastIndexOf("."), compact.lastIndexOf(","));
  const tail = compact.slice(at + 1);
  const head = compact.slice(0, at);
  const separator = compact[at];
  const decimal = tail.length <= 2 && /^\d+$/.test(tail) && !head.includes(separator);
  const integer = decimal ? head : compact;
  const groups = integer.split(/[.,]/);
  const grouping = [...integer].filter((char) => char === "." || char === ",");
  if (new Set(grouping).size > 1 || (decimal && grouping.includes(separator))) return null;
  if (groups.length > 1 && (!/^\d{1,3}$/.test(groups[0]) || groups.slice(1).some((group) => !/^\d{3}$/.test(group)))) return null;
  return normalizeMoney(`${groups.join("")}${decimal ? `.${tail}` : ""}`);
}

// The currency context a run compares money in: the run currency, the Map's
// campaign currency (the static source's), and the currencies it lists.
function moneyContext(options) {
  const context = options?.claimCurrency;
  const upper = (value) => (present(value) ? String(value).trim().toUpperCase() : null);
  const run = upper(context?.run);
  if (!run) return null;
  return {
    run,
    // Null when the Map names no campaign.currency (a draft Map): then no
    // source claim is known to be in the run currency.
    source: upper(context.source),
    listed: [...new Set(array(context.listed).map(upper).filter(Boolean))],
  };
}

// A claim read from the page's source HTML holds the authored fallback text,
// which is in the Map's campaign currency: under another run currency it is
// not compared.
function staticReason(context) {
  return context && context.source !== context.run ? STATIC_SOURCE_NOT_IN_RUN_CURRENCY : null;
}

// A price the SDK rendered, read in the currency it was printed in. Its
// currency comes from the symbol or code printed with it, narrowed to the
// currencies the Map knows when the symbol is shared ("$"); with none printed
// it is the Map's. Only a price printed in the run currency is compared: a
// price in another one, or in one it cannot tell, stays unresolved as
// claim_currency_not_run_currency, never compared as the run currency's.
function renderedClaimMoney(text, context) {
  if (!context) return { value: renderedMoney(text) };
  const normalized = decodeEntities(String(text ?? "")).replace(/[\u00a0\u202f\s]+/g, " ").trim();
  const match = normalized.match(/^([^\d-]*?)(\d(?:[\d.,' ’]*\d)?)([^\d]*)$/);
  if (!match) return { value: null };
  const printed = printedCurrencies(`${match[1]} ${match[3]}`);
  let currency;
  if (printed === null) currency = context.source;
  else if (printed.includes(context.run)) currency = context.run;
  else {
    const known = printed.filter((code) => code === context.source || context.listed.includes(code));
    currency = (known.length === 1 ? known[0] : (printed.length === 1 ? printed[0] : null));
  }
  if (currency !== context.run) {
    return { value: null, reason: CLAIM_CURRENCY_NOT_RUN_CURRENCY, currency };
  }
  return { value: localeAmount(match[2]), currency };
}

// One distinct Exact per-unit price for the package on this page, or nothing:
// two rows of one package at different unit prices (quantity tiers, say) do not
// say which one a generic package.price means.
function exactPackageUnitPrice(page, packageId) {
  const prices = new Set(array(page?.rows)
    .filter((row) => row?.tier_from_page !== true && String(row?.package_id) === String(packageId))
    .map((row) => (row?.state === PricingState.Exact ? exactMoneyFact(row?.unit_price)?.value : null)));
  return prices.size === 1 ? [...prices][0] ?? null : null;
}

// The rendered read is the authority once it found any. When it found none, the
// source still says the claims exist, so they are not allowed to disappear.
export function packagePriceClaimCount(capture) {
  const rendered = array(capture?.rendered_package_prices);
  return rendered.length || array(capture?.package_price_claims).length;
}

/**
 * Sort a page's package.price claims into compared and unresolved. Only a
 * rendered value the SDK filled is ever compared. Each unresolved claim names
 * its reason, so the run can say what to do about it. Distinct claims only: one
 * price repeated around an upsell page is one claim.
 */
function packagePriceComparisonClaims(capture, page, context = null) {
  const rendered = array(capture?.rendered_package_prices);
  if (!rendered.length) {
    return {
      compared: [],
      unresolved: array(capture?.package_price_claims).map((claim) => namedClaim("package_price", claim, PACKAGE_PRICE_NOT_RENDERED)),
    };
  }
  const compared = [];
  const unresolved = [];
  const voucherUnpriced = voucherComparisonClaims(capture, page).unresolved > 0;
  rendered.forEach((claim) => {
    if (!claim?.filled) {
      unresolved.push(namedClaim("package_price", claim, PACKAGE_PRICE_NOT_FILLED));
      return;
    }
    const read = renderedClaimMoney(claim.text, context);
    if (read.reason) {
      unresolved.push(namedClaim("package_price", claim, read.reason));
      return;
    }
    const value = read.value;
    const truth = claim.package_id === null || voucherUnpriced ? null : exactPackageUnitPrice(page, claim.package_id);
    if (!value || !truth) {
      unresolved.push(namedClaim("package_price", claim, PACKAGE_PRICE_UNRESOLVED));
      return;
    }
    compared.push({ package_id: claim.package_id, value, truth });
  });
  return { compared, unresolved };
}

function pageForCapture(capture, journey) {
  const pages = array(journey?.pages);
  if (present(capture?.page_id)) {
    return pages.find((page) => String(page?.page_id) === String(capture.page_id)) || null;
  }
  return pages.length === 1 ? pages[0] : null;
}

function exactMoneyFact(fact) {
  if (fact?.state !== PricingState.Exact) return null;
  const value = normalizeMoney(fact.value);
  if (!value) return null;
  return { value, cents: moneyToCents(value) };
}

function exactRecurrence(row) {
  const recurrence = row?.recurrence;
  if (row?.state !== PricingState.Exact
    || recurrence?.state !== PricingState.Exact
    || recurrence?.amount?.state !== PricingState.Exact) return null;
  const amount = normalizeMoney(recurrence.amount.value);
  const count = positiveInteger(recurrence.interval_count);
  const interval = intervalUnit(recurrence.interval);
  if (!amount || count === null || !interval) return null;
  return { amount, interval_count: count, interval };
}

function recurrenceEquivalent(claim, truth) {
  if (moneyToCents(claim.amount) !== moneyToCents(truth.amount)) return false;
  if (claim.interval_count === truth.interval_count && claim.interval === truth.interval) return true;

  // One merchant's accepted monthly disclosure is the one narrow proven
  // equivalence: its API cadence is expressed as 30 days. Do not generalize rate math.
  return (claim.interval_count === 1 && claim.interval === "month"
      && truth.interval_count === 30 && truth.interval === "day")
    || (truth.interval_count === 1 && truth.interval === "month"
      && claim.interval_count === 30 && claim.interval === "day");
}

function recurrenceComparisonClaims(capture, page, context = null) {
  const compared = [];
  const unresolvedClaims = [];
  let unresolved = 0;
  const sourceReason = staticReason(context);
  array(capture?.recurrence_claims).forEach((claim) => {
    const packageId = positiveInteger(claim?.package_id);
    if (sourceReason) {
      unresolved += 1;
      unresolvedClaims.push(namedClaim("recurring", {
        package_id: packageId,
        text: `${claim?.amount} every ${claim?.interval_count} ${claim?.interval}`,
      }, sourceReason));
      return;
    }
    const matchingRows = array(page?.rows).filter((row) => row?.tier_from_page !== true && String(row?.package_id) === String(packageId));
    const truths = [];
    const seen = new Set();
    matchingRows.map(exactRecurrence).filter(Boolean).forEach((truth) => {
      const key = `${truth.amount}:${truth.interval_count}:${truth.interval}`;
      if (seen.has(key)) return;
      seen.add(key);
      truths.push(truth);
    });
    if (packageId === null || truths.length !== 1) {
      unresolved += 1;
      unresolvedClaims.push(namedClaim("recurring", {
        package_id: packageId,
        text: `${claim?.amount} every ${claim?.interval_count} ${claim?.interval}`,
      }, truths.length ? "more_than_one_recurrence" : "no_exact_recurrence"));
      return;
    }
    compared.push({ claim, truth: truths[0] });
  });
  return { compared, unresolved, unresolvedClaims };
}

function voucherComparisonClaims(capture, page) {
  const compared = [];
  const unresolvedClaims = [];
  let unresolved = 0;
  array(capture?.vouchers).forEach((voucher) => {
    const code = String(voucher?.code || "").trim();
    const statuses = [...new Set(array(page?.offers)
      .filter((offer) => String(offer?.code || "").toUpperCase() === code.toUpperCase()
        && offer?.calculation_evidence === CALCULATED_PAIR_EVIDENCE
        && offer?.state === PricingState.Exact
        && (offer?.status === "Applied" || offer?.status === "Not applied"))
      .map((offer) => offer.status))];
    if (!code || statuses.length !== 1) {
      unresolved += 1;
      unresolvedClaims.push({ kind: "voucher", ...(code ? { text: code.slice(0, 80) } : {}), reason: "voucher_not_calculated" });
      return;
    }
    compared.push({ voucher: { code }, status: statuses[0] });
  });
  return { compared, unresolved, unresolvedClaims };
}

function findingPage(capture, page) {
  return String(capture?.page_id ?? page?.page_id ?? "campaign");
}

/**
 * Pure, Exact-only diff. Unresolved, Stale, unbound, and malformed facts are
 * deliberately silent. `options.unresolvedMoneyClaims`, a reason code, skips
 * the price and recurrence comparisons: the captured amounts are in another
 * currency than the calculated totals, so neither a match nor a mismatch
 * means anything.
 */
export function diffCommercialParity(capturesValue, journey, options = {}) {
  const captures = partitionCaptures(capturesValue).valid;
  const compareMoney = !present(options.unresolvedMoneyClaims);
  const context = moneyContext(options);
  const findings = [];

  captures.forEach((capture) => {
    const page = pageForCapture(capture, journey);
    if (!page) return;
    const pageId = findingPage(capture, page);
    const source = present(capture.url) ? { url: String(capture.url) } : {};
    if (compareMoney) {
      priceComparisonClaims(capture, page, context).compared.forEach((claim) => {
        const claimed = normalizeMoney(claim?.value);
        if (!claimed || !present(claim?.binding) || moneyToCents(claimed) === claim.truth.cents) return;
        findings.push({
          type: "price-claim-mismatch",
          page_id: pageId,
          ...source,
          binding: String(claim.binding),
          claimed,
          calculated: claim.truth.value,
        });
      });
    }

    (compareMoney ? packagePriceComparisonClaims(capture, page, context).compared : []).forEach(({ package_id: packageId, value, truth }) => {
      if (moneyToCents(value) === moneyToCents(truth)) return;
      findings.push({
        type: "price-claim-mismatch",
        page_id: pageId,
        ...source,
        binding: `package.${packageId}.price`,
        package_id: packageId,
        claimed: value,
        calculated: truth,
      });
    });

    (compareMoney ? recurrenceComparisonClaims(capture, page, context).compared : []).forEach(({ claim, truth }) => {
      const packageId = positiveInteger(claim?.package_id);
      const claimed = {
        amount: normalizeMoney(claim?.amount),
        interval_count: positiveInteger(claim?.interval_count),
        interval: intervalUnit(claim?.interval),
      };
      if (packageId === null || !claimed.amount || claimed.interval_count === null || !claimed.interval) return;
      if (recurrenceEquivalent(claimed, truth)) return;
      findings.push({
        type: "cadence-disclosure-mismatch",
        page_id: pageId,
        ...source,
        package_id: packageId,
        claimed,
        calculated: truth,
      });
    });

    // A voucher the CampaignSpec binds to an upsell or downsell page reaches
    // the order only when the page carries it, which nothing above can see
    // when the page yields no voucher claim.
    if (page.page_type === "upsell" || page.page_type === "downsell") {
      const carried = new Set(array(capture.vouchers).map((voucher) => String(voucher?.code || "").trim().toUpperCase()));
      const bound = new Set(array(page.offers)
        .filter((offer) => offer?.calculation_evidence === CALCULATED_PAIR_EVIDENCE && present(offer?.code))
        .map((offer) => String(offer.code)));
      bound.forEach((code) => {
        if (carried.has(code.toUpperCase())) return;
        findings.push({ type: "voucher-not-on-page", page_id: pageId, ...source, code, claimed: "absent", calculated: "carried" });
      });
    }

    // A promo percentage above every percentage discount the CampaignSpec
    // declares is wrong copy whatever the prices are (F-258). Doctor's
    // template_contract.discount_claim_residue reads the same maximum.
    if (Number.isFinite(options.maxDiscountPercent)) {
      array(capture.discount_claims)
        .filter((claim) => Number.isFinite(claim?.claimed_percent)
          && discountClaimAboveMax(claim.claimed_percent, options.maxDiscountPercent))
        .forEach((claim) => {
          findings.push({
            type: "discount-claim-above-offer",
            page_id: pageId,
            ...source,
            claimed: formatDiscountPercent(claim.claimed_percent),
            calculated: formatDiscountPercent(options.maxDiscountPercent),
            text: String(claim.text ?? ""),
            occurrences: positiveInteger(claim.occurrences) ?? 1,
          });
        });
    }

    voucherComparisonClaims(capture, page).compared.forEach(({ voucher, status }) => {
      if (status === "Applied") return;
      const code = voucher.code;
      findings.push({
        type: "voucher-not-applied",
        page_id: pageId,
        ...source,
        code,
        claimed: "Applied",
        calculated: "Not applied",
      });
    });
  });

  return findings;
}

function component(value) {
  return String(value ?? "unknown").replace(/[^a-z0-9._-]+/gi, "-");
}

function cadenceText(value) {
  const plural = value.interval_count === 1 ? value.interval : `${value.interval}s`;
  return `${value.amount} / ${value.interval_count} ${plural}`;
}

function assertionBaseId(finding) {
  if (finding.type === "price-claim-mismatch") {
    return `${finding.type}:${component(finding.page_id)}:${component(finding.binding)}`;
  }
  if (finding.type === "cadence-disclosure-mismatch") {
    return `${finding.type}:${component(finding.page_id)}:package-${component(finding.package_id)}`;
  }
  if (finding.type === "voucher-not-applied" || finding.type === "voucher-not-on-page") {
    return `${finding.type}:${component(finding.page_id)}:${component(finding.code)}`;
  }
  if (finding.type === "discount-claim-above-offer") {
    return `${finding.type}:${component(finding.page_id)}:${component(String(finding.claimed).replace(/%$/, ""))}`;
  }
  throw new TypeError(`Unknown commercial parity finding type: ${String(finding?.type)}`);
}

// The page's URL as a test order's upsell step records it: origin and path,
// without a trailing slash, query or hash.
function pageUrlKey(value) {
  if (!present(value)) return null;
  try {
    const url = new URL(String(value));
    return `${url.origin}${url.pathname.replace(/\/+$/, "")}`;
  } catch {
    return null;
  }
}

/**
 * Accepted upsell lines on placed test orders that charged a price other than
 * the CampaignSpec offer's (F-250), by page id. A step is tied to a page by its
 * offer URL, and each matched line to its expected package by position (the
 * accepted-upsell proof matches them in that order). The offer's price is the
 * page's one Exact calculated row for that package and quantity; with none, or
 * an order in another currency, nothing is claimed. A persisted line price is
 * read as the line total or the unit price, and only a price neither reading
 * matches is a mismatch.
 */
function orderChargeMismatchesByPage(testOrdersValue, captureMatches, { currency = null } = {}) {
  const pagesByUrl = new Map();
  captureMatches.forEach(({ capture, page }) => {
    const key = pageUrlKey(capture?.url);
    if (key && page && (page.page_type === "upsell" || page.page_type === "downsell")) pagesByUrl.set(key, page);
  });
  const byPage = new Map();
  if (!pagesByUrl.size) return byPage;
  array(testOrdersValue).forEach((order) => {
    const orderCurrency = order?.verification?.currency;
    if (present(currency) && present(orderCurrency) && String(currency).toUpperCase() !== String(orderCurrency).toUpperCase()) return;
    array(order?.upsell_steps).forEach((step) => {
      if (step?.path !== "accept") return;
      const page = pagesByUrl.get(pageUrlKey(step.offer_url));
      const match = step?.verification?.accepted_upsell_match;
      if (!page || match?.ok !== true) return;
      const items = array(match.expected_items);
      const lines = array(match.matched_lines);
      if (!items.length || items.length !== lines.length) return;
      items.forEach((item, index) => {
        const quantity = Number(item?.quantity || 1);
        const rows = array(page.rows).filter((row) => row?.state === PricingState.Exact
          && String(row.package_id) === String(item?.package_id)
          && Number(row.quantity) === quantity);
        const truth = rows.length === 1 ? exactMoneyFact(rows[0].final) : null;
        const line = lines[index];
        const raw = line?.price_incl_tax ?? line?.price;
        const charged = present(raw) ? normalizeMoney(String(raw)) : null;
        if (!truth || !charged) return;
        const chargedCents = moneyToCents(charged);
        if (chargedCents === truth.cents || chargedCents * quantity === truth.cents) return;
        const pageId = String(page.page_id);
        if (!byPage.has(pageId)) byPage.set(pageId, []);
        byPage.get(pageId).push({
          order: order?.next_order_id ?? order?.ref_id ?? null,
          path: order?.path ?? null,
          package_id: String(item.package_id),
          quantity,
          charged,
          offer_price: truth.value,
        });
      });
    });
  });
  return byPage;
}

// A page-side voucher or price finding is a blocker when a placed order on
// that page was charged a price other than the spec offer's (F-250); on its
// own it stays a warning, so a page priced by a live voucher is unaffected.
function withOrderCharge(assertion, charges) {
  if (!charges?.length) return assertion;
  const charge = charges[0];
  const said = assertion.evidence?.type === "price-claim-mismatch" ? `page shows ${assertion.actual}` : assertion.actual;
  return {
    ...assertion,
    status: "fail",
    severity: "blocker",
    actual: `${said.replace(/\.$/, "")}. Test order ${charge.order ?? "(no id)"} (${charge.path ?? "path unknown"}) accepted package ${charge.package_id} on this page and was charged ${charge.charged}; the CampaignSpec offer prices it at ${charge.offer_price}.`,
    evidence: { ...assertion.evidence, order_charges: charges },
  };
}

function assertionForFinding(finding, id) {
  const common = {
    id,
    family: "pricing",
    page: finding.page_id || "campaign",
    ...(finding.url ? { url: finding.url } : {}),
    status: "warn",
    severity: "warn",
  };
  if (finding.type === "price-claim-mismatch") {
    return {
      ...common,
      expected: finding.calculated,
      actual: finding.claimed,
      evidence: {
        type: finding.type,
        binding: finding.binding,
        ...(finding.package_id !== undefined ? { package_id: finding.package_id } : {}),
      },
    };
  }
  if (finding.type === "cadence-disclosure-mismatch") {
    return {
      ...common,
      expected: cadenceText(finding.calculated),
      actual: cadenceText(finding.claimed),
      evidence: {
        type: finding.type,
        package_id: finding.package_id,
        claimed: finding.claimed,
        calculated: finding.calculated,
      },
    };
  }
  if (finding.type === "voucher-not-applied") {
    return {
      ...common,
      expected: "Applied",
      actual: "Not applied",
      evidence: { type: finding.type, code: finding.code },
    };
  }
  if (finding.type === "voucher-not-on-page") {
    return {
      ...common,
      expected: `page ${finding.page_id} carries voucher ${finding.code}, which the CampaignSpec binds to it`,
      actual: `page ${finding.page_id} does not carry voucher ${finding.code}, so an order placed there will not get that offer. On a starter page, set the voucher in the page's upsell offer settings; on a hand-built page, add the voucher to the offer the page sells. Then rebuild and re-run qa run.`,
      evidence: { type: finding.type, code: finding.code },
    };
  }
  if (finding.type === "discount-claim-above-offer") {
    const times = finding.occurrences === 1 ? "once" : `${finding.occurrences} times`;
    return {
      ...common,
      status: "fail",
      expected: `discount claims at or below ${finding.calculated}, the largest percentage discount the CampaignSpec declares`,
      actual: `page ${finding.page_id} claims ${finding.claimed} ("${finding.text}", ${times}). Correct the figure to the campaign's actual offers, rebuild and re-run qa run.`,
      evidence: { type: finding.type, claimed: finding.claimed, max_spec_percent: finding.calculated, occurrences: finding.occurrences },
    };
  }
  throw new TypeError(`Unknown commercial parity finding type: ${String(finding?.type)}`);
}

export function serializeCommercialFindings(findingsValue, options = {}) {
  const chargesFor = (finding) => (finding.type === "voucher-not-on-page" || finding.type === "price-claim-mismatch"
    ? options.orderCharges?.get?.(String(finding.page_id)) : null);
  // A finding a placed order's charge backs is a blocker (F-250), so, like the
  // currency blocker, the assertion budget never hides it: it is serialized
  // first and outside the budget.
  const all = array(findingsValue);
  const charged = all.filter((finding) => chargesFor(finding)?.length);
  const findings = all.filter((finding) => !chargesFor(finding)?.length);
  const requestedAssertionLimit = Number(options.maxAssertions);
  const maxAssertions = Number.isInteger(requestedAssertionLimit) && requestedAssertionLimit >= 0
    ? Math.max(0, requestedAssertionLimit - charged.length)
    : Number.POSITIVE_INFINITY;
  const overflow = Math.max(0, findings.length - maxAssertions);
  const detailedFindingCount = overflow > 0 && maxAssertions > 0
    ? maxAssertions - 1
    : Math.min(findings.length, maxAssertions);
  const idCounts = new Map();
  const assertions = [...charged, ...findings.slice(0, detailedFindingCount)].map((finding) => {
    const base = assertionBaseId(finding);
    const count = idCounts.get(base) || 0;
    idCounts.set(base, count + 1);
    const suffix = count === 0 ? "" : `:${count + 1}`;
    return withOrderCharge(assertionForFinding(finding, `${base}${suffix}`), chargesFor(finding));
  });
  const omittedFindingCount = findings.length - detailedFindingCount;
  if (omittedFindingCount > 0 && maxAssertions > 0) {
    assertions.push({
      id: "commercial-parity:additional-findings",
      family: "pricing",
      page: "campaign",
      status: "warn",
      severity: "warn",
      expected: "Every proven commercial mismatch serialized individually",
      actual: `${omittedFindingCount} additional proven mismatch${omittedFindingCount === 1 ? "" : "es"} retained in verdict.commercial.findings`,
      evidence: {
        type: "commercial-assertion-overflow",
        omitted_finding_count: omittedFindingCount,
      },
    });
  }
  return { assertions, omittedFindingCount };
}

// How many uncompared claims the report names one by one; the counts stay
// whole when a funnel has more.
export const UNRESOLVED_CLAIMS_LISTED = 50;

export const RECURRING_CLAIM_ABSENT_CODE = "commercial_parity.recurring_claim_absent";

/**
 * A subscription package a page renders with no recurring claim extracted for
 * it (#533). The diff above is silent when there is nothing to compare, which
 * is exactly how a page whose rebill copy could not be read used to pass. This
 * is incomplete evidence, not a mismatch: it names the package, never a price.
 * `subscriptionRefsByPage` maps a page id to the refs the spec says recur;
 * a capture carries the package refs its page renders as
 * `rendered_package_refs`. A capture that failed extraction is skipped — that
 * failure is already its own issue — and so is one with no page id: there is
 * no page to hold its subscriptions against, and it is never keyed as "null".
 */
export function recurringClaimAbsences(capturesValue, subscriptionRefsByPage) {
  const absences = [];
  const seen = new Set();
  partitionCaptures(capturesValue).valid.forEach((capture) => {
    if (!present(capture.page_id)) return;
    const pageId = String(capture.page_id);
    const subscriptions = subscriptionRefsByPage?.get?.(pageId);
    if (!subscriptions?.size) return;
    const claimed = new Set(capture.recurrence_claims.map((claim) => String(claim.package_id)));
    array(capture.rendered_package_refs).map(String).forEach((ref) => {
      const key = `${pageId}\u0000${ref}`;
      if (!subscriptions.has(ref) || claimed.has(ref) || seen.has(key)) return;
      seen.add(key);
      absences.push({ type: "recurring-claim-absent", page_id: pageId, ...(present(capture.url) ? { url: String(capture.url) } : {}), package_id: ref });
    });
  });
  return absences;
}

export function recurringClaimAbsentAssertions(absences, { maxAssertions = Number.POSITIVE_INFINITY } = {}) {
  return array(absences).slice(0, Math.max(0, maxAssertions)).map((absence) => ({
    id: `${RECURRING_CLAIM_ABSENT_CODE}:${component(absence.page_id)}:package-${component(absence.package_id)}`,
    family: "pricing",
    page: absence.page_id || "campaign",
    ...(absence.url ? { url: absence.url } : {}),
    status: "warn",
    severity: "warn",
    expected: `a readable recurring (rebill) claim for subscription package ${absence.package_id}`,
    actual: `no recurring claim extracted for package ${absence.package_id}`,
    evidence: { type: absence.type, code: RECURRING_CLAIM_ABSENT_CODE, package_id: absence.package_id },
  }));
}

/**
 * Build the runner-facing commercial evidence section and flat QA assertions.
 * `countsOnly` retains matched array lengths without walking claim elements.
 */
export function createCommercialParityReport(capturesValue, journey, options = {}) {
  const countsOnly = options.countsOnly === true;
  const moneyReason = present(options.unresolvedMoneyClaims) ? String(options.unresolvedMoneyClaims) : null;
  const { valid: captures, invalid: invalidCaptures } = partitionCaptures(capturesValue, { countsOnly });
  const context = moneyReason ? null : moneyContext(options);
  const findings = countsOnly ? [] : diffCommercialParity(captures, journey, {
    unresolvedMoneyClaims: moneyReason,
    claimCurrency: options.claimCurrency,
    maxDiscountPercent: options.maxDiscountPercent,
  });
  const captureMatches = captures.map((capture) => ({ capture, page: pageForCapture(capture, journey) }));
  const orderCharges = countsOnly ? new Map() : orderChargeMismatchesByPage(options.testOrders, captureMatches, { currency: options.orderCurrency });
  const { assertions, omittedFindingCount } = countsOnly
    ? { assertions: [], omittedFindingCount: 0 }
    : serializeCommercialFindings(findings, { ...options, orderCharges });
  const matched = captureMatches.filter((entry) => entry.page);
  const unmatchedPages = captureMatches.filter((entry) => !entry.page)
    .map(({ capture }) => ({
      page_id: present(capture.page_id) ? String(capture.page_id) : null,
      ...(present(capture.url) ? { url: String(capture.url) } : {}),
    }));
  const pageKeys = new Set(matched.map(({ page }) => String(page.page_id ?? "page")));
  const expectedPages = array(journey?.pages);
  const missingPages = expectedPages
    .filter((page) => !pageKeys.has(String(page?.page_id ?? "page")))
    .map((page) => ({ page_id: present(page?.page_id) ? String(page.page_id) : null }));
  const extractedPriceClaims = matched.reduce(
    (sum, { capture }) => sum + bundlePriceClaimCount(capture) + packagePriceClaimCount(capture),
    0,
  );
  const extractedRecurrenceClaims = matched.reduce(
    (sum, { capture }) => sum + capture.recurrence_claims.length,
    0,
  );
  const extractedVoucherClaims = matched.reduce(
    (sum, { capture }) => sum + capture.vouchers.length,
    0,
  );
  const packagePriceCounts = {
    extracted: matched.reduce((sum, { capture }) => sum + packagePriceClaimCount(capture), 0),
    compared: 0,
  };
  const packagePriceUnresolved = {};
  const unresolvedClaims = [];
  const nameOn = (capture, page) => (claim) => unresolvedClaims.push({ page_id: findingPage(capture, page), ...claim });
  // Claims left uncompared because they are not in the run currency, by kind
  // and reason: the run names these apart from claims it could not tie.
  const currencyUnresolved = { price: {}, recurring: {} };
  const tallyCurrency = (kind) => (claim) => {
    if (CURRENCY_REASONS.has(claim.reason)) currencyUnresolved[kind][claim.reason] = (currencyUnresolved[kind][claim.reason] || 0) + 1;
  };
  const pagesWithComparedPrices = new Set();
  const priceComparisonCounts = countsOnly || moneyReason
    ? { compared: 0, unresolved: extractedPriceClaims }
    : matched.reduce((counts, { capture, page }) => {
      const comparison = priceComparisonClaims(capture, page, context);
      const packagePrices = packagePriceComparisonClaims(capture, page, context);
      packagePriceCounts.compared += packagePrices.compared.length;
      packagePrices.unresolved.forEach((claim) => {
        if (CURRENCY_REASONS.has(claim.reason)) return;
        packagePriceUnresolved[claim.reason] = (packagePriceUnresolved[claim.reason] || 0) + 1;
      });
      comparison.unresolvedClaims.forEach(tallyCurrency("price"));
      packagePrices.unresolved.forEach(tallyCurrency("price"));
      comparison.unresolvedClaims.forEach(nameOn(capture, page));
      packagePrices.unresolved.forEach(nameOn(capture, page));
      const compared = comparison.compared.length + packagePrices.compared.length;
      if (compared > 0) pagesWithComparedPrices.add(page);
      counts.compared += compared;
      counts.unresolved += comparison.unresolved + packagePrices.unresolved.length;
      return counts;
    }, { compared: 0, unresolved: 0 });
  const recurrenceComparisonCounts = countsOnly || moneyReason
    ? { compared: 0, unresolved: extractedRecurrenceClaims }
    : matched.reduce((counts, { capture, page }) => {
      const comparison = recurrenceComparisonClaims(capture, page, context);
      comparison.unresolvedClaims.forEach(nameOn(capture, page));
      comparison.unresolvedClaims.forEach(tallyCurrency("recurring"));
      counts.compared += comparison.compared.length;
      counts.unresolved += comparison.unresolved;
      return counts;
    }, { compared: 0, unresolved: 0 });
  const voucherComparisonCounts = countsOnly
    ? { compared: 0, unresolved: extractedVoucherClaims }
    : matched.reduce((counts, { capture, page }) => {
      const comparison = voucherComparisonClaims(capture, page);
      comparison.unresolvedClaims.forEach(nameOn(capture, page));
      counts.compared += comparison.compared.length;
      counts.unresolved += comparison.unresolved;
      return counts;
    }, { compared: 0, unresolved: 0 });
  const uncomparedQueryClaims = countsOnly
    ? []
    : matched.flatMap(({ capture, page }) => {
      if (pagesWithComparedPrices.has(page)) return [];
      return array(capture.query_price_claims)
        .map((claim) => ({
          page_id: findingPage(capture, page),
          kind: "query_price",
          binding: `data-next-query="${claim.binding}"`,
          reason: SDK_05_QUERY_PRICE_NOT_COMPARED,
        }));
    });
  uncomparedQueryClaims.forEach((claim) => unresolvedClaims.push(claim));

  return {
    schema_version: COMMERCIAL_PARITY_SCHEMA_VERSION,
    checked_pages: pageKeys.size,
    invalid_capture_count: invalidCaptures.length,
    invalid_captures: invalidCaptures,
    unmatched_page_count: unmatchedPages.length,
    unmatched_pages: unmatchedPages,
    missing_page_count: missingPages.length,
    missing_pages: missingPages,
    coverage_complete: !countsOnly
      && invalidCaptures.length === 0
      && unmatchedPages.length === 0
      && missingPages.length === 0
      && priceComparisonCounts.unresolved === 0
      && recurrenceComparisonCounts.unresolved === 0
      && voucherComparisonCounts.unresolved === 0
      && uncomparedQueryClaims.length === 0,
    extracted_price_claims: extractedPriceClaims,
    compared_price_claims: priceComparisonCounts.compared,
    unresolved_price_claims: priceComparisonCounts.unresolved,
    package_price_claims: { ...packagePriceCounts, unresolved: packagePriceUnresolved },
    ...(uncomparedQueryClaims.length ? { uncompared_query_price_claims: uncomparedQueryClaims.length } : {}),
    extracted_recurrence_claims: extractedRecurrenceClaims,
    compared_recurrence_claims: recurrenceComparisonCounts.compared,
    unresolved_recurrence_claims: recurrenceComparisonCounts.unresolved,
    extracted_voucher_claims: extractedVoucherClaims,
    compared_voucher_claims: voucherComparisonCounts.compared,
    unresolved_voucher_claims: voucherComparisonCounts.unresolved,
    unresolved_claims: unresolvedClaims.slice(0, UNRESOLVED_CLAIMS_LISTED),
    ...(moneyReason && extractedPriceClaims + extractedRecurrenceClaims > 0
      ? { unresolved_money_claims_reason: moneyReason }
      : {}),
    ...(Object.keys(currencyUnresolved.price).length || Object.keys(currencyUnresolved.recurring).length
      ? { unresolved_money_claims: currencyUnresolved }
      : {}),
    serialized_assertion_count: assertions.length,
    omitted_assertion_count: omittedFindingCount,
    findings,
    assertions,
  };
}
