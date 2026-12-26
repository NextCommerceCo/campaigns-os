# Build Packet

The Build Packet is the campaign assembly handoff. It wraps, but does not replace, the CampaignSpec.

It answers:

- Which CampaignSpec and saved Map ID or local-spec ID are we building?
- Which public route slug and campaign directory are expected?
- Where are the prepared HTML/assets?
- Which Campaign Build Brief is the merchandising/design presentation truth?
- Which target page-kit repo should be updated?
- Which starter template family is locked?
- Which commerce catalog/contract should the agent read?
- Which deploy target, SDK origin state, and QA proof depth apply?

The current schema is `schemas/campaign-runtime-build-packet.v0.schema.json`.

## Local-spec entry

A saved Map is optional for a prepared-HTML build. The coding agent authors an
ordinary CampaignSpec from the brief, source design and configured campaign's
real commerce values, following `schemas/campaign-spec.v5.schema.json` (a 4.2/4.3
spec still reads, upgraded on read; see `docs/versioning.md`). The
operator supplies the selected store/campaign, public Campaigns API key, intended
pages and commercial choices, plus store contact details and policy URLs. Verify
the store/campaign binding, and read the package, offer and shipping references
from the campaign itself (below); do not guess commerce values. No gateway or
Map provisioning is required for this entry.

Set `spec_identity.local_spec_id` to a new UUID once, commit it with the spec,
and keep it unchanged through revisions and fresh checkouts. It accepts 1–64
letters, digits, underscores or hyphens, with no surrounding whitespace. Local
IDs are checked exactly; the legacy normalization of saved Map IDs does not
apply. Malformed or conflicting local identities cannot be adopted into campaign
evidence; blocked diagnostic reports may still be written. Doctor reports local
identity failures as `spec.local_identity`, while
saved-Map failures retain `spec.map_id`. Set `spec_identity.public_route_slug`
to the intended route. Omit `map_id`, saved-Map URLs and saved-Map revision
metadata; a local ID is never a Map ID. A spec declaring both kinds is refused.
A separately authored campaign gets a new local ID even if its route matches.

```sh
npx --no-install campaigns-os start --spec campaign-spec.json --source source-html --target . --template-family <certified-family> --deploy-target local-serve
npx --no-install campaigns-os next --packet campaign-runtime.build.json
```

