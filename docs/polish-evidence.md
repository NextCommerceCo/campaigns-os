# Polish evidence schema (`stages.polish.evidence`)

This is the authoritative, docs-side description of what the polish gate
(`evaluatePolishGate` in `src/polish-gate.mjs`) accepts **today**. The gate is
evaluated by `campaigns-os next polish|deploy|qa`, by `qa run`, and by doctor;
a blocked gate surfaces as a `polish.*` error and stops QA handoff. Everything
below documents existing behavior — if this document and the code disagree, the
code wins and this file has drifted (a test in `src/polish-gate.test.mjs`
pins the required-field list and blocker codes to this file).

Three layers must all be satisfied:

1. **The stage record** — `stages.polish` on the Assembly Report
   (`.campaign-runtime/assembly-report.json`) with the freshness/identity
   fields below.
2. **The evidence block** — `stages.polish.evidence` (legacy fallback:
   `report.polish.evidence`) with the seven required categories, three of which
   also get semantic content checks.
3. **Package-owned page-load evidence** —
   `stages.polish.evidence.visual_review.page_load`, produced only by
   `campaigns-os polish capture` from the current packet, report, served build,
   mapped routes, and fixed desktop/mobile viewports.

Record all three with `campaigns-os record polish` (§7) rather than editing
the report by hand: it stamps the stage-record fields from doctor's current
state, keeps the captured `page_load`, and writes nothing unless this gate would
pass on the result.

## 1. Stage-record requirements

The gate only applies once assembly is complete
(`stages.assembly.status` starts with `completed`); before that it returns
`polish.not_applicable`.

