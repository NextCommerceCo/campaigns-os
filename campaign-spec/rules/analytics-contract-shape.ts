/**
 * AnalyticsContractShape — validates the optional top-level `analytics` block
 * when present. The block declares a campaign's analytics/attribution/param
 * contract so doctor + QA can validate against intent (cf. a production
 * `?reviews=n`-has-no-handler QA finding and a production Redtrack param
 * conflict — both are gaps that had no declared contract to check against).
 *
 * The block is fully OPTIONAL — a spec without `analytics` is silent (SDK
 * defaults apply, exactly as today). When `analytics` IS set, this rule catches
 * authoring drift before doctor/QA see it. Every check is `warning` severity:
 * authoring guidance, not a build blocker (matches DesignSourceShape).
 *
 * Checks:
 *   0. If `analytics` is present but not a plain object (a non-plain-object
 *      value: string, array, number, boolean, boxed primitive, class instance,
 *      etc.), warn once and stop — there is no contract shape to inspect.
 *      Genuinely-absent `analytics` stays silent (optional, non-gating).
 *   1. `mode`, if present, is one of auto | manual | disabled.
 *   2. Each provider: `blockedEvents` (when present) is a string[], and each
 *      entry is a known SDK `dl_*` event (a misspelled/legacy name like
 *      "purchase" blocks nothing — the original drift bug this keystone closes);
 *      an enabled gtm provider should declare `containerId`, facebook `pixelId`,
 *      custom `endpoint` (warning — the id is what doctor/QA bind to).
 *   3. Each `out_of_band_pixels[]` entry has a non-empty `vendor`.
 *   4. Each `manual_events[]` entry has a non-empty `event`; if it names a
 *      `page`, that page id must exist; a purchase manual event SHOULD name a
 *      page (the first-upsell placement footgun — beacons lost in the
 *      checkout→upsell redirect when placed on checkout).
 *   5. Each `params.content[]` entry has a non-empty `name`; referenced `pages`
 *      must exist (a content param pointing at a missing page is the
 *      `?reviews=n`-with-no-handler gap, inverted).
 *   6. `params.tracking.click_id`, when present, declares both `inbound` and
 *      `maps_to` (half a mapping silently drops the affiliate click id).
 *   7. `params.tracking.preserve` / `utmTransfer.paramsToCopy`, when present,
 *      are string[].
 *   8. If analytics is active (the block is present and mode is not
 *      "disabled"; missing mode means SDK defaults apply), runtime/global_config
 *      sdk_version should be an exact released semver >= the SDK identity
 *      baseline so events carry campaign/session ids.
 *   9. `vendors`, when present, is an object keyed by one of the eight
 *      starter-template vendor keys (analytics-vendors.ts); an unknown key is
 *      carried but compiles to no campaigns.json key, so nothing loads it. Each
 *      enabled vendor declares an `id` (the compiler skips a vendor without
 *      one), and `allowedEvents` / `blockedEvents` are string arrays. The
 *      id-format, placeholder and event-name checks for vendors live with the
 *      ops registry the Map Builder export gate composes on top of this rule,
 *      so they are not repeated here.
 *  10. On an SDK pin of exactly 0.5.0, `providers.*.blockedEvents` does
 *      nothing: 0.5.0 reads only each provider's `enabled`. 0.5.1 reads it
 *      again, deprecated (src/compat/analytics/blocked.ts), so a pin of 0.5.1
 *      or later is silent. 0.5.2 adds
 *      `nextConfig.analytics.destinations.<gtm|ga4|meta|rudderstack>.blockedEvents`
 *      (src/analytics/destinations.ts), which takes tracking event names such
 *      as `upsell_completed` (`gtm` also takes `dl_*` names), so the advice is
 *      to pin 0.5.1 or later, or 0.5.2 or later and move the list there. On
 *      any 0.5 pin an enabled `providers.custom` does nothing: the SDK lists
 *      `custom` as unsupported (src/compat/legacy/globals.ts); send to the
 *      endpoint from `next.analytics.on('*', …)` (0.5 migrating-from-0.4.md).
 *      Where 0.5.1+ does read blockedEvents, naming a dl_* event 0.5 never
 *      sends (`dl_package_swapped`) blocks nothing, and is warned.
 */

