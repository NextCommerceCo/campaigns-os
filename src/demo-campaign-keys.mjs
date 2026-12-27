// Starter-template demo campaign keys (#701).
//
// A Page Kit scaffold made without --api-key keeps the starter templates' demo
// key in assets/config.js, so its pages run against NEXT's demo campaign: real
// prices, a working cart and checkout. That is fine for a human looking
// around. It is not proof about a merchant's campaign, so the runs that speak
// for one (packet-mode doctor, qa run) refuse a demo-bound page, and a packet
// or spec that names a demo key as the campaign's key.
//
// `doctor --built` on a raw family render does not refuse: the certified
// family fixtures are those renders and carry the demo keys on purpose.
//
// The keys live in contracts/demo-campaign-keys.v0.json so templates can add
// or rotate one without a code change.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const DEMO_CAMPAIGN_KEYS_PATH = join(dirname(fileURLToPath(import.meta.url)), "..", "contracts", "demo-campaign-keys.v0.json");

let cached = null;
let cachedFamiliesByKey = null;

function loadDemoCampaignKeyContract() {
  if (!cached) {
    const raw = JSON.parse(readFileSync(DEMO_CAMPAIGN_KEYS_PATH, "utf8"));
    cached = parseDemoCampaignKeys(raw);
    cachedFamiliesByKey = parseDemoCampaignKeyFamilies(raw);
  }
}

export function demoCampaignKeys() {
  loadDemoCampaignKeyContract();
  return cached;
}

export function parseDemoCampaignKeyFamilies(contract) {
  parseDemoCampaignKeys(contract);
  const byKey = new Map();
  for (const entry of contract.keys) {
    const key = entry.key.trim();
    const families = Array.isArray(entry.families)
      ? entry.families.map((family) => String(family || "").trim().toLowerCase()).filter(Boolean)
      : [];
    const set = byKey.get(key) || new Set();
    for (const family of families) set.add(family);
    byKey.set(key, set);
  }
  return byKey;
}

// The file is hand-edited, so a malformed edit fails loudly here instead of
// quietly dropping a key and disarming the refusal.
export function parseDemoCampaignKeys(contract) {
  const where = "contracts/demo-campaign-keys.v0.json";
  if (contract?.schema_version !== "demo-campaign-keys/v0") throw new Error(`${where}: schema_version must be "demo-campaign-keys/v0".`);
  if (!Array.isArray(contract.keys) || contract.keys.length === 0) throw new Error(`${where}: keys must be a non-empty array.`);
  return new Set(contract.keys.map((entry, index) => {
    const key = typeof entry?.key === "string" ? entry.key.trim() : "";
    if (!key) throw new Error(`${where}: keys[${index}] must be an object with a non-empty string key.`);
    return key;
  }));
}

export function isDemoCampaignKey(value) {
  return typeof value === "string" && demoCampaignKeys().has(value.trim());
}

// Raw starter-template renders (`_site/<family>/`) carry their family's demo
// key intentionally; built merchant campaigns under any other route do not.
export function isStarterFamilyDemoKey(value, familySlug) {
  if (typeof value !== "string" || typeof familySlug !== "string") return false;
  const slug = familySlug.trim().toLowerCase();
  if (!slug) return false;
  loadDemoCampaignKeyContract();
  return cachedFamiliesByKey.get(value.trim())?.has(slug) === true;
}

// The how-to-fix sentence every refusal ends with. The file comes first because
// `npm run config` prompts: with no interactive terminal it can exit 0 and
// leave the demo key in place.
export const DEMO_CAMPAIGN_KEY_FIX = "Put the merchant campaign's own key in src/<slug>/assets/config.js (or run `npm run config` in an interactive terminal), then rebuild.";

// Two sentences: where the demo key is, and how to bind the merchant's campaign.
export function demoBoundPageMessage(where) {
  return `${where} is bound to a starter-template demo campaign key, so it runs against NEXT's demo campaign, not the merchant's. ${DEMO_CAMPAIGN_KEY_FIX}`;
}

export function demoKeyDeclaredMessage(source) {
  return `The Campaigns API key in ${source} is a starter-template demo campaign key, so every check and record would describe NEXT's demo campaign, not the merchant's. Put the merchant campaign's own key there.`;
}