| Field | Accepted locations | Requirement |
|---|---|---|
| `status` | `stages.polish.status` | Must start with `completed`. `blocked` → `polish.blocked`; anything else → `polish.evidence_missing`. |
| `performed_by` | `stages.polish.performed_by`, `stages.polish.command_identity`, `evidence.performed_by` | Must be exactly `next-campaigns-polish`. Anything else (including missing) → `polish.self_certified`. |
| `commands` | `stages.polish.commands` and/or `evidence.commands` | Must NOT mention a build command anywhere — a polish record that ran build is self-certification → `polish.self_certified`. The matcher is exactly the strings `next-campaigns-build` and `campaigns-os next build` (case-insensitive); other build tooling (e.g. page-kit's `campaign-build`) is not matched. |
| `source_build_fingerprint` | `stages.polish.source_build_fingerprint` or `evidence.source_build_fingerprint` | Required, and must equal the current build fingerprint (`stages.assembly.build_fingerprint`). Missing → `polish.source_build_fingerprint_missing`; different → `polish.stale`. Doctor, QA, and `polish capture` also recompute the fingerprint from the built output under `_site/<slug>/` (algorithm in `docs/build-packet.md`); when the output no longer matches the recorded value the gate is `polish.output_drift` with `current_output_fingerprint` and a `rerun_build` action, whatever the recorded string says. |
| `source_package_material_fingerprint` | `stages.polish.source_package_material_fingerprint` or `evidence.source_package_material_fingerprint` | Only enforced when the report carries a current Design Source Package material fingerprint (`design_source_package.material_fingerprint` or equivalents). Missing → `polish.source_package_material_fingerprint_missing`; different → `polish.source_package_stale`. |
| `completed_at` | `stages.polish.completed_at` or `evidence.completed_at` | Required non-empty timestamp string → else `polish.completed_at_missing`. |

Assembly itself must also be tied to the current Design Source Package when one
is fingerprinted: `stages.assembly.source_package_material_fingerprint` missing
→ `polish.assembly_source_package_fingerprint_missing`; different →
`polish.assembly_source_package_stale`. Both can be waived (see §5).

## 2. Required evidence categories

`stages.polish.evidence` must be an object containing **all seven** fields.
A missing or shape-invalid field produces `polish.evidence_incomplete` with a
per-field problem line.

| Field | Accepted shape (presence check) |
|---|---|
| `visual_review` | **Object.** `record polish` needs the package capture record `captures`, which every `polish capture` run at this version writes. That record must be package-produced, bound to the current build and intact, and every image it claims must be a full-page capture at the capture's own viewport width at pixel ratio 1. Every planned route must have at least one rendered build cell with a captured actual shot; an all-skipped or all-failed build side does not qualify. Screenshot paths written by an agent are not read. After upgrading, run `polish capture` again before `record polish`. A Polish record written by an earlier version, without `captures`, is still read as before: a `screenshots` array (aliases `screenshot_paths`, `paths`, `urls`) with at least one non-empty string. Never hand-author `page_load` or `captures`. |
| `brand_review` | Non-empty object (semantic checks in §3 apply: `favicon`, `brand_bleed`). |
| `checkout_review` | Non-empty object (semantic checks in §3 apply: `field_labels`, `bump_compare_price_rule`). |
| `template_residue_review` | Non-empty object/array/string (semantic check on `starter_favicon` in §3). |
| `commerce_flow_review` | Non-empty string, non-empty array, or non-empty object. |
| `issues` | **Must be an array.** An empty array is the canonical "no issues found". A missing field, string, or object fails. |
| `commands` | Non-empty array with at least one string or object entry — the commands the polish pass actually ran. Must not include build commands (§1). |

For fields without a stricter rule above, "non-empty" means: array with ≥1
entry, object with ≥1 key, or non-empty string.

### 2.1 Package-owned page-load evidence

Install the package-owned Chromium runtime, serve the current build, then run
the producer before marking `stages.polish` complete, deploying, or starting
QA:

```bash
npm run qa:install-browser
campaigns-os polish capture \
  --packet campaign-runtime.build.json \
  --base-url http://127.0.0.1:4173
```

The command derives the source-mapped Page Kit routes and the routes of pages
added after handoff (`origin: "repo"`) from the packet, excluding any page with
a non-empty `skip_reason`. It captures each planned route at desktop
`1440x1200` and mobile `390x844`. The captures record's `subject.skipped_pages`
lists every excluded page's `page_id` and `skip_reason`; these pages are not
captured by the page-load or visual plan. It re-reads the
packet and Assembly Report after the browser pass, refuses attachment if the
governing build, campaign, route plan, report identity, or existing `page_load`
changed before that final read, and otherwise merges only
`stages.polish.evidence.visual_review.page_load` onto the report it just read.
The temp-file-plus-rename write prevents readers from seeing torn JSON. This is
optimistic two-read conflict detection, not a lock, compare-and-swap, or true
no-clobber write: another writer can still change the report in the narrow
interval between the final read and rename. Keep one Assembly Report writer at
a time and retry from the newest report after a conflict. Screenshots and every
unrelated report field from the final read are preserved.

`--base-url` is the operator-provided location of the served current build. The
producer binds its evidence to the packet/report build fingerprint, campaign,
and deterministic route plan, but it does not cryptographically attest that the
bytes served at that URL came from that build. Point it at the current output;
do not reuse an older preview merely because its routes match. Incomplete
evidence is still persisted for diagnosis, returns a nonzero status, and never
marks Polish complete.

The optional real-browser smoke is separate from the workflow producer:

```bash
npm run smoke:polish-capture
```

Run it only after `npm run qa:install-browser` in an environment that permits a
loopback HTTP listener and Chromium. It is deliberately opt-in and is not part
of `npm run check` or CI.

**Media weight and origin.** Polish capture records, for each captured route and viewport:

- which resources came from the page's own origin after redirects, with the redirect chain;
- their measured transfer bytes, which include response headers;
- for each image, its natural size, rendered size, `object-fit`, and the pixel ratio of the capture.

It warns when a video, or an image over 500,000 transfer bytes, comes from the page's own origin. It also warns when an image has at least twice the pixels needed at its rendered size and the captured pixel ratio (currently 1), for images of at least 250,000 natural pixels; `object-fit: cover` cropping is allowed for. Captures with cached or unmeasured transfers, partial transfers that cannot decide the result, image probes that were cut short, and never-loaded media are unexercised, never small. Another origin is reported as another origin: this check does not decide whether it is a CDN or what hosting costs. Pages Polish does not capture are listed as unexercised. The image probe runs after network observation ends and adds no requests. The record is checked against the page-load capture it came from on every read.

The size check covers `<img>` elements in the page, including those inside open and closed shadow roots; images inside an iframe, `<input type=image>`, `<object>`, SVG `<image>` and CSS background images are not checked for size, and only their transfer bytes are weighed.

**Readability.** `polish capture` also measures text contrast on every page under `_site/<slug>/` (up to 128 pages per run), at desktop (1440×1200) and mobile (390×844) widths, device pixel ratio 1: the readability plan covers mapped and built pages, while the page-load capture keeps its own page set. When every mapped page is template stock, the page-load capture is skipped, but readability is still measured in a browser. Polish closes as not applicable even if readability could not be measured; that failure is reported. The text it reads: purchase, accept and decline controls; submit buttons and submit-type inputs; SDK action controls; bundle cards (names, prices, badges and the card selected at load); order bumps; prices; checkout labels and placeholder hints; and other body text. Ratios follow WCAG 2.x and are compared unrounded: 4.5:1 for normal text, 3:1 for large text (at least 24 CSS px, or at least 18.66 CSS px at weight 700 or more; semibold does not qualify). Colours in any CSS Color 4 form the browser reports are converted to sRGB; values outside sRGB are clipped and marked. Backgrounds are composited through transparent layers. SVG text is measured with its fill colour, and placeholder hints with their own colour, size and weight. Gradients, background images, pseudo-element backgrounds, a `::first-line` or `::first-letter` style that changes the text's colour, background or opacity, overlapping positioned layers or images (and the shapes of an SVG drawing under its text), text clipped to a background, colours that cannot be read (including a text fill colour, and an SVG fill that is not a plain colour or is combined with a stroke), and controls marked disabled only by the SDK's `next-disabled` class produce a review result with a reason and a crop; so do opacity, filters, blend modes and masks on the text or on any element around it. `clip-path` is ignored. Disabled controls (`disabled` or `aria-disabled="true"`) are listed as excluded (inactive control) and are never accepted; `readonly` is not disabled. Polish measures the states present when the page loads — default, selected, active, and open panels — without clicking, scrolling or typing. Text that has not rendered, controls still loading, controls hidden at load, text supplied by CSS `content`, selection states and collapsed panels not present at load, text inside closed shadow roots or cross-origin frames, pages measured before the SDK, stylesheets or fonts were ready, and pages not captured are listed as unexercised. Overlapping layers are detected by box intersection: a layer the page paints over text in another way is not detected. A ratio under the requirement is a warning. Warnings never block Polish or change readiness. The probe reads the page without changing it, and adds at most about five minutes of work per run; pages it could not reach in that time are listed as unexercised. The stored measurements are re-derived on every read, and the page set, widths and campaign are checked against the current build; but the colours the browser reported are tamper-evident only, like other Polish captures. Readability and media weight results read as stale when the built output differs from the recorded build, even before a new `record build`.

**Layout conventions.** In the same pass as readability, at the mobile width, `polish capture` checks two layout conventions from the `layout_conventions` block of `contracts/template-brand-contract.shared-commerce.v0.json`. Each reports as a `layout.conventions` row, keyed by convention, on every built page. The first, `floating_cta`, covers floating CTA containers. A floating CTA container is the nearest box around a visible link or button whose computed position is `fixed` or `sticky`. Headers, navigation, dialogs, the announcement bar, boxes that hold a visible form field, and boxes taller than half the viewport do not count. Such a container should hold its control alone: one link or button and no other visible text. A container with a second control, or with text outside its control (rendered or CSS-generated), is a `floating_cta_extra_content` warning that names the container, its controls and up to ten of the other text elements. The record keeps the container's box and each control's box. The second, `cta_label_size`, reads the readability record's own measurements. Every rendered, enabled text element of a purchase or accept control or a submit button (readability roles `add_to_cart`, `upsell_accept` and `submit_control`) should be at least 16 CSS px. A smaller one is a `cta_label_too_small` warning with its measured size. A CTA that is a plain link with no SDK action reads as body text in the readability record and is not checked for label size. A page that meets both conventions reads pass. Both warnings can be accepted with `checkpoint accept`; neither blocks Polish, changes readiness, or reads the merchant's copy. A readability record captured before this check holds no layout, and the check reads `not_captured_by_this_version` until the next `polish capture`.

**Element parity.** For each page built from provided source HTML, `polish capture` reads the source HTML render and the built page that the package capture already makes, with the same browser at the same width, height and pixel ratio (desktop 1440×1200 and mobile 390×844). On both it reads every visible element that holds text: its box, its text, its computed font family, size, weight, style, line height, letter spacing and text transform, and its text and background colour. Elements are matched by their text: exact matches that occur once on each side first, then the nearest exact match after removing the page's median offset, then text split across child elements, then close wording (at least 60% of words shared). A design text of four or more characters is reported missing only when it appears nowhere in the built page's visible text; where part of the built page could not be read (very long text, closed components, frames), it is listed for review instead. Differences become warnings when they exceed: 6 px for horizontal position, width and height, and for the vertical gap to the previous matched element (so one inserted band reports once, where the layout changed); 0.6 px font size; 2 px line height; 0.2 px letter spacing; 3 of 255 in any colour channel; any change of font family, weight, style or text transform. A web font that loaded for the source but not for the build is a warning even when the CSS names the same family. The font each glyph was actually drawn with is not read, and the handoff says so. Colour that cannot be measured on either side is listed for review. A source with no text, a source or build that could not be rendered or was not ready in time, a width or pixel-ratio mismatch (never resized), a source file that differs from the one recorded at intake, pages over the run's limits (1 500 elements per page, 32 pages, 200 font faces, about one minute of probing), and pages with unread parts are listed as unexercised or for review, never as a match. The probe's time counts against the package capture's own time budget. Both measurements are saved as local, git-ignored files, hashed and bound to the record. That makes an edit to part of the evidence detectable, but a process that rewrites the files and both records consistently is not detected. The source is measured again on every capture, so changed stylesheets or fonts are always seen; an unchanged source produces the same saved file. Warnings can be accepted with `checkpoint accept` and lapse when the measured values change; they never block Polish or change readiness. The comparison uses the HTML export as the design; a design file recorded for the page is not read by this version.

### Package captures and design comparison

For a package declared `built_first` by `--adopt`, the existing build captures
also fill `source.built_first_source_evidence[]`, linked to the package's page
surfaces at both viewports. They reference the same PNG files. The source
folder's Page Kit templates are not rendered or compared. Source cells carry
`built_first`; all four fidelity checks (`visual.reference`, `visual.diff`,
`parity.element`, `design.access`) read "not applicable: built first", with
result `excluded`, reason `built_first`, and no accept eligibility.
Design source is the built pages ("built first"); nothing was compared to a design.
This path never offers acceptance as a revision baseline. Other packages keep
the source-render and comparison behavior below.

After its existing page-load and readability work has finished and been recorded, `polish capture` takes full-page captures of every mapped page at desktop (1440×1200) and mobile (390×844), device pixel ratio 1, in a freshly loaded state with no scrolling or interaction. It also renders each page's source HTML from the source folder with the same browser at the same size. This visual pass uses its own browser instances, so its failures never change page-load or readability evidence.

The source is served read-only from a local address, in a browser instance that can reach only that address. Requests and WebSocket connections to anything else are blocked and counted, other connections are refused by the local server, and no host name is looked up. Nothing from the source render leaves the machine.

Each render waits for web fonts (up to 3 seconds) before either capture. The build render also waits for `[data-next-await]` elements to clear (up to 5 seconds). The sealed source render does not wait for them: it blocks external origins, so the cart SDK that clears them never loads there. It looks once after network idle and fonts, and elements still present are recorded as a timeout. The first capture is unchanged. The second differs only by its stabilization treatment: it stops animations and transitions, hides the caret, and masks SDK timers and prices. Timeouts are recorded, never hidden.

Images are stored under `.campaign-runtime/polish/captures/` and `.campaign-runtime/polish/diff/`, named by their SHA-256. Each folder gets its own `.gitignore` the first time an image is written, so the images stay out of the repository even in a campaign set up by an earlier version. Old images are not deleted.

Source screenshots recorded in the Design Source Package are opened and checked. The PNG structure is read without dependencies, and the image is fully decoded when the optional `pngjs` package is installed. An image whose declared size exceeds 17.28 million pixels (1440 × 12,000) is not decoded and is reported as not verifiable. Each screenshot is recorded as header-checked, decoded, or not verifiable, with its SHA-256 (computed when none was recorded) and identity.

A reference or source page that is the build's own output is reported as self-referential. That means a file inside `_site/` or `.campaign-runtime/`, a file identical to a Polish capture or a built page, or the campaign's own Page Kit page. Accepting that warning records the output as a revision baseline, not as proof that the page matches the design. A self-referential file that also fails verification cannot be accepted. A reference whose origin cannot be established is listed for review.

Compatible pairs are compared with the optional `pixelmatch` package:
- images are padded, never resized;
- width and height differences are reported;
- a heatmap is written;
- the most different areas are listed per section.

Sections are elements marked with `data-section`, or, when a page has none, `section`, `header` and `footer` elements with an `id`. Each section is cut from each image at its own position, so a taller section above it does not shift the comparison. A section missing or repeated on one side is reported as not comparable. Areas masked on either side are excluded from both sides. When a page is taller than the 12,000-pixel capture limit, the whole-page figure is not computed, and only sections inside both captures are compared.

Source screenshots are compared as whole images only, and only when their width and recorded `scale_factor` match the capture. Otherwise the comparison is reported as not supported. Their stabilization, state, crop and viewport height are not recorded, and each comparison says so.

The comparison is a diagnostic for a reviewer: it is listed for review, it never passes or fails Polish, and it never changes readiness. When `pngjs` or `pixelmatch` is not installed, captures are still taken and the comparison is listed as unavailable. Animations driven by script and content below the fold that loads on scroll are limits of the comparison. The visual pass adds at most five minutes per run, and pages it could not reach in that time are listed as unexercised.

The stored comparison figures are tamper-evident only, like other Polish captures. The images are re-checked on every read against their SHA-256 and against the pixel size recorded for them.

Pages added after handoff get build-side captures even though they have no
source HTML. Their source cells and reference rows report `source_html_missing`;
visual comparisons remain unexercised (`capture_unavailable` with a
`source_html_missing` member), with no source match claimed.

Template-stock pages with `skip_reason` remain outside the mapped capture plan
and are listed in `captures.subject.skipped_pages`. After the planned routes'
captures, reference verification and comparisons, the same visual pass takes
build-side captures at both viewports for these pages when they resolve to built
output in `_site/<slug>/`: first by their declared public route, else by the
CampaignSpec route for the same page id (as written with the campaign slug prefix
stripped, then by the last segment of the spec route and of each built route, and
only when exactly one built page matches), else by page id. They use the same stabilization, storage and
five-minute pass budget, using only the time left after that planned work and
reserving one close interval for its adapters and server. With these extra cells, the
planned diff reserves the same close interval, and the adapters and server close
concurrently after the evidence captures. Without extra cells, cleanup stays
between planned captures and diff. When none remains, the cells
are listed as `run_budget_exhausted`. The separate `captures.evidence_only`
list records each cell with `evidence_only: true`, page id, route, viewport, image identities
and `skip_reason`. Missing output is listed with reason `page_not_built`;
navigation failures, unavailable browsers and exhausted budgets are recorded
with their reasons too. These captures never produce source, reference, diff
or parity comparison rows, never qualify for accepting a design match, and
never affect a gate, checkpoint, plan count or carry decision. Their failure
does not block Polish or `record polish`.
The evidence-only rows are covered by the record's integrity hash like the rest
of the record. Their image files are not re-opened or re-hashed on read; only
the planned captures and comparison artifacts receive those image checks.
A SHA-256 stored in an evidence-only row is therefore the value recorded at capture.

When every mapped page has `skip_reason`, there is no design route to compare.
`polish capture` closes Polish as not applicable, records `stages.polish.status`
as `skipped` with evidence `result: "excluded"` and `reason_code: "template_stock"`,
and skips the page-load capture. Readability is still measured in a browser;
if measurement fails, the failure is reported and Polish still closes with exit 0.
`record polish` also records this exclusion
instead of requiring captures for a completed submission. `next` moves on and QA
does not report missing Polish evidence, on previews or production. Run
`campaigns-os next --packet <packet>` for the next stage. One mapped design page
keeps the existing Polish requirements.

Hand-deleting `captures` reverts later reads to the legacy rule, but a new completed `record polish` still refuses. A fully reconstructed, internally consistent record can pass; the checksum is tamper evidence, not authorship proof. Pixel metrics and geometry are range-checked rather than recomputed on every read.

### Collector response records (the producer's wire form)

Inside the producer, the browser adapter's CDP collector emits one
`responses[]` list per route/viewport cell and the pure aggregator in
`src/polish-capture.mjs` turns it into the `page_load` projection below. The
list is never persisted and never hand-authored; it is one record shape with
one producer, built and read through the constructors `src/polish-capture.mjs`
exports (`singleResponseRecord`, `redirectChainRecord`, `captureProblemRecord`,
`responseRecordResponses`, `responseRecordFromCache`). The aggregator trusts
what the constructors build — it does not re-check hop numbering, request
identity or sentinel spelling on the way in — so a test that hand-builds a
record uses the same constructors.

| Record | Shape |
|---|---|
| Single response | `{ request_id, ...response }` — one CDP request that produced one response. |
| Redirect chain | `{ request_id, redirect_chain: [{ ...response, redirect_hop: 0 }, { ...response, redirect_hop: 1 }, …] }` — one request whose hops are numbered from zero in transfer order; hops never carry `request_id`. Every hop is one observed response and every hop URL joins the chain's ledger matches. |
| Problem sentinel | `{ capture_problem: code }` with `code` one of `response_record_overflow` (the collector dropped responses past `MAX_PAGE_LOAD_RESPONSE_RECORDS`, 4,096) or `document_context_changed` (the main frame or loader changed under the capture). A sentinel is counted as that problem and is not a response. |

A response carries `url` and `resource_type` (the CDP type; an `OPTIONS`
request reported as `Other` is classified `Preflight` at the source),
`status`, `mime_type` when the browser reported one, `encoded_data_length` (the
retained transfer size — see the accounting note below) or, for a canceled
load, `canceled: true` with `declared_data_length`, `source_urls[]` (the
request URL before the response URL), the three cache flags
`from_disk_cache`, `from_prefetch_cache` and `request_served_from_cache` (a
response is cache-served when any of them is true; no other spelling is read),
`from_service_worker`, and `failed`. The final main document additionally
carries `is_final_main_document: true` and `document_context_fingerprint`.
Frame and loader identifiers never leave the collector. Alongside the list the
collector reports `responseCollectionStatus` (`complete` or `failed`), which the
aggregator combines with the attributed ledger to decide
`response_collection.status`.

### Durable `page_load` field map

The `page_load` object is generated by the package and must not be hand-authored,
copied between builds, or repaired in place. Its stable projection is:

| Path | Meaning |
|---|---|
| `schema_version`, `performed_by`, `threshold_bytes` | Page-load format, package producer identity, and the `1,048,576`-byte finding threshold. |
| `subject.build_fingerprint`, `subject.campaign_slug` | Build and campaign authority copied from the current packet/report pair. |
| `subject.route_scope`, `subject.routes[]`, `subject.viewports[]` | Deterministic mapped-route scope (`all` or `selected`), normalized routes, and fixed `desktop` / `mobile` viewport keys. |
| `measurement.status` | `complete` only when the subject is valid and every expected route/viewport has exactly one complete capture. |
| `measurement.expected_capture_count`, `measurement.captured_count` | Planned and recorded capture totals. |
| `measurement.missing[]`, `measurement.duplicate[]`, `measurement.unexpected[]`, `measurement.incomplete[]` | Route/viewport coverage defects. Each incomplete entry carries its sorted `problem_codes[]`; an entry whose codes include `capture_shape_invalid` also carries `shape_violation`, the name of the first shape rule the capture broke (see below). |
| `measurement.warnings[]` | Complete captures that still carry warning-class problems (today only `cross_origin_request_failed`). Each entry carries the route, viewport, the warning `problem_codes[]`, the sorted unique `resource_types[]` the demotion applied to (the beacon allowlist, so at most five values), the bounded sorted `failed_origins[]` (at most 32) and the full `failed_origin_count`. Warnings never change `measurement.status`; they are evidence for the operator and the merchant. |
| `captures[]` | One deterministic package projection per route and viewport; see the per-capture map below. |
| `findings[]` | Observed hidden eager-media findings. Each records `code`, route, viewport, tag and element index, bounded `sources[]` / `resource_ids[]` with their full counts, a fingerprint over the complete resource-identity set, transferred and threshold bytes, preload state, and `hidden_by[]`. |

Each `captures[]` entry has this shape:

| Path | Meaning |
|---|---|
| `schema_version`, `performed_by` | Route-capture format and package producer identity. |
| `subject.build_fingerprint`, `subject.campaign_slug`, `subject.requested_route`, `subject.final_document_route`, `subject.viewport` | Exact authority and navigation binding for this observation. A final-route mismatch is incomplete evidence. |
| `measurement_status`, `producer_status` | Overall completeness and whether the browser producer itself completed. |
| `response_collection.status`, `observed_response_count`, `unattributed_response_count` | CDP response-collection outcome and bounded counts. `unattributed_response_count` is the number of observed responses that have no resource-ledger entry. A response with a non-http(s) URL (`data:`, `blob:`, `about:` — video controls, inline icons and authored `data:` images produce these on ordinary pages) is counted here and is not a problem: nothing was transferred and there is nothing to repair. Only a malformed or over-long URL, or a non-http(s) load that failed, raises `resource_url_unresolvable`. |
| `document_response.status`, `document_response.url`, `document_response.resource_id`, `document_response.http_status`, `document_response.mime_type` | Safe final main-document projection. Completeness requires exactly one root final-document response with HTTP `200` and HTML or XHTML MIME. |
| `document_response.context_fingerprint`, `document_response.capture_origin`, `document_response.final_origin`, `document_response.origin_matches_capture` | Hashed browser document context and same-origin redirect binding. Raw frame/loader IDs are never persisted. |
| `metrics.total_transferred_bytes`, `metrics.request_count`, `metrics.largest_resource` | Totals over retained ledger entries; `largest_resource` carries only resource ID, redacted URL, type, bytes, and request count. |
| `metrics.cross_origin_request_count`, `metrics.cache_request_count`, `metrics.service_worker_request_count` | Counts used to expose cross-origin traffic and completeness-invalidating cache/service-worker observations. |
| `networkidle.status`, `networkidle.duration_ms` | `settled`, `timeout`, or `invalid`. Measured duration starts immediately before navigation and ends when network-idle settles or times out; synthetic producer failures use `invalid` / `null`, not a fabricated duration. It is evidence timing, not a performance SLA. |
| `media_collection.status` and count fields | `observed_element_count`, `failed_element_count`, `omitted_element_count`, `source_overflow_element_count`, and `ancestor_overflow_element_count` explain complete, partial, or failed DOM measurement. |
| `media[]` source fields | `tag_name`, `element_index`, `current_src`, `src_attribute`, `source_src_attributes[]`, `observed_source_urls[]`, and normalized `source_references[]` retain the initial and post-network-idle source history needed for resource attribution. |
| `media[]` state and transfer fields | `preload_attribute`, `preload_defers_fetch`, `hidden_at_load`, `hidden_by[]`, `zero_size_at_load`, `fetched_bytes`, `declared_bytes`, `fetched_request_count`, and bounded `fetched_resources[]`. Zero-size geometry is evidence only, not hidden-state proof. |
| `resource_ledger.limit`, `total_resource_count`, `omitted_resource_count`, `omitted_request_count` | Ledger bound and explicit overflow totals. Any omission makes the capture incomplete. |
| `resource_ledger.entries[]` | Safe URL/resource identity, type and type status, transferred/declared bytes, request/canceled/declared/unmeasured/failed/partial/cross-origin/cache/service-worker counts, HTTP statuses, and match-resource IDs. Queries, fragments, credentials, headers, cookies, bodies, and raw protocol records are excluded. |
| `problems[]` | Sorted `{ code, count }` capture problems. Any entry outside the warning class forces `measurement_status: "incomplete"`; a warning-class entry (`cross_origin_request_failed`) is recorded without making the capture incomplete. |
| `integrity.schema_version`, `algorithm`, `association_fingerprint`, `projection_fingerprint` | Versioned SHA-256 tamper-evidence for the deterministic projection and media/resource joins. These checks detect accidental or partial mutation; they are not a keyed signature. |

Transfer accounting retains the greater of the terminal CDP encoded length and
the cumulative `Network.dataReceived` encoded-byte count. A slow, failed, or
unfinished transfer can therefore contribute an observed lower bound even when
the terminal measurement is unavailable. Browser-canceled loads and requests
still in flight when the bounded capture window closes remain complete when
they have a response and an observed or declared size; they are recorded as
canceled rather than failed.

A genuine failure (`Network.loadingFailed` that is not a cancellation) is
attributed before it is judged, by the failing resource's origin relative to
the final document and by its role:

- `cross_origin_request_failed` — a cross-origin request in a beacon-class
  role. The beacon class is an explicit allowlist: `ping`, `fetch`, `xhr`,
  `other`, `preflight`. A stale analytics pixel in a merchant tag container
  is the common case. It says nothing about hidden media, so the capture stays
  complete and the checkpoint is evaluated on its merits. The failure is still
  recorded on the ledger entry (`failed_request_count`, with
  `cross_origin_request_count` naming the origin relation) and surfaced in
  `measurement.warnings[]` with the failing origin and with the beacon roles
  the demotion applied to in `resource_types[]`. The roles are named because
  the demotion is a trade-off rather than a fact about the page: an operator
  reading the warning can see whether a failed `ping` was forgiven or a failed
  `fetch` that the page may have depended on, without opening the resource
  ledger. `campaigns-os polish` prints the same list as `Resource types:` in
  its `Capture warnings (not blocking)` block.
- `dependency_request_failed` — everything else: the document response, any
  first-party resource of any role, and any cross-origin resource outside the
  beacon allowlist — `document`, `script`, `stylesheet`, `image`, `font`,
  `media`, and also `texttrack`, `manifest`, `eventsource`,
  `cspviolationreport`, `prefetch`, `signedexchange`, `websocket`, and an
  unknown or ambiguous type. A failed caption track or CSP report endpoint
  is not a beacon even though nothing renders from it. The failure voids the
  collection: `response_collection.status` becomes `failed`,
  `response_collection_failed` is added, and the capture is incomplete and
  nonwaivable, exactly as before. Widening the beacon allowlist is an
  operator-visible trade-off, not a tidy-up.

A failed request has no transfer size by definition, so it is never also
counted as `transfer_size_unavailable` or in the entry's
`unmeasured_request_count`. Both attributed counts are recomputed from the
resource ledger at evaluation time; a capture whose problems disagree with its
ledger, or that declares its collection complete over a ledger-recorded
dependency failure, is `capture_shape_invalid` and blocks.

That recomputation is one of an ordered table of shape rules. Each rule names
one statement a capture makes about itself (its metrics, its media totals, its
collection statuses, the problem counts its ledger implies) and recomputes it
with the producer's own derivation, exported from `polish-capture.mjs`, so the
producer and the validator cannot drift apart. The rule names are exported as
`POLISH_CAPTURE_SHAPE_RULES` from `polish-page-load.mjs`, and
`captureShapeViolation(capture)` returns the first rule a capture breaks (or
`null`). A `measurement.incomplete[]` entry whose codes include
`capture_shape_invalid` carries that name as `shape_violation`; the name is a
fixed token from the table and never capture content. Rules run in order and
the first failure is the one reported, so `integrity` reports for any capture
whose fields fall outside the projected vocabulary, and the later rules only
ever name a contradiction between values the capture could have produced.

For canceled responses, the collector also retains the declared body size from
`Content-Range`'s total when available, falling back to `Content-Length`.
Observed transferred bytes remain unchanged; when no transfer bytes were
observed, the response omits that measurement and the resource ledger retains a
zero-byte lower bound alongside its non-zero declaration. This accounted
declaration does not become an unavailable-transfer problem. The resource ledger
keeps the largest declared total across repeated requests for one URL, avoiding
range-request double counting; a media element sums those totals only across its
distinct matched resources. The hidden-eager-media checkpoint
compares the larger of observed and declared bytes, so an early-aborted range
load cannot make a large hidden video look small. Declared sizes do not add a
measurement problem and are ignored for visible media and exact `preload="none"`
or `preload="metadata"` exemptions.

Producer waits are owned and bounded. The built-in browser bounds launch and
per-cell work at 45 seconds and cleanup at 5 seconds, beneath the orchestration
startup/cell bound of 55 seconds and final-close bound of 10 seconds. A stuck
launch, DOM/CDP wait, teardown, or close records the fixed `producer_timeout`
problem, retires that adapter generation, records remaining matrix cells as
incomplete without overlapping the late operation, and requires a fresh
`polish capture`. Raw browser errors and operation details are not persisted.

Bounds are part of the evidence semantics: at most 128 packet route mappings,
4,096 response records, 2,048 resource-ledger entries, 512 media elements, 32
child-source attributes and 32 observed source-history URLs per element, 64
ancestor styles per element, and 8,192 characters per captured URL. A
route-plan overflow aborts before capture. Other overflow is recorded through
counts/sentinels and a problem code, then blocks as incomplete rather than
silently truncating into a pass.

The owned checkpoint is `polish.hidden_eager_media`. A finding requires one
computed-hidden `video` or `audio` element whose aggregate assessed bytes are
strictly greater than `1,048,576`; assessed bytes are the larger of observed
transfer and canceled-response declared size. `display:none`, `visibility:hidden`, or
`visibility:collapse` on the element or an ancestor counts as hidden. Zero-size
geometry is evidence only.
Exact ASCII-case-insensitive `preload="none"` and `preload="metadata"` defer the
finding; surrounding whitespace does not. Visible media and media exactly at
the threshold pass this checkpoint.

Measurement completeness is nonwaivable. Missing/malformed evidence, a stale
build/campaign/route/viewport binding, final-document route mismatch, integrity
mismatch, unfinished transfers, dependency request failures, cache/service-worker
observations, unjoinable media sources, and resource-ledger contradictions all
block until a fresh capture succeeds. A failed cross-origin beacon-class request
is the one recorded problem that does not: it is a warning, not a completeness
defect. URLs in persisted resources and findings drop query,
fragment, credentials, headers, cookies, bodies, and raw CDP/DOM records.

Only a complete real finding is waivable. The decision binds the current build,
slug, route scope, routes, fixed viewports, and stable finding state:

```bash
campaigns-os checkpoint waive \
  --packet campaign-runtime.build.json \
  --gate polish.hidden_eager_media \
  --reason "<why this exact finding is accepted>" \
  --waived-by "<named human>" \
  --review-condition "<specific re-evaluation trigger>"
```

Changing the finding, build, slug, routes, or viewports makes the decision
inert. An active decision stays visible as `waived` / `ready_with_waivers`; it
never becomes a clean pass.

## 3. Semantic content checks

Three categories are read, not just presence-checked. The gate flattens every
string/number/boolean inside the value and pattern-matches the joined text —
so **affirm the cleared outcome; do not echo the residue tokens you removed**
(describing deleted residue reads as residue).

Everywhere free text is scanned, an explicit negative — `not found`,
`none found`, `not present`, `no starter …` / `no template …` — reads as
clean.

### 3.1 `brand_review.favicon` — the authoritative certification shape

A **structured certification record is authoritative** and skips the free-text
leak scan entirely:

```jsonc
"favicon": { "byte_match": true, "status": "matched_source" }
```

Accepted certification: `byte_match: true`, **or** `status` (alias `result`)
equal to one of:

- `matched_source` — built favicon byte-matches a prepared-source favicon
- `promoted_source` — a source favicon was promoted into the build
- `confirmed_non_template` — verified not the starter/template favicon
- `no_source_candidate` — the prepared source ships no favicon candidate
  (documented outcome, not a pass-by-omission)

Escape semantics: without a certifying record, the favicon value's free text is
scanned for starter-favicon leakage (`starter/template favicon
found|present|matched|leaked|retained|kept|remaining`, or the literal starter
path `images/favicon.png`). A certified record may safely *mention* the starter
path (e.g. "replaced assets/images/favicon.png"); free-text-only evidence may
not.

When the Build Brief sets `template_residue_policy.block_template_favicon:
true`, the favicon evidence must certify (structured record above, or free text
that affirms a source/brand match, a promoted source, a confirmed
non-template favicon, or "no source candidate"). In that mode
`byte_match: false` is an explicit block **even when an accepted `status` is
also present** — the two checks are independent, so when byte comparison is
inapplicable (e.g. `no_source_candidate`), omit `byte_match` rather than
recording `false`. The policy flag lives at
`report.build_brief.artifact.template_residue_policy.block_template_favicon`;
when it is absent or false, only the leak-text scan applies.

### 3.2 Payment-chrome assets: remove or rename, never edit in place

The assets listed under `default_residue.payment_chrome.assets` in the family's
brand contract are keyed by QA on the **referenced basename**. Editing one in
place — stripping the PayPal mark from inside a shared strip such as
`upsell-payment-logos.svg` — leaves the basename referenced, so the page still
reads as carrying chrome it no longer has.

Delete the asset, or author a replacement under a new name and repoint the
reference. Recording the edit in polish evidence does not change how QA keys it.

QA fetches a referenced `.svg` and hashes the served bytes against the shipped
starter hash recorded in the shared-commerce contract
(`payment_chrome.asset_sha256`, pinned to a starter-templates commit by
`asset_pin.sha`). The shipped bytes are the untouched starter strip and block
as residue for PayPal, which it shows, and never for Klarna, whatever the
markup says — the starter's `upsell-payment-logos.svg` draws its PayPal
wordmark as path data and names no method. Bytes that differ
and no longer mention the method are an edit in place, and that assertion is
downgraded from a blocker to `manual_review` — the verdict lands on
`ready_with_exceptions` and no autonomous repair is dispatched. That is a
safety net for a mistake already made, not a supported workflow: the
downgrade only applies to assets QA can fetch and read, so a raster, an
unreachable URL, or an edited file that still names the method still blocks.

### 3.3 `template_residue_review.starter_favicon`

Same certification shape and same leak scan as §3.1: a certifying record
(`byte_match: true` / accepted `status`) is authoritative; otherwise the text
must not indicate starter-favicon leakage.

### 3.3 `checkout_review` structured fields

Two entries are required inside `checkout_review`:

- **`field_labels`** (aliases: `initial_field_hints`, `visible_labels`) —
  confirm the initial checkout field labels/placeholders/hints are legible.
  Missing → blocked. Text indicating `missing`, `absent`, `blank`,
  `unlabeled`, `placeholder-stripped`, or `not legible` → blocked.
- **`bump_compare_price_rule`** (alias: `bump_compare_price`) — confirm no
  order-bump renders an equal / no-discount compare (strike-through) price.
  Missing → blocked. `equal_compare_price_found: true` or
  `same_price_compare_rendered: true` → blocked, as does free text reporting an
  equal/duplicate/no-discount compare price. Negations like "no equal compare
  price found" read as clean.

### 3.4 `brand_review.brand_bleed` (cloned-source de-brand pass)

Field precedence: `brand_bleed`, then aliases `brand_bleed_review`, `debrand`.
The field must exist; the canonical cleared form is an object with
`cleared: true` (accepted directly, no further text scan). `cleared: false`,
`bleed_found: true`, or `residual_found: true` block. Free-text evidence is
scanned per residue kind (promo/sale code or copy, prior-campaign favicon,
scaffold/non-design fonts, hardcoded non-token colors) — see the
`next-campaigns-polish` skill for the full recording guidance and pitfalls.

## 4. Blocker-code ladder (evaluation order)

The gate returns the **first** failing code; fix in this order.

| Code | Meaning / fix |
|---|---|
| `polish.report_missing` | No assembly report where one is required. Run the pipeline stages first. |
| `polish.not_applicable` | Assembly not complete yet (not a block). |
| `polish.build_fingerprint_missing` | Build never recorded `stages.assembly.build_fingerprint`. Re-run build. |
| `polish.assembly_source_package_fingerprint_missing` | Assembly not tied to the current Design Source Package. Re-run build (or waive, §5). |
| `polish.assembly_source_package_stale` | Source package changed after build. Re-run build (or waive, §5). |
| `polish.waiver_expires_at_invalid` | A source freshness waiver has an unparseable `expires_at`. Fix or remove the waiver record (§5). |
| `polish.evidence_missing` | No `stages.polish` stage, or status neither completed nor blocked. Run next-campaigns-polish. |
| `polish.blocked` | Polish itself recorded `status: blocked`. Resolve its blockers. |
| `polish.self_certified` | `performed_by` is not `next-campaigns-polish`, or the record mentions build commands. |
| `polish.source_build_fingerprint_missing` | Evidence not tied to any build fingerprint. |
| `polish.stale` | Evidence tied to an older build fingerprint. Re-run polish. |
| `polish.output_drift` | The built output under `_site/<slug>/` no longer matches `stages.assembly.build_fingerprint` (doctor and QA recompute it; `current_output_fingerprint` carries the value). Re-run build, record the fingerprint, then re-run polish. |
| `polish.source_package_material_fingerprint_missing` | Evidence not tied to the current source package fingerprint. |
| `polish.source_package_stale` | Source package changed after polish. Re-run polish. |
| `polish.completed_at_missing` | No completion timestamp on stage or evidence. |
| `polish.evidence_incomplete` | One or more §2/§3 problems; the `problems` array names each. |
| `polish.hidden_eager_media.capture_malformed` | Package capture is missing/malformed, or packet/report authority is inconsistent. Repair authority when named, then capture again. |
| `polish.hidden_eager_media.capture_stale` | Page-load evidence is bound to a different build, campaign, route scope, route set, or viewport set. Recapture. |
| `polish.hidden_eager_media.capture_incomplete` | One or more required route/viewport measurements failed completeness. Repair the named capture problem and recapture; this is not waivable. The blocked checkpoint carries `measurement` (the recomputed `status`, counts, and the `missing[]`, `duplicate[]`, `unexpected[]` and `incomplete[]` cells with their `problem_codes[]`), and the QA verdict's `polish.hidden_eager_media` assertion projects it as `evidence.measurement` (one 256-cell budget across the four lists, the full 128-route, two-viewport matrix; anything past it, and any record outside the closed route/viewport vocabularies, is counted in `omitted_cell_count` and per list in `omitted_cell_count_by_list`; counts are integers), so the failing route, viewport and problem code are readable from the verdict alone. `dependency_request_failed` names a document, first-party, or script/stylesheet/media failure; a `cross_origin_request_failed` warning alone never produces this code. When the capture origin is `http:` and a failed dependency is a cross-origin `http:` resource — a protocol-relative vendor loader (`//host/...`) from a production build served over plain HTTP — the first required action is `polish.hidden_eager_media.local_proof_rebuild`: rebuild in the development environment (local proof mode, `deploy.target: local-serve`) and recapture. Never edit the generated include that emits the loader. |
| `polish.hidden_eager_media` | Complete evidence contains hidden eager media strictly above the threshold. Repair and recapture, or record an exact named-human checkpoint waiver. |
| `polish.evidence_current` (pass) / `polish.assembly_source_package_waived` (waived) | Gate satisfied. |

## 5. Source-package freshness waiver

The two assembly-freshness blocks (§1) accept a recorded waiver on the report
(`report.waivers[]`, `report.assembly_source_package_freshness_waiver`, or
`report.source_package_freshness_waiver`). A waiver is only honored when it has
ALL of: a non-empty `reason`; a matching `scope`
(`assembly_source_package_freshness`, `source_package_after_build`,
`source_package_stale_after_build`) **or** an `applies_to[]` entry naming one of
the fingerprint fields/blocker codes; attribution (`waived_by` or `owner`); a
timestamp (`waived_at` or `created_at`); and a bound (`expires_at` or
`review_condition`). When `expires_at` is present it must be a parseable
timestamp (ISO 8601): an unparseable value blocks the gate with
`polish.waiver_expires_at_invalid`, and an expiry at or before the evaluation
instant means the waiver is **not** honored (the boundary is inclusive — do
not record the current run timestamp as `expires_at`; give the waiver real
headroom). An expired waiver means the freshness block fires as if no waiver
were recorded
(the verdict names the expired waiver so a fresh one can be recorded
deliberately). Waived runs pass with status `waived`, never silently.

## 6. Complete passing example

Run `polish capture` first to attach `page_load` and `captures`; the example omits these package-owned records. Screenshot paths below document review locations and cannot satisfy a new completed record.

The hand-authored portion below is completed first. Run `campaigns-os polish
capture` to attach the versioned `visual_review.page_load` object; that package
artifact is intentionally not reproduced as editable JSON here.

```jsonc
"stages": {
  "assembly": { "status": "completed", "build_fingerprint": "sha256:1f0a…33ee" },
  "polish": {
    "stage": "polish",
    "status": "completed",
    "performed_by": "next-campaigns-polish",
    "source_build_fingerprint": "sha256:1f0a…33ee",
    "completed_at": "2026-08-02T17:40:00Z",
    "evidence": {
      "visual_review": {
        "screenshots": [
          ".campaign-runtime/polish/landing-desktop.png",
          ".campaign-runtime/polish/checkout-mobile.png"
        ],
        "notes": "desktop + mobile commerce anchors compared against prepared source"
      },
      "brand_review": {
        "favicon": { "byte_match": true, "status": "matched_source" },
        "brand_bleed": { "cleared": true, "promo_codes": "none", "fonts": "design fonts only", "colors": "tokenized" }
      },
      "checkout_review": {
        "field_labels": "initial card/email/address hints legible in native-looking controls",
        "bump_compare_price_rule": { "equal_compare_price_found": false, "note": "bump shows discounted vs compare price" }
      },
      "template_residue_review": {
        "starter_favicon": { "byte_match": true, "status": "matched_source" },
        "copy": "starter headings replaced from prepared source; placeholder scan clean"
      },
      "commerce_flow_review": "bundle selector single-select verified; express wallet mount present; upsell wiring untouched",
      "issues": [],
      "commands": ["campaigns-os next polish --packet campaign-runtime.build.json"]
    }
  }
}
```

If a Design Source Package fingerprint exists on the report, also record
`source_package_material_fingerprint` on the stage (or evidence) with the
current value.

Polish evidence certifies the polish pass only — it is not QA and does not
certify launch readiness (`docs/qa-and-test-orders.md` owns the QA proof
stack).

## 7. Recording with `record polish`

After upgrading, run `polish capture` again. A completed record requires its current `captures` record; leave it out of the evidence file so the captured value is carried forward. Existing records without `captures` retain the legacy read rule.

```bash
campaigns-os record polish --packet <campaign-runtime.build.json> --evidence <polish-evidence.json> [--report <json>] [--dry-run] [--json]
```

Run it after `campaigns-os polish capture`, against the build `campaigns-os
record build` recorded. The `--evidence` file is a JSON object with these keys;
any other key is refused:

| Key | Required | Written to |
|---|---|---|
| `status` | no (default `completed`) | `stages.polish.status`; `completed`, `completed_with_warnings`, `blocked` or `skipped` |
| `evidence` | for `completed*` | `stages.polish.evidence`, the seven categories of §2. Leave out `visual_review.page_load` and `visual_review.captures`: the value `polish capture` recorded is kept, and a file that carries one is refused. Without it, a `blocked` or `skipped` record keeps the evidence already on the report. |
| `blockers` | for `blocked` only | `stages.polish.blockers`: a non-empty array of `{"code", "message"}` objects. |
| `skip_reason` | for `skipped` only | `stages.polish.skip_reason`: a non-empty string. |
| `repair_loop_defect` | no | `report.theme.repair_loop_defect`: `null`, or the first brand-layer repair-loop defect as an object (`code`, `message`, `path`, `detail`). A non-null defect needs a recorded `report.theme`. |

The command itself stamps `performed_by: "next-campaigns-polish"`,
`source_build_fingerprint` (doctor's `derived.build_output_fingerprint.value`,
which must equal the recorded `stages.assembly.build_fingerprint`),
`source_package_material_fingerprint` when the report fingerprints a Design
Source Package, and `completed_at` (not for `blocked`). It then validates the
report it would write against
`schemas/campaign-runtime-assembly-report.v0.schema.json` and doctor's report
checks and, for a `completed*` status, evaluates this gate and the hidden
eager-media checkpoint over it exactly as doctor does. A `blocked` or `skipped`
record keeps this gate blocked unless every mapped page is template stock or
doctor carries the evidence forward under the existing preview or page-only
policy. While the gate is blocked, `next` stays
at Polish, `record deploy` refuses without writing, and QA stays blocked.
Any failure is printed by field or gate code
(for example `repair_loop_defect must be null or an object ... (got string)`, or
`polish.evidence_incomplete` with its per-field problems), the command exits
non-zero, and nothing is written. `--dry-run` runs every check and writes
nothing. Like `record setup` and `record build`, it refuses a report that is not
bound to the packet (`docs/build-packet.md`, "Recording stage completion") and
output that changes while it records.

A complete file:

```json
{
  "status": "completed",
  "evidence": {
    "visual_review": {
      "screenshots": ["qa-output/polish/landing-desktop.png", "qa-output/polish/landing-mobile.png"]
    },
    "brand_review": {
      "logo_checked": true,
      "favicon": { "status": "confirmed_non_template" },
      "colors": ["#1f4d3a"],
      "brand_bleed": { "cleared": true }
    },
    "checkout_review": {
      "field_labels": "initial field labels and placeholders are legible on desktop and mobile",
      "phone_alignment": "checked",
      "payment_display": "checked",
      "bump_compare_price_rule": "no equal or no-discount compare price renders"
    },
    "template_residue_review": {
      "next_blue": "not found",
      "starter_favicon": { "status": "confirmed_non_template" },
      "lorem": "not found"
    },
    "commerce_flow_review": "direct-entry package selection reviewed",
    "issues": [],
    "commands": ["next-campaigns-polish", "campaigns-os polish capture"]
  },
  "repair_loop_defect": null
}
```