import type { CampaignSpec, Rule, Violation } from '../types.ts'
import {
  CAMPAIGN_CART_ANALYTICS_IDENTITY_MIN_SDK_VERSION,
  isKnownDlEvent,
} from '../analytics-vocabulary.ts'
import { ANALYTICS_VENDOR_KEYS, analyticsVendorByKey } from '../analytics-vendors.ts'

const VALID_MODES = new Set(['auto', 'manual', 'disabled'])
// The first SDK whose analytics config is `destinations`, reading only
// `enabled` from the 0.4.x `providers` block.
const SDK_05_ANALYTICS_VERSION = '0.5.0'
// The first 0.5 release that reads `providers.<x>.blockedEvents` again.
const SDK_05_BLOCKED_EVENTS_READ_AGAIN_VERSION = '0.5.1'
// The first 0.5 release with `destinations.<name>.blockedEvents`.
const SDK_05_DESTINATION_BLOCKED_EVENTS_VERSION = '0.5.2'
const PURCHASE_EVENT = /^(?:dl_)?purchase$/i
// dl_* events 0.5 never sends, so blocking one on a 0.5 pin blocks nothing.
// A package change is a dl_remove_from_cart and a dl_add_to_cart from 0.5.0.
const DL_EVENTS_NOT_SENT_FROM_SDK_05: Record<string, string> = {
  dl_package_swapped: 'dl_remove_from_cart and dl_add_to_cart',
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0
}

function isStringArray(value: unknown): boolean {
  return Array.isArray(value) && value.every((v) => typeof v === 'string')
}

function isPlainAnalyticsObject(value: unknown): value is Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const proto = Object.getPrototypeOf(value)
  return proto === Object.prototype || proto === null
}

function parseReleasedVersion(version: string): number[] | null {
  const match = version.trim().match(/^v?(\d+)\.(\d+)\.(\d+)$/)
  if (!match) return null
  return [Number(match[1]), Number(match[2]), Number(match[3])]
}

function compareVersions(a: string, b: string): number | null {
  const left = parseReleasedVersion(a)
  const right = parseReleasedVersion(b)
  if (!left || !right) return null
  for (let i = 0; i < 3; i += 1) {
    if (left[i] > right[i]) return 1
    if (left[i] < right[i]) return -1
  }
  return 0
}

function sdkVersionRef(spec: CampaignSpec): { version: string; path: string } | null {
  const runtimeVersion = spec.runtime?.sdk_version
  if (isNonEmptyString(runtimeVersion)) return { version: runtimeVersion, path: '/runtime/sdk_version' }
  const globalVersion = spec.global_config?.sdk_version
  if (isNonEmptyString(globalVersion)) return { version: globalVersion, path: '/global_config/sdk_version' }
  return null
}

function analyticsContractIsActive(analytics: Record<string, unknown>): boolean {
  // A present analytics block with no mode still means "SDK defaults apply";
  // either supported explicit disable mechanism opts out of the SDK identity
  // baseline check.
  return analytics.enabled !== false && analytics.mode !== 'disabled'
}

function collectPageIds(spec: CampaignSpec): { pageIds: Set<string>; checkoutPageIds: Set<string> } {
  const pageIds = new Set<string>()
  const checkoutPageIds = new Set<string>()
  for (const funnel of spec.funnels ?? []) {
    for (const page of funnel.pages ?? []) {
      if (isNonEmptyString(page.id)) {
        pageIds.add(page.id)
        if (page.type === 'checkout') checkoutPageIds.add(page.id)
      }
    }
  }
  return { pageIds, checkoutPageIds }
}