The packet and report retain `map_id: null` and carry `local_spec_id`. Doctor,
report writes, polish capture, progress, run closeout and QA compare that local
identity. Material spec hashes still bind the current revision; a changed ID or
content cannot reuse earlier proof. After a material revision, doctor and
`next` warn `spec.material_stale` (the spec no longer has the material hash
the Assembly Report binds, which QA refuses), and `next` routes to the build
and names the refresh: run `campaigns-os record spec --packet <packet>` to bind
the new content and keep stage history (see
[Refreshing after a CampaignSpec change](#refreshing-after-a-campaignspec-change)). Keep the spec, source, dependency
pins and canonical sidecars in Git. Use `readback` and `next` after a fresh
checkout; identity survives the move, but proof freshness is assessed again.

Run QA through `--packet`. Local verdicts use the storage key
`local-spec-<local_spec_id>` and carry the explicit ID in the full verdict and
committed sidecar. A matching route alone cannot adopt a verdict. Local QA is
never posted to the Map portal: `qa run` suppresses publication even with
`--post-verdict`, while `qa publish` refuses with `local_spec`. Progress remains
local with `map_id_missing`. Run Telemetry retains
its existing consent controls. `spec derive --write-map` requires a real saved
Map. Moving to a saved Map requires fresh preparation and evidence; this entry
does not claim saved-Map revision alignment.

Existing saved-Map specs and packets continue to work. The identity change does
not relax template certification, source proof, store/SDK parity, polish,
commerce checks, or typed-card checkout proof. Resolve their reported gates;
localhost readiness is not production approval.

### Reading package, offer and shipping refs

No command writes commerce refs into a local spec, and `login` does not read
them: a gateway login serves only the Store Profile fields that `spec derive
--from-store` fills. Read them with the campaign's public Campaigns API key,
through the request doctor and QA already make to check built pages against
the live campaign: one GET of NEXT's proxy with the key in the
`X-Campaign-Key` header. No store or Admin credential is involved.

```sh
CAMPAIGN_KEY='<public key>' node -e '
fetch("https://campaign-map.nextcommerce.com/api/campaign", {
  headers: { Accept: "application/json", "X-Campaign-Key": process.env.CAMPAIGN_KEY },
}).then(async (res) => console.log(res.status, JSON.stringify(await res.json(), null, 2)));
'
```

`curl -sS -H "Accept: application/json" -H "X-Campaign-Key: <public key>" https://campaign-map.nextcommerce.com/api/campaign`
returns the same. Add `?ref_id=<campaign id>` when one key serves several
campaigns. Other HTTP clients work with the same header, but the proxy refuses
some default user agents, Python `urllib`'s and Perl `libwww-perl`'s among
them, with a 403 whose body is `error code: 1010`; send another `User-Agent`
or use one of the commands above.

The answer is an envelope, `{ ok, status, endpoint, requested_ref_id,
retrieved_at, data }`, with `requested_ref_id` present only when `?ref_id=`
was sent; `ok: false` carries an `error` instead of a campaign. `data` is the
campaign retrieve body the Campaign Cart SDK reads in the browser: one
campaign, or an array of them, in which case use the entry whose `id` is the
selected campaign. Copy from it as follows:

| `data` field | CampaignSpec field |
|---|---|
| `id` | `campaign.ref_id` (doctor and QA send it as `?ref_id=`) |
| `name`, `currency`, `language`, `payment_env_key` | the `campaign` fields of the same name |
| `packages[]`: `ref_id`, `name`, `qty`, `price`, `price_retail`, `image`, the `product_*` fields and the recurring fields (`is_recurring`, `price_recurring`, `interval`, `interval_count`) | one `funnels[].pages[].packages[]` entry for each package the page sells |
| `offers[]`: `ref_id`, `name`, `type`, `code`, `condition`, `benefit`, `packages[]` (by `package_id`), `shipping_methods[]` | root `offers[]`, copied whole; a page that presents an offer lists it in `funnels[].pages[].offers[]` by `ref_id` |
| `shipping_methods[]`: `ref_id`, `code`, `price` | root `shipping_methods[]` |

A package's ref is its `ref_id`, numbered within the campaign. `external_id`,
`product_id` and `product_variant_id` are catalog ids, never package refs. The
same `ref_id` values are what pages render in `data-next-package-id` and
`data-next-shipping-id`. The read supplies refs and the values the campaign
serves, not the selection: which packages and offers each page carries, and
the role flags `is_upsell`, `is_order_bump` and `default_selected`, come from
the brief and the operator. Copy prices and availability from the read rather
than typing them from the brief. After the build, doctor and QA repeat this
read and block a page ref the live campaign does not serve (see
[the live campaign read](effects.md#the-live-campaign-read)).

## Root-Served Campaigns (`campaign.route_root`)

Most campaigns are served under a slug prefix (`/<public_route_slug>/...`), and
that stays the default. A campaign whose whole funnel is served from the **site
root** — pages at `/checkout-v2`, `/oto-rootfunnel`, `/receipt` with no slug prefix,
the normal shape for a single-campaign site or an in-place static deploy —
declares `campaign.route_root: "/"`. Rules:

- `public_route_slug` stays **required** either way: it is the campaign
  identity and the `_site/<public_route_slug>/` built-output directory name.
  `route_root` describes the *served* path shape only.
- When present, `route_root` must be `"/"` or `"/<public_route_slug>/"`; any
  other prefix is a doctor blocker (`campaign.route_root`) because it would
  contradict the slug identity the built-output checks root on. `qa run`
  reads the packet by the same rule: a value doctor blocks never roots a QA
  check either — QA audits the slug-prefixed default instead — so a
  hand-edited packet cannot pass QA at a root doctor refuses.
- Doctor's routing-meta checks (`routing_meta.runtime_root`,
  `sdk_hints.meta_tags.route_mismatch`) and route displays validate against the
  declared route root instead of assuming slug-as-prefix, so a root-served
  funnel's correct `/receipt`-style metas pass without waivers. A routing
  meta value with a bare or `//` host in front of its path is not a
  `runtime_root` warning; it is the `routing_meta.host_prefixed` blocker (see "Page Kit
  Target Projection" below).
- The CampaignSpec may carry the same declaration at `campaign.route_root` (or
  `spec_identity.route_root`); `prepare-build` copies it onto the packet and
  defaults `live_url_path` to `/`.
- Two `sdk_hints.meta_tags` keys older Map exports still carry, `next-currency`
  and `next-predictive-address`, are not read by the Campaign Cart SDK (the
  list is `src/sdk-meta-tags.mjs`; QA reads the same one). Doctor never
  requires them from the built page: a spec that lists one gets a single
  advisory warning per page, `sdk_hints.meta_tags.ignored_by_sdk`, naming the
  key and the reason (`remove from the Map's page hints; the SDK does not read
  it`), whether or not the tag rendered and before `_site/` exists. They are
  never `sdk_hints.meta_tags.missing` and never appear in the pre-build
  "CampaignSpec expects SDK meta tags (...)" list. The fix is an edit to the
  Map's page hints, not to the build.
- A built page in Campaign Cart SDK 0.5 markup can name its next page with
  `data-next-go` (or, where it takes no order, with a link) in place of a
  routing meta tag. Doctor then does not report
  `sdk_hints.meta_tags.missing`; a `data-next-go` that names another page is
  `sdk_hints.meta_tags.route_mismatch`. QA applies the same rule
  (`docs/qa-and-test-orders.md`).

Page-kit also needs `campaign.store_url` for `_data/campaigns.json`. Additional Store Profile fields live under `campaign.store_*` as optional storefront/legal metadata because they are not Campaigns API data: the operator enters them, or `spec derive --from-store` derives them from the store (see "Deriving the spec from the repo" below).

### Page Kit Store Profile checkpoint

Doctor compares the packet-local CampaignSpec to exactly nine governed fields
in `_data/campaigns.json[public_route_slug]`, in this order:
`store_name`, `store_url`, `store_terms`, `store_privacy`, `store_contact`,
`store_returns`, `store_shipping`, `store_phone`, and `store_phone_tel`.
Before scaffold, a missing target entry is `not_applicable`; once setup or
assembly is terminal, or the target output already exists, missing or malformed
target evidence is a non-waivable blocker. Target-only values remain warnings.
Mismatches, missing required target values, and known demo residue block.
An absent spec field means "not provided". `null` or an explicit empty (or
whitespace-only) string in one of the eight optional fields (`store_name`,
`store_terms`, `store_privacy`, `store_contact`, `store_returns`,
`store_shipping`, `store_phone`, `store_phone_tel`) is the spec's answer that
there is none: `page-kit sync` blanks a recognised starter demo value with it
(the placeholder storefront URLs and phone number; the starter's demo store
name is not recognised and stays a `target_only` warning), and a blank or
absent target field then reads as `intentionally_empty` (clean, and named in
the gate reason and the doctor line). `campaign.store_url` stays required: a
`""` or `null` there still raises doctor's `spec.store_profile` error, and the
gate reason says so. A real, non-demo target value against a spec `""` or
`null` is left as it is and stays a `target_only` warning, because Maps saved
`""` for every cleared store field before it meant empty, and carry `null` for
one nobody filled in; the warning and the sync output
(`spec_empty_not_applied[]`) say the `""` or `null` was not applied, so remove
that value by hand if the merchant has none. An empty value outside these
fields carries no such meaning.
Demo residue (a `demo.29next.com` URL or the demo phone number still in the
target) is never waivable: the gate names the residue fields, offers no waive
command for them, and `checkpoint waive` refuses with those fields until the
values are replaced.

The repair is a command. A fresh page-kit scaffold (`campaign-init`) seeds the
route's entry with the starter family's demo profile and pin, so this gate and
the SDK-version gate below block on every first run; the values that clear
them already exist in the CampaignSpec, and doctor and `next` print the
reconcile as the gate's `repair_target` action:

```bash
campaigns-os page-kit sync --packet campaign-runtime.build.json [--dry-run] [--json]
```

The CampaignSpec is the authority for the Store Profile: those values are
authored in the saved Map or the repository-owned local spec, so `page-kit sync` writes the nine
fields the spec carries (`campaign.store_*`) unconditionally. The SDK pin is
different. On an existing campaign the repo pin moves first and the Map/spec
is stale until someone re-saves it, so a spec → repo write would undo a bump
silently; sync therefore **seeds** `sdk_version` (`global_config.sdk_version`,
or the `runtime.sdk_version` alias when the canonical key is absent): it
writes the pin while the entry is still in scaffold state (the starter demo
store profile is still in it) or when the target pin is older than the
spec's, and refuses to move a configured campaign's pin backwards
(`not_synced`, reason `target_newer`, naming both versions and pointing at
re-saving the Map). The repo pin is the authority for what ships and the Map
field is a build hint, so that state is a doctor warning, not a blocker (see
the SDK version checkpoint below). Both go into `_data/campaigns.json[public_route_slug]`,
prints a field-by-field before/after diff, and touches nothing else: a
governed field the spec does not carry (the key is absent) is left as it is
(doctor's `target_only` warning still applies), a field the spec sets to `null`
or `""` (or whitespace only) blanks a recognised starter demo value (the placeholder
storefront URLs and phone number; the starter's demo store name is not
recognised and stays a `target_only` warning) and otherwise leaves the target
value as it is (listed in `not_in_spec[]` as before and also in
`spec_empty_not_applied[]`, printed as `Spec "" or null not applied`), non-governed
keys keep their values and order, other routes and other files are not
written. The file is edited in
place and re-serialized with its own top-level indentation, line ending and
trailing newline; when that round trip would not have reproduced the file
byte for byte (a minified file, mixed indentation), a
`page_kit.sync.file_reformatted` warning says so, because the printed diff
covers only the governed fields. `--dry-run` prints the same diff without
writing. Exit 0 on success (including a no-op re-run); exit 2 with
`page_kit.sync.*` error codes and nothing written when the packet cannot be
read, the target entry or the spec is missing or not an object, the spec
identifies another campaign (`spec_identity.public_route_slug`, `map_id` or `local_spec_id`
disagreeing with the packet: `page_kit.sync.spec_identity_mismatch`), or the
resolved `_data/campaigns.json` lies outside the target repo through a symlink
(`page_kit.sync.target_escapes_repo`).

The spec is the authority, but the target is made authoritative only from a
usable spec value. States the target cannot be made authoritative for are
reported as `not_synced` with a reason, never written, and the run's status
is `partial` (exit 0, since the writes that could happen did; doctor will
still block): a conflicting or non-released spec pin; a spec field of the
wrong type (`spec_invalid_type`, doctor's own blocker); a URL field that is
not an http(s) URL or a `store_phone_tel` that is not a `tel:` URI of digits,
spaces, dashes, parens and dots (templates put both into `href` attributes,
where escaping does not neutralize another scheme); a value with control
characters; the starter demo value itself in the spec; and starter demo
residue in a governed field the spec does not carry (doctor blocks on that
residue without a waiver, and sync has no spec value to write over it). For
every one of those the gate's `repair_target` action is an edit naming the
spec field, not the sync command, so `next` never loops on a repair that
cannot make progress. Fix the spec, then sync again. (`store_contact` may
also be a `mailto:` address, the one non-http value templates render as a
contact link.) A gate under an active named-human waiver is a human decision
sync does not reverse: its fields are reported `not_synced` with reason
`waived` naming who waived, and the target stays as the waiver accepted it
until the waiver is withdrawn from the Assembly Report. Sync reads the report
doctor would (the one the Build Context binds, or `--report <path>`, which
doctor appends to the printed command when it inspected a non-default
report); unknown flags are rejected rather than ignored, so a mistyped
`--dry-run` cannot become a write. After a write the retained doctor
snapshot is marked stale; when the report records a terminal build, a
`page_kit.sync.build_stale` warning says the rendered `_site/` was built
from the old entry and points at the rebuild, because doctor's page-kit gates
read `_data/campaigns.json`, not the built output. Re-run `doctor` and both
gates report `pass` without a waiver.

An intentional, evidence-backed mismatch or missing value may be accepted with
the first gate in the staged checkpoint registry:

```bash
campaigns-os checkpoint waive \
  --packet campaign-runtime.build.json \
  --gate page_kit.store_profile \
  --reason "<why correction is intentionally deferred>" \
  --waived-by "<named human>" \
  --review-condition "<specific re-evaluation trigger>"
```

Use `--expires-at <canonical-ISO-timestamp>` instead of, or alongside,
`--review-condition`; at least one bound is required and an expiry must be later
than `waived_at`. The decision is appended to the Assembly Report's top-level
`waivers[]` and fingerprints the exact slug, relative target path, and governed
discrepant field/value set. Stale, foreign, expired, or malformed records are
inert. A current waiver produces checkpoint status `waived` and doctor/next
readiness `ready_with_waivers`; it never becomes a clean pass. Raw arbitrary
campaign entry fields are validation-private and never belong in doctor, next,
sidecar, or QA evidence. The same boundary applies to waiver history: public
gate/readback/QA output whitelists the active decision's scope, current safe
subject, fingerprint, attribution, timestamps, and bound, while inert history
is exposed only as stale/foreign/malformed/expired counts. Raw report records
remain private to evaluation. Once correction removes all blocker fields,
waiver history is not evaluated or surfaced as an inert warning.

### Page Kit SDK version checkpoint

The second registered checkpoint requires a canonical released semantic version
in CampaignSpec and a released target pin in
`_data/campaigns.json[public_route_slug].sdk_version`. CampaignSpec's
`global_config.sdk_version` is canonical, with `runtime.sdk_version` as an
accepted alias; declaring both is valid only when their released
versions are equal. Missing, malformed, present-but-empty, non-string,
prerelease, non-canonical, or conflicting dual declarations are non-waivable.
Missing or invalid target evidence is also non-waivable.

The two pins have a direction of authority. The repo pin is the version the
funnel serves, so it is the only value a bump can be proven against; the spec
field is a build hint whose job is to seed a fresh scaffold. The gate compares
them accordingly:

- **Equal** — pass.
- **Target newer than the spec, both released, entry configured** (the
  starter demo store profile is gone) — a completed bump the Map has not been
  re-saved for. Doctor passes the gate with the `page_kit.sdk_version.repo_newer`
  warning and a ready line naming what ships; QA projects it as a `warn`
  assertion; `next` does not stop. The gate's `advisory_actions` carry one
  `refresh_spec` command, `campaigns-os spec derive --packet <packet>`
  (below), which writes the repo pin into the spec; with `--write-map` it
  also records the pin in the Map's Build hints field (Campaign Cart SDK
  version), which is otherwise re-saved by hand to make the exported spec
  stop reading stale. Nothing in the repo needs to change, and there is
  nothing to waive.
- **Target behind the spec, or still the scaffold's seeded pin beside the demo
  store profile** — blocked, repaired by `page-kit sync` (below) or waived.
- **Target pin not a released version** — blocked, non-waivable, whatever the
  spec says.

Only the blocked mismatch between two valid released versions has a waiver
lane, and the decision fingerprints that exact expected/observed pair:

```bash
campaigns-os checkpoint waive \
  --packet campaign-runtime.build.json \
  --gate page_kit.sdk_version \
  --reason "<why this exact target pin is intentional>" \
  --waived-by "<named human>" \
  --review-condition "<specific re-evaluation trigger>"
```

Changing either version makes the decision stale. The same named-human,
bounded-decision, visibility, and privacy rules described for Store Profile
apply. A target pin that is missing, malformed, or behind a valid spec pin
(or still the scaffold's seeded pin beside the demo store profile) is repaired
by the same `campaigns-os page-kit sync --packet <campaign-runtime.build.json>`
described above, which doctor and `next` print as the gate's `repair_target`
action. A configured campaign whose pin is newer than the spec's is the
advisory case above: no required action, and sync never moves that pin
backwards; `spec derive` is the command that closes it from the spec side.

### Template analytics vendors (`page_kit.analytics_vendors`)

The certified starter templates ship a direct adapter for eight analytics
vendors: GA4, AppLovin Axon, Taboola, Triple Whale, TikTok, Northbeam,
Snapchat and Pinterest. A vendor is switched on by its id key in the
campaign's `_data/campaigns.json` entry (`ga4_id`, `axon_event_key`,
`taboola_account_id`, `triplewhale_name`, `tiktok_pixel_id`,
`northbeam_client_id`, `snap_pixel_id`, `pinterest_tag_id`); absent or empty
means off. The adapter forwards the SDK's `dl_*` events to the vendor. These
vendors are separate from the SDK providers in `analytics.providers` (GTM,
Meta, RudderStack, a custom endpoint), which reach the page through
`config.js`. On SDK 0.5.0 a provider's `blockedEvents` does nothing (0.5.0
reads only each provider's `enabled`); 0.5.1 reads it again, deprecated. On
any 0.5 release the `custom` provider does nothing. The CampaignSpec rule
warns on both. From 0.5.2, to keep an event from one destination, list it
under `nextConfig.analytics.destinations.<gtm|ga4|meta|rudderstack>.blockedEvents`
by its tracking event name, such as `upsell_completed` (`gtm` keeps it off
`window.dataLayer` and also takes `dl_*` names).

The CampaignSpec declares them under `analytics.vendors`, keyed by vendor,
in the shape the Map Builder saves:

```json
"analytics": {
  "vendors": {
    "triplewhale": { "enabled": true, "id": "acme.myshopify.com", "platform": "SHOPIFY", "identityEnabled": true, "blockedEvents": ["dl_purchase", "dl_upsell_purchase"] },
    "tiktok": { "enabled": true, "id": "CABCDEFGHIJ1234567890" }
  }
}
```

`id` is the value of the vendor's id key, `platform` is Triple Whale's
`triplewhale_platform`, `identityEnabled` turns on the vendor's identity or
advanced-matching flag (raw email and phone), and `allowedEvents` /
`blockedEvents` are the `dl_*` events the adapter forwards or drops. The Map's
spec compiler writes the matching keys into `campaigns.json`, and
`spec derive` mirrors the id back (see below).

Once the target entry exists, doctor compares the two sides and warns, per
vendor, when:

| Code | Meaning |
|---|---|
| `page_kit.analytics_vendors.key_missing` | the spec declares the vendor but its id key is absent or empty, so the template never loads it |
| `page_kit.analytics_vendors.key_placeholder` | the id key holds a placeholder (`XXXX`, `YOUR_`, `CHANGEME`, `<…>`, `EXAMPLE`); the template loads the vendor for any non-empty value |
| `page_kit.analytics_vendors.undeclared` | the id key switches the vendor on but the spec does not declare it, declares it with `enabled: false`, or turns analytics off |
| `page_kit.analytics_vendors.id_mismatch` | both sides name the vendor with different ids; the `campaigns.json` value is what ships |

Every finding is a warning and names only keys and vendors, never a value
read from `campaigns.json`. Doctor writes nothing. `spec derive` clears an
`undeclared` or `id_mismatch` finding from the spec side; the others are
fixed in `campaigns.json` or in the Map.

### Changing a campaign after handoff

For page-kit campaigns, the reviewed repository spec determines the next build.
New handoffs use `.campaigns-os/campaign.spec.json`; existing packets keep their
`spec.local_path` until a separate, reviewed migration. Static campaigns do not
need a spec or packet for an SDK upgrade. This procedure implements the operating
agreement in [#432](https://github.com/NextCommerceCo/campaigns-os/issues/432)
and [#447](https://github.com/NextCommerceCo/campaigns-os/issues/447). It is a
review procedure, not an automatic Map import or a portal editing lock.

A PM can keep using Map Builder to propose a change. Saving the Map does not
change the campaign repository or approve that change for the next build.

| Responsibility | Owner |
|---|---|
| Propose offers, copy, page sequence and other authored intent; confirm the intended result | Campaign PM or named campaign owner |
| Compare the proposal with the current repository, prepare the spec/code change and run checks | Developer, assisted by an agent where useful |
| Resolve competing edits to the same authored field | PM confirms intent; developer checks the resulting implementation |
| Review and merge the repository change | The campaign's existing authorized reviewer, under its normal PR rules |
| Refresh store-derived data requiring an Admin token | Authorized operator or PM; never a routine developer SDK-bump prerequisite |

Record the actual PM and developer/reviewer in the campaign change request. An
agent can prepare a diff and evidence, but cannot supply a missing human decision.
This procedure does not grant new merge, store-write or deployment authority.

#### Propose and reconcile a change

1. **Identify the starting revision.** Record the campaign repo, Git commit and
   packet's spec path that the PM reviewed. Keep that spec as the baseline. A Map
   ID identifies lineage, not the revision: also retain the proposed Map export
   and its save/hash evidence. Do not overwrite the repository spec with it.
2. **Compare three versions.** Compare the baseline with the PM's proposal, then
   with the current repository spec. Match pages and packages by their stable
   identifiers, not array position. Explain additions, removals and routing
   changes as well as changed values. The
   [field-class contract](https://github.com/NextCommerceCo/campaigns-os/issues/432#issuecomment-5707550439)
   identifies what a PM can author and what the repo, API or editor owns.
3. **Apply the intended change to the current spec on a branch.** Transfer only
   the PM's authored changes. Keep current repo-derived SDK pins, page URLs and
   analytics IDs; preserve API/store records and editor metadata under their own
   authority. An offer selection may change, but a proposed price does not
   rewrite an API-owned price: route that commercial setup change to its owner
   and obtain refreshed readback before building it.
4. **Resolve conflicts before accepting the change.** If PM and developer changed
   the same authored field differently, neither value wins automatically. Record
   the chosen value and PM confirmation in the PR. If the baseline is missing,
   pause the import: ask the PM to restate the change against the current spec.
   Do not infer intent from every difference in a stale export. If the repository
   advances during review, repeat the comparison against the new revision.
5. **Refresh and validate the result.** Preview `spec derive --dry-run`, inspect
   every refused or unresolved field, then apply the accepted derivation. Derive
   writes repo-derived fields and the offer and package fields mirrored from the
   live campaign; it does not merge authored intent. Follow the packet's normal
   `page-kit sync`, build, doctor and relevant QA steps. Resolve stale routing
   hints and rebuild affected pages. A successful derive exit alone is not build
   or QA approval. After an authored-only edit, derive may return `unchanged`
   and leave the Assembly Report's spec hash at the previous build. Record fresh
   build evidence and verify its spec fingerprint before accepting it. A changed
   spec must not reuse evidence for the older build.
6. **Review the intended result and record the revision.** The PM confirms the
   commercial change and the developer supplies the checked diff and preview
   evidence. Record the reviewed spec's exact-byte SHA-256, the tested repository
   revision, and the doctor/QA evidence in the PR. Build or deploy from that
   reviewed revision under the campaign's existing rules; rerun affected checks
   if the spec or code changes afterwards. Tell the PM which proposal was accepted
   and identify any remaining Map differences, so the saved Map is not mistaken
   for a synchronized copy.

A change request needs only: baseline commit/spec path, the proposal or requested
field changes, current repository revision, conflict decisions, named reviewers,
and the final spec hash with build/QA evidence. Use existing PRs and campaign
records for this; there is no additional sidecar schema or new CLI command.

#### Example: the PM changes an upsell while the developer upgrades the SDK

The PM starts from reviewed revision A and replaces the first upsell's selected
package with package B, already present in the campaign API. Meanwhile the
repository reaches revision R with a newer SDK pin and a changed page permalink.
The PM's export still contains A's SDK pin and generated page URL.

| Value | PM proposal | Current repo R | Reviewed result |
|---|---|---|---|
| Selected upsell package (authored) | B | Original package | B, after PM confirmation |
| SDK pin (repo-derived) | Old pin from A | Newer pin | Newer pin |
| Page URL (repo-derived) | Old URL from A | New permalink | URL derived from the new permalink |
| Package price (API-owned) | Copied API value | Current API value | Current API value; selection does not change the price |

Start from R, change the selected package, and derive the repo-owned fields. Review
routing references and rebuild the affected upsell page. If the developer also
changed the selected package to C, record a conflict and obtain a choice before
merging. Do not apply B merely because the Map was saved later.

#### Pages, offers and packages after handoff

A campaign is **handed off** once its deploy or its QA has been completed: the
Assembly Report's `stages.deploy` or `stages.qa` holds a completed record, now
or in that stage's `history` (a deploy or QA made owed again by a later change
still happened). From then on the repo's page tree, not the design source, is
the authority for which pages the funnel has, and the Campaigns App is the
authority for the offers and packages the spec mirrors. Two commands keep the
spec in step without running setup or intake again:

1. `campaigns-os spec derive --packet <packet> --dry-run` shows the change, field
   by field; run it again without `--dry-run` to write it. It adds a page the
   tree builds that no spec page binds, removes a page whose built file is gone,
   and refreshes the offer and package fields the spec mirrors from the live
   campaign (see [Deriving the spec from the repo](#deriving-the-spec-from-the-repo-spec-derive)).
2. `campaigns-os record spec --packet <packet>` binds the result. A page added
   or removed is bound without intake: the packet's and the Build Context's
   page-kit projection are re-projected, the added page is recorded with
   `origin: "repo"` (its source is its own page file), and the build, Polish
   and QA stages it affects are owed again; deploy follows at the next
   `record build` (see
   [Binding a page change](#binding-a-page-change)).

Then rebuild, record the build, and run Polish, deploy and QA as `next` asks.
`polish capture` includes each added page's `page_kit` route without a source
HTML `path` or a hand edit to the packet. It captures the build and reports the
source side as `source_html_missing`, with the visual comparison unexercised.
Pages carrying `skip_reason` stay outside that capture plan and are listed
with their reasons in `captures.subject.skipped_pages`.
Before handoff, `spec derive` lists a page file no spec page binds as
unclaimed and adds nothing, and `record spec` refuses a page added or removed
(`page_scope_changed`): the design source decides the pages until the first
deploy or QA, and a new page there needs intake.

To add an upsell after handoff, copy an existing upsell page file to a new
name (the file name becomes the page id, so `upsell-2.html` is page
`upsell-2`), keep its `page_type: upsell` frontmatter, and set its `next_url`
and `decline_url` to the routes it leads to. Point the page before it at the
new route (for example the first upsell's `next_url`). `spec derive` then
appends the page to the funnel, sets its `on_accept` and `on_decline` from
those links, and moves the first upsell's `on_accept` to the new page. The
repo states links, not positions, so the new page's `order` is reported as not
derived; set it by hand if the funnel's pages carry one.

#### Map write-back and future portal saves

`spec derive --write-map` remains an explicit, pin-only action. A developer or
operator may request it when updating the Map's SDK hint is part of their task;
it is not a default SDK-bump or reconciliation step. It retains the existing
hash precondition and refusal to overwrite a newer Map pin. It does not mark a
PM proposal accepted or synchronize offers, routes or other authored content.
Store refresh through `--from-store` remains a separate authorized operator step.

A future Git-backed portal save can replace the manual transfer only when it
identifies the repository/spec and base revision, shows the authored diff,
preserves each field's authority, detects concurrent changes, and submits the
change through the same review process. It must show whether a change is merely
proposed, reviewed or used by a build. That is separate portal work; this
agreement does not enable portal writes.

### Deriving the spec from the repo (`spec derive`)

Every CampaignSpec field has a class: **authored** (a human writes it: offers,
funnel shape, copy intent), **mirrored** (pulled from the Campaigns API or the
store: packages, prices, shipping) or **derived** (the repo or the store
already states it: the SDK pin, page routes, the store profile, analytics
ids). The table is on #432. Derived fields are generated, never typed, and
this command generates the repo-derived ones so doctor compares generated
against generated instead of refereeing a hand-typed value against the repo:

```bash
campaigns-os spec derive --packet campaign-runtime.build.json [--dry-run] [--json] [--report <json>] [--no-live-refs] [--from-store <subdomain> [--store-token-source env:<VAR>]] [--write-map] [--proxy-base <url>]
```

It reads the target repo and, once the campaign is built, the live campaign
in the Campaigns App (below), and writes into the packet's local spec
(`spec.local_path`). `--from-store` and `--write-map` are the other two
network paths. The repo-derived fields:

| Spec field | Repo authority |
|---|---|
| `global_config.sdk_version`, and `runtime.sdk_version` when the spec declares the alias (so the two never conflict) | `_data/campaigns.json[public_route_slug].sdk_version` |
| `funnels[].pages[].page_url` (the legacy `funnel_pages[].page_url` mirror, when present, is reconciled to the same route on every run) | the page tree under `assembly.output_dir` (default `src/<public_route_slug>/`), read by page-kit's own rule: the file's basename alone (`checkout.html` → `checkout/` wherever it sits; `index.html` → the entry route; a nested `index.html` collides with the root and is not read), or a frontmatter `permalink` (read as YAML, as page-kit reads it, so a flow mapping or JSON object counts) in the `/<slug>/<route>/` form prepare-build writes (page-kit serves a permalink verbatim, so any other spelling is a repo defect, refused) |
| `analytics.providers.gtm.containerId` | `_data/campaigns.json[public_route_slug].gtm_id` |
| `analytics.providers.facebook.pixelId` | `_data/campaigns.json[public_route_slug].fb_pixel_id` |
| `analytics.vendors.<vendor>.id`, for each starter-template vendor adapter: `ga4`, `axon`, `taboola`, `triplewhale`, `tiktok`, `northbeam`, `snap`, `pinterest` | the vendor's id key in the same entry: `ga4_id`, `axon_event_key`, `taboola_account_id`, `triplewhale_name`, `tiktok_pixel_id`, `northbeam_client_id`, `snap_pixel_id`, `pinterest_tag_id` |

Nothing else is written from the repo: not the store profile (store-derived;
see `--from-store` below), not any authored or mirrored field, not the packet,
not the repo, with the one exception of pages after handoff (below). A
derived field the spec carries with a different, authored-looking value is
overwritten, and the printed `before -> after` line shows it: that is the
class doing its job. A block the spec lacks is created (`global_config`,
`analytics.providers.gtm` as `{ "enabled": true, "containerId": … }`,
`analytics.vendors.ga4` as `{ "enabled": true, "id": … }`); an array element
is never invented. For a vendor only the id is derived: its platform,
identity flag and allowed or blocked events stay authored in the Map, whose
spec compiler writes them into `campaigns.json`.

Each page is bound to one file: the packet's own projection first
(`source_html.pages[].page_kit.target_path`, the file the build stage wrote
for that page id), else a file whose route equals the page's current route,
whose terminal segment equals it, or whose filename is the page id. The
derived route is compared the way prepare-build projects a route
(normalized, slug prefix stripped), so a spelling that already resolves to
the tree's route (`checkout`, `/<slug>/checkout/`) is not a change, and a
value nested differently from the tree (`offers/upsell/` against
`upsell.html`) is. A routing hint in `sdk_hints.meta_tags` (`next-success-url`,
`next-upsell-accept-url`, `next-upsell-decline-url`) that no longer matches
the route of the page it names is reported as
`spec.derive.routing_hint_stale` on every run until the hint is fixed. The
list is read off the spec as the run leaves it. Hints are a spec projection
the Map regenerates, so derive rewrites one only on an edge it re-points after
handoff (below); any other stale hint is edited in the spec (or, while the Map
is still the spec's source, fixed by re-saving the Map).

After `record spec` binds an added page, its `origin: "repo"` and `page_kit`
route also put it in the Polish capture plan and the full QA page list. It has
no source HTML `path`: build-side evidence is captured, and the visual source
side is reported as missing rather than compared to a design source.

A routing hint that is stale is also a doctor blocker (`spec.routing_hint_stale`,
on every read), and `record spec` refuses to bind a page change while one is
(`routing_hint_stale`): the built meta tag follows the hint, so a moved upsell
with checkout's hint on the old path sends shoppers to a 404 after payment.
The three share one function (`staleRoutingHints` in `src/spec-derive.mjs`).

**Pages after handoff (#721).** On a handed-off campaign (see
[Pages, offers and packages after handoff](#pages-offers-and-packages-after-handoff))
the page tree also says which pages exist, matched by page id and never by
position:

- A file with a page-kit `page_type` in its frontmatter (`product`, `checkout`,
  `upsell`, `receipt`) that no spec page binds is **added**: its id is the file
  name, its type follows `page_type` (`product` reads as `landing`, `receipt` as
  `thankyou`; a `checkout` file that carries `next_step` is a `checkout_step`
  when it also carries `step_number` and a `select` page when it does not, and
  in a v4 spec a step is a `checkout` that forwards to the Checkout), its
  `page_url` is the route the file builds to, and it is
  appended to the funnel's pages (the legacy `funnel_pages[]` mirror too). The
  diff row carries `op: "insert"`.
- A page whose file the packet's projection named
  (`source_html.pages[].page_kit.target_path`) and the tree no longer has is
  **removed** (`op: "remove"`). So is a page with no projection (a template
  stock page) whose built page a recorded rebuild removed, or which the
  recorded build wrote (`stages.assembly.commerce_signature.pages`) and no page
  file binds now: its file was deleted after that build. A page the build never
  wrote stays, reported as `page_file_not_found`.
- Routing is read from the page files' frontmatter links, the keys
  prepare-build projects: `next_url` (an upsell's `on_accept`, a checkout's
  `success_url`, or its `next_page` when it forwards through that, a landing
  page's `next_page`), `decline_url` (an upsell's
  `on_decline`) and, on a select or checkout_step page and on a `checkout`
  page whose file carries `next_step` (a v4 step), `next_step` (`next_page`). An added page takes its own links; a kept page whose link now
  names an added page, or whose routing named a removed page, is re-pointed at
  the page its link names. No other routing is touched. When the re-pointed
  page carries the routing hint that goes with that field
  (`next-upsell-accept-url` for `on_accept`, `next-upsell-decline-url` for
  `on_decline`, `next-success-url` for `success_url`), the hint is rewritten
  to the new target's route in the same spelling (`/<slug>/receipt/` becomes
  `/<slug>/upsell-2/`, `receipt/` becomes `upsell-2/`), and so is the legacy
  `funnel_pages[]` copy. An added page gets no hints and no packages: which
  packages it sells is authored, so derive reports `page_packages_not_derived`
  for it. Until each path into the Checkout passes a page that sells a
  main-cart package (and each upsell or downsell has its offer package),
  doctor blocks on `CheckoutPathHasPackages` or `UpsellHasPackages`.
- A page whose file is gone and a new file of the same page-kit `page_type`
  in the same run read as a rename (`upsell.html` to `upsell-1.html`, or a
  downsell's `downsell.html`, which is `page_type: upsell`, to
  `downsell-1.html`). Derive applies
  neither, so the page's packages, offers and other authored fields are not
  lost, and reports both as `page_renamed`. For a rename, set the page's
  `page_url` to the new route (it keeps its id; `record spec` binds that as a
  move of routes) or rename the file back. For a new page, remove the old page
  from the spec by hand and derive again.
- A page the build never wrote can instead be re-pointed after handoff. When
  exactly one otherwise-added file of the same page-kit type sells exactly
  its package refs, and no other never-built page matches that file, derive
  writes the existing page's `page_url` and legacy mirror, keeping its id,
  packages, offers and other authored fields. The page's package set combines
  `packages[]` refs (`ref_id`, `package_ref_id`, `package_id`, or `id`) with
  `offers[]` package refs (`package_ref_id` and `package_id`); an offer's own
  id or voucher `code` is not a package ref and is not compared. File refs
  must be complete literal attribute or config values: a Liquid expression
  (including one embedded in an attribute), config expression or continuation,
  template literal, or package value inside a Liquid comment or raw block
  makes the entire file's matching set empty, so it is added as usual rather
  than re-pointed or held. The SDK has no literal offer-ref attribute, so only
  package refs are compared. Several exact
  matches hold the files without adding or re-pointing them and report each
  pair as `page_likely_pair`. A partial package overlap still adds the file
  and reports the same reason as a note. Set the right page's `page_url` by
  hand (or remove the page that is not real), then derive again. The
  `page_renamed` hold takes precedence.
- Page order is not something the tree states. Where the funnel's pages carry
  an `order`, the added page's is reported as not derived.

Before handoff the files no page binds are listed in `page_scope.unclaimed`
and nothing is added or removed. The result's `page_scope` names what was
added, removed and left unclaimed.

**Offers and packages from the Campaigns App (#721).** When the packet's
built `_site/<public_route_slug>/` exists and a public Campaigns API key
resolves (the packet, its local CampaignSpec, or the declared campaign-key env
var), `spec derive` makes the read-only `GET {proxy-base}/api/campaign` under
`X-Campaign-Key` that doctor and `qa run` already make, and refreshes the
fields the spec mirrors from the live campaign:

| Spec field (mirrored) | Live campaign authority |
|---|---|
| each page package's `name`, `price`, `price_retail`, `product_name`, `product_sku`, `product_variant_name`, `product_purchase_availability`, `product_inventory_availability`, `image`, the recurring fields `is_recurring`, `price_recurring`, `interval`, `interval_count`, and `variant_attributes` (the campaign's `product_variant_attribute_values`) | the campaign's package with the same `ref_id`; a field the spec lacks is not added when the live value is null, `false` or an empty list, as Map Builder leaves it out; a package the campaign marks `is_recurring: false` has no `interval` or `interval_count`, whatever cadence the campaign states for it |
| `offers[]` records: `name`, `type`, `code`, `condition`, `benefit`, `packages` | the campaign's offer with the same `ref_id`; a live offer missing from `offers[]` is added; an empty live `packages` list means the API did not send the packages, so the spec keeps its own |
| each page's `offers[]` copy: `name`, `type`, `code`, `condition`, `benefit` | the same offer |

Which packages and offers a page carries, and a package's `qty`,
`is_upsell`, `is_order_bump`, `default_selected` and `configurable`, are
authored and never written. A price reaches the spec only from the Campaigns
App, never from the repo. A record the spec carries that the live campaign
does not serve is reported (`package_not_live`, `offer_not_live`) and kept.
Each row names its source, for example
`- funnels[0].pages[1].packages[0].price: "49.00" -> "39.00"  (from the Campaigns App campaign 424242 (GET /api/campaign))`.
A read that fails leaves those fields as they are, with a
`spec.derive.live_campaign_not_read` warning; `--no-live-refs` sends nothing
and leaves them as they are; `--proxy-base` names the proxy. `--dry-run`
makes the same read, so its diff shows what would change. The result's
`live_campaign` says whether the read happened.

What the repo cannot state is reported as `not_derived[]` with a reason and
the status is `partial` (exit 0; the fields it could derive are written):

| Reason | Meaning |
|---|---|
| `scaffold_seed` | the entry still carries the starter demo store profile, so its pin is the starter's seed, not a version anyone chose; `page-kit sync` seeds the pin from the spec in that state |
| `target_missing`, `target_invalid` | the entry has no `sdk_version`, or it is not a released `MAJOR.MINOR.PATCH`; for an analytics id, the value is not a GTM container id / a digits-only pixel id / a GA4 measurement id (`G-…`) / a digits-only Taboola account id / for the other vendors, one token with no spaces or quotes; for a route, the file's permalink is not in the `/<slug>/<route>/` form (no slug prefix, another prefix, `.html`, `..`, a control character), reported with the URL page-kit would serve |
| `waived` | an active named-human `page_kit.sdk_version` waiver covers the exact pair; derive leaves the spec as the waiver accepted it |
| `spec_ahead` | a released pin the spec declares (canonical or alias) is ahead of the repo pin: the state doctor blocks on with `page-kit sync` as its repair (#413); one command owns it, so derive never moves a spec pin backwards |
| `page_tree_missing`, `page_file_not_found`, `page_file_ambiguous` | no page tree, no file binds to the page, or more than one does |
| `entry_route_undeclared` | the page binds to the top-level `index.html` (the entry route, `""`) but is not flagged `is_entry`; doctor honours an empty `page_url` only on the entry page, so the flag is asked for in the Map rather than the route written |
| `waivers_unknown` | the Assembly Report could not be read, so a named-human `page_kit.sdk_version` waiver cannot be ruled out; the pin waits, routes and ids still derive |
| `page_id_duplicate` | the page id appears more than once; no single route can be derived for it |
| `spec_container_invalid` | `global_config`, `runtime`, `analytics`, `analytics.providers`, `analytics.providers.<provider>`, `analytics.vendors` or `analytics.vendors.<vendor>` exists in the spec but is not an object; reported by the plan so `--dry-run` and the write agree |
| `target_empty` | the entry's `gtm_id` / `fb_pixel_id` / vendor id key is empty while the spec declares an id; an empty repo value never deletes a spec id |
| `page_type_unknown`, `page_id_unusable`, `page_funnel_ambiguous` | after handoff, a page file the spec lacks was not added: its `page_type` is not one of page-kit's four, its file name is not a usable new page id (taken, `index`, or not letters, digits, `-` and `_`), or the spec has several funnels (or none), so which one it joins is not stated |
| `routing_not_derived`, `routing_target_removed` | an added page's link names no single page (or the file states none), or a kept page routes to a removed page and its file's link names no page the spec keeps; set the field by hand |
| `page_order_not_derived` | an added page was appended; its `order` is left for you |
| `page_packages_not_derived` | an added page (any type but a thank-you page) carries no packages; author them before doctor's `CheckoutPathHasPackages` / `UpsellHasPackages` rules pass |
| `page_renamed` | a page's file is gone and a new file of the same page-kit `page_type` appeared; read as a rename, neither the remove nor the add is applied |
| `page_likely_pair` | a never-built page and a new file of the same page-kit type share package refs; several exact matches hold the files, while a partial overlap leaves the add in place; resolve the pair by hand |
| `package_not_live`, `offer_not_live`, `offers_not_in_live_campaign` | a package or offer the spec carries is not in the live campaign, or the live campaign carried no offers list; nothing is changed |

A placeholder id (`GTM-XXXXXXX`, a run of one digit; for a vendor also
`XXXX`, `YOUR_`, `CHANGEME`, `<…>` or `EXAMPLE` anywhere in it, such as
`G-XXXXXXXXXX` or `store.example.com`) is `target_invalid`: writing it would
declare an analytics contract QA then blocks on, and the template loads a
vendor for any non-empty value. A derived field the entry does not carry at
all is listed under `not_in_target[]` and left as it is. Vendors are opt-in
(an absent key means the vendor is off), so a vendor neither the entry nor
the spec carries is not listed.

`spec derive` writes the spec alone and no longer rebinds identity: the
Build Context's `spec.hash` / `spec.material_hash` and the Assembly Report's
`identity.spec_hash` / `identity.spec_material_hash` keep the spec they were
bound to, so every build, Polish and QA record made against the earlier
content reads owed again. Run `record spec` after it (the result's `next`
names it) to bind the derived spec; QA's verdict and `bundle check` correlate
against the bound material hash. The result's `record_spec_required` is `true`
exactly when the planned or applied change leaves the spec to bind this way
(a field changed and the Assembly Report was loaded), in a dry run or after a
failed write too; it does not say a write succeeded, grant a write, or name
the command to run next. `after-edit` reads this field, not the `next` text,
to decide whether to run `record spec`. A derived route change, or a page added or
removed, also warns `spec.derive.projection_stale`: the packet's page-kit
projection (`source_html.pages[].page_kit`) and the Build Context page map
describe the old pages, and `record spec` re-projects them (see
[Binding a page change](#binding-a-page-change)). A
provider block derive creates warns `spec.derive.analytics_block_created`:
the spec then declares an analytics contract QA gates on. A vendor block
derive creates warns `spec.derive.analytics_vendor_created`: doctor then reads
that vendor's `campaigns.json` key against the spec, and when the spec had no
`analytics` block before, QA's analytics leg now runs too. `--dry-run` carries
the same `file_reformatted`, `projection_stale` and `build_stale` warnings,
phrased as what a write would do.

Write discipline is `page-kit sync`'s: one read serves the plan and the
write; the file is edited in place and re-serialized with its own top-level
indentation, line ending and trailing newline (`spec.derive.file_reformatted`
when that round trip would not reproduce the file byte for byte); staged
through a temp file created with the spec's own mode bits and renamed over it,
after re-reading the spec and refusing (`spec.derive.spec_changed_underneath`,
exit 2) when it changed since the single read; written only at the path
the spec resolves to, which must lie inside the spec's own directory or the
target repo (`spec.derive.spec_escapes_boundary` otherwise, so a symlinked
`spec.local_path` cannot redirect the write); the retained doctor sidecar is
marked stale after a write, and a terminal build gets a
`spec.derive.build_stale` warning naming `record spec`, after which `next`
routes back to the build. `--dry-run` prints the
same diff and writes nothing; unknown flags and a valued `--dry-run` are
rejected. Exit 2 with `spec.derive.*` error codes and nothing written when the
packet cannot be read, `spec.local_path` is absent or not a file, the spec is
not a JSON object, the spec identifies another campaign
(`spec.derive.spec_identity_mismatch`), or the target entry is missing
(`spec.derive.entry_missing`; scaffold first).

#### Deriving the store profile from the store (`--from-store`)

The nine `campaign.store_*` Store Profile fields are derived too, and their
authority is the store: `page-kit sync` writes them spec → repo, and this is
the generator for the store → spec half. It needs a credential and the
network, which the default run never touches, so it is opt-in:

```bash
campaigns-os spec derive --packet campaign-runtime.build.json --from-store <subdomain> [--store-token-source env:<VAR>] [--dry-run] [--json]
```

`<subdomain>` is the store's `<store>.29next.store` subdomain. In the
1.38.0 candidate, the default read uses gateway credentials saved by
`campaigns-os login --store <subdomain>`, through
`https://mcp.nextcommerce.com/admin/`. This is an admitted owned-store
private pilot, not general merchant availability. Missing, expired or uncertain
credentials require login; gateway failure never falls back to an environment
token. See [gateway login and migration](gateway-login.md).

**Migration for existing direct callers:** add
`--store-token-source env:<VAR>` explicitly, naming your existing environment
variable (for example `EXAMPLE_ADMIN_TOKEN`). The former implicit
`<SUBDOMAIN>_ADMIN_TOKEN` lookup is removed. This break-glass path warns that it
bypasses gateway custody and contacts
`https://<subdomain>.29next.store/api/admin/` directly. A `store:read` and
`content:read` Admin token is sufficient. Tokens are never CLI arguments or
output; invalid bearer values are refused unsent. Both paths only read the store.
Gateway page pagination is consolidated by custody into a bounded list; the CLI
does not follow an upstream cursor on this path. The explicit direct path keeps
its existing bounded cursor traversal.

| Spec field | Store authority |
|---|---|
| `campaign.store_name` | `GET /store/` `name` (Admin API version `2024-04-01`) |
| `campaign.store_url` | `GET /store/` `primary_domain`, as `https://<primary_domain>` |
| `campaign.store_phone` | `GET /store/` `contact_address.phone_number`, verbatim |
| `campaign.store_phone_tel` | the same phone as a `tel:` URI (digits, a leading `+` kept), only when the display phone is one plain number: an extension, a second number or a vanity word would fold into the digits and dial something else, so those leave the field not derived (`target_invalid`) |
| `campaign.store_terms`, `store_privacy`, `store_contact`, `store_returns`, `store_shipping` | `GET /pages/` (Admin API version `unstable`, followed cursor by cursor under the store's own pages endpoint): the one storefront page that carries the policy, as `https://<primary_domain>/<slug>/`, which is where the storefront serves it. A page whose slug is one of the policy's conventional slugs (`terms`, `terms-of-service`, `privacy-policy`, `contact-us`, `return-policy`, `shipping-policy`, `shipping-returns`, …) binds first; only when no page has a conventional slug does the wider match by slug or title words apply (terms/tos/conditions; privacy; contact; return(s)/refund(s); shipping/delivery), so a "free shipping" promo page never outranks the policy. One page may carry two policies (`shipping-returns`) |

Rows join the same `before -> after` diff in the Store Profile's field
order, each with its store source, and are compared NFC-normalized and
trimmed as `page-kit sync` compares them, plus one leniency of derive's own:
URL fields compare without a trailing slash, so a spec that carries
`https://x.example/` is left alone when the store says `https://x.example`
rather than churned (sync then writes the spec's spelling into the repo as
it is). Every value
passes the Store Profile shape rule before it is planned: the starter demo
store's URL or phone, a non-http(s) URL, a malformed `tel:` or a control
character is `target_invalid`, never written. A field the store cannot state
is `not_derived[]` and **the spec's value is left as it is** (a store never
empties a spec field): `store_field_missing` (an empty name, domain or
phone), `store_domain_missing` (no primary domain, so no page URL can be
formed), `store_page_not_found`, `store_page_ambiguous` (several pages read
as the policy; the slugs are named), `store_pages_unavailable` (the pages
endpoint failed, with the reason: a token without `content:read`, a version
that does not serve `/pages/`, a body that is not the page list, a cursor
outside the store's pages endpoint that was not followed) and
`store_pages_truncated` (more pages than ten requests or two thousand rows
return). A slug that is not one honest path segment (a separator, `.` or
`..`, malformed text) is `target_invalid`. When the store's primary domain is not the host the spec's
`store_url` named, `spec.derive.store_domain_changed` says so: either the
spec was stale and the diff is the correction, or `--from-store` names
another merchant's store and the spec should be restored.

The result carries a `store` block (gateway reads add `transport: "gateway"`
and the actual gateway `endpoint`; `admin_api` remains the logical upstream
source), with `subdomain`, `admin_api`,
`token_source`, `store_read`, `pages_read`, `primary_domain`, and the text
output a `Store:` line. After a write that moved a store field, `next` is
`page-kit sync` first (doctor's `page_kit.store_profile` gate now sees the
spec ahead of the repo and names sync as its repair), then doctor. A store
that cannot be read is a refusal with nothing written, repo fields included,
exit 2: `spec.derive.store_credential_missing` (no gateway login, or the explicitly
selected variable is unset or empty), `store_credential_unavailable` (local
storage is busy or unavailable), `store_unauthorized` (401/403), `store_not_found` (404: no store at
that subdomain), `store_unreachable` (transport, timeout, 5xx) or
`store_response_invalid`. Local preconditions (packet, spec, target entry, spec boundary, page tree)
are checked before the store is contacted, and a packet that names another
spec or route by the time the read returns is refused
(`spec.derive.packet_changed_underneath`). `--store-token-source` without
`--from-store`, a subdomain that is not one (a URL, a path), or a token
source that is not `env:<VAR>` is rejected before anything is read.

#### Recording the pin in the Map (`--write-map`)

The local derive fixes the exported spec; the Map itself still shows the old
pin until someone re-saves Build hints, so anyone opening the Map or a fresh
export reads stale. `--write-map` closes that half (#415): after the local
write, the pin the plan derived is recorded into the saved Map's Build hints
field (Campaign Cart SDK version) through the proxy Worker, with the same
direction of authority as everything else on this gate: the write goes
forward or not at all.

```bash
campaigns-os spec derive --packet campaign-runtime.build.json --write-map [--dry-run] [--proxy-base <url>]
```

The Map named by the packet's `spec.map_id` is read back (`GET
/api/spec/<map-id>`) and re-stated with exactly the pin fields moved
(`global_config.sdk_version`, and `runtime.sdk_version` only when the Map
already declares the alias): every other field is the Map's own read-back,
never the local spec, so an authored field is not rewritten from a local copy
and the routes or analytics ids derive wrote locally do not travel. The `PUT
/api/maps/<map-id>` carries the packet's Campaigns API key as
`X-Campaign-Key` (the receiver refuses a key that is not the Map's; the key
is the public-by-design one the packet, its local spec or the declared env
source already holds) and the Map's `spec_hash` as `X-Spec-Hash`, so a save
that landed in between is a conflict, not an overwrite. The proxy base is the
canonical `https://campaign-map.nextcommerce.com` unless `--proxy-base` names
another; it must be https, or a loopback host over http (allowed for a local
receiver, with a stderr warning that the key travels in clear).

The decision, reported on the result's `map` object and as one text line:

| `map.status` | Meaning |
|---|---|
| `written` | the Map declared no pin, or one behind the repo pin; it now records the repo pin (`map.spec_identity.before` / `.after` carry the Map's `spec_hash` and `saved_at` either side) |
| `unchanged` | the Map already records the repo pin; nothing sent |
| `would_write` | `--dry-run`: the Map was read and the write previewed; nothing sent |
| `refused` | a warning, exit 0, the local derive stands: `ahead` (the Map pin is newer than the repo pin — a bump the repo never received, doctor's blocked state and `page-kit sync`'s repair; the Map is never moved backwards) or `pin_unreadable` (the Map's pin is not a released version, or two declarations disagree; a value the rule cannot order is not overwritten silently) |
| `skipped` | the pin was not derived (`pin_<reason>`, the `not_derived` reason: a scaffold's seed, a waiver, `spec_ahead`, …) or the local derive was blocked; nothing was read or sent |
| `failed` | an error, exit 2, the local derive stands: `key_missing` (no Campaigns API key anywhere), `key_mismatch` (403), `not_found` (404), `changed_underneath` (409: derive again against the current save), `rejected` (the proxy's spec validation refused the re-stated Map: re-save it in the builder first), `proxy_base_insecure`, `network_error`, `http_error`, `response_invalid` (an answer that says neither yes nor no: read the Map back before deriving again) |

A write is traceable from the campaign's own record: one line is appended to
the Assembly Report's `evidence[]` (`Map write-back: global_config.sdk_version
<before> -> <after> on Map <id> at <time> via spec derive --write-map (Map
spec_hash <before> -> <after>)`), the retained doctor sidecar is marked stale
by `spec derive --write-map`, and the run's lifecycle journal carries the
command with its argv shape, so the Run Record (which references the report by
hash) shows both that the write ran and what it changed. A report that does
not exist yet (a derive before `prepare-build`) leaves a
`spec.derive.map_not_recorded` warning carrying the same line; a report that
took the line while the doctor stamp failed leaves
`spec.derive.map_doctor_sidecar_not_marked` instead, and one that could not be
read back after the failure leaves `spec.derive.map_recorded_status_unknown`
(`map.recorded: "unknown"`) rather than a claim either way. A 403 on the read
is `key_mismatch`, as on the write. Without
`--write-map` nothing is read from or sent to the Map; `--proxy-base` is
refused on its own.

### Polish hidden eager-media checkpoint

The third registered checkpoint is package-owned page-load evidence recorded at
`stages.polish.evidence.visual_review.page_load`. Install the package-owned
browser, serve the current build, and run this producer before marking Polish
complete, deploying, or starting QA:

```bash
npm run qa:install-browser
campaigns-os polish capture \
  --packet campaign-runtime.build.json \
  --base-url <served-current-build-url>
```

The producer derives every mapped, non-skipped route from the packet and
captures desktop `1440x1200` and mobile `390x844`. It blocks when a
computed-hidden `video` or `audio` element transfers strictly more than
`1,048,576` bytes, unless its content attribute is exactly
ASCII-case-insensitive `none` or `metadata`. Evidence exactly at the byte
threshold passes. The command owns the versioned capture format and its
integrity binding; never hand-author or copy `page_load`.

The operator supplies the URL of the current served output. The evidence binds
to packet/report authority, but the URL itself is not cryptographic proof that
the server is hosting those exact build bytes. The durable field map, bounded
measurement semantics, and attachment race boundary are documented in
[Polish evidence](./polish-evidence.md#durable-page_load-field-map).

Missing, malformed, stale, incomplete, or contradictory measurement evidence
is nonwaivable. A complete real finding may receive an exact named-human
decision:

```bash
campaigns-os checkpoint waive \
  --packet campaign-runtime.build.json \
  --gate polish.hidden_eager_media \
  --reason "<why this exact finding is accepted>" \
  --waived-by "<named human>" \
  --review-condition "<specific re-evaluation trigger>"
```

The decision binds the build fingerprint, campaign slug, route scope, routes,
fixed viewports, and stable finding state. Any change makes it inert. Doctor and
`next` report `ready_with_waivers`; QA reports `ready_with_exceptions` and keeps
the warning visible.

QA evaluates all three registered gates from one packet/spec/target/report
snapshot; a waiver for one never hides a blocker in another. See
[QA checkpoint preflight](./qa-and-test-orders.md#packet-local-checkpoint-preflight)
for the downstream runtime boundary.

Every gate that still owes work carries `required_actions[]` — the exact repair
command or manual step, plus the waiver command. `campaigns-os doctor` prints
the same actions in its text report, under a `Required actions:` block below the
errors and warnings, so an operator reading stdout gets the remediation without
re-running with `--json`.

### Built-output campaign identity gate (`built_output.campaign_identity`)

Every doctor run that sees built output (the packet path and `doctor --built`
alike) checks that the pages agree about which campaign they belong to. The
SDK reads three identity signals per page and reconciles nothing across
pages: the API key (`<meta name="next-api-key">` beats `window.nextConfig.apiKey`,
whether inline or in the `config.js` the page loads), the `next-funnel` meta,
and any `setAttribution({ funnel })` call. A page copied from another funnel
that still carries the other campaign's key, tag, or attribution call binds,
builds, and renders without complaint, and creates or attributes the order
against the wrong campaign. It has shipped twice.

The gate blocks (not waivable — two identities on one funnel cannot both be
intended) when:

- any two observed API keys differ, from any source on any page, including a
  page whose meta names one key while its `config.js` names another
  (`built_output.campaign_identity.api_key_drift`);
- `next-funnel` differs across pages (`…funnel_drift`), or, once any page
  carries the tag, a page that declares `next-page-type` has no `next-funnel`
  (`…funnel_missing`; a campaign that tags no page at all is consistent, and
  the platform fills the campaign name when the tag is absent);
- a `setAttribution({ funnel })` string disagrees with the `next-funnel` of the
  page that calls it, or with the campaign's tag when that page has none
  (`…attribution_drift`);
- any built merchant page binds a starter-template demo campaign key
  (`…demo_key_bound`), on both the packet path and `doctor --built`. The keys
  are listed in `contracts/demo-campaign-keys.v0.json`. A page bound to one runs
  against NEXT's demo campaign, so nothing doctor or QA sees on it is about the
  merchant's. Put the merchant campaign's own key in
  `src/<slug>/assets/config.js`, then rebuild. `npm run config` does the same
  in an interactive terminal; without one it can exit successfully and leave
  the demo key in place.
  `doctor --built` allows a family's own demo key in the toolkit's certified
  fixtures and in the starter catalog's `_site/<family>/` render when its
  verification manifest and family source are present. A merchant build with
  the same route or `--family` value still requires a merchant key.

A packet or packet-local CampaignSpec that names a demo key as the campaign's
key is its own blocker, `campaign.api_key_demo`, naming the field.

One error per finding; each names the two files and the two values, so the
repair is a one-line edit. Every built HTML file under `_site/<slug>/` is
scanned, because every one is served. When doctor has the CampaignSpec, a
finding that names a file no active spec page builds to says so and lists it
under `stray_files`. Such a file is leftover output or an HTML file copied
into the source. On page-kit 0.2.x both happen: it does not prune `_site/`,
and it builds and copies a design export's `index.html` under `assets/`. From
0.3.0 page-kit removes `_site/<slug>/` before each build and neither builds
nor copies `.html` under `assets/` (the build summary lists each one as
`ASSET_IGNORED`), so a stray there is a source page no spec page claims or
output written outside a build. The repair is to remove the source file if
there is one, delete the built file, and rebuild and record the build again,
not to retag it. Pages whose route contains a `-backup-` or `-old-`
segment are parked copies: skipped and listed on the gate as `pages_skipped`,
never scanned. Presence is not asserted: a campaign whose pages carry no key
at all, or no `setAttribution` anywhere, passes on the funnel tag alone.
`checkpoint waive` does not register this gate; the repair is the only route.

The gate's evidence lands beside the other checkpoint gates at
`derived.checkpoint_gates[]` (`id: built_output.campaign_identity`, status
`pass` | `blocked` | `not_applicable`, `identity: { api_key, api_key_source,
funnel }`, `findings[]`, `pages_scanned`, `pages_skipped`). It is proven to
pass on the canonical rendered output of every certified starter family
(`fixtures/certified-families/`), the reachability bar every static
built-output gate now carries.

### Built-output SDK markup gate (`built_output.sdk_markup`)

Every doctor run that sees built output also runs the static SDK markup
family: seven shapes of `data-next-*` markup that the Campaign Cart SDK binds
without complaint and that then either do nothing (a field that never reaches
the order, a button that never enables) or write the cart twice. They sit
beside `built_output.upsell_selector_scope`, which checks upsell and downsell
pages for unscoped selectors — both SDK 0.4 `data-next-bundle-selector`
(requiring `data-next-upsell-context`) and SDK 0.5 `data-next-selector`
(requiring `data-next-defer`). The first six codes are the ones a partner Campaign Cart kit
used, kept so the two vocabularies line up; each doctor issue is
`built_output.sdk_markup.` plus the code lower-cased, and its message leads
with the code.

Blockers (not waivable — the markup provably does not do what it says):

- `SWAP_WITH_ADD_TO_CART` — a bundle selector in swap mode (explicit
  `data-next-selection-mode="swap"`, or the SDK default when the attribute is
  absent) with an `add-to-cart` button linked to it by `data-next-selector-id`.
  Both write the cart. An upsell-context selector is exempt: it is select mode
  by construction.
- `CHECKOUT_NOT_FORM` — `data-next-checkout` on an element that is not `<form>`.
- `WRONG_FIELD_NAME` — `data-next-checkout-field` with a value the SDK does not
  map. The set is vendored from the SDK at a named tag
  (`src/sdk-attribute-index.mjs`, currently v0.4.43: `email`, `fname`, `lname`,
  `phone`, `address1`, `address2`, `city`, `province`, `postal`, `country`,
  `payment-method`, `accepts_marketing`, `cc-number`, `cc-month`, `cc-year`,
  `exp-month`, `exp-year`, `cvv`, the legacy `card-*` spellings, and any
  `billing-` prefixed name). The message names the SDK spelling for the usual
  offenders (`firstName` → `fname`, `zip` → `postal`; on a page that runs
  0.5.0 or later, the 0.5 name: `zip` → `postcode`). Seven names depend on
  the page's SDK version: `first_name` and `last_name` are mapped from v0.4.39,
  `phone_number` from v0.4.41, and `line1`, `line2`, `state` and `postcode`
  from v0.5.0, whose migration guide makes these API names the ones to write.
  The version is the page's own exact loader pin, else the campaign's
  `sdk_version` in `_data/campaigns.json`. Below the name's version, or when
  neither gives an exact released version, the name blocks, and the message
  names the 0.4.x name (`fname`, `address1`, `postal`, …), which every version
  maps. 0.5's own `data-next-field` attribute is not checked here: it also
  names variant pickers, line properties and action arguments. Below 0.5.0 it is `SDK_05_MARKUP_ON_04_PIN`. Each finding carries `sdk_version` and `sdk_version_source`
  (`loader` or `campaigns_json`) in its detail.
- `MISSING_SELECTOR_ID_MATCH` — an `add-to-cart` button whose
  `data-next-selector-id` names no selector on the page (an element that is a
  bundle, package, cart or upsell selector; another element echoing the id
  does not count). One finding per dead id, however many buttons link to it.
- `ORPHANED_UPSELL_ACTION` — an element carrying `data-next-upsell-action` with
  no ancestor carrying `data-next-upsell`. The SDK binds upsell actions only
  inside that container, so a "No thanks" link placed beside the offer
  container, not inside it, goes nowhere and the shopper cannot decline.
  Checked on every page type, not only upsell and downsell pages. Move the
  element inside its `data-next-upsell` container.
- `SDK_05_MARKUP_ON_04_PIN` — on a page whose SDK version (same version rule
  as above) is an exact release below 0.5.0, a `data-next-*` name only 0.5
  reads (one in `SDK_05_DATA_NEXT_ATTRIBUTES` in `src/campaign-cart-05.mjs`
  that the 0.4.x index does not list: `data-next-field`, `data-next-query`,
  `data-next-option`, `data-next-items`, `data-next-go`, …) or the 0.5
  `data-next-action="acceptUpsell"` / `"skipUpsell"`. The pinned SDK never
  reads it, so a `data-next-field` input never reaches the order and an
  `acceptUpsell` button never accepts. One finding per name per page (per
  value for `data-next-field`, `data-next-each` and the two actions), naming
  the 0.4.x spelling where there is one (`data-next-field="first_name"` →
  `data-next-checkout-field="fname"`, `acceptUpsell` →
  `data-next-upsell-action="add"` inside the `data-next-upsell` container);
  otherwise the repair is to pin 0.5.x. Not raised when neither the loader nor
  `sdk_version` gives an exact released version (no pin, a range, `@latest`),
  since such a page may run 0.5.

Warnings (advisory):

- `DOUBLE_SELECTED` — more than one `data-next-selected="true"` card inside one
  selector.
- `TEMPLATE_DOUBLE_BRACE` — `{{` inside an SDK-owned `<template>`: the direct
  child of a container the SDK clones from (`data-next-cart-summary`,
  `data-summary-lines`, `data-next-discounts`, `data-next-bundle-selector`,
  `data-next-bundle-slots`, `data-next-package-selector`,
  `data-next-package-toggle`), or one a `*-template-id` attribute points at.
  SDK tokens are single-brace; a template nothing in the SDK reads, including
  a vendor template nested deeper inside SDK chrome, may use any syntax.
- `PAGE_TYPE_ATTRIBUTE` — `data-next-page-type` on a page with no
  `<meta name="next-page-type">`. The SDK never reads the attribute, so the
  page runs as the default `product` step; on an upsell page no upsell page
  view is recorded. `window.nextConfig.pageType` does not silence it: it
  reaches the SDK's config store but not the upsell page view. The message
  names the meta value to add: `receipt` on a receipt, `upsell` on a page with
  a `data-next-upsell` offer, otherwise the attribute's SDK page type
  (`product`, `cart`, `checkout`, `upsell`, `receipt`; `downsell` reads as
  `upsell`, `thank-you`, `thankyou` and `confirmation` as `receipt`, and
  `presell`, `landing` and `advertorial` as `product`). Any other value is not
  guessed at: the message lists the five SDK page types.
- `UPSELL_PAGE_TYPE_MISSING` — a `data-next-upsell` offer on a page whose
  `next-page-type` meta is missing or is not `upsell` (the SDK has no
  `downsell` page type). The SDK records the upsell page view only from
  `<meta name="next-page-type" content="upsell">`, so reports show the
  purchase with no upsell view before it. Not raised on a receipt, or when
  `PAGE_TYPE_ATTRIBUTE` already names the page.
- `REMOVED_IN_SDK_05` — on a page that runs SDK 0.5.0 or later (same version
  rule as above), a 0.4.x feature 0.5 removed, which it ignores:
  `data-next-action="accept-upsell"`, `data-next-upsell-option`, `-select`,
  `-quantity`, `data-prospect-config`, `data-email-field`, `data-phone-field`,
  `data-min-phone-digits` in the markup, or `googleMaps:` (nextConfig),
  `next.on('upsell:accepted' | 'cart:package-swapped' | 'order:redirect-missing'
  | 'address:messages-loaded')`, `dl_package_swapped` or `next.fomo` in the
  page's inline or local scripts. One finding per feature per page, naming
  what replaces it. Never raised on a 0.4.x page.

Information: `data-next-*` names the vendored attribute index does not list are
collected on the gate (`unknown_attributes[]`) and printed as one advisory ready
line, never as a warning. On a page that runs 0.5.0 or later, the names 0.5
reads (`data-next-field`, `data-next-query`, `data-next-option`, …; the list
is in `src/campaign-cart-05.mjs`) count as listed too. That is where an invented attribute such as
`data-next-coupon-input` shows up; it is information rather than a warning
because the certified templates carry a handful of their own `data-next-*`
hooks the SDK never reads.

Markup inside SDK templates is scanned too, since the SDK clones it into the
live DOM. A gate reports one disposition: while blockers stand, advisories
stay on the gate's `warned[]` and become doctor warnings only once the
blockers clear; the gate `reason` names the first five findings and a count. The gate's evidence lands beside the other checkpoint gates at
`derived.checkpoint_gates[]` (`id: built_output.sdk_markup`, status `pass` |
`blocked` | `not_applicable`, `findings[]` for blockers, `warned[]` for
advisories, `unknown_attributes[]`, `pages_scanned`,
`sdk_attribute_index_version`). Fixtures: `fixtures/sdk-markup/<code>/{bad,good}`.
It passes, with no advisory, on the canonical rendered output of every
certified starter family (`fixtures/certified-families/`).

### Built-output script syntax gate (`built_output.script_syntax`)

Every doctor run that sees built output (the packet path and `doctor --built`
alike) parses each campaign-owned `.js` file a built page loads by a local
`<script src>`. A script that does not parse throws a `SyntaxError` on every
load of every page that references it, and nothing it defines runs; every
HTML-reading gate passes over it. The shape that shipped was a template-family
checkout script, copied and hand-edited, left with one closing `});` too many.

Parsing uses Acorn at the latest `ecmaVersion`: `sourceType: 'script'` for
classic scripts and `'module'` for `type="module"`, which is how the browser
reads each. Remote scripts (an `http(s):` URL, a protocol-relative `//` URL,
`data:`) are not campaign-owned and are not read, and neither are data blocks
such as JSON-LD. The type is compared as the browser compares it, with
surrounding ASCII whitespace stripped and case ignored. A classic `nomodule`
script is skipped: a module-capable browser never fetches or runs it. A
`type="module"` script ignores `nomodule` and is still parsed. Each src
resolves the way the browser resolves it: against the base in effect when the
parser prepares the script at its end tag, which is the first HTML `<base
href>` in tree order among those already parsed, or else the page. A `<base>`
parsed after a script does not move it, whether it is async, deferred or a
module: its URL is fixed when it is prepared, not when it is fetched. Parse
order decides, not final tree position, so a base that table foster parenting
moves ahead of an earlier script still does not apply to it. A `base` inside
SVG or MathML is not a base element, and only HTML-namespace `<script>`
elements are read: an SVG `<script>` never loads a `src` attribute. The href is read as the URL parser reads
it: only leading and trailing ASCII control characters and spaces are
stripped. A base
the browser refuses (one that does not parse, or a `data:` or `javascript:`
URL) falls back to the page, as the HTML "set the frozen base URL" steps
require. The percent-decoded path maps under the site root first, then the
campaign directory, never outside either. A base on another origin makes
relative srcs remote. Imports inside a module are not followed.

A parse failure blocks (not waivable — a script that cannot be parsed cannot be
intended to ship) under `built_output.script_syntax.parse_failure`, one error
per file. The message leads with `<file>:<line>:<column>` and a fixed
diagnostic category (for example `Unexpected token` or `Invalid regular
expression`), never text from the script, and names the pages that load the
file. A referenced local script that is not in the built output is a warning,
not a blocker, under `built_output.script_syntax.missing_script`, one warning
per src naming the pages that load it: the browser gets a 404 for it and
nothing it would define runs, but whether the page needs it is not known here.
Missing scripts are grouped by the URL the browser resolves, not the raw src,
so `check&#9;out.js` and `checkout.js` (the URL parser removes the tab) are one
warning; the src shown is the first spelling met.
The src is also listed in `scripts_unresolved[]`. While a parse failure blocks
the gate, the missing scripts stay on the gate's `warned[]` rather than also
surfacing as warnings.

A `<script>` the page ends inside, with no `</script>` before end of file, is
not parsed: the browser never runs a script element whose end tag never
arrives. Doctor warns about it under `built_output.script_syntax.unclosed_script`,
one warning per page, because a page that ends mid-script is usually truncated
output. QA neither fetches nor parses such a script.

**Symlinks under `_site`.** A script that is a symlink, or sits under a
symlinked directory, is read the way a static server serves it, by following
the link, as long as its real path stays inside the site root (`_site/`). A
parse failure in it is reported under the path the page loads. A script whose
real path resolves outside the site root is not read. Doctor warns, and does
not block, under `built_output.script_syntax.symlink_outside_site`, naming the
link (never its target) and saying the target is outside the site root. The
link is listed in `scripts_outside_site[]` with `file`, `src` and `pages`, not
in `scripts_unresolved[]`.

The gate's evidence lands beside the other checkpoint gates at
`derived.checkpoint_gates[]` (`id: built_output.script_syntax`, status `pass` |
`blocked` | `not_applicable`, `findings[]` with `file`, `line`, `column`,
`source_type` and `pages`, `warned[]` with `code`, `src` and `pages` (and
`file` for a symlink outside the site root), `scripts_scanned`,
`scripts_unresolved[]`, `scripts_outside_site[]`, `pages_scanned`). Fixtures: `fixtures/script-syntax/{good,bad}`. It passes, parsing every
local script the pages load and with no missing-script warning, on the
canonical rendered output of every certified starter family
(`fixtures/certified-families/`). QA applies the same rule to the page scripts
it reads for credential declarations (`script-parse:<page_id>`; see
[QA and test orders](qa-and-test-orders.md)).

### Family script divergence advisory (`built_output.family_script_divergence`)

An advisory, never a blocker. A campaign that copies a family script and edits
it keeps working, so nothing else in doctor sees the edit; it surfaces on the
next family or SDK update. This check compares the local scripts the built
pages load (the same references the script syntax gate resolves) with the
template family's own scripts. It runs when the family is known: the packet's
decided `assembly.template_family`, or `--family` for `doctor --built`. The
built pages must also load at least one local script.

**The reference.** For a public family it is the bundled family script
reference, `contracts/family-script-reference.v0.json`, with one blob per
distinct script under `contracts/family-script-reference/`. It holds the
bytes, SHA-256, upstream source path and built path of every
`src/<family>/assets/js/**/*.js` of each certified public family. These are
taken from `NextCommerceCo/campaign-cart-starter-templates` up to the commit the
commerce-surface catalog was synced from, with the SDK version each family pins
there. A campaign keeps the scripts of the starter commit it was scaffolded
from, and records no commit, so the reference keeps every version of those files
starter main has had: `versions[]` on each script, oldest first, each with the
commit that introduced it (`starter_sha`), and the same for scripts a family has
since dropped (`retired_scripts[]`). It ships in the npm package; the rendered
fixtures under `fixtures/certified-families/` do not. `config.js` is generated
configuration, rendered from campaign values. It is never bundled or compared,
and is listed apart as `generated_configuration[]`. Families in
`contracts/private-template-sources.json` are never bundled, and their
comparison reads as unavailable; comparing against a local private checkout is
not supported yet. A family the bundled reference does not cover reads as
unavailable too.

**What it claims.** Bytes decide first: a built script identical to any version
of a family file is `identical`, whatever its name (`match: "content"` when the
name differs, with every family file of those bytes in `candidates[]` when there
is more than one). Any other copy is nominated as a candidate for the family
file at the same built path (`js/upsells.js`), else for the one family file with
its name, and diffed against the version of it with the fewest changed lines.
A script the family has since dropped is matched by its bytes only: no family
update can overwrite a changed copy, so that copy counts in `not_compared`.
When the version matched or diffed is not the reference commit's, the entry
carries its commit (`starter_sha`) and `newer_version`: `true`, or `false` when
the family no longer has the file. That is information only: an unedited copy of
an earlier version is `identical`, not a warning. A name that several family
files share is reported as `ambiguous` and is not diffed. A nomination is not
ancestry. Nothing a build records says which family file a campaign copy came
from, so every comparison carries `ancestry: "candidate"`,
and an edited copy under a new name is not recognized. Equal SHA-256 is
`identical`. Unequal bytes are `diverged`, with a line diff against the
reference bytes: line counts, the delta, and hunks (runs of changed lines,
added and removed counts, the first three ranges). Lines are compared without
a trailing carriage return, so a copy that differs only in line endings
reports no hunks. A pair over the per-pair diff budget (`omitted:
"pair_budget"`), or larger than what remains of the record's shared cell
budget (the cells of four maximum-size pairs; `omitted: "record_budget"`),
reports line counts only, and the warning says which budget it was.

Each diverged copy is one warning, `built_output.family_script_divergence.diverged`.
It names the file, the family file, how it was nominated, the reference
(repository and commit, with the SDK at the reference commit), the upstream
source path, the line counts and the hunks. One ready line summarizes the run
and names each unedited copy of an earlier version with its commit. When the
comparison is unavailable, the ready line gives the reason. The full record is
`derived.family_script_divergence`: `family`,
`family_source` (`packet` | `flag`), `reference`, `status` (`compared` |
`unavailable`), `reason`, `scripts[]`, `generated_configuration[]`,
`not_compared` (scripts that match no family file) and `unreadable[]`. Doctor
regenerates nothing. `scripts/refresh-family-script-reference.mjs` appends the
versions starter main has had between the recorded commit and the catalog pin,
reading the starter's Git history, and `npm run check:family-script-reference`
fails when the committed reference is stale.

### Built-output script API and storage observations (`built_output.script_observations`)

The same local scripts are also read for code that reaches past the SDK's
public surface: the page keeps working, and the cost lands on the next SDK
release. These are advisory warnings, never blockers, with no gate, ready line
or `derived.doctor_checks` entry of their own; a campaign with nothing to
observe reads exactly as before. Each warning names the operation and
`<file>:<line>:<column>`, and claims only what the code shows:

- `built_output.script_observations.sdk_prefixed_storage`: a `localStorage` or
  `sessionStorage` read, write or removal whose key starts `next-` or `next_`.
  The receiver must be the browser's own storage, not a parameter or local
  variable of that name, reached directly, through `window`, `globalThis` or
  `self`, or through a `const` or destructured alias (also one that keeps the
  global's own name, `const localStorage = window.localStorage`). The key, or its literal
  start (`'next_funnel_name__' + scope`), must resolve statically. The prefix
  alone does not establish that the SDK owns the key, and the message says so.
- `built_output.script_observations.network_global_replaced`: an assignment
  that replaces the page's `fetch` or `XMLHttpRequest.prototype.open`/`send`:
  `=`, or `&&=`, which assigns over the browser's always-defined function
  (`||=` and `??=` never do and are not reported). It includes
  `Object.defineProperty(window, 'fetch', ...)` when the descriptor is written
  out and sets `value`, `get` or `set` (one that only changes attributes such
  as `enumerable` keeps the function, and one not written out proves nothing)
  and, in a classic script, a top-level `function fetch`, an initialized
  `var fetch`, or an assignment to a top-level `var fetch`, which is the
  global object's own property (a module's or a function's `var` is local). Every
  request through it, the SDK's included, then runs through that code. Whether
  it changes an SDK request is not established statically, so no bypass is
  claimed.
- `built_output.script_observations.sdk_debug_surface`: a reference to the
  `nextDebug` global, the SDK's debugging surface, reported where the global
  is read rather than again through an alias.
- `built_output.script_observations.sdk_private_member`: an underscore member
  reached from the SDK's `next` or `NextCommerce` global through plain
  property reads. An underscore member on any other receiver is not reported:
  the name alone does not make the receiver the SDK's.

Each script is read as the browser reads it, classic or module, so the same
file loaded both ways is observed twice: a top-level `function fetch` replaces
the global in a classic script and is module-local in a module. Remote and
missing scripts are not read, and a script that cannot be read or does not
parse has no observations (the script syntax gate reports it). A script that
parses but whose analysis does not finish (an expression nested too deep to
resolve) gets one `built_output.script_observations.incomplete` warning naming
it, outside the limit below, rather than reading as clean; the doctor report
still returns. Each observation finding
(`detail.finding`) records `file`, `line`, `column`, `source_type`, `pages`,
`operation`, `receiver`, `key` (`text` and `match`: `exact` or `prefix`) for
storage, `delivery` (`local`), `ownership` (`unknown`: these observations do
not consult the family script reference to tell campaign code from a family
copy) and `provenance` (null). An `incomplete` finding has no line, column,
operation or receiver: it records `file`, `source_type`, `pages`, `reason` (the
error's name), `delivery`, `ownership` and `provenance`. Doctor lists the first 50 and counts the rest under
`built_output.script_observations.truncated`. Fixtures:
`fixtures/script-observations`.

### Built-output cart placeholder check (`built_output.cart_placeholders`)

**Raw cart placeholders (`built_output.cart_placeholders`).** Doctor warns when a known SDK placeholder, such as `{item.name}`, `{subtotal}` or `{package.name}`, appears in live built HTML text or in a text attribute (`alt`, `title`, `placeholder`, `aria-label`, button `value`), where it prints as raw text. On a 0.4 pin, placeholders inside `<template>`, inside `data-next-cart-items`/`data-next-order-items` rows and their declared row templates, and SDK-substituted quantity text are expected. Brace strings that are not known SDK placeholders, including `{tax}`, are review results. The placeholder lists are vendored in `src/sdk-attribute-index.mjs`, one verified for SDK 0.4.38 through 0.4.43 and one for 0.5.1 through 0.5.3, and each page is read with the list its loader pin names. On a 0.5 pin only `<template>` content and `data-next-order-items` rows are expected: 0.5 does not substitute tokens in `data-next-cart-items` rows, quantity controls, remove-item buttons or quantity text, and `{package.*}`, `{bundle.*}` and `{toggle.*}` are not 0.5 placeholders, while `{totalBeforeShipping}` and `{slot.*}` are. Pages whose SDK loader does not name an exact version, or names a version neither list was verified against (0.5.0 included), are reported as unexercised rather than passing. These are warnings, never blockers.

### Built-output smoke checks (`built_output.smoke_qc`)

**Smoke checks (`built_output.smoke_qc`).** Doctor warns on built pages that have:

- an in-page `#link` with no matching `id` or `name` on the same page;
- no favicon link;
- no `og:title`, `og:description` or `og:image`;
- an `og:image` that is relative or points to a missing file;
- the Tailwind CDN script in a production build;
- references to the `cdn.29next.store` asset host in any attribute or `<style>` block (use `cdn.cachebucket.com`);
- `localhost` or loopback URLs in a production build.

Targets inside `<template>` or named in page scripts are review results, and pages whose scripts could not all be read are unexercised. Remote `og:image` URLs are not fetched by doctor. The Tailwind and loopback checks need a recorded production build: development builds (including local proof) and `doctor --built`, which cannot tell the environment, report them as unexercised. All are warnings, never blockers.

> **Where does the source HTML come from?** See [docs/entry-points.md](./entry-points.md) for the five recognized entry points (template-stock, Figma-driven, AI-generated, hand-authored, mixed) and how each populates `source_html.pages[]` + `design_source`.

## Artifact Locations

By default `campaigns-os start` writes into the target repo:

```text
campaign-runtime.build.json
.campaign-runtime/build-context.json
.campaign-runtime/assembly-report.json
.campaign-runtime/doctor-output.json
.campaign-runtime/theme/theme-report.json
.campaign-runtime/input/campaign-build-brief.normalized.json
.campaign-runtime/input/design-source-package.json
```

Those `.campaign-runtime/` paths are relative to the target repo
(`packet.assembly.target_repo`, resolved against the packet's directory) even
when `--out` keeps the packet somewhere else, and every stage — `doctor`
included — reads and writes them there. When `prepare-build --report-out`
puts the Assembly Report elsewhere, the Build Context records that path
(`report_path`, relative to the target repo) and `doctor`, `next`, `qa run`,
`qa waive` and the QA stage record follow it, so the report `next` reads is the
one QA writes into — provided the context's `packet_path` names that packet;
a context naming another packet binds nothing. `theme waive`, `checkpoint
waive`, `polish capture`,
`findings harvest`, `run-record` and `run status` act on the default location
unless `--report` names another. `run-record` keys its record on a `run_id`
resolved as `--run-id`, else the active run session, else the most recent Run
Record already on disk for this packet's campaign (re-emitted in place), else
a freshly minted id; `--new-run` mints on request and `--list` prints the ids
on disk without writing (see docs/workflow-findings-sidecar.md).

### Several funnels in one project

To bind a saved Map to pages already built at another route, use
`prepare-build --route short --source <target>/src/short --target <target>`
with the usual spec and template flags. Or use `--adopt src/short`: this reads
the route from the folder name and uses that folder as the source. Relative
`--adopt` paths resolve against the target. The folder must be a Page Kit route
folder directly under the target's `src/`, holding HTML page files. A conflicting
`--route` or `--source` is refused. `start` and `build` accept the same flags.
`--adopt` also declares the design source as [built first](design-source-package.md#built-first):
the built pages stand in for source evidence, with no design comparison.
See the [built-first entry point](entry-points.md#built-first).
`--public-route-slug` is an alias of `--route`, with the same recorded binding.
The explicit route must be one normalized slug segment, using letters, digits,
dots, underscores or hyphens and not starting with a dot.

The Map keeps its own slug. The packet's `campaign.public_route_slug` is the
bound built and served route; optional `campaign.map_public_route_slug` records
the Map's own slug only when it differs, as one normalized slug segment (letters,
digits, dots, underscores or hyphens, not starting with a dot). An equal value
is treated as no binding. A difference without that recorded,
spec-matching binding still blocks doctor, sync, derive and record spec. The
binding is checked even when page routes have not changed. Spec page routes and
SDK routing hints may be relative or prefixed by the Map's slug: with Map slug
`long-campaign-name` bound to `short`, both `checkout/` and
`/long-campaign-name/checkout/` project to `/short/checkout/`. The bare Map
prefix projects to the bound root; `long-campaign-name-v2/x/` keeps its distinct
first segment. A declared spec root at the Map prefix becomes `/short/`, while
`route_root: "/"` stays root-served. The Map itself is not rewritten. The
bound route selects `assembly.output_dir`, `_site/<route>/` and records under
`.campaign-runtime/funnels/<route>/`; existing records for that route keep their
layout. No page folder, packet or records are created for the Map's route.
Existing pages at the bound output directory need no scaffold. Binding does
not clear the design-source or later lifecycle gates.

One Page Kit project can hold several funnels, each with its own public route
slug (`campaign.public_route_slug`, the `_site/<route>/` directory). Each funnel
keeps its own packet and its own records, so setting up, building, recording or
running QA for one funnel never changes another funnel's files.

- The first funnel set up without a route binding uses the layout above: the packet
  `campaign-runtime.build.json` and its records directly under
  `.campaign-runtime/`.
- Every later funnel gets a packet named `campaign-runtime-<route>.build.json`
  at the project root and keeps its records under
  `.campaign-runtime/funnels/<route>/`. Its packet records that directory as
  `assembly.runtime_dir`.

The funnel's runtime directory holds its Build Context, Assembly Report, doctor
output, `theme/`, `input/` (normalized brief, Design Source Package, brief
payload), `setup-handoff.json`, the committed QA verdict sidecar
(`qa-verdict.json`) and its Run Records (`run-records/`). The QA verdict sidecar
and Run Records sit under the same relative directory beside the packet, which
is the target root unless `--out` placed the packet elsewhere.

Some things stay shared by the whole project: the run session, the lifecycle,
deviation and findings journals, `fetched-specs/`, `agent-context/`,
`progress/`, the SDK repin record, the Page Kit build summary, the polish
capture images under `.campaign-runtime/polish/` (each file is named by the
hash of its bytes, so one funnel's capture never replaces another's), the
prepare-build target lock and the full QA verdicts under `qa-output/<map id or
route>/`.

`start` and `prepare-build` choose the packet and directory for you:

1. `--out` names the packet when given.
2. Otherwise, a funnel whose route matches `campaign-runtime.build.json`, or a
   project with no default packet yet, uses the default packet. A funnel that
   already has `campaign-runtime-<route>.build.json` keeps it. Any other
   funnel gets `campaign-runtime-<route>.build.json`.
3. A packet that already exists at that path for another route, or whose route
   cannot be read, is not replaced: the run is refused and names that route.
   This holds for `--out` too. Only `--force` replaces it, which is how a
   funnel's route is renamed (below).
4. A packet that already records `assembly.runtime_dir` for this route keeps
   it, and one for this route that records none keeps `.campaign-runtime/`
   while those records are its own. Otherwise a funnel whose
   `.campaign-runtime/funnels/<route>/` exists keeps that directory. The
   project-level `.campaign-runtime/` is used when it holds no Build Context or
   Assembly Report yet, or when those belong to this route (the report's
   `identity.public_route_slug`, else the route of the packet the context
   names). Records that belong to another route, or whose route cannot be
   read, are never replaced: the funnel gets its own directory instead.

The choice is made before the prepare-build target lock is taken and checked
again once it is held. When another funnel was set up while the run waited
(two first funnels started at once in an empty project), the run stops and
names where this funnel now belongs; run it again.

A route used as a directory and file name may contain letters, digits, dots,
underscores and hyphens, and may not start with a dot. A packet whose
`assembly.runtime_dir` is anything other than `.campaign-runtime` or
`.campaign-runtime/funnels/<its own route>` is refused, because following it
could read or write another funnel's records.

Every command that takes `--packet` reads and writes that funnel's records:
`doctor` (including `--ci`, the PR evidence check), `next`, `record`, `theme`,
`checkpoint`, `polish capture`, `qa`, `run-record`, `page-kit sync` and
`spec derive`. Commands that would otherwise pick a packet for you do not
guess when the project holds more than one: `readback <root>` refuses with
exit 2 and names each packet with its route, and `tooling status` reads no
packet pin and says why. Pass `--packet` to name the funnel. In CI, run the
evidence check once per packet. `bundle check --packet
campaign-runtime-<route>.build.json` validates that funnel's packet and the
sidecars under its recorded `assembly.runtime_dir`.

A single-funnel project set up before per-funnel records reads exactly as it
did. Its packet records no `assembly.runtime_dir`, so every command keeps
reading and writing `.campaign-runtime/`, and nothing has to be set up again.
Adding a second funnel to that project leaves the first funnel's packet and
records where they are.

A new route beside an existing default packet could be another funnel or a
rename of that one, and only the operator knows which. `prepare-build` sets it
up as another funnel and prints a `Funnel:` line saying so, with the steps to
make it a rename instead (the JSON result carries `funnelAddedBeside`, the
default packet's path and route).

When intake had no explicit route, its chosen route has no page folder, and the
source is an unclaimed Page Kit route folder of this target, `Funnel:` instead
offers to bind this funnel to the source route. It names the exact re-run
command with `--adopt src/<existing route>` and the packet and records to delete
first. It does not offer to rename the default packet's funnel in this case.
The JSON result carries the same route, command and cleanup paths in
`funnelBindingOffer`. Never delete the shared `.campaign-runtime/` directory;
when intake used project-level records, the offer lists individual files.
`next` and readback show `Map slug "<Map route>" → bound route "<served route>"`
alongside route identity for a bound packet.

To rename the route of a project's first funnel (the one at
`campaign-runtime.build.json`):

1. Set the new route in the CampaignSpec.
2. If setup already ran for the new route, delete what it created:
   `campaign-runtime-<new route>.build.json` and
   `.campaign-runtime/funnels/<new route>/`. Do not delete `.campaign-runtime/`
   itself, which also holds the project's shared records.
3. Run `prepare-build --out campaign-runtime.build.json --force` (or `start`
   with the same flags). The default packet and the records directly under
   `.campaign-runtime/` are rewritten for the new route in place. Like any
   `--force` intake, this clears recorded stage evidence and operator state.

To rename the route of a later funnel, delete its packet
(`campaign-runtime-<old route>.build.json`) and its directory
(`.campaign-runtime/funnels/<old route>/`), then run setup again for the new
route. It is set up as a funnel named for the new route.

The packet's top-level `generated_at` (ISO-8601 UTC, `Z` suffix) is stamped by
`prepare-build` on every new packet. Downstream freshness — campaigns-agent's
readback staleness comparison and its multi-packet selection at the repository
root — reads this field, never file mtime. Packets generated before the field
existed remain schema-valid without it, but they cannot win freshness selection
and never satisfy a fresh-artifact readback on their own; regenerate rather
than hand-adding the field. Note that a committed artifact set always reads
stale to the readback once HEAD moves past it — freshness proof is a
regeneration at HEAD, not a property a commit can preserve.

Commit durable packet/context/report artifacts when they represent a real build handoff. The rest of `.campaign-runtime/` is machine-local and is not for the campaign repository: `run-session.json`, `command-lifecycle.jsonl`, `agent-deviations.jsonl`, `workflow-findings.jsonl`, `run-records/`, `progress/`, `polish-evidence/`, `evidence/`, and `*.log`/`*.tmp` are per-machine, append-only, or carry live URLs and absolute paths, and so are the full QA verdicts `qa run` writes under the target's `qa-output/`. `start`, `prepare-build`, `install-agent-context`, and `run start` write a managed ignore block for that set into the target's `.gitignore` (keyed on its marker line; edit the list beneath it freely). The block also lists `.campaign-runtime/funnels/*/run-records/` for the Run Records of a project's second and later funnels. An existing block gains `qa-output/`, `.campaign-runtime/progress/` and `.campaign-runtime/funnels/*/run-records/` when they are missing, since those hold live URLs, order references and remit records. An existing block also loses `.campaign-runtime/fetched-specs/`, which earlier versions listed. The readback bundle (`build-context.json`, `assembly-report.json`, `doctor-output.json`, `qa-verdict.json`), `fetched-specs/`, `input/`, `theme/`, `agent-context/`, and `setup-handoff.json` are deliberately not ignored, at the top level or under `funnels/<route>/`. The Campaigns API key is a public, browser-side, domain-allowlisted key and may already be present in the local CampaignSpec as `campaign.campaigns_api_key`; do not duplicate it into the packet unless the spec is unavailable. Do not commit raw private API responses, backend secrets, or temporary media exports.

Packet-mode `doctor` is inspection-only by default and preserves retained evidence and active run journals, even when lifecycle capture is configured. Use `--write` to intentionally record fresh evidence; `--no-write` takes precedence. Inspection still reports current blockers and keeps the same exit status.

Add `--ci` for the [standing PR evidence check](campaigns-os-build-flow.md#live-campaign-changes):
`campaigns-os doctor --packet <packet> --ci --no-live-refs`. CI mode assesses the
same build-bound Polish/QA debt as readback, exits 0 for current evidence, 3 for
owed evidence, 4 for unknown debt, and 2 for a missing/unreadable packet. Any owed
stage returns 3; otherwise an unknown stage returns 4. Advisory Polish, owed
for a page-only change, does not count: such a change owes QA on the changed
pages only, which `qa run --packet <packet> --page <page_id>` pays. Other doctor errors remain reported but do not
change the CI exit. It prints Markdown for a PR comment that opens with the
kind of change it found and what that owes, or adds `ci.status`,
`ci.exit_code`, `ci.polish`, `ci.qa` and `ci.changes` under `--json`.
After the existing Markdown remedy, a sentence offers a named person's baseline
sign-off only when `record build` has recorded the current build, that rebuild
owes QA at full scope and every change reason is
`commerce_signature_unavailable` without a page path, with at least one reason.
It accepts the current build as the starting point, tests nothing and needs a
completed QA on record; brief or spec changes and mixed reasons do not qualify.
`--ci` adds no writes or network reads; pass `--no-live-refs` in CI to disable
doctor's existing live campaign read. Without `--ci`, inspection behavior is unchanged.

`campaigns-os doctor --packet <packet> --write` restates its outcome on the Assembly Report's `stages.doctor` (status, command, outputs, blockers, warnings, `checked_at`). A re-run that reaches the same outcome leaves the report's bytes unchanged rather than refreshing the timestamp alone, so a digest taken of the report — a Run Record's `assembly_report` sha256 — keeps verifying across repeated doctor runs; a changed outcome still rewrites the file.

`campaigns-os start` / `campaigns-os prepare-build` writes portable packet, context, report, and generated doctor-output paths. Resolve each path from its reader's base:

| Field | Base | Writer |
|---|---|---|
| Build Packet `spec.local_path`, `design_source_package.path`, `source_html.root`, `build_brief.input_path`, `build_brief.normalized_path`, `assembly.target_repo`, `assembly.commerce_catalog.path` | Build Packet file's directory, including when `--out` places it under `config/` | `start` / `prepare-build`; `record brief` and stage records retain this base for older absolute values |
| Build Packet `source_html.pages[].path`; Build Context `page_map[].source_path` | Source HTML root | `start` / `prepare-build`; later context writes retain it |
| Build Packet and Build Context `source_html.pages[].page_kit.target_path` / `page_map[].page_kit.target_path` | Page Kit output directory | `start` / `prepare-build`; later packet/context writes retain it |
| Build Packet `assembly.output_dir` and `source_html.pages[].page_kit.output_path`; Build Context `page_map[].output_path` and `page_map[].page_kit.output_path` | Target repository root | `start` / `prepare-build`; later packet/context writes retain it |
| Build Context and Assembly Report `design_source_package.path` | Directory of that context or report file (normally `.campaign-runtime/`) | `start` / `prepare-build`; later report writes retain it |
| Normalized Campaign Build Brief `_meta.input_path` | Directory of the normalized brief file | `start` / `prepare-build`; `record brief` and `record spec` retain it |
| Other listed Build Context, Assembly Report, and doctor-output filesystem paths | Target repository root | Intake, `doctor --write`, `next`, and stage writes |

Outside source inputs use ordinary relative paths from the applicable base; keep them at the recorded locations when moving the repository. Manifest paths embedded in decision evidence use relative paths from the target repository root. A stored command such as `next.command` uses a relative packet path and runs from the target repository root. `campaigns-os doctor` continues to accept older absolute-path packets; `--strip-paths` remains available when inspecting an older packet. Machine-local run sessions and journals remain ignored and may use absolute paths.

`start` / `prepare-build` also run the [Brand Theme Bridge](./brand-theme-bridge.md)
in `inspect_only` mode. The optional theme evidence lives in `context.theme`,
`report.theme`, and `.campaign-runtime/theme/theme-report.json`. The Build
Packet itself does not gain required theme fields in v0.

A campaign whose source carries no brand tokens has one more decision to make,
and it is due before QA rather than after it. With nothing to generate, the
theme gate passes (`theme_gate.nothing_generatable`) and no brand layer is
applied, so the commerce pages ship the starter family's own palette — and
browser QA, with the gate unwaived, runs the template-residue checks at blocker
severity, so `qa run` blocks on `template-residue:<page>:style:*` rows for the
starter call-to-action colour. That is deliberate on both sides: a passing gate
means "nothing could be generated", not "this palette was reviewed". Two lanes
clear it, and `campaigns-os next` names them from the build stage onward so the
choice is made before a blocked verdict forces it — for the families this
applies to. Palette residue is a certified-family check: it runs only where the
selected `template_family` has a brand contract listing both the starter colours
and the commerce selectors to inspect them on, so a `custom` or `undecided`
family produces no `template-residue:*:style:*` rows and `next` stays quiet
rather than asking for a waiver it does not need. Either record an explicit
operator waiver (`campaigns-os theme waive --packet <packet> --reason "<why the
starter palette is acceptable>" --waived-by "<named human>"`, optionally
`--expires-at <canonical ISO timestamp>`), which downgrades those rows to `warn`
(status and severity — never `fail`) and keeps the shipped palette visible in
the verdict; or hand-author the brand
layer — write `brand-theme.css`, list it after `next-core.css` in commerce-page
frontmatter styles, rebuild, `record build`, and `record theme`, which records
`report.theme.status: applied` with `load_order: after-next-core` from the
built pages. Nothing waives the gate on the operator's
behalf. See [Brand Theme Bridge](./brand-theme-bridge.md) for both lanes in
full.

`start` / `prepare-build` also accept `--brief <campaign-build-brief.yaml|json>`
and auto-discover `campaign-build-brief.yaml`, `.yml`, or `.json` from the
source root or target repo. When none is present, Campaigns OS creates a guided
draft at `.campaign-runtime/input/campaign-build-brief.normalized.json`.
A brief file is guided unless it sets `"brief_mode": "prepared"` (a campaign
whose Assembly Report already records a prepared brief stays prepared). Save
answers later with `record brief`, which keeps stage evidence unless the brief's
material content changes; a presentation change makes build and Polish owed
again (QA follows the rebuild: owed when the pages change, kept when they do
not), and a `qa_policy` change makes QA alone owed again. See
[Campaign Build Brief](./campaign-build-brief.md) for the schema, the mode
rule and the stage map.

`start` / `prepare-build` also prepares the normalized Design Source Package at
`.campaign-runtime/input/design-source-package.json`. When that path is absent,
the command synthesizes and writes the package; when it exists, the command
validates it against the current campaign/page/source/template inputs and reuses
its exact bytes. It regenerates a stale package it synthesized itself, with a
notice, when only the design source or pages moved, and refuses any other stale
or contradictory package. Its schema version is
`campaign-design-source-package/v0` (schema file:
`schemas/campaign-design-source-package.v0.schema.json`). The Build Packet,
Build Context, and Assembly Report reference that artifact by path, full artifact
hash, and material fingerprint instead of embedding it,
matching the normalized Build Brief handoff pattern. The full hash supports audit
and reproduction; the material fingerprint drives freshness gates. The package
includes a generated top-level `readiness` summary with
`status`, `blocking_reasons`, `gap_count`, `todo_count`, `waiver_count`, and
`generated_at`; detailed gaps, TODOs, and waivers remain authoritative.
See the dedicated [Design Source Package v0 guide](./design-source-package.md)
for the exact reference shape, material projection, emit/reuse/refusal boundary,
and lifecycle ownership contract. This section keeps the Build Packet handoff
context and does not replace that consumer guide.

`readiness.status` uses `pending`, `blocked`, `ready`, `ready_with_gaps`, or
`ready_with_waivers`, not `ready_with_warnings`. The package may include
free-form `notes`, but notes do not affect readiness; any concern that affects
whether Build or Polish can proceed must be typed as a gap, TODO, proposed
exception, or waiver. Source gaps and TODOs require `scope` and `applies_to`;
attach them to Surface Identity when possible. The package reserves a top-level
Surface Identity entry `campaign` with `kind: "campaign"`; use
`applies_to: ["campaign"]` for legitimate campaign-level gaps/TODOs. Surface
Identity IDs should be stable human-semantic strings such as `campaign`,
`landing`, `landing.hero`, `checkout`, `checkout.payment`, or
`upsell.offer-card`, with labels and aliases for source-specific, DOM, or Page
Kit names. v0 requires `campaign` plus page-level Surface Identities for active
or mapped CampaignSpec pages; section and runtime-surface IDs are optional until
Build or Polish needs them. Do not derive the primary Surface Identity solely
from CPK `page_type`, Map Builder custom labels, public routes, or producer page
types. Preserve those as mapped attributes or aliases alongside the Surface
Identity. For page-level IDs, prefer the CampaignSpec page ID when it is stable
and human-readable; otherwise derive from normalized page role plus order
(`landing`, `checkout`, `upsell-1`, `downsell-1`, `receipt`). Always preserve the
CampaignSpec page ID, Map Builder label/custom name, public route, source aliases,
and CPK `page_type` separately. `surface_identity[]` is a structured catalog,
not a simple list of strings. Minimum fields are `id`, `kind`, `label`,
`aliases`, and `mappings`; page-surface `mappings` preserve CampaignSpec page ID,
Map Builder label/custom name, public route, producer page type, and Page Kit
projection. Contribution mappings should reference `surface_identity[].id`
values and carry relationship metadata such as `coverage_role`, `confidence`,
`source_refs`, and `notes`. They should not define competing CampaignSpec route
or Page Kit projection maps. `coverage_role` is a small enum:
`primary_design`, `partial_design`, `brand_tokens`, `asset_source`,
`copy_source`, `template_baseline`, `reference_only`, or `fallback_legacy`;
use `notes` for unusual cases. Mapping `confidence` is also a coarse enum:
`high`, `medium`, `low`, or `unknown`. It describes confidence in the
surface/coverage mapping, not design quality or approval. Low confidence blocks
source readiness only when it affects required page-level `primary_design`
coverage; represent that as a Source TODO unless waived. Low confidence on
brand-token, reference-only, or other non-primary coverage does not by itself
block the v0 readiness evaluator; any gap or note is a separate explicit record.

Screenshot references in the Design Source Package are source-side or
reference-side proof only: canonical URLs, exports, captured source renders, or
explicit records that a render is unavailable. Built-output screenshots for the
current implementation belong in Polish Evidence or later QA evidence, tied to
the current build fingerprint. Polish should compare against Design Source
Package refs and Template Reference refs without mutating either source artifact.
If Polish can capture a missing canonical source render, it should emit a
proposed source-reference update or Source TODO rather than silently updating the
Design Source Package. Source preparation owns any package mutation and must
record it explicitly with attribution.
Material source-reference refreshes create a new Design Source Package
fingerprint. Any Build, Polish, or QA evidence tied to the previous source
fingerprint is stale until refreshed or explicitly waived. v0 determines
materiality through its explicit projection, not a marker in the package.
Top-level `generated_at`, generated readiness/readback, notes, visual
`captured_at` alone, formatting, key order, and normalized record/set order are
non-material; the exact artifact-byte hash still changes when their serialized
bytes change.
Polish Evidence must record both the current build fingerprint and the current
Design Source Package material fingerprint, conventionally as
`source_build_fingerprint` for the assembly/build artifact and
`source_package_material_fingerprint` for the design source context. Freshness
gates consider Polish current only when both match the latest artifacts;
if either changes materially, Polish is stale unless a structured waiver explains
the exception. During the v0 transition, the polish gate enforces
`source_package_material_fingerprint` only when the Assembly Report exposes a
current Design Source Package material fingerprint, such as
`design_source_package.material_fingerprint`. Legacy reports without a current
source package keep the build-fingerprint gate and emit a readiness warning
instead of blocking.

Build must also record the Design Source Package material fingerprint it
consumed on `stages.assembly.source_package_material_fingerprint`; Prepare does
not populate that consumption field. If the current
`design_source_package.material_fingerprint` is missing from Assembly or differs
from the Assembly-recorded value, `campaigns-os next` routes back to Build before
Polish. Polish must review a build made from the current material source context;
it should not repair or certify a build made from stale design inputs.

`stages.assembly.build_fingerprint` is the fingerprint of the built OUTPUT, not
of its inputs: it changes exactly when the bytes under `_site/<public_route_slug>/`
change, so a toolkit or template upgrade that renders different output from
identical source reads as a different build, and identical output on any machine
at any path yields the same value. The algorithm (`sha256-manifest/v1`): list every
file under the built route root, path relative to that root with `/` separators,
sorted by code point; for each file emit one `<path>\n<sha256-hex>\n` pair; the
fingerprint is `sha256:` plus the SHA-256 of that manifest. Nothing is excluded by
default (Page Kit writes only rendered HTML and copied assets into `_site/`, nothing
it timestamps); `.campaign-runtime/page-kit-build-summary.json` lives outside the
root and is not hashed. Build does not type the value: after page-kit build it runs
`campaigns-os record build --packet <packet>`, which stamps doctor's
`derived.build_output_fingerprint.value` onto `stages.assembly.build_fingerprint`
(see "Recording stage completion" below). Doctor recomputes the value on every run
(`built_output.fingerprint`): a match is a ready line, no built output after a
completed build is the warning `built_output.absent` (nothing was compared with
this checkout, so build it before reading the records as current), a missing record is the
warning `built_output.fingerprint_missing` carrying the value to record, and a
recorded value the output no longer matches is `built_output.fingerprint_stale`
(blocking once assembly is complete). The polish gate, QA, and `polish capture`
compare evidence against that recomputed value, so evidence bound to a build whose
output has since changed is `polish.output_drift` even when the recorded string
still matches (`polish.stale` stays the code for evidence stamped against an older
recorded build). `polish capture` refuses by name when the built route root is
missing, unreadable, or drifted; symbolic links are never build output and are
skipped by the walk.

`record build` also keeps the manifest itself on `stages.assembly.build_manifest`,
a sorted list of `{ "path", "sha256" }` entries that hashes to `build_fingerprint`.
When the output drifts, `built_output.fingerprint_stale` and the `polish capture`
refusal name the paths that are extra, missing, or changed against it, at most 20
per list followed by `(+N more)`; doctor's issue `detail.drift` carries the counts
and the same capped lists. An extra path shaped like a macOS or iCloud sync
conflict copy (`<name> 2.<ext>`, `<name> 3.<ext>`, ...) whose unsuffixed original
also exists is marked `[sync conflict copy]` with a hint to remove those copies and
rebuild; a trailing number alone (`chapter 12.html`) is not flagged. A record
made before build kept a manifest, or a manifest that does not hash to the recorded
fingerprint, refuses as before and says the manifest is unavailable; run
`record build` again to record one. Cleaning `_site/` before a build is Page Kit's
job, not this check's.

#### What a rebuild changed

`record build` also keeps two records that let a later check tell a page-only
change from a commerce-affecting one
([what a change owes](campaigns-os-build-flow.md#what-a-change-owes)):

- `stages.assembly.commerce_signature`: `{ "algorithm": "commerce-signature/v1",
  "campaign_config", "pages" }`. `pages` maps each built page's path to a hash
  of its commerce-bearing markup (every `data-next-*` attribute and other
  package, offer, shipping or upsell attribute and `os-checkout-*` attribute,
  every inline event handler, every `next-*` meta tag, every script's `src` or
  inline body, every link target and form action). Copy,
  image references and styling are not in the hash. `campaign_config` is a
  hash of the campaign's own entry in `_data/campaigns.json`, or
  `unavailable:<status>` when that entry cannot be read. The record build
  result does not echo it. The patched HTML parser preserves the repeated
  formatting bindings that v1 recorded across SVG and MathML integration
  point end tags. If that compatibility read would lose or reorder a current commerce
  fact or introduce a different binding, the page's signature is unavailable
  and the change owes the full stages.
- `stages.assembly.build_changes`: one entry per rebuild since the builds Polish
  and QA last reviewed, oldest first, each `{ "from_build_fingerprint",
  "build_fingerprint", "recorded_at", "kind", "changed_pages",
  "unmapped_files", "unmapped_file_count", "reasons" }`. `kind` is `page_only`,
  `commerce_affecting` or `unknown`, and `reasons` names why a change counts as
  commerce (for example `checkout_page`, `commerce_markup_changed`,
  `campaign_config_changed`, `unmapped_file`, `page_added`). An entry whose
  rebuild changed a stylesheet or image the pages link directly also keeps
  `linked_assets` (each `{ "path", "pages" }`, the ids of the pages that link
  it) and `browser_pages` (the built paths of the checkout or upsell pages
  among them); neither makes it commerce. Entries no stage
  needs any more are dropped, and at most 25 are kept; a stage that reviewed an
  older build reads its change as unknown and owes the full stage.

Readback's `evidence_debt.<stage>.change` and `doctor --ci` read these, so the
changed-page list survives `record build`. A record made before these fields
existed has no signature, and its next change reads as commerce-affecting, with
the reason `commerce_signature_unavailable`, whatever the change was. `record
build` keeps a signature from then on, but the QA it would extend is still
anchored before that rebuild. So page-only changes start after one full QA on
1.62.0 or later, or after [a baseline](campaigns-os-build-flow.md#accepting-a-funnel-from-before-1620).

A stale or missing Assembly Source Package Fingerprint is waivable only as an
exceptional Source Freshness Waiver. The waiver must be structured in
`waivers[]`, with `scope: "assembly_source_package_freshness"` or an
`applies_to` reference such as
`stages.assembly.source_package_material_fingerprint`, plus reason, owner or
waived_by, timestamp, and expiry/review condition. The waiver allows the
orchestration loop to proceed to Polish, but Polish still must record current
Polish Evidence, including `source_package_material_fingerprint` when a current
Design Source Package exists. The waiver must remain visible in Campaign
Readiness Readback and downstream QA evidence; it is not a silent pass.
In v0, write accepted Source Freshness Waivers directly into `waivers[]`.
`campaigns-os checkpoint waive` is a staged generic registry and currently
accepts five gates: `page_kit.store_profile`, `page_kit.sdk_version`,
`polish.hidden_eager_media`, `built_output.upsell_selector_scope`, and
`source_html.producer_provenance`, which is waived per page with
`--page <page_id>` (see the [Design Source Package](./design-source-package.md)
hand-written HTML route); an unregistered gate id is refused with that list. `theme waive` applies the same
attribution rule (a named human, no placeholder, an optional future
`--expires-at`) on its own lane. Within Polish, only the broader Source Freshness
waiver retains its existing report path; theme and QA decisions retain their
existing artifact or waiver paths until each is explicitly registered.

In v0, material source fingerprint fields include contribution identity/kind,
provenance, presentation intent, Surface Identity catalog and mappings,
contribution coverage roles, mapping confidence, source refs, source
screenshot/reference refs, Template Reference linkage, Source Gaps, Source
TODOs, accepted waivers, and any source divergence or proposed exception that
has `readiness_affecting: true`. Generated readback prose, formatting/key order,
and administrative notes are non-material when they do not alter readiness,
coverage, provenance, or comparison basis. Capture timestamps alone may be
non-material, but changing the viewport key, URL, dimensions, artifact path, or
visual artifact hash is material.

For renderable contributions that provide page-level `primary_design` coverage,
source readiness requires at least desktop and mobile screenshot refs. Tablet is
optional in v0. If a source is renderable but cannot be captured, record a
Source TODO unless the absence is explicitly accepted as a Source Gap or covered
by an approved Checkpoint Waiver. Template-baseline pages use the selected
Template Reference standard viewport refs rather than source-specific captures.
Use shared viewport keys across source refs, Polish Evidence, and QA evidence:
`mobile`, `desktop`, and optional `tablet` in v0. Exact width, height, device
profile, scale factor, browser, capture time, and URL are capture metadata, not
new viewport names. Avoid stage-specific aliases such as `iphone`, `small`,
`wide`, or `1440`; keep those details in metadata so cross-stage comparisons can
join on the same keys.

Required page-level coverage applies to every active or mapped page in the
current build scope. A page is covered by a non-low-confidence `primary_design`
contribution, an explicit `template_baseline` contribution for template-stock
pages, or an attributed Source Gap / approved Checkpoint Waiver explaining why
no primary design source exists. `template_baseline` must reference the selected
template family/version and Template Reference artifact or contract. If the
Template Reference proof is missing, record a Source TODO, Source Gap, or waiver
according to whether the missing proof represents unfinished preparation, an
accepted source absence, or an approved run exception. Missing page-level
coverage blocks source readiness.

## Adapter And Proof Fields

Fresh packets include `source_html.adapter_contract`. Build Context and
Assembly Report carry the same values as `adapter_decisions`. After building,
record the true scalar decisions with `record build --adapter-decision
<key>=<value>[,<key>=<value>...]` (one flag, comma-separated `key=value`
pairs). For example, set `raw_html_conversion_status=completed` after source
HTML conversion, or `not_required` when there is no source HTML to convert.
A repeated `--adapter-decision` flag keeps only the last list. The command
writes the Assembly Report only. Doctor's adapter gates and leftover-wrapper
check read the effective decisions in report → Build Context → packet order;
doctor still validates each copy's shape separately. Source preparation reads
the packet's `wrapper_policy`, which is selected at intake with
`prepare-build --wrapper-policy` or the source-html manifest's `wrapper_policy`
option. The record flag refuses that key, an unknown key, or a value outside
the allowed values below. `record build` also derives `template_files_copied`
from the template files on disk. Do not edit that field in the Assembly Report.

Required adapter decisions:

| Field | Purpose | `record build` allowed values |
| --- | --- | --- |
| `raw_html_conversion_status` | Whether prepared HTML has been converted into page-kit-ready source. | `pending`, `in_progress`, `completed`, `not_required`, `blocked` |
| `source_asset_strategy` | How images/fonts/CSS/JS are moved and referenced. | `pagekit_campaign_asset_root`, `external_cdn`, `raw_passthrough`, `not_applicable`, `unknown` |
| `commerce_shell_adoption` | Whether checkout/upsell/downsell/receipt use a template-clone-first SDK surface. Record `sdk_surfaces_preserved` when they keep the campaign's own markup with the SDK surfaces in it: on a checkout mapped to a source file, browser QA then reports a missing family wrapper or column as information only. | `not_required`, `template_clone_first_required`, `template_clone_first_verified`, `sdk_surfaces_preserved`, `custom_html_experimental` |
| `route_rewrite_policy` | How page links, CTAs, and SDK routing values were rewritten from CampaignSpec routes. | `campaignspec_routes_via_campaign_link`, `pagekit_public_routes`, `raw_passthrough`, `not_applicable`, `unknown` |
| `template_files_copied` | Whether the selected template family was copied/verified as one atomic page-kit slice. | Derived from files on disk |
| `config_script_strategy` | How campaign config scripts are loaded. | `campaign_asset`, `frontmatter_script`, `inline`, `not_required`, `unknown` |
| `wrapper_policy` | Whether document wrappers are stripped, preserved, or not required. | Intake only: `strip_document_wrappers`, `preserve_document_wrappers`, `not_required`, `unknown` |
| `frontmatter_policy` | How Page Kit YAML frontmatter is created or preserved. | `pagekit_yaml_frontmatter`, `raw_passthrough`, `not_required`, `unknown` |
| `script_style_reference_policy` | How scripts/styles move into frontmatter, campaign assets, inline blocks, or passthrough. | `frontmatter_or_campaign_asset`, `frontmatter`, `campaign_asset`, `inline`, `raw_passthrough`, `not_required`, `unknown` |
| `cta_rewrite_policy` | How CTA destinations are rewritten from CampaignSpec routes. | `campaignspec_routes_via_campaign_link`, `pagekit_public_routes`, `raw_passthrough`, `not_applicable`, `unknown` |
| `layout_choice` | Which Page Kit layout strategy wraps the prepared source. | `campaign_layout`, `page_layout`, `raw_passthrough`, `not_applicable`, `unknown` |

Fresh build context also includes `source.asset_crawl`
(`source-asset-crawl/v0`). `prepare-build` scans the source HTML files and
referenced local CSS, then records each local image/font/CSS/JS asset ref with:

- `raw` and `normalized` source refs;
- `source_path` / `source_exists` resolution under the source root;
- `pagekit_asset_path` for the campaign asset-root ref to use during assembly;
- summarized warnings for raw `/assets/...` refs, missing local files, and
  refs that escape the source root.

Use this inventory before moving assets into Page Kit. It is deliberately a
context/report aid, not part of `source_html.pages[]` page binding.

`template_files_copied` is intentionally group-based rather than prose-only:
`pages`, `_includes`, `_layouts`, `assets/css`, `assets/js`, and
`frontmatter_vocabulary`. `record build` records `verified_existing_slice`
when page files carry `page_type` frontmatter and every dependency group has
files; otherwise it records `partial`. For an `undecided` or `custom`
template family it records `not_applicable`. It writes target-repo-relative proof
paths that doctor checks once assembly is complete. If files are missing,
restore them, then run `record build --packet <campaign-runtime.build.json>`.

Fresh packets also include `qa.proof_policy`, mirrored into
`report.proof_policy`. It records browser QA requirement, typed-card depth,
localhost Development-domain behavior, non-localhost SDK allowlist requirement,
order path depth, and operator approval state. Test cards still need no
permission gate; the explicit field prevents agents from re-litigating proof
depth in chat. Doctor checks the full field set in both packet and report
artifacts when present. `order_path_depth` is seeded `common` and set with
`--order-path-depth <off|common|full>` on `prepare-build`/`start` or later
with `qa policy set --order-path-depth <depth>`, which also refreshes the
report mirror; a packet whose depth disagrees with its report mirror draws the
advisory `qa.proof_policy.order_path_depth_drift` warning naming that command
(see `docs/qa-and-test-orders.md`, "Purchase-proof coverage"). The `qa` block carries no permission booleans:
`qa.test_orders_allowed` and `qa.sandbox_test_card_confirmed`, which no command
read, were removed in supported surface 1.28.0, and doctor warns
(`qa.removed_policy_fields`) on a packet that still carries either.

### Deploy target

`deploy.target` names where the built `_site/` output is served for QA. The
schema enum is `netlify`, `cloudflare-pages`, `vercel`, `shopify-proxy`,
`agency-ci`, `local-serve` and `unknown`; doctor blocks (`deploy.target`) on
any other value. `prepare-build`/`start` take `--deploy-target <target>` and
default to `unknown`; `qa policy set --deploy-target <target>` changes it later.

`local-serve` (added in 1.28.0) is the localhost QA path: nothing is deployed,
the built output is served on localhost by any static server, and
`deploy.preview_url` records that origin. Localhost on any port is a Campaigns
App Development domain (SDK allowed, analytics suppressed), so under
`local-serve` doctor does not raise `campaign.allowed_domains_confirmed`, reads
a recorded localhost URL as the intended state (a `ready` line), accepts a
loopback host (`127.0.0.1`, `[::1]`) with a ready line naming the
`http://localhost:<port>/` fallback, and warns (`deploy.local_serve_url`) when
the recorded URL is neither.
`next` at the deploy stage then hands off a serve-locally prompt and action
instead of a ship-to-host one, and the served URL is recorded with
`campaigns-os record deploy --packet <p> --base-url <url>` (the record command
table below). The directory to serve is `_site/`; for a
root-served campaign (`campaign.route_root: "/"`) the handoff adds that pages
are served at site-root paths while assets keep the `/<public_route_slug>/`
prefix, so `_site/` needs the same rewrite of root-level page routes onto
`/<public_route_slug>/<route>` the production host applies — no single
directory serves both. The QA stage is unchanged and runs against the recorded
URL.

`local-serve` also selects **local proof mode** for the build stage: page-kit
is built in the development environment (`CPK_ENV=development npx
campaign-build --json > .campaign-runtime/page-kit-build-summary.json`) into
`_site/`, and `campaigns-os record build --packet <packet> --build-environment
development` records `stages.assembly.evidence.build_environment:
"development"` on the Assembly Report (a free-form stage field; no schema
change; never hand-edited). The starter templates gate every vendor loader on the environment,
and a production build's protocol-relative loaders (`//host/...`) fail over a
plain-HTTP local serve, voiding polish capture unwaivably; the SDK's `dl_*`
events still fire in development. Before commit, `campaigns-os page-kit parity
--packet <packet>` renders the current source in both environments to temp
directories and proves the served output is the current development render
and that production differs from it only in environment-gated output, with
the same page set, route slugs, Campaign Cart pin and `next-api-key`; the
result is recorded on `stages.assembly.evidence.local_proof.production_parity`
and doctor reports it as `local_proof.production_parity` (with
`local_proof.build_environment` for the build record). The PR preview is the
second check. The toolkit never proposes editing a generated include to make a
local capture pass. Details and the step order:
[qa-and-test-orders.md](./qa-and-test-orders.md#local-proof-mode-deploytarget-local-serve).

Campaign Build Brief `qa_policy` is deliberately scoped as
`documented_expectation` metadata. Use it to preserve business QA intent, but
do not treat it as the enforced gate; doctor/QA enforcement reads the packet
and report proof policy fields above.

## CampaignSpec Retrieval (`--map-id`)

For existing built pages with a saved Map, `campaigns-os doctor --built
<target> --slug <route> --emit-packet <path> --map-id <id>` fetches the Map using
the same proxy, `--proxy-base`, `--cached-spec`, cache path and symlink refusal
as intake below. The emitted minimal packet carries `spec.map_id` and
`spec.local_path` pointing at that cache file. If the Map's slug differs from
the built route, `campaign.map_public_route_slug` records the Map's slug while
`campaign.public_route_slug` stays the built route; equal slugs add no binding.
The packet stays marked `_synthesized`: source HTML and assembly provenance are
still absent. This joins the inspection to the saved Map; it does not record
completed stages. A fetch failure writes no packet or cache. The same managed
`.gitignore` handling keeps `fetched-specs/` committable. Without `--map-id`,
`--emit-packet` writes the existing stub unchanged; without `--emit-packet`,
`--map-id` only labels the inspection and never fetches.

`campaigns-os start` / `campaigns-os prepare-build` accept the CampaignSpec via either of two routes:

| Flag | Source | When to use |
| --- | --- | --- |
| `--spec <path>` | Local JSON file | Agent-authored local specs, saved-Map exports, offline work or CI fixtures |
| `--map-id <id>` | Map Builder proxy (KV-backed) | Saved-Map intake from the current KV revision |

When `--map-id <id>` is set, the CLI fetches `GET <proxy>/api/spec/<id>` (default `<proxy>` is `https://campaign-map.nextcommerce.com`) and caches the response to `<target>/.campaign-runtime/fetched-specs/<id>.json`. The cached file is what downstream stages read, so the packet's `spec.local_path` always resolves to an on-disk artifact regardless of intake mode. When the Map holds routes with a host in front of the path, the cached file holds the rooted routes and that run's Assembly Report `evidence[]` holds the values as fetched (see "Page Kit Target Projection" below). The cache is written only inside a real `fetched-specs/` directory: if `.campaign-runtime/`, `fetched-specs/` or the cache file is a symlink, the command stops with an error before fetching and writes nothing. Each write goes to a new file renamed over the cache file, so a hard link to the old file keeps its bytes.

Saved-Map retrieval behavior (`--map-id`):

- **Re-fetch by default.** Every `start` / `prepare-build` invocation re-fetches from KV and replaces the copy, including any `spec derive` edits in it.
- **Commit the copy.** The packet, the Build Context and the Assembly Report are bound to it, and `spec derive` writes into it, so it is the campaign's spec until the next intake. A checkout without it fails doctor with `spec.local_path`. [Restore it with `spec fetch`](#restoring-a-saved-map-spec-spec-fetch).
- **One writer at a time.** The fetch happens first, but the fetched spec is written to the cache file only once the run holds the per-target prepare-build lock. A second run against the same target, fetching a newer Map revision, waits for the lock before replacing the cache, so the run holding it records the hash of the revision it actually parsed.
- **`--cached-spec`** reuses the cache without a network call. Use for offline iteration or when the proxy is temporarily unreachable. The cached copy is read as it is and never rewritten.
- **`--proxy-base <url>`** overrides the default origin. Use for staging environments or local Worker dev (`wrangler dev`). Spec retrieval carries no credential, so any reachable origin works here — but the same flag also aims the credential-bearing rails (Run Telemetry remit, QA verdict publish, `telemetry list`), and those require `https:` unless the host is loopback (`localhost`, `127.0.0.1`, `[::1]`), which is allowed over plain http with a stderr warning. A plain-http remote proxy is refused before the request. See docs/workflow-findings-sidecar.md (Remit Channel).
- Failure modes (HTTP error, `{ok: false}` response, network timeout) surface as clean CLI errors before any packet is written.

The fetched spec is treated identically to a `--spec`-supplied local file from this point forward — same identity validation, same `prepareBuild` pipeline, same idempotency semantics. Re-running `start --map-id` on the same campaign re-fetches the spec, regenerates the packet, and re-runs doctor. If `design_source` was newly populated since the last run, the doctor's design_source-aware blocker logic surfaces it; if nothing changed, the run is a no-op as far as downstream stages are concerned.

## Source HTML Manifest Auto-Population

When the source HTML root carries a source-html manifest at `<source>/.campaigns-os/source-html-manifest.json` (schema `source-html-manifest/v0`, published at `schemas/source-html-manifest.v0.schema.json`) — or `--design-manifest <path>` names a manifest of that schema anywhere else, for a source root nobody can write to — `campaigns-os prepare-build` reads it and uses its `pages[]` block to populate `packet.source_html.pages[]` directly — bypassing the legacy filesystem-name slug matching. Wherever the manifest lives, its `pages[].path` entries stay relative to `--source`. Each `pages[]` entry carries exactly one of `path` or `skip_reason`: an entry with both is invalid, and an invalid entry makes prepare-build ignore the whole manifest and fall back to filesystem matching. A `pages[]` entry with `skip_reason` and no `path` declares a template-stock page: its assembly decision carries `template_stock: true` and the locked family, and intake demands no design source for it ([Template-stock pages](design-source-package.md#template-stock-pages-the-family-decides)).

The source-html manifest remains a producer/source-HTML adapter input. It is not
renamed into the Design Source Package. In the normalized source workflow,
`prepare-build` uses source-html manifests, filesystem fallback, template-stock
inputs, and other adapters to emit a separate public Design Source Package with
contributions, coverage, gaps/TODOs, Surface Identity, references, and readback.
When source-html data is the available input and the default package path is
missing, current v0 `prepare-build` synthesizes the package. If a package already
exists, it is validated against the current material inputs and reused byte for
byte or refused. The one exception is a stale package an earlier `prepare-build`
synthesized and nobody has changed since: a rerun regenerates it from the
current inputs and says so, needing `--force` only to replace the campaign,
template family or built-first pages it records
([Design Source Package: stale packages](design-source-package.md#prepare-build-emit-validate-or-refuse)). Downstream Build and Polish
consume the package concept rather than branching back to
`packet.source_html` as a second source model. The emitted package lives at
`.campaign-runtime/input/design-source-package.json` by default and is referenced
from packet/context/report by path, full artifact hash, and material fingerprint.

Behavior:

- The manifest is consumed only when it passes the `source-html-manifest/v0`
  validator. Unknown schema versions, missing `page_id`, entries with neither
  (or both) `path` and `skip_reason`, or malformed `source_hash` values log a
  warning and fall back to filesystem matching so out-of-band tools cannot
  silently corrupt the packet. Doctor also validates a present manifest at the
  source root.
- A partial-source build is declarable (#238). A page entry may carry
  `skip_reason` instead of `path` to declare that active page out of source
  scope (a template-derived page has no source HTML by design), and
  CampaignSpec `build_scope.mode: "partial"` declares the same thing as a
  blanket for active pages with no manifest entry and no `design_source`.
  Declared pages are recorded on the packet as `skip_reason` mappings and on
  the assembly report under `stages.prepare_build.declared_out_of_scope`;
  prepare-build reaches `completed_partial` instead of blocking on
  `MISSING_SOURCE_PAGE`, and the declaration regenerates identically on every
  `start`/`prepare-build` run because it derives from the spec and manifest.
  A page that declares `design_source` still blocks without a per-page skip
  entry, and full/undeclared scope keeps the blocking behavior exactly.
- The manifest's `page_id` must match an active CampaignSpec page id. Manifest entries with no matching spec page surface as a `MANIFEST_EXTRA_PAGE` prompt (analogous to the existing `MISSING_SOURCE_PAGE` prompt) so the operator reconciles either the spec or the manifest before build.
- Optional manifest `page_url` values must be unique after Page Kit route normalization. Duplicate values surface as `MANIFEST_DUPLICATE_PAGE_URL`; prepare-build keeps the first value for route fallback matching and asks the operator to deduplicate before build.
- Path values are relative to the source HTML root (`<source>`), not to the `.campaigns-os/` directory that contains the manifest. For example, use `checkout/index.html`, not `../checkout/index.html`.
- An optional top-level `wrapper_policy` key declares the document-wrapper policy for the handed-over source, in the same vocabulary the packet records at `source_html.adapter_contract.wrapper_policy`. prepare-build seeds the adapter contract from it; the `--wrapper-policy` flag overrides it, and with neither the default stays `strip_document_wrappers`. Unlike the keys above, a value outside the vocabulary does not invalidate the manifest — the key is ignored with a warning and the rest of the manifest is used as written. See [docs/source-adapters.md](source-adapters.md#selecting-the-wrapper-policy-at-intake).
- The build context records `source.manifest` with `schema_version`, `generator`, `generated_at`, and `page_count`, and the assembly decision log records evidence citing the manifest file.

When the manifest is absent, prepare-build falls back to filesystem-name slug
matching. If exactly one candidate matches an active page, the mapping is
recorded as before. If multiple HTML files can satisfy the same page, or if all
matching files were already assigned to sibling pages, prepare-build blocks with
`AMBIGUOUS_SOURCE_PAGE`, records `context.source.ambiguous_candidates`, and
drafts `context.source.manifest_draft` so the operator can write
`.campaigns-os/source-html-manifest.json` and choose the intended paths before
build.

### Page Kit Target Projection

`source_html.pages[].path` is source provenance. It names the producer/source-root-relative HTML file that should be consumed; it is not necessarily the file path to write under the Page Kit campaign directory.

Fresh `prepare-build` output also writes `source_html.pages[].page_kit` for mapped pages. This block is the Page Kit target projection:

- `target_path` is the page file relative to `assembly.output_dir` (`checkout.html`, `receipt.html`, etc.).
- `output_path` is the same target file relative to `assembly.target_repo`.
- `public_route` is the rendered campaign-rooted route Page Kit should produce.
- `page_type` is the CPK runtime/analytics vocabulary (`product`, `checkout`, `upsell`, `receipt`), not the richer CampaignSpec or producer page type. CampaignSpec `select` and `checkout_step` pages project as CPK `checkout` because they render the SDK checkout surface ahead of the page that takes payment.
- `frontmatter` names the Page Kit frontmatter fields the build should write or preserve. Beside `page_type`, `permalink`, `next_url` and `decline_url`, multi-step checkout paths follow the starter-template contract. On a `select` or `checkout_step` page on a path to a Checkout, `next_url` is that Checkout's post-payment destination, the meaning `next_url` has on every checkout page, and feeds the page's `next-success-url` meta tag, which the SDK reads for express orders; `next_step` is the page's forward link, rendered as the step form's `data-next-checkout-step` or the select page's checkout link; `step_number`, on a `checkout_step` only, is its position on its path from 1, for the step form's `data-next-step-number`. A landing page keeps `next_url` as its call-to-action target, so an express landing page takes its `next-success-url` from the Checkout's `next_url`. `success_url` is no longer emitted; the schema still accepts it so packets written by 1.56.0 and 1.57.0 validate.
- `permalink_required` is true when Page Kit's filename-derived route would not match `public_route`.

An entry page (`is_entry: true`) declares the campaign root when `page_url` is
empty, `/`, `/<slug>/`, or `<slug>`.
If Page Kit emits its mapped target file, or a materialised template-stock
family page, at that file's route without a root output, doctor recognizes the
built page and warns that the root is unserved. The warning names both routes:
add a redirect from the root to the emitted route or set
`permalink: /<slug>/` on the entry page, the campaign root as Page Kit emits it.
It uses `campaign.route_root`: a root-served campaign names `/` and
`/<file-route>/`; a slug-served campaign names `/<slug>/` and
`/<slug>/<file-route>/`. The built files stay under `_site/<slug>/` in both cases.
`qa resolve --packet campaign-runtime.build.json --base-url <preview-url>` then
prints the locally emitted entry route. An explicit permalink on that entry's
Page Kit source file takes precedence, even if stale output remains at the
file route. Doctor still warns if that permalink serves a non-root route and
the root output is absent. With no permalink, a root `index.html` takes
precedence over the recorded file route; with a non-root permalink, a present
root output suppresses the warning while QA keeps the permalink Entry URL.
Another page's `index.html` cannot stand in for the entry.

The Design Source Package should reference this projection without confusing it
with Surface Identity. Surface Identity is the campaign-facing join key; Page Kit
`page_type`, public routes, output paths, CampaignSpec/Map Builder page IDs,
custom labels, and producer page types stay as mapped attributes or aliases.

`page_map[].output_path` in the Build Context is the same Page Kit target path,
not `source_html.pages[].path` appended under `assembly.output_dir`. Build agents
should read `source_path` for producer provenance and `page_kit.output_path` for
the file to write.

CampaignSpec `page_url` and legacy `url` values are interpreted as Page Kit
routes during projection. That normalization strips `.html`/`index.html`,
removes query/fragment values, converts absolute preview URLs to their path, and
normalizes trailing slashes before deriving target files and frontmatter routes.

A route value with a host in front of its path (an older saved Map stored
`shop.example.com/route/upsell/` where the route is `/route/upsell/`) is
reduced to its rooted path before anything reads a spec that `prepare-build`,
`start` or `build` fetched with `--map-id` in the same run. This covers every
`page_url` and every `next-success-url`, `next-upsell-accept-url` and
`next-upsell-decline-url` meta tag value in `funnels[].pages[]` and
`funnel_pages[]`:

- The host is removed and the path is kept with its query and fragment
  (`shop.example.com/route/x/?v=b#top` becomes `/route/x/?v=b#top`). An
  absolute `http(s)` `page_url` is rooted the same way; an absolute `http(s)`
  routing meta value is a valid SDK target and is kept.
- The fetched copy at `<target>/.campaign-runtime/fetched-specs/<map-id>.json`
  then holds the rooted values, not the bytes as fetched. It is replaced only
  after the Assembly Report recording the changes has been published, so if
  publishing fails the copy is left exactly as fetched. The rooted spec is
  written to a new file in `fetched-specs/` and renamed over the copy, so
  another name for the old file (a hard link) is never changed. A spec with
  no host-prefixed value is written exactly as fetched, as before.
- Each changed value is recorded on that run's Assembly Report `evidence[]` as
  `{ "code": "routing_meta.host_stripped", "page_id", "field", "from", "to" }`;
  `from` is the value exactly as the Map returned it. The raw values are kept
  only there and in the Map itself: a later run with `--cached-spec` reads the
  rooted copy, finds nothing to strip, and records no evidence. One line on
  stderr lists the changes.
- `intake.saved_map_revision.local_spec_material_hash` in the Build Context is
  the material hash of the rooted copy, while `hash` stays the fetched Map
  revision. A progress snapshot's `saved_revision_alignment: "aligned"`
  therefore means the local spec matches that Map revision after host
  stripping, not byte for byte.

A local `--spec` file and a copy reused with `--cached-spec` are never
rewritten. When either holds a value doctor blocks on (below), intake reads it
as it is and prints one line on stderr naming each value and its rooted form:
for a local file, that the file must be edited; for `--cached-spec`, to re-run
without `--cached-spec` so the Map is fetched and normalised.

A value reads as host-prefixed when it is one of:

- an `http://` or `https://` URL, with any host (stripped from a fresh fetch;
  never blocked);
- `//<host>/...`, where `<host>` is one of the bare host forms below;
- `<host>/...`, where `<host>` is `localhost`, a valid IPv4 address (four
  dot-separated numbers, each 0-255), any name with a `:port`
  (`localhost:8080`, `shop.example.com:8443`), or a dotted name whose last
  label is 2-63 letters and is not a page or script extension: `html`, `htm`,
  `shtml`, `php`, `asp`, `aspx`, `jsp` or `cgi` (`shop.example.com`,
  any case).

Everything else stays a route for the existing checks: a rooted `/...` value,
a first segment with no dot (`route/x/`), a dotted segment whose last label is
not all letters (`v1.2/offer/`), a dotted quad with a number over 255
(`300.1.2.3/offer/`), a page or script filename (`checkout.html`,
`index.php/checkout/`, `upsell.aspx/`), `//` followed by something that is not
a host (`//route/x/`), a bare host with no path, and an empty or missing value.

If a bare or `//` host-prefixed value still reaches doctor (a local spec that
holds one, a copy reused with `--cached-spec`, or a spec edited after intake),
doctor blocks with `routing_meta.host_prefixed`, naming each value and its
rooted form. An absolute `http(s)` value never raises it: projection converts
an absolute `page_url` to its path, as above. `page_url` is checked whether or
not the site is built; routing meta values follow the same built-output
deferral as `routing_meta.runtime_root`.

This prevents mixed-source manifests such as `checkout/index.html` from leaking producer folder structure into `src/<slug>/checkout/index.html`. Campaigns OS owns the Adapter from source/manifest/CampaignSpec into Page Kit shape; Page Kit remains the target.

`target_path` intentionally uses the terminal route segment (`checkout/step-1/`
projects to `step-1.html`). If two routes collapse to the same target filename,
prepare-build emits `PAGE_KIT_TARGET_CONFLICT`; change one CampaignSpec route
before build instead of letting an agent choose a destination.

### Per-page `source_hash` (Slice 6 drift detection)

Each `manifest.pages[]` entry MAY carry a `source_hash` field — the sha256 hex digest of the source HTML file's contents at the moment the producer wrote the manifest. When present, prepare-build threads the hash onto the matching `packet.source_html.pages[]` mapping. Doctor reads the packet mapping at validate time, computes the current on-disk sha256 of the same file, and warns (`source_html.pages.source_hash`) when they diverge.

Behavior:

- Optional on the producer side. Producers that don't emit `source_hash` (pre-Slice-6 manifests, template-stock, hand-authored) keep working; doctor's drift check is silent without a hash to compare.
- Warning severity only. A drift never blocks a build. The hash doctor compares is the one intake recorded in the packet, so editing the manifest alone does not clear the warning: update the page's `source_hash` there and re-run `start` or `prepare-build`, adding `--force` only once a stage has recorded evidence, which `--force` clears. A revision made after build belongs in the page-kit source under `src/<route>/`; the source HTML stays the design provenance.
- The warning names the file path and includes both hashes (truncated to 12 chars) so the operator can confirm which file diverged without re-running the producer.

### Reference AI-generated producer

`scripts/reference-ai-producer.mjs` ships in this repo as the smallest possible producer reference. It walks a folder of HTML files (auto-discovery) or accepts explicit `--page page_id=path` mappings, computes sha256 per file, and emits the `source-html-manifest/v0` at the canonical location. Auto-discovery maps `landing.html` to `landing` and nested `checkout/index.html` to `checkout`; duplicate inferred page ids fail fast, so use explicit `--page` mappings for ambiguous layouts.

Usage:

```bash
node scripts/reference-ai-producer.mjs \
  --source <source-root> \
  --campaign-slug <slug> \
  [--generator <name@version>] \
  [--page landing=presell-a.html --page checkout=checkout/step.html]
```

Real AI agents (Claude, Codex, etc.) that produce campaign source HTML should adopt this manifest shape so doctor's design_source-aware error messages and Slice 6 drift detection work uniformly across producers. The script generates only the manifest; it does not write any HTML.

## Authoring-Time Hints (Template Family + Upsell Pattern)

The CampaignSpec carries two optional **hints** the build agent uses
as defaults. Both are hints, not contracts: CLI / operator overrides
always win.

**Campaign-level:** `campaign.preferred_template_family` declares
which starter family the campaign was authored against (one of
`apollo`, `apollo-mv-single-step`, `olympus`, `limos`, `demeter`,
`olympus-mv-single-step`, `olympus-mv-two-step`, `shop-single-step`,
`shop-three-step`). The
consumer (`preferredTemplateFamily()` in `src/cli.mjs`) reads this
at three spec locations and uses it as the default template family
when no `--template-family` CLI flag is given.

Resolution order:

1. `--template-family <family>` CLI flag (sets `template_lock.locked: true`).
2. `spec.spec_identity.preferred_template_family`.
3. `spec.campaign.preferred_template_family` (the canonical authoring location).
4. `spec.preferred_template_family` (legacy fallback).
5. `"undecided"`.

When the flag and the hint disagree, the flag wins and `prepare-build` says
so rather than resolving in silence: it prints one stderr line naming the
winning flag value, the overridden `preferred_template_family` value, and
which channel each came from, and records the same thing on the assembly
report as a `prepare_build` warning with code
`TEMPLATE_FAMILY_HINT_OVERRIDDEN`. An operator reading the report
therefore sees that the packet's family was an override rather than agreement
with the spec. A flag that merely repeats the hint is agreement, not an
override, and stays quiet. To build on the spec hint instead, re-run without
`--template-family`; to remove the disagreement, update the spec so the two
match.

When the hint wins, `template_lock.locked` stays `false` — the family is set as the default but not locked, so a downstream stage (or a follow-up operator pass) can override without contradiction. `template_decision_notes` records the hint source. `template.candidates` in the build context lists the hint with `source: "CampaignSpec preferred_template_family"` for provenance.

**Per-page:** `Page.upsell_template_pattern` declares the UI variant
for an upsell page (one of `mv`, `bundle_tier_pills`,
`bundle_tier_cards`, `single`). Flows from the spec page onto
`packet.source_html.pages[].upsell_template_pattern` so the build
stage can pick the right partial without re-parsing the spec.

The field is per-page; only upsell pages should carry it. Upstream
spec validation warns when it's set on non-upsell pages, but the
consumer surfaces it verbatim and lets the build stage decide what
to do with it.

## Commerce Catalog (`assembly.commerce_catalog`)

`assembly.commerce_catalog` names the commerce-surface catalog the build and
doctor read for the locked template family (`required`, `family`, `version`,
`path`).

- `path: null` means the toolkit's own catalog
  (`contracts/commerce-surface-catalog.json` of the `campaigns-os` that is
  running). This is what `prepare-build` records by default. The catalog
  travels with the toolkit, not with the campaign, so the packet does not
  record where one machine's checkout or package install kept it, and the
  same packet resolves on any machine and under `npx --no-install campaigns-os`.
- A string `path` is an operator-supplied `--commerce-catalog <path>`,
  recorded relative to the packet (keep it inside the campaign repo). Doctor
  resolves it against the packet's directory and blocks on
  `assembly.commerce_catalog.path` when it does not exist.
- Packets prepared before `null` was recorded carry the toolkit catalog as a
  packet-relative path that climbs into the checkout that ran `prepare-build`
  (`../../../campaigns-os/contracts/commerce-surface-catalog.json`). When such a
  path does not exist but its file name is `commerce-surface-catalog.json`,
  doctor and QA resolve it to the running toolkit's catalog and doctor prints
  a `ready` line saying the packet still carries a machine-local path. That
  is never a blocker; re-running `prepare-build` records `null`.

## Orchestration Loop (`campaigns-os next`)

`campaigns-os next` (no stage argument) is the agentic orchestration primitive. It reads the current packet, doctor, and assembly report state from disk and tells you which stage should run next. Each call re-reads state, so the loop is idempotent and recoverable across sessions / machines.

Treat the loop as a sequence of Readiness Checkpoints, not as a required one-shot
campaign build. A one-shot run is the best case where inputs are already complete
and every checkpoint can advance in one session; the normal path may take several
turns or sessions as source gaps, source TODOs, waivers, polish findings, deploy
state, and QA blockers are discovered and resolved.

For source preparation, the Design Source Package should carry a generated
readback summary that names included sources, coverage, gaps/TODOs, mappings,
reference availability, and readiness. The readback helps humans and agents pick
up the work later; structured package fields remain authoritative. Later stages
should write their own stage readbacks or evidence summaries rather than
rewriting the Design Source Readback. Those stage readbacks should be surfaced
through a consolidated or just-in-time Campaign Readiness Readback so the
operator is not expected to discover a patchwork of separate artifacts. Generate
that readiness readback from the latest artifacts as the primary behavior; Run
Records may snapshot it for audit. `campaigns-os next` should show the concise
current-stage readback, while run or campaign status should show the fuller
campaign-level readback. The readback should include readable prose plus stable
buckets: `current_checkpoint`, `readiness_status`, `handled`, `blocked_by`,
`known_gaps`, `proposed_exceptions`, `waivers`, `evidence_refs`, and
`next_actions`. `evidence_refs` should point to source package sections,
screenshots, Polish Evidence, Assembly Report stages, deploy URLs, QA verdicts,
or other owning artifacts; the readback summarizes evidence but does not embed
the detailed proof. UI surfaces may render screenshot thumbnails from refs, but
CLI/readback data should keep screenshots as references with a short statement of
what each proves.

Checkpoint status should stay boring and shared: `pending`, `blocked`, `ready`,
`ready_with_gaps`, `ready_with_waivers`, `completed`,
`completed_with_warnings`, or `skipped`. Put stage-specific detail in evidence,
gaps, TODOs, waivers, findings, and next actions. `ready_with_waivers` requires
structured waiver evidence: owner, reason, scope, applies-to references, created
time, and either an expiry or review condition. Stages such as polish may draft
or recommend waivers with evidence, but an operator/run decision approves them.
Polish must classify every unresolved issue as `repair_needed`, `source_gap`,
`source_divergence`, `waiver_recommended`, or `out_of_scope` so the next
checkpoint knows whether to fix, carry, approve, or route it. Unresolved
`repair_needed` issues block deploy and QA unless repaired, reclassified, or
covered by an approved waiver. A `source_divergence` raised by polish is
proposed until confirmed by an operator/run decision or the relevant Build or
Design Source owner. A `source_gap` raised by polish is proposed too, unless it
traces to an accepted Source Gap in the Design Source Package.

The motion:

```text
agent calls `next` → gets { stage, prompt, picked_reason } → does the work →
records it (`campaigns-os record setup|build|polish`; deploy and QA record their
own stages) → calls `next` again → repeat until stage="done"
```

### Restoring a saved-Map spec (`spec fetch`)

Before 1.64.0 the fetched copy was ignored by Git, so a fresh clone of those repositories doesn't have it. On that checkout, run:

```bash
campaigns-os spec fetch --packet campaign-runtime.build.json [--proxy-base <url>] [--json]
```

It fetches the Map named by the packet, writes the copy to `spec.local_path`, and takes `fetched-specs/` out of an older managed `.gitignore` block. Commit the file so the next checkout has it. A copy already on disk is never replaced and nothing is sent. The packet and the records are not written.

The result's `bound` compares the copy with the spec the records were made against:

| `bound` | Meaning |
|---|---|
| `matches` | The records still apply. |
| `differs` | The Map changed since they were made, or the earlier copy held `spec derive` edits the Map doesn't have. Doctor shows build, Polish and QA owed until `record spec` binds it (warning `spec.fetch.differs_from_records`). |
| `unknown` | The report records no spec material to compare with. |

The command exits 2 for a packet that names no saved Map, for one whose `spec.local_path` is not the Map's copy, when the Map returns a spec for another campaign (`spec.fetch.identity_mismatch`), and when the fetch fails.

### Refreshing after a CampaignSpec change

When the CampaignSpec's material content changes, every build, Polish and QA record made against the earlier content stops counting as current, in local-spec, saved-Map and gateway packets alike. For a saved Map or gateway packet, Campaigns OS compares the copy intake fetched; it does not check whether that copy is the latest remote revision, and reports the remote as unconfirmed. Doctor warns `spec.material_stale`, and `next`, progress, readback, the Assembly Report's own status and the QA gate show the stages that are owed again; `next` routes to the first one. Run `campaigns-os record spec --packet <packet>` to bind the new content: it updates the build context and report identity, re-reads the brief file last saved (by intake or `record brief`), keeps waivers, warning accepts, the applied theme and deploy settings, and moves each superseded stage record into that stage's `history`, which is never used as current proof. `spec derive` no longer rebinds identity; run `record spec` after it. A move of page routes binds with `record spec`, and so does a page added or removed after handoff (see [Binding a page change](#binding-a-page-change)); a change to the order of active pages, or a page added or removed before handoff, still needs intake. Re-recording an unchanged build after a spec change keeps the build owed, because the change has not reached the pages, unless the operator records a reason with `--deviation-reason`; this holds even when `record spec` was not run, and that `record build` also marks Polish and QA owed again. Polish stays owed until a new `polish capture`, with one exception: when `record build --deviation-reason` records the very output a completed Polish reviewed (same build fingerprint and source package) and only the CampaignSpec changed, not the brief's presentation, that `record build` restores the Polish record the change moved to history, stamped with the current inputs. It is the same review of the same pages. QA must produce a new verdict against the current content. Polish measurements of byte-identical output keep their values, but the Polish stage is owed again. These checks are tamper evidence, not proof: a hand-written record that copies the current values, or a packet pointed at an older copy of the spec, is not detected.

The CampaignSpec's material content is the whole spec except `spec_identity`,
`slug`, `map_id` and `saved_at`; a page `label` edit is material. A spec
change affects the stages as follows:

| Stage | After a spec material change |
|---|---|
| `prepare_build` | unchanged (`record spec` refuses a page reorder, and a page added or removed before handoff, which need intake) |
| `doctor` | recomputed on every read |
| `setup` | kept |
| `assembly` | owed: `required`, `required_by: "spec"`, `required_for: ["polish", "qa"]` |
| `polish` | owed: `required`, `required_by: "spec"`, `required_for: ["qa"]` |
| `deploy` | kept, unless a page change alters the set of built pages: then owed (`required`, `required_by: "spec"`, `required_for: ["qa"]`, the probe kept in its history) |
| `qa` | owed: `required`, `required_by: "spec"`, `required_for: []` |

`record spec` refuses, writing nothing, in this order: `spec_unreadable` (the
spec does not parse), `spec_identity_changed` (its map id or local spec id
names another campaign than the packet or the report), `page_scope_changed`
(the active pages are in another order, or a page was added or removed before
handoff), the page-change refusals below, then, for the brief file last saved (by intake or `record brief`), `brief_too_large`,
`brief_source_is_package_artifact` and `brief_file_missing` (the recorded
path is missing or is not a readable regular file: a directory, a pipe or
socket, a symlink to nothing, or a file without read permission). When it must
re-derive the brief, it also refuses `brief_inputs_unavailable` (the Build
Context lacks an intake product re-deriving the brief needs). It reads
`unchanged` and writes nothing when the bound material equals the spec and no
stage's spec or brief stamp differs from the current content; a stage that
does not record which content it was made against is named in a
`binding_unknown` notice instead. Otherwise it refreshes, re-deriving the
normalized brief from the brief file last saved, so an edit made to the
normalized brief itself is replaced by what its source gives. A stage whose spec
stamp already equals the new content (a build recorded after the edit) is not
demoted. `record spec` writes the Build Packet only when it binds a page
change. `--dry-run` runs every check and writes nothing; its `would_write`
lists every file the bind would write.

#### Binding a page change

`record spec` compares the spec's active pages with the Build Context's
`spec.active_pages` in two parts: page identity (the ids, and the order of the
pages both lists keep) and routes. It binds:

- **A move of routes alone**, whenever it happens (#531). This is what a
  `spec derive` route change needs.
- **A page added or removed** on a handed-off campaign (deploy or QA
  completed, now or in the stage's history; #721). This is what `spec derive`
  writes when the page tree gains or loses a page after handoff.

Binding re-projects every page's page-kit target (a page's `next_url` and
`decline_url` read the routes of the pages it links to) and writes, in
publication order with the report last: the Design Source Package, when a kept
page's Surface Identity changes (route, page-kit target or label); the Build
Packet's `source_html.pages[]` (an added page as
`{ page_id, page_type, origin: "repo", page_kit }`, a removed page's entry
dropped) and its `design_source_package` reference; the normalized brief when
it is re-derived; the Build Context's `spec.active_pages`, `page_map` and
`design_source_package` reference; and the Assembly Report, whose
`design_source_package` reference moves with the other two. The package is
rewritten at its own path, with a pending provenance record beside it until
the report records its new sha256. A run that stops part way leaves a
package the next `record spec` or `prepare-build` still knows as its own, and
the next `record spec` finishes the job: when that provenance vouches for the
package on disk and any of the packet's, the Build Context's or the report's
references names other bytes, it moves them (result field
`design_source_references_repaired`), and the build, Polish and QA are owed
again, since what the stopped run changed cannot be told from what is left. An
added page's own page file is its source, so doctor counts it as mapped, and
as built once the file exists (`source_html.pages.repo_page_missing` when it
does not), and the brief is not asked to name its design authority.

The stages: build, Polish and QA are owed again as for any spec change. A
deploy is bound to the build fingerprint it probed, so the next `record
build` makes it owed when the rebuilt site differs. A deploy recorded before
that stamp existed carries no fingerprint; `record spec` makes it owed when
the set of built page routes changes. A move that changes nothing the
build wrote (every page projects to the same target and links, the routing
hints are unchanged, the Design Source Package is unchanged, and nothing but
`page_url` differs from the material the Build Context recorded in
`spec.route_masked_material_hash` at the last bind) demotes nothing: the
build, Polish and QA records made against the bound spec are restamped with
the new content. A respelling such as `upsell/` to `/<slug>/upsell/` is that
case. A Build Context written before this field existed has no recorded value,
so its first move is treated as a full change.

Refused, writing nothing:

| Code | When |
|---|---|
| `route_root_changed` | the spec names another route slug, or declares a `route_root` other than the one the packet serves at; the recorded preview and deploy are rooted there, so that needs intake |
| `routing_hint_stale` | a page's `sdk_hints.meta_tags` routing hint names a route its page no longer has; edit the hint in the spec first (`spec derive` rewrites the ones on an edge it re-points after handoff) |
| `page_kit_target_conflict` | two pages project to one page-kit target file |
| `design_source_package_unreadable` | the package the packet names cannot be read |
| `design_source_package_operator_supplied` | the new pages would change the package, and the report does not record it as one prepare-build synthesized (`origin` `adopted`, or no `origin` in a report older than that field), so `record spec` does not rewrite it |
| `design_source_package_edited` | the new pages would change the package, and it no longer hashes to the sha256 the packet records (or to one its pending provenance record names) |
| `design_source_package_unbindable` | the package with the new page surfaces does not validate |

### Recording stage completion

Setup, build and polish completion is recorded with one command each, never by
hand-editing `.campaign-runtime/` JSON:

| Command | Writes | Refused (nothing written) when |
|---|---|---|
| `campaigns-os record setup --packet <p>` | Build Context `scaffold.required=false` (`handoff_skill` next-campaigns-build) and `stages.setup` completed | the campaign output directory (`assembly.output_dir`) does not exist, or there is no Build Context or Assembly Report |
| `campaigns-os record build --packet <p> [--build-environment <development\|production>] [--adapter-decision <key>=<value>[,<key>=<value>...]]` | `stages.assembly` completed with `build_fingerprint` = doctor's `derived.build_output_fingerprint.value`, `source_package_material_fingerprint` = the report's Design Source Package material fingerprint when present, `evidence.build_environment` = the `--build-environment` value when given (kept from the last record otherwise), and the specified scalar `report.adapter_decisions`; all recordable decisions go in one comma-separated flag (a repeated flag keeps only the last list); `wrapper_policy` stays an intake choice. `stages.polish` resets to `required` (`required_by` build, `required_for` qa, `owed_since_build_fingerprint` the build Polish last reviewed) unless its evidence is bound to this exact output, the change since the build a terminal Polish reviewed is page-only (the evidence debt reads it advisory and doctor's Polish gate carries it, with no brief or spec change since, and the record is kept as it was), every mapped page is template stock (Polish is recorded `skipped` for this build with `reason_code` `template_stock`, as `polish capture` records it), or the packet is on the local preview with no theme waiver (Polish is advisory there: it is recorded `skipped` for this build with a `skip_reason` saying so, so `next`, `readback` and `doctor --ci` read nothing owed, `polish capture` and `record polish` stay open and are not logged as deviations, and QA reports the evidence missing, not passed); `stages.assembly.commerce_signature` and `stages.assembly.build_changes` record what the rebuild changed (see "What a rebuild changed" below); a completed `stages.deploy` whose `source_build_fingerprint` names other output resets to `required` the same way, without the old probe's `outputs` and `evidence`, and its prior record is kept in `stages.deploy.history` (a deploy with no `source_build_fingerprint`, recorded before deploy stamped it, is kept) | doctor cannot compute the fingerprint (no `_site/<public_route_slug>/`), setup is still required, `stages.setup` is not terminal, or an adapter decision key/value is invalid |
| `campaigns-os record polish --packet <p> --evidence <file>` | `stages.polish` from the file (`docs/polish-evidence.md` §7: completed, blocked or skipped), bound to doctor's current fingerprint; `report.theme.repair_loop_defect` when the file sets it | build is not recorded for the current output, the file has a shape error (named by field), or, for a completed status, the polish gate doctor evaluates would not pass on the result |
| `campaigns-os record theme --packet <p>` | `report.theme`: status `applied`, `load_order` `after-next-core`, `css_path`, `commerce_pages` and per-page evidence read from each built commerce page's stylesheet links; any earlier theme waiver is cleared | build is not recorded for the current output, the campaign ships no commerce pages, a built commerce page that loads `next-core.css` does not load `brand-theme.css` (or `checkout-brand.css`) after it or links one missing from the built output, or no built commerce page loads `next-core.css` |
| `campaigns-os record deploy --packet <p> --base-url <url>` | the packet's `deploy.preview_url` and `stages.deploy` completed with the URL in `outputs`, one evidence line per built page that answered (each page is requested under the URL first) and, on a hosted target, one per script or stylesheet served as built, and `source_build_fingerprint` = the recorded `stages.assembly.build_fingerprint` it probed, so a later `record build` of different output makes deploy owed again and `next` routes back to `record deploy` before QA; a byte-identical rebuild keeps it current | the URL does not name the campaign's route root; on a `local-serve` packet, the URL is not a loopback origin or a built page does not answer 2xx; on any other deploy target, the URL is not https (plain http only on a loopback host), a built page does not answer 200, or a script or stylesheet the built pages load from that origin is missing or served with other bytes (sha256) than the built output (each one named; HTML is not compared, since hosts inject markup); the built output changed since build was recorded, or doctor's theme or Polish gate is blocked (including skipped, blocked or still-owed Polish that doctor does not carry forward) |

Each command also refuses a stage `next` has not reached: while doctor's
prepare-build gate is set (`next` answers prepare-build) or while an earlier
stage in the order below is not terminal. The exception is the one `next`
makes: on the local preview with no theme waiver, Polish is advisory. `record
build` records it `skipped` with its `skip_reason`, so it does not hold `record
deploy` back, as it does not hold `next`, and QA reports the evidence missing. When every mapped page is template stock
(`skip_reason`), Polish is not applicable on any target: `polish capture` and
`record polish` record `skipped` with evidence `result: "excluded"`,
`reason_code: "template_stock"` and the reason that there is no design route to
compare. No capture or waiver is needed; `next` and `record deploy` move on,
and QA does not warn about missing Polish evidence. Run
`campaigns-os next --packet <p>` for the next stage. A mapped design page keeps
the existing Polish requirements.

In an active run session, a successful `record` supersedes the
recommendation `next` stored before it: deviation telemetry compares no
command with that recommendation until `next` runs again. It finds the
record's entry, newer than the recommendation, in the lifecycle journal: the
session's own, and the one `--lifecycle-journal` or
`CAMPAIGNS_OS_LIFECYCLE_LOG` selects. A `qa run` right after `record deploy`
printed `Next stage: qa` is not logged as a deviation; one while `next`'s
current recommendation is still deploy is. The journal does not store the
subcommand, so `record brief` and `record spec` count too, even when they save
nothing new; that only pauses the comparison until `next` runs. A dry run
supersedes nothing.

Each command reads the same packet, Build Context and Assembly Report `next`
reads (`--context` / `--report` override them the same way), validates what it
would write against `schemas/campaign-runtime-build-context.v0.schema.json` and
`schemas/campaign-runtime-assembly-report.v0.schema.json` plus doctor's report
checks, and then writes under the target lock, stamping any retained doctor
output stale. The packet is read once first, only to name the target lock, and
re-read and re-checked under it: which report the Build Context binds, the
report itself, the Build Context and doctor's reading (the fingerprint and the
binding) are all read inside the same target lock as the write, and the
fingerprint is computed once more just before the write; output
that changed in between is refused, never recorded with the old value. Every
command refuses a report that is not bound to the packet: whenever doctor's
prepare-build binding gate fails (`next.prepare_build.context_missing`,
`context_packet_mismatch`, `context_dsp_mismatch`, `context_report_missing`,
`report_packet_mismatch`, `report_context_mismatch`, `report_campaign_mismatch`
or `report_dsp_mismatch`, the refusals `next` answers with prepare-build), and
whenever the report's campaign identity does not match the packet, including
for packets with no Design Source Package. Every command also adds
`recorded_by`, and `completed_at` unless it records a blocked Polish, to the
stage it records. `--dry-run` runs every check, takes no lock and writes nothing. A failed
check exits non-zero with the problems listed, one per line; a value outside a
schema enum (for example an `adapter_decisions` policy) is listed with the
values the schema allows and the value it got. Re-run `record
build` after every page-kit build; a rebuild that changes the output needs
`polish capture` and `record polish` again. After deploy is recorded for the
rebuilt output, `next` asks for QA again if the last QA record names the
previous build fingerprint, even while its stage status still says completed.

Stage order: `setup → build → polish → deploy → qa`. The picker walks this list and returns the first stage whose recorded status isn't terminal (`completed`, `completed_with_warnings`, `skipped`). During Polish, when a design route exists, install the package-owned browser first, then run `campaigns-os polish capture` against the served current build before recording a terminal `stages.polish.status` or proceeding to deploy/QA; the producer attaches package-owned `visual_review.page_load` evidence and never marks the stage complete itself. Template-stock campaigns with no design route have no capture to run and follow the preview policy above.

| Stage | Report key | Owner |
|---|---|---|
| setup | `stages.setup` | scaffold the page-kit campaign repo |
| build | `stages.assembly` | assemble the campaign (next-campaigns-build) |
| polish | `stages.polish` | source-design fidelity pass (next-campaigns-polish) |
| deploy | `stages.deploy` | ship `_site/` to Netlify / CF Pages / Vercel / etc. (out-of-band), or serve it locally under `deploy.target: local-serve` |
| qa | `stages.qa` | spec-aware QA (next-campaigns-qa) |

The CLI stage name is `build` but the report keys the same stage as `assembly` — the picker handles the translation. Both names refer to the same lifecycle step.

The Assembly Report's top-level `status`, `next` and `blockers` are derived from its `stages` on every write of the report (prepare-build's first write and every stage record after it), never carried forward from an earlier write. `status` is `blocked` while any recorded stage is blocked, `completed` only once every recorded stage (`prepare_build` and `doctor` included) is terminal, and `prepared` otherwise. `next.stage` is the first non-terminal stage in the order above, in the `next <stage>` vocabulary (`setup`, `build`, `polish`, `deploy`, `qa`, then `done`; a blocked prepare-build or doctor names `prepare-build` / `doctor-blocked`; a doctor that never recorded an outcome does not hold the ladder but is named `doctor` once the ladder is exhausted, so a `prepare-build --no-doctor` report never reads `completed`), `next.owner` is the skill that owns it, and `next.blocked` is present and true when that stage is the one holding the ladder. `blockers` is the union of the `blockers[]` of the stages currently blocked, so a blocker cleared by a re-run leaves the top level with its stage. The report's `next` is the ledger's own position; `campaigns-os next` additionally folds in live gates (doctor findings, purchase-proof coverage, the polish gate) and remains the authority for what runs next.

Result shape (with `--json`):

```jsonc
{
  "ok": true,
  "status": "ready",
  "stage": "build",
  "picked_reason": "Stage \"assembly\" has status \"pending\"; run \"build\" next.",
  "prompt": "Use next-campaigns-build for this Campaigns OS handoff. ...",
  "errors": [],
  "warnings": [],
  "ready": [],
  "stage_blocked": false  // present only when the recorded status is "blocked"
}
```

Terminal states:

- **`stage: "doctor-blocked"`** — doctor returned errors. Resolve the blockers and re-run `campaigns-os doctor` to confirm before calling `next` again.
- **`stage: "done"`** — every stage is terminal and no per-currency QA run is owed. Pipeline is complete. (While the CampaignSpec lists a currency this build has no test order in, `next` reports `stage: "qa"` with one `qa_run_currency` action per owed currency instead.) To repeat build work, do the work and use `record build`; it makes downstream stages owed as needed. Use `record setup` or `record polish` after repeating those stages. `record deploy` records the served deploy, a loopback URL for a local-serve target or an https URL for a hosted one. Use `qa run` for QA. Then call `next` again.
- **`stage_blocked: true`** — the picker returned a stage whose recorded status is `blocked`. Don't run the prompt as-is; clear the blocker first.

The legacy form `campaigns-os next <stage>` (e.g. `next build`) still works and is the way to force a specific stage when you want to override the picker.

## Design Source-Aware Coverage Error

CampaignSpec pages may carry an optional `design_source` block on `Page` — a pointer to the design artifact (Figma file + per-breakpoint selection URLs) that supplies prepared HTML for that page. When doctor detects an active spec page with no source mapping, the `source_html.pages.coverage` error now carries a hint that points the operator at the design source:

- `design_source.type === "figma"` with `file_url`: doctor calls out the Figma file and says the Figma provenance gate (`source_html.producer_provenance`) needs the figma-sections-export handoff manifest (`npm run handoff -- <slug>`); a hand-written manifest cannot pass that gate.
- `design_source` set without `file_url`: doctor flags the missing `file_url` so the spec can be corrected.
- `design_source` unset, `ai-generated`, or another producer type: the message names the manifest path (`<source-root>/.campaigns-os/source-html-manifest.json`), the schema, and a minimal page entry to write by hand (no exporter is needed), plus `"wrapper_policy": "preserve_document_wrappers"` for standalone documents kept whole. When any active page's `design_source` is Figma, it instead says the manifest must pass the Figma provenance gate.

The error code (`source_html.pages.coverage`) is unchanged so existing doctor consumers do not need to be updated; only the human-readable `message` and an optional `detail.design_source` payload are added.