export const AnalyticsContractShape: Rule = {
  id: 'AnalyticsContractShape',
  severity: 'warning',
  // Dual tag is intentional and matches every sibling pure-spec rule
  // (StoreProfileShape, DesignSourceShape, AssemblyHintsShape, …): the rule is
  // cheap enough for per-keystroke Map Builder (`fast`) AND needs no live
  // deployment (`spec-only`). `fastRules`/`specOnlyRules` are mutually-exclusive
  // FILTERED VIEWS of `allRules` (see rules/index.ts) — a validation pass runs
  // exactly one RuleSet, and `allRules` lists each rule once, so a dual-tagged
  // rule never double-runs. (Surfaced in a downstream consumer-PR review.)
  tags: ['fast', 'spec-only'],

  check(spec: CampaignSpec): Violation[] {
    const violations: Violation[] = []
    const analytics = spec.analytics
    // Genuinely-absent analytics stays silent: the block is OPTIONAL and
    // non-gating (SDK defaults apply). But a PRESENT-but-non-object value
    // (`analytics: "auto"`, an array, a primitive) is authoring drift the
    // author wants to hear about — warn, then stop (no shape to inspect).
    if (analytics === undefined || analytics === null) return violations
    // Reject any non-plain-object value: primitives, arrays, and boxed
    // primitives (new String("auto") passes `typeof === 'object'` but is not a
    // plain contract block). Only Object.prototype and null-prototype objects
    // are accepted as valid analytics blocks.
    if (!isPlainAnalyticsObject(analytics)) {
      const label = Array.isArray(analytics) ? 'an array' : typeof analytics !== 'object' ? typeof analytics : 'a non-plain object'
      violations.push({
        ruleId: 'AnalyticsContractShape',
        severity: 'warning',
        message: 'analytics must be an object (the analytics/attribution contract block); got ' + label + '.',
        path: '/analytics',
        data: { check: 'analytics-shape' },
      })
      return violations
    }

    const warn = (message: string, path: string, check: string, data: Record<string, unknown> = {}) => {
      violations.push({
        ruleId: 'AnalyticsContractShape',
        severity: 'warning',
        message,
        path,
        data: { check, ...data },
      })
    }

    // 8. SDK identity baseline
    const versionRef = sdkVersionRef(spec)
    if (analyticsContractIsActive(analytics) && versionRef) {
      const comparison = compareVersions(versionRef.version, CAMPAIGN_CART_ANALYTICS_IDENTITY_MIN_SDK_VERSION)
      if (comparison === null) {
        warn(
          `analytics is declared, but Campaign Cart SDK version "${versionRef.version}" is not an exact released semver pin. Use a concrete release such as "${CAMPAIGN_CART_ANALYTICS_IDENTITY_MIN_SDK_VERSION}" so Campaigns OS can verify whether campaign_* identifiers and ncsid-backed campaign_session_id are stamped on every event (${CAMPAIGN_CART_ANALYTICS_IDENTITY_MIN_SDK_VERSION} through 0.4.x).`,
          versionRef.path,
          'sdk-version-unparseable',
          {
            sdkVersion: versionRef.version,
            expectedFormat: 'MAJOR.MINOR.PATCH',
            minimumSdkVersion: CAMPAIGN_CART_ANALYTICS_IDENTITY_MIN_SDK_VERSION,
          },
        )
      } else if (comparison < 0) {
        warn(
          `analytics is declared, but Campaign Cart SDK ${versionRef.version} is below ${CAMPAIGN_CART_ANALYTICS_IDENTITY_MIN_SDK_VERSION}. campaign_* identifiers and ncsid-backed campaign_session_id are stamped on every event from ${CAMPAIGN_CART_ANALYTICS_IDENTITY_MIN_SDK_VERSION} through 0.4.x; upgrade the SDK for analytics attribution/joinability or record the intentional pin.`,
          versionRef.path,
          'sdk-identity-baseline',
          {
            sdkVersion: versionRef.version,
            minimumSdkVersion: CAMPAIGN_CART_ANALYTICS_IDENTITY_MIN_SDK_VERSION,
          },
        )
      }
    }

    // 1. mode
    if (analytics.mode !== undefined && !VALID_MODES.has(String(analytics.mode))) {
      warn(
        `analytics.mode "${String(analytics.mode)}" is not recognized; expected auto | manual | disabled.`,
        '/analytics/mode',
        'mode-invalid',
        { mode: analytics.mode },
      )
    }

    // 2. providers
    const sdk05 = versionRef !== null && (compareVersions(versionRef.version, SDK_05_ANALYTICS_VERSION) ?? -1) >= 0
    const blockedEventsIgnored =
      sdk05 && (compareVersions(versionRef!.version, SDK_05_BLOCKED_EVENTS_READ_AGAIN_VERSION) ?? 1) < 0
    const providers = analytics.providers
    if (providers && typeof providers === 'object' && !Array.isArray(providers)) {
      for (const [kind, provider] of Object.entries(providers)) {
        if (!provider || typeof provider !== 'object') continue
        const base = `/analytics/providers/${kind}`
        // Asymmetry accepted by design (downstream consumer-PR review): a
        // provider with `enabled:false` that still carries containerId/pixelId/
        // endpoint gets no signal. A disabled provider keeping its id is a
        // legitimate, common pattern (staged rollout, env-toggled, kept for
        // reference) — flagging it would be noise, and "off accidentally" is not
        // distinguishable from "off by design" at spec level. We only validate
        // ENABLED providers' binding ids; disabled providers are left alone.
        const enabled = provider.enabled !== false
        if (provider.blockedEvents !== undefined && !isStringArray(provider.blockedEvents)) {
          warn(`analytics.providers.${kind}.blockedEvents must be an array of event-name strings.`, `${base}/blockedEvents`, 'blocked-events-shape', { kind })
        } else if (isStringArray(provider.blockedEvents)) {
          // Each blocked event must be a known SDK dl_* event. blockedEvents
          // matches by EXACT event name at runtime, so a misspelled or legacy
          // name (e.g. "purchase" instead of "dl_purchase") silently blocks
          // nothing — caught here at doctor time, not in production.
          const blocked = provider.blockedEvents as string[]
          blocked.forEach((evt, i) => {
            if (!isKnownDlEvent(evt)) {
              warn(`analytics.providers.${kind}.blockedEvents[${i}] "${evt}" is not a known SDK dl_* event. blockedEvents matches by exact event name, so a misspelled or legacy name (e.g. "purchase" instead of "dl_purchase") blocks nothing.`, `${base}/blockedEvents/${i}`, 'blocked-event-unknown', { kind, event: evt })
            } else if (sdk05 && !blockedEventsIgnored && Object.hasOwn(DL_EVENTS_NOT_SENT_FROM_SDK_05, evt)) {
              warn(`analytics.providers.${kind}.blockedEvents[${i}] "${evt}" blocks nothing on Campaign Cart SDK ${versionRef!.version}: 0.5 never sends it. A package change arrives as ${DL_EVENTS_NOT_SENT_FROM_SDK_05[evt]}.`, `${base}/blockedEvents/${i}`, 'blocked-event-not-sent-sdk-05', { kind, event: evt, sdkVersion: versionRef!.version })
            }
          })
        }
        if (enabled && kind === 'gtm' && !isNonEmptyString(provider.containerId)) {
          warn(`analytics.providers.gtm is enabled but has no containerId (e.g. "GTM-…"); doctor/QA bind to it.`, `${base}/containerId`, 'gtm-container-missing', { kind })
        }
        if (enabled && kind === 'facebook' && !isNonEmptyString(provider.pixelId)) {
          warn(`analytics.providers.facebook is enabled but has no pixelId; doctor/QA bind to it.`, `${base}/pixelId`, 'facebook-pixel-missing', { kind })
        }
        // 10. SDK 0.5.0 ignores blockedEvents (0.5.1 reads it again); every 0.5 pin ignores custom.
        if (blockedEventsIgnored && isStringArray(provider.blockedEvents) && (provider.blockedEvents as string[]).length) {
          warn(`analytics.providers.${kind}.blockedEvents does nothing on Campaign Cart SDK ${versionRef!.version}: ${SDK_05_ANALYTICS_VERSION} reads only each provider's enabled flag. Pin ${SDK_05_BLOCKED_EVENTS_READ_AGAIN_VERSION} or later, which reads it again (deprecated, dl_* names), or pin ${SDK_05_DESTINATION_BLOCKED_EVENTS_VERSION} or later and move the list to nextConfig.analytics.destinations.<gtm|ga4|meta|rudderstack>.blockedEvents, which takes tracking event names such as upsell_completed.`, `${base}/blockedEvents`, 'blocked-events-ignored-sdk-05', { kind, sdkVersion: versionRef!.version })
        }
        if (sdk05 && enabled && kind === 'custom') {
          warn(`analytics.providers.custom does nothing on Campaign Cart SDK ${versionRef!.version}: ${SDK_05_ANALYTICS_VERSION} dropped the custom provider. Send events to the endpoint from a listener, next.analytics.on('*', (event) => fetch(url, { method: 'POST', keepalive: true, body: JSON.stringify(event) })).`, base, 'custom-provider-ignored-sdk-05', { kind, sdkVersion: versionRef!.version })
        }
        if (enabled && kind === 'custom' && !isNonEmptyString(provider.endpoint)) {
          warn(`analytics.providers.custom is enabled but has no endpoint URL.`, `${base}/endpoint`, 'custom-endpoint-missing', { kind })
        }
      }
    }

    // 9. vendors
    const vendors = analytics.vendors
    if (vendors !== undefined) {
      if (!isPlainAnalyticsObject(vendors)) {
        warn(`analytics.vendors must be an object keyed by vendor (${ANALYTICS_VENDOR_KEYS.join(', ')}).`, '/analytics/vendors', 'vendors-not-object')
      } else {
        for (const [key, vendor] of Object.entries(vendors)) {
          const base = `/analytics/vendors/${key}`
          const definition = analyticsVendorByKey(key)
          if (!definition) {
            warn(`analytics.vendors.${key} is not a starter-template vendor (${ANALYTICS_VENDOR_KEYS.join(', ')}). No campaigns.json key is compiled for it, so nothing loads it; check for a typo, or declare a pixel loaded another way under out_of_band_pixels.`, base, 'vendor-unknown', { vendor: key })
            continue
          }
          if (!vendor || typeof vendor !== 'object' || Array.isArray(vendor)) {
            warn(`analytics.vendors.${key} must be an object ({ enabled, id, … }).`, base, 'vendor-shape', { vendor: key })
            continue
          }
          const entry = vendor as Record<string, unknown>
          if (entry.enabled !== false && !isNonEmptyString(entry.id)) {
            warn(`analytics.vendors.${key} is enabled but has no id; the template loads ${definition.label} only when ${definition.idKey} is set, so it stays off.`, `${base}/id`, 'vendor-id-missing', { vendor: key })
          }
          for (const list of ['allowedEvents', 'blockedEvents']) {
            if (entry[list] !== undefined && !isStringArray(entry[list])) {
              warn(`analytics.vendors.${key}.${list} must be an array of event-name strings.`, `${base}/${list}`, 'vendor-events-shape', { vendor: key, list })
            }
          }
        }
      }
    }

    const { pageIds, checkoutPageIds } = collectPageIds(spec)

    // 3. out_of_band_pixels
    if (analytics.out_of_band_pixels !== undefined) {
      if (!Array.isArray(analytics.out_of_band_pixels)) {
        warn(`analytics.out_of_band_pixels must be an array.`, '/analytics/out_of_band_pixels', 'oob-not-array')
      } else {
        analytics.out_of_band_pixels.forEach((pixel, i) => {
          if (!pixel || typeof pixel !== 'object' || !isNonEmptyString(pixel.vendor)) {
            warn(`out_of_band_pixels[${i}] is missing a vendor (e.g. "everflow", "triplepixel").`, `/analytics/out_of_band_pixels/${i}/vendor`, 'oob-vendor-missing', { index: i })
          }
        })
      }
    }

    // 4. manual_events
    if (analytics.manual_events !== undefined) {
      if (!Array.isArray(analytics.manual_events)) {
        warn(`analytics.manual_events must be an array.`, '/analytics/manual_events', 'manual-events-not-array')
      } else {
        analytics.manual_events.forEach((evt, i) => {
          const base = `/analytics/manual_events/${i}`
          if (!evt || typeof evt !== 'object' || !isNonEmptyString(evt.event)) {
            warn(`manual_events[${i}] is missing an event name.`, `${base}/event`, 'manual-event-name-missing', { index: i })
            return
          }
          if (isNonEmptyString(evt.page) && !pageIds.has(evt.page)) {
            warn(`manual_events[${i}] (${evt.event}) names page "${evt.page}", which is not a page id in this spec.`, `${base}/page`, 'manual-event-page-unknown', { index: i, page: evt.page })
          }
          if (PURCHASE_EVENT.test(evt.event) && !isNonEmptyString(evt.page)) {
            warn(`manual_events[${i}] is a purchase fire but declares no page. Purchase beacons placed on checkout are lost in the checkout→upsell redirect — declare the page they live on (typically the first upsell).`, `${base}/page`, 'manual-purchase-page-missing', { index: i })
          }
          if (PURCHASE_EVENT.test(evt.event) && isNonEmptyString(evt.page) && checkoutPageIds.has(evt.page)) {
            warn(`manual_events[${i}] is a purchase fire on checkout page "${evt.page}". Purchase beacons on checkout are lost in the checkout→upsell redirect — move the fire to the first upsell page.`, `${base}/page`, 'manual-purchase-on-checkout', { index: i, page: evt.page })
          }
        })
      }
    }

    // 5 + 6. params
    const params = analytics.params
    if (params && typeof params === 'object') {
      const content = params.content
      if (content !== undefined) {
        if (!Array.isArray(content)) {
          warn(`analytics.params.content must be an array.`, '/analytics/params/content', 'content-not-array')
        } else {
          content.forEach((cp, i) => {
            const base = `/analytics/params/content/${i}`
            if (!cp || typeof cp !== 'object' || !isNonEmptyString(cp.name)) {
              warn(`params.content[${i}] is missing a param name.`, `${base}/name`, 'content-name-missing', { index: i })
              return
            }
            if (cp.pages !== undefined && !Array.isArray(cp.pages)) {
              warn(`params.content[${i}] (?${cp.name}) pages must be an array of page-id strings.`, `${base}/pages`, 'content-pages-shape', { index: i, name: cp.name })
            } else if (Array.isArray(cp.pages) && cp.pages.length === 0) {
              // Explicit empty array applies to no page — a silent no-op the
              // author almost certainly didn't intend. Omit `pages` to apply to
              // all pages, or list the ids to scope to.
              warn(`params.content[${i}] (?${cp.name}) has an empty pages array, so it applies to no page. Omit pages to apply to all pages, or list the page ids it should scope to.`, `${base}/pages`, 'content-pages-empty', { index: i, name: cp.name })
            } else {
              for (const pageRef of cp.pages ?? []) {
                if (!pageIds.has(pageRef)) {
                  warn(`params.content[${i}] (?${cp.name}) references page "${pageRef}", which is not a page id in this spec.`, `${base}/pages`, 'content-page-unknown', { index: i, name: cp.name, page: pageRef })
                }
              }
            }
          })
        }
      }
      const tracking = params.tracking
      if (tracking && typeof tracking === 'object') {
        if (tracking.preserve !== undefined && !isStringArray(tracking.preserve)) {
          warn(`analytics.params.tracking.preserve must be an array of param-name strings.`, '/analytics/params/tracking/preserve', 'preserve-shape')
        }
        const clickId = tracking.click_id
        if (clickId && typeof clickId === 'object') {
          if (!isNonEmptyString(clickId.inbound) || !isNonEmptyString(clickId.maps_to)) {
            warn(`analytics.params.tracking.click_id needs both "inbound" (the querystring param) and "maps_to" (the SDK attribution field); half a mapping silently drops the affiliate click id.`, '/analytics/params/tracking/click_id', 'click-id-incomplete')
          }
        }
      }
    }

    // 7. utmTransfer.paramsToCopy
    const utm = analytics.utmTransfer
    if (utm && typeof utm === 'object' && utm.paramsToCopy !== undefined && !isStringArray(utm.paramsToCopy)) {
      warn(`analytics.utmTransfer.paramsToCopy must be an array of param-name strings.`, '/analytics/utmTransfer/paramsToCopy', 'utm-params-shape')
    }

    return violations
  },
}
