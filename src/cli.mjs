import { starterPaletteIsExpected } from "./content-residue.mjs";
import { campaignSpecIdentity, resolveCampaignIdentity, campaignIdentitiesMatch, localSpecIdentityFields } from "./spec-source-identity.mjs";
import { assessDoctorCi, doctorCiEvidenceLines, withDoctorCiReport } from "./doctor/ci.mjs";
import { owedCurrencyReason, owedStages } from "./owed-stages.mjs";
import { createHash, randomUUID } from "node:crypto";
import { resolveDesignFileReferences } from "./design-file-reference.mjs";
import { withDesignSourcePublication, readRecordedDesignSourcePackage } from "./design-source-publication.mjs";
import { createDemo, demoArguments } from "./demo.mjs";
import { afterEditCommand, afterEditExitCode, afterEditTextLines } from "./after-edit.mjs";
import { execFileSync } from "node:child_process";
import {
  chmodSync,
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, extname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { shellToken } from "./shell-token.mjs";
import { declaredOrderBumps, declaredSelectorTiers } from "./commercial-journey.mjs";
import { checkoutPathFrom, entryPages, isCheckoutFlowPage, paymentPageForFunnel, upgradeCampaignSpec } from "../campaign-spec/dist/index.js";
import { diagnosticExport, diagnosticTextLines } from "./diagnostic.mjs";
import { observeProgress, PROGRESS_OBSERVATION } from "./progress-node.mjs";
import { HIDDEN_EAGER_MEDIA_ACTIONS, qaRunCommand, requiredActionText, substitutePacket } from "./gate-actions.mjs";
import { orderPathDepthDriftText, orderPathDepthReconcileAction, orderPathDepthsDisagree, parseOrderPathDepthFlag } from "./proof-policy.mjs";
import { routeMaskedSpecMaterialHash, specMaterialHash, specHashesMatch } from "./spec-identity.mjs";
// The same predicate stage-ledger.mjs judges a mutator's result with, imported
// rather than re-stated so the waive preview and the commit agree by identity.
import { isPlainObject } from "./repo-scan.mjs";
import { applyDerivedAssemblyReportSummary, campaignHandedOff, commitAssemblyReport, QA_GATE_PLACEHOLDER_TEXT_RESIDUE, recordProducerStageOutcome, polishReviewedBuild, qaEverCompleted, qaRestsOnBaseline } from "./stage-ledger.mjs";
import { SESSION_ENDING_DISPOSITIONS, summarizePlaceholderTextGate, summarizePurchaseProof } from "./qa-verdict.mjs";
import { assessRunRecordCloseout, identityMatches, latestMatchingRunRecord, reasonIsRemitRecovery } from "./run-record-closeout.mjs";
import {
  appendFinding,
  buildFinding,
  exportJson as exportFindingsJson,
  exportSummaryMarkdown,
  FINDING_KINDS,
  FINDING_STAGES,
  readJournal,
  resolveJournalPath,
  WORKFLOW_FINDING_SCHEMA,
} from "./findings.mjs";
import {
  assembleRunRecord,
  RUN_RECORD_COMMIT_PATTERN,
  RUN_RECORD_SURFACE_VERSION_PATTERN,
  mintRunId,
  readRunRecordsForTarget,
  resolveRunRecordPath,
  RUN_RECORD_SURFACES,
  validateRunRecord,
  validateRunRecordLifecycle,
  writeRunRecord,
  validateQaVerdictPublish,
} from "./run-record.mjs";
import { formatCauseReportLines, formatCauseTag } from "./finding-cause.mjs";
import {
  announceDefaultOnTelemetry,
  CANONICAL_REMIT_SCOPE,
  normalizeConsentScope,
  promptAndPersistConsent,
  readConfig,
  resolveConfigPath,
  resolveConsent,
  scopedConsentCommand,
  TELEMETRY_ENV_VAR,
  writeConsentConfig,
} from "./consent.mjs";
import {
  ADAPTER_WRAPPER_POLICIES,
  createAdapterDecisions,
  DEFAULT_WRAPPER_POLICY,
  isWrapperPolicy,
} from "./adapter-decision-contract.mjs";
import { markDoctorSidecarStale, writeDoctorSidecar, writeJsonAtomic } from "./doctor-sidecar.mjs";
import { QcAcceptRefusal, buildQcHandoff, parseQcResultRef, planQcAccepts, projectQcAccept, qcAcceptAttribution, qcHandoffTextLines } from "./qc-accept.mjs";
import { loadQcRederivers } from "./qc-check-registry.mjs";
import { fingerprint12, readCurrentQcResults, testOrderCurrenciesForBuild } from "./qc-results.mjs";
import {
  DEFAULT_PACKET_FILENAME,
  RUNTIME_DIR_REL_PATH,
  isRouteComponent,
  campaignSidecarPaths,
  explicitReportPath,
  packetRuntimeRelPath,
  planFunnelWorkspace,
  resolveCampaignWorkspace,
  soleProjectPacket,
  targetRepoFor,
} from "./campaign-workspace.mjs";
import { canonicalPath, sameFile } from "./fs-identity.mjs";
import { DEFAULT_PROXY_BASE, fetchSpecByMapId } from "./spec-fetch.mjs";
import { writeMapSdkPin } from "./map-pin-writeback.mjs";
import { qaVerdictIdentityMatch, discoverQaVerdicts, iterateQaVerdicts, qaVerdictCandidateScore, qaVerdictCandidateTime, qaVerdictPathHints } from "./qa-verdict-discovery.mjs";
import { assertFetchAvailable, assertSecureProxyBase, boundedResponseText, DEFAULT_RUNS_ENDPOINT, describeRemitBaseKind, REMIT_RESULTS, remitRunRecord } from "./remit.mjs";
import {
  aggregateLifecycleForRun,
  appendLifecycleEntry,
  LIFECYCLE_JOURNAL_REL_PATH,
  NOOP_RECORDER,
  readLifecycleJournal,
  REFUSED_INVOCATION,
  refusalSeen,
  refused,
  refusing,
  runWithRefusalScope,
  timeOperatorWait,
} from "./lifecycle.mjs";
import { JOINED_FLAGS, commandNames, optsOutOfRunSession, runInvocation } from "./invocation.mjs";
import {
  clearRunSession,
  findRunSession,
  findStaleRunSession,
  isRunSessionStale,
  isRunSessionTerminal,
  openRunSession,
  sessionBoundTo,
  writeRunSession,
} from "./run-session.mjs";
import { ensureRuntimeStateIgnored } from "./runtime-state-ignore.mjs";
import {
  createSourceHtmlIntake,
  HOST_STRIPPED_CODE,
  parseHostPrefixedRoute,
  publicRouteForPage,
  stripHostPrefixedRoutes,
} from "./source-html-intake.mjs";
import {
  SOURCE_HTML_MANIFEST_REL_PATH,
} from "./source-html-manifest.mjs";
import { crawlSourceAssetPaths } from "./source-asset-crawl.mjs";
import { summarizeCampaignBrief } from "./brief-summary.mjs";
import {
  THEME_POLICIES,
  inspectBrandTheme,
  themeIssueForReport,
  writeThemeArtifacts,
} from "./brand-theme.mjs";
import {
  attachBuiltOutputDoctor,
  createStandardizationReport,
  formatStandardizationReportMarkdown,
} from "./standardization-report.mjs";
import { singleLineDetail, singleLineField, singleLineFragment } from "./text-safety.mjs";
import { derivePackagePin, LOCAL_INVOCATION_PREFIX, localInstallStatus, resolveInvocation } from "./install-mode.mjs";
import {
  campaignRouteRoot,
  normalizePublicRouteSlug,
  intakeRouteRoot,
  specPublicRouteSlug,
  routeSlugIdentity,
  effectiveMapPublicRouteSlug,
} from "./route-identity.mjs";
import {
  PAGE_KIT_BUILD_SUMMARY_CAPTURE_COMMAND,
  readPageKitBuildSummary,
} from "./page-kit-build-summary.mjs";
import {
  isLocalServePacket,
  LOCAL_PROOF_BUILD_COMMAND,
  LOCAL_PROOF_BUILD_ENVIRONMENT,
  LOCAL_PROOF_BUILD_ENVIRONMENT_FIELD,
  LOCAL_PROOF_BUILD_ENVIRONMENT_SCOPE,
  LOCAL_PROOF_NEVER_EDIT_RULE,
  LOCAL_PROOF_PARITY_COMMAND,
  LOCAL_PROOF_RECORD_BUILD_COMMAND,
  LOCAL_PROOF_PARITY_FIELD,
  LOCAL_PROOF_PARITY_SCOPE,
  recordedBuildEnvironment,
  runProductionParityCheck,
} from "./local-proof.mjs";
import {
  templateBrandContractPath,
} from "./template-brand-contract.mjs";
import { defaultCommerceCatalogPath, resolveCommerceCatalog } from "./private-template-source.mjs";
import {
  assessTemplateFreshness,
  defaultSdkSupportPolicy,
  renderTemplateFreshness,
} from "./template-freshness.mjs";
import { isUnresolvedTemplateFamily, resolveTemplateFamilySelection } from "./template-reference.mjs";
import {
  UPSELL_SELECTOR_SCOPE,
} from "./upsell-selector-scope.mjs";
import {
  BUILD_BRIEF_NORMALIZED_REL_PATH,
  BUILD_BRIEF_SCHEMA,
  createCampaignBuildBriefArtifact,
  inferBuildBriefPath,
} from "./build-brief.mjs";
import { briefIntakeBindings, currentPacketInputs, currentSpecMaterial, inputRefreshCommands, inputStamps, specMaterialStamp, stageWriteInputs } from "./input-currency.mjs";
import { prepareBuildStageStatus, priorBriefInputsForIntake } from "./input-refresh.mjs";
import { DESIGN_SOURCE_PACKAGE_REL_PATH } from "./design-source-package.mjs";
import {
  appendDeviation,
  buildRecommendation,
  detectDeviation,
  DEVIATION_JOURNAL_REL_PATH,
  expectedCommandsForStage,
  readDeviations,
} from "./deviation.mjs";
import {
  ASSEMBLY_REPORT_STAGE_KEYS,
  NEXT_STAGE_ORDER,
  NEXT_STAGE_OWNERS,
  stageIsTerminal,
} from "./orchestration-stage-contract.mjs";
import { currentBuildFingerprint, templateStockPolishStage, TEMPLATE_STOCK_POLISH_REASON } from "./polish-gate.mjs";
import {
  assertPolishCaptureBindingUnchanged,
  capturePolishPageLoad,
  createPolishCaptureBinding,
  evaluateRecordedHiddenEagerMediaCheckpoint,
  mergePolishCaptureEvidence,
  planPolishCapture,
} from "./polish-node.mjs";
import { HIDDEN_EAGER_MEDIA_SCOPE, POLISH_CAPTURE_PROBLEM_CODES } from "./polish-page-load.mjs";
import { POLISH_BEACON_RESOURCE_TYPES, captureOrigin, redactCaptureUrl } from "./polish-capture.mjs";
import { SOURCE_PROVENANCE_EXPORTER_CLAIM_CODE, SOURCE_PROVENANCE_SCOPE } from "./doctor/source-provenance.mjs";
import {
  appendCheckpointWaiver,
  createCheckpointRegistry,
  createCheckpointWaiver,
  evaluateCheckpointRegistry,
  validateWaiverAttribution,
} from "./checkpoint-waiver.mjs";
import {
  loadPageKitCampaignEntry,
  PAGE_KIT_CAMPAIGNS_REL_PATH,
  pageKitIgnoresAssetsHtml,
} from "./page-kit-campaign-config.mjs";
import {
  evaluatePageKitStoreProfile,
  PAGE_KIT_STORE_PROFILE_SCOPE,
  storeProfileDemoResidueFields,
} from "./page-kit-store-profile.mjs";
import {
  evaluatePageKitSdkVersion,
  PAGE_KIT_SDK_VERSION_SCOPE,
} from "./page-kit-sdk-version.mjs";
import {
  applyPageKitSync,
  formatSyncValue,
  planPageKitSync,
} from "./page-kit-sync.mjs";
import {
  applySpecDerive,
  formatDeriveValue,
  isPageTreeIgnoredDir,
  isPageTreeIgnoredPath,
  frontmatterScalars,
  pageRouteForFile,
  permalinkRoute,
  planSpecDerive,
} from "./spec-derive.mjs";
import { planCampaignMirrorDerive } from "./spec-derive-campaign.mjs";
import { disabledLiveRead, extractRenderedPackageRefs, liveRefsDisabled, readLiveCampaignForPacket } from "./live-campaign-refs.mjs";
import {
  adminApiBaseForStore,
  normalizeStoreSubdomain,
  parseStoreTokenSource,
  planStoreProfileDerive,
  readStoreProfile,
} from "./spec-derive-store.mjs";
import { ROOT, cmd, asInvocation } from "./install-invocation.mjs";
import { hostedTemplateNeedsUsablePreview, isLocalPreviewPolish } from "./local-preview-policy.mjs";
import {
  requireArg,
  isObject,
  isNonEmptyString,
  optionalString,
  cloneJson,
  readJson,
  readJsonIfExists,
  sha256File,
  relFromDir,
  isLocalAbsolutePath,
  portableArtifactPaths,
  resolveFromFile,
  extractFrontmatterValue,
  addIssue,
} from "./cli-helpers.mjs";
import { resolveCampaignsApiKeySource, describeCampaignKeyRejection } from "./campaigns-api-key.mjs";
import { doctorCommand, doctorBuiltOutput, doctorPacket, readDoctorLiveCampaign } from "./doctor/inspect.mjs";
import {
  PACKET_SCHEMA,
  CONTEXT_SCHEMA,
  REPORT_SCHEMA,
  certifiedTemplateFamilies,
  isCertifiedTemplateFamily,
  LOCAL_SERVE_DEPLOY_TARGET,
  activeSpecPages,
  collectHtmlFiles,
  resolveBrandContract,
  validateAssemblyReport,
} from "./doctor/checks.mjs";
import {
  polishGateRequiresBuild,
  gateIssue,
  pushGateIssue,
  doctorErrorsAreOnlyPolishGate,
  prepareBuildGateIssue,
  addPrepareBuildGateErrors,
  assessPurchaseProofCoverage,
  deployUrlFromReportOutputs,
  readinessStatus,
} from "./doctor/next-step.mjs";

export { derivePackagePin, localInstallStatus };
// Assembly-report warning code for the template-family precedence notice, so
// the stderr line and the report entry can never drift apart.
const TEMPLATE_FAMILY_HINT_OVERRIDDEN = "TEMPLATE_FAMILY_HINT_OVERRIDDEN";

const HELP = `Campaigns OS toolkit
  campaigns-os after-edit --packet <campaign-runtime.build.json> [--yes] [--proxy-base <url>] [--no-live-refs] [--run-qa] [--json]   # record rebuilt output, derive the spec and report evidence owed; --run-qa checks owed pages only. Never builds or places test orders. Exit 2 stopped, otherwise 0 current, 3 owed, 4 unknown. Writes records; use doctor --ci for a read-only assessment.

Usage:
  campaigns-os help
  campaigns-os --version   # print the installed package version; -v is equivalent
  campaigns-os demo --target <new-directory>   # offline inert sample; open landing/index.html; no campaign evidence
  campaigns-os start (--spec <json> | --map-id <id>) (--source <html-dir> [--route <slug>] | --adopt <src/route>) --target <page-kit-dir> --template-family <family>
                     [--brief <yaml|json>] [--proxy-base <url>] [--cached-spec] [--theme-policy <inspect_only|auto|off>]
                     [--wrapper-policy <strip_document_wrappers|preserve_document_wrappers|not_required|unknown>] [--design-manifest <path>]
                     [--allow-uncertified-template "<reason>"] [--order-path-depth <off|common|full>]
                     [--deploy-target <target>] [--preview-url <url>] [--production-url <url>] [--no-run-session] [--force]   # --force overwrites an assembly report that carries stage evidence (destructive; prints the cleared stage keys) and regenerates a stale Design Source Package an earlier intake synthesized and nobody changed; with --out naming another route's packet it replaces that funnel (renaming its route)
  campaigns-os prepare-build (--spec <json> | --map-id <id>) (--source <html-dir> [--route <slug>] | --adopt <src/route>) --target <page-kit-dir> --template-family <family>
                             [--brief <yaml|json>] [--proxy-base <url>] [--cached-spec] [--theme-policy <inspect_only|auto|off>]
                             [--wrapper-policy <strip_document_wrappers|preserve_document_wrappers|not_required|unknown>] [--design-manifest <path>]
                             [--allow-uncertified-template "<reason>"] [--order-path-depth <off|common|full>]
                             [--deploy-target <target>] [--preview-url <url>] [--production-url <url>] [--no-run-session] [--force]
  campaigns-os build (--spec <json> | --map-id <id>) (--source <html-dir> [--route <slug>] | --adopt <src/route>) --target <page-kit-dir> --template-family <family>
                     # --route binds the Map to a served route; --public-route-slug is the same flag. --adopt reads route and source from <target>/src/<route>/ holding page files and declares built first: built pages are the design source; nothing is compared to a design (all three intake commands).
                     [--brief <yaml|json>] [--proxy-base <url>] [--cached-spec] [--theme-policy <inspect_only|auto|off>]
                     [--wrapper-policy <strip_document_wrappers|preserve_document_wrappers|not_required|unknown>] [--design-manifest <path>]
                     [--allow-uncertified-template "<reason>"] [--order-path-depth <off|common|full>]
                     [--deploy-target <target>] [--preview-url <url>] [--production-url <url>] [--no-run-session] [--force]   # intake alias for prepare-build + doctor
  campaigns-os doctor --packet <campaign-runtime.build.json> [--context <json>] [--report <json>] [--strip-paths] [--write] [--no-write] [--doctor-out <path>] [--proxy-base <url>] [--no-live-refs] [--ci] [--json]   # inspection by default; --doctor-out requires --write; --no-write wins. --ci: Markdown (or JSON ci object), exits 0 current / 3 owed / 4 unknown / 2 packet usage error; other doctor errors do not affect the CI exit. Without --ci: 0 ok / 2 errors. When the packet's built _site/<route>/ exists and a public Campaigns API key resolves (packet, its local CampaignSpec, or the declared campaign-key env var), doctor makes one read-only GET of {proxy-base}/api/campaign under X-Campaign-Key to check each built page's shipping and package refs against the live campaign, and warns when the CampaignSpec's mirrored prices, product fields, recurring terms or offers differ from it (fix with spec derive); --proxy-base overrides the canonical proxy (https, or a loopback host over http). --no-live-refs skips the read and records not_run with reason disabled. No key, no built page, or a failed read records derived.live_campaign_refs as not_run with its reason. Only doctor and qa run make this read; other commands that run doctor record not_read
  campaigns-os doctor --built <page-kit-target-repo> --family <family> [--slug <slug>] [--base-url <url>] [--emit-packet [path]] [--map-id <id>] [--proxy-base <url>] [--cached-spec] [--json]   # L7: doctor a local built _site/ with no Build Packet. --emit-packet --map-id fetches and caches the saved Map; --cached-spec reuses it. Without --emit-packet, --map-id labels only and never fetches. --base-url is not fetched; it fills deploy.preview_url (check served pages with qa run --site)
  campaigns-os bundle check --packet <campaign-runtime.build.json> [--require-qa] [--json]   # validate the canonical migration/readback JSON bundle; never substitutes markdown
  campaigns-os sdk storage-check --target <git-root> --target-sdk <x.y.z> --manifest <SDK-manifest.json> --scope <dir,file> [--exclude <dir,file>] [--json]
  campaigns-os sdk repin --target <static-campaign-repo> [--target-sdk <x.y.z>] [--apply] [--json]   # rewrite the version segment of each semver-pinned Campaign Cart loader.js / campaign-cart.css URL (the references standardize's scan finds, @vX.Y.Z or @X.Y.Z) below the target, default the SDK support policy's preferred_minimum; @latest, @main, commit and prerelease refs, and pins at or above the target, are reported and left alone. Preview by default (path:line, old -> new URL, nothing written); --apply writes the files and a change record at .campaign-runtime/sdk-repin.json (campaigns-os-sdk-repin/v0: files touched, reference count, from/to versions) a Run Record can cite. A repo with _data/campaigns.json is refused (exit 2): page-kit sync owns that pin
  campaigns-os standardize --target <campaign-repo> [--family <family>] [--slug <slug>] [--sdk-support-policy <path.json>] [--field-contract <path.json>] [--no-doctor] [--json]
  campaigns-os theme inspect --packet <campaign-runtime.build.json> [--context <json>] [--theme-policy <inspect_only|auto|off>] [--json]
  campaigns-os theme generate --packet <campaign-runtime.build.json> [--context <json>] [--out-dir <dir>] [--force] [--json]
  campaigns-os theme waive --packet <campaign-runtime.build.json> --reason "<why>" --waived-by "<named human>" [--expires-at <ISO>] [--report <json>] [--dry-run] [--json]   # record an explicit theme-gate waiver on the assembly report; placeholders such as "operator" are refused. --dry-run validates the same way and prints the waiver it would write, without touching the report
  campaigns-os checkpoint waive --packet <campaign-runtime.build.json> --gate <checkpoint-id> [--page <page_id>] --reason "<why>" --waived-by "<named human>" [--expires-at <ISO>] [--review-condition "<trigger>"] [--report <json>] [--dry-run] [--json]   # one bound is required; registered gates: page_kit.store_profile, page_kit.sdk_version, polish.hidden_eager_media, built_output.upsell_selector_scope, source_html.producer_provenance (per page: --page <page_id> is required, for a Figma-typed page whose approved source is hand-written HTML). --dry-run runs every check (named human, bounds, registered and waivable gate) and prints the waiver it would write, without touching the report
  campaigns-os checkpoint accept --packet <campaign-runtime.build.json> --result <result_id>@<fingerprint12> [--result ...] --reason "<the operator's reason>" --accepted-by "<named human>" [--expires-at <ISO>] [--review-condition "<trigger>"] [--report <json>] [--dry-run] [--json]   # record the operator's accept of a measured QC warning, as the QC handoff of next prints it; changes no readiness and lapses when the measured state or the build changes. --dry-run runs every check and prints the accepts it would record, without touching the report
  campaigns-os page-kit sync --packet <campaign-runtime.build.json> [--dry-run] [--json]   # write the CampaignSpec's Store Profile fields (campaign.store_*) and SDK pin (global_config.sdk_version, runtime.sdk_version alias) into the target's _data/campaigns.json entry for the packet's route, printing a field-by-field diff; the recovery for a doctor blocked on page_kit.store_profile / page_kit.sdk_version after a fresh scaffold. Writes only those ten fields, only from usable spec values (a bad pin, a non-http URL, a non-tel: phone URI or the demo value itself is reported as not synced, status PARTIAL); exit 2 when the entry or the spec is missing, or the spec identifies another campaign.
  campaigns-os spec fetch --packet <campaign-runtime.build.json> [--proxy-base <url>] [--json]   # restore a saved-Map packet's CampaignSpec to spec.local_path on a checkout that does not have it, then commit it. Sends one GET of {proxy-base}/api/spec/<map-id>. A copy already on disk is never replaced and nothing is sent, because it can hold spec derive edits the Map does not. Takes fetched-specs/ out of an older managed .gitignore block so the file can be committed. Reports whether the content matches the records (bound: matches, differs or unknown); differs means doctor will show build, Polish and QA owed. Exit 2 when the packet is not a saved-Map packet, the Map returns another campaign's spec, or the fetch fails.
  campaigns-os spec derive --packet <campaign-runtime.build.json> [--dry-run] [--json] [--report <json>] [--no-live-refs] [--from-store <subdomain> [--store-token-source env:<VAR>]] [--write-map] [--proxy-base <url>]   # write the fields the target repo already states into the packet's local CampaignSpec (spec.local_path): the SDK pin from _data/campaigns.json[<route>].sdk_version (global_config.sdk_version, and the runtime.sdk_version alias when declared), each page's page_url from the page tree under src/<route>/ (filename or permalink), and the analytics ids the entry carries (gtm_id -> analytics.providers.gtm.containerId, fb_pixel_id -> analytics.providers.facebook.pixelId, and each starter-template vendor's id key, such as ga4_id or triplewhale_name -> analytics.vendors.<vendor>.id); prints a field-by-field before -> after diff and writes nothing else. On a handed-off campaign (deploy or QA completed, now or in the stage's history) the page tree also adds pages (a file with a page-kit page_type no spec page binds; id from the file name, appended to the funnel, routing from its next_url/decline_url/next_step frontmatter) and removes pages (one whose built file the packet named is gone), matched by page id; page order is reported as not derived. When the packet's built _site/<route>/ exists and a public Campaigns API key resolves, it also makes the one read-only GET of {proxy-base}/api/campaign doctor makes and refreshes the fields the spec mirrors from the Campaigns App (each page package's name, price, product, variant and availability; the offer records and each page's offer copies; live offers missing from offers[] are added) — a price is never written from the repo; --no-live-refs sends nothing and leaves those fields as they are; --proxy-base names the proxy. Otherwise repo-derived fields only; --from-store <subdomain> (the <store> of <store>.29next.store) also reads through campaigns-os login gateway credentials (--store-token-source env:<VAR> explicitly selects the warned break-glass Admin path; a token never goes on the command line) and writes the nine campaign.store_* Store Profile fields: store_name and store_url (primary domain) and store_phone/store_phone_tel from GET /store/, and store_terms/privacy/contact/returns/shipping as https://<primary domain>/<slug>/ from the one storefront page (GET /pages/) whose slug or title names each policy; an empty store field, no page or several never empties the spec's value. A field the repo or store cannot state (a scaffold's seeded pin, an unbound page, an empty or malformed id, an active page_kit.sdk_version waiver, an empty store field, an unbound policy page) is reported as not derived, status PARTIAL; exit 2 when the packet, the spec or the target entry is missing, the spec identifies another campaign, or the store cannot be read (credential missing, 401/403, no such store, unreachable). --write-map also records the derived pin into the saved Map's Build hints (Campaign Cart SDK version) through the proxy Worker (PUT /api/maps/<spec.map_id> under X-Campaign-Key, the packet's Campaigns API key, with the Map's spec_hash as the X-Spec-Hash precondition): written when the Map declares no pin or one behind the repo, unchanged when equal, refused (warning, exit 0) when the Map pin is ahead or cannot be ordered, failed (error, exit 2) when the key is missing or mismatched, the Map is gone, was saved in between, or the proxy refuses the body; the write is recorded on the Assembly Report evidence[] and in the result's map object. --proxy-base overrides the canonical proxy (https, or a loopback host over http); --dry-run reads the Map and reports would_write without a PUT.
  campaigns-os page-kit parity --packet <campaign-runtime.build.json> [--report <json>] [--json]   # local proof mode (deploy.target local-serve): render the current source in development and production through the target's page-kit into temp dirs, assert the served _site/ is the current development render and that production differs from it only in environment-gated output (same page set, same route slugs, same Campaign Cart pin and next-api-key); records stages.assembly.evidence.local_proof.production_parity, which doctor reads as local_proof.production_parity. Exit 2 on a non-gated difference.
  campaigns-os polish capture --packet <campaign-runtime.build.json> --base-url <url> [--report <json>] [--headed] [--auth-cookie <cookie>] [--json]
  campaigns-os record brief --packet <campaign-runtime.build.json> [--brief <yaml|json>] [--context <json>] [--report <json>] [--dry-run] [--json]
  campaigns-os record spec --packet <campaign-runtime.build.json> [--context <json>] [--report <json>] [--dry-run] [--json]
  campaigns-os record setup --packet <campaign-runtime.build.json> [--context <json>] [--report <json>] [--dry-run] [--json]   # record setup complete once the campaign output directory exists: Build Context scaffold.required=false and stages.setup completed, validated against their schemas before either is written
  campaigns-os record build --packet <campaign-runtime.build.json> [--build-environment <development|production>] [--adapter-decision <key>=<value>[,<key>=<value>...]] [--context <json>] [--report <json>] [--dry-run] [--json]   # after page-kit build: records scalar adapter decisions on the Assembly Report (all pairs in one flag; a repeated flag keeps only the last), stamps stages.assembly.build_fingerprint from doctor's derived.build_output_fingerprint.value (and the Design Source Package material fingerprint when present), and makes Polish required unless its evidence is bound to this output; --build-environment records stages.assembly.evidence.build_environment (local proof mode records development)
  campaigns-os record baseline --packet <campaign-runtime.build.json> --accepted-by "<named person>" --reason "<why>" [--context <json>] [--report <json>] [--dry-run] [--json]   # one time per funnel, for a handed-off funnel whose records predate markup hashes (before 1.62.0) and whose last QA completed: accept the recorded build as the starting point without testing it, so a later page-only change owes QA on that page alone. Polish and QA read baseline_accepted, never completed, and what they held moves to history. A commerce-affecting change still owes the full stages. Run record build first. Writes the Assembly Report.
  campaigns-os record polish --packet <campaign-runtime.build.json> --evidence <polish-evidence.json> [--context <json>] [--report <json>] [--dry-run] [--json]   # after polish capture: stages.polish from the file's status (completed, completed_with_warnings, blocked with blockers, or skipped with skip_reason), evidence and optional repair_loop_defect, bound to doctor's current fingerprint; a completed status is refused, writing nothing, unless the polish gate doctor evaluates would pass. --dry-run runs every check and writes nothing
  campaigns-os record theme --packet <campaign-runtime.build.json> [--context <json>] [--report <json>] [--dry-run] [--json]   # after the brand layer is linked and build is recorded: report.theme becomes applied with load_order after-next-core, css_path, commerce_pages and per-page evidence, only when each built commerce page that loads next-core.css loads brand-theme.css (or checkout-brand.css) after it and at least one does; a page loading neither is left out as the design's own markup; refused, writing nothing, otherwise. --dry-run runs every check and writes nothing
  campaigns-os record deploy --packet <campaign-runtime.build.json> --base-url <served url> [--context <json>] [--report <json>] [--dry-run] [--json]   # a served deploy after polish is recorded: GETs every built page under the URL (the campaign route root), then records deploy.preview_url on the packet and stages.deploy completed with the URL in outputs and the build fingerprint it probed (a later record build of other output makes deploy required again). A local-serve packet takes a loopback URL and each page must answer 2xx; any other deploy target takes an https URL (plain http only on a loopback host), each page must answer 200, and every script and stylesheet the built pages load from that origin must be served byte-identical (sha256) to the built output (HTML is not compared). Refused, writing nothing, when the URL breaks those rules or is not the route root, a page does not answer, a served asset differs or is missing, the build changed since it was recorded, or doctor's theme or Polish gate is blocked. --dry-run runs every check, the requests included, and writes nothing
  campaigns-os readback <target-repo-root> [--json] [--packet <path>] [--doctor <path>] [--context <path>] [--report <path>] [--qa-verdict <path>] [--findings <path>]   # read-only projection of one run's emitted artifacts (packet, doctor output, build context, assembly report, QA verdict, findings export): artifact states, per-artifact freshness against the checkout's HEAD reflog, doctor warning grouping, skip cascades and cross-artifact divergences. Writes nothing, starts no process, touches no network, and records no lifecycle entry; --json emits one campaigns-os-readback/v2 object (docs/readback.md). Exit 2 for a missing target root or a Build Packet set freshness cannot single out.
  campaigns-os readback --example [--json]                                # project the bundled synthetic sample; freshness is not computable for it by design
  campaigns-os validate-assembly-report --report <json> [--json]
  campaigns-os install-skills [--platform <claude|codex|agents|all>] [--target <skills-dir>] [--dry-run] [--json]
  campaigns-os tooling setup --target <campaign-directory> [--platform claude] [--dry-run] [--json]   # after installing the pinned project dependencies, install skills, connect Claude's context and install the QA browser; preserve existing pages and instructions, then restart the agent
  campaigns-os login [--store <subdomain>]
  campaigns-os logout [--store <subdomain>]
  campaigns-os tooling status [--platform <claude|codex|agents|all>] [--target <skills-dir>] [--skills-revision <bundle-revision|skill-id@version>] [--packet <campaign-runtime.build.json>] [--force] [--json]   # install-mode, git, skill freshness, and local gateway login/store/expiry/reported version. --skills-revision checks the bundle revision the skill you loaded states on its first body line (or that one skill's <skill-id>@<version>) against the bundle THIS CLI ships: revision_check is match, mismatch or unchecked, and a mismatch prints the full status and exits 2 because skill text already in context cannot be refreshed by re-running — start a fresh session. The pin check reports one executable per project: the project pin first — the first exact spec for this package (x.y.z, =x.y.z or vx.y.z) on the walk up from the nearest package.json, devDependencies then dependencies in each, entering a workspace root and stopping there, never peerDependencies or optionalDependencies — then the Build Packet's campaigns_os_version (the project's campaign-runtime.build.json, or --packet <path>); the Pin: line names the key and manifest (or packet) each version came from; pin.status is match, stale_pin (the pin is not the running version), conflicting_pin (the two sources disagree) or unpinned (neither, or only a range; exit 0). stale_pin and conflicting_pin exit 2 with the file to change; --force (bare) overrides them, is reported as pin.forced and lands on the lifecycle journal entry. See docs/skills-revision.md
  campaigns-os tooling diagnose [--packet <packet>] [--platform <claude|codex|agents|all>] [--json]   # read-only redacted support summary
  campaigns-os install-agent-context --target <page-kit-dir> [--dry-run] [--json]
  campaigns-os next [${NEXT_STAGE_ORDER.join("|")}] --packet <json> [--no-write] [--no-remit] [--proxy-base <url>] [--json]   # no stage self-decides; returns gates[] + next_actions[] alongside the prompt
  campaigns-os next setup --packet <json> [--context <json>] [--report <json>] [--json]
  campaigns-os next build --packet <json> [--context <json>] [--report <json>] [--json]
  campaigns-os next polish --packet <json> --report <json> [--json]
  campaigns-os next deploy --packet <json> --report <json> [--json]
  campaigns-os next qa --packet <json> --report <json> [--json]
  campaigns-os qa resolve --packet <json> [--base-url <url>] [--no-probe] [--probe-timeout-ms <ms>] [--json]   # probes the derived entry URLs; a dead route set reports routes_unresolved, an unprobed one ready_unprobed
  campaigns-os qa run --packet <json> [--base-url <url>] [--currency <code>] [--page <page_id>]... [--browser] [--test-order <mode>] [--select-package <ref[:qty],...>] [--apply-coupon <code>] [--test-email <email>] [--test-country <code> --test-address1 <line> --test-city <city> --test-province <code> --test-postal <code>] [--vendor-beacons live] [--no-post-verdict] [--no-remit] [--no-live-refs] [--output-dir <dir>] [--json]
  campaigns-os qa promote --packet <json> --verdict <full-verdict.json> [--json]   # project one explicit qa-output verdict to the committed .campaign-runtime/qa-verdict.json sidecar
  campaigns-os qa publish --packet <json> [--verdict <full-verdict.json>] [--republish] [--proxy-base <url>] [--dry-run] [--json]   # post an already-stored verdict (the sidecar's run, or --verdict) to the QA portal without a re-run or an order; refuses a stale spec_hash or an already-published verdict. --dry-run runs every one of those refusal checks and prints what would be posted (endpoint, verdict run id, payload bytes) without the POST
  campaigns-os qa policy set --packet <json> [--allowed-domains-confirmed true|false] [--deploy-target <target>] [--preview-url <url>] [--production-url <url>] [--order-path-depth <off|common|full>] [--json]   # --order-path-depth writes qa.proof_policy.order_path_depth and refreshes the assembly report's proof_policy mirror
  campaigns-os findings add --stage <stage> --kind <kind> --summary <text> [--details <text>] [--packet <json>] [--journal <path>] [--run-id <id>] [...context flags]
  campaigns-os findings harvest --packet <json> [--context <json>] [--report <json>] [--journal <path>] [--run-id <id>] [--write] [--json]
  campaigns-os findings list [--packet <json>] [--journal <path>] [--json]
  campaigns-os findings export [--summary | --json] [--packet <json>] [--journal <path>]
  campaigns-os run-record --packet <json> [--context <json>] [--report <json>] [--qa-verdict <path>] [--run-id <id>] [--new-run] [--journal <path>] [--lifecycle-journal <path>] [--surfaces <a,b>] [--primary-surface <s>] [--surface-confidence <text>] [--proxy-base <url>] [--no-remit] [--no-write] [--dry-run] [--list] [--json]
    run_id: --run-id > the active run session > the most recent Run Record for this packet's campaign (re-emitted in place; a remitted one is left as written) > freshly minted. --new-run always mints; --list prints the run ids on disk for this packet (id, created_at, remit state, path) and, like --no-write, writes and sends nothing.
    --dry-run assembles the record and prints it (with --json: dry_run, would_write, would_remit), then writes no file and sends nothing — where --no-write skips the assembly's reads too. Combining them is allowed and still writes nothing. \`run end --dry-run\` hands the flag on to run-record and leaves the run session open, so the close can still be made for real afterwards.

  Commands other than login, logout, demo, and tooling diagnose accept [--lifecycle-journal <path>] (or env CAMPAIGNS_OS_LIFECYCLE_LOG) to append a command-lifecycle entry (command, argv shape, exit status, timing) for the run; pair with --run-id so run-record can embed it.
    --no-write suppresses that append for every command, however the journal was selected (flag, env, or the active run session); a refused invocation (unknown command, an unknown subcommand refused before its handler runs, or a flag the command refuses up front) and \`run status\` never append one at all.
    A refused invocation writes no file of its own. One effect still precedes argument refusal: \`start\`, \`prepare-build\`, \`build\`, \`run start\` and \`run end\` close out a STALE run session at the root they are about to act on (Run Record assembled and remitted under the usual consent, session file cleared) before argv is refused — a declared effect of those commands. --no-write suppresses that closeout too, so a --no-write invocation leaves the target byte-identical; a --flag=value token, which every command refuses, skips it as well.
  campaigns-os telemetry status|on [--proxy-base <url>] [--json]   # machine-level Run Telemetry consent (gates remit only; capture is always local). \`on\` records consent for ONE endpoint: the canonical NEXT endpoint by default, or the --proxy-base you name (a loopback or staging receiver); \`status\` reports the stored scope and checks it against the canonical endpoint or the --proxy-base you name
  campaigns-os telemetry off [--json]                                  # turn remit off for every endpoint (takes no --proxy-base)
  campaigns-os telemetry list [--packet <json> | --admin-key-env <VAR>] [--since <ISO>] [--package <v>] [--surface <s>] [--limit <n>] [--proxy-base <url>] [--trust-proxy-base] [--json]   # read stored Run Records: tenant scope via the packet's campaign key, or cross-tenant via the ops admin key (default env CAMPAIGN_OPS_ADMIN_KEY). --proxy-base must be https unless it is a loopback host (allowed over http, with a warning that the credential is in clear).
  campaigns-os run start [--packet <json>] [--run-id <id>] [--lifecycle-journal <path>] [--force] [--json]   # begin an ambient run session: one run_id + journal auto-shared by every command, no per-command flags; with --packet the session lives in the packet's target repo, whatever the cwd
  campaigns-os run status [--json]                                 # active session + incomplete stages + deviation count + exact next command; read-only — it never sweeps and never journals
  campaigns-os run end [--packet <json>] [--no-remit] [--no-write] [--proxy-base <url>] [--json]   # assemble the aggregated Run Record for the session, then clear it (also closes out a stale session at cwd); --proxy-base is handed to run-record, so the session record remits to that receiver under the consent scoped to it

  Gates: when theme inspect finds a generatable brand theme and the campaign ships commerce pages, \`next polish|deploy|qa\` and \`qa run\` BLOCK until the brand layer is applied after next-core.css or explicitly waived (recorded: \`theme waive --packet <p> --reason "<why>" --waived-by "<named human>"\`; one-run ephemeral: \`qa run --theme-waive "<reason>"\`).
  Commercial parity: \`qa run\` automatically compares contract-governed authored price/cadence/voucher claims with fresh \`/api/price-preview\` evidence; no extra catalog flag is required.
  Local proof mode: under deploy.target local-serve the build stage renders the DEVELOPMENT environment (\`CPK_ENV=development npx campaign-build --json > .campaign-runtime/page-kit-build-summary.json\`, recorded as stages.assembly.evidence.build_environment) into _site/, and polish capture, browser QA and typed-card orders run against that served output; starter templates gate every vendor loader on the environment, and a production build's protocol-relative loaders (//host/...) fail over a plain-HTTP local serve. \`page-kit parity\` then proves the pin on the production render before commit; the PR preview is the second check. The toolkit never proposes editing a generated include to make a local capture pass.
  Wrapper policy: \`start\`/\`prepare-build\`/\`build\` seed source_html.adapter_contract.wrapper_policy from --wrapper-policy, else the source-html manifest's wrapper_policy key, else strip_document_wrappers. Selecting preserve_document_wrappers reports source_html.prep.document_wrapper as a warning instead of blocking, so raw-HTML source can be handed over without a wrapper-stripping pass (docs/source-adapters.md).
  Design manifest: \`start\`/\`prepare-build\`/\`build\` read the source-html manifest from <source>/.campaigns-os/source-html-manifest.json; --design-manifest <path> reads it from anywhere else instead (a read-only source root keeps its proof and skip declarations in a file the operator owns). pages[].path stays relative to --source. Doctor re-reads the manifest the Design Source Package recorded.
  Template-stock pages: a page declared out of source scope (manifest skip_reason, or CampaignSpec build_scope.mode "partial") is template stock — its assembly decision carries template_stock: true and the locked family, intake demands no design source for it, and materialising a stock page requires explicit per-page operator opt-in (docs/design-source-package.md "Template-stock pages").
  Certified templates: \`start\`/\`prepare-build\` only accept template families with a commerce-catalog entry AND a brand contract; anything else needs --allow-uncertified-template "<reason>" (recorded on the packet; deterministic assembly, residue QA, and pricing contracts will not cover the build).
  Ambient telemetry: \`start\`/\`prepare-build\` auto-open the run session in the target repo (opt out per-run with --no-run-session). A blocked \`qa run\` records its attempt and keeps the session open for repair; a ready verdict auto-assembles the Run Record with every attempt and clears the session. A session idle for 12h is stale: the next \`start\`/\`prepare-build\`/\`build\` at that target (or \`run start\`/\`run end\` with its --packet, or at cwd) closes it out — Run Record assembled and remitted under consent — before opening a new one. Remit sends the packet's Campaigns API key as X-Campaign-Key so the record lands in your tenant scope; read it back with \`campaigns-os telemetry list --packet <json>\`. Run Telemetry remit to the canonical NEXT endpoint is ON by default — disable with \`campaigns-os telemetry off\`, CAMPAIGNS_OS_TELEMETRY=off, or per-run --no-remit. Capture is always local.
  Deviations: with an active run session, pipeline-advancing commands that don't match the last \`next\` recommendation are recorded to .campaign-runtime/agent-deviations.jsonl; declare intent with --deviation-reason "<why>".

Examples:
  npm run campaigns-os -- start \\
    --spec examples/campaignspec.v42.basic.json \\
    --source examples/source-html \\
    --target examples/target-page-kit \\
    --template-family olympus

  # Fetch the spec straight from the Map Builder by Map ID (KV is source of truth):
  npm run campaigns-os -- start \\
    --map-id veyra-v1-knp4 \\
    --source examples/source-html \\
    --target examples/target-page-kit \\
    --template-family olympus

  npm run campaigns-os -- doctor --packet examples/build-packet.basic.json --json

  npm run campaigns-os -- theme inspect --packet examples/build-packet.basic.json --json

  npm run campaigns-os -- standardize --target examples/target-page-kit --json
`;

// `refused()`, its `REFUSED_INVOCATION` tag, and the `refusalSeen()` /
// `runWithRefusalScope()` accessors live in lifecycle.mjs — see the contract
// there.
// Command modules raise refusals too (`qa`'s unknown subcommand) and cli.mjs
// imports them, so the factory has to sit below both.

// Top-level commands the CLI dispatches, used to offer a did-you-mean
// suggestion on a typo instead of a bare "Unknown command". These are the
// commands the invocation declaration names (src/invocation.mjs), memoized on
// first use; src/invocation.test.mjs checks that dispatch() branches on
// exactly those names, so the list cannot drift from the branches.
let knownCommandsCache = null;
export function knownCommands() {
  if (knownCommandsCache) return knownCommandsCache;
  knownCommandsCache = commandNames();
  return knownCommandsCache;
}

// Levenshtein distance, capped use: only for a single short token at error
// time, so the naive O(n*m) implementation is fine.
function editDistance(a, b) {
  const rows = a.length + 1;
  const cols = b.length + 1;
  const dist = Array.from({ length: rows }, () => new Array(cols).fill(0));
  for (let i = 0; i < rows; i += 1) dist[i][0] = i;
  for (let j = 0; j < cols; j += 1) dist[0][j] = j;
  for (let i = 1; i < rows; i += 1) {
    for (let j = 1; j < cols; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dist[i][j] = Math.min(dist[i - 1][j] + 1, dist[i][j - 1] + 1, dist[i - 1][j - 1] + cost);
    }
  }
  return dist[rows - 1][cols - 1];
}

// Nearest known command within a small edit budget, or null when nothing is
// close enough to be a confident suggestion.
function closestCommand(input) {
  // Case-insensitive: commands are all lowercase, so `Doctor` should still
  // match `doctor` by intent, not by accident.
  const needle = input.toLowerCase();
  let best = null;
  let bestDistance = Infinity;
  for (const candidate of knownCommands()) {
    const distance = editDistance(needle, candidate.toLowerCase());
    if (distance < bestDistance) {
      best = candidate;
      bestDistance = distance;
    }
  }
  // Tighter budget for shorter inputs: a 2-char budget on a 2-char typo would
  // confidently mis-suggest (e.g. `dr` -> `qa`, distance 2). Scale the allowed
  // edits with length so suggestions stay high-confidence.
  const len = needle.length;
  const budget = len <= 3 ? 1 : len <= 6 ? 2 : 3;
  return bestDistance <= budget ? best : null;
}

// Which of the steps below run for an invocation, and in what order, is
// invocation policy: src/invocation.mjs owns it and main() only hands over the
// mechanisms. The raw argv rides along for the handlers that must see it
// (authentication, and the two raw-token validators).
// `qcStandIns` is the in-process QC stand-in override the QC tests pass
// (src/qc-test-factories.mjs). The bin entry point never passes it, and no
// flag, environment variable or file can supply one.
export async function main(argv, { authentication, qcStandIns } = {}) {
  // Global version flags bypass invocation policy, including session reads and
  // lifecycle capture, just as help bypasses campaign effects.
  if (argv[0] === "--version" || argv[0] === "-v") {
    console.log(packageVersion());
    return;
  }
  return withDoctorCiReport(parseArgs(argv), (args) => runInvocation(args, {
    dispatch: (command, args, context) => {
      refuseJoinedFlag(args);
      return dispatch(command, args, { ...context, argv, authentication, qcStandIns });
    },
    closeOutStaleRunSessions,
    ambientRunSession,
    lifecycleIdentity,
    persistLifecycle: persistLifecycleIfRequested,
    autoEndAfterQa: autoEndRunSessionAfterTerminalQa,
  }));
}

// The lifecycle entry's identity (T6): its argv shape and its run_id. Ambient
// run session (Tier 3): when `run start` is active, every command shares its
// run_id WITHOUT --run-id. Explicit --run-id still wins. The session is
// resolved ONCE per invocation and threaded through dispatch + persistence so
// the run_id a command is tagged with and the journal it writes to come from a
// single read (no TOCTOU skew if the session changes mid-run).
function lifecycleIdentity(args, ambient) {
  return {
    argvShape: argvShape(args),
    runId: optionalString(args["run-id"]) || ambient?.session?.run_id || null,
  };
}

function ambientRunSession(args = {}) {
  try {
    const cwdSession = findRunSession(process.cwd());
    const packetArg = optionalString(args.packet);
    if (!packetArg) return cwdSession;

    const packetPath = canonicalPath(packetArg);
    const candidateRoots = new Set([dirname(packetPath)]);
    try {
      const packet = readJson(packetPath);
      const targetRepo = resolveFromFile(packetPath, packet.assembly?.target_repo);
      if (targetRepo) candidateRoots.add(targetRepo);
    } catch {
      // The command itself owns malformed/missing packet diagnostics. Session
      // selection can still use the packet's containing project when present.
    }

    const targetSessions = [];
    for (const root of candidateRoots) {
      const found = findRunSession(root);
      if (found && !targetSessions.some((entry) => sameFile(entry.path, found.path))) targetSessions.push(found);
    }
    if (targetSessions.length > 1) {
      throw new Error(`Conflicting active run sessions resolve from packet ${packetPath}: ${targetSessions.map((entry) => entry.session.run_id).join(", ")}. End the stale or wrong session before continuing.`);
    }
    const targetSession = targetSessions[0] || null;
    const binding = targetSession ? sessionBoundTo(targetSession.session, packetPath) : null;
    if (binding && !binding.same) {
      throw new Error(`Conflicting active run session ${targetSession.session.run_id} is bound to ${binding.boundPacket}, not packet ${packetPath}. End it before continuing.`);
    }
    if (cwdSession && targetSession && !sameFile(cwdSession.path, targetSession.path)) {
      throw new Error(`Conflicting active run sessions: cwd selects ${cwdSession.session.run_id}, while packet ${packetPath} selects ${targetSession.session.run_id}. End the wrong session before continuing.`);
    }
    if (cwdSession && !targetSession) {
      throw new Error(`Conflicting active run session: cwd selects ${cwdSession.session.run_id}, but packet ${packetPath} has no matching active target session. Run the command from the packet target, start its session, or end the cwd session.`);
    }
    return targetSession;
  } catch (error) {
    if (/Conflicting active run session/i.test(String(error?.message || ""))) throw error;
    return null;
  }
}


// Telemetry is ambient by default: `start`/`prepare-build` open the run
// session themselves (in the TARGET repo, where the build happens), arm the
// initial recommendation for deviation telemetry, and tell the operator how
// to finish. The dogfood evidence demanded this: agents reliably run the
// entry point and skip the bookkeeping, so the bookkeeping cannot depend on
// them. `--no-run-session` opts a run out (CI fixtures, throwaway runs);
// an already-active session is never replaced. The session lands on the
// caller-supplied --target (the directory the operator named), never a path
// derived from packet location, so an overridden packet path cannot split
// the session from the build.
function autoStartRunSession(prepareResult, args, ambient, sessionHolder) {
  if (optsOutOfRunSession(args) || ambient) return null;
  try {
    const packetPath = prepareResult?.packetPath;
    const targetRepo = optionalString(args.target) ? resolve(args.target) : null;
    if (!packetPath || !targetRepo) return null;
    // A repeated start against a target whose session is already open joins
    // that session rather than opening a second one. `start` has no --packet,
    // so main() could only find a session by cwd; a re-run from anywhere else
    // used to resolve no session and its lifecycle entry was never written,
    // which left the journal with the first blocked start and none of the
    // retries, including the one that produced the packet every later stage
    // used. Join only when the session is bound to this packet (or to none);
    // a session bound elsewhere is a conflict for the operator to end, not
    // something to write into silently.
    const opened = openRunSession(targetRepo, {
      packet: resolve(packetPath),
      lastRecommendation: buildRecommendation({
        stage: "doctor",
        status: "ready",
        expectedCommands: ["start", "prepare-build", "theme"],
      }),
      join: true,
    });
    if (!opened.found) {
      const runId = singleLineField(opened.existing.session?.run_id, "(unnamed)");
      process.stderr.write(`[campaigns-os] run session ${runId} is bound to ${singleLineField(opened.binding.boundPacket)}, not this packet; not joined (this command's lifecycle entry is not recorded). End it with \`campaigns-os run end\` or run from its packet.\n`);
      return null;
    }
    const runId = singleLineField(opened.found.session?.run_id, "(unnamed)");
    if (sessionHolder) {
      sessionHolder.current = opened.found;
      sessionHolder[opened.joined ? "adopted" : "autoStarted"] = true;
    }
    process.stderr.write(opened.joined
      ? `[campaigns-os] Run session ${runId} joined (already open for ${singleLineField(targetRepo)}; run telemetry is ambient).\n`
      : `[campaigns-os] Run session ${runId} started automatically (run telemetry is ambient; finish with \`campaigns-os run end\`, opt out per-run with --no-run-session).\n`);
    return sessionHolder?.current || null;
  } catch (error) {
    // Telemetry never blocks a build, but a failed session write must be
    // distinguishable from a clean skip.
    process.stderr.write(`[campaigns-os] run session auto-start skipped: ${error.message}\n`);
    return null;
  }
}

// The lifecycle journal a command writes to: explicit flag > env > active run
// session's journal > fallback. Read and write resolve identically, so the
// journal a command WRITES is the journal run-record READS. `ambient` is the
// session resolved once in main(); `fallbackDir` is used only by run-record's
// read path (its baseDir default); persistence passes none, so with no
// flag/env/session nothing is written (default behavior).
function resolveLifecycleJournal(args, { ambient = null, fallbackDir = null } = {}) {
  if (isNonEmptyString(args["lifecycle-journal"])) return resolve(args["lifecycle-journal"]);
  if (isNonEmptyString(process.env.CAMPAIGNS_OS_LIFECYCLE_LOG)) return resolve(process.env.CAMPAIGNS_OS_LIFECYCLE_LOG);
  if (ambient && isNonEmptyString(ambient.session.lifecycle_journal)) return resolve(ambient.session.lifecycle_journal);
  return fallbackDir ? join(resolve(fallbackDir), LIFECYCLE_JOURNAL_REL_PATH) : null;
}

// Append the command's lifecycle entry only when capture is active: an explicit
// flag/env, or an ambient run session. Never throws — a lifecycle write must
// not break a command (telemetry never blocks a build).
//
// Which invocations are exempt by command, subcommand or flag (`help`, `run
// status`, `readback`, `sdk storage-check`, the read-only `doctor --packet`,
// --no-write, and --dry-run on a command that implements it) is invocation
// policy, decided in src/invocation.mjs, which does not call this for an
// exempt invocation. The in-process lifecycle object is still built; only the
// persistence below — the journal append and the deviation entry that follows
// it — is skipped, so a suppressed command still exits as before.
function persistLifecycleIfRequested(args, command, lifecycle, sessionHolder, thrown) {
  // A refused INVOCATION records nothing, whichever way the journal was
  // selected (--lifecycle-journal, CAMPAIGNS_OS_LIFECYCLE_LOG, or an ambient
  // run session) — an unknown top-level command, an unknown subcommand
  // (`tooling statuss`), or a flag the command refuses up front (`standardize
  // --dryrun`). None of them reached a handler, so a typo must not materialize
  // a journal under the target. The tag the refusal carries IS the mechanism,
  // read two ways: on the thrown error, or via refusalSeen() when the refusal
  // was caught and rendered instead of thrown. There is deliberately no
  // command-list backstop here: a second reading of the command list could
  // disagree with dispatch about what was refused.
  if (refusalSeen() || thrown?.code === REFUSED_INVOCATION) return;
  const ambient = sessionHolder?.current || null;
  // A session auto-started DURING this command (start/prepare-build) is
  // published into sessionHolder by autoStartRunSession; this command's own
  // entry is the run's first record. Its run_id was unknown when the
  // lifecycle wrapper started (the session did not exist yet), so stamp a
  // local copy now — otherwise run-record aggregation by run_id would
  // silently exclude the run's entry-point command. This stamp pairs with
  // autoStartRunSession: if that call ever moves out of dispatch, the
  // holder stays the single handoff point.
  let entry = lifecycle;
  if ((sessionHolder?.autoStarted || sessionHolder?.adopted) && !entry.run_id && ambient?.session?.run_id) {
    entry = { ...entry, run_id: ambient.session.run_id };
  }
  const journalPath = resolveLifecycleJournal(args, { ambient });
  if (!journalPath) return;
  try {
    appendLifecycleEntry(journalPath, entry);
  } catch (error) {
    // Non-fatal, but leave a one-line breadcrumb on stderr so a capture failure
    // is observable rather than fully silent. stderr never pollutes --json stdout.
    process.stderr.write(`[campaigns-os] lifecycle capture skipped: ${error.message}\n`);
  }
  persistDeviationIfDetected(args, command, entry, ambient, journalPath);
}

// Deviation telemetry: compare every pipeline-advancing command against the
// active session's last `next` recommendation. A mismatch appends one entry to
// .campaign-runtime/agent-deviations.jsonl — measurement, not a block. An
// intentional detour can carry --deviation-reason "<why>". Never throws.
function persistDeviationIfDetected(args, command, lifecycle, ambient, journalPath = null) {
  if (!ambient?.session?.last_recommendation) return;
  if (isRunSessionTerminal(ambient.session) || hasDoneRecommendation(ambient.session) || isRunSessionStale(ambient.session)) return;
  if (recommendationSupersededByRecord(ambient.session, journalPath)) return;
  try {
    const entry = detectDeviation({
      lastRecommendation: ambient.session.last_recommendation,
      command,
      subcommand: optionalString(args._?.[1]) || null,
      argvShape: lifecycle?.argv_shape || [],
      runId: ambient.session.run_id || null,
      deviationReason: optionalString(args["deviation-reason"]) || null,
    });
    if (!entry) return;
    const journalPath = join(ambient.dir, DEVIATION_JOURNAL_REL_PATH);
    appendDeviation(journalPath, entry);
    // A declared detour gets one confirming line; only an undeclared one is
    // told how to declare intent.
    process.stderr.write(entry.deviation_reason
      ? `[campaigns-os] deviation recorded with reason: \`${command}\` ran while next recommended stage "${entry.recommended_stage}"; reason: "${singleLineField(entry.deviation_reason)}".\n`
      : `[campaigns-os] deviation recorded: \`${command}\` ran while next recommended stage "${entry.recommended_stage}" (expected: ${entry.recommended_commands.join(", ") || "none"}). Declare intent with --deviation-reason, or follow \`campaigns-os next\`.\n`,
    );
  } catch {
    // telemetry never blocks a command
  }
}

// A record that landed after `next` stored its recommendation moved the
// pipeline, so that recommendation no longer says what comes next (F-259):
// `record deploy` printed "Next stage: qa" while the session still held
// next's "deploy", and the qa run that followed was logged as a deviation.
// Every command's entry is already in the lifecycle journal, so a completed,
// non-dry-run `record` there newer than the recommendation marks it stale,
// and nothing is compared until `next` runs again. The journal stores no
// subcommand, so a `record brief` or `record spec` counts too: when it saves a
// change it makes stages owed again, which moves next as well; an unchanged
// save only pauses the comparison until `next` runs. Both the journal this
// invocation writes to (--lifecycle-journal, CAMPAIGNS_OS_LIFECYCLE_LOG) and
// the session's own are read.
function recommendationSupersededByRecord(session, journalPath = null) {
  const issuedAt = Date.parse(session?.last_recommendation?.issued_at || "");
  if (!Number.isFinite(issuedAt)) return false;
  const journals = [...new Set([journalPath, session?.lifecycle_journal].filter(isNonEmptyString).map((path) => resolve(path)))];
  return journals.some((journal) => {
    try {
      return readLifecycleJournal(journal).entries.some((entry) => entry?.command === "record"
        && entry.exit_status === 0
        && !(entry.argv_shape || []).includes("--dry-run")
        && Date.parse(entry.started_at || "") > issuedAt);
    } catch {
      return false;
    }
  });
}

function hasDoneRecommendation(session) {
  return session?.last_recommendation?.stage === "done";
}

// A page-scoped pass on a baseline paid for those pages and proved nothing
// else, so QA still reads baseline_accepted. Only a completed full QA ends the
// baseline: a blocked run proved nothing, so it leaves the marker alone.
function settleQaBaseline(onBaseline, report) {
  const qa = report.stages?.qa;
  if (!isObject(qa) || !String(qa.status).startsWith("completed")) return report;
  if (!onBaseline) {
    delete qa.baseline_accepted_at;
    return report;
  }
  qa.status = "baseline_accepted";
  delete qa.completed_at;
  delete qa.purchase_proof;
  return report;
}

export function recordQaStageOutcome(args, result) {
  try {
    const packetArg = optionalString(args.packet);
    if (!packetArg) return false;
    const packetPath = resolve(packetArg);
    // Follows the Build Context's report_path: the QA outcome belongs in the
    // report `next` reads, which for a `prepare-build --report-out` run is not
    // the default sidecar.
    const workspace = resolveCampaignWorkspace(packetPath, {
      contextPath: args.context ? resolve(args.context) : undefined,
      reportPath: args.report ? resolve(args.report) : undefined,
      followContextPointer: true,
    });
    const { packet, reportPath } = workspace;
    if (!existsSync(reportPath)) return false;

    const verdict = result.verdict;
    const hasLocalIdentity = packet.spec?.local_spec_id != null || verdict?.local_spec_id != null;
    if (hasLocalIdentity && !qaVerdictIdentityMatch(verdict, packet)) return false;
    const failed = (Array.isArray(verdict.assertions) ? verdict.assertions : [])
      .filter((assertion) => assertion?.status === "fail")
      .map((assertion) => `${assertion.id}: ${assertion.actual || "assertion failed"}`);
    // The QA stamps are the verdict's: the brief material qa run bound at run
    // start and the spec material it judged, never the inputs at write time.
    const qaStamps = inputStamps({ briefMaterial: verdict.source_brief_material, specMaterial: verdict.spec_hash });
    const qaInputs = stageWriteInputs("qa", currentPacketInputs({ packet, packetPath }));
    const pageScope = isObject(result.page_scope) ? result.page_scope : null;
    const committed = commitAssemblyReport(workspace, (report) => {
      if (hasLocalIdentity && !specHashesMatch(verdict.spec_hash, report.identity?.spec_material_hash)) {
        throw new Error("Local-spec QA verdict belongs to a different material revision; report evidence was not changed.");
      }
      // A page-scoped run (#720) is bound to the build it checked; a report
      // rebuilt since then keeps the QA it had.
      if (pageScope && currentBuildFingerprint(report) !== pageScope.build_fingerprint) {
        throw new Error("The build was recorded again during this page-scoped QA run; report evidence was not changed. Re-run qa run --page against the recorded build.");
      }
      const evidence = qaStageGateEvidence(verdict, report, result);
      const onBaseline = Boolean(pageScope && report.stages?.qa?.baseline_accepted_at);
      // A page-scoped run keeps the purchase proof of the record it extends, so
      // it keeps that record's narrower-run warning too.
      const carriedNarrower = pageScope
        ? (Array.isArray(report.stages?.qa?.warnings) ? report.stages.qa.warnings : []).find((warning) => typeof warning === "string" && warning.startsWith(NARROWER_QA_PREFIX)) || null
        : null;
      const narrower = pageScope ? carriedNarrower : verdict.disposition === "blocked" ? null : narrowerQaWarning(report.stages?.qa, {
        runId: optionalString(verdict.run_id),
        buildFingerprint: currentBuildFingerprint(report),
        specMaterialHash: qaStamps.source_spec_material_hash,
        executed: summarizePurchaseProof({ verdict }).order_paths_executed,
      });
      return settleQaBaseline(onBaseline, recordProducerStageOutcome(report, {
        stage: "qa",
        disposition: verdict.disposition,
        timestamp: verdict.completed_at,
        command: `campaigns-os ${QA_RUN_PRODUCER}`,
        outputs: portableArtifactPaths([result.local_path, result.qa_sidecar?.path].filter(isNonEmptyString), workspace.targetRepo),
        blockers: verdict.disposition === "blocked" ? failed : [],
        warnings: [
          ...(verdict.disposition === "ready_with_exceptions"
            ? ["QA passed with explicitly attributed exceptions. Report them to the operator; do not clear or waive them, or change markup just to make them pass."]
            : []),
          ...(narrower ? [narrower] : []),
        ],
        // The producer knows its own run id and must restate it, or the stage
        // keeps a previous run's identity beside this run's status and outputs.
        identity: { verdict_run_id: optionalString(verdict.run_id) },
        // Which build this verdict judged, and the gates whose browser outcome
        // the doctor's static scan defers to (qaGatePassedForCurrentBuild). A
        // gate that never ran is left out, so silence never reads as a pass.
        // A page-scoped record names its pages, the changed pages it pays
        // for and the build whose full QA it extends.
        evidence: pageScope ? { ...evidence, page_scope: {
          pages: pageScope.pages, owed_pages: pageScope.owed_pages, base_build_fingerprint: pageScope.base_build_fingerprint,
        } } : evidence,
        // Counts-only: never order ids, refs, emails or URLs (see
        // summarizePurchaseProof). This is what lets `next` tell a real purchase
        // path from a `--test-order off` diagnostic. A page-scoped run places
        // no orders and the change it pays touches no commerce, so the
        // purchase proof of the full run it extends is kept.
        // On a baseline there is none to keep, and a zero from this run would
        // read as a purchase that failed, not one nobody tested.
        proof: pageScope && (isObject(report.stages?.qa?.purchase_proof) || onBaseline)
          ? report.stages.qa.purchase_proof
          : summarizePurchaseProof({ verdict, proofPolicy: packet.qa?.proof_policy }),
        stamps: qaStamps,
        inputs: qaInputs,
      }));
    }, {
      stage: "qa",
      // The sidecar names this refresh as its producer (generated_by, #312).
      // This function is the `qa run` stage record, whichever token dispatch
      // matched to reach it.
      command: QA_RUN_PRODUCER,
      // Updating the QA stage changes the report after the preflight doctor
      // snapshot. Refresh the doctor artifact from the updated ledger in the
      // same producer transaction so closeout never leaves a known-stale green
      // sidecar. The outcome is on disk both when this run wrote it and when
      // the report already said it (a re-record); only another campaign's
      // report, which is not written, leaves the sidecar alone.
      refreshDoctor: ({ written, skipped }) => (written || skipped === "unchanged"
        ? doctorPacket(packetPath, {
          contextPath: existsSync(workspace.contextPath) ? workspace.contextPath : null,
          reportPath,
        })
        : null),
    });
    // True when the report now carries this run's outcome — written by this
    // call or already there — as before; false when it belongs elsewhere.
    return committed.written || committed.skipped === "unchanged";
  } catch (error) {
    // Assembly Report ownership is best-effort telemetry. A malformed or
    // partial sidecar must never replace QA's result or prevent run closeout.
    process.stderr.write(`[campaigns-os] QA stage ledger update skipped: ${error.message}\n`);
    return false;
  }
}

// A run with fewer test order paths than the QA recorded for the same build
// and spec replaces it as the current proof (its own coverage rows name what
// it did not exercise). The QA stage warning says a fuller proof was
// replaced, and `next` repeats it when the pipeline is otherwise complete.
const NARROWER_QA_PREFIX = "This QA run replaced a fuller one";
const DEPTHS_WITHOUT_ORDERS = new Set(["off", "none", "skip", "not_required", "unspecified"]);
function narrowerQaWarning(previous, { runId, buildFingerprint, specMaterialHash, executed }) {
  if (!isObject(previous)) return null;
  // Re-recording the same verdict restates the warning it already carries,
  // so the timestamp-only re-record stays unchanged.
  if (runId && previous.verdict_run_id === runId) {
    return (Array.isArray(previous.warnings) ? previous.warnings : []).find((warning) => typeof warning === "string" && warning.startsWith(NARROWER_QA_PREFIX)) || null;
  }
  if (!String(previous.status || "").startsWith("completed")) return null;
  // A page-scoped record keeps the purchase proof of the full run it extends,
  // placed against another build and under another run id: it names neither
  // the run nor the build those paths belong to, so it is not compared.
  if (isObject(previous.evidence?.page_scope)) return null;
  if (!buildFingerprint || previous.evidence?.qc_build_fingerprint !== buildFingerprint) return null;
  if (specMaterialHash == null || JSON.stringify(previous.source_spec_material_hash) !== JSON.stringify(specMaterialHash)) return null;
  const before = previous.purchase_proof?.order_paths_executed;
  if (!Number.isInteger(before) || !Number.isInteger(executed) || executed >= before) return null;
  const depth = optionalString(previous.purchase_proof?.declared_order_path_depth);
  const rerun = depth && !DEPTHS_WITHOUT_ORDERS.has(depth.toLowerCase())
    ? `Run ${cmd("qa")} run --packet <packet> --test-order ${depth} to prove them again.`
    : `Prove them again with a QA run that places at least ${before} test order paths.`;
  return `${NARROWER_QA_PREFIX} for the same build: run ${singleLineField(previous.verdict_run_id, "(unrecorded)")} placed ${before} test order path(s), this run ${executed}. This run's verdict is now the QA proof, and the paths only the earlier run placed are not in it. ${rerun}`;
}

// QC results are written on every QA record, with the build
// they were measured against, whether or not a gate outcome is recorded: a
// record without qc_results reads as captured by an earlier version. The rows
// come from the QA run's own result; readers re-derive them from the full
// verdict's qc.* assertions.
function qaStageGateEvidence(verdict, report, result = null) {
  const gates = {};
  const placeholderText = summarizePlaceholderTextGate(verdict);
  if (placeholderText) gates[QA_GATE_PLACEHOLDER_TEXT_RESIDUE] = placeholderText;
  const qc = {
    qc_results: Array.isArray(result?.qc_results) ? result.qc_results : [],
    qc_build_fingerprint: currentBuildFingerprint(report),
  };
  if (!Object.keys(gates).length) return qc;
  return { source_build_fingerprint: currentBuildFingerprint(report), gates, ...qc };
}

// What the auto-end says when the attempt does NOT end the session. Every
// interpolated value is flattened first, for the same reason the closeout
// notice flattens its own: none of the three is toolkit-authored. The run ids
// come off the verdict and the session file, and the disposition is whatever
// the verdict carried — including, on this branch of the check, a value this
// toolkit does not recognise, which is exactly the case where it is least
// likely to be a tame identifier.
export function sessionKeptOpenNotice({ attemptRunId = null, disposition = null, sessionRunId = null }) {
  const safeDisposition = singleLineField(disposition);
  const why = safeDisposition === "blocked"
    ? "is blocked"
    : `carries no session-ending disposition (${safeDisposition || "none recorded"})`;
  const attempt = singleLineField(attemptRunId, "recorded");
  const session = singleLineField(sessionRunId, "(unnamed run)");
  return `[campaigns-os] QA attempt ${attempt} ${why}; run session ${session} remains active for repair and re-test.\n`;
}

// What the auto-end says once it has assembled the record and cleared the
// session. The clearing is why the remit outcome has to be reported HERE: from
// the next command onwards there is no session, so nothing knows this run_id.
// `skipped` is a deliberate non-remit (consent off, --no-remit, local-only),
// not a failure.
//
// It deliberately does NOT print `run-record --run-id <id>` as a recovery.
// That command REASSEMBLES the record from what is on disk at the time it runs;
// it does not reload the one already written. The session's QA attempt
// references come only from ambient.session.qa_attempts (see runRecordCommand),
// and the session is gone by then — so on a session with more than one attempt
// the "recovery" would replace a complete record with a thinner one and send
// that instead. Resending the persisted file is the right fix and is follow-up
// work; until it exists the honest advice is to keep the file.
export function autoEndCloseoutNotice({ runId, recordPath = null, remitState = null, remitError = null }) {
  const safeRunId = singleLineField(runId, "(unnamed run)");
  const safeRecordPath = singleLineField(recordPath);
  const assembled = `[campaigns-os] Run session ${safeRunId} auto-ended after qa run; Run Record ${safeRecordPath || "assembled"}.\n`;
  if (remitState === "ok" || remitState === "skipped") return assembled;
  const why = remitError ? ` (${singleLineField(remitError)})` : "";
  const kept = safeRecordPath
    ? `The complete record is on disk at ${safeRecordPath} — it holds every QA attempt this session collected. Keep it.`
    : "No local record path was reported for this run, so there is nothing on disk to keep.";
  return `${assembled}[campaigns-os] That record's remit did not complete${why}. ${kept} There is no retry-from-file path yet: re-running run-record against this run id reassembles the record from current disk state, without the session's attempt references, so it would overwrite this one with less than it has.\n`;
}

// Runs after `qa run` persistence (the trigger is invocation policy, declared in
// src/invocation.mjs); `implementsDryRun` is that invocation's resolved answer.
async function autoEndRunSessionAfterTerminalQa(args, sessionHolder, thrown, implementsDryRun) {
  if (thrown) return;
  const found = sessionHolder?.current;
  const result = sessionHolder?.qaResult;
  if (!found?.session || !result?.verdict) return;
  if (isRunSessionTerminal(found.session) || isRunSessionStale(found.session)) return;

  const attempt = {
    path: resolve(result.local_path),
    disposition: optionalString(result.verdict.disposition) || optionalString(result.status),
    run_id: optionalString(result.verdict.run_id) || optionalString(result.run_id),
    completed_at: optionalString(result.verdict.completed_at),
    // What the QA portal answered for this attempt's verdict, in the Run
    // Record's block shape, so the record this session closes under says
    // whether the verdict is published and `qa publish` can refuse a repeat.
    publish: isObject(result.qa_verdict_publish) ? result.qa_verdict_publish : null,
  };
  const updatedFound = {
    ...found,
    session: {
      ...found.session,
      qa_attempts: [...(Array.isArray(found.session.qa_attempts) ? found.session.qa_attempts : []), attempt],
      updated_at: new Date().toISOString(),
    },
  };
  writeRunSession(found.dir, updatedFound.session);
  sessionHolder.current = updatedFound;

  // Enumerated, not excluded: a disposition this version does not recognise
  // keeps the session open rather than silently closing and remitting it. The
  // closeout command printed moments ago read the same set, so the two can
  // never disagree about whether the session still holds this run_id.
  if (!SESSION_ENDING_DISPOSITIONS.has(attempt.disposition)) {
    process.stderr.write(sessionKeptOpenNotice({
      attemptRunId: attempt.run_id,
      disposition: attempt.disposition,
      sessionRunId: found.session.run_id,
    }));
    return;
  }

  const packet = optionalString(args.packet) || optionalString(found.session.packet);
  if (!packet) {
    process.stderr.write("[campaigns-os] run session auto-end skipped after QA: no build packet recorded on the session.\n");
    return;
  }

  // `dry-run` is inheritable because `run end --dry-run` hands it to
  // run-record on purpose. The invoking command here is `qa run`, which does
  // not implement the flag, so inheriting it would turn its own auto-end into
  // a dry run: no Run Record written, and the session left open after a
  // terminal QA. Every other inheritable flag `qa run` may carry is one
  // run-record reads the same way whoever passed it.
  const extraArgs = { ...args, "qa-verdict": result.local_path };
  if (!implementsDryRun) delete extraArgs["dry-run"];

  const summary = await closeRunSession(updatedFound, {
    packet,
    closedBy: "qa_auto_end",
    extraArgs,
    silent: true,
    promptForConsent: false,
    onError: (error) => process.stderr.write(`[campaigns-os] run session auto-end skipped after QA: ${error.message}\n`),
  });
  if (!summary) return;
  sessionHolder.current = null;
  process.stderr.write(autoEndCloseoutNotice({
    runId: updatedFound.session.run_id,
    recordPath: summary.record_path || null,
    remitState: optionalString(summary.record?.remit_state),
    remitError: optionalString(summary.record?.remit_error),
  }));
}

const PREPARE_MODES = Object.freeze({
  start: { runDoctor: true, installContext: true },
  build: { runDoctor: true, installContext: false },
  "prepare-build": { runDoctor: false, installContext: false },
});

// The branches before the help check run for the `auth` and `inline` classes
// of src/invocation.mjs: outside the lifecycle wrapper, with no stale sweep and
// no ambient session, and ahead of help routing, so `login --help`, `demo
// --help` and `tooling setup --help` reach their own handlers. `argv` is the
// unparsed argv, for the handlers that must see repeated tokens.
async function dispatch(command, args, { recorder = NOOP_RECORDER, ambient = null, sessionHolder = null, argv, authentication, qcStandIns } = {}) {
  // Authentication never recovers/remits run sessions or records argv in a
  // lifecycle journal. Credentials belong only in the user credential store.
  if (command === "login" || command === "logout") {
    const { runAuthentication } = await import("./login.mjs");
    return runAuthentication(argv[0] === "campaigns-os" ? argv.slice(1) : argv, authentication);
  }

  // An offline sample must not recover sessions or emit lifecycle evidence.
  if (command === "demo") {
    // Validate the raw tokens (parsing loses duplicate flags) and the parsed
    // shape in one call, which returns the target.
    const target = demoArguments(args, argv);
    if (target === null) {
      console.log("campaigns-os demo --target <new-directory>\nOffline Apollo sample only. Open the printed landing/index.html file. Start a real campaign in a separate new Page Kit folder; preserve your sample edits.");
      return;
    }
    const result = createDemo(target);
    console.log(`Offline sample only; no campaign evidence.\nOpen: ${result.index}\nStart a real campaign in a separate new Page Kit folder. Preserve sample edits; demo is never converted automatically.`);
    return;
  }

  // Diagnostic export is an inspection, including when a run is active or
  // stale. It runs with no session sweeping, ambient resolution, or lifecycle
  // capture so no closeout/remit or journal write can occur before the
  // projection.
  if (command === "tooling" && args._[1] === "diagnose") {
    const result = toolingDiagnose(args);
    console.log(args.json ? JSON.stringify(result, null, 2) : diagnosticTextLines(result).join("\n"));
    return;
  }

  // Project setup must not recover campaign sessions, read gateway bindings,
  // or emit lifecycle/telemetry evidence before a campaign is selected.
  if (command === "tooling" && args._[1] === "setup") {
    const { setupArguments, setupTooling, setupTextLines } = await import("./tooling-setup.mjs");
    setupArguments(args, argv);
    const { installQaBrowser } = await import("./qa-node.mjs");
    const result = setupTooling(args, { packageRoot: ROOT, installSkills, installAgentContext, installBrowser: installQaBrowser });
    console.log(args.json ? JSON.stringify(result, null, 2) : setupTextLines(result).join("\n"));
    if (!result.ok) process.exitCode = 2;
    return;
  }

  if (command === "help" || (args.help && command !== "qa")) {
    console.log(HELP);
    return;
  }

  if (command === "start" || command === "prepare-build" || command === "build") {
    // One intake body, three modes: `start` = prepare + doctor + agent context,
    // `build` = prepare + doctor, `prepare-build` = prepare only. The three
    // literal string comparisons above stay so src/invocation.test.mjs keeps
    // observing them in this function's source.
    const mode = PREPARE_MODES[command];
    if (!mode) throw new Error(`No intake mode registered for "${command}"; add it to PREPARE_MODES.`);
    // Validate argv before --spec is inspected or --map-id fetches and caches.
    // Preserve resolveSpecPath's missing-input and map-id/target diagnostics.
    for (const flag of ["spec", "map-id", "source", "target", "source-kind", "proxy-base", "route", "adopt", "public-route-slug"]) {
      if (Object.hasOwn(args, flag)) requireArg(args, flag);
    }
    refusing(() => resolveIntakeRouteFlags(args));
    if ((args.spec || (args["map-id"] && args.target)) && !args.adopt) requireArg(args, "source");
    if (args.spec) requireArg(args, "target");
    const sourceKind = optionalString(args["source-kind"], "html_funnel");
    if (sourceKind !== "html_funnel") {
      throw refused(`Unsupported source adapter "${sourceKind}". Use html_funnel for the current prepared-HTML flow.`);
    }
    if (Object.hasOwn(args, "wrapper-policy") && !isNonEmptyString(args["wrapper-policy"])) {
      throw refused(`--wrapper-policy needs a value. Accepted values: ${ADAPTER_WRAPPER_POLICIES.join(", ")}.`);
    }
    const wrapperPolicyFlag = refusing(() => parseWrapperPolicyFlag(args));
    refusing(() => requireDesignManifestValue(args));
    const orderPathDepthFlag = refusing(() => parseOrderPathDepthFlag(args, { command: "prepare-build" }));
    // #477: the argv-only halves of the four flags prepareBuild reads after the
    // spec is resolved. A bare, empty or whitespace value (and an
    // out-of-vocabulary --theme-policy) is refused here, before any spec read,
    // map fetch or cache write, instead of being dropped or failing
    // mid-intake. What needs file content (whether the family is certified,
    // whether the brief parses) stays in prepareBuild and stays journaled.
    refusing(() => requireIntakeFlagValue(args, "template-family", "a starter template family name"));
    refusing(() => requireIntakeFlagValue(args, "allow-uncertified-template", "the reason for building on an uncertified family"));
    refusing(() => parseIntakeThemePolicyFlag(args));
    refusing(() => requireIntakeFlagValue(args, "brief", "the path of a Campaign Build Brief (YAML or JSON)"));
    // Tier 2: mark sub-phases so the lifecycle journal entry carries per-phase
    // timings (spec resolve vs the prepare+doctor+install build), which Tier 1
    // aggregates into `start:resolve-spec` / `start:prepare-build` stages.
    // A --map-id fetch runs here, but the fetched spec is written to the
    // shared cache file inside prepareBuild, under the per-target lock, so it
    // never replaces the spec another run is reading and hashing (#501).
    const { publishSpec, fetchedSpec, ...resolved } = await recorder.time("resolve-spec", () => resolveSpecPath(args, { deferCacheWrite: true }));
    // The spec as the operator named it, before resolution, so the build
    // context can record which input to replay (a local file, or a map id
    // fetched from a given store).
    const specInput = { flag: optionalString(args.spec) || null, ...resolved };
    args.spec = resolved.specPath;
    // `command` rides along for the doctor sidecar's generated_by stamp when
    // the mode runs doctor (#312): threaded from here, not re-read from argv.
    // Doctor runs inside prepare-build, so its codes are recorded while that
    // phase is active and attach to it.
    const result = await recorder.time("prepare-build", async () => {
      const prepared = await prepareBuild(args, { ...mode, command, specInput, publishSpec, fetchedSpec, sourceKind, wrapperPolicyFlag, orderPathDepthFlag });
      if (prepared.doctor && !prepared.doctor.ok) recorder.recordFindingCodes(prepared.doctor.errors?.map((issue) => issue.code));
      return prepared;
    });
    result.spec_source = resolved;
    autoStartRunSession(result, args, ambient, sessionHolder);
    printPrepareResult(result, args);
    return;
  }

  if (command === "after-edit") {
    const result = await afterEditCommand(args, {
      specFetch: specFetchCommand, specDerive: specDeriveWithMapWriteback, specDeriveTextLines,
      runQa: async (qaArgs) => {
        const { runQa } = await import("./qa-node.mjs");
        return runQa(qaArgs, { runSessionActive: Boolean(ambient?.session?.run_id) });
      },
      recordQaStageOutcome,
    });
    console.log(args.json ? JSON.stringify(result, null, 2) : afterEditTextLines(result).join("\n"));
    process.exitCode = afterEditExitCode(result);
    return;
  }

  if (command === "doctor") {
    // Only the CLI's packet-emitting built-site form retrieves a saved Map.
    // Keep built-output inspection synchronous for standardize and QA callers.
    if ((args.built || args.site) && !args.packet && args["emit-packet"] && args["map-id"]) {
      const targetRepo = resolve(requireArg(args, args.built ? "built" : "site"));
      const mapId = requireArg(args, "map-id");
      if (Object.hasOwn(args, "proxy-base")) requireArg(args, "proxy-base");
      const resolved = await resolveSpecPath({ "map-id": mapId, "proxy-base": args["proxy-base"], "cached-spec": args["cached-spec"] }, { targetRepo });
      args.spec = resolved.specPath;
      ensureRuntimeStateIgnored(targetRepo);
    }
    // The live campaign ref check's one read (#533), made before the
    // synchronous inspection; see readDoctorLiveCampaign.
    const liveCampaign = await readDoctorLiveCampaign(args);
    const result = doctorCommand(args, { liveCampaign, qcStandIns });
    if (!result.ok) recorder.recordFindingCodes(result.errors?.map((issue) => issue.code));
    if (args.ci === true) {
      const { formatDoctorCi, DOCTOR_CI_EXIT_CODES } = await import("./doctor/ci.mjs");
      if (!args.json) console.log(formatDoctorCi(result));
      else writeResult(result, args, 0);
      process.exitCode = result.ci?.exit_code ?? result.exit_code ?? DOCTOR_CI_EXIT_CODES.usage;
    } else {
      writeResult(result, args, result.ok ? 0 : 2);
      printDoctorTinyPrompt(result, args);
    }
    return;
  }

  if (command === "bundle") {
    const subcommand = args._[1] || "check";
    if (subcommand !== "check") throw refused('Unknown bundle subcommand. Use: campaigns-os bundle check --packet <packet> [--require-qa] [--json].');
    const { inspectSidecarBundle, sidecarBundleReadinessLine } = await import("./sidecar-bundle.mjs");
    const result = inspectSidecarBundle({
      packetPath: requireArg(args, "packet"),
      requireQa: args["require-qa"] === true,
    });
    // The text report gets a readiness line under Status; the JSON shape is
    // the published conformance schema, where stage_blocked carries the same
    // answer.
    writeResult(result, args, result.ok ? 0 : 2, { headerLines: [sidecarBundleReadinessLine(result)] });
    return;
  }

  if (command === "sdk") {
    if (args._[1] === "repin" && args._.length === 2) {
      const known = new Set(["_", "target", "target-sdk", "apply", "json"]);
      for (const key of Object.keys(args)) if (!known.has(key)) throw refused(`Unknown SDK repin flag: --${key}`);
      for (const flag of ["apply", "json"]) {
        if (args[flag] !== undefined && args[flag] !== true) throw refused(`--${flag} is a boolean flag and takes no value.`);
      }
      const { runSdkRepin, formatSdkRepinReport, isRepinTargetVersion } = await import("./sdk-repin.mjs");
      const targetSdk = args["target-sdk"] === undefined ? null : requireArg(args, "target-sdk");
      if (targetSdk !== null && !isRepinTargetVersion(targetSdk)) throw refused(`--target-sdk ${targetSdk} is not a released SDK version (x.y.z).`);
      const result = runSdkRepin({
        targetRepo: requireArg(args, "target"),
        targetSdk,
        apply: args.apply === true,
      });
      console.log(args.json ? JSON.stringify(result, null, 2) : formatSdkRepinReport(result));
      process.exitCode = result.ok ? 0 : 2;
      return;
    }
    if (args._[1] !== "storage-check" || args._.length !== 2) throw refused("Use: campaigns-os sdk storage-check --target <git-root> --target-sdk <x.y.z> --manifest <SDK-manifest.json> --scope <dir,file> [--exclude <dir,file>] [--json], or campaigns-os sdk repin --target <static-campaign-repo> [--target-sdk <x.y.z>] [--apply] [--json].");
    const known = new Set(["_", "target", "target-sdk", "manifest", "scope", "exclude", "json"]);
    if (args.json !== undefined && args.json !== true) throw refused("--json is a boolean flag and takes no value.");
    for (const key of Object.keys(args)) if (!known.has(key)) throw refused(`Unknown SDK storage-check flag: --${key}`);
    const { scanSdkStorageCompatibility, formatStorageCompatibilityReport } = await import("./sdk-storage-compatibility.mjs");
    const result = scanSdkStorageCompatibility({
      cwd: requireArg(args, "target"),
      targetSdkVersion: requireArg(args, "target-sdk"),
      manifestPath: requireArg(args, "manifest"),
      scope: requireArg(args, "scope").split(","),
      exclude: args.exclude === undefined ? [] : requireArg(args, "exclude").split(","),
    });
    console.log(args.json ? JSON.stringify(result, null, 2) : formatStorageCompatibilityReport(result));
    process.exitCode = result.status === "source-compatible" ? 0 : 2;
    return;
  }

  if (command === "standardize") {
    const result = standardizationReportCommand(args);
    writeStandardizationReportResult(result, args);
    return;
  }

  if (command === "theme") {
    const result = args._[1] === "waive"
      ? waiveOrRefuse(args, () => themeCommand(args), { gate: "theme_gate", registeredGates: ["theme_gate"] })
      : themeCommand(args);
    if (!result) return;
    writeResult(result, args, result.ok ? 0 : 2);
    return;
  }

  if (command === "checkpoint") {
    if (args._[1] === "accept") {
      const result = await checkpointAcceptCommand(args, { argv, qcStandIns });
      if (!result) return;
      writeResult(result, args, result.ok ? 0 : 2);
      return;
    }
    const result = waiveOrRefuse(args, () => checkpointCommand(args), {
      gate: optionalString(args.gate) || null,
      registeredGates: Object.keys(CHECKPOINT_EVALUATORS),
    });
    if (!result) return;
    writeResult(result, args, result.ok ? 0 : 2);
    return;
  }

  if (command === "polish") {
    const result = await polishCaptureCommand(args);
    writePolishCaptureResult(result, args, result.ok ? 0 : 2);
    return;
  }

  if (command === "record") {
    const { recordCommand } = await import("./stage-record.mjs");
    writeResult(await recordCommand(args), args, 0);
    return;
  }

  if (command === "readback") {
    // Read-only projection over a target's already-emitted artifacts. It owns
    // its own exit codes (0 for any projection it could form, 2 for a request
    // that cannot form one) rather than throwing, so a usage error reads as a
    // one-line refusal instead of a stack-shaped CLI error.
    const { runReadbackCommand } = await import("./readback.mjs");
    const { exitCode, text } = runReadbackCommand(args);
    if (exitCode === 0) process.stdout.write(text);
    else {
      process.stderr.write(text);
      process.exitCode = 2;
    }
    return;
  }

  if (command === "validate-assembly-report") {
    const reportPath = requireArg(args, "report");
    const result = validateAssemblyReport(readJson(resolve(reportPath)));
    writeResult(result, args, result.ok ? 0 : 2);
    return;
  }

  if (command === "install-agent-context") {
    const target = requireArg(args, "target");
    const dryRun = isDryRun(args);
    const result = installAgentContext(resolve(target), dryRun);
    if (dryRun && !args.json) {
      for (const file of result.file_contents) {
        console.log(`Destination: ${file.destination}\n${file.content}`);
      }
    } else {
      writeResult(result, args, 0);
    }
    return;
  }

  if (command === "install-skills") {
    if (args.target === true) throw refused("Missing value for --target");
    if (args.platform === true) throw refused("Missing value for --platform");
    const result = installSkills(args.target, Boolean(args["dry-run"]), args.platform);
    writeResult(result, args, 0);
    return;
  }

  if (command === "page-kit") {
    const subcommand = args._[1] || null;
    // Spelled as inequalities: src/invocation.test.mjs harvests the
    // top-level command literals from this function by an equality pattern
    // that a subcommand equality would also match.
    if (subcommand !== "sync" && subcommand !== "parity") throw refused("Unknown page-kit subcommand. Use: campaigns-os page-kit sync --packet <campaign-runtime.build.json> [--dry-run] [--json], or campaigns-os page-kit parity --packet <campaign-runtime.build.json> [--report <json>] [--json].");
    const parity = subcommand !== "sync";
    const result = parity ? pageKitParityCommand(args) : pageKitSyncCommand(args);
    if (args.json) console.log(JSON.stringify(result, null, 2));
    else for (const line of parity ? pageKitParityTextLines(result) : pageKitSyncTextLines(result)) console.log(line);
    if (!result.ok) process.exitCode = 2;
    return;
  }

  if (command === "spec") {
    const subcommand = args._[1] || null;
    // Inequality on purpose: src/invocation.test.mjs harvests top-level
    // command literals by an equality pattern a subcommand equality would
    // also match.
    if (subcommand !== "derive" && subcommand !== "fetch") throw refused("Unknown spec subcommand. Use: campaigns-os spec derive --packet <campaign-runtime.build.json> [--dry-run] [--json], or campaigns-os spec fetch --packet <campaign-runtime.build.json> [--proxy-base <url>] [--json].");
    if (subcommand !== "derive") {
      const fetched = await specFetchCommand(args);
      writeResult(fetched, args, fetched.ok ? 0 : 2);
      return;
    }
    const result = await specDeriveWithMapWriteback(args);
    if (args.json) console.log(JSON.stringify(result, null, 2));
    else for (const line of specDeriveWriteMapTextLines(result)) console.log(line);
    if (!result.ok) process.exitCode = 2;
    return;
  }

  if (command === "tooling") {
    const result = await toolingStatusCommand(args);
    // The revision line is a header, so a mismatch is stated before the status
    // an operator would otherwise read as fine — and the full status still
    // prints, because the exit code is set after the render, not instead of it.
    writeResult(result, args, result.ok ? 0 : 2, { headerLines: [...skillsRevisionTextLines(result), ...pinTextLines(result)] });
    return;
  }

  if (command === "next") {
    // Slice 3 Phase 2: `campaigns-os next` (no stage) self-decides the next
    // stage from the current report + doctor state. Existing form with an
    // explicit stage (`next build`, `next polish`, etc.) is unchanged.
    const stage = args._[1] || null;
    // The QC handoff re-derives QA and Polish results through the check
    // registry, whose check modules load lazily, so they are loaded here.
    const qcRederivers = await loadQcRederivers();
    const result = nextStage(stage, args, ambient, { qcStandIns, qcRederivers });
    await observeProgress(args, result, { packageVersion: packageVersion(), resolveKey: resolveCampaignsApiKeySource });
    if (!stage && !args.json && qaEverCompleted(result[PROGRESS_OBSERVATION]?.report)) console.log(`After a source change, run this first: ${cmd("after-edit")} --packet ${shellToken(requireArg(args, "packet"))}`);
    writeResult(result, args, result.ok ? 0 : 2);
    printNextTinyPrompt(result, args);
    return;
  }

  if (command === "qa") {
    const { runQaCli } = await import("./qa-node.mjs");
    // The ambient session is handed over, not re-discovered: the closeout
    // command a QA run prints has to agree with the run_id this session will
    // later close and remit under.
    // --page repeats; the shared parser keeps only the last value.
    if (args._[1] === "run" && Array.isArray(argv) && argv.includes("--page")) args = { ...args, page: repeatedFlagValues(argv, "page") };
    const result = await runQaCli(args, { ambient });
    if (result?.verdict?.disposition === "blocked") {
      recorder.recordFindingCodes(result.verdict.assertions?.filter((item) => item.status === "fail" || item.severity === "blocker")
        .map((item) => item.evidence?.code || item.id));
    }
    // nextStage requires a packet. Guard its optional, swallowed progress
    // probe explicitly so it cannot construct a refusal in that try block.
    if (args._[1] === "run" && result?.verdict && isNonEmptyString(args.packet) && recordQaStageOutcome(args, result)) {
      // Observe committed QA before the existing closeout; this cannot close
      // a run or change the QA disposition. Reuse the canonical picker.
      try {
        const continuation = nextStage(null, { ...args, "no-write": true }, null);
        await observeProgress(args, continuation, { qaResult: result, packageVersion: packageVersion(), resolveKey: resolveCampaignsApiKeySource });
      } catch { /* optional progress never changes lifecycle closeout */ }
    }
    if (sessionHolder) sessionHolder.qaResult = result;
    return;
  }

  if (command === "findings") {
    await findingsCommand(args, ambient);
    return;
  }

  if (command === "run-record") {
    // These are the operator's own argv. Internal closeouts call
    // runRecordCommand directly and retain their pre-1.43.1 flag handling.
    validateRunRecordArgv(args);
    await runRecordCommand(args, ambient);
    return;
  }

  if (command === "telemetry") {
    await telemetryCommand(args);
    return;
  }

  if (command === "run") {
    const { result, exitCode } = await runSessionCommand(args, ambient, sessionHolder);
    writeRunSessionResult(result, args, exitCode);
    return;
  }

  const suggestion = closestCommand(command);
  const didYouMean = suggestion ? ` Did you mean "${suggestion}"?` : "";
  throw refused(
    `Unknown command: ${command}.${didYouMean} Run \`campaigns-os --help\` to see available commands.`,
  );
}

// A flag takes its value as the next token. `--flag=value` would otherwise be
// an unknown key, silently ignored (`qa run --page=x` widening to a full run),
// so it is refused at dispatch, like every other argv refusal; the stale
// sweep before dispatch is skipped for it (JOINED_FLAGS). Only the name is
// quoted: the value can be a secret, such as an --auth-cookie.
function refuseJoinedFlag(args) {
  const flags = args?.[JOINED_FLAGS];
  if (!flags?.length) return;
  const [flag] = flags;
  if (!flag) throw refused("--=… is not accepted: the flag name is missing before =. Write the flag, then its value as the next argument (--flag value).");
  const name = `--${flag}`;
  throw refused(`${name}=… is not accepted: a flag takes its value as the next argument, not --flag=value. Write \`${name}\` alone for an on/off flag, or \`${name} <value>\` for a flag that takes a value.`);
}

export function parseArgs(argv) {
  const args = { _: [] };
  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];
    if (!token.startsWith("--")) {
      args._.push(token);
      continue;
    }
    const equal = token.indexOf("=");
    if (equal >= 2) {
      if (!args[JOINED_FLAGS]) Object.defineProperty(args, JOINED_FLAGS, { value: [] });
      args[JOINED_FLAGS].push(token.slice(2, equal));
      continue;
    }
    const key = token.slice(2);
    const next = argv[index + 1];
    if (!next || next.startsWith("--")) {
      args[key] = true;
    } else {
      args[key] = next;
      index += 1;
    }
  }
  return args;
}

// `--dry-run` is a bare flag on every command that takes one. The shared
// parser would read a following token as its value, so `--dry-run true` must
// fail rather than quietly become a real write or a real send.
function isDryRun(args) {
  if (Object.hasOwn(args, "dry-run") && args["dry-run"] !== true) {
    throw refused(`--dry-run takes no value (got ${JSON.stringify(args["dry-run"])}); write \`--dry-run\` on its own, after the other flags.`);
  }
  return args["dry-run"] === true;
}


/**
 * Sanitize a Map ID for use as a cache filename. Map IDs are normally
 * already filesystem-safe slugs (e.g. "veyra-v1-knp4"), but defend
 * against unexpected characters so a malformed ID can't escape the
 * cache directory.
 */
function sanitizeMapIdForFilename(mapId) {
  return String(mapId).replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 128) || "unnamed";
}

/**
 * Resolve `--spec` / `--map-id` into a local file path that downstream
 * sync code (prepareBuild, doctor, etc.) can read like any other spec.
 *
 * Resolution order:
 *   --spec <path>        -> use that local file directly
 *   --map-id <id>        -> fetch from proxy, cache to disk, return cache path
 *   (neither set)        -> error
 *
 * When fetched, the spec is cached at
 *   <targetRepo>/.campaign-runtime/fetched-specs/<sanitized-id>.json
 * so subsequent stages have a stable on-disk path AND so the fetch is
 * inspectable for debugging. KV is the source of truth, so re-runs
 * always re-fetch by default; pass `--cached-spec` to reuse the cache
 * without hitting the network (useful for offline iteration).
 *
 * Returns `{ specPath, source, mapId?, proxyBase? }`. `source` is one
 * of "local" | "remote" | "cache".
 */
async function resolveSpecPath(args, opts = {}) {
  if (args.spec) {
    const specPath = resolve(args.spec);
    if (!existsSync(specPath)) throw new Error(`CampaignSpec does not exist: ${specPath}`);
    return { specPath, source: "local" };
  }
  if (args["map-id"]) {
    const mapId = String(args["map-id"]).trim();
    const targetRepo = opts.targetRepo || (args.target ? resolve(args.target) : null);
    if (!targetRepo) {
      throw refused("--map-id requires --target (so the fetched spec can be cached under <target>/.campaign-runtime/).");
    }
    const proxyBase = optionalString(args["proxy-base"], DEFAULT_PROXY_BASE);
    const cacheDir = join(targetRepo, ".campaign-runtime", "fetched-specs");
    const cachePath = join(cacheDir, `${sanitizeMapIdForFilename(mapId)}.json`);
    if (args["cached-spec"]) {
      if (!existsSync(cachePath)) {
        throw new Error(`--cached-spec set but no cached spec found at ${cachePath}. Run without --cached-spec to fetch.`);
      }
      return { specPath: cachePath, source: "cache", mapId, proxyBase };
    }
    // Refuse a symlinked cache before fetching, and again at the write, which
    // may run later under the prepare-build lock.
    assertFetchedSpecCacheWritable(targetRepo, cachePath);
    const spec = await fetchSpecByMapId(mapId, { proxyBase, fetchImpl: opts.fetchImpl });
    const publishSpec = () => {
      assertFetchedSpecCacheWritable(targetRepo, cachePath);
      mkdirSync(cacheDir, { recursive: true });
      replaceFetchedSpec(cachePath, `${JSON.stringify(spec, null, 2)}\n`);
    };
    // deferCacheWrite hands the cache write back to the caller, which makes it
    // under the prepare-build lock.
    if (!opts.deferCacheWrite) publishSpec();
    return { specPath: cachePath, source: "remote", mapId, proxyBase,
      savedMapRevision: { map_id: mapId, hash: spec.spec_identity?.spec_hash || spec.spec_hash || null,
        algorithm: "map-store-v1", local_spec_material_hash: specMaterialHash(spec) },
      // The fetched spec itself, for a caller that writes the cache later and
      // must know the funnel's route first. Not part of the reported source.
      ...(opts.deferCacheWrite ? { publishSpec, fetchedSpec: spec } : {}),
    };
  }
  throw refused(
    "Either --spec <path> or --map-id <id> is required. " +
      "Pass a local CampaignSpec (--spec <path-to-campaignspec.json>) " +
      "or fetch one from Map Builder (--map-id <id> --target <page-kit-dir>).",
  );
}

// The fetch cache is written only inside a real
// <target>/.campaign-runtime/fetched-specs/ directory. Throws when
// .campaign-runtime/, fetched-specs/ or the cache entry exists as a symlink or
// as the wrong kind of file, so a cache write cannot follow a link out of the
// target. Missing entries are fine; the caller creates them.
function assertFetchedSpecCacheWritable(targetRepo, cachePath) {
  const checks = [
    [join(targetRepo, ".campaign-runtime"), "directory"],
    [dirname(cachePath), "directory"],
    [cachePath, "regular file"],
  ];
  for (const [path, kind] of checks) {
    let stat;
    try {
      stat = lstatSync(path);
    } catch (error) {
      if (error.code === "ENOENT") continue;
      throw error;
    }
    if (kind === "directory" ? stat.isDirectory() : stat.isFile()) continue;
    throw new Error(
      `Refusing to write the fetched CampaignSpec: ${path} is ${stat.isSymbolicLink() ? "a symlink" : `not a ${kind}`}. `
      + "The fetch cache is written only inside a real <target>/.campaign-runtime/fetched-specs/ directory; remove the link and run again.",
    );
  }
}

// Writes `bytes` to a temp file beside the cache entry and renames it over the
// entry, so another name for the old file (a hard link) is never written.
function replaceFetchedSpec(cachePath, bytes) {
  const tmpPath = join(dirname(cachePath), `.${basename(cachePath)}.${randomUUID()}.tmp`);
  try {
    writeFileSync(tmpPath, bytes, { flag: "wx" });
    renameSync(tmpPath, cachePath);
  } finally {
    rmSync(tmpPath, { force: true });
  }
}

function relFromFile(filePath, targetPath) {
  const fromDir = dirname(resolve(filePath));
  const rel = relative(fromDir, resolve(targetPath));
  if (!rel) return ".";
  return rel.startsWith(".") ? rel : `./${rel}`;
}

function campaignIdentity(spec, args) {
  const mapId = optionalString(args["map-id"])
    || optionalString(spec.spec_identity?.map_id)
    || optionalString(spec.map_id);
  const specSlug = specPublicRouteSlug(spec);
  const publicRouteSlug = optionalString(args.route) || optionalString(args["public-route-slug"]) || specSlug;
  const mapPublicRouteSlug = specSlug && publicRouteSlug !== specSlug ? specSlug : null;
  if (mapPublicRouteSlug && !isRouteComponent(mapPublicRouteSlug)) {
    const field = optionalString(spec.spec_identity?.public_route_slug) ? "spec_identity.public_route_slug"
      : optionalString(spec.campaign?.slug) ? "campaign.slug" : "campaign.id";
    throw refused(`CampaignSpec ${field} ${JSON.stringify(specSlug)} cannot be recorded as campaign.map_public_route_slug; fix ${field} to a single-segment slug of letters, digits, dots, underscores and hyphens, not starting with a dot.`);
  }
  return { mapId, publicRouteSlug, mapPublicRouteSlug, localSpecId: spec.spec_identity?.local_spec_id ?? null };
}

function resolveIntakeRouteFlags(args) {
  const route = optionalString(args.route) || optionalString(args["public-route-slug"]);
  if (args.route && args["public-route-slug"] && args.route !== args["public-route-slug"]) {
    throw new Error("--route and --public-route-slug must name the same route.");
  }
  if (route && (!/^[A-Za-z0-9_-][A-Za-z0-9._-]*$/.test(route) || route !== (args.route || args["public-route-slug"]))) {
    throw new Error("--route must be a single normalized slug: letters, digits, dots, underscores and hyphens, not starting with a dot.");
  }
  if (!args.adopt) return;
  const target = resolve(requireArg(args, "target"));
  const source = resolve(target, args.adopt);
  const slug = intakePageKitRoute(target, source);
  if (!slug) throw new Error("--adopt must name a Page Kit route folder of the target: <target>/src/<route>/ holding page files.");
  if (route && route !== slug) throw new Error("--adopt and --route must name the same route.");
  if (args.source && !sameFile(resolve(args.source), source)) throw new Error("--adopt and --source must name the same folder.");
  args.route = slug;
  args.source = source;
}

function intakePageKitRoute(target, source) {
  const slug = basename(source);
  if (dirname(source) !== join(target, "src") || !/^[A-Za-z0-9_-][A-Za-z0-9._-]*$/.test(slug)
    || canonicalPath(source) !== join(canonicalPath(target), "src", slug)) return null;
  const manifest = readJsonIfExists(join(target, "package.json"));
  const pageKit = manifest?.dependencies?.["next-campaign-page-kit"] || manifest?.devDependencies?.["next-campaign-page-kit"];
  return pageKit && listPageKitPageFiles(source, slug, { assetsHtmlIgnored: pageKitIgnoresAssetsHtml(target) })?.length ? slug : null;
}

function preferredTemplateFamily(spec) {
  return optionalString(spec?.spec_identity?.preferred_template_family)
    || optionalString(spec?.campaign?.preferred_template_family)
    || optionalString(spec?.preferred_template_family)
    || null;
}

function createStage(stage, status, extras = {}) {
  return {
    stage,
    status,
    inputs: [],
    outputs: [],
    commands: [],
    blockers: [],
    warnings: [],
    ...extras,
  };
}

/**
 * Create the assembly-report stage ledger emitted by prepare-build.
 *
 * Every declared stage starts pending. `prepare_build` is immediately marked
 * completed or blocked from the source/spec readiness result, while `setup` is
 * pending only when starter scaffold adoption is required and skipped otherwise.
 */
function createInitialAssemblyReportStages({ scaffoldRequired, blockers, outputs, declaredScopeSkips = [] }) {
  const stages = Object.fromEntries(
    ASSEMBLY_REPORT_STAGE_KEYS.map((stage) => [stage, createStage(stage, "pending")])
  );
  // "completed_partial" is terminal under the prefix-matching stage contract
  // (STAGE_TERMINAL_STATUS_PREFIXES): declared out-of-scope pages do not hold
  // the ladder, they are recorded on the stage so downstream consumers can see
  // exactly which pages assemble from the template family instead of source HTML.
  stages.prepare_build = createStage("prepare_build", prepareBuildStageStatus({ blockers, declaredScopeSkips }), {
    outputs,
    blockers,
    ...(declaredScopeSkips.length ? { declared_out_of_scope: declaredScopeSkips } : {}),
  });
  stages.setup = createStage("setup", scaffoldRequired ? "pending" : "skipped");
  return stages;
}

// `orderPathDepth` is the operator's `--order-path-depth` (validated by
// parseOrderPathDepthFlag against ORDER_PATH_DEPTHS); the seed is `common`.
function createProofPolicy({ orderPathDepth = null } = {}) {
  return {
    browser_qa_required: true,
    typed_card_depth: "common",
    localhost_development_domain_allowed: true,
    non_localhost_origin_allowlist_required: true,
    order_path_depth: orderPathDepth || "common",
    operator_approval_state: "not_required_global_test_cards",
    qa_portal_publish_default: true,
  };
}

// The readiness rule states what is missing; the operator also needs the input
// channel that supplies it. Source screenshot proof is seeded only by the
// source-html manifest's pages[].screenshots[], which is documented nowhere in
// the blocking reason itself.
// `packagePath` is where this run emitted the package, relative to the target
// repo: under the funnel's runtime directory.
const designSourcePackageRemedy = (packagePath = DESIGN_SOURCE_PACKAGE_REL_PATH, adopt = null) => adopt
  ? `Resolve the source blockers, then rerun prepare-build/start with --adopt ${shellToken(adopt)} and the original spec and target inputs. Built pages remain the design source (built first); nothing is compared to a design.`
  : [
  `Supply the missing source proof through pages[].screenshots[] in ${SOURCE_HTML_MANIFEST_REL_PATH}`,
  "under the source root, or in a manifest anywhere else named by --design-manifest <path>",
  "(one available desktop record and one available mobile record per renderable page);",
  `then, if no downstream stage has consumed it, remove the Design Source Package this blocked run emitted at ${packagePath}`,
  "and rerun prepare-build/start.",
  'See "Clearing DESIGN_SOURCE_PACKAGE_NOT_READY" in docs/design-source-package.md.',
].join(" ");
// Only the two reason shapes that screenshot proof resolves get the remedy:
// the missing-proof claim and its blocked source capture TODOs
// (capture-<surface>-<viewport>). The template-reference capture TODO
// (capture-<surface>-template-<viewport>), coverage, gap, divergence, and
// exception reasons keep their own wording.
const DESIGN_SOURCE_PACKAGE_REMEDY_REASON = /source_screenshot proof\.$|^Source TODO "capture-(?![^"]*-template-)[^"]*" is /;

function designSourcePackageBlockers(prepared, targetRepo, adopt = null) {
  if (!["blocked", "pending"].includes(prepared.value?.readiness?.status)) return [];
  const remedy = designSourcePackageRemedy(prepared.path && targetRepo ? relFromDir(targetRepo, prepared.path) : undefined, adopt);
  return (prepared.value.readiness.blocking_reasons || []).map((message, index) => ({
    code: "DESIGN_SOURCE_PACKAGE_NOT_READY",
    stage: "prepare_build",
    message: adopt || DESIGN_SOURCE_PACKAGE_REMEDY_REASON.test(message) ? `${message} ${remedy}` : message,
    detail: {
      blocker_index: index,
      readiness_status: prepared.value.readiness.status,
      material_fingerprint: prepared.value.material_fingerprint,
    },
  }));
}

// Document-wrapper policy, selected by an operator through two channels.
// Split in two so the argv half is validated with the other up-front flag
// checks — before prepare-build has written anything — and only the
// precedence resolution waits on the manifest the intake read.
function parseWrapperPolicyFlag(args) {
  const raw = args["wrapper-policy"];
  // A bare `--wrapper-policy` with no value parses as `true`. Falling through
  // to the manifest or the default there would silently ignore an operator's
  // explicit intent, so treat it as the malformed flag it is.
  if (raw === true) {
    throw new Error(
      `--wrapper-policy needs a value. Accepted values: ${ADAPTER_WRAPPER_POLICIES.join(", ")}.`,
    );
  }
  const flag = optionalString(raw);
  if (flag && !isWrapperPolicy(flag)) {
    throw new Error(
      `Unsupported --wrapper-policy ${JSON.stringify(flag)}. Accepted values: ${ADAPTER_WRAPPER_POLICIES.join(", ")}. ` +
      `See docs/source-adapters.md "Source preparation check".`,
    );
  }
  return flag;
}

// --design-manifest <path>: read the source-html manifest from outside the
// source root. Validated with the other argv checks so a bad path fails before
// prepare-build has written anything. A bare flag, a missing file, or a
// directory are errors: the operator named the file, so silently falling back
// to filesystem matching would discard the declaration they made.
function parseDesignManifestFlag(args) {
  const raw = requireDesignManifestValue(args);
  if (raw == null) return null;
  const path = resolve(raw);
  if (!existsSync(path) || !statSync(path).isFile()) {
    throw new Error(`Design manifest does not exist or is not a file: ${path}`);
  }
  return path;
}

// An optional intake flag that, when given, must carry a value. Returns the
// trimmed value, or null when the flag is absent.
function requireIntakeFlagValue(args, flag, what) {
  if (!Object.hasOwn(args, flag)) return null;
  const raw = args[flag];
  if (!isNonEmptyString(raw)) throw new Error(`--${flag} needs a value: ${what}.`);
  return raw.trim();
}

// The same vocabulary inspectBrandTheme enforces, checked on argv alone.
function parseIntakeThemePolicyFlag(args) {
  const accepted = `Accepted values: ${[...THEME_POLICIES].join(", ")}.`;
  if (!Object.hasOwn(args, "theme-policy")) return null;
  const raw = args["theme-policy"];
  if (!isNonEmptyString(raw)) throw new Error(`--theme-policy needs a value. ${accepted}`);
  const value = raw.trim();
  if (!THEME_POLICIES.has(value)) throw new Error(`Unsupported --theme-policy ${JSON.stringify(value)}. ${accepted}`);
  return value;
}

function requireDesignManifestValue(args) {
  const raw = args["design-manifest"];
  if (raw != null && (raw === true || !isNonEmptyString(raw))) {
    throw new Error("--design-manifest needs a value: the path of a source-html-manifest/v0 JSON file.");
  }
  return raw;
}

// Same precedence the template family uses (docs/build-packet.md
// "Authoring-Time Hints"): an explicit CLI flag beats a declared file hint,
// and with neither the default stands. The vocabulary is the adapter
// contract's own — there is no second policy list.
function resolveWrapperPolicy({ flag, manifest }) {
  if (flag) return { value: flag, source: "--wrapper-policy" };
  const declared = optionalString(manifest?.wrapper_policy);
  // An out-of-vocabulary manifest value never reaches here: the manifest
  // validator rejects it at read time and the manifest is dropped with a
  // warning, which also happens before anything is written.
  if (declared && isWrapperPolicy(declared)) {
    return { value: declared, source: "source-html manifest wrapper_policy" };
  }
  return { value: DEFAULT_WRAPPER_POLICY, source: "default" };
}

async function prepareBuild(args, options = {}) {
  const specPath = resolve(requireArg(args, "spec"));
  const sourceRoot = resolve(requireArg(args, "source"));
  const targetRepo = resolve(requireArg(args, "target"));
  // A --map-id spec already fetched, whose cache write waits for the lock.
  const publishSpec = typeof options.publishSpec === "function" ? options.publishSpec : null;
  if (!publishSpec && !existsSync(specPath)) throw new Error(`CampaignSpec does not exist: ${specPath}`);
  if (!existsSync(sourceRoot) || !statSync(sourceRoot).isDirectory()) throw new Error(`Source root is not a directory: ${sourceRoot}`);
  // Which funnel this is decides where its packet and records go (#719): a
  // project's first funnel uses the default packet and the project-level
  // .campaign-runtime/, every later one its own (planFunnelWorkspace). The
  // route is read here, before the lock, and checked again under it.
  const plannedSpec = options.fetchedSpec || readSpecForRoute(specPath);
  const plannedRoute = intakeRouteSlug(plannedSpec, args);
  const routeBound = Boolean(plannedSpec && campaignIdentity(plannedSpec, args).mapPublicRouteSlug);
  // Validate a binding before even creating a missing --map-id target.
  // The cache write used to create it on its way to fetched-specs/.
  if (publishSpec && !existsSync(targetRepo)) mkdirSync(targetRepo, { recursive: true });
  if (!existsSync(targetRepo) || !statSync(targetRepo).isDirectory()) throw new Error(`Target repo is not a directory: ${targetRepo}`);
  const sourceRoute = intakePageKitRoute(targetRepo, sourceRoot);
  const planFunnel = () => plannedRoute
    ? refusing(() => planFunnelWorkspace(targetRepo, plannedRoute, {
      packetPath: args.out || null, force: args.force === true, routeBound,
      sourceRoute: args.route || args["public-route-slug"] ? null : sourceRoute,
      routeHasPages: Boolean(sourceRoute && isRouteComponent(plannedRoute) && listPageKitPageFiles(join(targetRepo, "src", plannedRoute), plannedRoute,
        { assetsHtmlIgnored: pageKitIgnoresAssetsHtml(targetRepo) })?.length),
    }))
    : { packetPath: resolve(args.out || join(targetRepo, DEFAULT_PACKET_FILENAME)), runtimeRelPath: RUNTIME_DIR_REL_PATH, scoped: false, addedBeside: null };
  const funnel = planFunnel();
  const sidecars = campaignSidecarPaths(targetRepo, funnel.runtimeRelPath);
  const packetPath = funnel.packetPath;
  const contextPath = resolve(args["context-out"] || sidecars.contextPath);
  const reportPath = resolve(args["report-out"] || sidecars.reportPath);
  const doctorOutPath = resolve(args["doctor-out"] || sidecars.doctorOutPath);
  const briefPath = resolve(args["brief-out"] || join(sidecars.runtimeDir, relative(RUNTIME_DIR_REL_PATH, BUILD_BRIEF_NORMALIZED_REL_PATH)));
  return withDesignSourcePublication({
    targetRepo,
    runtimeDir: sidecars.runtimeDir,
    outputs: { packetPath, contextPath, reportPath, doctorOutPath, briefPath },
    force: args.force === true,
    publishSpec,
  }, (publication) => prepareBuildUnderLock({ args, options, specPath, sourceRoot, targetRepo, publication, funnel: { ...funnel, route: plannedRoute }, planFunnel }));
}

// A spec that cannot be read here is read again, and refused, under the lock.
function readSpecForRoute(specPath) {
  try {
    return readJson(specPath);
  } catch {
    return null;
  }
}

// The public route slug intake will use, from the flag or the spec; null when
// neither names one (prepare-build then refuses under the lock).
function intakeRouteSlug(spec, args) {
  if (!isObject(spec)) return optionalString(args.route) || optionalString(args["public-route-slug"]) || null;
  return normalizePublicRouteSlug(campaignIdentity(spec, args).publicRouteSlug) || null;
}

function prepareBuildUnderLock({
  args,
  options,
  specPath,
  sourceRoot,
  targetRepo,
  publication,
  funnel,
  planFunnel,
}) {
  const { packetPath, contextPath, reportPath, doctorOutPath, briefPath, designSourcePackagePath } = publication.paths;
  // #531: a host-prefixed route ("shop.example.com/route/upsell/") in a Map
  // fetched by this run is reduced to its rooted path before anything reads
  // the spec. The fresh fetch is intake's own file under
  // .campaign-runtime/fetched-specs/, so the rooted spec replaces it once the
  // Assembly Report recording each change (with the value as fetched) is
  // published, and doctor, polish and QA read what intake read. A local --spec
  // file and a copy reused with --cached-spec are never rewritten: they are
  // read as they are, and doctor blocks on routing_meta.host_prefixed.
  const specOnDisk = readJson(specPath);
  const hostStripped = stripHostPrefixedRoutes(specOnDisk);
  const specSource = options.specInput?.source || "local";
  const strippedSpecBytes = specSource === "remote" && hostStripped.evidence.length
    ? `${JSON.stringify(hostStripped.spec, null, 2)}\n`
    : null;
  const spec = strippedSpecBytes == null ? specOnDisk : hostStripped.spec;
  const specFileHash = strippedSpecBytes == null ? sha256File(specPath) : createHash("sha256").update(strippedSpecBytes).digest("hex");
  const { mapId, publicRouteSlug, mapPublicRouteSlug, localSpecId } = campaignIdentity(spec, args);
  if (!resolveCampaignIdentity({ map_id: mapId, local_spec_id: localSpecId })) {
    throw new Error("CampaignSpec requires exactly one identity: a saved spec_identity.map_id, or an agent-authored spec_identity.local_spec_id (1–64 letters, digits, underscores or hyphens). Keep the local ID stable across revisions; do not invent a Map ID.");
  }
  if (!publicRouteSlug) throw new Error("CampaignSpec has no public route slug. Set spec_identity.public_route_slug or campaign.slug.");
  // The packet and runtime directory were chosen for the route read before
  // the lock; a spec that changed meanwhile would file this funnel's records
  // under another route's.
  if (normalizePublicRouteSlug(publicRouteSlug) !== funnel.route) {
    throw new Error(`The CampaignSpec's public route slug changed while prepare-build waited for the target lock (${JSON.stringify(funnel.route)} became ${JSON.stringify(publicRouteSlug)}). Re-run prepare-build.`);
  }
  // Another funnel set up while this run waited can change where this one
  // belongs (two first funnels started at once in an empty project). The
  // paths this run writes were fixed before the lock, so it stops instead.
  const replanned = planFunnel();
  if (replanned.packetPath !== funnel.packetPath || replanned.runtimeRelPath !== funnel.runtimeRelPath) {
    throw new Error(
      `Another funnel was set up in ${targetRepo} while prepare-build waited for the target lock, so route ${JSON.stringify(funnel.route)} now belongs at `
      + `${replanned.packetPath} with its records under ${replanned.runtimeRelPath}/, not ${funnel.packetPath} and ${funnel.runtimeRelPath}/. Re-run prepare-build.`,
    );
  }

  // Dispatch validated the argv-only flags before spec resolution, including
  // the value forms of --template-family, --allow-uncertified-template,
  // --theme-policy and --brief (#477). Only the manifest's filesystem check
  // remains here, before preparation writes.
  const sourceKind = options.sourceKind;
  const wrapperPolicyFlag = options.wrapperPolicyFlag;
  const designManifestPath = parseDesignManifestFlag(args);
  const orderPathDepthFlag = options.orderPathDepthFlag;

  const activePages = activeSpecPages(spec);
  const htmlFiles = collectHtmlFiles(sourceRoot);
  const explicitTemplateFamily = optionalString(args["template-family"]);
  const hintedTemplateFamily = preferredTemplateFamily(spec);
  const templateSelection = resolveTemplateFamilySelection({
    flag: explicitTemplateFamily,
    hint: hintedTemplateFamily,
  });
  const templateFamily = templateSelection.value;
  // The Design Source Package builds on the same family the packet locks. It
  // used to take the CampaignSpec hint first, so a --template-family override
  // produced a package whose template-stock TODOs named a family the build
  // would never use ("Link demeter ... " on an olympus-mv-two-step packet).
  const designSourceTemplateFamily = templateFamily;
  const commerceCatalogPath = optionalString(args["commerce-catalog"], defaultCommerceCatalogPath());
  // The toolkit's own catalog is not recorded on the packet (path: null): it
  // ships with every install, so a packet-relative path to this checkout's
  // copy would only be right on the machine that ran prepare-build. An
  // operator-supplied --commerce-catalog inside the campaign repo is recorded
  // relative to the packet, as before.
  const commerceCatalogIsToolkitDefault = resolve(commerceCatalogPath) === resolve(defaultCommerceCatalogPath());
  const commerceCatalog = resolveCommerceCatalog(commerceCatalogPath);
  const templateLocked = Boolean(explicitTemplateFamily) && !isUnresolvedTemplateFamily(templateFamily);
  // Certified-template gate, enforced at the entry point: a decided family
  // must be certified (commerce catalog + brand contract) or the operator
  // must record the uncertified decision explicitly. Failing HERE — before
  // any packet exists — keeps "build on an uncertified template" from ever
  // being a default road.
  const uncertifiedReason = optionalString(args["allow-uncertified-template"]);
  const familyDecided = !isUnresolvedTemplateFamily(templateFamily);
  const familyCertified = familyDecided && isCertifiedTemplateFamily(templateFamily, commerceCatalog);
  if (familyDecided && !familyCertified && !uncertifiedReason) {
    throw new Error(
      `Template family "${templateFamily}" is not certified. Certified families: ${[...certifiedTemplateFamilies(commerceCatalog)].sort().join(", ")}. ` +
      `Pick a certified family, or pass --allow-uncertified-template "<reason>" to record an explicit waiver (deterministic assembly, residue QA, and pricing contracts will not cover the build).`,
    );
  }
  const templateCertification = familyDecided
    ? familyCertified
      ? { certified: true }
      : { certified: false, waiver: { reason: uncertifiedReason, waived_by: optionalString(args["waived-by"], "operator"), waived_at: new Date().toISOString() } }
    : null;
  // Certification freshness (#263), from the vendored catalog snapshot only:
  // say which SDK the family was last verified against and which SDK is
  // current, right where the gate decides. stderr keeps --json stdout clean.
  // The line prints for ANY decided family present on the vendored catalog —
  // including one whose certification was waived via
  // --allow-uncertified-template: freshness is exposure, and a waiver is an
  // explicit certification decision, not a reason to hide what the catalog
  // still records. The waived path is labeled so it can never be mistaken
  // for the certified-gate line.
  if (familyDecided && Object.prototype.hasOwnProperty.call(commerceCatalog?.families || {}, templateFamily)) {
    const freshnessLine = renderTemplateFreshness(assessTemplateFreshness({
      family: templateFamily,
      catalog: commerceCatalog,
      sdkSupportPolicy: defaultSdkSupportPolicy(),
    }));
    const waivedLabel = familyCertified ? "" : "certification waived — ";
    console.warn(`[campaigns-os prepare-build] ${waivedLabel}${freshnessLine}`);
  }
  const templateCandidates = hintedTemplateFamily
    ? [{ family: hintedTemplateFamily, source: "CampaignSpec preferred_template_family", confidence: "hint" }]
    : [];
  const outputDir = optionalString(args["output-dir"], `src/${publicRouteSlug}`);
  const sourceIntake = createSourceHtmlIntake({
    sourceRoot,
    specPages: activePages,
    htmlFiles,
    publicRouteSlug,
    mapPublicRouteSlug,
    outputDir,
    buildScope: isObject(spec.build_scope) ? spec.build_scope : null,
    manifestPath: designManifestPath,
    templateFamily: familyDecided ? templateFamily : null,
  });
  // An explicit --design-manifest that does not read as a manifest is an
  // error, not the warning-plus-filesystem-fallback the default path gets:
  // nothing has been written yet, and the operator named the file.
  if (designManifestPath && sourceIntake.manifestResult.warning) {
    throw new Error(sourceIntake.manifestResult.warning.replace(/ Falling back to filesystem matching\.$/, ""));
  }
  const declaredScopeSkips = sourceIntake.declaredSkips || [];
  const templateStockPageIds = declaredScopeSkips.map((skip) => skip.page_id).filter(isNonEmptyString);
  const buildScopeReasonsInvalid = isObject(spec.build_scope)
    && spec.build_scope.reasons != null
    && !Array.isArray(spec.build_scope.reasons);
  const manifestResult = sourceIntake.manifestResult;
  const manifestWarnings = sourceIntake.manifestWarnings;
  // Template-family precedence, said out loud. The flag has always beaten the
  // CampaignSpec hint; printing the losing value is what keeps an operator
  // from reading a packet built on the flag as agreement with the spec.
  // stderr keeps --json stdout clean, as with the freshness line above.
  if (templateSelection.overridden) {
    console.warn(
      `[campaigns-os prepare-build] template family "${templateSelection.flag}" selected by ${templateSelection.source}; ` +
      `CampaignSpec preferred_template_family "${templateSelection.hint}" is a hint and was overridden. ` +
      `Recorded on the assembly report as warning ${TEMPLATE_FAMILY_HINT_OVERRIDDEN}.`,
    );
  }
  const wrapperPolicy = resolveWrapperPolicy({ flag: wrapperPolicyFlag, manifest: manifestResult.manifest });
  if (wrapperPolicy.value !== DEFAULT_WRAPPER_POLICY) {
    console.warn(
      `[campaigns-os prepare-build] wrapper_policy "${wrapperPolicy.value}" selected by ${wrapperPolicy.source}; ` +
      `recorded on the packet at source_html.adapter_contract.wrapper_policy.`,
    );
  }
  const matched = {
    mappings: sourceIntake.mappings,
    prompts: sourceIntake.prompts,
    decisions: sourceIntake.decisions,
  };
  for (const warning of manifestWarnings) {
    console.warn(`[campaigns-os prepare-build] ${warning}`);
  }
  // Root-served campaigns: the spec may declare campaign.route_root "/"
  // (whole funnel served from the site root, no slug prefix). Canonicalize at
  // intake and carry only the canonical form onto the packet — the packet
  // schema and validateRouteRootDeclaration accept exactly "/" or
  // "/<public_route_slug>/", so a lenient spec shape ("/<slug>", trailing
  // noise) is normalized here and a foreign prefix fails fast instead of
  // producing a packet doctor will reject later.
  const rawSpecRouteRoot = optionalString(spec.spec_identity?.route_root)
    || optionalString(spec.campaign?.route_root);
  let specRouteRoot = null;
  if (rawSpecRouteRoot) {
    specRouteRoot = intakeRouteRoot(rawSpecRouteRoot, publicRouteSlug, mapPublicRouteSlug);
    if (!specRouteRoot) {
      throw new Error(`CampaignSpec declares route_root ${JSON.stringify(rawSpecRouteRoot)}, which is neither "/" (root-served) nor "/${publicRouteSlug}/" (the public route slug). Fix the spec's route_root or public route slug before assembly.`);
    }
  }
  const liveUrlPath = optionalString(args["live-url-path"], specRouteRoot === "/" ? "/" : `/${publicRouteSlug}/`);
  const themePolicy = optionalString(args["theme-policy"], "inspect_only");
  const portable = (path) => relFromDir(targetRepo, path);
  const commerceZoneFindings = inspectCommerceZones(sourceRoot, htmlFiles);
  const sourceAssetCrawl = crawlSourceAssetPaths({
    sourceRoot,
    htmlFiles,
    pageMappings: matched.mappings,
  });
  const briefDiscovery = inferBuildBriefPath({
    explicitPath: optionalString(args.brief),
    sourceRoot,
    targetRepo,
  });
  // The report and normalized brief this run replaces: the report's brief
  // mode keeps an existing prepared campaign prepared (when it is this
  // campaign's report), and the previous brief carries field provenance.
  const priorBriefInputs = priorBriefInputsForIntake({ reportPath, briefPath, identity: { spec: { map_id: mapId, ...(localSpecId ? { local_spec_id: localSpecId } : {}) }, campaign: { public_route_slug: publicRouteSlug } } });
  const buildBrief = createCampaignBuildBriefArtifact({
    designFiles: resolveDesignFileReferences({ activePages, mappings: matched.mappings, manifest: manifestResult.manifest }).pages,
    inputPath: briefDiscovery?.path || null,
    inputSource: briefDiscovery?.source || null,
    spec,
    activePages,
    pageMappings: matched.mappings,
    templateFamily,
    sourceAssetCrawl,
    commerceZoneFindings,
    boundReportMode: priorBriefInputs.boundReportMode,
    previousNormalizedBrief: priorBriefInputs.previousNormalizedBrief,
  });
  if (buildBrief.inputPath && buildBrief.artifact?._meta) {
    buildBrief.artifact._meta.input_path = relFromFile(briefPath, buildBrief.inputPath);
  }
  const briefBindings = briefIntakeBindings(buildBrief);
  // The packet settings this run writes, checked against the packet on disk
  // before anything is published.
  const deploySettings = {
    target: optionalString(args["deploy-target"], "unknown"),
    preview_url: optionalString(args["preview-url"]),
  };
  const buildBriefPrompts = buildBrief.mode === "prepared" ? [] : buildBrief.questions.map((question) => ({
    code: `BUILD_BRIEF_${toConstantCase(question.id)}`,
    stage: "prepare_build",
    message: question.question,
    detail: {
      field: question.field,
      reason: question.reason,
      options: question.options,
      blocking: question.blocking,
    },
  }));
  const sourceBlockers = matched.prompts.map((prompt) => ({
    code: prompt.code,
    stage: prompt.stage,
    message: prompt.message,
    ...(prompt.page_id ? { page_id: prompt.page_id } : {}),
    ...(prompt.detail ? { detail: prompt.detail } : {}),
  }));
  const briefBlockers = buildBrief.blockers.map((gate) => ({
    code: gate.code,
    stage: "prepare_build",
    message: gate.message,
    field: gate.field || null,
  }));
  const briefQuestionBlockers = buildBrief.mode === "prepared"
    ? buildBrief.questions.map((question) => ({
        code: `BUILD_BRIEF_${toConstantCase(question.id)}`,
        stage: "prepare_build",
        message: question.question,
        field: question.field,
      }))
    : [];
  const designSourcePackage = publication.package({
    adopted: Boolean(args.adopt),
    plannedPacket: {
      campaign: { allowed_domains_confirmed: args["allowed-domains-confirmed"] === true },
      deploy: { ...deploySettings, production_url: optionalString(args["production-url"]) },
      qa: { proof_policy: { order_path_depth: orderPathDepthFlag || "common" } },
    },
    activePages,
    mappings: matched.mappings,
    manifestResult,
    sourceAssetCrawl,
    templateFamily: designSourceTemplateFamily,
    templateStockPageIds,
    commerceCatalog,
    sourceRoot,
    mapId,
    publicRouteSlug,
  });
  const designSourceBlockers = designSourcePackageBlockers(designSourcePackage, targetRepo, args.adopt ? `src/${publicRouteSlug}` : null);
  const blockers = [...sourceBlockers, ...briefBlockers, ...briefQuestionBlockers, ...designSourceBlockers];
  const adapterDecisions = createAdapterDecisions({ commerceZoneFindings, wrapperPolicy: wrapperPolicy.value });
  const proofPolicy = createProofPolicy({ orderPathDepth: orderPathDepthFlag });

  const packet = {
    schema_version: PACKET_SCHEMA,
    generated_at: new Date().toISOString(),
    // The kernel version that prepared this packet: the second pin source
    // `tooling status` reads when the project declares no exact devDependency.
    campaigns_os_version: packageVersion(),
    campaign: {
      public_route_slug: publicRouteSlug,
      ...(mapPublicRouteSlug ? { map_public_route_slug: mapPublicRouteSlug } : {}),
      ...(specRouteRoot ? { route_root: specRouteRoot } : {}),
      campaign_directory: optionalString(args["campaign-directory"], basename(outputDir)),
      live_url_path: liveUrlPath,
      campaigns_app_url: optionalString(args["campaigns-app-url"]),
      api_key_source: optionalString(args["api-key-source"], "env:CAMPAIGNS_API_KEY"),
      allowed_domains_confirmed: args["allowed-domains-confirmed"] === true,
    },
    spec: {
      map_id: mapId,
      ...(localSpecId ? { local_spec_id: localSpecId } : {}),
      spec_url: localSpecId ? null : spec.spec_identity?.spec_url || null,
      local_path: relFromFile(packetPath, specPath),
    },
    design_source_package: designSourcePackage.referenceFor(packetPath),
    source_html: {
      root: relFromFile(packetPath, sourceRoot),
      pages: matched.mappings,
      adapter_contract: cloneJson(adapterDecisions),
    },
    build_brief: {
      schema_version: BUILD_BRIEF_SCHEMA,
      mode: buildBrief.mode,
      status: buildBrief.artifact.status,
      input_path: buildBrief.inputPath ? relFromFile(packetPath, buildBrief.inputPath) : null,
      normalized_path: relFromFile(packetPath, briefPath),
      question_count: buildBrief.questions.length,
      gate_count: buildBrief.gates.length,
      ...briefBindings,
    },
    assembly: {
      implementation: "next-campaigns-build",
      target_repo: relFromFile(packetPath, targetRepo),
      // Recorded only for a funnel that is not the project's first; absent,
      // the records are under the project-level .campaign-runtime/.
      ...(funnel.scoped ? { runtime_dir: funnel.runtimeRelPath } : {}),
      output_dir: outputDir,
      template_family: isUnresolvedTemplateFamily(templateFamily) ? "undecided" : templateFamily,
      template_decision_notes: templateLocked
        ? `Template family locked by prepare-build --template-family ${templateFamily}.`
        : hintedTemplateFamily
          ? `CampaignSpec hints ${hintedTemplateFamily}; operator must still lock the template family before commerce wiring.`
          : "Template family must be locked before commerce wiring.",
      template_lock: {
        locked: templateLocked,
        locked_by: templateLocked ? "operator_flag" : null,
        confidence: templateLocked ? "high" : "none",
        evidence: templateLocked ? ["prepare-build --template-family"] : [],
      },
      template_certification: templateCertification,
      commerce_catalog: {
        required: true,
        family: templateLocked ? templateFamily : null,
        version: null,
        path: commerceCatalogIsToolkitDefault ? null : relFromFile(packetPath, commerceCatalogPath),
      },
      compatible_outputs: ["static-html", "campaign-cart-sdk"],
    },
    deploy: {
      ...deploySettings,
      production_url: optionalString(args["production-url"]),
      live_url_path: liveUrlPath,
    },
    qa: {
      proof_policy: proofPolicy,
      test_order_policy_notes: "Test Orders use global test cards that bypass the gateway and create no transactions, but each creates a real store order record. Unless the operator has already said test orders are fine for this campaign, ask once, up front, before placing test orders; then run `qa run --test-order common`: when every actual terminal path in the selected checkout topology fits under the flood cap, common runs them all (effective depth `full`, reason `under_cap`); above the cap it runs checkout, first-offer accept/decline and a deduplicated shortest real receipt path, then adds the shortest path that clicks the decline on each offer or downsell page no planned path declines yet, up to the cap, and names any page left out. The `browser-test-order:upsell-action-coverage` verdict row warns naming each offer page whose decline no executed order clicked. Use `--test-order full` for every actual terminal path in the selected checkout topology; cycles, missing routes, and reachable nonterminals block exhaustive proof before browser launch. Use `--test-order tiers` (or `tiers:common` / `tiers:full`) to drive one strict-selection order per selector tier the CampaignSpec declares on the checkout page, crossed with those path shapes; order-bump rows marked `is_order_bump` or `is_upsell` are add-ons, not tiers, so a three-tier checkout with one bump plans 3 tiers, and `--select-package <ref[:qty],...>` narrows a tiers run to the listed tiers. The default accidental-flood cap is 6, and an overflow names the exact explicit `--max-test-orders` raise and lists the planned paths (up to 40 ids, the remainder counted). That cap bounds planned paths; `--max-order-creations` bounds actual order creations, defaults to the planned path count, and is reserved before each submit. Localhost on any port is a globally allowed Development domain; non-localhost preview/production origins still need SDK origin allowlist confirmation. There is no permission flag; depth controls coverage after the operator has answered.",
    },
    notes: "Generated by campaigns-os prepare-build. Replace demo refs from CampaignSpec/API before launch.",
  };

  // Everything a rerun of this command needs, as the operator passed it
  // (provenance, not derived state): `next` replays it verbatim when the
  // prepare-build stage blocks. Paths are portable (target-relative) like
  // the rest of the context; a consumer resolves them against the target.
  const specInput = options.specInput || null;
  const intake = {
    spec_source: specInput?.source || "local",
    spec_path: specInput?.source === "local" || !specInput
      ? portable(specPath)
      : null,
    map_id: specInput?.mapId || null,
    proxy_base: specInput?.proxyBase || null,
    // The Map revision stays the one fetched; the local material hash is the
    // spec as written after host stripping, so the two still read as aligned.
    saved_map_revision: specInput?.savedMapRevision
      ? (strippedSpecBytes == null ? specInput.savedMapRevision : { ...specInput.savedMapRevision, local_spec_material_hash: specMaterialHash(spec) })
      : null,
    source_root: portable(sourceRoot),
    ...(args.adopt ? { adopt: `src/${publicRouteSlug}` } : {}),
    target_repo: portable(targetRepo),
    template_family: explicitTemplateFamily || null,
    brief_path: optionalString(args.brief) ? portable(resolve(args.brief)) : null,
    design_manifest_path: designManifestPath ? portable(designManifestPath) : null,
    allow_uncertified_template: uncertifiedReason || null,
    wrapper_policy: wrapperPolicyFlag || null,
    packet_path: portable(packetPath),
  };
  const context = {
    schema_version: CONTEXT_SCHEMA,
    generated_at: new Date().toISOString(),
    source_adapter: sourceKind,
    intake,
    status: blockers.length ? "blocked" : "prepared",
    packet_path: portable(packetPath),
    report_path: portable(reportPath),
    design_source_package: designSourcePackage.referenceFor(contextPath),
    spec: {
      path: portable(specPath),
      hash: specFileHash,
      material_hash: specMaterialHash(spec),
      route_masked_material_hash: routeMaskedSpecMaterialHash(spec),
      active_pages: activePages.map((page) => ({
        id: page.id,
        type: page.type || null,
        label: page.label || null,
        page_url: publicRouteForPage(page),
      })),
    },
    source: {
      root: portable(sourceRoot),
      html_files: htmlFiles,
      manifest: manifestResult.manifest
        ? {
            path: portable(manifestResult.path),
            schema_version: manifestResult.manifest.schema_version,
            generator: manifestResult.manifest.generator || null,
            generated_at: manifestResult.manifest.generated_at || null,
            campaign_slug: manifestResult.manifest.campaign_slug || null,
            page_count: Array.isArray(manifestResult.manifest.pages) ? manifestResult.manifest.pages.length : 0,
            file_count: Array.isArray(manifestResult.manifest.files) ? manifestResult.manifest.files.length : 0,
            producer_provenance: manifestResult.manifest.producer_provenance || null,
          }
        : null,
      manifest_warnings: manifestWarnings,
      ambiguous_candidates: sourceIntake.ambiguousCandidates,
      manifest_draft: sourceIntake.manifestDraft,
      asset_crawl: sourceAssetCrawl,
    },
    build_brief: {
      schema_version: BUILD_BRIEF_SCHEMA,
      mode: buildBrief.mode,
      status: buildBrief.artifact.status,
      input_path: buildBrief.inputPath ? portable(buildBrief.inputPath) : null,
      normalized_path: portable(briefPath),
      question_count: buildBrief.questions.length,
      gate_count: buildBrief.gates.length,
      questions: buildBrief.questions,
      gates: buildBrief.gates,
      ...briefBindings,
    },
    page_map: matched.mappings.map((mapping) => ({
      page_id: mapping.page_id,
      source_path: mapping.path || null,
      skip_reason: mapping.skip_reason || null,
      output_path: mapping.page_kit?.output_path ? portable(resolve(targetRepo, mapping.page_kit.output_path)) : null,
      page_kit: mapping.page_kit || null,
    })),
    scaffold: {
      mode: existsSync(resolve(targetRepo, outputDir)) ? "existing" : "fresh",
      required: !existsSync(resolve(targetRepo, outputDir)),
      target_repo: ".",
      output_dir: portable(resolve(targetRepo, outputDir)),
      handoff_skill: existsSync(resolve(targetRepo, outputDir)) ? "next-campaigns-build" : "next-campaigns-os-setup",
      handoff_artifact: `${funnel.runtimeRelPath}/setup-handoff.json`,
      reason: existsSync(resolve(targetRepo, outputDir))
        ? "Target campaign output directory already exists."
        : "Target campaign output directory is missing; scaffold before build.",
    },
    template: {
      family: packet.assembly.template_family,
      locked: templateLocked,
      lock: packet.assembly.template_lock,
      candidates: templateCandidates,
    },
    adapter_decisions: cloneJson(adapterDecisions),
    commerce_zone_findings: commerceZoneFindings,
    prompts_required: [...matched.prompts, ...buildBriefPrompts],
    decisions: matched.decisions,
  };

  const themeInspection = inspectBrandTheme({
    packet,
    packetPath,
    context,
    policy: themePolicy,
    force: args.force === true,
  });
  const shouldWriteThemeCss = themeInspection.context_theme?.generated?.can_auto_generate === true;
  const writtenTheme = publication.writeTheme(themeInspection, { writeCss: shouldWriteThemeCss });
  context.theme = {
    ...themeInspection.context_theme,
    wrote: writtenTheme.wrote,
  };
  if (!writtenTheme.ok && Array.isArray(writtenTheme.errors) && writtenTheme.errors.length > 0) {
    context.theme.warnings = [
      ...(context.theme.warnings || []),
      ...writtenTheme.errors.map(themeIssueForReport),
    ];
  }

  // The top-level status/next/blockers are derived from the stages by the same
  // function every later commit of the report runs (stage-ledger.mjs), so
  // prepare-build's first write and a producer's last write spell them alike,
  // against the brief and CampaignSpec material this run binds.
  const report = applyDerivedAssemblyReportSummary(createAssemblyReport({
    packetPath,
    contextPath,
    reportPath,
    specPath,
    sourceRoot,
    sourceKind,
    targetRepo,
    packet,
    context,
    blockers,
    designSourcePackage,
    declaredScopeSkips,
    buildScopeReasonsInvalid,
    templateSelection,
    evidence: strippedSpecBytes == null ? [] : hostStripped.evidence,
  }), { briefMaterial: briefBindings.material, specMaterial: specMaterialHash(spec) });

  // Values a spec left as it is still holds that doctor blocks on. An
  // absolute http(s) page_url is not among them: projection takes its path.
  const unstrippedHostRoutes = strippedSpecBytes == null
    ? hostStripped.evidence.filter((entry) => parseHostPrefixedRoute(entry.from.trim(), { keepAbsolute: true }))
    : [];
  // A cache that cannot be rewritten stops the run before the report that
  // records the stripped hosts is published.
  if (strippedSpecBytes != null) assertFetchedSpecCacheWritable(targetRepo, specPath);
  publication.publish({ packet, brief: buildBrief.artifact, context, report });
  if (unstrippedHostRoutes.length) {
    const changes = unstrippedHostRoutes.map((entry) => `${JSON.stringify(entry.from)} -> ${JSON.stringify(entry.to)}`).join(", ");
    console.warn(specSource === "cache"
      ? `[campaigns-os prepare-build] the cached spec copy ${specPath} holds ${unstrippedHostRoutes.length} host-prefixed route value(s): ${changes}; `
        + "--cached-spec reuses the copy as it is, so it was not changed, and doctor blocks with routing_meta.host_prefixed; re-run without --cached-spec so the Map is fetched and normalised."
      : `[campaigns-os prepare-build] the spec file ${specPath} holds ${unstrippedHostRoutes.length} host-prefixed route value(s) and must be edited to the rooted form: ${changes}; `
        + "it was not changed, and doctor blocks with routing_meta.host_prefixed until it is edited.");
  }
  // Only now that the report holding the evidence is out: a failed publish
  // leaves the copy exactly as fetched, so the rooted copy never exists
  // without the record of what it replaced.
  if (strippedSpecBytes != null) {
    try {
      replaceFetchedSpec(specPath, strippedSpecBytes);
    } catch (error) {
      console.warn(
        `[campaigns-os prepare-build] the assembly report ${reportPath} records the stripped host(s) as ${HOST_STRIPPED_CODE}, `
        + `but the cached spec ${specPath} was not rewritten and still holds the values as fetched: ${error.message}`,
      );
      throw error;
    }
    const changes = hostStripped.evidence.map((entry) => `${JSON.stringify(entry.from)} -> ${JSON.stringify(entry.to)}`).join(", ");
    console.warn(
      `[campaigns-os prepare-build] removed the host from ${hostStripped.evidence.length} CampaignSpec route value(s) and rewrote the fetched copy ${specPath}: ${changes}; `
      + `recorded as ${HOST_STRIPPED_CODE} on the assembly report evidence[].`,
    );
  }

  let doctor = null;
  // Housekeeping for the target's git history: the machine-local half of
  // .campaign-runtime/ (sessions, journals, Run Records, caches, evidence)
  // gets an ignore rule the first time a build touches this repo. The
  // readback bundle and handoff inputs stay committable. Best-effort.
  ensureRuntimeStateIgnored(targetRepo);
  if (options.installContext) installAgentContext(targetRepo, false);
  if (options.runDoctor) {
    doctor = doctorPacket(packetPath, { contextPath, reportPath, outputBaseDir: targetRepo });
    publication.publishDoctorOutput(doctor, { command: options.command });
  }

  const bindingOffer = funnel.bindingOffer ? {
    route: funnel.bindingOffer.route,
    deletePaths: funnel.scoped ? [packetPath, `${funnel.runtimeRelPath}/`]
      : [packetPath, contextPath, reportPath, briefPath, designSourcePackagePath, doctorOutPath].filter(existsSync),
    command: asInvocation(["campaigns-os", options.command || "prepare-build",
      ...Object.entries(args).filter(([key]) => !["_", "source", "route", "adopt", "public-route-slug", "out"].includes(key)
        && !(key === "spec" && options.specInput?.source !== "local" && options.specInput?.mapId))
        .flatMap(([key, value]) => value === true ? [`--${key}`] : [`--${key}`, shellToken(String(value))]),
      "--adopt", shellToken(`src/${funnel.bindingOffer.route}`),
    ].join(" ")),
  } : null;
  return {
    packetPath, contextPath, reportPath, doctorOutPath, briefPath, designSourcePackagePath,
    designSourcePackageMode: designSourcePackage.mode,
    packet, context, report, doctor,
    ...(bindingOffer ? { funnelBindingOffer: bindingOffer } : {}),
    ...(funnel.addedBeside ? { funnelAddedBeside: funnel.addedBeside } : {}),
  };
}

export function inspectCommerceZones(sourceRoot, htmlFiles) {
  const findings = [];
  const attrPattern = /\b(data-next-[a-zA-Z0-9-]+)/g;
  const commerceZoneAttrPattern = /\bdata-commerce-zone\s*=\s*["']([^"']+)["']/gi;
  const commerceSlotAttrPattern = /\bdata-commerce-slot\s*=\s*["']([^"']+)["']/gi;
  const sdkOwnedPattern = /sdk-owned|provided\s+by\s+the\s+(?:[a-z0-9-]+\s+)?starter-template\s+sdk\s+contract|provided\s+by\s+the\s+(?:[a-z0-9-]+\s+)?checkout\s+commerce\s+surface/i;
  for (const file of htmlFiles) {
    const content = readFileSync(join(resolve(sourceRoot), file.path), "utf8");
    const lower = content.toLowerCase();
    attrPattern.lastIndex = 0;
    commerceZoneAttrPattern.lastIndex = 0;
    commerceSlotAttrPattern.lastIndex = 0;
    const attrs = [...new Set([...content.matchAll(attrPattern)].map((match) => match[1]))];
    const commerceZones = [
      ...content.matchAll(commerceZoneAttrPattern),
      ...content.matchAll(commerceSlotAttrPattern),
    ].map((match) => match[1]).filter(Boolean);
    const sdkOwnedMarker = sdkOwnedPattern.test(content);
    const sdkOwnedDeclared = sdkOwnedMarker || commerceZones.length > 0;
    const commerceZoneText = commerceZones.join(" ");
    const checkoutCommerceZone = /(checkout|payment|order-summary|summary|cart|submit|shipping)/i.test(commerceZoneText);
    const upsellCommerceZone = /(upsell|downsell)/i.test(commerceZoneText);
    const receiptCommerceZone = /(receipt|thankyou|thank-you)/i.test(commerceZoneText);
    const pathLower = String(file.path || "").toLowerCase();
    const checkoutRuntimeHint = /(^|[/_-])checkout([./_-]|$)/i.test(pathLower)
      || /\bdata-next-checkout(?:=|-)/i.test(content)
      || /\bos-checkout-payment\b/i.test(content)
      || checkoutCommerceZone
      || (sdkOwnedMarker && /(checkout|payment|order-summary|summary|cart|submit|shipping)/i.test(content));
    const upsellRuntimeHint = /(^|[/_-])(up|down)?sell([./_-]|$)/i.test(pathLower)
      || /\bdata-next-(?:up|down)?sell(?:=|-)/i.test(content)
      || upsellCommerceZone
      || (sdkOwnedMarker && /(upsell|downsell)/i.test(content));
    const receiptRuntimeHint = /(^|[/_-])(receipt|thankyou|thank-you)([./_-]|$)/i.test(pathLower)
      || receiptCommerceZone
      || (sdkOwnedMarker && /(receipt|thankyou|thank-you)/i.test(content));
    const requiresTemplateShell = sdkOwnedDeclared && (checkoutRuntimeHint || upsellRuntimeHint || receiptRuntimeHint);
    const zones = [];
    if (checkoutRuntimeHint) zones.push("checkout");
    if (checkoutRuntimeHint && (lower.includes("payment") || lower.includes("card number"))) zones.push("payment");
    if (upsellRuntimeHint) zones.push("upsell");
    if (receiptRuntimeHint) zones.push("receipt");
    if (attrs.length > 0) zones.push("sdk_attributes");
    if (commerceZones.length > 0) zones.push("commerce_zones");
    if (sdkOwnedDeclared) zones.push("sdk_owned_declared");
    if (zones.length > 0) {
      findings.push({
        path: file.path,
        zones: [...new Set(zones)],
        commerce_zones: [...new Set(commerceZones)],
        sdk_owned_declared: sdkOwnedDeclared,
        requires_template_shell: requiresTemplateShell,
        sdk_attributes: attrs,
        action: requiresTemplateShell
          ? "adopt_selected_template_family_shell_before_assembly"
          : "review_and_preserve_catalog_surfaces",
      });
    }
  }
  return findings;
}

function assemblyThemeFromContext(theme) {
  if (!isObject(theme)) return null;
  const warnings = Array.isArray(theme.warnings) ? theme.warnings : [];
  const canApply = theme.generated?.can_generate === true && theme.generated?.stale?.stale !== true;
  const wroteCss = theme.wrote?.css === true;
  return {
    status: theme.status === "blocked"
      ? "blocked"
      : canApply || wroteCss
        ? "needs_review"
        : "skipped",
    css_path: wroteCss || canApply ? theme.generated?.css_path || null : null,
    load_order: "unknown",
    commerce_pages: [],
    evidence: wroteCss
      ? ["prepare-build auto-generated .campaign-runtime/theme/brand-theme.css; build should copy that existing artifact (and brand-fonts.css, when written) into campaign assets and load it after next-core.css on commerce pages."]
      : theme.generated?.can_generate
        ? ["theme inspect found a generatable brand theme; run theme generate or explicit auto policy before applying."]
        : ["theme inspect completed; no generated brand theme was applied during prepare-build."],
    warnings,
    repair_loop_defect: null,
  };
}

function createAssemblyReport({
  packetPath,
  contextPath,
  reportPath,
  specPath,
  sourceRoot,
  sourceKind,
  targetRepo,
  packet,
  context,
  blockers,
  designSourcePackage,
  declaredScopeSkips = [],
  buildScopeReasonsInvalid = false,
  templateSelection = null,
  evidence = [],
}) {
  const scaffoldRequired = context.scaffold.required;
  const portable = (path) => relFromDir(targetRepo, path);
  return {
    schema_version: REPORT_SCHEMA,
    run_id: `asm_${Date.now()}`,
    generated_at: new Date().toISOString(),
    // status, blockers and next are restated from the stages by
    // applyDerivedAssemblyReportSummary before the report is written; the
    // seeds here only keep the schema's required keys in their usual order.
    status: "prepared",
    identity: {
      map_id: packet.spec.map_id,
      ...localSpecIdentityFields(packet.spec),
      public_route_slug: packet.campaign.public_route_slug,
      campaign_directory: packet.campaign.campaign_directory,
      live_url_path: packet.campaign.live_url_path,
      spec_hash: context.spec.hash,
      spec_material_hash: context.spec.material_hash,
    },
    inputs: {
      packet_path: portable(packetPath),
      context_path: portable(contextPath),
      build_brief_path: context.build_brief?.normalized_path || null,
      spec_path: portable(specPath),
      source: { kind: sourceKind, root: portable(sourceRoot) },
      target_repo: ".",
    },
    template_family: {
      value: packet.assembly.template_family,
      locked: packet.assembly.template_lock.locked,
      locked_by: packet.assembly.template_lock.locked_by,
      commerce_catalog_version: null,
      candidates: context.template.candidates,
    },
    stages: createInitialAssemblyReportStages({
      scaffoldRequired,
      blockers,
      declaredScopeSkips,
      outputs: [
        portable(packetPath),
        portable(contextPath),
        context.build_brief?.normalized_path,
        portable(designSourcePackage.path),
        portable(reportPath),
      ].filter(Boolean),
    }),
    decisions: context.decisions,
    build_brief: cloneJson(context.build_brief || {}),
    // origin is the report's own provenance record: the next prepare-build
    // reads it back to tell its own stale output from an operator's package.
    design_source_package: {
      ...designSourcePackage.referenceFor(reportPath),
      origin: designSourcePackage.origin,
    },
    adapter_decisions: cloneJson(context.adapter_decisions || createAdapterDecisions()),
    proof_policy: cloneJson(packet.qa?.proof_policy || createProofPolicy()),
    theme: assemblyThemeFromContext(context.theme),
    evidence: cloneJson(evidence),
    blockers,
    warnings: [
      ...(templateSelection?.overridden
        ? [{
            code: TEMPLATE_FAMILY_HINT_OVERRIDDEN,
            stage: "prepare_build",
            message: `Template family "${templateSelection.flag}" came from ${templateSelection.source} and overrode the CampaignSpec preferred_template_family hint "${templateSelection.hint}". The flag wins by design; re-run without --template-family to build on the spec hint, or update the spec so the two agree.`,
          }]
        : []),
      ...(buildScopeReasonsInvalid
        ? [{
            code: "SOURCE_SCOPE_REASONS_IGNORED",
            stage: "prepare_build",
            message: "CampaignSpec build_scope.reasons is not an array and was ignored; declared out-of-scope pages carry the generic partial-scope reason. Make build_scope.reasons a string array to record the real reasons.",
          }]
        : []),
      ...(declaredScopeSkips.length
        ? [{
            code: "SOURCE_SCOPE_PARTIAL",
            stage: "prepare_build",
            message: `Partial source scope: ${declaredScopeSkips.length} active CampaignSpec page(s) are declared out of source scope and assemble from the template family: ${declaredScopeSkips.map((skip) => skip.page_id).join(", ")}.`,
          }]
        : []),
      ...(context.source?.ambiguous_candidates?.length
        ? [{
            code: "AMBIGUOUS_SOURCE_HTML_CANDIDATES",
            stage: "prepare_build",
            message: `Source HTML filename fallback found ambiguous candidates: ${context.source.ambiguous_candidates.map((entry) => `${entry.page_id}: ${(entry.candidates || []).map((candidate) => candidate.path).join(", ")}`).join("; ")}. Write .campaigns-os/source-html-manifest.json from context.source.manifest_draft, choosing the intended candidate paths before build.`,
            sample: context.source.ambiguous_candidates.map((entry) => `${entry.page_id}: ${(entry.candidates || []).map((candidate) => candidate.path).join(", ")}`),
          }]
        : []),
      ...(context.commerce_zone_findings.length
        ? [{ code: "SOURCE_COMMERCE_REVIEW", stage: "assembly", message: "Source HTML contains possible commerce zones. Preserve catalog-owned runtime surfaces." }]
        : []),
      ...(context.build_brief?.mode === "guided_draft" && context.build_brief?.question_count > 0
        ? [{ code: "BUILD_BRIEF_GUIDED_QUESTIONS", stage: "prepare_build", message: `Generated Campaign Build Brief draft has ${context.build_brief.question_count} high-impact question(s) to confirm before first-shot assembly.` }]
        : []),
      ...sourceAssetWarningsForReport(context.source?.asset_crawl),
    ],
    next: null,
  };
}

function sourceAssetWarningsForReport(assetCrawl) {
  const warnings = Array.isArray(assetCrawl?.warnings) ? assetCrawl.warnings : [];
  return warnings.map((warning) => ({
    code: sourceAssetReportWarningCode(warning.code),
    stage: "assembly",
    message: warning.message,
    sample: warning.sample || [],
  }));
}

function sourceAssetReportWarningCode(code) {
  if (code === "source_asset.root_assets_path") return "SOURCE_ASSET_REWRITE";
  if (code === "source_asset.outside_source_root") return "SOURCE_ASSET_ESCAPE";
  if (code === "source_asset.missing_file") return "SOURCE_ASSET_MISSING";
  if (typeof code === "string" && code.startsWith("source_asset.")) {
    return `SOURCE_ASSET_${toConstantCase(code.slice("source_asset.".length))}`;
  }
  return "SOURCE_ASSET_WARNING";
}

function toConstantCase(value) {
  const normalized = String(value || "")
    .replace(/[^a-zA-Z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .toUpperCase();
  return normalized || "WARNING";
}

// The producer names the four sidecar writers stamp (#312): the two here plus
// DOCTOR_PRODUCER in src/doctor/inspect.mjs. A producer function that is one
// command states its own; the intake body, which serves three, receives the
// dispatched command (`start` | `build`).
const NEXT_PRODUCER = "next";
const QA_RUN_PRODUCER = "qa run";

// Read + parse an injectable contract passed as a --flag <path> to JSON.
// Returns null when the flag is absent; throws a clear error when the file is
// missing or unparseable so an operator sees exactly which flag failed.
function readContractFlag(args, flag) {
  const path = optionalString(args[flag]);
  if (!path) return null;
  const resolved = resolve(path);
  let raw;
  try {
    raw = readFileSync(resolved, "utf8");
  } catch (error) {
    throw new Error(`Could not read --${flag} file ${resolved}: ${error.message}`);
  }
  try {
    return JSON.parse(raw);
  } catch (error) {
    throw new Error(`Could not parse --${flag} JSON at ${resolved}: ${error.message}`);
  }
}

// Every flag `standardize` reads, plus the two flags any command accepts
// (run session + lifecycle journal). Anything else is refused up front: the
// parser stores an unknown token as a key and the run would otherwise proceed
// as if the flag had never been typed.
const STANDARDIZE_FLAGS = [
  "target",
  "family",
  "template-family",
  "slug",
  "sdk-support-policy",
  "field-contract",
  "no-doctor",
  "json",
  "run-id",
  "lifecycle-journal",
];

function rejectUnknownStandardizeFlags(args) {
  const known = new Set(STANDARDIZE_FLAGS);
  const unknown = Object.keys(args).filter((key) => key !== "_" && !known.has(key));
  if (!unknown.length) return;
  throw refused(
    `Unknown flag${unknown.length > 1 ? "s" : ""} for standardize: ${unknown.map((key) => `--${key}`).join(", ")}. Known flags: ${STANDARDIZE_FLAGS.map((key) => `--${key}`).join(", ")}.`,
  );
}

function standardizationReportCommand(args) {
  rejectUnknownStandardizeFlags(args);
  const target = optionalString(args.target);
  if (!target) {
    throw refused("standardize requires --target <campaign-repo> (a Page Kit root, a parent repo, or a Campaign Cart application checkout).");
  }
  const family = optionalString(args.family) || optionalString(args["template-family"]);
  const slug = optionalString(args.slug);
  const sdkSupportPolicy = readContractFlag(args, "sdk-support-policy");
  const fieldContract = readContractFlag(args, "field-contract");
  const report = createStandardizationReport({
    targetRepo: resolve(target),
    slug,
    templateFamily: family,
    sdkSupportPolicy,
    fieldContract,
  });
  if (args["no-doctor"] === true) {
    for (const root of report.roots || []) {
      if (root.built_output?.present) {
        root.built_output.doctor = { status: "skipped", reason: "--no-doctor was provided" };
      }
    }
    return report;
  }
  for (const root of report.roots || []) {
    if (!root.built_output?.present || !root.built_output?.html_count) continue;
    const inferredFamily = optionalString(root.identity?.template_family?.value);
    if (!inferredFamily) {
      root.built_output.doctor = { status: "skipped", reason: "template family unknown" };
      continue;
    }
    if (root.identity?.template_family?.confidence === "tentative") {
      root.built_output.doctor = { status: "skipped", reason: "template family tentative" };
      continue;
    }
    try {
      const doctor = doctorBuiltOutput({
        built: root.identity.page_kit_root,
        family: inferredFamily,
        slug: slug || root.built_output.slug || undefined,
      });
      attachBuiltOutputDoctor(report, root.id, doctor);
    } catch (error) {
      attachBuiltOutputDoctor(report, root.id, {
        ok: false,
        status: "blocked",
        mode: "built_site",
        errors: [{ code: "built_site.doctor_exception", message: error.message }],
        warnings: [],
        ready: [],
      });
    }
  }
  return report;
}

function themeCommand(args) {
  const subcommand = args._[1] || "inspect";
  if (!["inspect", "generate", "waive"].includes(subcommand)) {
    throw refused(`Unknown theme subcommand "${subcommand}". Use: inspect | generate | waive.`);
  }
  if (subcommand === "waive") return themeWaive(args);
  const packetPath = resolve(requireArg(args, "packet"));
  const packet = readJson(packetPath);
  const context = readJsonIfExists(args.context ? resolve(args.context) : null);
  const policy = optionalString(args["theme-policy"], subcommand === "generate" ? "auto" : "inspect_only");
  const inspection = inspectBrandTheme({
    packet,
    packetPath,
    context,
    policy,
    outDir: args["out-dir"] === true ? null : args["out-dir"],
    force: args.force === true,
  });
  if (subcommand === "inspect") return { ...inspection, css: undefined };
  const written = writeThemeArtifacts(inspection, {
    writeReport: true,
    writeCss: true,
    force: args.force === true,
    packetPath,
  });
  // #171: generated theme artifacts change what doctor's theme gate would
  // conclude; the retained doctor sidecar (if any) now predates them. Only
  // when something was actually written — a failed or no-op generation
  // (blocked, already-current CSS) leaves doctor's inputs untouched (Kilo
  // review, PR #176).
  if (written.wrote?.report || written.wrote?.css) {
    const staleTarget = resolveFromFile(packetPath, packet?.assembly?.target_repo) || dirname(packetPath);
    markDoctorSidecarStale(staleTarget, {
      path: campaignSidecarPaths(staleTarget, packetRuntimeRelPath(packet)).doctorOutPath,
      command: "theme generate",
      reason: `Theme artifacts were generated after this doctor snapshot. Re-run ${cmd("doctor")} (or next) for current state.`,
    });
  }
  return { ...written, css: undefined };
}

// `theme waive`: the ONLY sanctioned way to ship commerce pages without a
// generatable brand layer. Records who/why/when on the assembly report so the
// theme gate (next/doctor/qa) reads one explicit decision instead of an agent
// improvising past advisory prose.
export function themeWaive(args) {
  const packetPath = resolve(requireArg(args, "packet"));
  const dryRun = isDryRun(args);
  const packet = readJson(packetPath);
  const reason = optionalString(args.reason);
  // A missing flag, raised after reading nothing but argv and the packet: a
  // refusal, so the journal records nothing for it (docs/effects.md `*refused*`).
  if (!reason) throw refused("theme waive requires --reason \"<why the starter palette is acceptable for this campaign>\".");
  // The same attribution rule as `checkpoint waive`: a named human, no
  // placeholder, an expiry (when given) that lies in the future and is
  // recorded. A bound is not demanded here: the theme gate's waiver has always
  // been open-ended, and QA re-surfaces the starter palette on every run.
  // A shared validator of argv alone, still ahead of the report read: its
  // throws are refusals at this call site (the position decides, not the file).
  const waiver = refusing(() => validateWaiverAttribution({
    reason,
    waivedBy: args["waived-by"] == null ? null : String(args["waived-by"]),
    expiresAt: args["expires-at"] == null ? null : String(args["expires-at"]),
    requireBound: false,
    label: "theme waive",
  }));
  const workspace = resolveCampaignWorkspace(packetPath, {
    packet,
    reportPath: args.report ? resolve(args.report) : undefined,
    followContextPointer: false,
  });
  const { reportPath } = workspace;
  if (!existsSync(reportPath)) throw new Error(`theme waive needs an assembly report at ${reportPath}; run prepare-build/start first.`);
  const recordWaiver = (report) => {
    report.theme = report.theme && isObject(report.theme)
      ? { ...report.theme, waiver }
      : { status: "skipped", css_path: null, load_order: "not-applied", commerce_pages: [], evidence: [], warnings: [], repair_loop_defect: null, waiver };
    report.theme.evidence = [
      ...(Array.isArray(report.theme.evidence) ? report.theme.evidence : []),
      `Theme gate waived by ${waiver.waived_by} at ${waiver.waived_at}: ${reason}`,
    ];
    // A theme waiver makes Polish owed on the local preview too: the advisory
    // record build wrote for this build goes back to required (F-157).
    const polish = report.stages?.polish;
    if (isLocalPreviewPolish(polish)) {
      const { skip_reason: _skip, completed_at: _at, source_build_fingerprint: _build, ...rest } = polish;
      report.stages.polish = { ...rest, status: "required", required_by: "build", required_for: ["qa"] };
    }
    return report;
  };
  // Every check above is the real command's; only the commit is skipped. The
  // readiness block is not reported for a dry run because doctor reads it off
  // the report on disk, which by construction still has no waiver on it.
  //
  // Both modes go through the committing path itself (see
  // commitWaiverToAssemblyReport): the dry run used to return on the existsSync
  // check alone, so a torn report was reported as a successful `would_write`
  // with exit 0 while the real invocation refused with "Assembly Report ... is
  // not valid JSON" and exit 1, and a report that is not an object was previewed
  // as writable while the commit refused it. Validation must never be weaker
  // under --dry-run than without it.
  commitWaiverToAssemblyReport(workspace, recordWaiver, {
    // #171: the waiver changes what doctor would conclude; the retained doctor
    // sidecar (if any) now predates it.
    command: "theme waive",
    staleReason: `A theme-gate waiver was recorded after this doctor snapshot. Re-run ${cmd("doctor")} (or next) for current state.`,
  }, { dryRun });
  if (dryRun) {
    return {
      ok: true,
      status: "dry_run",
      dry_run: true,
      action: "theme-waive",
      gate: "theme_gate",
      waiver,
      report_path: reportPath,
      would_write: reportPath,
      note: "Dry run: nothing was written and the doctor sidecar was not marked stale. Re-run without --dry-run to record this waiver.",
    };
  }
  return {
    ok: true,
    ...waiveReadiness(packetPath, reportPath),
    action: "theme-waive",
    gate: "theme_gate",
    waiver,
    report_path: reportPath,
    note: "The theme gate now reports waived for this campaign. Browser QA still runs template-residue checks at warn severity so the shipped palette stays visible in the verdict.",
  };
}

// The readiness a waive command reports: doctor's verdict on the report the
// waiver was just written to, so the text line reads `Status: READY_WITH_
// WAIVERS` (or BLOCKED, when other gates still hold) instead of the printer's
// "unknown" fallback. Doctor is re-run rather than patched from the pre-waive
// result because a waiver changes what every other gate concludes about the
// stage. Nothing is persisted here; the sidecar was already marked stale.
/**
 * The one route both waive commands take to the Assembly Report, real or
 * previewed. `commitAssemblyReport` is called identically in both modes — same
 * workspace, same mutator, same options — so every check the committing path
 * makes runs on both: the report must exist, it must parse (a torn one fails by
 * name), the mutator's own refusals fire, its result must be an Assembly Report
 * object, and the derived summary is restated over that result. A dry run
 * differs in one statement: this wrapper — not the mutator — returns `null` to
 * commitAssemblyReport, which is its "nothing to write" answer, so the report
 * is not rewritten and the doctor sidecar is not stamped stale. Nothing is
 * re-implemented and nothing is skipped but the write itself. A mutator that
 * returns nothing does not get to borrow that sentinel: it is a bug, and it
 * throws here on both paths.
 *
 * The result-shape check and the summary restatement sit here rather than being
 * left to commitAssemblyReport alone because they must run in BOTH modes and
 * commitAssemblyReport reaches its own copies only on the way to the write.
 * Running them here means one message and one order, not two: the real path
 * now fails on this line and never on the copy in stage-ledger.mjs, so the two
 * cannot drift into different text.
 */
export function commitWaiverToAssemblyReport(workspace, mutate, options, { dryRun = false } = {}) {
  const previewOrCommit = (report) => {
    const mutated = mutate(report);
    // null and undefined are refused here rather than forwarded. Both waive
    // mutators always return the report they built, and commitAssemblyReport
    // reads a null result as "nothing to write" — so a mutator that forgot to
    // return would skip the write silently while the command still reported the
    // waiver recorded. That is a bug in the mutator and fails loudly. The dry
    // run's own "do not write" is this wrapper's null below, not the mutator's.
    if (!isPlainObject(mutated)) throw new TypeError("commitAssemblyReport mutate(report) must return an Assembly Report object.");
    if (!dryRun) return mutated;
    applyDerivedAssemblyReportSummary(mutated, currentPacketInputs({ packet: workspace.packet, packetPath: workspace.packetPath }));
    return null;
  };
  // A preview writes nothing, so it does not take the target lock either: the
  // lock's staging and owner files are writes, and a preview must work on a
  // target it cannot write.
  return commitAssemblyReport(workspace, previewOrCommit, dryRun ? { ...options, lock: false } : options);
}

function waiveReadiness(packetPath, reportPath) {
  const doctor = doctorPacket(packetPath, { reportPath });
  return { status: doctor.status, next_stage: doctor.next?.stage || null, next_stage_reason: doctor.next?.reason || null };
}

function requireValidPolishCaptureReport(report, reportPath) {
  // Shape only. `polish capture` produces page-load evidence on a report the
  // polish gate evaluates on the way out, so the source-freshness findings
  // belong to that gate and must not turn capture into a second, earlier
  // refusal of a report the gate would already stop.
  const validation = validateAssemblyReport(report, { checkSourcePackageFreshness: false });
  if (validation.ok) return report;
  const codes = validation.errors.map((issue) => issue?.code).filter(Boolean).slice(0, 8);
  throw new Error(
    `polish capture requires a valid existing Assembly Report at ${reportPath}`
    + `${codes.length ? ` (${codes.join(", ")})` : ""}.`,
  );
}

export async function polishCaptureCommand(args, options = {}) {
  const subcommand = args?._?.[1] || "help";
  if (subcommand !== "capture") {
    throw refused(
      `Unknown polish subcommand. Use: ${cmd("polish")} capture --packet <campaign-runtime.build.json> --base-url <url> [--report <json>] [--headed] [--auth-cookie <cookie>] [--json].`,
    );
  }
  const packetPath = resolve(requireArg(args, "packet"));
  const baseUrl = requireArg(args, "base-url");
  if (args.report === true) throw refused("Missing value for --report");
  if (args["auth-cookie"] === true) throw refused("Missing value for --auth-cookie");

  const packet = readJson(packetPath);
  const workspace = resolveCampaignWorkspace(packetPath, {
    packet,
    reportPath: args.report ? resolve(args.report) : undefined,
    followContextPointer: false,
  });
  const { targetRepo, reportPath } = workspace;
  if (!isLocalAbsolutePath(targetRepo)) {
    throw new Error("polish capture requires packet.assembly.target_repo to resolve to a local target repo.");
  }
  const report = readJsonIfExists(reportPath);
  if (!report) {
    throw new Error(`polish capture needs an existing Assembly Report at ${reportPath}; run prepare-build/start first.`);
  }
  requireValidPolishCaptureReport(report, reportPath);
  const { capturePolishReadability, isNoCapturableRoutesError } = await import("./polish-node.mjs");
  const planOrHeld = (currentPacket) => {
    try {
      return { plan: planPolishCapture({ packet: currentPacket, baseUrl }), held: null };
    } catch (error) {
      if (!isNoCapturableRoutesError(error)) throw error;
      return { plan: null, held: error };
    }
  };
  const { plan, held: heldPlanError } = planOrHeld(packet);
  const initialBinding = createPolishCaptureBinding({
    packet,
    report,
    plan,
    packetPath,
    targetRepo,
  });

  let capture;
  try {
    let createBrowserAdapter = options.createBrowserAdapter;
    if (typeof createBrowserAdapter !== "function") {
      ({ createPolishBrowserAdapter: createBrowserAdapter } = await import("./polish-browser.mjs"));
    }
    // Template stock still gets readability measurements of its built pages,
    // even though it has no design routes for page-load comparison.
    capture = await (heldPlanError ? capturePolishReadability : capturePolishPageLoad)({
      packet,
      report,
      reportPath,
      baseUrl,
      headed: args.headed === true,
      authCookie: optionalString(args["auth-cookie"]),
      createBrowserAdapter,
      adapterStartupDeadlineMs: options.adapterStartupDeadlineMs,
      captureCellDeadlineMs: options.captureCellDeadlineMs,
      adapterCloseDeadlineMs: options.adapterCloseDeadlineMs,
      probeClock: options.probeClock,
      targetRepo,
      visual: { packetPath, targetRepo, ...options.visual },
      onFrozen: options.onFrozen,
    });
  } catch (error) {
    if (!heldPlanError) throw error;
    // A failed measurement cannot make design comparison apply to stock.
    capture = {};
  }

  if (typeof options.afterCapture === "function") {
    await options.afterCapture({ packetPath, reportPath, targetRepo, capture });
  }

  // The browser pass is deliberately long-running. Re-read both governing
  // artifacts once it finishes, then merge only onto the current report when
  // the bound state and prior page_load token still match.
  const currentPacket = readJson(packetPath);
  let checkpoint = null;
  commitAssemblyReport(workspace, (currentReport) => {
    requireValidPolishCaptureReport(currentReport, reportPath);
    const { plan: currentPlan, held } = planOrHeld(currentPacket);
    const currentBinding = createPolishCaptureBinding({
      packet: currentPacket,
      report: currentReport,
      plan: currentPlan,
      packetPath,
      targetRepo,
    });
    assertPolishCaptureBindingUnchanged(initialBinding, currentBinding);

    const merged = mergePolishCaptureEvidence(currentReport, {
      pageLoad: capture.page_load,
      mediaWeight: capture.media_weight,
      readability: capture.readability,
      captures: capture.captures,
      elementParity: capture.element_parity,
      now: options.now ?? new Date(),
    });
    checkpoint = evaluateRecordedHiddenEagerMediaCheckpoint({
      packet: currentPacket,
      report: merged,
    });
    if (heldPlanError) {
      if (!held || checkpoint.result !== "excluded") throw new Error("Polish is not excluded for this build; run polish capture against the current build.");
      merged.stages.polish = templateStockPolishStage(merged, new Date(options.now ?? Date.now()).toISOString());
    }
    return merged;
  }, {
    command: "polish capture",
    staleReason: `Package-owned polish page-load evidence changed after this doctor snapshot. Re-run ${cmd("doctor")} (or next) for current state.`,
  });

  if (heldPlanError) {
    return {
      ok: true, status: "not_applicable", action: "polish-capture", result: "excluded",
      reason_code: "template_stock", reason: TEMPLATE_STOCK_POLISH_REASON, packet_path: packetPath, report_path: reportPath, checkpoint,
      capture: {
        readability_routes: capture.readability?.subject?.routes ?? [],
        readability_measured: capture.readability?.cells?.some((cell) => cell.cell_status === "measured") === true,
      },
    };
  }
  const ok = checkpoint.status === "pass" || checkpoint.status === "waived";
  return {
    ok,
    status: ok ? (checkpoint.status === "waived" ? "ready_with_waivers" : "ready") : "blocked",
    action: "polish-capture",
    report_path: reportPath,
    measurement: capture.page_load?.measurement ?? null,
    checkpoint,
    observed_findings: capture.page_load?.findings ?? [],
    capture: {
      route_scope: capture.plan?.route_scope ?? null,
      routes: (capture.plan?.routes ?? []).map((route) => route.requested_route),
      viewports: (capture.plan?.viewports ?? []).map((viewport) => viewport.key),
      visual: capture.captures ? { cells: capture.captures.cells.length,
        rendered: capture.captures.cells.filter((cell) => cell.status === "rendered").length,
        comparisons_compared: capture.captures.comparisons.filter((comparison) => comparison.status === "compared").length,
        comparisons_unsupported: capture.captures.comparisons.filter((comparison) => comparison.status === "unsupported").length,
        dependencies: capture.captures.dependencies, adapters: capture.captures.adapters,
        // A run budget spent: a cell never rendered, or a decode or diff never ran (§2.4).
        budget_exhausted: capture.captures.cells.some((cell) => cell.status === "run_budget_exhausted")
          || capture.captures.references.some((reference) => reference.verification?.reason === "verify_budget_exhausted")
          || capture.captures.comparisons.some((comparison) => comparison.reason === "diff_budget_exhausted") } : null,
    },
  };
}

const CHECKPOINT_EVALUATORS = createCheckpointRegistry([
  {
    id: PAGE_KIT_SDK_VERSION_SCOPE,
    evaluate: ({ doctor }) => (Array.isArray(doctor?.derived?.checkpoint_gates)
      ? doctor.derived.checkpoint_gates.find((gate) => gate?.id === PAGE_KIT_SDK_VERSION_SCOPE) || null
      : null),
  },
  {
    id: PAGE_KIT_STORE_PROFILE_SCOPE,
    evaluate: ({ doctor }) => (Array.isArray(doctor?.derived?.checkpoint_gates)
      ? doctor.derived.checkpoint_gates.find((gate) => gate?.id === PAGE_KIT_STORE_PROFILE_SCOPE) || null
      : null),
  },
  {
    id: UPSELL_SELECTOR_SCOPE,
    evaluate: ({ doctor }) => (Array.isArray(doctor?.derived?.checkpoint_gates)
      ? doctor.derived.checkpoint_gates.find((gate) => gate?.id === UPSELL_SELECTOR_SCOPE) || null
      : null),
  },
  {
    id: HIDDEN_EAGER_MEDIA_SCOPE,
    evaluate: ({ packet, report }) => evaluateRecordedHiddenEagerMediaCheckpoint({ packet, report }),
  },
  {
    // Per page (#534): one gate per Figma-typed CampaignSpec page, selected
    // with --page. An id that names no such page is refused here rather than
    // reported as missing evidence, so the operator learns which ids exist.
    id: SOURCE_PROVENANCE_SCOPE,
    evaluate: ({ doctor, pageId }) => {
      const gates = Array.isArray(doctor?.derived?.checkpoint_gates)
        ? doctor.derived.checkpoint_gates.filter((gate) => gate?.id === SOURCE_PROVENANCE_SCOPE)
        : [];
      const gate = gates.find((candidate) => candidate?.subject?.page_id === pageId);
      if (gate) return gate;
      const known = gates.map((candidate) => candidate.subject.page_id);
      throw new Error(`Page "${pageId}" has no ${SOURCE_PROVENANCE_SCOPE} checkpoint: it is not an active CampaignSpec page with a Figma design_source, or doctor found no valid source-html manifest to check. Pages with this checkpoint now: ${known.length ? known.join(", ") : "(none)"}.`);
    },
  },
]);

// Registered gates that are waived one CampaignSpec page at a time.
const PER_PAGE_CHECKPOINT_GATES = new Set([SOURCE_PROVENANCE_SCOPE]);

// A waive refusal under --json is a JSON envelope on stdout, exit 1 — the same
// channel the success shape uses — so a caller parsing the output learns why
// (and, for a checkpoint, which gates exist) without reading free text on
// stderr. The stderr line is kept for the human watching the same terminal.
// Without --json the refusal propagates as before. Returns null once the
// envelope has been written.
function waiveOrRefuse(args, run, { gate = null, registeredGates = [] } = {}) {
  try {
    return run();
  } catch (error) {
    if (args.json !== true) throw error;
    const message = String(error?.message ?? error);
    // `gate` is the id the caller named; when no --gate was given at all the
    // key is omitted rather than reported as null.
    console.log(JSON.stringify({ ok: false, error: message, ...(gate == null ? {} : { gate }), registered_gates: registeredGates }, null, 2));
    console.error(`campaigns-os: ${message}`);
    process.exitCode = 1;
    return null;
  }
}

function checkpointCommand(args) {
  const subcommand = args._[1] || "help";
  if (subcommand !== "waive") {
    throw refused(`Unknown checkpoint subcommand. Use: ${cmd("checkpoint")} waive --packet <campaign-runtime.build.json> --gate <checkpoint-id> [--page <page_id>] --reason "<why>" --waived-by "<named human>" [--expires-at <ISO>] [--review-condition "<trigger>"]. Registered gates: ${Object.keys(CHECKPOINT_EVALUATORS).join(", ")}. Or: ${cmd("checkpoint")} accept --packet <campaign-runtime.build.json> --result <result_id>@<fingerprint12> [--result …] --reason "<the operator's reason>" --accepted-by "<operator's name>" [--expires-at <ISO>] [--review-condition "<trigger>"] [--report <json>] [--dry-run].`);
  }
  return checkpointWaive(args);
}

// Every value-taking flag of `checkpoint waive`. Given bare (the parser reads
// it as boolean true) or with an empty value, each is refused by name rather
// than coerced to the string "true" or "" — a bare --review-condition must not
// supply a bound, nor a bare --report a report path.
const CHECKPOINT_WAIVE_VALUE_FLAGS = Object.freeze({
  packet: "<campaign-runtime.build.json>",
  gate: "<checkpoint-id>",
  page: "<page_id>",
  reason: "\"<why>\"",
  "waived-by": "\"<named human>\"",
  "expires-at": "<ISO>",
  "review-condition": "\"<trigger>\"",
  report: "<json>",
});

function refuseBareCheckpointWaiveFlags(args) {
  for (const [key, placeholder] of Object.entries(CHECKPOINT_WAIVE_VALUE_FLAGS)) {
    if (!Object.hasOwn(args, key) || args[key] == null) continue;
    if (!isNonEmptyString(args[key])) {
      throw refused(`--${key} needs a value: pass --${key} ${placeholder}.`);
    }
  }
}

export function checkpointWaive(args) {
  refuseBareCheckpointWaiveFlags(args);
  const packetPath = resolve(requireArg(args, "packet"));
  const dryRun = isDryRun(args);
  const gateId = requireArg(args, "gate").trim();
  const pageId = args.page == null ? null : args.page.trim();
  // One spelling for the page scope: --page. The <gate>:<page_id> form is
  // refused by name rather than falling through to "unknown gate".
  const colon = gateId.indexOf(":");
  if (colon > 0 && PER_PAGE_CHECKPOINT_GATES.has(gateId.slice(0, colon))) {
    throw new Error(`Checkpoint gate "${gateId}" uses the <gate>:<page_id> form, which is not accepted; pass --gate ${gateId.slice(0, colon)} --page ${gateId.slice(colon + 1) || "<page_id>"} instead.`);
  }
  if (PER_PAGE_CHECKPOINT_GATES.has(gateId) && !pageId) {
    throw new Error(`Checkpoint gate "${gateId}" is waived per page; pass --page <page_id> naming the CampaignSpec page.`);
  }
  if (pageId != null && Object.hasOwn(CHECKPOINT_EVALUATORS, gateId) && !PER_PAGE_CHECKPOINT_GATES.has(gateId)) {
    throw new Error(`--page applies only to per-page checkpoint gates (${[...PER_PAGE_CHECKPOINT_GATES].join(", ")}); "${gateId}" is waived for the whole campaign.`);
  }
  const reason = requireArg(args, "reason");
  const waivedBy = requireArg(args, "waived-by");
  const expiresAt = args["expires-at"] ?? null;
  const reviewCondition = args["review-condition"] ?? null;
  const packet = readJson(packetPath);
  const workspace = resolveCampaignWorkspace(packetPath, {
    packet,
    reportPath: args.report == null ? undefined : resolve(args.report),
    followContextPointer: false,
  });
  const { reportPath } = workspace;
  if (!existsSync(reportPath)) throw new Error(`checkpoint waive needs an assembly report at ${reportPath}; run prepare-build/start first.`);

  const doctor = doctorPacket(packetPath, { reportPath });
  let waiver = null;
  const recordWaiver = (report) => {
    const gate = evaluateCheckpointRegistry(CHECKPOINT_EVALUATORS, gateId, { doctor, packet, report, pageId });
    if (!gate) throw new Error(`Checkpoint gate "${gateId}" has no current evidence; repair the packet/spec/target and re-run doctor.`);
    if (gate.status !== "blocked") {
      throw new Error(`Checkpoint gate "${gateId}" is not blocked (status=${gate.status}); no waiver was recorded.`);
    }
    if (gate.waivable !== true) {
      if (gate.code === SOURCE_PROVENANCE_EXPORTER_CLAIM_CODE) {
        throw new Error(`Checkpoint gate "${gateId}" cannot be waived for page "${pageId}": the source-html manifest's generator claims figma-sections-export, so its missing provenance is the export's own defect. Re-run figma-sections-export, or, when the approved source is hand-written HTML, set the manifest's generator to name the real producer and waive again.`);
      }
      const residueFields = gateId === PAGE_KIT_STORE_PROFILE_SCOPE ? storeProfileDemoResidueFields(gate) : [];
      if (residueFields.length) {
        throw new Error(`Checkpoint gate "${gateId}" cannot be waived: ${residueFields.join(", ")} still carr${residueFields.length === 1 ? "ies" : "y"} starter demo residue (a demo storefront URL or phone). Replace the demo value(s) in ${gate.subject?.target_path || "_data/campaigns.json"}[${gate.subject?.public_route_slug || "<public-route-slug>"}]; only spec mismatches and missing values are waivable.`);
      }
      throw new Error(`Checkpoint gate "${gateId}" is not waivable in its current state (${gate.code}); missing, malformed, and invalid-type evidence must be repaired.`);
    }

    waiver = createCheckpointWaiver(gate, { reason, waivedBy, expiresAt, reviewCondition });
    const updated = appendCheckpointWaiver(report, waiver);
    updated.evidence = [
      ...(Array.isArray(report.evidence) ? report.evidence : []),
      `Checkpoint waiver: ${gateId}${pageId ? ` (page ${pageId})` : ""} waived by ${waiver.waived_by} at ${waiver.waived_at}: ${waiver.reason}`,
    ];
    return updated;
  };
  // The gate registry decides waivability from the report, so both modes go
  // through the committing path itself (see commitWaiverToAssemblyReport): the
  // report is read and parsed the same way and the very same mutator runs over
  // it, so every refusal above fires exactly as it would for real. Only the
  // write and the doctor-sidecar stale stamp are skipped, and with them the
  // readiness block, which doctor can only read off a report on disk.
  commitWaiverToAssemblyReport(workspace, recordWaiver, {
    command: "checkpoint waive",
    staleReason: `A checkpoint waiver was recorded after this doctor snapshot. Re-run ${cmd("doctor")} (or next) for current state.`,
  }, { dryRun });
  if (dryRun) {
    return {
      ok: true,
      status: "dry_run",
      dry_run: true,
      action: "checkpoint-waive",
      gate: gateId,
      ...(pageId ? { page: pageId } : {}),
      waiver,
      report_path: reportPath,
      would_write: reportPath,
      note: "Dry run: nothing was written and the doctor sidecar was not marked stale. Re-run without --dry-run to record this waiver.",
    };
  }
  return {
    ok: true,
    ...waiveReadiness(packetPath, reportPath),
    action: "checkpoint-waive",
    gate: gateId,
    ...(pageId ? { page: pageId } : {}),
    waiver,
    report_path: reportPath,
    note: "The exact checkpoint state is accepted under a bounded named-human exception and will report ready_with_waivers, never clean. Any state change makes this waiver stale and inert.",
  };
}

// `checkpoint accept`: records an operator's accept of a
// measured QC warning in report.qc_accepts[], beside the unchanged
// measurement. It reads only what is already on disk (doctor recomputed
// offline, the persisted doctor sidecar, the Assembly Report and the full QA
// verdict the QA stage names) and sends nothing. Every listed result must be a
// current accept-eligible warning that was on record before this command;
// the check runs again under the report lock immediately before the one
// write, and if any ref fails nothing is written.
const CHECKPOINT_ACCEPT_VALUE_FLAGS = Object.freeze({
  packet: "<campaign-runtime.build.json>",
  result: "<result_id>@<fingerprint12>",
  reason: "\"<the operator's reason>\"",
  "expires-at": "<ISO>",
  "review-condition": "\"<trigger>\"",
  report: "<json>",
});

// Every value of a flag the operator may repeat, from the raw argv: the shared
// parser keeps only the last.
function repeatedFlagValues(argv, flag) {
  const values = [];
  const tokens = Array.isArray(argv) ? argv : [];
  for (let index = 0; index < tokens.length; index += 1) {
    if (tokens[index] !== `--${flag}`) continue;
    const next = tokens[index + 1];
    values.push(next === undefined || next.startsWith("--") ? null : next);
  }
  return values;
}

function qcAcceptRefusalEnvelope(error) {
  return {
    ok: false,
    refusal_code: error.code,
    error: error.message,
    ...(error.refused?.length ? { refused: error.refused.map(({ result_ref, refusal_code }) => ({ result_ref, refusal_code })) } : {}),
  };
}

export async function checkpointAcceptCommand(args, { argv = [], qcStandIns = null } = {}) {
  try {
    const qcRederivers = await loadQcRederivers();
    return checkpointAccept(args, { argv, qcStandIns, qcRederivers });
  } catch (error) {
    // A typed refusal is an invocation refusal like every untyped one
    // (refused() marks this invocation's refusal scope), so a refused accept
    // journals nothing, rendered under --json or thrown without it.
    const refusal = error instanceof QcAcceptRefusal ? refused(`${error.message} (${error.code})`) : error;
    if (args.json !== true) throw refusal;
    const envelope = error instanceof QcAcceptRefusal ? qcAcceptRefusalEnvelope(error) : { ok: false, error: String(error?.message ?? error) };
    console.log(JSON.stringify(envelope, null, 2));
    console.error(`campaigns-os: ${envelope.error}`);
    process.exitCode = 1;
    return null;
  }
}

export function checkpointAccept(args, { argv = [], qcStandIns = null, qcRederivers = null } = {}) {
  // The command clock; no flag sets accepted_at.
  const now = new Date().toISOString();
  const acceptedByValues = repeatedFlagValues(argv, "accepted-by");
  const acceptedBy = acceptedByValues.length === 1 && isNonEmptyString(args["accepted-by"]) ? args["accepted-by"] : null;
  if (acceptedByValues.length > 1) throw refused("checkpoint accept takes one --accepted-by: one operator decides one accept command.");
  for (const [key, placeholder] of Object.entries(CHECKPOINT_ACCEPT_VALUE_FLAGS)) {
    if (!Object.hasOwn(args, key) || args[key] == null) continue;
    if (!isNonEmptyString(args[key])) throw refused(`--${key} needs a value: pass --${key} ${placeholder}.`);
  }
  if (repeatedFlagValues(argv, "reason").length > 1) throw refused("checkpoint accept takes one --reason per invocation: the operator's reason, verbatim.");
  const packetPath = resolve(requireArg(args, "packet"));
  const dryRun = isDryRun(args);
  const refValues = repeatedFlagValues(argv, "result");
  if (!refValues.length) throw refused(`checkpoint accept needs at least one --result <result_id>@<fingerprint12>, as the QC handoff of \`${cmd("next")}\` prints it.`);
  const refs = refValues.map((value) => {
    const parsed = parseQcResultRef(value);
    if (!parsed) throw refused(`--result ${JSON.stringify(value)} is not <result_id>@<fingerprint12>; copy the ref the QC handoff of \`${cmd("next")}\` prints.`);
    return parsed;
  });
  const duplicate = refs.find((ref, index) => refs.findIndex((other) => other.id === ref.id) !== index);
  if (duplicate) throw refused(`--result names "${duplicate.id}" more than once; list each result once.`);
  const attribution = qcAcceptAttribution({
    reason: args.reason,
    acceptedBy,
    now,
    expiresAt: args["expires-at"] ?? null,
    reviewCondition: args["review-condition"] ?? null,
  });

  const packet = readJson(packetPath);
  const workspace = resolveCampaignWorkspace(packetPath, {
    packet,
    reportPath: args.report == null ? undefined : resolve(args.report),
    followContextPointer: false,
  });
  const { reportPath, targetRepo, doctorOutPath } = workspace;
  if (!existsSync(reportPath)) throw refused(`checkpoint accept needs an assembly report at ${reportPath}; run prepare-build/start first.`);
  // An accept only appends. A qc_accepts or evidence value that is not an
  // array is refused, never replaced, so the value already there stays as it
  // is (checked on the read before the lock and again under it).
  const refuseUnappendable = (report) => {
    for (const field of ["qc_accepts", "evidence"]) {
      if (isPlainObject(report) && Object.hasOwn(report, field) && !Array.isArray(report[field])) {
        throw refused(`checkpoint accept refused; nothing was written: report.${field} in ${reportPath} is not an array, and an accept only appends to it. It was left as it is; repair it before accepting.`);
      }
    }
  };

  // Doctor is recomputed offline (no live refs), the spec read the way `next`
  // reads it, and every leg's results taken from its reader site.
  const plan = (report) => {
    const doctor = doctorPacket(packetPath, { reportPath, ...(qcStandIns ? { qcStandIns } : {}) });
    let spec = null;
    try {
      spec = readJsonIfExists(doctor.derived?.spec_path || null);
    } catch {
      spec = null;
    }
    const { results } = readCurrentQcResults({ report, doctor, spec, targetRepo, packetPath, reportPath, qcStandIns, rederivers: qcRederivers });
    return planQcAccepts({ refs, results, sidecarPath: doctorOutPath, now, attribution });
  };
  // Checked once before taking the lock, so a refusal touches nothing, and
  // again on the report read under the lock, immediately before the write.
  const unlocked = readJson(reportPath);
  refuseUnappendable(unlocked);
  plan(unlocked);
  let records = [];
  const recordAccepts = (report) => {
    refuseUnappendable(report);
    records = plan(report);
    return {
      ...report,
      qc_accepts: [...(report.qc_accepts ?? []), ...records],
      evidence: [
        ...(report.evidence ?? []),
        ...records.map((record) => `QC accept: ${record.result_id}@${fingerprint12(record.state_fingerprint)} (${record.leg}) accepted by ${record.accepted_by} at ${record.accepted_at}: ${record.reason}`),
      ],
    };
  };
  commitWaiverToAssemblyReport(workspace, recordAccepts, {
    command: "checkpoint accept",
    staleReason: `A QC accept was recorded after this doctor snapshot. Re-run ${cmd("doctor")} (or next) for current state.`,
  }, { dryRun });
  const accepts = records.map(projectQcAccept);
  if (dryRun) {
    return {
      ok: true,
      status: "dry_run",
      dry_run: true,
      action: "checkpoint-accept",
      accepts,
      report_path: reportPath,
      would_write: reportPath,
      note: "Dry run: nothing was written and the doctor sidecar was not marked stale. Re-run without --dry-run to record these accepts.",
    };
  }
  return {
    ok: true,
    status: "recorded",
    action: "checkpoint-accept",
    accepts,
    report_path: reportPath,
    note: "Each accept changes only the result's disposition to operator_accepted. The warning, doctor status, next status and QA disposition are unchanged, and the accept lapses when the measured state or the build changes.",
  };
}

// `page-kit sync`: write the CampaignSpec's Store Profile fields and SDK pin
// into the target's _data/campaigns.json entry for the packet's route. This is
// the recovery the two page-kit gates name: a fresh scaffold seeds the entry
// with the starter family's demo profile and pin, doctor blocks on
// page_kit.store_profile (demo residue, unwaivable) and page_kit.sdk_version,
// and the fix is deterministic — the spec already holds every value. Exactly
// the ten governed fields are written, only those the spec carries; other
// fields, other entries and other files are untouched. --dry-run prints the
// same diff and writes nothing. Exit 2 when the entry or the spec is missing.
const PAGE_KIT_SYNC_FLAGS = Object.freeze(["packet", "dry-run", "json", "report"]);

export function pageKitSyncCommand(args) {
  // The one new command that rewrites a tracked data file rejects flags it
  // does not know (mirroring standardize): a mistyped --dryrun must not fall
  // through to a real write. --report is accepted because doctor appends it to
  // the printed command when it inspected a non-default report; it names the
  // Assembly Report whose waivers are honoured below.
  const unknown = Object.keys(args).filter((key) => key !== "_" && !PAGE_KIT_SYNC_FLAGS.includes(key));
  if (unknown.length) {
    throw refused(`Unknown flag${unknown.length > 1 ? "s" : ""} for page-kit sync: ${unknown.map((key) => `--${key}`).join(", ")}. Known flags: ${PAGE_KIT_SYNC_FLAGS.map((key) => `--${key}`).join(", ")}.`);
  }
  const packetPath = resolve(requireArg(args, "packet"));
  const dryRun = isDryRun(args);
  const result = {
    ok: false,
    action: "page-kit sync",
    status: "blocked",
    packet_path: packetPath,
    public_route_slug: null,
    target_repo: null,
    target_path: PAGE_KIT_CAMPAIGNS_REL_PATH,
    campaigns_path: null,
    spec_path: null,
    report_path: null,
    dry_run: dryRun,
    written: false,
    changes: [],
    unchanged: [],
    not_in_spec: [],
    spec_empty_not_applied: [],
    not_synced: [],
    errors: [],
    warnings: [],
    next: `${cmd("doctor")} --packet ${shellToken(packetPath)}`,
  };

  // Every precondition failure is a structured page_kit.sync.* error with exit
  // 2, so a --json consumer always gets the result document: an unreadable
  // packet included.
  let packet;
  try {
    packet = readJson(packetPath);
  } catch (error) {
    addIssue(result.errors, "page_kit.sync.packet_invalid", `Build Packet ${packetPath} could not be read as JSON: ${singleLineDetail(error.message)}`);
    return result;
  }
  if (!isObject(packet)) {
    addIssue(result.errors, "page_kit.sync.packet_invalid", `Build Packet ${packetPath} must be a JSON object.`);
    return result;
  }
  const publicRouteSlug = normalizePublicRouteSlug(packet.campaign?.public_route_slug);
  const targetRepo = resolveFromFile(packetPath, packet.assembly?.target_repo);
  const localSpecPath = packet.spec?.local_path;
  const specPath = isNonEmptyString(localSpecPath) ? resolveFromFile(packetPath, localSpecPath) : null;
  result.public_route_slug = publicRouteSlug || null;
  result.target_repo = targetRepo;
  result.campaigns_path = targetRepo ? join(targetRepo, PAGE_KIT_CAMPAIGNS_REL_PATH) : null;
  result.spec_path = specPath;

  if (!publicRouteSlug) {
    addIssue(result.errors, "page_kit.sync.route_slug_missing", "The packet has no campaign.public_route_slug; the campaigns.json entry to reconcile cannot be named.");
  }

  let spec = null;
  if (!specPath) {
    addIssue(result.errors, "page_kit.sync.spec_missing", "The packet has no local CampaignSpec path (spec.local_path). The spec is the authority for the Store Profile and SDK pin; rerun start/prepare-build with a local exported CampaignSpec.");
  } else if (!existsSync(specPath)) {
    addIssue(result.errors, "page_kit.sync.spec_missing", `CampaignSpec local_path does not exist: ${specPath}. Restore or re-export it there, then sync again.`);
  } else {
    let parsed;
    try {
      parsed = readJson(specPath);
    } catch (error) {
      // The parser quotes the file's own bytes in its message; flatten it.
      addIssue(result.errors, "page_kit.sync.spec_invalid", `CampaignSpec at ${specPath} is not valid JSON (${singleLineDetail(error.message)}). Repair the spec, then sync again.`);
    }
    if (parsed !== undefined) {
      if (isObject(parsed)) spec = parsed;
      else addIssue(result.errors, "page_kit.sync.spec_invalid", `CampaignSpec at ${specPath} must be a JSON object (an exported CampaignSpec), not ${parsed === null ? "null" : Array.isArray(parsed) ? "an array" : `a ${typeof parsed}`}.`);
    }
  }
  // The spec must be THIS campaign's. Doctor cross-checks the same identity
  // (campaign.route_slug_identity); without it a stale or copy-pasted
  // spec.local_path would write another campaign's store profile into this
  // route with a plausible-looking diff.
  if (spec && publicRouteSlug) {
    const specSlug = specPublicRouteSlug(spec);
    const specMapId = optionalString(spec.spec_identity?.map_id) || optionalString(spec.map_id);
    const packetMapId = optionalString(packet.spec?.map_id);
    if (!routeSlugIdentity(spec, packet).ok) {
      addIssue(result.errors, "page_kit.sync.spec_identity_mismatch", `CampaignSpec identifies route "${singleLineField(specSlug)}" but the packet's campaign.public_route_slug is "${publicRouteSlug}". Point spec.local_path at this campaign's export (or re-run prepare-build from it); nothing was written.`);
    } else if (specMapId && packetMapId && specMapId !== packetMapId) {
      addIssue(result.errors, "page_kit.sync.spec_identity_mismatch", `CampaignSpec spec_identity.map_id "${singleLineField(specMapId)}" does not match the packet's spec.map_id "${singleLineField(packetMapId)}". Point spec.local_path at this campaign's export (or re-run prepare-build from it); nothing was written.`);
    } else if ((spec.spec_identity?.local_spec_id != null || packet.spec?.local_spec_id != null)
      && !campaignIdentitiesMatch(campaignSpecIdentity(spec), packet.spec)) {
      addIssue(result.errors, "page_kit.sync.spec_identity_mismatch", "CampaignSpec identity (spec_identity.map_id/local_spec_id) does not match the packet identity. Point spec.local_path at this campaign's spec (or re-run prepare-build from it); nothing was written.");
    }
  }

  const load = loadPageKitCampaignEntry({ targetRepo, publicRouteSlug });
  if (load.status !== "ok") {
    const where = result.campaigns_path || PAGE_KIT_CAMPAIGNS_REL_PATH;
    const messages = {
      target_repo_missing: `Target repo does not exist: ${packet.assembly?.target_repo || "(assembly.target_repo not set)"}.`,
      file_missing: `${where} does not exist. Scaffold the campaign first (setup: campaign-init writes the file), then sync.`,
      entry_missing: `${where} has no entry for "${publicRouteSlug || "<public-route-slug>"}". Scaffold the route first (setup: campaign-init registers it), then sync.`,
      invalid_json: `${where} is not valid JSON; repair the file, then sync.`,
      root_not_object: `${where} root must be an object keyed by public route slug; repair the file, then sync.`,
      entry_not_object: `${where}["${publicRouteSlug}"] must be an object; repair the entry, then sync.`,
    };
    addIssue(result.errors, "page_kit.sync.entry_missing", messages[load.status] || `${where} entry is unavailable (${load.status}).`, { target_status: load.status });
  }
  if (result.errors.length) return result;

  // The write lands on the file the path RESOLVES to, and that file must live
  // inside the target repo: a `_data` or `campaigns.json` symlink pointing
  // elsewhere would otherwise let a checked-in link redirect the write into
  // another repository while the output names the legitimate path.
  const realCampaignsPath = realpathSync(result.campaigns_path);
  const realTargetRepo = realpathSync(targetRepo);
  if (realCampaignsPath !== realTargetRepo && !realCampaignsPath.startsWith(`${realTargetRepo}${sep}`)) {
    addIssue(result.errors, "page_kit.sync.target_escapes_repo", `${result.campaigns_path} resolves to ${realCampaignsPath}, outside the target repo ${realTargetRepo}. page-kit sync writes only inside the packet's target repo; nothing was written.`);
    return result;
  }
  result.campaigns_path = realCampaignsPath;

  // One read serves both the plan and the write, so the diff printed is the
  // diff applied even if the file changes underneath a slow operator.
  const text = readFileSync(result.campaigns_path, "utf8");
  const campaigns = JSON.parse(text);
  const entry = campaigns[publicRouteSlug];

  // The Assembly Report doctor would read (the one the Build Context binds,
  // or --report): its waivers[] and stage ledger decide two things. A gate
  // under an active named-human waiver is a human decision sync must not
  // reverse, so its fields are left as the waiver accepted them. And a
  // terminal build means _site/ was rendered from the entry being rewritten,
  // so the operator is told a rebuild is owed: doctor's two page-kit gates
  // read _data/campaigns.json, not the built output.
  let report = null;
  try {
    // An explicit --report must name a file: a path mangled in transit
    // (quoting stripped by a shell) would otherwise resolve to nothing and
    // silently drop the waivers it was meant to carry.
    const explicitReport = isNonEmptyString(args.report) ? resolve(args.report) : null;
    if (explicitReport && !(existsSync(explicitReport) && statSync(explicitReport).isFile())) {
      addIssue(result.warnings, "page_kit.sync.report_unreadable", `--report ${singleLineField(explicitReport)} is not a file; waivers recorded on the Assembly Report were not consulted.`);
    }
    const workspace = resolveCampaignWorkspace(packetPath, {
      packet,
      followContextPointer: true,
      reportPath: explicitReport ?? undefined,
    });
    report = readJsonIfExists(workspace.reportPath);
    result.report_path = workspace.reportPath;
  } catch (error) {
    addIssue(result.warnings, "page_kit.sync.report_unreadable", `The Assembly Report could not be read (${singleLineDetail(error.message)}); waivers recorded there were not consulted.`);
  }
  const targetLoad = { status: "ok", public_route_slug: publicRouteSlug, target_path: PAGE_KIT_CAMPAIGNS_REL_PATH, entry };
  const waivers = Array.isArray(report?.waivers) ? report.waivers : [];
  const waivedGates = [
    evaluatePageKitStoreProfile({ specCampaign: spec.campaign || {}, targetLoad, waivers }),
    evaluatePageKitSdkVersion({ spec, targetLoad, waivers }),
  ].filter((gate) => gate.status === "waived").map((gate) => ({ scope: gate.scope, waived_by: gate.waiver?.waived_by || null }));
  const plan = planPageKitSync({ spec, entry, waivedGates });
  result.changes = plan.changes;
  result.unchanged = plan.unchanged;
  result.not_in_spec = plan.not_in_spec;
  result.spec_empty_not_applied = plan.spec_empty_not_applied;
  result.not_synced = plan.not_synced;
  for (const row of plan.not_synced) {
    addIssue(result.warnings, `page_kit.sync.${row.field}_not_synced`, `${row.field} was not written: ${row.detail}`, { reason: row.reason });
  }

  if (plan.changes.length && !dryRun) {
    // The entry is edited in place and the document re-serialized with the
    // file's own top-level indentation, line ending and trailing newline. When
    // that round trip would not have reproduced the file byte for byte (a
    // minified file, mixed indentation, keys JSON.parse reorders), the
    // operator is told the file was normalized, because the printed diff
    // covers only the governed fields.
    // The loader has already rejected a file JSON.parse refuses (a UTF-8 BOM
    // included), so the text starts at the opening brace.
    const eol = text.includes("\r\n") ? "\r\n" : "\n";
    const indent = text.match(/^\s*\{\r?\n([ \t]+)"/)?.[1] ?? "  ";
    const trailing = /\r?\n$/.test(text) ? eol : "";
    const serialize = (document) => `${JSON.stringify(document, null, indent).replace(/\n/g, eol)}${trailing}`;
    if (serialize(campaigns) !== text) {
      addIssue(result.warnings, "page_kit.sync.file_reformatted", `${result.campaigns_path} was re-serialized with ${indent === "\t" ? "tab" : `${indent.length}-space`} indentation; formatting outside the governed fields (key order, whitespace, number spelling) may differ from the original. Review the file diff before committing.`);
    }
    applyPageKitSync(campaigns, publicRouteSlug, plan);
    // Staged through a temp file and rename, as the sidecar writers are, so an
    // interrupted write can never leave the page-kit data file half-written.
    const tmpPath = join(dirname(result.campaigns_path), `.${basename(result.campaigns_path)}.${randomUUID()}.tmp`);
    try {
      writeFileSync(tmpPath, serialize(campaigns), { flag: "wx" });
      // The replacement keeps the original's permission bits.
      chmodSync(tmpPath, statSync(result.campaigns_path).mode & 0o7777);
      renameSync(tmpPath, result.campaigns_path);
    } finally {
      rmSync(tmpPath, { force: true });
    }
    result.written = true;
    if (stageIsTerminal(report?.stages?.assembly?.status)) {
      addIssue(result.warnings, "page_kit.sync.build_stale", `The Assembly Report records a terminal build (stages.assembly.status ${report.stages.assembly.status}), and the built output was rendered from the entry just rewritten: its store profile links, phone and Campaign Cart loader pin are now stale. Re-run the build stage before polish, deploy or QA; doctor's page-kit gates read ${PAGE_KIT_CAMPAIGNS_REL_PATH}, not _site/.`);
      result.next = `${cmd("doctor")} --packet ${shellToken(packetPath)}, then rebuild with page-kit, record it with ${cmd("record")} build --packet ${shellToken(packetPath)} and run ${cmd("next")} --packet ${shellToken(packetPath)}`;
    }
    // The retained doctor snapshot (if any) now predates the entry it judged.
    // The data file is already written, so a failure here is a warning on the
    // result, never a thrown error that hides the write.
    try {
      markDoctorSidecarStale(targetRepo, {
        path: campaignSidecarPaths(targetRepo, packetRuntimeRelPath(packet)).doctorOutPath,
        command: "page-kit sync",
        reason: `page-kit sync rewrote ${PAGE_KIT_CAMPAIGNS_REL_PATH}[${publicRouteSlug}] after this doctor snapshot. Re-run ${cmd("doctor")} (or next) for current state.`,
      });
    } catch (error) {
      addIssue(result.warnings, "page_kit.sync.doctor_sidecar_not_marked", `${PAGE_KIT_CAMPAIGNS_REL_PATH} was written, but the retained doctor snapshot could not be marked stale (${singleLineDetail(error.message)}); re-run doctor before trusting it.`);
    }
  }
  // `partial`: the governed fields the spec carries were written (or would
  // be), but something the target cannot be made authoritative for remains,
  // so doctor will still block. Exit stays 0 — the write itself succeeded —
  // and the warnings say what to repair in the spec.
  result.status = plan.not_synced.length
    ? "partial"
    : plan.changes.length ? (dryRun ? "dry_run" : "synced") : "unchanged";
  result.ok = true;
  return result;
}

// `spec derive`: write the fields the target repo already states into the
// packet's local CampaignSpec (#432, slice 1). The SDK pin, each page's public
// route and the analytics ids are classed derived — the repo is their
// authority — so they are generated here instead of typed into the Map and
// refereed by doctor. Exactly the derived fields are written; the rest of the
// spec and every other file are untouched. The store-derived fields (the nine
// campaign.store_* Store Profile fields, slice 2) join the write only behind
// --from-store <subdomain>, which reads the store's Admin API
// through gateway login, or the explicit --store-token-source env:<VAR> break-glass path;
// the default run stays offline. --dry-run prints the same diff and writes
// nothing. Exit 2 when the packet, the spec or the target entry is missing,
// or the store cannot be read.
const SPEC_DERIVE_FLAGS = Object.freeze(["packet", "dry-run", "json", "report", "from-store", "store-token-source", "no-live-refs"]);

// The store flags, parsed once for both the async reader and the sync
// command: `{ subdomain, token_env }` when --from-store is given, null when
// it is not, and a thrown Error for a malformed flag (the same class of
// mistake as an unknown flag: refused before anything is read).
function parseSpecDeriveStoreFlags(args) {
  if (!Object.hasOwn(args, "from-store")) {
    if (Object.hasOwn(args, "store-token-source")) throw refused("--store-token-source only applies with --from-store <subdomain>.");
    return null;
  }
  const subdomain = normalizeStoreSubdomain(args["from-store"] === true ? "" : String(args["from-store"] ?? ""));
  if (!subdomain) {
    throw refused(`--from-store takes the store's subdomain (the <store> of <store>.29next.store), got ${JSON.stringify(args["from-store"] === true ? "" : args["from-store"])}.`);
  }
  let tokenEnv = null;
  if (Object.hasOwn(args, "store-token-source")) {
    const parsed = parseStoreTokenSource(args["store-token-source"] === true ? "" : String(args["store-token-source"] ?? ""));
    if (parsed.problem) throw refused(`--store-token-source ${parsed.problem}`);
    tokenEnv = parsed.env;
  }
  return { subdomain, token_env: tokenEnv };
}

// `spec derive --from-store`: resolve the credential, read the store, then
// run the same command with the store read in hand. The only network the
// command ever does happens here, and the token never leaves this function:
// the result names the credential source, never its value.
export async function specDeriveFromStoreCommand(args, { fetchImpl = globalThis.fetch, env = process.env, credentials, warn = console.warn, liveCampaign = undefined } = {}) {
  const store = parseSpecDeriveStoreFlags(args);
  if (!store) return specDeriveCommand(args, { liveCampaign });
  const preflight = specDeriveCommand(args, { store: { ...store, status: "preflight" } });
  if (preflight.errors.length) return preflight;
  let read;
  if (store.token_env) {
    warn("Warning: explicit Admin environment credentials are a break-glass path. Use campaigns-os login --store <subdomain> and omit --store-token-source for supported gateway reads.");
    const token = typeof env[store.token_env] === "string" ? env[store.token_env].trim() : "";
    read = token ? await readStoreProfile({ subdomain: store.subdomain, token, fetchImpl }) : { status: "credential_missing", detail: `${store.token_env} is not set (or empty); use campaigns-os login --store ${store.subdomain}, or explicitly supply the break-glass environment credential.` };
  } else {
    const { readGatewayStoreProfile } = await import("./admin-transport.mjs");
    read = await readGatewayStoreProfile({ subdomain: store.subdomain, credentials, fetchImpl });
  }
  // Recheck the original packet/spec identity after the network operation.
  return specDeriveCommand(args, { liveCampaign, store: { ...store, ...read, expected: { spec_path: preflight.spec_path, public_route_slug: preflight.public_route_slug } } });
}

// The live campaign read `spec derive` makes (#721): the one read-only GET of
// {proxy-base}/api/campaign doctor makes, under the same rule (packet mode,
// the packet's built _site/<route>/ exists, a public Campaigns API key
// resolves), with the campaign body kept so the mirrored offer and package
// fields can be refreshed from it. --no-live-refs sends nothing. `undefined`
// means no read was due.
export async function readSpecDeriveLiveCampaign(args, { fetchImpl = globalThis.fetch, env = process.env, warn = undefined } = {}) {
  if (liveRefsDisabled(args)) return disabledLiveRead();
  if (!isNonEmptyString(args.packet)) return undefined;
  let workspace;
  try {
    workspace = resolveCampaignWorkspace(resolve(args.packet), { followContextPointer: false });
  } catch {
    // An unreadable packet is the derive's own error; there is nothing to read for.
    return undefined;
  }
  const slug = normalizePublicRouteSlug(workspace.packet?.campaign?.public_route_slug);
  if (!workspace.targetRepo || !slug || !existsSync(join(workspace.targetRepo, "_site", slug))) return undefined;
  return readLiveCampaignForPacket({
    packet: workspace.packet,
    packetPath: workspace.packetPath,
    env,
    fetchImpl,
    proxyBase: optionalString(args["proxy-base"]) || DEFAULT_PROXY_BASE,
    includeCampaign: true,
    ...(warn ? { warn } : {}),
  });
}

// The page files page-kit renders under the campaign's source directory, with
// the route each one builds to (filename-derived, or the file's permalink;
// a permalink derive cannot read as a campaign route carries `problem` and a
// null route). Discovery follows page-kit's own: every .html outside
// `_layouts/` and `_includes/` (and, from page-kit 0.3.0, the top-level
// `assets/`), symlinked entries included. Returns null when the directory
// does not exist, so the plan can say "no page tree" rather than "no pages".
function listPageKitPageFiles(outputDir, publicRouteSlug, { assetsHtmlIgnored = false } = {}) {
  if (!outputDir || !existsSync(outputDir) || !statSync(outputDir).isDirectory()) return null;
  const files = [];
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const fullPath = join(dir, entry.name);
      const stats = entry.isSymbolicLink() ? statSync(fullPath, { throwIfNoEntry: false }) : entry;
      if (!stats) continue;
      if (stats.isDirectory()) {
        if (!isPageTreeIgnoredDir(entry.name)) walk(fullPath);
        continue;
      }
      if (!stats.isFile() || extname(entry.name).toLowerCase() !== ".html") continue;
      const path = relative(outputDir, fullPath).split(sep).join("/");
      if (isPageTreeIgnoredPath(path, { assetsHtmlIgnored })) continue;
      // page-kit honours a permalink before its filename rule, so the
      // frontmatter is read first (quoting, comments, BOM and CRLF as
      // page-kit's reader takes them); only a file with no usable permalink
      // falls back to the filename route. The page_type and the links to
      // other pages are read too: after handoff they say which files are
      // funnel pages and how they link (#721).
      const content = readFileSync(fullPath, "utf8");
      const { permalink, page_type: pageType, next_url: nextUrl, decline_url: declineUrl, next_step: nextStep, step_number: stepNumber } = frontmatterScalars(content);
      const facts = { page_type: pageType, next_url: nextUrl, decline_url: declineUrl, next_step: nextStep, step_number: stepNumber, package_refs: [...extractRenderedPackageRefs(content, { literalPackages: true })] };
      if (permalink === null) {
        const filenameRoute = pageRouteForFile(path);
        if (filenameRoute === null) continue;
        files.push({ path, basename: basename(entry.name, ".html"), route: filenameRoute, permalink: null, problem: null, ...facts });
        continue;
      }
      const resolved = permalinkRoute(permalink, publicRouteSlug);
      files.push({ path, basename: basename(entry.name, ".html"), route: resolved.route ?? null, permalink, problem: resolved.problem ?? null, ...facts });
    }
  };
  walk(outputDir);
  return files.sort((a, b) => a.path.localeCompare(b.path));
}

const SPEC_FETCH_FLAGS = ["_", "packet", "proxy-base", "json"];

// `spec fetch`: put a saved-Map packet's CampaignSpec back on a checkout that
// lacks it. Only ever fills a gap: the copy on disk can hold `spec derive`
// edits the Map does not, so it is never replaced. The packet and the records
// are not touched either; a Map that has moved since they were made is
// reported as `bound: "differs"` for doctor and `record spec` to deal with.
export async function specFetchCommand(args, { fetchImpl = undefined } = {}) {
  const unknown = Object.keys(args).filter((key) => !SPEC_FETCH_FLAGS.includes(key));
  if (unknown.length) {
    throw refused(`Unknown flag${unknown.length > 1 ? "s" : ""} for spec fetch: ${unknown.map((key) => `--${key}`).join(", ")}. Known flags: --packet, --proxy-base, --json.`);
  }
  if (Object.hasOwn(args, "proxy-base") && !optionalString(args["proxy-base"])) throw refused("spec fetch: --proxy-base needs a URL (https, or a loopback host); nothing was written.");
  const packetPath = resolve(requireArg(args, "packet"));
  const result = { ok: false, status: "blocked", packet_path: packetPath, spec_path: null, map_id: null, bound: "unknown", gitignore: null, errors: [], warnings: [], ready: [] };
  const workspace = (() => {
    try {
      return resolveCampaignWorkspace(packetPath, { followContextPointer: true });
    } catch (error) {
      addIssue(result.errors, "spec.fetch.packet_unreadable", `Could not read the packet: ${singleLineDetail(error.message)}`);
      return null;
    }
  })();
  if (!workspace) return result;
  const mapId = optionalString(workspace.packet?.spec?.map_id);
  const localPath = optionalString(workspace.packet?.spec?.local_path);
  if (!mapId || !localPath || !workspace.targetRepo) {
    addIssue(result.errors, "spec.fetch.not_saved_map", "This packet does not name a saved Map and a spec.local_path, so there is nothing to fetch. A local-spec packet's CampaignSpec is restored from wherever it is kept.");
    return result;
  }
  result.map_id = mapId;
  const cachePath = join(workspace.targetRepo, ".campaign-runtime", "fetched-specs", `${sanitizeMapIdForFilename(mapId)}.json`);
  const specPath = resolveFromFile(packetPath, localPath);
  result.spec_path = specPath;
  if (specPath !== cachePath) {
    addIssue(result.errors, "spec.fetch.not_saved_map", `spec.local_path is ${localPath}, not this Map's copy (.campaign-runtime/fetched-specs/${basename(cachePath)}), so spec fetch cannot restore it. Restore that file from where it is kept.`);
    return result;
  }
  const checkSpecRouteIdentity = (candidate, source) => {
    const candidateMapId = optionalString(candidate?.spec_identity?.map_id) || optionalString(candidate?.map_id);
    const identity = routeSlugIdentity(candidate, workspace.packet);
    if ((candidateMapId && candidateMapId !== mapId) || !identity.ok) {
      addIssue(result.errors, "spec.fetch.identity_mismatch", `${source} identifies ${singleLineField(candidateMapId || mapId)} on route "${singleLineField(identity.specSlug)}", but this packet is ${singleLineField(mapId)} on route "${singleLineField(identity.packetSlug)}" without a matching route identity; nothing was written.`);
      return false;
    }
    return true;
  };
  let boundMaterial;
  let specMaterial;
  try {
    const report = existsSync(workspace.reportPath) ? readJson(workspace.reportPath) : null;
    boundMaterial = specMaterialStamp(report?.identity?.spec_material_hash);
    if (existsSync(specPath)) {
      const existing = readJson(specPath);
      if (!checkSpecRouteIdentity(existing, "The local Map copy")) return result;
      specMaterial = currentSpecMaterial(existing);
      result.status = "present";
      result.ready.push(`${localPath} is already here; it was left as it is and nothing was fetched.`);
    } else {
      assertFetchedSpecCacheWritable(workspace.targetRepo, cachePath);
      const fetched = await fetchSpecByMapId(mapId, { proxyBase: optionalString(args["proxy-base"]) || DEFAULT_PROXY_BASE, fetchImpl });
      // This file is what the records and spec derive read, so it must be this campaign's.
      if (!checkSpecRouteIdentity(fetched, "The Map response")) return result;
      // The same reduction intake made, so the copy reads as the records' did.
      const { spec } = stripHostPrefixedRoutes(fetched);
      // Again at the write: the links can change during the request.
      assertFetchedSpecCacheWritable(workspace.targetRepo, cachePath);
      mkdirSync(dirname(cachePath), { recursive: true });
      replaceFetchedSpec(cachePath, `${JSON.stringify(spec, null, 2)}\n`);
      specMaterial = currentSpecMaterial(spec);
      result.status = "restored";
      result.ready.push(`Restored ${localPath} from the saved Map. Commit it so the next checkout has it.`);
    }
  } catch (error) {
    addIssue(result.errors, "spec.fetch.failed", singleLineDetail(error.message));
    return result;
  }
  result.ok = true;
  const current = specMaterialStamp(specMaterial);
  result.bound = boundMaterial && current ? (boundMaterial === current ? "matches" : "differs") : "unknown";
  if (result.bound === "differs") {
    addIssue(result.warnings, "spec.fetch.differs_from_records", "This spec differs from the one the campaign's records were made against: the Map changed since then, or the earlier copy held `spec derive` edits the Map does not. Doctor will show build, Polish and QA owed until `record spec` binds it.");
  }
  if (result.bound === "matches") result.ready.push("It matches the spec the campaign's records were made against.");
  if (result.bound === "unknown") result.ready.push("The report records no spec to compare it with.");
  // The file has to be committable, and older repositories' managed block says otherwise.
  result.gitignore = ensureRuntimeStateIgnored(workspace.targetRepo);
  if (result.gitignore.removed_entries?.length) result.ready.push("Took fetched-specs/ out of the managed .gitignore block.");
  if (result.gitignore.action === "skipped") addIssue(result.warnings, "spec.fetch.gitignore_not_updated", `Could not update .gitignore (${singleLineDetail(result.gitignore.reason)}). If it still lists .campaign-runtime/fetched-specs/, remove that line so this file can be committed.`);
  return result;
}

export function specDeriveCommand(args, { store: storeRead = null, liveCampaign = undefined } = {}) {
  // A command that rewrites the spec rejects flags it does not know: a
  // mistyped --dryrun must not fall through to a real write. --report names
  // the Assembly Report whose waivers are honoured below.
  const unknown = Object.keys(args).filter((key) => key !== "_" && !SPEC_DERIVE_FLAGS.includes(key));
  if (unknown.length) {
    throw refused(`Unknown flag${unknown.length > 1 ? "s" : ""} for spec derive: ${unknown.map((key) => `--${key}`).join(", ")}. Known flags: ${SPEC_DERIVE_FLAGS.map((key) => `--${key}`).join(", ")}.`);
  }
  // The store read is supplied by specDeriveFromStoreCommand; this function
  // never touches the network itself, so a --from-store call that reaches it
  // without a read is a defect in this toolkit, not a silent offline run.
  const storeFlags = parseSpecDeriveStoreFlags(args);
  if (storeFlags && !storeRead) throw new Error("spec derive --from-store must be dispatched through specDeriveFromStoreCommand (no store read was supplied).");
  const packetPath = resolve(requireArg(args, "packet"));
  const dryRun = isDryRun(args);
  if (args.report === true) throw refused("Missing value for --report");
  const result = {
    ok: false,
    action: "spec derive",
    status: "blocked",
    packet_path: packetPath,
    public_route_slug: null,
    target_repo: null,
    campaigns_path: null,
    page_tree: null,
    spec_path: null,
    report_path: null,
    dry_run: dryRun,
    written: false,
    // True when the planned (dry run) or applied change leaves the derived
    // spec to be bound with `record spec`: the plan changed a field and the
    // Assembly Report was loaded. A semantic signal for callers such as
    // after-edit; it says nothing about whether a write succeeded, grants no
    // write, and is not the next command (see next).
    record_spec_required: false,
    changes: [],
    unchanged: [],
    not_derived: [],
    not_in_target: [],
    stale_hints: [],
    page_scope: null,
    live_campaign: null,
    store: storeFlags
      ? { subdomain: storeFlags.subdomain, admin_api: adminApiBaseForStore(storeFlags.subdomain), ...(storeFlags.token_env ? {} : { transport: "gateway", endpoint: "https://mcp.nextcommerce.com/admin/" }), token_source: storeFlags.token_env ? `env:${storeFlags.token_env}` : "gateway:login", store_read: null, pages_read: null, primary_domain: null }
      : null,
    errors: [],
    warnings: [],
    next: `${cmd("doctor")} --packet ${shellToken(packetPath)}`,
  };

  // Every precondition failure is a structured spec.derive.* error with exit
  // 2, so a --json consumer always gets the result document.
  let packet;
  try {
    packet = readJson(packetPath);
  } catch (error) {
    addIssue(result.errors, "spec.derive.packet_invalid", `Build Packet ${packetPath} could not be read as JSON: ${singleLineDetail(error.message)}`);
    return result;
  }
  if (!isObject(packet)) {
    addIssue(result.errors, "spec.derive.packet_invalid", `Build Packet ${packetPath} must be a JSON object.`);
    return result;
  }
  const publicRouteSlug = normalizePublicRouteSlug(packet.campaign?.public_route_slug);
  const targetRepo = resolveFromFile(packetPath, packet.assembly?.target_repo);
  const localSpecPath = packet.spec?.local_path;
  const specPath = isNonEmptyString(localSpecPath) ? resolveFromFile(packetPath, localSpecPath) : null;
  result.public_route_slug = publicRouteSlug || null;
  result.target_repo = targetRepo;
  result.campaigns_path = targetRepo ? join(targetRepo, PAGE_KIT_CAMPAIGNS_REL_PATH) : null;
  result.spec_path = specPath;

  if (!publicRouteSlug) {
    addIssue(result.errors, "spec.derive.route_slug_missing", "The packet has no campaign.public_route_slug; the campaigns.json entry and page tree to derive from cannot be named.");
  }

  let spec = null;
  let text = null;
  if (!specPath) {
    addIssue(result.errors, "spec.derive.spec_missing", "The packet has no local CampaignSpec path (spec.local_path). spec derive writes into that file; rerun start/prepare-build with a local exported CampaignSpec.");
  } else if (!existsSync(specPath) || !statSync(specPath).isFile()) {
    addIssue(result.errors, "spec.derive.spec_missing", `CampaignSpec local_path is not a file: ${specPath}. Restore or re-export it there, then derive again.`);
  } else {
    // One read serves the plan and the write, so the diff printed is the diff
    // applied even if the file changes underneath a slow operator.
    try {
      text = readFileSync(specPath, "utf8");
    } catch (error) {
      addIssue(result.errors, "spec.derive.spec_missing", `CampaignSpec local_path could not be read: ${specPath} (${singleLineDetail(error.message)}). Restore it, then derive again.`);
    }
    let parsed;
    try {
      if (text !== null) parsed = JSON.parse(text);
    } catch (error) {
      addIssue(result.errors, "spec.derive.spec_invalid", `CampaignSpec at ${specPath} is not valid JSON (${singleLineDetail(error.message)}). Repair the spec, then derive again.`);
    }
    if (parsed !== undefined) {
      if (isObject(parsed)) spec = parsed;
      else addIssue(result.errors, "spec.derive.spec_invalid", `CampaignSpec at ${specPath} must be a JSON object (an exported CampaignSpec), not ${parsed === null ? "null" : Array.isArray(parsed) ? "an array" : `a ${typeof parsed}`}.`);
    }
  }
  // The spec must be THIS campaign's. Doctor cross-checks the same identity
  // (campaign.route_slug_identity); without it a stale or copy-pasted
  // spec.local_path would receive another campaign's routes and pin.
  if (spec && publicRouteSlug) {
    const specSlug = specPublicRouteSlug(spec);
    const specMapId = optionalString(spec.spec_identity?.map_id) || optionalString(spec.map_id);
    const packetMapId = optionalString(packet.spec?.map_id);
    if (!routeSlugIdentity(spec, packet).ok) {
      addIssue(result.errors, "spec.derive.spec_identity_mismatch", `CampaignSpec identifies route "${singleLineField(specSlug)}" but the packet's campaign.public_route_slug is "${publicRouteSlug}". Point spec.local_path at this campaign's export (or re-run prepare-build from it); nothing was written.`);
    } else if (specMapId && packetMapId && specMapId !== packetMapId) {
      addIssue(result.errors, "spec.derive.spec_identity_mismatch", `CampaignSpec spec_identity.map_id "${singleLineField(specMapId)}" does not match the packet's spec.map_id "${singleLineField(packetMapId)}". Point spec.local_path at this campaign's export (or re-run prepare-build from it); nothing was written.`);
    } else if ((spec.spec_identity?.local_spec_id != null || packet.spec?.local_spec_id != null)
      && !campaignIdentitiesMatch(campaignSpecIdentity(spec), packet.spec)) {
      addIssue(result.errors, "spec.derive.spec_identity_mismatch", "CampaignSpec identity (spec_identity.map_id/local_spec_id) does not match the packet identity. Point spec.local_path at this campaign's spec (or re-run prepare-build from it); nothing was written.");
    }
  }

  const load = loadPageKitCampaignEntry({ targetRepo, publicRouteSlug });
  if (load.status !== "ok") {
    const where = result.campaigns_path || PAGE_KIT_CAMPAIGNS_REL_PATH;
    const messages = {
      target_repo_missing: `Target repo does not exist: ${packet.assembly?.target_repo || "(assembly.target_repo not set)"}.`,
      file_missing: `${where} does not exist. Scaffold the campaign first (setup: campaign-init writes the file), then derive.`,
      entry_missing: `${where} has no entry for "${publicRouteSlug || "<public-route-slug>"}". Scaffold the route first (setup: campaign-init registers it), then derive.`,
      invalid_json: `${where} is not valid JSON; repair the file, then derive.`,
      root_not_object: `${where} root must be an object keyed by public route slug; repair the file, then derive.`,
      entry_not_object: `${where}["${publicRouteSlug}"] must be an object; repair the entry, then derive.`,
    };
    addIssue(result.errors, "spec.derive.entry_missing", messages[load.status] || `${where} entry is unavailable (${load.status}).`, { target_status: load.status });
  }
  if (result.errors.length) return result;

  // The write lands on the file the spec path RESOLVES to, and that file must
  // live inside the campaign's own boundary: the directory spec.local_path
  // names (a spec exported beside the campaign folder, as start/prepare-build
  // record it) or the target repo (the in-repo canonical file #432 proposes).
  // A symlinked spec.local_path pointing anywhere else would otherwise let a
  // checked-in link redirect the write into another file while the output
  // names the legitimate path.
  const realSpecPath = realpathSync(specPath);
  const realTargetRepo = realpathSync(targetRepo);
  const realSpecDir = realpathSync(dirname(specPath));
  const inside = (root) => realSpecPath === root || realSpecPath.startsWith(`${root}${sep}`);
  if (!inside(realTargetRepo) && !inside(realSpecDir)) {
    addIssue(result.errors, "spec.derive.spec_escapes_boundary", `${specPath} resolves to ${realSpecPath}, outside both its own directory ${realSpecDir} and the target repo ${realTargetRepo}. spec derive writes only inside the campaign's own boundary; nothing was written.`);
    return result;
  }
  result.spec_path = realSpecPath;

  // The Assembly Report doctor would read: its waivers[] decide whether the
  // SDK pin is under a named-human decision derive must not reverse, and its
  // stage ledger whether a terminal build now predates the spec.
  let report = null;
  let workspace = null;
  let waiversUnknown = false;
  try {
    const explicitReport = isNonEmptyString(args.report) ? resolve(args.report) : null;
    if (explicitReport && !(existsSync(explicitReport) && statSync(explicitReport).isFile())) {
      // The cause; the consequence (the pin waits, reason waivers_unknown)
      // is reported by the plan against the field it affects.
      addIssue(result.warnings, "spec.derive.report_unreadable", `--report ${singleLineField(explicitReport)} is not a file; waivers recorded on the Assembly Report were not consulted, so the SDK pin is not derived this run.`);
    }
    workspace = resolveCampaignWorkspace(packetPath, {
      packet,
      followContextPointer: true,
      reportPath: explicitReport ?? undefined,
    });
    report = readJsonIfExists(workspace.reportPath);
    result.report_path = workspace.reportPath;
  } catch (error) {
    waiversUnknown = true;
    addIssue(result.warnings, "spec.derive.report_unreadable", `The Assembly Report could not be read (${singleLineDetail(error.message)}); waivers recorded there were not consulted, so the SDK pin is not derived this run.`);
  }
  if (isNonEmptyString(args.report) && !(existsSync(resolve(args.report)) && statSync(resolve(args.report)).isFile())) waiversUnknown = true;
  const entry = load.entry;
  const targetLoad = { status: "ok", public_route_slug: publicRouteSlug, target_path: PAGE_KIT_CAMPAIGNS_REL_PATH, entry };
  const waivers = Array.isArray(report?.waivers) ? report.waivers : [];
  const waivedGates = [evaluatePageKitSdkVersion({ spec, targetLoad, waivers })]
    .filter((gate) => gate.status === "waived")
    .map((gate) => ({ scope: gate.scope, waived_by: gate.waiver?.waived_by || null }));

  // The page tree: assembly.output_dir when the packet declares it, else
  // page-kit's src/<route>/. Its files must also resolve inside the target
  // repo; a linked-out directory reads as no page tree.
  const declaredOutputDir = optionalString(packet.assembly?.output_dir);
  const outputDir = declaredOutputDir ? resolve(targetRepo, declaredOutputDir) : join(targetRepo, "src", publicRouteSlug);
  result.page_tree = relative(targetRepo, outputDir).split(sep).join("/") || ".";
  let pageFiles = null;
  try {
    if (existsSync(outputDir)) {
      const realOutputDir = realpathSync(outputDir);
      if (realOutputDir === realTargetRepo || realOutputDir.startsWith(`${realTargetRepo}${sep}`)) pageFiles = listPageKitPageFiles(realOutputDir, publicRouteSlug, { assetsHtmlIgnored: pageKitIgnoresAssetsHtml(targetRepo) });
      else addIssue(result.warnings, "spec.derive.page_tree_escapes_repo", `${outputDir} resolves to ${realOutputDir}, outside the target repo; routes were not read from it.`);
    }
  } catch (error) {
    addIssue(result.errors, "spec.derive.page_tree_unreadable", `The page tree under ${result.page_tree}/ could not be read (${singleLineDetail(error.message)}); nothing was written.`);
    return result;
  }
  const packetBindings = new Map();
  for (const page of Array.isArray(packet.source_html?.pages) ? packet.source_html.pages : []) {
    const pageId = optionalString(page?.page_id);
    const targetPath = optionalString(page?.page_kit?.target_path);
    if (pageId && targetPath && !packetBindings.has(pageId)) packetBindings.set(pageId, targetPath);
  }

  // Every local refusal above (packet, spec, entry, boundary, page tree)
  // precedes the store read: the preflight run stops here, before the token
  // is sent anywhere. And the read, when asked for, must have succeeded
  // before anything is written: a run that wrote the repo half and quietly
  // skipped the store half would read as "derived" to an operator who asked
  // for both.
  if (storeRead?.status === "preflight") {
    result.status = "preflight";
    return result;
  }
  // Every local precondition has returned by here, so a spec that vanished
  // during the read reports as spec_missing above, never as this; the guard
  // on errors keeps that true if a check ever moves below this line.
  if (storeRead?.expected && !result.errors.length && (storeRead.expected.spec_path !== result.spec_path || storeRead.expected.public_route_slug !== result.public_route_slug)) {
    addIssue(result.errors, "spec.derive.packet_changed_underneath", `The packet changed while the store was being read (it now names ${result.spec_path} for route "${result.public_route_slug}", not the spec and route checked before the read); nothing was written. Derive again.`);
    return result;
  }
  if (storeRead && storeRead.status !== "ok") {
    const codes = { credential_unavailable: "store_credential_unavailable", credential_missing: "store_credential_missing", credential_invalid: "store_credential_invalid", unauthorized: "store_unauthorized", not_found: "store_not_found", unreachable: "store_unreachable", invalid: "store_response_invalid" };
    addIssue(result.errors, `spec.derive.${codes[storeRead.status] || "store_unreachable"}`, `${storeRead.detail} Nothing was written.`, { subdomain: storeRead.subdomain, token_source: storeRead.token_env ? `env:${storeRead.token_env}` : "gateway:login" });
    return result;
  }
  // After handoff the page tree also says which pages exist (#721).
  const handedOff = campaignHandedOff(report);
  // The built pages recorded rebuilds removed: a page with no projection (a
  // template stock page) is removed on that record, not on its file alone.
  // Entries run oldest to newest; a path counts only while its latest event
  // is a removal and the current build's page signatures do not list it (an
  // entry's reasons are capped, so a re-add can go unrecorded).
  const assembly = report?.stages?.assembly;
  const buildChanges = assembly?.build_changes;
  const currentPages = assembly?.commerce_signature?.pages || {};
  const builtPathRemoved = new Map();
  for (const reason of (Array.isArray(buildChanges) ? buildChanges : []).flatMap((entry) => (Array.isArray(entry?.reasons) ? entry.reasons : []))) {
    if ((reason?.code === "page_removed" || reason?.code === "page_added") && typeof reason.path === "string") builtPathRemoved.set(reason.path, reason.code === "page_removed");
  }
  const removedBuiltPaths = [...builtPathRemoved].filter(([path, removed]) => removed && !Object.hasOwn(currentPages, path)).map(([path]) => path);
  // The built pages the recorded build wrote: a page among them that no page
  // file binds now was deleted after that build (F-244).
  const recordedBuiltPaths = Object.keys(currentPages);
  const plan = planSpecDerive({ spec, entry, pageFiles, packetBindings, removedBuiltPaths, recordedBuiltPaths, waivedGates, waiversUnknown, publicRouteSlug, mapPublicRouteSlug: effectiveMapPublicRouteSlug(packet), handedOff });
  result.page_scope = plan.page_scope;
  // The mirrored offer and package fields, from the live campaign read
  // (#721). A read that did not happen leaves them as they are and says why.
  if (liveCampaign?.status === "read" && isObject(liveCampaign.campaign)) {
    const mirror = planCampaignMirrorDerive({ spec, campaign: liveCampaign.campaign, campaignRef: liveCampaign.campaign_ref_id || null });
    plan.changes.push(...mirror.changes);
    plan.unchanged.push(...mirror.unchanged);
    plan.not_derived.push(...mirror.not_derived);
    result.live_campaign = { status: "read", key_source: liveCampaign.key_source || null, campaign_ref_id: liveCampaign.campaign_ref_id || null, ...mirror.summary };
  } else if (liveCampaign) {
    result.live_campaign = { status: "not_run", reason_code: liveCampaign.reason_code || null, reason: liveCampaign.reason || null, key_source: liveCampaign.key_source || null };
    if (!["disabled", "no_key", "not_read"].includes(liveCampaign.reason_code)) {
      addIssue(result.warnings, "spec.derive.live_campaign_not_read", `The live campaign was not read (${singleLineDetail(liveCampaign.reason || liveCampaign.reason_code || "unknown reason")}); the spec's offer and package fields were left as they are.`, { reason_code: liveCampaign.reason_code || null });
    }
  }
  let storeChanged = false;
  if (storeRead) {
    const storePlan = planStoreProfileDerive({ spec, store: storeRead.store, pages: storeRead.pages, pagesStatus: storeRead.pages_status, pagesDetail: storeRead.pages_detail, subdomain: storeRead.subdomain });
    plan.changes.push(...storePlan.changes);
    plan.unchanged.push(...storePlan.unchanged);
    plan.not_derived.push(...storePlan.not_derived);
    storeChanged = storePlan.changes.length > 0;
    result.store.store_read = "ok";
    result.store.pages_read = storeRead.pages_status;
    result.store.primary_domain = typeof storeRead.store?.primary_domain === "string" && storeRead.store.primary_domain.trim() ? storeRead.store.primary_domain.trim() : null;
    if (storePlan.domain_changed) {
      addIssue(result.warnings, "spec.derive.store_domain_changed", `The store at ${result.store.admin_api} has primary domain ${storePlan.domain_changed.after}, but the spec's campaign.store_url named ${storePlan.domain_changed.before}. If --from-store ${storeRead.subdomain} is this campaign's store, the spec was stale and the diff above is the correction; if it is not, the diff is another merchant's profile: restore the spec and derive again with the right subdomain.`, storePlan.domain_changed);
    }
  }
  result.changes = plan.changes;
  result.unchanged = plan.unchanged;
  result.not_derived = plan.not_derived;
  result.not_in_target = plan.not_in_target;
  result.stale_hints = plan.stale_hints;
  for (const row of plan.not_derived) {
    addIssue(result.warnings, `spec.derive.${row.reason}`, `${row.field} was not derived: ${row.detail}`, { field: row.field, reason: row.reason, ...(row.page_id ? { page_id: row.page_id } : {}) });
  }
  for (const hint of plan.stale_hints) {
    addIssue(result.warnings, "spec.derive.routing_hint_stale", `page "${hint.page_id}" carries sdk_hints.meta_tags.${hint.tag} ${JSON.stringify(hint.value)}, but page "${hint.target_page_id}" now derives to ${JSON.stringify(hint.derived_route)}. Derive rewrites a hint only on an edge it re-points after handoff; edit the hint to that route in the spec (or, while the Map is still the spec's source, re-save the Map) so the built meta tag and doctor's expectation agree. Doctor blocks and record spec refuses until then.`, hint);
  }
  for (const block of plan.created_blocks || []) {
    addIssue(result.warnings, "spec.derive.analytics_block_created", `${block} ${dryRun ? "would be" : "is"} created from the repo's id: the spec ${dryRun ? "would then declare" : "now declares"} an analytics contract, so the tag is checked on a production build. A recorded development build gates vendor loaders, so QA reports the tag as not measured there.`);
  }
  // A vendor block changes what doctor reads; it turns on QA's analytics leg
  // only when it is the first analytics the spec carries (a provider block
  // created beside it already says so).
  const vendorOpensAnalytics = plan.analytics_created === true && !(plan.created_blocks || []).length;
  for (const block of plan.created_vendor_blocks || []) {
    addIssue(result.warnings, "spec.derive.analytics_vendor_created", `${block} ${dryRun ? "would be" : "is"} created from the repo's id: doctor ${dryRun ? "would then read" : "now reads"} that vendor's campaigns.json key against the spec${vendorOpensAnalytics ? `, and the spec ${dryRun ? "would then carry" : "now carries"} an analytics block, so QA runs its analytics leg and expects the typed-card order to fire a Purchase` : ""}.`);
  }

  // What a write entails is said in both modes, so a dry run previews the
  // warnings a real run would carry: a lossy round trip, a build now stale,
  // a projection now stale.
  const eol = text.includes("\r\n") ? "\r\n" : "\n";
  const indent = text.match(/^\s*\{\r?\n([ \t]+)"/)?.[1] ?? "  ";
  const trailing = /\r?\n$/.test(text) ? eol : "";
  const serialize = (document) => `${JSON.stringify(document, null, indent).replace(/\n/g, eol)}${trailing}`;
  const would = dryRun ? "would be" : "was";
  if (plan.changes.length) {
    if (serialize(spec) !== text) {
      addIssue(result.warnings, "spec.derive.file_reformatted", `${result.spec_path} ${would} re-serialized with ${indent === "\t" ? "tab" : `${indent.length}-space`} indentation; formatting outside the derived fields (key order, whitespace, number spelling) may differ from the original. Review the file diff before committing.`);
    }
    if (plan.changes.some((row) => row.page_id && (row.op || /\.page_url$/.test(row.field)))) {
      const pageSetMoved = plan.changes.some((row) => row.op && row.page_id);
      addIssue(result.warnings, "spec.derive.projection_stale", `${pageSetMoved ? "A page added or removed" : "A page route moved"} ${dryRun ? "would leave" : "leaves"} the packet's page-kit projection (source_html.pages[].page_kit) and the Build Context describing the old pages. Bind it with ${cmd("record")} spec, which re-projects them for a routes-only change and, on a handed-off campaign, for pages added or removed; any other page-scope change needs ${cmd("prepare-build")}.`);
    }
    if (stageIsTerminal(report?.stages?.assembly?.status)) {
      addIssue(result.warnings, "spec.derive.build_stale", `The Assembly Report records a terminal build (stages.assembly.status ${report.stages.assembly.status}) rendered from the spec ${dryRun ? "this would rewrite" : "just rewritten"}. Bind the rewritten spec with ${cmd("record")} spec (it keeps stage history); next then routes back to the build, and Polish and QA are owed again.`);
    }
    // spec derive writes the spec alone: the Build Context and the Assembly
    // Report keep the identity they bound, so every recorded stage reads its
    // stamps against the new content and `record spec` is what binds it.
    if (report) result.record_spec_required = true;
    if (report) result.next = `${cmd("record")} spec --packet ${shellToken(packetPath)} ${dryRun ? "after the write " : ""}to bind the derived spec (it keeps stage history), then ${cmd("next")} --packet ${shellToken(packetPath)}`;
  }

  if (plan.changes.length && !dryRun) {
    // The plan already refused every path its containers cannot take, so a
    // throw here is a defect in this toolkit rather than in the spec; it is
    // still a structured error, never a crash past the --json contract.
    try {
      applySpecDerive(spec, plan);
    } catch (error) {
      addIssue(result.errors, "spec.derive.spec_invalid", `The CampaignSpec could not take the derived values (${singleLineDetail(error.message)}); nothing was written.`);
      return result;
    }
    const serialized = serialize(spec);
    // Staged through a temp file created with the original's mode bits and
    // renamed over the spec, so an interrupted write can never leave it
    // half-written and a private spec is never staged world-readable. The
    // spec is re-read just before the rename: an edit made underneath this
    // run (an authored change in another tool) is refused rather than
    // overwritten with a document derived from the earlier read.
    const tmpPath = join(dirname(result.spec_path), `.${basename(result.spec_path)}.${randomUUID()}.tmp`);
    try {
      const specMode = statSync(result.spec_path).mode & 0o7777;
      // `mode` on create is masked by the umask (a 0664 spec would be
      // staged 0644); the chmod makes the bits exact. The spec is re-read
      // AFTER the temp file is staged so the window between the check and
      // the rename is the smallest this process can make it without a lock.
      writeFileSync(tmpPath, serialized, { flag: "wx", mode: specMode });
      chmodSync(tmpPath, specMode);
      if (readFileSync(result.spec_path, "utf8") !== text) {
        addIssue(result.errors, "spec.derive.spec_changed_underneath", `${result.spec_path} changed while spec derive was running; nothing was written. Derive again to plan against the current file.`);
        return result;
      }
      renameSync(tmpPath, result.spec_path);
    } catch (error) {
      addIssue(result.errors, "spec.derive.write_failed", `${result.spec_path} could not be written (${singleLineDetail(error.message)}); nothing was written.`);
      return result;
    } finally {
      rmSync(tmpPath, { force: true });
    }
    result.written = true;
    // The retained doctor snapshot (if any) now predates the spec it judged.
    try {
      markDoctorSidecarStale(targetRepo, {
        path: campaignSidecarPaths(targetRepo, packetRuntimeRelPath(packet)).doctorOutPath,
        command: "spec derive",
        reason: `spec derive rewrote the CampaignSpec after this doctor snapshot. Re-run ${cmd("doctor")} (or next) for current state.`,
      });
    } catch (error) {
      addIssue(result.warnings, "spec.derive.doctor_sidecar_not_marked", `The CampaignSpec was written, but the retained doctor snapshot could not be marked stale (${singleLineDetail(error.message)}); re-run doctor before trusting it.`);
    }
  }
  // A store-derived value now sits in the spec and not yet in the repo:
  // doctor's page_kit.store_profile gate names page-kit sync as the repair,
  // so the next step says it first.
  if (storeChanged && !dryRun) {
    result.next = `${cmd("page-kit")} sync --packet ${shellToken(packetPath)}, then ${result.next}`;
  }
  // `partial`: what the repo states was written (or would be), but a derived
  // field the repo cannot state remains. Exit stays 0 — the write itself
  // succeeded — and the warnings say what to repair.
  result.status = plan.not_derived.length
    ? "partial"
    : plan.changes.length ? (dryRun ? "dry_run" : "derived") : "unchanged";
  result.ok = true;
  return result;
}

export function specDeriveTextLines(result) {
  const lines = [`Status: ${result.status === "dry_run" ? "DRY RUN" : String(result.status || "unknown").toUpperCase()}`];
  if (result.spec_path) lines.push(`Spec: ${singleLineField(result.spec_path)}`);
  if (result.campaigns_path) lines.push(`Target: ${singleLineField(result.campaigns_path)}[${result.public_route_slug || "<public-route-slug>"}]${result.page_tree ? `, page tree ${singleLineField(result.page_tree)}/` : ""}`);
  if (result.store) {
    lines.push(`Store: ${singleLineField(result.store.endpoint || result.store.admin_api)} (token ${singleLineField(result.store.token_source)}${result.store.primary_domain ? `, primary domain ${singleLineField(result.store.primary_domain)}` : ""}${result.store.pages_read && result.store.pages_read !== "ok" ? `, pages ${result.store.pages_read}` : ""})`);
  }
  if (result.errors?.length) {
    lines.push("Errors:");
    for (const issue of result.errors) lines.push(`- ${formatIssueSummary(issue)}`);
    return lines;
  }
  if (result.status === "partial") {
    lines.push(`Partial: ${result.not_derived.map((row) => row.field).join(", ")} could not be derived from the ${result.store ? "repo or the store" : "repo"} (see Warnings).`);
  }
  if (result.changes?.length) {
    lines.push(result.dry_run
      ? `Changes (dry run, nothing written): ${result.changes.length}`
      : `Changes written: ${result.changes.length}`);
    for (const row of result.changes) {
      lines.push(`- ${row.field}: ${formatDeriveValue(row.before)} -> ${formatDeriveValue(row.after)}  (from ${singleLineField(row.source)})`);
    }
  } else {
    lines.push(`Changes: none (every derived field the repo${result.store ? " and the store" : ""} states already matches)`);
  }
  if (result.unchanged?.length) lines.push(`Unchanged: ${result.unchanged.map((row) => row.field).join(", ")}`);
  if (result.not_in_target?.length) lines.push(`Not in target (left as they are): ${result.not_in_target.join(", ")}`);
  if (result.page_scope?.added?.length) lines.push(`Pages added from the page tree: ${result.page_scope.added.map((page) => `${singleLineField(page.page_id)} (${singleLineField(page.file)})`).join(", ")}`);
  if (result.page_scope?.removed?.length) lines.push(`Pages removed (their built file is gone): ${result.page_scope.removed.map((page) => `${singleLineField(page.page_id)} (${singleLineField(page.file)})`).join(", ")}`);
  if (result.page_scope?.unclaimed?.length) lines.push(`Page files no spec page binds (pages are added from the tree only after handoff): ${result.page_scope.unclaimed.map(singleLineField).join(", ")}`);
  if (result.live_campaign) {
    lines.push(result.live_campaign.status === "read"
      ? `Live campaign: read${result.live_campaign.campaign_ref_id ? ` (campaign ${singleLineField(result.live_campaign.campaign_ref_id)})` : ""}; offer and package fields refreshed from it`
      : `Live campaign: not read (${singleLineField(result.live_campaign.reason_code || "unknown")}); offer and package fields left as they are`);
  }
  if (result.warnings?.length) {
    lines.push("Warnings:");
    for (const issue of result.warnings) lines.push(`- ${formatIssueSummary(issue)}`);
  }
  if (result.next) lines.push(`Next: ${result.next}`);
  return lines;
}

const PAGE_KIT_PARITY_FLAGS = Object.freeze(["packet", "json", "report"]);

// Local proof mode, second half: the served development output was proven;
// this proves that the production render of the same source differs from it
// only in what the environment gate contributes, and that the Campaign Cart
// pin is the same in both. Both renders go to temp directories through the
// target's own page-kit; nothing under the target is written except the
// result on the Assembly Report.
export function pageKitParityCommand(args, options = {}) {
  const unknown = Object.keys(args).filter((key) => key !== "_" && !PAGE_KIT_PARITY_FLAGS.includes(key));
  if (unknown.length) {
    throw refused(`Unknown flag${unknown.length > 1 ? "s" : ""} for page-kit parity: ${unknown.map((key) => `--${key}`).join(", ")}. Known flags: ${PAGE_KIT_PARITY_FLAGS.map((key) => `--${key}`).join(", ")}.`);
  }
  if (args.report === true) throw refused("Missing value for --report");
  const packetPath = resolve(requireArg(args, "packet"));
  const result = {
    ok: false,
    action: "page-kit parity",
    status: "blocked",
    packet_path: packetPath,
    public_route_slug: null,
    target_repo: null,
    proven_root: "_site/",
    report_path: null,
    written: false,
    parity: null,
    errors: [],
    warnings: [],
    next: `${cmd("doctor")} --packet ${shellToken(packetPath)}`,
  };
  let packet;
  try {
    packet = readJson(packetPath);
  } catch (error) {
    addIssue(result.errors, "local_proof.parity.packet_invalid", `Build Packet ${packetPath} could not be read as JSON: ${singleLineDetail(error.message)}`);
    return result;
  }
  if (!isObject(packet)) {
    addIssue(result.errors, "local_proof.parity.packet_invalid", `Build Packet ${packetPath} must be a JSON object.`);
    return result;
  }
  const publicRouteSlug = normalizePublicRouteSlug(packet.campaign?.public_route_slug);
  const targetRepo = resolveFromFile(packetPath, packet.assembly?.target_repo);
  result.public_route_slug = publicRouteSlug || null;
  result.target_repo = targetRepo;
  if (!publicRouteSlug) {
    addIssue(result.errors, "local_proof.parity.route_slug_missing", "The packet has no campaign.public_route_slug; the rendered output to compare lives at _site/<public_route_slug>/ and cannot be named.");
    return result;
  }
  if (!isLocalServePacket(packet)) {
    addIssue(result.errors, "local_proof.parity.not_local_serve", `deploy.target is ${JSON.stringify(packet.deploy?.target ?? null)}, not local-serve. Production parity compares the served DEVELOPMENT build in _site/ with a production render of the same source; under any other target _site/ is the production build itself and there is nothing to prove. Set it with ${cmd("qa")} policy set --packet ${shellToken(packetPath)} --deploy-target local-serve if this campaign is proven locally.`);
    return result;
  }
  if (!targetRepo || !existsSync(targetRepo)) {
    addIssue(result.errors, "local_proof.parity.target_missing", `Target repo does not exist: ${packet.assembly?.target_repo || "(assembly.target_repo not set)"}.`);
    return result;
  }
  const workspace = resolveCampaignWorkspace(packetPath, {
    packet,
    reportPath: isNonEmptyString(args.report) ? resolve(args.report) : undefined,
    followContextPointer: false,
  });
  result.report_path = workspace.reportPath;
  const report = readJsonIfExists(workspace.reportPath);
  if (!report) {
    addIssue(result.errors, "local_proof.parity.report_missing", `No Assembly Report at ${workspace.reportPath}; run prepare-build/start first, then the build stage in development.`);
    return result;
  }
  if (!stageIsTerminal(report?.stages?.assembly?.status)) {
    addIssue(result.errors, "local_proof.parity.build_pending", `stages.assembly.status is ${JSON.stringify(report?.stages?.assembly?.status ?? null)}; run the build stage first (${LOCAL_PROOF_BUILD_COMMAND}) and record it on the Assembly Report.`);
    return result;
  }
  const environment = recordedBuildEnvironment(report);
  if (environment !== LOCAL_PROOF_BUILD_ENVIRONMENT) {
    addIssue(result.warnings, LOCAL_PROOF_BUILD_ENVIRONMENT_SCOPE, environment
      ? `${LOCAL_PROOF_BUILD_ENVIRONMENT_FIELD} is "${singleLineField(environment)}", not "${LOCAL_PROOF_BUILD_ENVIRONMENT}". If _site/ is a production build, the comparison below fails as proven_output_stale on the first environment-gated line; rebuild with ${LOCAL_PROOF_BUILD_COMMAND} and record it with ${asInvocation(substitutePacket(LOCAL_PROOF_RECORD_BUILD_COMMAND, packetPath))}.`
      : `${LOCAL_PROOF_BUILD_ENVIRONMENT_FIELD} is not recorded. The build stage under local-serve renders the development environment (${LOCAL_PROOF_BUILD_COMMAND}) and records it with ${asInvocation(substitutePacket(LOCAL_PROOF_RECORD_BUILD_COMMAND, packetPath))}; the comparison below assumes _site/ is that render.`);
  }
  const load = loadPageKitCampaignEntry({ targetRepo, publicRouteSlug });
  const expectedSdkVersion = load.status === "ok" && typeof load.entry?.sdk_version === "string" ? load.entry.sdk_version : null;
  if (!expectedSdkVersion) {
    addIssue(result.warnings, "local_proof.parity.sdk_version_unread", `${PAGE_KIT_CAMPAIGNS_REL_PATH}[${publicRouteSlug}].sdk_version could not be read (${load.status}); the rendered pin is checked for consistency across environments but not against the data file.`);
  }
  // Tests inject the render+compare step: the hermetic fixture has no
  // page-kit installed, and the recording path must still be exercised.
  const runCheck = typeof options.runProductionParityCheck === "function" ? options.runProductionParityCheck : runProductionParityCheck;
  const parity = runCheck({
    targetRepo,
    slug: publicRouteSlug,
    provenRoot: join(targetRepo, "_site"),
    expectedSdkVersion,
  });
  parity.build_fingerprint = optionalString(report?.stages?.assembly?.build_fingerprint) || null;
  parity.proven_root = "_site/";
  result.parity = parity;
  if (parity.status === "unavailable") {
    addIssue(result.errors, "local_proof.parity.unavailable", `Production parity could not be checked: ${parity.summary}`);
    return result;
  }
  // Recorded on the assembly stage's free-form evidence, pass or fail, so
  // doctor reports the same row on every run until the next check replaces
  // it. The doctor sidecar is stamped stale: its local_proof rows predate this.
  try {
    commitAssemblyReport(workspace, (current) => {
      const assembly = isObject(current?.stages?.assembly) ? current.stages.assembly : null;
      if (!assembly) throw new Error("the Assembly Report has no stages.assembly to record parity on.");
      const evidence = isObject(assembly.evidence) ? assembly.evidence : {};
      const localProof = isObject(evidence.local_proof) ? evidence.local_proof : {};
      return {
        ...current,
        stages: {
          ...current.stages,
          assembly: { ...assembly, evidence: { ...evidence, local_proof: { ...localProof, production_parity: parity } } },
        },
      };
    }, {
      command: "page-kit parity",
      staleReason: `Local proof production parity was recorded after this doctor snapshot. Re-run ${cmd("doctor")} (or next) for current state.`,
    });
    result.written = true;
  } catch (error) {
    // A pass that did not land on the report is not a pass the pipeline can
    // read: doctor would still say unrecorded, so the command must not say
    // otherwise. Exit 2 either way; the comparison itself is still reported.
    addIssue(result.errors, "local_proof.parity.report_not_written", `Parity was checked (${parity.status}) but could not be recorded on ${workspace.reportPath}: ${singleLineDetail(error.message)}. Doctor keeps reporting ${LOCAL_PROOF_PARITY_SCOPE} as unrecorded until a run records it.`);
  }
  if (parity.status === "fail") {
    addIssue(result.errors, LOCAL_PROOF_PARITY_SCOPE, `Production parity FAILED: ${parity.summary} ${LOCAL_PROOF_NEVER_EDIT_RULE}`);
    return result;
  }
  if (!result.written) {
    result.status = "record_failed";
    return result;
  }
  result.status = "pass";
  result.ok = true;
  result.next = `commit the source, then open the PR: the preview deploy is the second check. ${cmd("doctor")} --packet ${shellToken(packetPath)} reports ${LOCAL_PROOF_PARITY_SCOPE} from the recorded result.`;
  return result;
}

export function pageKitParityTextLines(result) {
  const lines = [`Status: ${String(result.status || "unknown").toUpperCase()}`];
  if (result.target_repo) lines.push(`Target: ${singleLineField(result.target_repo)} (${result.proven_root}${result.public_route_slug || "<public-route-slug>"}/ proven in development)`);
  if (result.report_path) lines.push(`Report: ${singleLineField(result.report_path)}${result.written ? ` (${LOCAL_PROOF_PARITY_FIELD} recorded)` : ""}`);
  const parity = result.parity;
  if (parity && (parity.status === "pass" || parity.status === "fail")) {
    lines.push(`Parity: ${parity.summary}`);
    for (const page of Array.isArray(parity.pages) ? parity.pages : []) {
      const gated = page.gated_inserted_lines + page.gated_removed_lines;
      lines.push(`- ${page.route}: pin ${page.sdk_version ?? "not rendered"}; environment-gated lines ${gated}${page.gated_hosts?.length ? ` (${page.gated_hosts.join(", ")})` : ""}`);
    }
    if (parity.first_difference) {
      const diff = parity.first_difference;
      lines.push(`First non-gated difference: ${diff.kind} at ${diff.route}${diff.path ? ` (${diff.path}${diff.line ? ` line ${diff.line}` : ""})` : ""}: ${diff.detail}`);
    }
  }
  if (result.errors?.length) {
    lines.push("Errors:");
    for (const issue of result.errors) lines.push(`- ${formatIssueSummary(issue)}`);
  }
  if (result.warnings?.length) {
    lines.push("Warnings:");
    for (const issue of result.warnings) lines.push(`- ${formatIssueSummary(issue)}`);
  }
  if (result.next) lines.push(`Next: ${result.next}`);
  return lines;
}

export function pageKitSyncTextLines(result) {
  const lines = [`Status: ${result.status === "dry_run" ? "DRY RUN" : String(result.status || "unknown").toUpperCase()}`];
  if (result.campaigns_path) lines.push(`Target: ${singleLineField(result.campaigns_path)}[${result.public_route_slug || "<public-route-slug>"}]`);
  if (result.spec_path) lines.push(`Spec: ${result.spec_path}`);
  if (result.errors?.length) {
    lines.push("Errors:");
    for (const issue of result.errors) lines.push(`- ${formatIssueSummary(issue)}`);
    return lines;
  }
  if (result.status === "partial") {
    lines.push(`Partial: ${result.not_synced.map((row) => row.field).join(", ")} could not be made spec-authoritative (see Warnings); doctor will still block on ${result.not_synced.length === 1 ? "it" : "them"}.`);
  }
  if (result.changes?.length) {
    lines.push(result.dry_run
      ? `Changes (dry run, nothing written): ${result.changes.length}`
      : `Changes written: ${result.changes.length}`);
    for (const row of result.changes) {
      lines.push(`- ${row.field}: ${formatSyncValue(row.before)} -> ${formatSyncValue(row.after)}  (from ${row.source})`);
    }
  } else {
    lines.push("Changes: none (every governed field the spec carries already matches)");
  }
  if (result.unchanged?.length) lines.push(`Unchanged: ${result.unchanged.map((row) => row.field).join(", ")}`);
  const specEmptyNotApplied = result.spec_empty_not_applied || [];
  const notCarried = (result.not_in_spec || []).filter((field) => !specEmptyNotApplied.includes(field));
  if (notCarried.length) lines.push(`Not in spec (left as they are): ${notCarried.join(", ")}`);
  if (specEmptyNotApplied.length) {
    lines.push(`Spec "" not applied (the target holds a real, non-demo value; sync blanks only a starter demo value, so remove it by hand if the merchant has none): ${specEmptyNotApplied.join(", ")}`);
  }
  if (result.warnings?.length) {
    lines.push("Warnings:");
    for (const issue of result.warnings) lines.push(`- ${formatIssueSummary(issue)}`);
  }
  if (result.next) lines.push(`Next: ${result.next}`);
  return lines;
}

function addPolishGateErrors(errors, polishGate, stage) {
  if (!polishGate || polishGate.status !== "blocked") return;
  pushGateIssue({ errors }, gateIssue("polish_gate", polishGate, { stage }));
}

function addPolishCheckpointGateErrors(errors, gate, stage) {
  if (!gate || gate.status !== "blocked") return;
  pushGateIssue({ errors }, gateIssue("polish_checkpoint_gate", gate, { stage }));
}

/**
 * Self-decide which stage should run next given the current report + doctor
 * state. Pure function — reads no filesystem, no network.
 *
 * @param {object|null} report  Assembly report (may be null when doctor
 *                              failed before the report was written).
 * @param {object|null} doctor  Doctor result. When `doctor.ok === false`,
 *                              short-circuits with "doctor-blocked" after
 *                              the earlier prepare-build prerequisite is
 *                              satisfied, so the caller surfaces doctor
 *                              errors instead of advancing. Any future
 *                              stage-specific doctor signal logic should
 *                              live AFTER this gate, not before.
 *
 * @returns {{ stage: string, reason: string, blocked?: boolean }}
 *   An object with four possible shapes:
 *
 *   1. `{ stage: "doctor-blocked", reason }` — doctor reported errors.
 *      No `blocked` field. Caller should surface the doctor errors.
 *   2. `{ stage: "prepare-build", reason, blocked: true }` —
 *      prepare-build has not reached a terminal status. Caller should
 *      surface the report blockers and ask the operator to rerun
 *      prepare-build/start before continuing.
 *   3. `{ stage: "<setup|build|polish|deploy|qa>", reason, blocked? }`
 *      — next stage to run. `blocked: true` is present and `true` when
   *      the returned stage's recorded status in the report is "blocked".
   *      The picker still returns the stage
 *      (rather than treating it as done) so the orchestrator surfaces
 *      the blocker rather than silently skipping past it. When
 *      `blocked` is absent or `false`, the stage is in its normal
 *      ready-to-run state.
 *   4. `{ stage: "done", reason }` — every stage in terminal status.
 *      No `blocked` field.
 *
 *   `reason` is a human-readable string describing why this stage was
 *   chosen, intended for direct display in CLI / JSON output so the
 *   operator can audit picker decisions.
 *
 *   CONSUMERS: always check `result.stage` first (special values
 *   "doctor-blocked" and "done" need their own handling), then read
 *   `result.blocked === true` to detect the surfaced-blocker case.
 */
const RUN_RECORD_QA_DIGEST_LIMIT = 8;

// Hash whatever QA verdict the report's qa stage currently points at, so a Run
// Record can be checked against the evidence the report carries NOW rather than
// against whatever it carried when the record was written.
// Digests of the verdicts the report records, best-effort: an unreadable
// hint contributes no digest, which fails open to "outdated" rather than to
// a false match.
function currentQaVerdictDigestsForReport(report, reportPath, targetRepo) {
  const digests = new Set();
  // Lazy on purpose, and the check follows the add: once the limit is
  // reached the next candidate is never pulled, read or hashed.
  for (const candidate of iterateQaVerdicts({ report, reportPath, roots: [targetRepo], withDigest: true })) {
    if (candidate.source === "assembly_report" && candidate.sha256) digests.add(candidate.sha256);
    if (digests.size >= RUN_RECORD_QA_DIGEST_LIMIT) break;
  }
  return [...digests];
}

/**
 * Compare the purchase depth a packet DECLARES against the depth QA actually
 * exercised. Four states, and the difference between the last two is the whole
 * safety argument:
 *
 * - `not_required` the declared depth asks for no order path.
 * - `satisfied`    QA executed at least one order path.
 * - `unmet`        QA recorded a purchase-proof summary showing zero order
 *                   paths while the packet declares a depth that needs one.
 *                   This is the `--test-order off` run being presented as
 *                   common-depth proof.
 * - `unknown`      the qa stage carries no purchase-proof summary at all —
 *                   every report written before this change. Unknown is
 *                   ADVISORY ONLY. Treating it as unmet would retroactively
 *                   un-finish every existing campaign on upgrade.
 */
// The declared depth an operator is told to re-prove. When the packet and the
// report disagree there is no single value, so both are named from the
// structured field rather than left for the reader to dig out of prose.
function describeDeclaredDepth(purchaseProof) {
  const depths = purchaseProof?.declared_depths;
  if (depths && depths.packet && depths.report && depths.packet.toLowerCase() !== depths.report.toLowerCase()) {
    return `The build packet declares an order path depth of "${depths.packet}" and the assembly report mirrors "${depths.report}"`;
  }
  return `The declared order path depth is "${purchaseProof?.declared_depth || "unspecified"}"`;
}

export function nextStage(stage, args, ambient = null, { qcStandIns = null, qcRederivers = null } = {}) {
  if (stage !== null && !NEXT_STAGE_ORDER.includes(stage)) {
    throw refused(`Unknown next stage: ${stage}. Accepted stages: ${NEXT_STAGE_ORDER.join(", ")}.`);
  }
  const packetPath = resolve(requireArg(args, "packet"));
  // A custom prepare-build report is recorded on the Build Context relative
  // to the target repo. Packet-only `next` must follow that durable pointer;
  // silently falling back to the absent default report erases the earliest
  // lifecycle gate from the orchestration decision.
  const { packet, targetRepo, contextPath, reportPath, doctorOutPath } = resolveCampaignWorkspace(packetPath, {
    contextPath: args.context ? resolve(args.context) : undefined,
    reportPath: args.report ? resolve(args.report) : undefined,
    followContextPointer: true,
  });
  const report = readJsonIfExists(reportPath);
  // The campaign intent summary, computed once per call and only printed.
  const intentSummary = readIntentSummary(packetPath, packet, contextPath);
  // Doctor reads the same sidecars through the same resolver (an operator's
  // explicit --context / --report passed through, the defaults derived), so
  // its prepare-build gate and its stage pick are this command's: `next`
  // consumes them from the result instead of evaluating a second time.
  const doctor = doctorPacket(packetPath, {
    contextPath: args.context ? resolve(args.context) : undefined,
    reportPath: args.report ? resolve(args.report) : undefined,
    ...(qcStandIns ? { qcStandIns } : {}),
  });
  const debt = doctor.derived?.evidence_debt;
  const prepareBuildGate = doctor.derived?.prepare_build_gate || null;
  // The CampaignSpec doctor just read (spec.local_path), for the QA stage's
  // order-bump command. Best-effort: doctor reports an unreadable spec itself.
  let spec = null;
  let specReadError = null;
  try {
    spec = readJsonIfExists(doctor.derived?.spec_path || null);
  } catch (error) {
    spec = null;
    specReadError = error;
  }
  // #171: `next` recomputes doctor state on every call; persist that fresh
  // snapshot so the retained sidecar can never stay a green lie from an
  // earlier stage while the campaign degrades (the dogfood target sat
  // QA-BLOCKED while its committed sidecar still showed 0 errors). A full
  // rewrite also clears any stale stamp. Opt out with --no-write.
  if (args["no-write"] !== true) {
    try {
      // Atomic like the assembly report: a torn sidecar would be a corrupted
      // freshness artifact — the exact green-lie shape this refresh exists to
      // prevent (Kilo review, PR #176). Stamped generated_by: "next" (#312).
      writeDoctorSidecar(doctorOutPath, doctor, { command: NEXT_PRODUCER, targetRepo });
    } catch {
      // sidecar refresh is best-effort; orchestration must not fail on it
    }
  }
  const themeGate = doctor.derived?.theme_gate || null;
  const polishGate = doctor.derived?.polish_gate;
  const polishCheckpointGate = doctor.derived?.polish_checkpoint_gate || null;
  if (stage === "polish" && polishGate?.result === "excluded" && polishGate?.reason_code === "template_stock") stage = null;
  // Packet 03 (INV-5 first slice): compare the ledger's self-report against
  // the repo's artifacts before any recommendation goes out. Additive:
  // `divergences[]` appears on the result only when at least one divergence
  // exists, so clean-repo output is byte-identical to the pre-change shape.
  // A foreign/unbound report is not evidence about this packet, so it cannot
  // participate in divergence detection or override prepare-only recovery.
  const divergences = prepareBuildGate?.binding_failure
    ? []
    : detectLedgerDivergence(report, packet, targetRepo);
  // Every return path runs through this finalizer so the machine-readable
  // contract is uniform: `gates` (pass/blocked/waived/not_applicable per
  // gate) and `next_actions` (exact commands — not prose) are always present,
  // and the recommendation is recorded on the active run session for
  // deviation telemetry.
  const intakeAdopt = readRecordedDesignSourcePackage(packet, packetPath, { report, reportPath }).builtFirst
    ? readJsonIfExists(contextPath)?.intake?.adopt || `src/${packet.campaign.public_route_slug}` : null;
  const prepareBuildRecoveryPrompt = divergences.length
    ? `The assembly report's ledger and the repository's artifacts disagree: ${quoteDivergences(divergences)} Inspect both sides and decide which is right before acting. Do not rerun \`${cmd("prepare-build")}\` or \`${cmd("start")}\` on the strength of the ledger alone.`
    : prepareBuildGate?.binding_failure
      ? prepareBuildGate.reason
      : prepareBuildGate?.stage
        ? `Resolve the prepare-build blockers recorded in the assembly report, then rerun \`${cmd("prepare-build")}\` or \`${cmd("start")}\` with the same \`--spec\`/\`--map-id\`, ${intakeAdopt ? `\`--adopt ${intakeAdopt}\`` : "`--source`"}, \`--target\` and \`--template-family\` as the original run before continuing.`
        : prepareBuildGate?.reason || "Restore the lifecycle assembly report before continuing.";
  // Closeout recognition and purchase-proof coverage are both derived from
  // artifacts already on disk. Both are best-effort reads: orchestration must
  // keep working when the records directory is absent (the normal case — it is
  // machine-local and git-ignored) or unreadable.
  const purchaseProof = assessPurchaseProofCoverage({ packet, report });
  // Read once, and only when a QA command needs it: the currencies this
  // build's recorded QA runs placed test orders in.
  let buildCurrencies = null;
  const qaBuildCurrencies = () => (buildCurrencies ??= testOrderCurrenciesForBuild({ report, targetRepo, packetPath, reportPath }));
  let runRecordCloseout = null;
  try {
    runRecordCloseout = assessRunRecordCloseout({
      records: readRunRecordsForTarget(dirname(packetPath), packetRuntimeRelPath(packet)),
      packet,
      report,
      currentQaVerdictDigests: currentQaVerdictDigestsForReport(report, report ? reportPath : null, targetRepo),
      qaVerdictRecorded: qaVerdictPathHints(report).length > 0,
    });
  } catch {
    // Any failure here leaves the closeout unassessed, which keeps the original
    // unconditional required action. Fail toward demanding the record.
    runRecordCloseout = null;
  }
  // owedCurrencyRuns: the per-currency QA runs the done path found owed. The
  // stage, reason, prompt and qa_run_currency actions all read this one list.
  const finalize = (result, { owedCurrencyRuns = [] } = {}) => {
    const builtFirst = doctor.warnings.find((issue) => issue.code === "design_source.built_first");
    if (builtFirst && result.prompt) result.prompt += `\n${builtFirst.message}`;
    Object.defineProperty(result, PROGRESS_OBSERVATION, { value: {
      workspace: { packet, packetPath, targetRepo, contextPath, reportPath },
      context: readJsonIfExists(contextPath), report, doctor,
    } });
    if (divergences.length) result.divergences = divergences;
    result.gates = buildNextGates({ doctor, report, themeGate, polishGate, prepareBuildGate, packetPath });
    if (doctor.derived?.input_currency) result.input_currency = doctor.derived.input_currency;
    result.next_actions = buildNextActions({ result, packetPath, packet, themeGate, polishGate, polishCheckpointGate, prepareBuildGate, ambient, runRecordCloseout, purchaseProof, debt, brandContract: doctor.derived?.brand_contract || null, context: readJsonIfExists(contextPath), targetRepo, spec, qaBuildCurrencies, owedCurrencyRuns });
    // The QC handoff: read from data already loaded plus the
    // full QA verdict the QA stage names. It adds nothing to errors[],
    // warnings[] or ready[], and `status` above never reads it. Its accept
    // command names the report this run read when that is not the default
    // one (from --report or the Build Context pointer), so it records there.
    const qc = readCurrentQcResults({ report, doctor, spec, targetRepo, packetPath, reportPath, qcStandIns, rederivers: qcRederivers });
    result.qc_handoff = buildQcHandoff({ results: qc.results, coverage: qc.coverage, accepts: report?.qc_accepts, packetPath, reportPath: explicitReportPath(reportPath, targetRepo, packetRuntimeRelPath(packet)) });
    // One note per operator decision that kept the build output unchanged
    // after an input change, quoting the operator's reason.
    for (const issue of doctor.warnings) if (issue.code === "assembly.output_unchanged_by_operator_decision") (result.qc_handoff.notes ||= []).push(`Build output kept unchanged after an input change by the operator's decision: "${issue.detail.reason}"`);
    recordNextRecommendation(ambient, result, { polishAdvisory: isLocalPreviewPolish(report?.stages?.polish) });
    result.intent_summary = intentSummary;
    return result;
  };
  const doctorHasOnlyPolishGateErrors = doctorErrorsAreOnlyPolishGate(doctor.errors);
  const errors = [];
  const warnings = doctor.warnings.map((issue) => withPacketSubstitutedIssue(issue, packetPath));
  if (specReadError) {
    warnings.push({
      code: "next.order_bump_spec_unreadable",
      message: `The CampaignSpec at ${doctor.derived?.spec_path} could not be read (${singleLineField(specReadError.message)}), so next cannot tell whether the checkout declares an order bump and names no order-bump QA command. Fix the spec and run next again.`,
    });
  }
  const ci = debt ? assessDoctorCi(debt) : null;
  // What next owes beyond the Polish and QA debt: a required deploy and the
  // currencies still owed a test order. record build and after-edit print
  // their owed line from the same decision (owed-stages.mjs).
  const owed = owedStages({ picked: doctor.next, report, spec, buildCurrencies: qaBuildCurrencies });
  const ciEvidence = ci && (polishReviewedBuild(report?.stages?.polish) || [ci.polish, ci.qa].some((assessment) => assessment.recorded_build_fingerprint || assessment.baseline)) ? doctorCiEvidenceLines(ci, singleLineFragment, { owed }).map((line) => line.replace(/^- /, "")) : [];
  // ready[] stays what doctor reports, whatever evidence the stages hold. The
  // change-debt lines ride on the array, non-enumerable, for the text output only.
  const ready = [...doctor.ready];
  Object.defineProperty(ready, "changeDebtLines", { value: ciEvidence, enumerable: false });
  if (!doctor.ok && !doctorHasOnlyPolishGateErrors) errors.push(...doctor.errors.map((issue) => withPacketSubstitutedIssue(issue, packetPath)));

  // prepare-build is upstream of every stage. While its authoritative gate is
  // blocked or unavailable, doctor's picker chooses prepare-build, and an
  // explicit stage request gets the same recovery-only shape (requested_stage
  // names it) instead of that stage's prompt or executable actions.
  if (prepareBuildGate) {
    addPrepareBuildGateErrors(errors, report, prepareBuildGate);
    return finalize({
      ok: false,
      status: "blocked",
      stage: "prepare-build",
      ...(stage ? { requested_stage: stage } : {}),
      reason: prepareBuildGate.reason,
      errors,
      warnings,
      ready,
      // Packet 03: when the artifacts contradict the ledger, do NOT tell
      // the operator to start over — rerunning prepare-build/start is the
      // most destructive documented recovery, and the ledger alone is not
      // trustworthy evidence that it is needed.
      prompt: prepareBuildRecoveryPrompt,
      stage_blocked: true,
    });
  }

  // Doctor picks from current evidence debt and recorded stages.
  let picked = null;
  if (!stage) {
    picked = doctor.next;
    if (picked.stage === "doctor-blocked") {
      return finalize({
        ok: false,
        status: "blocked",
        stage: "doctor-blocked",
        reason: picked.reason,
        errors,
        warnings,
        ready,
        prompt: `Resolve the doctor errors above before continuing. Re-run \`${cmd("doctor")} --packet <path> --write\` to record the recovery, then \`${cmd("next")} --packet <path>\` to advance.`,
      });
    }
    if (picked.stage === "done") {
      // The currencies this build still owes a test order in. While any are
      // owed, the recorded QA stage stays done, but next reports stage "qa"
      // with those runs as its qa_run_currency actions, so neither the JSON
      // nor the prose reads as finished.
      const url = packet.deploy?.preview_url || packet.deploy?.production_url || "<preview-url>";
      const qaCommand = qaStageCommands({ spec, packetPath, url }).command;
      const owedRuns = owed.currencies.map((code) => ({ code, command: `${qaCommand} --currency ${code}` }));
      const owedCodes = owed.currencies;
      const owedReason = owedCurrencyReason(owedCodes);
      if (owedRuns.length && doctor.next) {
        // The picker knows nothing of per-currency coverage, so restate the
        // doctor's next block this call already persisted: the sidecar must
        // say what next says, never "Pipeline is complete." while runs are owed.
        doctor.next = {
          ...doctor.next,
          stage: "qa",
          owner: NEXT_STAGE_OWNERS.qa.owner,
          default_skill: NEXT_STAGE_OWNERS.qa.default_skill,
          command: owedRuns[0].command,
          reason: owedReason,
          actions: owedRuns.map((run) => `Run ${run.command}.`),
        };
        if (args["no-write"] !== true) {
          try {
            writeDoctorSidecar(doctorOutPath, doctor, { command: NEXT_PRODUCER, targetRepo });
          } catch {
            // best-effort, as above
          }
        }
      }
      return finalize({
        ok: true,
        status: readinessStatus(warnings, doctor.derived),
        stage: owedRuns.length ? "qa" : "done",
        reason: owedRuns.length ? owedReason : picked.reason,
        errors,
        warnings,
        ready,
        prompt: `${owedRuns.length ? `Not complete: this build has no test order in ${owedCodes.join(" or ")}, which the CampaignSpec lists, so these runs are owed. Run each of these, then call \`${cmd("next")}\` again: ${owedRuns.map((run) => run.command).join("; ")}. The recorded QA stage stays done meanwhile.` : "Pipeline complete."} All stages in the assembly report are in a terminal status. To repeat build work, do the work and run \`${cmd("record")} build --packet <path>\`; this makes downstream stages owed as needed. \`${cmd("record")} deploy\` records the served deploy, a loopback URL for a local-serve target or an https URL for a hosted one. Run \`${cmd("qa")} run\` for QA. Then call \`${cmd("next")}\` again.${owedRuns.length ? "" : ` If a run session is active, finish it with \`${cmd("run")} end\` so the Run Record is assembled and the session closes.`}${report?.stages?.qa?.status === "completed_with_warnings" ? " QA passed with exceptions; report them to the operator without clearing or waiving them or changing markup just to make them pass." : ""}${(report?.stages?.qa?.warnings || []).filter((warning) => typeof warning === "string" && warning.startsWith(NARROWER_QA_PREFIX)).map((warning) => ` ${warning}`).join("")}${qaRestsOnBaseline(report) ? ` QA rests on a baseline ${report.commerce_baseline.accepted_by} accepted, not a test; say so when you report this campaign.` : ""}${warnings.some((issue) => issue.code === "built_output.absent") ? " The built output is not on this checkout, so these records were not compared with it; build before treating the campaign as current." : ""}`,
      }, { owedCurrencyRuns: owedRuns });
    }
    stage = picked.stage;
  }

  let prompt = "";
  if (stage === "setup") {
    addPrepareBuildGateErrors(errors, report);
    if (!doctor.ok && !doctorHasOnlyPolishGateErrors) addIssue(errors, "next.setup.doctor", "Doctor is blocked; resolve packet errors before setup.");
    prompt = setupPrompt(packetPath, contextPath, reportPath, packet, intentSummary);
  } else if (stage === "build") {
    addPrepareBuildGateErrors(errors, report);
    if (!doctor.ok && !doctorHasOnlyPolishGateErrors) addIssue(errors, "next.build.doctor", "Doctor is blocked; resolve packet errors before build.");
    if (doctor.derived?.scaffold_required) addIssue(errors, "next.build.setup", doctor.derived.scaffold_reason || "Setup is required before build.");
    prompt = buildPrompt(packetPath, contextPath, reportPath, packet, doctor.derived, intentSummary);
  } else if (stage === "polish") {
    addPrepareBuildGateErrors(errors, report);
    if (!report) addIssue(errors, "next.polish.report", "Assembly report is required before polish.");
    const assemblyStatus = report?.stages?.assembly?.status || "";
    if (!assemblyStatus.startsWith("completed")) addIssue(errors, "next.polish.assembly", `Assembly status is "${assemblyStatus || "missing"}"; polish expects completed assembly or an explicit blocked/skipped handoff.`);
    if (polishGateRequiresBuild(polishGate)) addPolishGateErrors(errors, polishGate, "polish");
    addThemeGateErrors(errors, themeGate, "polish");
    prompt = polishPrompt(packetPath, reportPath, packet, intentSummary, polishCheckpointGate);
  } else if (stage === "deploy") {
    addPrepareBuildGateErrors(errors, report);
    // Slice 3 Phase 2: deploy is an out-of-band step (Netlify / CF Pages /
    // etc.) but it's still a stage in the orchestration loop because the
    // agent needs to know when to fire it and what to record afterwards.
    if (!report) addIssue(errors, "next.deploy.report", "Assembly report is required before deploy.");
    addPolishGateErrors(errors, polishGate, "deploy");
    addPolishCheckpointGateErrors(errors, polishCheckpointGate, "deploy");
    addThemeGateErrors(errors, themeGate, "deploy");
    prompt = deployPrompt(packetPath, reportPath, packet, polishGate, polishCheckpointGate);
  } else if (stage === "qa") {
    addPrepareBuildGateErrors(errors, report);
    if (!report) addIssue(errors, "next.qa.report", "Assembly report is required before QA.");
    const deployUrl = packet.deploy?.preview_url || packet.deploy?.production_url;
    if (!deployUrl) addIssue(errors, "next.qa.deploy_url", "QA requires deploy.preview_url or deploy.production_url.");
    addPolishGateErrors(errors, polishGate, "qa");
    addPolishCheckpointGateErrors(errors, polishCheckpointGate, "qa");
    addThemeGateErrors(errors, themeGate, "qa");
    prompt = debt?.qa.scope === "pages" ? ciEvidence.join("\n") : qaPrompt(packetPath, reportPath, packet, spec, intentSummary, polishCheckpointGate, qaBuildCurrencies);
  }
  const status = errors.length ? "blocked" : readinessStatus(warnings, doctor.derived);
  const result = {
    ok: errors.length === 0,
    status,
    stage,
    errors,
    warnings,
    ready,
    prompt,
  };
  // When the caller invoked `next` with no stage, surface the picker's
  // reasoning so the agent / operator can see WHY this stage was chosen
  // (vs them having to re-derive it from report state themselves).
  if (picked) {
    result.picked_reason = picked.reason;
    if (picked.stage_blocked) result.stage_blocked = true;
  }
  return finalize(result);
}

// Theme gate enforcement for stages past build. A blocked theme gate is an
// ERROR (status "blocked") at polish/deploy/qa: the brand layer is applied
// during build, so once a generatable theme exists the pipeline must not
// advance past build until it is applied or explicitly waived. Mirrors the
// dogfood failure where "needs_review" stayed advisory and starter-blue
// commerce pages shipped through polish, deploy, and a green QA verdict.
function addThemeGateErrors(errors, themeGate, stage) {
  if (!themeGate || themeGate.status !== "blocked") return;
  pushGateIssue({ errors }, gateIssue("theme_gate", themeGate, { stage }));
}

// Gate summary every `next` response carries: one entry per gate with a
// deterministic status, so an agent reads gate state from data instead of
// parsing error prose.
// Doctor's gate objects declare their commands with the `--packet <packet>`
// placeholder; `next` copies them into gates[] and errors[].detail, and its
// own next_actions[] already carry the real packet. One rule for every copy:
// the placeholder is substituted on the way in, on a copy, so the doctor
// result (and the sidecar written from it) keeps the template.
function withPacketSubstituted(gate, packetPath) {
  if (!gate || typeof gate !== "object" || !Array.isArray(gate.required_actions)) return gate;
  return {
    ...gate,
    required_actions: gate.required_actions.map((action) => (
      action && typeof action.command === "string"
        ? { ...action, command: substitutePacket(action.command, packetPath) }
        : action
    )),
  };
}

function withPacketSubstitutedIssue(issue, packetPath) {
  const gate = issue?.detail?.checkpoint_gate;
  if (!gate || typeof gate !== "object") return issue;
  return { ...issue, detail: { ...issue.detail, checkpoint_gate: withPacketSubstituted(gate, packetPath) } };
}

function buildNextGates({ doctor, report, themeGate, polishGate, prepareBuildGate = prepareBuildGateIssue(report), packetPath = null }) {
  const checkpointGates = Array.isArray(doctor?.derived?.checkpoint_gates) ? doctor.derived.checkpoint_gates : [];
  const campaignCheckpointGates = checkpointGates.filter((gate) => !PER_PAGE_CHECKPOINT_GATES.has(gate?.id));
  const perPageGates = checkpointGates.filter((gate) => PER_PAGE_CHECKPOINT_GATES.has(gate?.id));
  return [
    {
      id: "doctor",
      status: doctor.ok ? "pass" : "blocked",
      reason: doctor.ok ? "Doctor has no blocking errors." : `Doctor reported ${doctor.errors.length} blocker(s).`,
    },
    {
      id: "prepare_build",
      status: prepareBuildGate ? "blocked" : "pass",
      reason: prepareBuildGate ? prepareBuildGate.reason : "prepare_build stage is terminal.",
    },
    ...campaignCheckpointGates.map((gate) => withPacketSubstituted(gate, packetPath)),
    ...(doctor?.derived?.polish_checkpoint_gate
      ? [withPacketSubstituted(doctor.derived.polish_checkpoint_gate, packetPath)]
      : []),
    {
      id: "theme_gate",
      status: themeGate?.status || "not_applicable",
      reason: themeGate?.reason || "No theme gate evaluation available.",
      code: themeGate?.code || null,
      waiver: themeGate?.waiver || null,
      required_actions: themeGate?.required_actions || [],
    },
    ...(polishGate?.owned_checkpoint_only
      ? []
      : [{
          id: "polish_gate",
          status: polishGate?.status || "not_applicable",
          reason: polishGate?.reason || "No polish gate evaluation available.",
          code: polishGate?.code || null,
          waiver: polishGate?.waiver || null,
          required_actions: polishGate?.required_actions || [],
        }]),
    // Per-page gates last: one per page can outnumber the rest, and a
    // truncated projection of this list (progress keeps the first
    // PROGRESS_GATE_LIMIT, src/progress-node.mjs) must still carry every
    // campaign-wide gate.
    ...perPageGates.map((gate) => withPacketSubstituted(gate, packetPath)),
  ];
}

// A token-less campaign passes the theme gate and then blocks browser QA.
//
// `evaluateThemeGate` returns pass/`theme_gate.nothing_generatable` when no
// brand theme can be generated: there is nothing to apply, so there is nothing
// to gate on. But `residueSeverityForThemeGate` reads that same pass as
// "a brand layer is in place", and runs the template-residue checks at BLOCKER
// severity — so the starter family's own palette on the commerce calls to
// action lands as `template-residue:<page>:style:*` blockers at `qa run`. Only
// a waiver downgrades those rows to warn.
//
// Both halves are deliberate and both stay as they are. What was missing is
// that nothing between the passing gate and the blocked verdict said this
// would happen, so the decision got made after a failed QA run rather than
// before it — twice, two different ways. This advisory moves the decision
// forward. It is informational by construction: no `required` flag, no
// command to run, and it waives nothing on the operator's behalf.
// The warning is only true for a family QA actually inspects. A campaign on
// `custom`, `undecided`, or any family the catalog carries no brand contract
// for resolves to no contract, so `templateResidueAssertions` returns before it
// emits a single `template-residue:*:style:*` row and there is no starter
// palette to block on. Telling that operator to waive a gate or hand-author a
// brand layer to clear a block that will never happen is a worse failure than
// the silence this replaces, so the advisory asks the same predicate the
// browser runner asks — `contractHasPaletteResidueChecks` in
// template-brand-contract.mjs — rather than re-deriving it here.
const THEME_STARTER_PALETTE_ACTION_ID = "theme_gate.starter_palette_blocks_qa";
const BRAND_CONTRACT_DEFECT_ACTION_ID = "theme_gate.brand_contract_unreadable";
const THEME_STARTER_PALETTE_STAGES = new Set(["build", "polish", "deploy", "qa"]);

/**
 * What the packet's template family means for palette residue, as three
 * distinct answers rather than one boolean.
 *
 * The distinction that matters is between a family that HAS no contract and a
 * family whose contract is BROKEN. `resolveTemplateBrandContract` separates
 * them for us: it returns null when nothing resolved, and throws with a `code`
 * (`parse_error`, `schema_mismatch`, `extends_cycle`, `extends_missing_parent`,
 * `family_mismatch`) when a contract exists but is defective. Collapsing the
 * throw into "no contract" hid a real defect behind silence — QA rejects such a
 * contract outright with a `template-brand-contract:<family>` blocker, and the
 * operator would have met that for the first time at `qa run`, which is the
 * whole failure this lane exists to stop.
 *
 * Null is not a defect: it is "resolved to no contract", and it covers the
 * unknown/uncertified family AND a privately allowlisted family whose fragment
 * carries no `brandContract` at all. Both mean QA emits no residue rows.
 *
 * `next` never throws over this. A defect becomes its own advisory, in the same
 * shape, naming the family and the error code.
 */
// Everything below is interpolated into a description that prints to a
// terminal and ships in next_actions[] JSON, and all three values ultimately
// come from a packet and a file on disk. None of them is trusted prose.
//
// The family is a filename component (template-brand-contract.<family>.v0.json)
// and every real family — the packet schema's enum and the commerce catalog
// alike — is a lowercase slug, so anything else is not a family we can name.
// The code is reduced to the loader's own enum. The detail is loader-authored
// but quotes file content, so it is folded to one line, stripped of control
// characters, escaped for Markdown, and bounded.
const TEMPLATE_FAMILY_SLUG = /^[a-z0-9][a-z0-9-]*$/;

export function safeFamilyLabel(family) {
  const value = optionalString(family);
  return value && TEMPLATE_FAMILY_SLUG.test(value) ? value : "unknown-family";
}

// A defective contract is not a palette problem and does not wait on the theme
// gate: QA rejects the contract itself, for a family with brand tokens as
// readily as one without. So this advisory is emitted on the contract state
// alone — gating it on `nothing_generatable` would hide it from precisely the
// campaigns that did generate a brand layer.
function brandContractDefectAdvisory(residueState) {
  if (residueState.state !== "defect") return null;
  const family = safeFamilyLabel(residueState.family);
  // A private-only family has no file at contracts/template-brand-contract.
  // <family>.v0.json, so naming that path would send the operator to repair
  // something that was never there. Name it only when it is actually on disk;
  // otherwise point at the fragment that supplied the contract.
  const publicPath = templateBrandContractPath(family);
  const source = publicPath && existsSync(publicPath)
    ? `contracts/template-brand-contract.${family}.v0.json`
    : "the private fragment supplying it";
  return {
    id: BRAND_CONTRACT_DEFECT_ACTION_ID,
    kind: "manual",
    command: null,
    description: `The contract source for family "${family}" exists but could not be read `
      + `(${residueState.code}): ${residueState.detail} Browser QA rejects an unreadable contract outright — it records `
      + `template-brand-contract:${family} as a blocker — so this will stop \`qa run\` regardless of the theme `
      + `gate, and no waiver clears it. Repair ${source} before QA. Until it is readable, whether this `
      + "campaign also ships the starter palette on its commerce pages cannot be determined.",
  };
}

function themeStarterPaletteAdvisory(themeGate, packetPath, residueState, packet, contextTheme) {
  if (themeGate?.code !== "theme_gate.nothing_generatable") return null;
  if (residueState.state !== "inspected") return null;
  if (starterPaletteIsExpected(packet, contextTheme)) return null;
  const packetArg = shellToken(packetPath || "<packet>");
  return {
    id: THEME_STARTER_PALETTE_ACTION_ID,
    kind: "manual",
    command: null,
    description: "This campaign has no generatable brand tokens, so the theme gate passes "
      + "(theme_gate.nothing_generatable) with no brand layer and the commerce pages keep the starter "
      + "family's own palette. Browser QA does not read that as acceptable: with the gate unwaived it "
      + "runs the template-residue checks at blocker severity, so `qa run` will block on "
      + "template-residue:<page>:style:* rows for the starter call-to-action colour. Decide before QA, "
      + "not after a blocked verdict. Either record an explicit operator waiver — "
      + `\`${cmd("theme")} waive --packet ${packetArg} --reason "<why the starter palette is acceptable>" --waived-by "<named human>"\` `
      + "— which downgrades those rows to warn severity and keeps the shipped palette visible in the "
      + "verdict; or hand-author the brand layer (write brand-theme.css, list it after next-core.css in "
      + "commerce-page frontmatter styles, rebuild, then run "
      + `\`${cmd("record")} build --packet ${packetArg}\` and \`${cmd("record")} theme --packet ${packetArg}\`), `
      + "per docs/brand-theme-bridge.md. This notice waives nothing on its own.",
  };
}

// Packet 03 (INV-5 first slice): the replacement recommendation when the
// ledger and the artifacts disagree. Tells the operator to inspect and
// decide — it resolves nothing, writes nothing, and never claims a stage is
// complete. The forward hint points at the least-destructive plausible path
// implied by the artifact evidence instead of re-setup.
//
// This action is emitted ALONE (see buildNextActions): a divergent packet is
// a stop-and-reconcile state, not a stage with a recommended command.
// Each divergence inline, so the count is never stated without the entries it
// counts: text output renders only the action description, not divergences[].
// The evidence quotes values the toolkit did not write (a deploy URL from the
// report or packet, a verdict file's campaign_slug and verdict), so each field
// is folded to one line before it joins the sentence. singleLineFragment, not
// singleLineDetail: a path or URL keeps its exact characters (no Markdown
// escapes) and a list of verdict files is not cut at a length budget.
function quoteDivergences(divergences) {
  return divergences
    .map((divergence, index) => `(${index + 1}) ${singleLineFragment(divergence.stage)}: ledger claims ${singleLineFragment(divergence.ledger_claim)}; artifact evidence: ${singleLineFragment(divergence.artifact_evidence).replace(/\.?$/, ".")}`)
    .join(" ");
}

function divergenceInspectAction(divergences, packetPath, { packet = null, polishCheckpointGate = null } = {}) {
  const divergedStages = divergences.map((divergence) => divergence.stage);
  const forwardHint = divergedStages.includes("qa")
    ? "The artifacts include a QA verdict for this campaign, so the campaign may already be built, deployed, and QA'd — verify the artifacts before redoing any stage."
    : divergedStages.includes("deploy")
      ? `If the recorded deploy URL is real and current, the forward path is QA (${cmd("next")} qa --packet ${shellToken(packetPath)}), not re-running earlier stages.`
      : "If the built output is real and current, the forward path is polish/deploy/QA, not re-running setup or build.";
  return {
    id: "divergence_inspect",
    kind: "manual",
    command: null,
    description: `Ledger and artifacts disagree — ${divergences.length} divergence(s): ${quoteDivergences(divergences)} The same entries are the divergences[] field of \`${cmd("next")} --json\` output; they are not written to any file. This is the ONLY next action: stage actions are suppressed while the disagreement stands, because every one of them would be derived from the same contradictory evidence. Inspect both sides and decide which is right; update the assembly report only after inspection. Do not rerun start/prepare-build or redo completed-looking work on the strength of the ledger alone, and do not treat artifact presence as proof a stage is complete. ${forwardHint}${hostedTemplateNeedsUsablePreview(packet, polishCheckpointGate) ? ` After reconciliation, set a hosted preview URL that differs from the production URL with \`${cmd("qa")} policy set --packet ${shellToken(packetPath)} --preview-url <url>\`.` : ""} Re-run \`${cmd("next")} --packet ${shellToken(packetPath)} --json\` once the report matches the artifacts to get the normal action list.`,
    required: true,
  };
}

// Executable next actions: exact commands (or explicitly-manual steps), never
// prose-only guidance. Ordering is the execution order an agent should follow.
export function buildNextActions({ result, packetPath, packet, themeGate, polishGate, polishCheckpointGate, prepareBuildGate, ambient, runRecordCloseout = null, purchaseProof = null, debt = null, brandContract = null, context = null, targetRepo = null, spec = null, qaBuildCurrencies = () => new Set(), owedCurrencyRuns = [] }) {
  const actions = [];
  const push = (id, kind, command, description, extras = {}) => actions.push({ id, kind, command, description, stage: result.stage, ...extras });
  const pushPolishCheckpointActions = () => {
    const baseUrl = packet.deploy?.preview_url || packet.deploy?.production_url || "<base-url>";
    for (const action of polishCheckpointGate?.required_actions || []) {
      let command = substitutePacket(action.command, packetPath);
      if (typeof command === "string") {
        command = command.replace("--base-url <url>", `--base-url ${shellToken(baseUrl)}`);
      }
      push(`checkpoint.${action.id}`, action.kind, asInvocation(command), action.description, { required: action.id !== "polish.hidden_eager_media.waive" });
    }
  };
  const divergences = Array.isArray(result.divergences) ? result.divergences : [];
  if (divergences.length) {
    // Packet 03 / Kilo review: when the ledger and the artifacts disagree,
    // reconciliation is the ONLY next action. Every stage-specific action
    // below is derived from the same contradictory evidence, so emitting any
    // of them alongside the inspection hands an agent a command it can follow
    // INSTEAD of inspecting — redeploying, rerunning QA, or (at
    // doctor-blocked) chasing doctor errors that may themselves be artifacts
    // of the stale ledger. Suppressing branch-by-branch would leave the next
    // branch someone adds unguarded; returning here cannot rot that way.
    // The operator reconciles, then re-runs `next` for the normal list.
    const inspect = divergenceInspectAction(divergences, packetPath, { packet, polishCheckpointGate });
    push(inspect.id, inspect.kind, asInvocation(inspect.command), inspect.description, { required: inspect.required });
    return actions;
  }
  for (const subcommand of inputRefreshCommands(result.input_currency)) {
    push("refresh_inputs", "command", `${cmd("record")} ${subcommand} --packet ${shellToken(packetPath)} --json`, subcommand === "brief"
      ? "A recorded stage was made against earlier Campaign Build Brief content: save the brief with record brief (keeps stage history), then re-run next."
      : "A recorded stage was made against earlier CampaignSpec content: bind it with record spec (keeps stage history), then re-run next.");
  }
  if (result.stage === "doctor-blocked") {
    const checkpointGates = (result.gates || []).filter(
      (gate) => gate?.status === "blocked" && Object.hasOwn(CHECKPOINT_EVALUATORS, gate?.id || ""),
    );
    for (const gate of checkpointGates) {
      for (const action of gate.required_actions || []) {
        const suffix = action.id === "waive_checkpoint" ? "waive" : action.id;
        const command = typeof action.command === "string" ? substitutePacket(action.command, packetPath) : null;
        push(
          `checkpoint.${gate.id}.${suffix}`,
          action.kind,
          asInvocation(command),
          action.description,
          action.id === "waive_checkpoint" ? {} : { required: true },
        );
      }
    }
    push("doctor_recheck", "command", `${cmd("doctor")} --packet ${shellToken(packetPath)} --write --json`, "Record a fresh doctor result after resolving the listed errors.");
    return actions;
  }
  if (result.stage === "prepare-build") {
    if (prepareBuildGate?.binding_failure) {
      push(
        "restore_prepare_build_binding",
        "manual",
        null,
        "Restore or rebind the Build Context and Assembly Report so their packet path, campaign identity, and Design Source Package reference identify this Build Packet. Do not regenerate lifecycle artifacts until their ownership is established.",
        { required: true },
      );
      push(
        "recheck",
        "command",
        `${cmd("next")} --packet ${shellToken(packetPath)} --json`,
        "Re-run next after restoring the recorded artifact bindings.",
      );
      return actions;
    }
    // Packet 03: the "start over" recommendation is the most destructive
    // recovery available and the ledger alone cannot justify it. Divergence
    // already returned above, so reaching here means the ledger and the
    // artifacts agree and the rerun is safe to recommend.
    const rerun = prepareBuildRerunCommand({ packet, packetPath, context, targetRepo });
    push("rerun_prepare_build", "command", rerun.command, ["Rerun prepare-build/start with the original spec, source, and target inputs to clear the recorded blockers.", ...rerun.notes].join(" "));
    return actions;
  }
  // A blocked theme gate owns the action list for any post-build stage: the
  // gate's required actions ARE the next actions.
  if (themeGate?.status === "blocked" && ["polish", "deploy", "qa"].includes(result.stage)) {
    for (const action of themeGate.required_actions) {
      push(`theme_gate.${action.id}`, action.kind, asInvocation(action.command), action.description);
    }
    push("recheck", "command", `${cmd("next")} --packet ${shellToken(packetPath)} --json`, "Re-run next after resolving the theme gate to advance.");
    return actions;
  }
  if (polishGateRequiresBuild(polishGate) && ["build", "polish", "deploy", "qa"].includes(result.stage)) {
    for (const action of polishGate?.required_actions || []) {
      push(`polish_gate.${action.id}`, action.kind, asInvocation(action.command), action.description);
    }
    push("recheck", "command", `${cmd("next")} --packet ${shellToken(packetPath)} --json`, "Re-run next after rebuilding against the current Design Source Package.");
    return actions;
  }
  const hostedTemplate = packet?.deploy?.target && packet.deploy.target !== LOCAL_SERVE_DEPLOY_TARGET
    && polishCheckpointGate?.code === "polish.hidden_eager_media.no_capturable_routes";
  if (hostedTemplate && ["polish", "deploy", "qa"].includes(result.stage)) {
    if (hostedTemplateNeedsUsablePreview(packet, polishCheckpointGate)) {
      pushPolishCheckpointActions();
      push("recheck", "command", `${cmd("next")} --packet ${shellToken(packetPath)} --json`, "Re-run next after recording a hosted preview URL that differs from the production URL.");
      return actions;
    }
    if (result.stage === "polish" && polishGate?.carried_forward?.policy === "hosted_template_preview") {
      push("record_deploy", "command", `${cmd("record")} deploy --packet ${shellToken(packetPath)} --base-url ${shellToken(packet.deploy.preview_url)}`, "Record the hosted preview deploy; missing Polish evidence remains a warning.");
      push("qa_run", "command", qaRunCommand(packetPath, packet.deploy.preview_url), "Then run browser and typed-card QA against the hosted preview URL.");
      return actions;
    }
  }
  if ((polishGate?.status === "blocked" || polishCheckpointGate?.status === "blocked")
    && ["deploy", "qa"].includes(result.stage)) {
    const checkpointActionIds = new Set(
      (polishCheckpointGate?.required_actions || [])
        .map((action) => action?.id)
        .filter(Boolean),
    );
    for (const action of polishGate?.required_actions || []) {
      if (checkpointActionIds.has(action?.id)) continue;
      push(`polish_gate.${action.id}`, action.kind, asInvocation(action.command), action.description);
    }
    pushPolishCheckpointActions();
    push("recheck", "command", `${cmd("next")} --packet ${shellToken(packetPath)} --json`, "Re-run next after recording valid Polish evidence.");
    return actions;
  }
  // Ahead of every stage that still has QA in front of it, say what QA will do
  // about the brand layer: that a token-less build blocks on the starter
  // palette (and the two lanes that clear it), or that the family's brand
  // contract cannot be read at all. Both are emitted before the stage actions,
  // so the advisory precedes whatever stage-specific command the branch emits.
  // The blocked-gate branches above return early and keep owning their own
  // action lists: a blocked gate is a different code, and a blocked polish gate
  // is a stop-and-fix state whose own actions come first — these reappear on
  // the next `next` once that gate clears.
  // Doctor resolved the family brand contract once and `next` hands its
  // summary in; a caller without a doctor result resolves the same way.
  const residueState = brandContract || resolveBrandContract(packet?.assembly?.template_family).summary;
  for (const advisory of [brandContractDefectAdvisory(residueState), themeStarterPaletteAdvisory(themeGate, packetPath, residueState, packet, context?.theme)]) {
    if (advisory && THEME_STARTER_PALETTE_STAGES.has(result.stage)) {
      push(advisory.id, advisory.kind, asInvocation(advisory.command), advisory.description);
    }
  }
  if (result.stage === "setup") {
    push("setup_skill", "skill", "next-campaigns-os-setup", `Prepare the target page-kit structure and agent context, then record setup with ${cmd("record")} setup --packet ${shellToken(packetPath)}.`);
  } else if (result.stage === "build") {
    const recordBuild = `${cmd("record")} build --packet ${shellToken(packetPath)}${isLocalServePacket(packet) ? ` --build-environment ${LOCAL_PROOF_BUILD_ENVIRONMENT}` : ""}`;
    push("build_skill", "skill", "next-campaigns-build", `Assemble the campaign per the build prompt, run the page-kit build, then record build with ${recordBuild}.`);
    if (isLocalServePacket(packet)) {
      push("build_local_proof", "command", LOCAL_PROOF_BUILD_COMMAND, `Local proof mode (deploy.target is local-serve): build page-kit in the ${LOCAL_PROOF_BUILD_ENVIRONMENT} environment into _site/, then record it with ${recordBuild}, which sets ${LOCAL_PROOF_BUILD_ENVIRONMENT_FIELD} to "${LOCAL_PROOF_BUILD_ENVIRONMENT}" (never hand-edit it). Vendor loaders are environment-gated out of this render (their protocol-relative //host/... URLs fail over a plain-HTTP local serve); SDK dl_* events still fire. ${LOCAL_PROOF_NEVER_EDIT_RULE}`);
      push("build_production_parity", "command", asInvocation(substitutePacket(LOCAL_PROOF_PARITY_COMMAND, packetPath)), "After the development build is proven, assert the production render differs from it only in environment-gated output (same pages, route slugs, Campaign Cart pin and next-api-key) before committing; the PR preview is the second check.");
    }
    if (themeGate?.status === "blocked") {
      for (const action of themeGate.required_actions) {
        push(`theme_gate.${action.id}`, action.kind, asInvocation(action.command), `${action.description} (Required before polish/deploy/QA.)`);
      }
    }
  } else if (result.stage === "polish") {
    push("polish_skill", "skill", "next-campaigns-polish", polishCheckpointGate?.code === "polish.hidden_eager_media.no_capturable_routes"
      ? "Every mapped page is template stock, so there is no design route to capture. Follow the preview guidance for missing Polish evidence."
      : `Run the visual polish pass and ${cmd("polish")} capture, then record polish with ${cmd("record")} polish --packet ${shellToken(packetPath)} --evidence <polish-evidence.json>.`);
    if (polishCheckpointGate?.status === "blocked") pushPolishCheckpointActions();
  } else if (result.stage === "deploy") {
    if (packet.deploy?.target === LOCAL_SERVE_DEPLOY_TARGET) {
      const plan = localServePlan(packet);
      push("deploy", "manual", null, `Serve the built ${plan.dir} output locally as the origin root (deploy.target is local-serve)${plan.rewrite ? ` — ${plan.rewrite}` : ""}, then run ${cmd("record")} deploy --packet ${shellToken(packetPath)} --base-url <served url>: it checks every built page answers and records deploy.preview_url and stages.deploy. Localhost on any port is a Development domain: SDK allowed, analytics suppressed.`);
    } else {
      push("deploy", "manual", null, `Deploy _site/ output to ${packet.deploy?.target || "the deploy target"} with _site/ as the origin root, then run ${cmd("record")} deploy --packet ${shellToken(packetPath)} --base-url ${packet.deploy?.preview_url ? shellToken(packet.deploy.preview_url) : "<https preview url>"}: it checks every built page answers HTTP 200 and every script and stylesheet the pages load from that origin is served byte-identical to the build, and records deploy.preview_url and stages.deploy.`);
    }
    push("advance", "command", `${cmd("next")} --packet ${shellToken(packetPath)} --json`, "Advance to QA once the deploy URL is recorded.");
  } else if (result.stage === "qa" && owedCurrencyRuns.length) {
    // Every stage is recorded and only per-currency runs are owed: those runs
    // are the whole of this stage. The Run Record closeout waits for done.
    for (const run of owedCurrencyRuns) {
      push("qa_run_currency", "command", run.command, `Prove ${run.code}: the CampaignSpec lists it and no test order for this build was placed in it. The recorded QA stage stays done; the verdict keeps browser-test-order:currency-coverage until then.`);
    }
  } else if (result.stage === "qa") {
    const url = packet.deploy?.preview_url || packet.deploy?.production_url || "<preview-url>";
    push("install_browser", "command", `${cmd("qa")} install-browser`, "Install the Playwright browser once after install/update (npm run qa:install-browser from a checkout).");
    // A page-scoped QA places no test orders, so it carries neither the
    // per-currency runs nor the add-on; a full QA carries both.
    if (debt?.qa.scope === "pages") {
      push("qa_run", "command", `${cmd("qa")} run --packet ${shellToken(packetPath)}${debt.qa.owed_pages.map((page) => ` --page ${shellToken(page.page_id)}`).join("")}${debt.qa.browser_pages?.length ? " --browser" : ""}`, "Run QA on the changed pages; no test orders.");
    } else {
      const qa = qaStageCommands({ spec, packetPath, url, buildCurrencies: qaBuildCurrencies });
      push("qa_run", "command", qa.command, `Run browser + typed-card QA and publish the verdict.${qa.bumpCart ? ` ${orderBumpRunReason(qa.bumpCart)}` : ""}`);
      for (const run of qa.currencyRuns) push("qa_run_currency", "command", run.command, `Then prove ${run.code}: one run proves one currency, and no test order for this build was placed in ${run.code} yet.`);
    }
  } else if (result.stage === "done") {
    // #171: run-record closeout is a REQUIRED terminal action, not an
    // optional nicety — the dogfood run ended at a terminal stage with the
    // session open and no durable Run Record, and nothing prompted otherwise.
    if (ambient) {
      push("run_end", "command", `${cmd("run")} end${ambient.session?.packet ? "" : ` --packet ${shellToken(packetPath)}`}`, "Close the active run session: assemble the aggregated Run Record and clear run-session.json. Required — the run's durable record depends on it.", { required: true });
    } else if (runRecordCloseout?.satisfied === true) {
      // The record for THIS packet, covering the evidence the report currently
      // carries, is already closed. Demanding another one told the operator to
      // duplicate work that was done — but staying silent would hide where the
      // durable record is, so the action becomes informational, not required.
      push(
        "run_record_present",
        "manual",
        null,
        `Durable Run Record already closed for this run: ${runRecordCloseout.record_id || "(unnamed)"} at ${runRecordCloseout.record_path || "the target's .campaign-runtime/run-records/"}. ${runRecordCloseout.detail || ""}`.trim(),
      );
    } else if (runRecordCloseout && reasonIsRemitRecovery(runRecordCloseout.reason_code) && runRecordCloseout.record_id) {
      // A record exists; only its remit is unfinished. Minting a second record
      // would fork the run's identity. run-record is idempotent on run_id, so
      // recovery re-runs against the record already on disk.
      push(
        "run_record_remit_recovery",
        "command",
        `${cmd("run-record")} --packet ${shellToken(packetPath)} --run-id ${shellToken(runRecordCloseout.record_id)} --json`,
        `Recover the existing Run Record's remit (${runRecordCloseout.reason_code}): ${runRecordCloseout.detail || "the local record is written but its remit did not complete."} Re-running against the same run id is idempotent — a send the receiver already holds resolves to ok — and a record already remitted is left as written; do not mint a second record.`,
        { required: true },
      );
    } else {
      const why = runRecordCloseout
        ? ` No usable record was found for this packet (${runRecordCloseout.reason_code}): ${runRecordCloseout.detail || ""}`.trimEnd()
        : "";
      // With no session, run-record re-emits the newest record for this
      // campaign in place. When that record is the one just judged stale or
      // outdated, re-emitting it changes nothing (a remitted record is final),
      // so the closeout must mint: --new-run. With no matching record at all
      // the plain command mints on its own.
      const supersededReason = runRecordCloseout?.reason_code === "stale_predates_evidence" || runRecordCloseout?.reason_code === "outdated_artifacts";
      const supersedes = supersededReason ? " --new-run" : "";
      const superseded = supersededReason
        ? ` The existing record ${runRecordCloseout.record_id || "(unnamed)"} stays as written; --new-run opens a new run id for the current evidence instead of re-emitting it.`
        : "";
      push("run_record_closeout", "command", `${cmd("run-record")} --packet ${shellToken(packetPath)}${supersedes} --json`, `Assemble the durable Run Record closeout for this run. Required even without an active run session — stage artifacts and the QA verdict alone are not the run's durable record.${why}${superseded}`, { required: true });
    }
    // `--test-order off` is a diagnostic, not purchase proof. When the report
    // is too old to say either way, say so — an unknown must never turn into a
    // new block on a campaign that was already finished.
    if (purchaseProof?.state === "unknown") {
      const depths = purchaseProof.declared_depths;
      const drift = orderPathDepthsDisagree(depths?.packet, depths?.report)
        ? { packetDepth: depths.packet, reportDepth: depths.report }
        : null;
      if (drift) {
        // The packet and its report mirror disagree: the action IS the
        // reconciling command (doctor's warning names the same one), not a
        // manual step that leaves the operator to find it. Rendered once and
        // handed to both the action and its prose.
        const command = requiredActionText(orderPathDepthReconcileAction(drift), { packetPath });
        push(
          "purchase_proof_unknown",
          "command",
          command,
          `Purchase-proof coverage is unknown for this run: ${orderPathDepthDriftText({ ...drift, command })} ${describeDeclaredDepth(purchaseProof)}; once they agree, re-run \`${cmd("qa")} run --test-order <depth>\` if that depth still has to be proved.`,
        );
      } else {
        push(
          "purchase_proof_unknown",
          "manual",
          null,
          `Purchase-proof coverage is unknown for this run: ${purchaseProof.reason || "the QA stage records no purchase-proof summary."} ${describeDeclaredDepth(purchaseProof)}; re-run \`${cmd("qa")} run --test-order <depth>\` if that depth still has to be proved.`,
        );
      }
    }
  }
  return actions;
}

// Record the recommendation on the active run session so deviation telemetry
// can compare "what next said" against "what the agent actually ran".
// Best-effort: telemetry never blocks orchestration.
function recordNextRecommendation(ambient, result, { polishAdvisory = false } = {}) {
  if (!ambient) return;
  try {
    const expected = expectedCommandsForStage(result.stage, result.next_actions || [], { polishAdvisory });
    const now = new Date();
    const session = {
      ...ambient.session,
      updated_at: now.toISOString(),
      last_recommendation: buildRecommendation({
        stage: result.stage,
        status: result.status,
        expectedCommands: expected,
        now,
      }),
    };
    writeRunSession(ambient.dir, session);
    ambient.session = session;
  } catch {
    // non-fatal
  }
}

// Pages the packet carries with a skip_reason and no source path are template
// stock: intake declared them out of source scope and demanded no design
// source. The build stage materialises each from the locked family's own page
// of that role rather than looking for prepared HTML that does not exist.
//
// Order: the pre-checkout `select` step first, where the funnel has one. It
// seeds the cart every downstream runtime page reads, so it is the page the
// build wires before checkout; doctor's derived scope carries each page's
// CampaignSpec type, and the packet's own mapping order stands otherwise.
//
// Only pages doctor reports out of scope WITH the template_stock marker are
// listed: a skip entry recorded before the marker existed, or authored by
// hand, is a do-not-build declaration and stays off the list. A page already
// materialised has left out_of_scope_pages and needs no instruction.
function templateStockPromptLine(packet, derived = {}) {
  const stockPages = (Array.isArray(derived?.scope?.out_of_scope_pages) ? derived.scope.out_of_scope_pages : [])
    .filter((page) => page?.template_stock === true && isNonEmptyString(page?.page_id));
  if (!stockPages.length) return "";
  const pages = [
    ...stockPages.filter((page) => page.type === "select"),
    ...stockPages.filter((page) => page.type !== "select"),
  ].map((page) => page.page_id);
  return `\n- Template-stock pages (declared out of source scope; no design source exists for them): ${pages.join(", ")}. Keep these routes unbuilt by default, especially presell/landing pages staying on another host; never publish stock placeholder copy to fill a partial build. Materialise a page only with explicit operator opt-in for that page (including a pre-checkout select stand-in required by the runtime). For opted-in pages, use the ${packet.assembly.template_family} family's own page for that role with its dependent _includes, _layouts, and assets, wire it from CampaignSpec, and build a required select step first. Once its built HTML exists, doctor lists it among the previewable routes.`;
}

function buildPrompt(packetPath, contextPath, reportPath, packet, derived = {}, intent) {
  const briefPath = packet.build_brief?.normalized_path || "(missing; generate or confirm Campaign Build Brief before business-sensitive assembly)";
  const runtime = runtimeRelPathOf(packet);
  return `${campaignIntentPromptHeader(intent)}Use next-campaigns-build for this Campaigns OS handoff.

Read first:
- Build Packet: ${packetPath}
- Build Context: ${contextPath || `(use packet-adjacent ${runtime}/build-context.json if present)`}
- Assembly Report: ${reportPath || `(use packet-adjacent ${runtime}/assembly-report.json if present)`}
- Campaign Build Brief: ${briefPath}
- Design Source Package: ${runtime}/input/design-source-package.json when present; use report.design_source_package.material_fingerprint as the source context fingerprint.
- Template family: ${packet.assembly.template_family}${templateStockPromptLine(packet, derived)}

Rules:
- Treat CampaignSpec/API as the source for package, shipping, voucher, payment, tracking, footer, and SEO values.
- Treat the Campaign Build Brief as the merchandising/design presentation truth: page authority, palette/CTA style, variant media rules, pricing display strategy, the template's own promo placeholders, payment/trust surfaces, display-name policy, residue policy, and QA expectations. Agents may resolve implementation uncertainty; unresolved brief questions are business uncertainty and should be asked or recorded, not guessed.
- Refresh a changed Campaign Build Brief with \`${cmd("record")} brief --packet ${packetPath}\` and a changed CampaignSpec with \`${cmd("record")} spec --packet ${packetPath}\` before building on the change.
- Read the selected template family's agentContract and sharedFrontmatterVocabulary before commerce wiring.
- Prepared AI/exported HTML must be converted into page-kit-ready source first: keep page-owned body markup, strip document wrappers, add YAML frontmatter, move shared CSS/assets into the campaign structure, and use Liquid helpers only for page-kit links/assets/includes. Page Kit publishes src/<slug>/assets/config.js as /<slug>/config.js and src/<slug>/assets/products/foo.png as /<slug>/products/foo.png; do not leave raw /assets/... or /<slug>/assets/... references in rendered pages.
- Preserve prepared source HTML for landing/presell pages when it is a real standalone design.
- For checkout/upsell/downsell/receipt, use the starter template as the SDK contract reference only: preserve required data-next controls and runtime wiring, but let the campaign/source own visual chrome, copy hierarchy, imagery, and brand layer.
- A page whose authority is the starter template (design_authority source "template", or an opted-in template-stock page) is built as the template has it: when you write the CampaignSpec yourself keep the template's pages, landing page included; keep each page's sections, layout and copy, including reviews, guarantee, as-seen-in logos, benefit icons, promo banner and countdown. Swap what CampaignSpec owns: product names and images, prices and discount figures, promo codes (empty a code the campaign does not have), store name and support details. Fill literal placeholder text such as "Benefit one" or "Product Name" from the product instead of deleting its section. Keep content that looks like demo content (stock reviews, as-seen-in logos, a demo countdown date, copy written for another product) as given; do not ask whether to keep it, and change or remove it only when the operator asks. One exception: when the build has a brief payload (.campaign-runtime/input/brief-payload.json) without offer.urgency.verified, doctor blocks a rendered countdown (content_residue.unverified_urgency), so blank the countdown label there and say so in the handoff.
- Read context.theme and ${runtime}/theme/theme-report.json when present. If a fresh brand-theme.css exists, copy it into the campaign assets/css folder and list it after next-core.css in checkout/upsell/downsell/receipt frontmatter styles; when theme generate also wrote brand-fonts.css (the design's own faces), copy it beside brand-theme.css and list it on the same pages; if policy is inspect_only, generate or skip explicitly before applying a new brand layer.
- Generated brand-theme.css v0 is root-variable-only. Do not edit SDK-owned selectors, package controls, payment fields, totals, submit controls, receipt templates, route meta tags, or SDK JavaScript as part of theme application.
- If you copy starter-template files, copy the selected family atomically with dependent pages, _includes, _layouts, assets/css, and assets/js; do not copy only checkout.html and receipt.html.
- Resolve SDK routing meta tags to campaign-root paths such as ${campaignRouteRoot(packet) || `/${packet.campaign.public_route_slug}/`}upsell/, not source filenames or unrooted spec literals.
- For one-time prepurchase/order-bump packages outside the main bundles, default package_sync=false and show_line_total_price=false unless the spec explicitly requires quantity sync.
- Record spec-driven removals, especially unsupported payment methods, so polish does not reintroduce them.
- Replace demo refs; do not copy Olympus-style shipping_methods into shop-three-step.
- Multi-step checkout paths run select -> checkout_step... -> checkout; only the checkout page takes payment. On a select page the swap-mode bundle selector (data-next-bundle-selector with data-next-selection-mode="swap") writes the cart and the SDK persists it between pages; a checkout button or link (href from the page's next_step) goes to the next page. Use forcePackageId only on a page with no selector, such as a landing call-to-action into a checkout that renders none.
- Each checkout_step page's checkout form (<form data-next-checkout="form">) carries data-next-checkout-step="<its next_step>" and data-next-step-number="<step_number>" (Build Context page_kit frontmatter next_step and step_number); the checkout page's form carries neither. On select and checkout_step pages, frontmatter next_url is the Checkout's post-payment destination, the same meaning it has on the checkout page, and the layout renders it as next-success-url because the SDK reads that tag for express orders; next_step is the forward link. A landing page keeps next_url as its call-to-action target; if it has express checkout buttons, set its next-success-url to the Checkout's own next_url from the Build Context page_map, never to the landing page's next_url. Forward navigation uses the step form attribute or a plain link, never that meta tag. Page Kit frontmatter has no success_url key (success_url remains a CampaignSpec field on checkout pages).
- After page-kit build, inspect rendered _site output before handoff: each active page should have a body, Campaign Cart runtime markers, SDK meta tags from CampaignSpec sdk_hints.meta_tags, and no stale copied funnel attribution.
- Run page-kit build and SDK/template lint, then record build before polish: \`${cmd("record")} build --packet ${packetPath}${isLocalServePacket(packet) ? ` --build-environment ${LOCAL_PROOF_BUILD_ENVIRONMENT}` : ""} --adapter-decision <key>=<value>[,<key>=<value>...]\`. Record the value that is true for this build: for example, raw_html_conversion_status=completed once source HTML is converted, or not_required when there is none. Put all scalar adapter decisions in one comma-separated flag; a repeated flag keeps only the last. Use the allowed values in docs/build-packet.md. Record the nine recordable scalar decisions with the command, never by editing those fields in the Assembly Report. wrapper_policy is selected at intake with prepare-build --wrapper-policy or the source-html manifest's wrapper_policy option; the object-valued template_files_copied proof has no flag. It stamps stages.assembly.build_fingerprint with the fingerprint doctor computes from the built output (derived.build_output_fingerprint.value, sha256 over the sorted path+sha256 manifest of _site/<slug>/; doctor reports built_output.fingerprint_stale whenever the output on disk stops matching the recorded value), records report.design_source_package.material_fingerprint on stages.assembly.source_package_material_fingerprint when present, and sets stages.polish to "required" (required_by="build", required_for=["qa"]), or, on the local preview with no theme waiver, to "skipped" with a skip_reason saying Polish is advisory there; that skipped record is record build's own, so leave it. Re-run it after every rebuild; never hand-edit these fields. Never set stages.polish to completed/completed_with_warnings/skipped yourself. If you applied a brand theme, run \`${cmd("record")} theme --packet ${packetPath}\` after record build: it reads each built commerce page's stylesheet links and records report.theme (status applied, load_order=after-next-core, css_path, commerce_pages, evidence), and refuses, writing nothing, when a page that loads next-core.css does not load the brand layer after it. Never hand-edit report.theme.
- Capture the machine-readable build summary as an artifact: \`${PAGE_KIT_BUILD_SUMMARY_CAPTURE_COMMAND}\` (requires next-campaign-page-kit >= 0.1.4). Doctor verifies it for per-page build errors and Page Kit shape warnings (NESTED_NO_PERMALINK, DUPLICATE_OUTPUT, MISSING_FRONTMATTER, LAYOUT_NOT_FOUND), and on page-kit >= 0.3.0 for its top-level assetWarnings: ASSET_IGNORED names an .html file under assets/ that is neither built nor copied, so a link or iframe to it 404s. If the installed page-kit predates --json, record that in the assembly report instead of skipping silently.${localProofPromptLines(packet, packetPath)}`;
}

// Local proof mode lines for the build prompt: under local-serve the build is
// the development render, recorded as such, and the production render is
// proven by parity before commit.
function localProofPromptLines(packet, packetPath = "<packet>") {
  if (!isLocalServePacket(packet)) return "";
  return `
- Local proof mode (deploy.target is local-serve): run the page-kit build in the ${LOCAL_PROOF_BUILD_ENVIRONMENT} environment — \`${LOCAL_PROOF_BUILD_COMMAND}\` — so _site/ is the development render, and record it with \`${cmd("record")} build --packet ${packetPath} --build-environment ${LOCAL_PROOF_BUILD_ENVIRONMENT}\`, which sets ${LOCAL_PROOF_BUILD_ENVIRONMENT_FIELD} to "${LOCAL_PROOF_BUILD_ENVIRONMENT}" on the assembly report (never hand-edit it). The starter templates gate every vendor loader on the environment and several loaders are protocol-relative (//host/...), which fail over a plain-HTTP local serve; the SDK's dl_* events still fire in development. Polish capture, browser QA and typed-card orders run against this served output. Before committing, run \`${asInvocation(LOCAL_PROOF_PARITY_COMMAND)}\` to prove the production render differs only in environment-gated output and pins the same Campaign Cart version; the PR preview is the second check. ${LOCAL_PROOF_NEVER_EDIT_RULE}`;
}

// Read the normalized brief the packet records, resolved against the packet
// file as doctor resolves it, and summarize it over the Build Context's active
// pages in recorded order. A missing, unreadable or invalid brief reads
// unavailable; this never fails `next`. Each read or summarising failure is
// named on stderr, one line per failure, never on stdout.
function readIntentSummary(packetPath, packet, contextPath) {
  const reportFailure = (error) => process.stderr.write(`campaigns-os: intent summary unavailable: ${singleLineFragment(error?.message ?? error, "unknown error")}\n`);
  const normalizedPath = resolveFromFile(packetPath, packet?.build_brief?.normalized_path);
  let brief = null;
  try {
    brief = readJsonIfExists(normalizedPath);
  } catch (error) {
    reportFailure(error);
    brief = null;
  }
  let activePageIds = [];
  try {
    const activePages = readJsonIfExists(contextPath)?.spec?.active_pages;
    activePageIds = Array.isArray(activePages) ? activePages.map((page) => page?.id) : [];
  } catch (error) {
    reportFailure(error);
    activePageIds = [];
  }
  return { ...summarizeCampaignBrief({ brief, activePageIds, onError: reportFailure }), normalized_path: normalizedPath };
}

// The setup, build, Polish and QA prompts start with the campaign intent
// summary, framed as orientation only.
function campaignIntentPromptHeader(intent) {
  return `Campaign intent (from the Campaign Build Brief at ${intent.normalized_path || "(not recorded)"}; orientation only, never a source of prices or commerce behaviour):
${intent.text}

`;
}

function setupPrompt(packetPath, contextPath, reportPath, packet, intent) {
  const briefPath = packet.build_brief?.normalized_path || "(missing)";
  return `${campaignIntentPromptHeader(intent)}Use next-campaigns-os-setup for this Campaigns OS handoff.

Read first:
- Build Packet: ${packetPath}
- Build Context: ${contextPath}
- Assembly Report: ${reportPath}
- Campaign Build Brief: ${briefPath}
- Target repo: ${packet.assembly.target_repo}
- Output dir: ${packet.assembly.output_dir}

Prepare the target page-kit structure and agent context, then record setup:
- ${cmd("record")} setup --packet ${packetPath}
It sets the Build Context's scaffold.required=false and the Assembly Report's stages.setup to completed, validated against their schemas; do not hand-edit either file.

When copying a starter template family, copy the family as an atomic page-kit slice: pages plus required _includes, _layouts, assets/css, and assets/js. Do not copy only checkout.html and receipt.html.

Do not wire checkout, upsell, receipt, payment, package, voucher, or shipping behavior during setup.`;
}

function polishPrompt(packetPath, reportPath, packet, intent, polishCheckpointGate = null) {
  const briefPath = packet.build_brief?.normalized_path || "(missing)";
  if (polishCheckpointGate?.code === "polish.hidden_eager_media.no_capturable_routes") {
    if (packet.deploy?.target === LOCAL_SERVE_DEPLOY_TARGET && polishCheckpointGate?.status !== "carried_forward") {
      return `Every mapped page is template stock, so there is no design route to capture. Missing Polish evidence is carried forward only on the local preview served from a loopback host (localhost, 127.0.0.1 or [::1]); this packet's deploy.preview_url is not one. Serve the build locally and record it with \`${cmd("record")} deploy --packet ${shellToken(packetPath)} --base-url <served url>\`, then run \`${cmd("next")} --packet ${shellToken(packetPath)}\`.`;
    }
    if (packet.deploy?.target === LOCAL_SERVE_DEPLOY_TARGET) {
      return `Every mapped page is template stock, so there is no design route to capture. On the local loopback preview, missing Polish evidence is carried forward as a warning. Run \`${cmd("next")} --packet ${shellToken(packetPath)}\` to continue to deploy and QA. Production QA still requires the evidence.`;
    }
    if (polishCheckpointGate?.status !== "carried_forward" && packet.deploy?.preview_url) {
      return `Every mapped page is template stock, so there is no design route to capture. Missing Polish evidence is carried forward only on a hosted preview whose deploy.preview_url is a non-loopback http(s) URL different from deploy.production_url; this packet's is not. Set one with \`${cmd("qa")} policy set --packet ${shellToken(packetPath)} --preview-url <url>\`, then \`${cmd("next")} --packet ${shellToken(packetPath)}\`.`;
    }
    return packet.deploy?.preview_url
      ? `Every mapped page is template stock, so there is no design route to capture. Missing Polish evidence is carried forward on the hosted preview. Run \`${cmd("record")} deploy --packet ${shellToken(packetPath)} --base-url ${shellToken(packet.deploy.preview_url)}\`, then \`${qaRunCommand(packetPath, packet.deploy.preview_url)}\`. Production QA remains blocked without the evidence.`
      : `Every mapped page is template stock, so there is no design route to capture. Run \`${cmd("qa")} policy set --packet ${shellToken(packetPath)} --preview-url <url>\` to record the hosted preview URL, then \`${cmd("next")} --packet ${shellToken(packetPath)}\`.`;
  }
  return `${campaignIntentPromptHeader(intent)}Use next-campaigns-polish for this built campaign.

Read first:
- Build Packet: ${packetPath}
- Assembly Report: ${reportPath}
- Campaign Build Brief: ${briefPath}
- Template family: ${packet.assembly.template_family}

Compare source and Campaign Build Brief decisions against built page-kit output, patch only SDK-safe visual surfaces, scan source assets for logo/brand marks before leaving starter-template logos, respect spec-driven removals recorded during build, and capture desktop/mobile screenshots.

Before marking Polish complete, install the package-owned browser once and run the page-load producer against the served build:
- ${cmd("qa")} install-browser
- ${cmd("polish")} capture --packet ${packetPath} --base-url <served-build-url>

The producer covers every mapped route at fixed desktop/mobile viewports and attaches stages.polish.evidence.visual_review.page_load to the current Assembly Report. Never hand-author or copy page_load. A missing, stale, malformed, incomplete, cache/service-worker-observed, or over-threshold result keeps Polish/deploy/QA blocked; repair and recapture, or use the exact named-human checkpoint waiver only for a complete hidden eager-media finding.

Record Polish before QA with ${cmd("record")} polish --packet ${packetPath} --evidence <polish-evidence.json>. It stamps performed_by (next-campaigns-polish), source_build_fingerprint (doctor's current build output fingerprint), source_package_material_fingerprint (when the report has one) and completed_at, keeps the captured page_load, and refuses a completed status, writing nothing, unless the polish gate would pass. The file is a JSON object:
- status: completed or completed_with_warnings (default completed); or blocked with blockers (non-empty array of {code, message}), or skipped with skip_reason (string), evidence then optional; a blocked or skipped Polish keeps QA blocked
- repair_loop_defect: optional; null or the first brand-layer repair-loop defect object, written to report.theme.repair_loop_defect
- evidence.visual_review: object with representative screenshot paths/URLs (page_load comes from polish capture; never include it)
- evidence.brand_review: logo/favicon/brand color checks, including non-template favicon confirmation
- evidence.checkout_review: labels/placeholders, phone alignment, payment display, bump compare-price rule
- evidence.template_residue_review: NEXT Blue/template placeholder/starter favicon/lorem/product residue checks
- evidence.commerce_flow_review: shop single-step direct-entry force-package/product-selector limitation notes
- evidence.issues: open defects with severity and QA-blocking status
- evidence.commands: commands/tool invocations used

If report.theme/context.theme exists, verify source token parity for primary color, CTA, surface, text, font/radius when present, and verify brand-theme.css loads after next-core.css on commerce pages. If the brand layer is missing, stale, low-confidence, or unsafe to apply, record the first repair-loop defect or an explicit skipped reason.`;
}

// How a local-serve deploy serves the built output. Built output always
// lives at _site/<slug>/ and its asset references keep the /<slug>/ prefix;
// route_root only says where the PAGES are served from. So the default is
// _site/ as the document root, and a root-served funnel (route_root "/") is
// the same document root plus the rewrite the production host applies —
// root-level page routes onto /<slug>/<route> — because no single directory
// serves both root-level pages and slug-prefixed assets.
// A packet without campaign.public_route_slug (doctor blocks it, but next's
// action list is built from whatever packet it is handed) gets no invented
// slug in the text: the served-under note and the rewrite need the real
// value, so they ask for it instead.
function localServePlan(packet) {
  const slug = normalizePublicRouteSlug(packet?.campaign?.public_route_slug) || null;
  const rootServed = campaignRouteRoot(packet) === "/";
  const missingSlug = "campaign.public_route_slug is not recorded; record it before serving, since the built output lives at _site/<that slug>/";
  return {
    dir: "_site/",
    slug,
    rootServed,
    servedUnder: slug ? `the funnel is served under /${slug}/` : missingSlug,
    rewrite: !rootServed
      ? null
      : slug
        ? `route_root is "/": pages are served at site-root paths while assets keep the /${slug}/ prefix, so serve _site/ with a rewrite of root-level page routes onto /${slug}/<route> (the same rewrite the production host applies); a plain directory serve of _site/${slug}/ would 404 every /${slug}/... asset`
        : `route_root is "/": pages are served at site-root paths while assets keep the slug prefix, so _site/ needs a rewrite of root-level page routes onto /<slug>/<route> — ${missingSlug}`,
  };
}

function deployPrompt(packetPath, reportPath, packet, polishGate = null, polishCheckpointGate = null) {
  if (hostedTemplateNeedsUsablePreview(packet, polishCheckpointGate)) {
    return `Every mapped page is template stock, and deploy needs a hosted preview URL that differs from the production URL. Run \`${cmd("qa")} policy set --packet ${shellToken(packetPath)} --preview-url <url>\` after the preview is deployed, then \`${cmd("next")} --packet ${shellToken(packetPath)}\`.`;
  }
  const target = packet.deploy?.target || "unknown";
  const liveUrlPath = packet.deploy?.live_url_path || packet.campaign?.live_url_path || campaignRouteRoot(packet) || "/<slug>/";
  if (target === LOCAL_SERVE_DEPLOY_TARGET) {
    const { dir: serveDir, rootServed, rewrite, servedUnder } = localServePlan(packet);
    return `Deploy the built campaign by serving it locally (deploy.target is local-serve).

Read first:
- Build Packet: ${packetPath}
- Assembly Report: ${reportPath}
- Expected live URL path: ${liveUrlPath}
- Deploy target: ${target}
- Directory to serve as the origin root: ${serveDir}${rootServed ? ` — ${rewrite}` : ` (${servedUnder})`}

Nothing ships anywhere: the page-kit build produces _site/ output and you serve ${serveDir} on localhost (any static server, any port) for QA. Localhost on any port is a Campaigns App Development domain, so the SDK initialises there without an origin allowlist entry and Campaigns analytics events are suppressed.

Once the server is up:
1. Run \`${cmd("record")} deploy --packet ${packetPath} --base-url <localhost origin>${liveUrlPath}\`. It requests every built page under that URL, then records the URL on the packet at deploy.preview_url and stages.deploy as completed with the URL in outputs; it refuses, writing nothing, if a page does not answer.
2. Run \`${cmd("next")} --packet ${packetPath}\` to advance to QA.

If the served build cannot be reached, set stages.deploy.status to "blocked" with a clear reason in outputs so the orchestration loop surfaces it rather than skipping past.`;
  }
  if (polishGate?.carried_forward?.policy === "hosted_template_preview" && packet.deploy?.preview_url) {
    return `The hosted preview URL is recorded at deploy.preview_url. Every mapped page is template stock, so missing Polish evidence is carried forward as a warning for this preview. Run \`${cmd("record")} deploy --packet ${shellToken(packetPath)} --base-url ${shellToken(packet.deploy.preview_url)}\` to record the deploy, then \`${qaRunCommand(packetPath, packet.deploy.preview_url)}\` to test the preview. Production QA remains strict.`;
  }
  return `Deploy the built campaign to ${target}.

Read first:
- Build Packet: ${packetPath}
- Assembly Report: ${reportPath}
- Expected live URL path: ${liveUrlPath}
- Deploy target: ${target}

Deploy is currently an out-of-band step: the page-kit build produces _site/ output; you (or your CI) ship it to ${target}. Use the deploy target's normal tooling (netlify deploy, wrangler pages deploy, vercel deploy, etc.).

After deploy succeeds:
1. Run \`${cmd("record")} deploy --packet ${packetPath} --base-url <https preview origin>${liveUrlPath}\`. It requests every built page under that URL (each must answer HTTP 200) and compares every script and stylesheet the built pages load from that origin with the built output by sha256 (HTML is not compared; hosts inject markup), then records the URL at deploy.preview_url and stages.deploy as completed with the URL in outputs and the build fingerprint it probed. It refuses, writing nothing, naming each page or asset that does not match.
2. Verify the SDK initialises on the tested origin. Localhost on any port is globally available as a Campaigns App Development domain (analytics suppressed). Non-localhost preview/production hosts must be in the Campaigns App SDK origin allowlist before QA.
3. Run \`${cmd("next")} --packet ${packetPath}\` to advance to QA.

If the deploy is blocked (non-localhost allowed-domain not yet added, CI permission missing, host-side outage), set stages.deploy.status to "blocked" with a clear reason in outputs so the orchestration loop surfaces it rather than skipping past.`;
}

// The cart that puts a declared checkout order bump in the QA stage's command:
// --cart selecting the base tier and toggling each declared bump.
// `qa run --test-order common` never puts a checkout order bump in a test
// order: the tier planner skips bump rows by design and bump coverage comes
// from --cart. So when the spec declares one, `next`'s QA command carries
// the bump in its cart. It reads the one checkout path QA drives, with QA's own
// row classifiers: QA's test orders run on the Checkout (the page that takes
// payment) of the first entry path of the first funnel that has one, each
// funnel's pages filtered to enabled and sorted by `order || 0`
// (extractTopologies, findPaymentPage). The rows are read from every
// checkout-flow page on that path — the select page or first step of a
// multi-step checkout declares the cart, not the Checkout (campaigns-os#641).
// When that path declares no bump it returns null rather than looking at a
// later funnel: QA never drives a later funnel's checkout, so that funnel's
// bump ref in --cart would land on a checkout without it. The base is the
// first selector tier QA would plan: QA's default keeps the page's
// pre-selected card, which a spec does not name. A path that declares no tier
// (the cart is filled on an entry page) gets the bump alone, on whatever
// selection the entry page made.
export function checkoutOrderBumpCart(spec) {
  const upgraded = upgradeCampaignSpec(spec);
  const funnels = Array.isArray(upgraded?.funnels)
    ? upgraded.funnels
    : Array.isArray(upgraded?.funnel_pages) ? [{ pages: upgraded.funnel_pages }] : [];
  for (const funnel of funnels) {
    const pages = (Array.isArray(funnel?.pages) ? funnel.pages : [])
      .filter((page) => page && page.enabled !== false)
      .sort((a, b) => (a.order || 0) - (b.order || 0));
    const sorted = { ...funnel, pages };
    const checkout = paymentPageForFunnel(sorted);
    if (!checkout) continue;
    const entryPath = entryPages(sorted).map((entry) => checkoutPathFrom(pages, entry)).find((path) => path?.includes(checkout));
    const pathPages = (entryPath || [checkout]).filter((page) => isCheckoutFlowPage(page));
    const bumps = [...new Set(pathPages.flatMap((page) => declaredOrderBumps(page)))];
    if (!bumps.length) return null;
    const base = pathPages.map((page) => declaredSelectorTiers(page)[0]?.ref).find(Boolean) || null;
    return { base, bumps, cart: [base, ...bumps].filter(Boolean).map((ref) => `${ref}:1`).join(",") };
  }
  return null;
}

// The QA stage's commands. The full run puts the checkout's order bump in the
// cart beside the base tier when the checkout QA drives declares one, so the
// one run proves the charged add-on. Each --currency run is that command in a
// currency the CampaignSpec lists and no test order for this build was placed
// in (`buildCurrencies`, the set qa run's currency-coverage row reads), other
// than campaign.currency, which the full run itself proves. After a QA proof
// the runs still owed come from owed-stages.mjs owedStages instead.
function qaStageCommands({ spec, packetPath, url, buildCurrencies = () => new Set() }) {
  const bumpCart = checkoutOrderBumpCart(spec);
  const command = qaRunCommand(packetPath, url, bumpCart);
  const listed = Array.isArray(spec?.campaign?.available_currencies) ? spec.campaign.available_currencies : [];
  const codes = [...new Set(listed.filter((code) => typeof code === "string" && /^[A-Za-z]{3}$/.test(code)).map((code) => code.toUpperCase()))];
  if (codes.length < 2) return { bumpCart, command, currencyRuns: [] };
  const covered = buildCurrencies();
  const base = String(spec?.campaign?.currency || "").toUpperCase();
  const currencyRuns = codes.filter((code) => code !== base && !covered.has(code)).map((code) => ({ code, command: `${command} --currency ${code}` }));
  return { bumpCart, command, currencyRuns };
}

// Why the QA command carries --cart, as one sentence for the action and the prompt.
function orderBumpRunReason(bumpCart) {
  const cart = bumpCart.base ? `base tier ${bumpCart.base} plus the bump` : "the bump";
  return `The checkout declares order bump ${bumpCart.bumps.join(", ")} (is_order_bump or is_upsell), so --cart puts ${cart} in the cart and the same run proves the charged add-on.`;
}

function qaPrompt(packetPath, reportPath, packet, spec = null, intent, polishCheckpointGate = null, qaBuildCurrencies = () => new Set()) {
  if (hostedTemplateNeedsUsablePreview(packet, polishCheckpointGate)) {
    return `Every mapped page is template stock, and QA needs a hosted preview URL that differs from the production URL. Run \`${cmd("qa")} policy set --packet ${shellToken(packetPath)} --preview-url <url>\`, then \`${cmd("next")} --packet ${shellToken(packetPath)}\`.`;
  }
  const url = packet.deploy?.preview_url || packet.deploy?.production_url || "<preview-url>";
  const briefPath = packet.build_brief?.normalized_path || "(missing)";
  const qa = qaStageCommands({ spec, packetPath, url, buildCurrencies: qaBuildCurrencies });
  const bumpCommand = (qa.bumpCart ? `\n${orderBumpRunReason(qa.bumpCart)}` : "") + (qa.currencyRuns.length
    ? `\n\nCurrency QA commands (the CampaignSpec lists more currencies, this build has no test order in these yet, and one run proves one):\n${qa.currencyRuns.map((run) => run.command).join("\n")}`
    : "");
  return `${campaignIntentPromptHeader(intent)}Use next-campaigns-qa for this deployed campaign.

${packet.spec.local_spec_id ? "Local spec ID" : "Map ID"}: ${packet.spec.local_spec_id || packet.spec.map_id}
Base URL: ${url}
Build Packet: ${packetPath}
Assembly Report: ${reportPath}
Campaign Build Brief: ${briefPath}
Browser install command:
${cmd("qa")} install-browser

Node QA command:
${qa.command}${bumpCommand}

Run the browser install once after install/update before --browser or --test-order. Test-order proof must exercise the campaign through the Campaign Cart SDK with the browser typed-card flow. Do not create hand-built backend API orders as launch proof. Compare visible placeholders, payment methods and template trust badges, variant media, the template's own promo placeholders (demo timers, promo banners, placeholder voucher codes, exit-pop offers), and pricing presentation against the Campaign Build Brief. Do not flag the source design's own proof, urgency or guarantee elements: they are the merchant's content. Test Orders use global test cards that bypass the payment gateway and create no transactions, but each creates a real order record on the store. Unless the operator has already said test orders are fine for this campaign, ask once, up front, before placing test orders; then proceed. No permission flag, packet policy, or merchant setup is required. Localhost on any port is a globally allowed Development domain for SDK initialization and suppresses Campaigns analytics events; non-localhost preview/production origins still need the SDK origin allowlist. Use --test-order common for the default depth: every actual terminal path when they fit under the flood cap, otherwise checkout, first-offer accept/decline and a deduplicated shortest real receipt path plus the shortest path that clicks the decline on each offer or downsell page not yet declined, up to the cap (the verdict row browser-test-order:upsell-action-coverage warns naming each offer page whose decline no order clicked); use an explicit path such as accept-decline-accept for a targeted matrix; or use --test-order full for every actual terminal path in the selected checkout topology. Cycles, missing routes, and reachable nonterminals block exhaustive proof before browser launch. The default accidental-flood cap is 6, and an overflow names the exact explicit --max-test-orders raise. That cap bounds planned paths; --max-order-creations bounds actual order creations and is reserved before each submit click, defaulting to the planned path count. A path whose failure is classified as created (the order is already placed) is inspected read-only and never resubmitted. A not_created failure may be re-run once, if the creation budget has a slot no still-unrun planned path needs; an ambiguous failure stops that path with an explicit operator check instead of buying again. Read evidence.recovery to tell a recovered pass from a first-attempt pass. Click rendered SDK upsell accept/decline controls for upsell proof. For multi-tier package selectors, drive a specific card with --select-package <ref[:qty],...> (strict: the path fails if the requested card cannot be found or selected, unlike best-effort --cart), or use --test-order tiers / tiers:common / tiers:full to drive every selector tier the CampaignSpec declares on the checkout page in one run (order-bump rows marked is_order_bump or is_upsell are add-ons, not tiers; --select-package narrows a tiers run to the listed tiers); prove coupon-bearing orders with --apply-coupon <code> (typed into the rendered promo input, verified against the persisted-order voucher read-back). Reuse one test customer email via --test-email or CAMPAIGNS_OS_QA_TEST_EMAIL (a real monitored inbox in internal runs) so repeated QA does not litter the customer list.

Launch readiness note: Campaigns OS can prove the campaign build, SDK wiring, browser behavior, and typed-card order paths. It does not prove the merchant is ready for real shoppers. Before launch, confirm the production storefront URL, live payment methods, shipping markets, legal/support URLs, analytics expectations, and any merchant-side configuration. Treat those as real-shopper readiness items, not Campaigns OS build blockers.

For multi-market campaigns, verify at least one non-default currency/country path: currency display, shipping method names/prices, payment methods, and market-specific copy. Summarize blockers, warnings, and remaining launch risks.`;
}

// Packet 03 (INV-5 first slice): QA verdict artifacts discoverable for THIS
// campaign from packet + target repo alone, via the qa-output convention
// (`<target-repo>/qa-output/<map_id|public_route_slug>/*.json`, the same
// roots inferQaVerdictPath scans). Deterministic projection of repo
// contents: entries are name-sorted, no mtimes, no clock, no cwd. A JSON
// file only counts when its campaign_slug matches this campaign's identity,
// so a neighbouring campaign's verdict never reads as ours.
// This campaign's verdicts under the target repo, repo-relative (divergence
// evidence must read the same wherever the repo sits on disk).
function qaVerdictArtifactsForCampaign(packet, targetRepo) {
  if (!isNonEmptyString(targetRepo)) return [];
  return discoverQaVerdicts({ packet, roots: [targetRepo] })
    .filter((candidate) => candidate.source === "qa_output" && candidate.identityMatch)
    .map((candidate) => ({
      path: candidate.repoRelPath,
      campaign_slug: optionalString(candidate.verdict.campaign_slug),
      verdict: optionalString(candidate.verdict.verdict),
    }))
    .sort((a, b) => a.path.localeCompare(b.path));
}

// Packet 03 (INV-5 first slice, EN-1): where the artifacts in the campaign
// repository contradict the Assembly Report's self-reported stage ladder,
// report the disagreement — never resolve it, never treat artifact presence
// as completion, and never let the ledger alone justify a destructive
// re-setup recommendation.
//
// Pure function of (report, packet, target repo contents): no network, no
// cwd dependence, no clock, no mtimes. Exactly three signals, per the
// ratified packet scope:
//   1. built output present while stages.assembly.status is "pending";
//   2. a deploy URL in report.stages.deploy.outputs (the same scan
//      deploySatisfied uses) while stages.deploy.status is "pending". The
//      packet's deploy.preview_url and deploy.production_url are not read:
//      start and qa policy set write them as the operator's declared
//      targets before anything is deployed, so a URL there says where the
//      campaign will be served, not that deploy ran (F-236);
//   3. a QA verdict artifact for this campaign present while
//      stages.qa.status is "pending".
//
// Each divergence quotes both sides (ledger claim + artifact evidence).
// Presence-based only: a stale built output still diverges from a pending
// ledger, and the entry says the two disagree — it never asserts the stage
// is complete or the artifact current. This function writes nothing.
export function detectLedgerDivergence(report, packet, targetRepo) {
  const divergences = [];
  const stages = report?.stages;
  if (!isObject(stages) || !isNonEmptyString(targetRepo)) return divergences;
  const stagePending = (key) => String(stages?.[key]?.status || "") === "pending";

  if (stagePending("assembly")) {
    const slug = normalizePublicRouteSlug(packet?.campaign?.public_route_slug);
    if (slug) {
      let builtOutputPresent = false;
      try {
        const siteRoot = join(targetRepo, "_site", slug);
        builtOutputPresent = existsSync(siteRoot) && statSync(siteRoot).isDirectory();
      } catch {
        builtOutputPresent = false;
      }
      if (builtOutputPresent) {
        divergences.push({
          code: "divergence.assembly.built_output_present",
          stage: "assembly",
          ledger_claim: 'stages.assembly.status = "pending"',
          artifact_evidence: `Built output directory _site/${slug}/ exists in the target repo.`,
          message: `The ledger claims assembly has not run, but built output exists at _site/${slug}/. The ledger and artifacts disagree; inspect both before acting. Presence is not proof the stage is complete or that the output is current for this packet.`,
        });
      }
    }
  }

  if (stagePending("deploy")) {
    const url = deployUrlFromReportOutputs(report);
    if (url) {
      divergences.push({
        code: "divergence.deploy.url_present",
        stage: "deploy",
        ledger_claim: 'stages.deploy.status = "pending"',
        artifact_evidence: `Deploy URL "${url}" is recorded in report.stages.deploy.outputs.`,
        message: `The ledger claims deploy has not run, but a deploy URL ("${url}") is recorded in report.stages.deploy.outputs. The ledger and artifacts disagree; inspect both before acting. A recorded URL is not proof the stage is complete or that the deployed output is current.`,
      });
    }
  }

  if (stagePending("qa")) {
    const verdicts = qaVerdictArtifactsForCampaign(packet, targetRepo);
    if (verdicts.length) {
      const quoted = verdicts
        .map((entry) => `${entry.path} (campaign_slug "${entry.campaign_slug}"${entry.verdict ? `, verdict "${entry.verdict}"` : ""})`)
        .join("; ");
      divergences.push({
        code: "divergence.qa.verdict_present",
        stage: "qa",
        ledger_claim: 'stages.qa.status = "pending"',
        artifact_evidence: `QA verdict artifact(s) for this campaign: ${quoted}.`,
        message: `The ledger claims QA has not run, but verdict artifact(s) for this campaign exist (${quoted}). The ledger and artifacts disagree; inspect both before acting. A recorded verdict is not proof the stage is complete for the current build.`,
      });
    }
  }

  return divergences;
}

function installAgentContext(targetRepo, dryRun = false) {
  const outDir = resolve(targetRepo, ".campaign-runtime/agent-context");
  const files = [
    ["CLAUDE.md", join(ROOT, "agents/claude/CLAUDE.md")],
    ["AGENTS.md", join(ROOT, "agents/codex/AGENTS.md")],
    ["campaigns-os.mdc", join(ROOT, "agents/cursor/campaigns-os.mdc")],
    ["copilot-instructions.md", join(ROOT, "agents/copilot/copilot-instructions.md")],
  ];
  const written = [];
  const fileContents = [];
  if (!dryRun) mkdirSync(outDir, { recursive: true });
  for (const [name, source] of files) {
    const dest = join(outDir, name);
    const content = readFileSync(source, "utf8");
    if (!dryRun) writeFileSync(dest, content);
    else fileContents.push({ destination: dest, content });
    written.push(dest);
  }
  const gitignore = ensureRuntimeStateIgnored(targetRepo, { dryRun });
  return {
    ok: true,
    status: dryRun ? "dry_run" : "installed",
    target_repo: targetRepo,
    directory: outDir,
    files: written,
    ...(dryRun ? { file_contents: fileContents } : {}),
    gitignore,
    note: "Context files are staged under .campaign-runtime/agent-context and do not overwrite root agent files.",
  };
}

const SKILL_PLATFORMS = [
  {
    id: "claude",
    label: "Claude Code",
    target: () => join(homedir(), ".claude", "skills"),
  },
  {
    id: "codex",
    label: "Codex",
    target: () => join(homedir(), ".codex", "skills"),
  },
  {
    id: "agents",
    label: "Shared agent skills",
    target: () => join(homedir(), ".agents", "skills"),
  },
];

function skillPlatformHelp() {
  return SKILL_PLATFORMS.map((platform) => platform.id).concat("all").join(", ");
}

function resolveSkillInstallTargets(targetArg = null, platformArg = null) {
  if (isNonEmptyString(targetArg)) {
    return [{
      platform: "custom",
      platform_label: "Custom target",
      target_directory: resolve(targetArg),
    }];
  }

  const requested = String(platformArg || "claude").trim().toLowerCase();
  const selected = requested === "all"
    ? SKILL_PLATFORMS
    : SKILL_PLATFORMS.filter((platform) => platform.id === requested);

  if (!selected.length) {
    throw refused(`Unknown --platform ${requested}. Use one of: ${skillPlatformHelp()}.`);
  }

  return selected.map((platform) => ({
    platform: platform.id,
    platform_label: platform.label,
    target_directory: platform.target(),
  }));
}

// Retired-skill records from skills.json. Installs are additive (the copy loop
// never deletes), so without this a renamed skill leaves its OLD copy behind in
// every shared skill directory forever — the name is never actually released.
function loadRetiredSkills() {
  const manifestPath = join(ROOT, "skills.json");
  if (!existsSync(manifestPath)) return [];
  try {
    const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
    return Array.isArray(manifest.retired_skills) ? manifest.retired_skills : [];
  } catch {
    return [];
  }
}

function installSkills(targetArg = null, dryRun = false, platformArg = null) {
  const sourceDir = join(ROOT, "skills");
  const retired = loadRetiredSkills();
  const targets = resolveSkillInstallTargets(targetArg, platformArg);
  const targetResults = targets.map((target) => installSkillsToTarget({
    sourceDir,
    target,
    dryRun,
    retired,
  }));

  if (targetResults.length === 1) {
    return {
      ...targetResults[0],
      available_platforms: SKILL_PLATFORMS.map((platform) => ({
        platform: platform.id,
        label: platform.label,
        target_directory: platform.target(),
      })),
    };
  }

  return {
    ok: true,
    status: dryRun ? "dry_run" : "installed",
    source_directory: sourceDir,
    targets: targetResults,
    skills: targetResults.flatMap((target) => target.skills),
    read_now: targetResults.flatMap((target) => target.read_now),
    available_platforms: SKILL_PLATFORMS.map((platform) => ({
      platform: platform.id,
      label: platform.label,
      target_directory: platform.target(),
    })),
    note: dryRun
      ? "Dry run only; no skill files were written."
      : skillsReadNowNote(targetResults.flatMap((target) => target.read_now), "local agent sessions"),
  };
}

// A running agent does not load skills written after it started, and it cannot
// restart itself, so the session that ran install-skills is told to read the
// written SKILL.md files directly. A restart is the secondary route: it only
// matters to sessions started later.
// The same instruction wherever an action hands the agent the install-skills
// command (tooling status), so no action tells it to restart first. No
// parentheses: the install action's command must stay runnable as printed.
const SKILLS_READ_NOW_FOLLOW_UP = "Then read the SKILL.md files install-skills lists under Read now in this session, because a running session does not load skills installed after it started; restart the agent only if it cannot read them.";

function skillsReadNowNote(readNow, sessionLabel) {
  if (!readNow.length) return "No skill files changed; nothing new to read.";
  return `Read these now in this session: the SKILL.md files listed under "Read now" (a running session does not load skills installed after it started). New ${sessionLabel} load them on their own.`;
}

// A platform directory counts as installed when a skill already sits under one
// of the bundled names (current or not), or our own copy under a retired name. A
// slot install-skills would only create says nothing about that platform, and
// neither does a retired slot another skill occupies. A foreign skill under a
// CURRENT bundled name reads as `updated` — install-skills would replace it —
// so it does count; the refresh action is then what install-skills would do.
const SKILL_ACTIONS_THAT_MARK_A_PLATFORM_INSTALLED = new Set(["unchanged", "updated", "retired"]);

export function scopeSkillStatusToInstalledPlatforms(status) {
  if (!Array.isArray(status?.targets)) return { status, scope: "requested", notInstalled: [] };
  const installedOn = (target) => (target.skills || []).some((skill) => SKILL_ACTIONS_THAT_MARK_A_PLATFORM_INSTALLED.has(skill?.action));
  const installed = status.targets.filter(installedOn);
  const describe = (target) => ({
    platform: target.platform,
    platform_label: target.platform_label,
    target_directory: target.target_directory,
  });
  if (!installed.length) return { status, scope: "no_platform_installed", notInstalled: status.targets.map(describe) };
  return {
    status: { ...status, targets: installed, skills: installed.flatMap((target) => target.skills) },
    scope: "installed_platforms",
    notInstalled: status.targets.filter((target) => !installedOn(target)).map(describe),
  };
}

const TOOLING_ACTIONABLE_SKILL_ACTIONS = new Set(["created", "updated", "retired"]);
const TOOLING_CLEAN_SKILL_ACTIONS = new Set(["unchanged"]);

export function classifyToolingSkillActions(skills = []) {
  const actionable = [];
  const warnings = [];
  for (const skill of skills) {
    if (TOOLING_ACTIONABLE_SKILL_ACTIONS.has(skill?.action)) {
      actionable.push(skill);
    } else if (!TOOLING_CLEAN_SKILL_ACTIONS.has(skill?.action)) {
      // occupied_by_other is a known terminal state. Unknown future states are
      // also warning-only until their remediation semantics are explicit, so a
      // new action cannot create another permanently unclearable preflight.
      warnings.push(skill);
    }
  }
  return { actionable, warnings };
}

function toolingSkillIdentity(skill) {
  const prefix = skill?.platform && skill.platform !== "custom" ? `${skill.platform}/` : "";
  return `${prefix}${skill?.name || "unknown skill"}`;
}

/**
 * `--skills-revision <value>`: the skills bundle identity an agent read, checked
 * against the bundle THIS CLI ships.
 *
 * The asymmetry is the whole point, and it is why the reported revision is named
 * `on_disk`. A skill's text is pulled into an agent's context once, at the start
 * of the task, and is never re-read; the CLI on disk, meanwhile, can be updated
 * underneath that session by an `npm install`, an `npx` cache refresh, or a
 * `git pull` in the checkout. So the only honest comparison is "what you are
 * still reading" against "what is installed right now", and the only honest
 * remedy for a mismatch is a fresh session — re-running the command cannot pull
 * the newer skill text into a context that already has the older one.
 *
 * The bundle spelling (`<package version>+skills.<n>`) is what every SKILL.md
 * states on its first body line. The `<skill-id>@<version>` spelling is a
 * fallback for an agent that carries only the frontmatter of the one skill it
 * loaded; it is checked against that skill's manifest entry. An id this bundle
 * does not ship is a mismatch, not a refusal: an agent quoting a skill that is
 * not here is reading text from some other bundle, which is exactly the
 * condition this flag exists to catch.
 */
export function parseSkillsRevisionArg(value) {
  const text = String(value).trim();
  const at = text.lastIndexOf("@");
  if (at > 0 && at < text.length - 1) {
    return { spelling: "skill", id: text.slice(0, at), version: text.slice(at + 1), requested: text };
  }
  return { spelling: "bundle", requested: text };
}

export function evaluateSkillsRevision(value, manifest) {
  const onDisk = typeof manifest?.bundle_revision === "string" ? manifest.bundle_revision : null;
  if (value === undefined) {
    return {
      status: "unchecked",
      requested: null,
      spelling: null,
      on_disk: onDisk,
      on_disk_skill: null,
      message: `unchecked (on disk ${onDisk || "unknown"})`,
    };
  }
  const parsed = parseSkillsRevisionArg(value);
  if (parsed.spelling === "skill") {
    const entry = (manifest?.skills || []).find((skill) => skill?.id === parsed.id) || null;
    const onDiskSkill = entry ? { id: entry.id, version: entry.version ?? null } : null;
    const match = Boolean(entry) && entry.version === parsed.version;
    return {
      status: match ? "match" : "mismatch",
      requested: parsed.requested,
      spelling: "skill",
      on_disk: onDisk,
      on_disk_skill: onDiskSkill,
      message: match
        ? `match (${parsed.requested}; bundle ${onDisk || "unknown"})`
        : `mismatch: loaded ${parsed.requested}, on disk ${
            onDiskSkill ? `${onDiskSkill.id}@${onDiskSkill.version}` : `no skill named ${parsed.id}`
          } (bundle ${onDisk || "unknown"}) — start a fresh session`,
    };
  }
  const match = Boolean(onDisk) && onDisk === parsed.requested;
  return {
    status: match ? "match" : "mismatch",
    requested: parsed.requested,
    spelling: "bundle",
    on_disk: onDisk,
    on_disk_skill: null,
    message: match
      ? `match (${onDisk})`
      : `mismatch: loaded ${parsed.requested}, on disk ${onDisk || "unknown"} — start a fresh session`,
  };
}

export function skillsRevisionTextLines(result) {
  const revision = result?.skills_revision;
  return revision ? [`Skills revision: ${revision.message}`] : [];
}

// The pin checks (ADR 0002, campaigns-os#466): one executable per project. The
// project pin (an exact devDependency or dependency on this package) comes
// first, the kernel version the Build Packet records second. Only an exact
// version is a pin — a range or tag names no one executable, so it is reported
// as `range` and the project counts as unpinned.
const PIN_PACKAGE_NAME = "@nextcommerce/campaigns-os";
const EXACT_VERSION_RE = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;
// npm reads `=1.2.3` and `v1.2.3` as the exact version 1.2.3.
const EXACT_PIN_SPEC_RE = /^=?v?(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?)$/;
// peerDependencies and optionalDependencies install nothing this project runs.
const PIN_KEYS = ["devDependencies", "dependencies"];
const PIN_BLOCKING_STATUSES = new Set(["conflicting_pin", "stale_pin"]);

function exactPinVersion(spec) {
  return typeof spec === "string" ? EXACT_PIN_SPEC_RE.exec(spec)?.[1] ?? null : null;
}

// An installed package's own manifest (node_modules/<name>/package.json or
// node_modules/@<scope>/<name>/package.json) is never the project: run from
// inside an install, the walk resolves the enclosing project as if the working
// directory were that project. Any other manifest is a candidate, even one with
// a node_modules segment higher up its path.
function isInstalledPackageDir(dir) {
  const parent = dirname(dir);
  if (basename(parent) === "node_modules") return true;
  return basename(parent).startsWith("@") && basename(dirname(parent)) === "node_modules";
}

function nearestPackageJson(startDir) {
  for (let dir = resolve(startDir); ; dir = dirname(dir)) {
    const candidate = join(dir, "package.json");
    if (!isInstalledPackageDir(dir) && existsSync(candidate) && statSync(candidate).isFile()) return candidate;
    if (dirname(dir) === dir) return null;
  }
}

// npm's array form, or the `{ packages: [...] }` object form yarn also reads.
function declaresWorkspaces(manifest) {
  const workspaces = manifest.workspaces;
  return Array.isArray(workspaces) || (isObject(workspaces) && Array.isArray(workspaces.packages));
}

// An empty or whitespace-only spec pins nothing, so it counts as absent rather
// than as a range.
function pinSpecsIn(manifest) {
  return PIN_KEYS.flatMap((key) => {
    const spec = manifest?.[key]?.[PIN_PACKAGE_NAME];
    return typeof spec === "string" && spec.trim() ? [{ key, spec: spec.trim() }] : [];
  });
}

// The project pin is the first exact spec on the walk up from the nearest
// manifest, devDependencies before dependencies in each; a range is kept only
// if nothing exact turns up. A manifest that names nothing is
// neutral and walked through: it cannot supply a pin, so stopping there would
// only hide one higher up. The walk ends after a workspace root, at the
// filesystem root, and at a manifest it cannot read, with a warning, since
// that one might have held the pin.
function resolveProjectPin(packageJsonPath, warnings) {
  let range = null;
  for (let path = packageJsonPath; path; path = nearestPackageJson(dirname(dirname(path)))) {
    const problem = {};
    const manifest = readPinJson(path, problem);
    if (!manifest) {
      warnings.push(path === packageJsonPath
        ? `Project pin unavailable: ${path} ${problem.reason}.`
        : `Project pin walk stopped at ${path}: it ${problem.reason}.`);
      break;
    }
    const specs = pinSpecsIn(manifest);
    const exact = specs.find(({ spec }) => exactPinVersion(spec));
    if (exact) return { projectSpec: exact.spec, projectManifest: path, projectKey: exact.key };
    if (!range && specs.length) range = { projectSpec: specs[0].spec, projectManifest: path, projectKey: specs[0].key };
    if (declaresWorkspaces(manifest) || dirname(dirname(path)) === dirname(path)) break;
  }
  return range || { projectSpec: null, projectManifest: packageJsonPath, projectKey: null };
}

// A malformed file is a missing source plus a warning, never a crash: the pin
// line is one report among several and must not take the status down with it.
// A leading BOM is valid to npm, so it is valid here.
function readPinJson(path, problem = {}) {
  let text;
  try {
    text = readFileSync(path, "utf8");
  } catch (error) {
    problem.reason = `could not be read (${error.code || error.message})`;
    return null;
  }
  let value;
  try {
    value = JSON.parse(text.replace(/^\uFEFF/, ""));
  } catch {
    problem.reason = "is not valid JSON";
    return null;
  }
  if (isObject(value)) return value;
  problem.reason = "is not a JSON object";
  return null;
}

/** The project and packet sources `tooling status` compares, read from disk. */
export function resolvePinSources(args, { cwd = process.cwd() } = {}) {
  const warnings = [];
  const explicitPacket = optionalString(args.packet);
  let packetPath = explicitPacket ? resolve(cwd, explicitPacket) : null;
  let packet = null;
  const packetProblem = {};
  if (packetPath) {
    if (!existsSync(packetPath)) throw refused(`Build Packet not found: ${packetPath}`);
    packet = readPinJson(packetPath, packetProblem);
  }
  // An explicit packet names its project: its target repo, whatever the cwd.
  const projectStart = packet ? targetRepoFor(packetPath, packet) : cwd;
  const packageJsonPath = nearestPackageJson(projectStart);
  let packetUnread = false;
  if (!packetPath) {
    // The contracted home of the packet is the project root beside package.json
    // (prepare-build's default --out), the same place readback discovers it.
    // A project holding several funnels has one packet each; reading any one
    // of them would be a guess, so none is read and the warning names them.
    const projectRoot = packageJsonPath ? dirname(packageJsonPath) : resolve(cwd);
    packetPath = join(projectRoot, DEFAULT_PACKET_FILENAME);
    try {
      packetPath = soleProjectPacket(projectRoot, { command: "tooling status" }) || packetPath;
    } catch (error) {
      if (error?.code !== "MULTIPLE_FUNNEL_PACKETS") throw error;
      packetUnread = true;
      warnings.push(`Packet pin not read: ${error.message}`);
    }
    if (!packetUnread && existsSync(packetPath)) packet = readPinJson(packetPath, packetProblem);
  }

  const { projectSpec, projectManifest, projectKey } = resolveProjectPin(packageJsonPath, warnings);

  let packetVersion = null;
  let packetVersionIgnored = null;
  if (packet && Object.hasOwn(packet, "campaigns_os_version")) {
    const recorded = packet.campaigns_os_version;
    if (typeof recorded === "string" && EXACT_VERSION_RE.test(recorded)) {
      packetVersion = recorded;
    } else {
      // Kept verbatim (a non-string as its JSON text) so the Pin: line can say
      // the field was there and ignored, not that it was absent.
      packetVersionIgnored = typeof recorded === "string" ? recorded : JSON.stringify(recorded);
      warnings.push(`Packet campaigns_os_version ignored: ${JSON.stringify(recorded)} in ${packetPath} is not an exact version.`);
    }
  } else if (!packetUnread && existsSync(packetPath) && !packet) {
    warnings.push(`Packet pin unavailable: ${packetPath} ${packetProblem.reason}.`);
  }
  return {
    packageJsonPath,
    projectSpec,
    projectManifest,
    projectKey,
    packetPath: packet ? packetPath : null,
    packetVersion,
    packetVersionIgnored,
    warnings,
  };
}

/**
 * Pure: the pin status from the two sources and the running version. The
 * message names where each version it quotes was read: the key and manifest of
 * the project pin, the packet file of the recorded version.
 */
export function evaluatePin({ projectSpec = null, projectManifest = null, projectKey = null, packetVersion = null, packetVersionIgnored = null, packetPath = null, running, force = false }) {
  const projectVersion = exactPinVersion(projectSpec);
  const range = projectSpec != null && !projectVersion ? projectSpec : null;
  const source = projectVersion ? "project" : packetVersion ? "packet" : null;
  const version = projectVersion || packetVersion || null;
  const manifest = projectManifest || "package.json";
  const projectFrom = `${projectKey || "devDependencies"} in ${manifest}`;
  const packetFrom = `campaigns_os_version in ${packetPath || "the Build Packet"}`;
  const noPacket = packetVersionIgnored != null
    ? `campaigns_os_version ${JSON.stringify(packetVersionIgnored)} in ${packetPath || "the Build Packet"} is not a bare x.y.z version and was ignored`
    : packetPath ? `no campaigns_os_version in ${packetPath}` : "no packet version";
  let status;
  let message;
  if (projectVersion && packetVersion && projectVersion !== packetVersion) {
    status = "conflicting_pin";
    message = `conflicting_pin — project pins ${projectVersion} (${projectFrom}), packet records ${packetVersion} (${packetFrom})`;
  } else if (!version) {
    status = "unpinned";
    const project = range != null
      ? `project range ${range || '""'} (${projectFrom}) is not an exact version`
      : projectManifest ? `no project pin in ${projectManifest}` : "no package.json found";
    message = `unpinned (${project}; ${noPacket})`;
  } else if (version !== running) {
    status = "stale_pin";
    message = `stale_pin — ${source === "project" ? `project pins ${version} (${projectFrom})` : `packet records ${version} (${packetFrom})`}, running ${running}`;
  } else {
    status = "match";
    message = `match (${version} — ${source === "project" ? projectFrom : packetFrom})`;
  }
  const forced = force && PIN_BLOCKING_STATUSES.has(status);
  return {
    source,
    version,
    running,
    status,
    range,
    packet_version: packetVersion,
    packet_version_ignored: packetVersionIgnored,
    project_version: projectVersion,
    project_manifest: projectManifest,
    project_key: projectKey,
    forced,
    message: forced ? `${message} (overridden by --force)` : message,
  };
}

// Each line names the manifest and key the pin (or range) was read from; with
// neither, the nearest manifest and devDependencies, where the ADR puts a pin.
function pinAction(pin, sources) {
  const manifest = pin.project_manifest || "the project's package.json";
  const key = pin.project_key || "devDependencies";
  const packet = sources.packetPath || "the Build Packet";
  if (pin.status === "conflicting_pin") {
    return `Align the project pin: set ${key}["${PIN_PACKAGE_NAME}"] in ${manifest} to ${pin.packet_version}, or re-run prepare-build with ${pin.project_version} so ${packet} records it. Pass --force to proceed anyway (recorded).`;
  }
  if (pin.source === "project") {
    return `Run the pinned executable (${LOCAL_INVOCATION_PREFIX} from the project), or move the pin: set ${key}["${PIN_PACKAGE_NAME}"] in ${manifest} to ${pin.running} and reinstall. Pass --force to proceed anyway (recorded).`;
  }
  const pinStep = pin.project_key
    ? `set ${key}["${PIN_PACKAGE_NAME}"] in ${manifest} to ${pin.running} (it holds the range ${JSON.stringify(pin.range)})`
    : `add "${PIN_PACKAGE_NAME}": "${pin.running}" to ${key} in ${manifest}`;
  return `Run the version ${packet} records (${pin.packet_version}), or pin the project: ${pinStep}; the next prepare-build re-stamps ${packet}. Pass --force to proceed anyway (recorded).`;
}

export function pinTextLines(result) {
  return result?.pin ? [`Pin: ${result.pin.message}`] : [];
}

function toolingCommand(args) {
  const action = args._[1] || "status";
  if (action !== "status") throw refused(`Unknown tooling command: ${action}`);
  if (args.target === true) throw refused("Missing value for --target");
  if (args.platform === true) throw refused("Missing value for --platform");
  if (args["skills-revision"] === true) {
    // The example is the bundle this CLI ships, read from skills.json, so the
    // refusal never teaches a revision that has since moved.
    const shipped = readJson(join(ROOT, "skills.json")).bundle_revision;
    throw refused(`Missing value for --skills-revision. Pass the bundle revision the skill you loaded states on its first body line (for example --skills-revision ${shipped}), or that skill's <skill-id>@<version>.`);
  }
  // Bare, like --dry-run: the shared parser would read `--force true` as a
  // value, and an override must never hinge on how a token happened to parse.
  if (Object.hasOwn(args, "force") && args.force !== true) {
    throw refused(`--force takes no value (got ${JSON.stringify(args.force)}); write \`--force\` on its own.`);
  }
  // The parser keeps `--no-force` as its own key, so without this it would
  // run as if unsaid and the operator would never learn it did nothing.
  if (Object.hasOwn(args, "no-force")) {
    throw refused("--no-force is not a flag of tooling status; --force is bare and off by default");
  }
  if (args.packet === true) throw refused("Missing value for --packet");
  const pinSources = resolvePinSources(args);

  const pkg = readJson(join(ROOT, "package.json"));
  // An explicit --target or --platform (`all` included) is checked as asked.
  // Without either, only the platform directories that already hold a
  // Campaigns OS skill are held to this bundle: the documented install is one
  // platform, and reading the other two as stale told that operator to install
  // everywhere and exit 2 on a correct setup.
  const explicitSkillScope = isNonEmptyString(args.target) || isNonEmptyString(args.platform);
  const allSkillStatus = installSkills(args.target, true, args.platform || "all");
  const skillScope = explicitSkillScope
    ? { status: allSkillStatus, scope: "requested", notInstalled: [] }
    : scopeSkillStatusToInstalledPlatforms(allSkillStatus);
  const skillStatus = skillScope.status;
  const skillActions = classifyToolingSkillActions(skillStatus.skills || []);
  const staleSkills = skillActions.actionable;
  const install = localInstallStatus(ROOT, pkg);
  // The git axis is a checkout-only question. A package install (npx cache,
  // a consumer's node_modules, a global install) has no upstream of its own,
  // and any git repository enclosing it belongs to someone else — reporting
  // that repository's branch as this package's freshness would be a lie.
  const git = install.mode === "checkout"
    ? localGitStatus(ROOT)
    : {
        status: "not_applicable",
        reason: `${install.mode_label}; freshness is the pinned commit, not a git upstream`,
        root: null,
        branch: null,
        head: install.pinned?.commit || null,
        upstream: null,
        ahead: null,
        behind: null,
        dirty: false,
        note: install.pinned?.commit
          ? "This package is pinned at the resolved commit; re-run with a newer pin to update."
          : "No pinned commit could be derived for this package location; compare the package version manually.",
      };
  const cli = localCliStatus(pkg, install);
  const packageStatus = {
    name: pkg.name || null,
    version: pkg.version || null,
    private: Boolean(pkg.private),
    registry: install.mode !== "checkout"
      ? {
          checked: false,
          status: "not_applicable_package_install",
          note: "Installed as a package pinned at a commit; there is no npm dist-tag to compare against. Re-run with a newer pin to update.",
        }
      : pkg.private
        ? {
            checked: false,
            status: "not_applicable_private_package",
            note: "This checkout is private; npm does not automatically provide latest tooling.",
          }
        : {
            checked: false,
            status: "not_checked",
            note: "Registry freshness is not checked by tooling status; compare package manager lockfiles in the consuming repo.",
          },
  };
  const ready = [install.summary];
  const actions = [];
  const warnings = [];

  for (const skill of skillActions.warnings) {
    const identity = toolingSkillIdentity(skill);
    if (skill?.action === "occupied_by_other") {
      warnings.push(`Skill slot ${identity} is occupied by another skill and was left in place. No Campaigns OS refresh is required for this slot.`);
    } else {
      warnings.push(`Skill ${identity} reported unrecognized sync action ${JSON.stringify(skill?.action ?? null)}. It does not block readiness; review the action before assigning remediation.`);
    }
  }

  if (install.mode === "checkout") {
    if (git.status === "ok" && git.behind > 0) {
      actions.push("Update this checkout before running a dogfood build: git pull --ff-only (or wt sync in a worktree).");
    } else if (git.status !== "ok") {
      warnings.push(`Git freshness unavailable: ${git.reason}.`);
    } else if (!git.upstream) {
      warnings.push("No git upstream is configured for this checkout; remote freshness is advisory only.");
    }
  } else if (!install.pinned?.commit) {
    warnings.push(`No pinned commit could be derived for this ${install.mode_label}; the package version is ${pkg.version || "unknown"}. Compare it against the commit you oriented on before relying on it.`);
  }

  if (skillScope.scope === "installed_platforms" && skillScope.notInstalled.length) {
    const checked = skillStatus.targets.map((target) => target.platform_label).join(", ");
    const skipped = skillScope.notInstalled.map((target) => target.platform_label);
    ready.push(`Skills checked for ${checked}; ${skipped.join(", ")} ${skipped.length === 1 ? "has" : "have"} no Campaigns OS skills installed and ${skipped.length === 1 ? "was" : "were"} not checked (pass --platform to check one).`);
  }

  if (skillScope.scope === "no_platform_installed") {
    // Nothing to refresh: the documented install is one platform, the
    // harness in use, so name the choice rather than installing everywhere.
    // The command ends its own sentence and is runnable as printed (Claude
    // Code, the documented install). The other platforms follow in a separate
    // sentence of prose: no `<a|b>` template or parenthesis a shell would read
    // as a redirect or a subshell if the command were copied with it.
    actions.push(`Install bundled skills for the harness you use: ${cli.invocation_prefix} install-skills --platform claude. Use --platform codex for Codex, or --platform agents for shared agent skills such as Cursor's. ${SKILLS_READ_NOW_FOLLOW_UP}`);
  } else if (staleSkills.length) {
    const stalePlatforms = SKILL_PLATFORMS.map((platform) => platform.id)
      .filter((id) => staleSkills.some((skill) => skill.platform === id));
    const invocations = args.target
      ? [["--target", args.target]]
      : skillScope.scope === "installed_platforms" && stalePlatforms.length < SKILL_PLATFORMS.length
        ? stalePlatforms.map((platform) => ["--platform", platform])
        : [["--platform", args.platform || "all"]];
    const commands = invocations.map((skillArgs) => `${cli.invocation_prefix} install-skills ${skillArgs.join(" ")}`);
    // A per-platform refresh names the harnesses it is for, so a session in
    // another harness does not read it as its own required step (#683).
    const forHarnesses = !args.target && skillScope.scope === "installed_platforms" && stalePlatforms.length < SKILL_PLATFORMS.length
      ? ` (for ${stalePlatforms.map((id) => SKILL_PLATFORMS.find((platform) => platform.id === id)?.label || id).join(" and ")}; not needed in a session that uses another harness)`
      : "";
    actions.push(`Refresh installed skills: ${commands.join(" and ")}${forHarnesses}. ${SKILLS_READ_NOW_FOLLOW_UP}`);
  }

  if (install.mode === "checkout" && cli.global_binary.status === "not_found") {
    warnings.push("No global campaigns-os binary was found; use `npm run campaigns-os -- ...` from this checkout or `node ./bin/campaigns-os.mjs ...`.");
  } else if (install.mode === "node_modules" && cli.global_binary.status !== "found") {
    // A consumer install runs through npm's bin resolution; no PATH ritual.
    warnings.push(cli.global_binary.status === "found_other_install"
      ? `The campaigns-os on PATH (${cli.global_binary.path}) is a different install from the one inspected here (${install.location}); run commands as \`${LOCAL_INVOCATION_PREFIX} <command>\` from the folder that pins this toolkit so this copy runs.`
      : `campaigns-os is not on PATH; run commands as \`${LOCAL_INVOCATION_PREFIX} <command>\` from the folder that pins this toolkit (npm resolves node_modules/.bin), or call node ${cli.local_bin} directly.`);
  } else if (install.mode !== "checkout" && install.mode !== "npx_cache" && cli.global_binary.status === "not_found") {
    warnings.push(`campaigns-os is not on PATH; call node ${cli.local_bin} directly.`);
  } else if (install.mode !== "checkout" && cli.global_binary.status === "found_other_install") {
    // An npx cache is ephemeral: never tell the operator to put its .bin on
    // PATH. The pinned npx form is what makes the inspected copy run.
    warnings.push(install.mode === "global"
      ? `The campaigns-os on PATH is a different install; use \`${cli.invocation_prefix} <command>\` to run the global copy inspected here.`
      : install.mode === "npx_cache"
      ? `The campaigns-os on PATH (${cli.global_binary.path}) is a different install from the one inspected here (${install.location}); bare commands would run that other copy. Use \`${cli.invocation_prefix} <command>\` so the pinned copy runs.`
      : cli.bin_dir
        ? `The campaigns-os on PATH (${cli.global_binary.path}) is a different install from the one inspected here (${cli.local_bin}); bare commands would run that other copy. Run export PATH="${cli.bin_dir}:$PATH" to put this install first.`
        : `The campaigns-os on PATH (${cli.global_binary.path}) is a different install from the one inspected here (${cli.local_bin}); call node ${cli.local_bin} directly.`);
  }

  if (git.status === "ok" && git.dirty) {
    warnings.push("This checkout has uncommitted changes; verify they are intentional before publishing or comparing freshness.");
  }

  // The manifest THIS CLI ships, read from its own package root — never from the
  // working directory, which may be a campaign repo with no skills.json at all.
  const skillsRevision = evaluateSkillsRevision(args["skills-revision"], readJsonIfExists(join(ROOT, "skills.json")) || {});
  if (skillsRevision.status === "mismatch") {
    actions.push(`Start a fresh session: the skills text you are reading is ${skillsRevision.requested}, and this CLI ships ${skillsRevision.on_disk || "an unknown bundle revision"}. Re-running this command cannot refresh skill text already in context.`);
  }

  // The CLI's own package.json is the running version: the executable this
  // command is, not whichever one the project would have resolved.
  const pin = evaluatePin({
    projectSpec: pinSources.projectSpec,
    projectManifest: pinSources.projectManifest,
    projectKey: pinSources.projectKey,
    packetVersion: pinSources.packetVersion,
    packetVersionIgnored: pinSources.packetVersionIgnored,
    packetPath: pinSources.packetPath,
    running: pkg.version,
    force: args.force === true,
  });
  warnings.push(...pinSources.warnings);
  const pinBlocks = PIN_BLOCKING_STATUSES.has(pin.status) && !pin.forced;
  if (PIN_BLOCKING_STATUSES.has(pin.status)) {
    (pin.forced ? warnings : actions).push(pin.forced
      ? `Pin ${pin.status} overridden by --force; this run proceeds on ${pin.running}.`
      : pinAction(pin, pinSources));
  }

  const gitBlocks = git.status === "ok" && Number.isFinite(git.behind) && git.behind > 0;
  const ok = !gitBlocks && staleSkills.length === 0 && skillsRevision.status !== "mismatch" && !pinBlocks;
  return {
    ok,
    status: ok ? "ready" : "attention_required",
    // A bare status string, so a consumer can branch on it without reaching into
    // an object; the detail sits beside it under skills_revision.
    revision_check: skillsRevision.status,
    skills_revision: skillsRevision,
    pin,
    install,
    package: packageStatus,
    git,
    cli,
    skills: {
      ok: staleSkills.length === 0,
      stale_count: staleSkills.length,
      // requested: --target/--platform named the scope. installed_platforms:
      // only platforms with Campaigns OS skills installed were checked, and
      // not_installed_platforms lists the rest. no_platform_installed: none
      // had any, so every platform is listed there and was checked.
      scope: skillScope.scope,
      not_installed_platforms: skillScope.notInstalled,
      status: skillStatus,
    },
    ready,
    actions,
    warnings,
  };
}

export async function toolingStatusCommand(args, options = {}) {
  const result = toolingCommand(args);
  const { gatewayLoginStatus } = await import("./admin-transport.mjs");
  result.gateway_login = await gatewayLoginStatus(options);
  const auth = result.gateway_login;
  if (!auth.accounts.length) result.warnings.push(auth.state === "unavailable"
    ? "Gateway credential storage is unavailable or busy. Check user credential directory permissions and keychain access; wait for another campaigns-os process to finish. See docs/gateway-login.md for interrupted-process recovery."
    : `Gateway login: ${auth.state}. Optional: ${result.cli.invocation_prefix} login --store <subdomain> only lets spec derive --from-store fill the Store Profile fields (campaign.store_*).`);
  if (!auth.accounts.length && auth.state !== "unavailable") result.warnings.push(`Package, offer and shipping refs never come from the gateway login: read them with the campaign's public Campaigns API key (docs/build-packet.md, "Reading package, offer and shipping refs").`);
  for (const account of auth.accounts) (account.state === "logged_in" ? result.ready : result.warnings).push(`Gateway login: ${account.state}; store ${account.store}; access remaining ${account.remaining_seconds}s; gateway ${auth.gateway}; reported version ${account.gateway_version || "unavailable"} (local credential metadata only).`);
  return result;
}

export function toolingDiagnose(args, { runTooling = toolingCommand, runDoctor = doctorCommand } = {}) {
  let tooling = null;
  let doctor = null;
  let inspectionFailed = false;
  // Inputs are used only by local producers, never echoed, and mutation flags
  // are not forwarded. Even an exception's message may contain a secret path.
  // An unnamed platform is not forwarded, so status checks only the platforms
  // that hold Campaigns OS skills, as it does when run directly.
  try {
    tooling = runTooling({ _: ["tooling", "status"], ...(args.platform ? { platform: args.platform } : {}), ...(typeof args.target === "string" ? { target: args.target } : {}) });
  } catch { /* unavailable, no raw producer exception in a support export */ }
  if (args.packet !== undefined) {
    try {
      doctor = runDoctor({ packet: args.packet, "no-write": true, ...(typeof args.context === "string" ? { context: args.context } : {}), ...(typeof args.report === "string" ? { report: args.report } : {}) });
    } catch { inspectionFailed = true; }
  }
  // `installed` only when status actually narrowed to installed platforms; an
  // unnamed platform that checked every one (nothing installed) stays `all`.
  const platform = args.platform || (tooling?.skills?.scope === "installed_platforms" ? "installed" : "all");
  return diagnosticExport({ tooling, doctor, platform, inspectionFailed });
}

function localCliStatus(pkg, install = { mode: "checkout", pinned: null }) {
  const resolved = resolveInvocation(ROOT, pkg, install);
  return {
    local_bin: resolved.local_bin,
    local_bin_exists: resolved.local_bin_exists,
    invocation: `${resolved.prefix} <command>`,
    invocation_prefix: resolved.prefix,
    bin_dir: resolved.bin_dir,
    global_binary: resolved.global_binary,
  };
}

function localGitStatus(root) {
  const inside = runCommand("git", ["-C", root, "rev-parse", "--is-inside-work-tree"]);
  if (!inside.ok) return { status: "unavailable", reason: "git rev-parse failed", error: inside.error };
  if (inside.stdout !== "true") return { status: "unavailable", reason: "not a git worktree" };

  const head = runCommand("git", ["-C", root, "rev-parse", "--short", "HEAD"]);
  if (!head.ok) return { status: "unavailable", reason: "git HEAD could not be resolved", error: head.error };

  const branch = runCommand("git", ["-C", root, "branch", "--show-current"]);
  const upstream = runCommand("git", ["-C", root, "rev-parse", "--abbrev-ref", "--symbolic-full-name", "@{upstream}"]);
  const dirty = runCommand("git", ["-C", root, "status", "--porcelain"]);
  if (!dirty.ok) return { status: "unavailable", reason: "git status failed", error: dirty.error };
  let ahead = null;
  let behind = null;
  const upstreamName = upstream.ok ? upstream.stdout : "";
  if (upstreamName) {
    const counts = runCommand("git", ["-C", root, "rev-list", "--left-right", "--count", `HEAD...${upstreamName}`]);
    if (!counts.ok) return { status: "unavailable", reason: "git ahead/behind comparison failed", error: counts.error };
    const [left, right] = counts.stdout.split(/\s+/).map((value) => Number.parseInt(value, 10));
    ahead = Number.isFinite(left) ? left : null;
    behind = Number.isFinite(right) ? right : null;
  }

  return {
    status: "ok",
    root,
    branch: branch.ok && branch.stdout ? branch.stdout : null,
    head: head.stdout || null,
    upstream: upstreamName || null,
    ahead,
    behind,
    dirty: dirty.stdout.length > 0,
    note: upstreamName
      ? "Freshness is compared to the locally fetched upstream ref; run git fetch first for a network-current answer."
      : "No upstream configured; compare this checkout manually before relying on it.",
  };
}

function runCommand(command, args) {
  try {
    return {
      ok: true,
      stdout: execFileSync(command, args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim(),
      error: null,
    };
  } catch (error) {
    return {
      ok: false,
      stdout: typeof error.stdout === "string" ? error.stdout.trim() : "",
      error: error.message || String(error),
    };
  }
}



// A retired record only ever removes OUR stale copy: the destination SKILL.md
// must carry the retired id as its frontmatter name AND a description starting
// with the recorded prefix. Anything else wearing the name (e.g. the published
// skill that the name was released to) is left untouched and reported.
function matchesRetiredSkill(skillText, record) {
  const lines = String(skillText).split(/\r?\n/);
  if (lines[0]?.trim() !== "---") return false;
  let name = null;
  let description = null;
  for (const line of lines.slice(1)) {
    if (line.trim() === "---") break;
    const nameMatch = /^name:\s*['"]?([^'"\s]+)/.exec(line);
    if (nameMatch) name = nameMatch[1];
    const descMatch = /^description:\s*['"]?(.*)$/.exec(line);
    if (descMatch) description = descMatch[1];
  }
  if (name !== record.id) return false;
  const prefix = record.detect_description_prefix;
  return typeof prefix === "string" && prefix.length > 0 && (description || "").startsWith(prefix);
}

function sweepRetiredSkills({ retired, target, targetDir, dryRun }) {
  const swept = [];
  for (const record of retired) {
    if (!record || typeof record.id !== "string" || !record.id) continue;
    const destinationDir = join(targetDir, record.id);
    const destination = join(destinationDir, "SKILL.md");
    if (!existsSync(destination)) continue;
    const ours = matchesRetiredSkill(readFileSync(destination, "utf8"), record);
    if (ours) {
      if (!dryRun) rmSync(destinationDir, { recursive: true, force: true });
      swept.push({
        name: record.id,
        action: "retired",
        platform: target.platform,
        platform_label: target.platform_label,
        destination,
        replaced_by: record.replaced_by || null,
        note: dryRun
          ? `Stale retired skill would be removed (renamed to ${record.replaced_by || "a new id"}).`
          : `Stale retired skill removed (renamed to ${record.replaced_by || "a new id"}).`,
      });
    } else {
      swept.push({
        name: record.id,
        action: "occupied_by_other",
        platform: target.platform,
        platform_label: target.platform_label,
        destination,
        replaced_by: record.replaced_by || null,
        note: "Slot holds a different skill (not this repo's retired copy) — left in place.",
      });
    }
  }
  return swept;
}

function installSkillsToTarget({ sourceDir, target, dryRun, retired = [] }) {
  const targetDir = target.target_directory;
  const entries = readdirSync(sourceDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .sort((a, b) => a.name.localeCompare(b.name));
  const skills = [];

  if (!dryRun) mkdirSync(targetDir, { recursive: true });

  skills.push(...sweepRetiredSkills({ retired, target, targetDir, dryRun }));

  for (const entry of entries) {
    const name = entry.name;
    const sourceSkillDir = join(sourceDir, name);
    const source = join(sourceSkillDir, "SKILL.md");
    if (!existsSync(source)) continue;

    const destinationDir = join(targetDir, name);
    const destination = join(destinationDir, "SKILL.md");
    const sourceDescriptor = describeSkillDirectory(sourceSkillDir);
    const hasDestination = existsSync(destination);
    const destinationDescriptor = hasDestination ? describeSkillDirectory(destinationDir) : null;
    const action = !hasDestination
      ? "created"
      : destinationDescriptor?.hash === sourceDescriptor.hash
        ? "unchanged"
        : "updated";

    if (!dryRun && action !== "unchanged") {
      rmSync(destinationDir, { recursive: true, force: true });
      cpSync(sourceSkillDir, destinationDir, { recursive: true, force: true });
    }

    skills.push({
      name,
      action,
      platform: target.platform,
      platform_label: target.platform_label,
      source,
      destination,
      from: destinationDescriptor,
      to: sourceDescriptor,
    });
  }

  // The SKILL.md files this run wrote; an unchanged one is what was already
  // there for the session to load.
  const readNow = dryRun
    ? []
    : skills.filter((skill) => skill.action === "created" || skill.action === "updated").map((skill) => skill.destination);
  return {
    ok: true,
    status: dryRun ? "dry_run" : "installed",
    platform: target.platform,
    platform_label: target.platform_label,
    source_directory: sourceDir,
    target_directory: targetDir,
    skills,
    read_now: readNow,
    note: dryRun
      ? "Dry run only; no skill files were written."
      : skillsReadNowNote(readNow, `${target.platform_label} sessions`),
  };
}

function listFilesRecursive(dir) {
  const files = [];
  const root = resolve(dir);
  if (!existsSync(root)) return files;

  function walk(current) {
    for (const entry of readdirSync(current, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const fullPath = join(current, entry.name);
      if (entry.isDirectory()) {
        walk(fullPath);
      } else if (entry.isFile()) {
        files.push(relative(root, fullPath));
      }
    }
  }

  walk(root);
  return files;
}

function describeSkillDirectory(dir) {
  const skillPath = join(dir, "SKILL.md");
  const skillContent = existsSync(skillPath) ? readFileSync(skillPath, "utf8") : "";
  const version = extractFrontmatterValue(skillContent, "version");
  const hash = createHash("sha256");
  const relativeFiles = listFilesRecursive(dir);
  for (const file of relativeFiles) {
    const fullPath = join(dir, file);
    hash.update(file);
    hash.update("\0");
    hash.update(existsSync(fullPath) ? readFileSync(fullPath) : "__MISSING__");
    hash.update("\0");
  }
  const digest = hash.digest("hex").slice(0, 12);
  return {
    version,
    hash: digest,
    label: version ? `v${version}` : `sha256:${digest}`,
  };
}

function writeResult(result, args, failureCode, { headerLines = [] } = {}) {
  if (args.json) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    printResult(result, { headerLines });
  }
  if (failureCode) process.exitCode = failureCode;
}

const POLISH_CAPTURE_TEXT_FINDING_LIMIT = 100;
const POLISH_CAPTURE_TEXT_SOURCE_LIMIT = 16;
const POLISH_CAPTURE_TEXT_INCOMPLETE_LIMIT = 64;
const POLISH_CAPTURE_TEXT_PROBLEM_LIMIT = 16;
const POLISH_CAPTURE_TEXT_RAW_PROBLEM_LIMIT = 64;
const POLISH_CAPTURE_TEXT_RESOURCE_TYPE_LIMIT = 32;
const POLISH_CAPTURE_TEXT_ACTION_LIMIT = 8;
const SAFE_POLISH_CAPTURE_PROBLEM_CODES = new Set(POLISH_CAPTURE_PROBLEM_CODES);
// The field is documented as drawn from the beacon allowlist, so the renderer prints nothing outside it.
const SAFE_POLISH_RESOURCE_TYPES = new Set(POLISH_BEACON_RESOURCE_TYPES);
const SAFE_POLISH_CHECKPOINT_REASONS = new Map([
  ["polish.hidden_eager_media.capture_malformed", "Package-owned page-load evidence or its governing authority is missing, malformed, or inconsistent."],
  ["polish.hidden_eager_media.capture_stale", "Package-owned page-load evidence is stale for the current build, campaign, routes, or viewports."],
  ["polish.hidden_eager_media.capture_incomplete", "Package-owned page-load capture is incomplete; repair the listed capture problems and recapture."],
  ["polish.hidden_eager_media", "Hidden eager media exceeds 1,048,576 bytes; repair and recapture, or record an exact waiver."],
  ["polish.hidden_eager_media.waived", "Hidden eager-media findings are covered by an exact named-human waiver."],
  ["polish.hidden_eager_media.pass", "Package-owned page-load evidence has no blocking hidden eager media."],
  ["polish.hidden_eager_media.not_applicable", "Package-owned page-load evidence is not applicable before completed assembly."],
  ["polish.hidden_eager_media.template_stock", "Package-owned page-load evidence is not applicable because every mapped page is template stock."],
]);
const SAFE_POLISH_CHECKPOINT_ACTIONS = new Map([
  ["polish.hidden_eager_media.capture", "campaigns-os polish capture --packet <packet> --base-url <url>"],
  ["polish.hidden_eager_media.install_browser", "campaigns-os qa install-browser"],
  ["polish.hidden_eager_media.waive", "campaigns-os checkpoint waive --packet <packet> --gate polish.hidden_eager_media --reason \"<why>\" --waived-by \"<named human>\" --review-condition \"<trigger>\""],
  ["polish.hidden_eager_media.repair", "Repair the reported media, then recapture."],
  ["polish.hidden_eager_media.repair_authority", "Repair packet/report authority and the mapped route plan, then recapture."],
  ["polish.hidden_eager_media.local_proof_rebuild", HIDDEN_EAGER_MEDIA_ACTIONS.local_proof_rebuild.description],
]);

function safePolishFindingRoute(value) {
  if (typeof value !== "string" || !value.startsWith("/") || value.startsWith("//")) {
    return "[route unavailable]";
  }
  try {
    const route = new URL(value, "https://polish-capture.invalid").pathname;
    return route.length <= 2_048 && !/[\u0000-\u001f\u007f]/.test(route)
      ? route
      : "[route unavailable]";
  } catch {
    return "[route unavailable]";
  }
}

function safePolishFindingSource(value) {
  if (typeof value !== "string") return "[source unavailable]";
  const redacted = redactCaptureUrl(value);
  return typeof redacted === "string" && redacted.length <= 4_096
    ? redacted
    : "[source unavailable]";
}

// Origin parsing lives in captureOrigin; the length bound is this renderer's
// own line policy, like the route and source bounds above.
function safePolishFailedOrigin(value) {
  return typeof value === "string" && value.length <= 2_048 && captureOrigin(value) === value ? value : null;
}

function safePolishByteCount(value) {
  return Number.isSafeInteger(value) && value >= 0 ? String(value) : "unavailable";
}

export function formatPolishCaptureText(result) {
  if (result?.result === "excluded" && result?.reason_code === "template_stock") {
    const readability = result.capture?.readability_measured === false ? " Readability was not measured." : "";
    return `Polish is not applicable: ${TEMPLATE_STOCK_POLISH_REASON}${readability} Run ${cmd("next")} --packet ${shellToken(result.packet_path || "<packet>")}.`;
  }
  const status = ["ready", "ready_with_waivers", "captured_with_warnings", "blocked"].includes(result?.status)
    ? result.status
    : "unknown";
  const measurementStatus = ["complete", "incomplete"].includes(result?.measurement?.status)
    ? result.measurement.status
    : "unknown";
  const checkpointFindings = Array.isArray(result?.checkpoint?.findings) ? result.checkpoint.findings : [];
  const observedFindings = Array.isArray(result?.observed_findings) ? result.observed_findings : [];
  const findingSource = checkpointFindings.length ? checkpointFindings : observedFindings;
  const findings = findingSource.slice(0, POLISH_CAPTURE_TEXT_FINDING_LIMIT);
  const lines = [
    `Status: ${status.toUpperCase()}`,
    `Measurement: ${measurementStatus.toUpperCase()}`,
  ];
  // Outcomes that did not stop the capture, printed with their own message
  // (the held page-load plan message on a campaign with no mapped pages).
  for (const warning of Array.isArray(result?.warnings) ? result.warnings : []) {
    if (warning?.code === "no_capturable_routes" && typeof warning.message === "string") lines.push(`Warning: ${warning.message}`);
  }
  const incomplete = Array.isArray(result?.measurement?.incomplete)
    ? result.measurement.incomplete
    : [];
  const incompleteCells = incomplete.slice(0, POLISH_CAPTURE_TEXT_INCOMPLETE_LIMIT);
  if (incompleteCells.length) {
    lines.push("Capture problems:");
    for (const cell of incompleteCells) {
      const viewport = cell?.viewport === "desktop" || cell?.viewport === "mobile"
        ? cell.viewport
        : "unknown";
      const problemCodes = [...new Set((Array.isArray(cell?.problem_codes)
        ? cell.problem_codes.slice(0, POLISH_CAPTURE_TEXT_RAW_PROBLEM_LIMIT)
        : []).filter((code) => SAFE_POLISH_CAPTURE_PROBLEM_CODES.has(code)))]
        .sort()
        .slice(0, POLISH_CAPTURE_TEXT_PROBLEM_LIMIT);
      lines.push(`- Route: ${safePolishFindingRoute(cell?.route)}`);
      lines.push(`  Viewport: ${viewport}`);
      lines.push(`  Problem codes: ${problemCodes.length ? problemCodes.join(", ") : "unavailable"}`);
    }
    if (incomplete.length > incompleteCells.length) {
      lines.push(`Additional incomplete capture cells omitted: ${incomplete.length - incompleteCells.length}`);
    }
  }
  // Warning-class capture problems: recorded evidence that did not make the
  // cell incomplete (a failed cross-origin beacon, typically merchant tag
  // configuration). Shown so the operator can see it without opening the
  // assembly report; it is not a required action.
  const warnings = Array.isArray(result?.measurement?.warnings)
    ? result.measurement.warnings
    : [];
  const warningCells = warnings.slice(0, POLISH_CAPTURE_TEXT_INCOMPLETE_LIMIT);
  if (warningCells.length) {
    lines.push("Capture warnings (not blocking):");
    for (const cell of warningCells) {
      const viewport = cell?.viewport === "desktop" || cell?.viewport === "mobile"
        ? cell.viewport
        : "unknown";
      const problemCodes = [...new Set((Array.isArray(cell?.problem_codes)
        ? cell.problem_codes.slice(0, POLISH_CAPTURE_TEXT_RAW_PROBLEM_LIMIT)
        : []).filter((code) => SAFE_POLISH_CAPTURE_PROBLEM_CODES.has(code)))]
        .sort()
        .slice(0, POLISH_CAPTURE_TEXT_PROBLEM_LIMIT);
      const origins = [...new Set((Array.isArray(cell?.failed_origins)
        ? cell.failed_origins.slice(0, POLISH_CAPTURE_TEXT_SOURCE_LIMIT)
        : []).map(safePolishFailedOrigin).filter(Boolean))];
      // Which resource roles the warning class forgave. Printed beside the
      // codes so the demotion is readable here, not only in the JSON.
      const resourceTypes = [...new Set((Array.isArray(cell?.resource_types)
        ? cell.resource_types.slice(0, POLISH_CAPTURE_TEXT_RESOURCE_TYPE_LIMIT)
        : []).filter((value) => SAFE_POLISH_RESOURCE_TYPES.has(value)))].sort();
      lines.push(`- Route: ${safePolishFindingRoute(cell?.route)}`);
      lines.push(`  Viewport: ${viewport}`);
      lines.push(`  Problem codes: ${problemCodes.length ? problemCodes.join(", ") : "unavailable"}`);
      lines.push(`  Resource types: ${resourceTypes.length ? resourceTypes.join(", ") : "unavailable"}`);
      const originTotal = Number.isSafeInteger(cell?.failed_origin_count) && cell.failed_origin_count >= 0
        ? cell.failed_origin_count
        : null;
      const originCount = originTotal !== null && originTotal !== origins.length
        ? ` (${origins.length} shown of ${originTotal})`
        : "";
      lines.push(`  Failed origins: ${origins.length ? origins.join(", ") : "unavailable"}${originCount}`);
    }
    if (warnings.length > warningCells.length) {
      lines.push(`Additional capture warning cells omitted: ${warnings.length - warningCells.length}`);
    }
  }
  const safeCheckpointReason = SAFE_POLISH_CHECKPOINT_REASONS.get(result?.checkpoint?.code);
  if (safeCheckpointReason) lines.push(`Checkpoint: ${safeCheckpointReason}`);
  const safeActions = [...new Set((Array.isArray(result?.checkpoint?.required_actions)
    ? result.checkpoint.required_actions.slice(0, POLISH_CAPTURE_TEXT_ACTION_LIMIT)
    : []).map((action) => asInvocation(SAFE_POLISH_CHECKPOINT_ACTIONS.get(action?.id))).filter(Boolean))];
  for (const action of safeActions) {
    lines.push(`Required action: ${action}`);
  }
  if (!findings.length) return lines.join("\n");

  lines.push(checkpointFindings.length
    ? "Hidden eager-media findings:"
    : "Observed hidden eager-media findings (measurement incomplete):");
  for (const finding of findings) {
    const viewport = finding?.viewport === "desktop" || finding?.viewport === "mobile"
      ? finding.viewport
      : "unknown";
    const tag = finding?.tag_name === "video" || finding?.tag_name === "audio"
      ? finding.tag_name
      : "media";
    const elementIndex = Number.isSafeInteger(finding?.element_index) && finding.element_index >= 0
      ? String(finding.element_index)
      : "unknown";
    const sources = Array.isArray(finding?.sources)
      ? finding.sources.slice(0, POLISH_CAPTURE_TEXT_SOURCE_LIMIT).map(safePolishFindingSource)
      : [];
    lines.push(`- Route: ${safePolishFindingRoute(finding?.route)}`);
    lines.push(`  Viewport: ${viewport}`);
    lines.push(`  Media: ${tag} element ${elementIndex}`);
    lines.push(`  Source: ${sources.length ? sources.join(", ") : "[source unavailable]"}`);
    if (Array.isArray(finding?.sources) && finding.sources.length > sources.length) {
      lines.push(`  Additional sources omitted: ${finding.sources.length - sources.length}`);
    }
    lines.push(`  Transferred bytes: ${safePolishByteCount(finding?.transferred_bytes)}`);
    lines.push(`  Threshold bytes: ${safePolishByteCount(finding?.threshold_bytes)}`);
  }
  if (findingSource.length > findings.length) {
    lines.push(`Additional findings omitted: ${findingSource.length - findings.length}`);
  }
  return lines.join("\n");
}

function writePolishCaptureResult(result, args, failureCode) {
  if (args.json) console.log(JSON.stringify(result, null, 2));
  else console.log(formatPolishCaptureText(result));
  if (failureCode) process.exitCode = failureCode;
}

function writeStandardizationReportResult(result, args) {
  if (args.json) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    console.log(formatStandardizationReportMarkdown(result));
  }
  if (!result.ok) process.exitCode = 2;
}

// --- Workflow Findings Sidecar -------------------------------------------
//
// Local Finding Capture for the Learning Trail. Capture is local-first and
// public-package owned; it never requires Linear access or NEXT internal
// context, and it never phones home. See docs/workflow-findings-sidecar.md.

async function findingsCommand(args, ambient = null) {
  const sub = args._[1] || "";
  if (sub === "add") return findingsAdd(args, ambient);
  if (sub === "harvest") return findingsHarvest(args, ambient);
  if (sub === "list") return findingsList(args, ambient);
  if (sub === "export") return findingsExport(args, ambient);
  throw refused(`Unknown findings subcommand "${sub}". Use: add | harvest | list | export.`);
}

function resolveFindingsJournalPath(args, ambient = null) {
  return resolveJournalPath(args, ambient?.dir || process.cwd());
}

async function promptForFinding(current) {
  const { createInterface } = await import("node:readline/promises");
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    const stage = current.stage || (await timeOperatorWait(() => rl.question(`Stage (${FINDING_STAGES.join("/")}): `))).trim();
    const kind = current.kind || (await timeOperatorWait(() => rl.question(`Kind (${FINDING_KINDS.join("/")}): `))).trim();
    const summary = current.summary || (await timeOperatorWait(() => rl.question("Summary: "))).trim();
    const details = current.details || (await timeOperatorWait(() => rl.question("Details (optional): "))).trim() || null;
    return { stage, kind, summary, details };
  } finally {
    rl.close();
  }
}

async function findingsAdd(args, ambient = null) {
  // Flags-first so agents and scripts can record findings without prompts.
  // When required flags are missing AND stdin is a TTY, fall back to a tiny
  // interactive prompt for only stage/kind/summary/details. When required
  // flags are missing and the command is non-interactive, fail clearly.
  let stage = optionalString(args.stage);
  let kind = optionalString(args.kind);
  let summary = optionalString(args.summary === true ? null : args.summary);
  let details = optionalString(args.details === true ? null : args.details);

  const missing = [];
  if (!stage) missing.push("--stage");
  if (!kind) missing.push("--kind");
  if (!summary) missing.push("--summary");

  if (missing.length) {
    if (process.stdin.isTTY) {
      const answers = await promptForFinding({ stage, kind, summary, details });
      stage = answers.stage;
      kind = answers.kind;
      summary = answers.summary;
      details = answers.details;
    } else {
      throw refused(
        `findings add is missing required flags: ${missing.join(", ")}. `
          + `Provide them as flags (flags-first for agents/CI), e.g. `
          + `--stage ${FINDING_STAGES[0]} --kind ${FINDING_KINDS[0]} --summary "..."`,
      );
    }
  }

  const commandExitStatus = optionalString(args["command-exit-status"]);
  const finding = buildFinding({
    stage,
    kind,
    summary,
    details,
    expected: optionalString(args.expected),
    actual: optionalString(args.actual),
    severity: optionalString(args.severity),
    command: optionalString(args.command),
    command_exit_status: commandExitStatus != null ? Number.parseInt(commandExitStatus, 10) : undefined,
    source_type: optionalString(args["source-type"]),
    template_family: optionalString(args["template-family"]),
    map_id: optionalString(args["map-id"]),
    campaign_slug: optionalString(args["campaign-slug"]),
    target_repo: optionalString(args["target-repo"]),
    packet_path: optionalString(args.packet),
    assembly_report_path: optionalString(args["report"]),
    qa_run_id: optionalString(args["qa-run-id"]),
    run_id: optionalString(args["run-id"]) || optionalString(ambient?.session?.run_id),
    author_type: optionalString(args["author-type"]),
    evidence_quality: optionalString(args["evidence-quality"]),
    suggested_owner: optionalString(args["suggested-owner"]),
    safe_to_share: args["safe-to-share"],
    artifact_paths: optionalString(args["artifact-paths"]),
  });

  const journalPath = resolveFindingsJournalPath(args, ambient);
  appendFinding(journalPath, finding);

  if (args.json) {
    console.log(JSON.stringify({ ok: true, journal: journalPath, finding }, null, 2));
    return;
  }
  console.log("Workflow finding recorded.");
  console.log(`Journal: ${journalPath}`);
  console.log(`Finding: [${finding.stage}/${finding.kind}] ${finding.summary}`);
  console.log(`ID: ${finding.id}`);
}

function findingsList(args, ambient = null) {
  const journalPath = resolveFindingsJournalPath(args, ambient);
  const { findings, malformed } = readJournal(journalPath);
  if (args.json) {
    console.log(JSON.stringify({ ok: true, journal: journalPath, count: findings.length, findings, malformed }, null, 2));
    return;
  }
  console.log(`Workflow findings: ${findings.length}`);
  console.log(`Journal: ${journalPath}`);
  for (const finding of findings) {
    console.log(`- [${finding.stage || "?"}/${finding.kind || "?"}] ${finding.summary || "(no summary)"} (${finding.id || "no-id"})`);
  }
  if (malformed.length) {
    console.log(`Skipped ${malformed.length} malformed line(s): ${malformed.map((entry) => entry.line).join(", ")}`);
  }
}

function findingsHarvest(args, ambient = null) {
  const packetPath = resolve(requireArg(args, "packet"));
  const { packet, targetRepo, contextPath, reportPath } = resolveCampaignWorkspace(packetPath, {
    contextPath: args.context ? resolve(args.context) : undefined,
    reportPath: args.report ? resolve(args.report) : undefined,
    followContextPointer: false,
  });
  const contextExists = existsSync(contextPath);
  const reportExists = existsSync(reportPath);
  const report = reportExists ? readJson(reportPath) : null;
  const doctor = doctorPacket(packetPath, {
    contextPath: contextExists ? contextPath : null,
    reportPath: reportExists ? reportPath : null,
  });
  const artifactPaths = [
    relFromDir(dirname(packetPath), packetPath),
    contextExists ? relFromDir(dirname(packetPath), contextPath) : null,
    reportExists ? relFromDir(dirname(packetPath), reportPath) : null,
  ].filter(Boolean);

  const proposals = proposeWorkflowFindingsFromArtifacts({
    doctor,
    report,
    packet,
    packetPath,
    reportPath: reportExists ? reportPath : null,
    artifactPaths,
    runId: optionalString(args["run-id"]) || optionalString(ambient?.session?.run_id),
  });

  let written = [];
  const journalPath = resolveFindingsJournalPath(args, ambient);
  if (args.write === true) {
    written = proposals.map((finding) => appendFinding(journalPath, finding));
  }

  if (args.json) {
    console.log(JSON.stringify({ ok: true, action: "findings-harvest", journal: journalPath, write: args.write === true, count: proposals.length, proposals, written }, null, 2));
    return;
  }

  console.log(`Workflow findings proposed: ${proposals.length}`);
  console.log(`Journal: ${journalPath}`);
  for (const finding of proposals) {
    console.log(`- [${finding.stage}/${finding.kind}] ${finding.summary}`);
  }
  if (args.write === true) console.log(`Recorded ${written.length} finding(s).`);
  else console.log("Dry run only. Pass --write to append these proposals to the local journal.");
}

function proposeWorkflowFindingsFromArtifacts({ doctor, report, packet, packetPath, reportPath, artifactPaths, runId = null }) {
  const findings = [];
  const base = {
    artifact_paths: artifactPaths.join(","),
    packet_path: relFromDir(dirname(packetPath), packetPath),
    assembly_report_path: reportPath ? relFromDir(dirname(packetPath), reportPath) : null,
    map_id: packet.spec?.map_id,
    campaign_slug: packet.campaign?.public_route_slug,
    target_repo: packet.assembly?.target_repo,
    template_family: packet.assembly?.template_family,
    // Stamp the canonical run_id so the Run Record's findings snapshot is exact
    // (selected by ID) rather than inferred from timestamps. Optional —
    // harvesting without a run_id stays backward-compatible.
    run_id: optionalString(runId),
    author_type: "system",
    evidence_quality: "system_observed",
    safe_to_share: false,
  };

  for (const issue of doctor.errors || []) {
    findings.push(buildFinding({
      ...base,
      stage: stageFromIssueCode(issue.code),
      kind: "blocker",
      summary: `[${issue.code}] ${issue.message}`,
      details: "Proposed by campaigns-os findings harvest from doctor errors.",
      severity: "high",
    }));
  }

  for (const issue of doctor.warnings || []) {
    if (!harvestableWarning(issue.code)) continue;
    findings.push(buildFinding({
      ...base,
      stage: stageFromIssueCode(issue.code),
      kind: kindFromIssueCode(issue.code),
      summary: `[${issue.code}] ${issue.message}`,
      details: "Proposed by campaigns-os findings harvest from doctor warnings.",
      severity: "medium",
    }));
  }

  for (const [stage, record] of Object.entries(report?.stages || {})) {
    for (const blocker of Array.isArray(record.blockers) ? record.blockers : []) {
      findings.push(buildFinding({
        ...base,
        stage: normalizeFindingStage(stage),
        kind: "blocker",
        summary: `[${blocker.code || `stage.${stage}.blocker`}] ${blocker.message || `${stage} is blocked`}`,
        details: "Proposed by campaigns-os findings harvest from assembly report blockers.",
        severity: "high",
      }));
    }
  }

  return dedupeFindings(findings);
}

function harvestableWarning(code) {
  return /^(adapter\.|source_html\.|context\.prompts_required|deploy\.preview_url|campaign\.allowed_domains_confirmed|scope\.|template_contract\.|frontmatter\.|qa\.proof_policy)/.test(String(code || ""));
}

function stageFromIssueCode(code) {
  const normalized = String(code || "");
  if (normalized.startsWith("adapter.") || normalized.startsWith("source_html.") || normalized.startsWith("template_contract.") || normalized.startsWith("frontmatter.")) return "build";
  if (normalized.startsWith("deploy.")) return "deploy";
  if (normalized.startsWith("qa.")) return "qa";
  if (normalized.startsWith("scope.")) return "doctor";
  return "doctor";
}

function kindFromIssueCode(code) {
  const normalized = String(code || "");
  if (normalized.includes("missing") || normalized.includes("prompts_required")) return "missing_prompt";
  if (normalized.startsWith("adapter.") || normalized.startsWith("source_html.") || normalized.startsWith("template_contract.")) return "friction";
  return "automation_gap";
}

function normalizeFindingStage(stage) {
  if (stage === "prepare_build") return "start";
  if (stage === "assembly") return "build";
  if (FINDING_STAGES.includes(stage)) return stage;
  return "overall";
}

function dedupeFindings(findings) {
  const seen = new Set();
  const result = [];
  for (const finding of findings) {
    const key = `${finding.stage}:${finding.kind}:${finding.summary}`;
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(finding);
  }
  return result;
}

function findingsExport(args, ambient = null) {
  const journalPath = resolveFindingsJournalPath(args, ambient);
  const { findings } = readJournal(journalPath);
  // Structured JSON is explicit; Markdown summary is the default so a run
  // summary pastes straight into an issue tracker, PR, or chat.
  if (args.json) {
    console.log(JSON.stringify(exportFindingsJson(findings), null, 2));
    return;
  }
  process.stdout.write(exportSummaryMarkdown(findings));
}

// Ambient run session (Tier 3): `run start | end | status`. A session shares
// one run_id + one lifecycle journal across every command in the project
// without per-command flags — the experience for "talk to your agent and
// build". See src/run-session.mjs. Each subcommand returns { result, exitCode }
// and dispatch prints, so the result is the test surface rather than stdout.
export async function runSessionCommand(args, ambient = null, sessionHolder = null) {
  const sub = args._[1] || "status";
  if (sub === "start") return runSessionStart(args);
  if (sub === "status") return runSessionStatus(args, ambient);
  if (sub === "end") return runSessionEnd(args, ambient, sessionHolder);
  throw refused(`Unknown run subcommand "${sub}". Use: start | end | status.`);
}

function writeRunSessionResult(result, args, exitCode) {
  if (args.json) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    for (const line of runSessionTextLines(result)) console.log(line);
  }
  if (exitCode) process.exitCode = exitCode;
}

// The human rendering of each run subcommand's result. `run end` prints
// run-record's own summary from inside run-record (it is not silenced in text
// mode) and adds one closing line here.
function runSessionTextLines(result) {
  if (result.action === "run-start") {
    const { session } = result;
    // With a packet the session may live away from cwd (its target repo), so
    // the advertised close names the packet: it works from anywhere, including
    // the directory the operator started from. The project named is the
    // session's root: session_path is <root>/.campaign-runtime/run-session.json
    // (RUN_SESSION_REL_PATH), two levels up, not the storage directory.
    const projectDir = dirname(dirname(result.session_path));
    return [
      "Run session started.",
      `Run ID: ${session.run_id}`,
      `Lifecycle journal: ${session.lifecycle_journal}`,
      session.packet
        ? `Every campaigns-os command in ${projectDir} — or run from anywhere with --packet ${session.packet} — now auto-logs to this run; no per-command flags.`
        : "Every campaigns-os command in this project now auto-logs to this run — no per-command flags.",
      `Finish with: ${cmd("run")} end --packet ${session.packet || "<campaign-runtime.build.json>"}`,
    ];
  }
  if (result.action === "run-status") {
    if (!result.active) {
      const lines = [`No active run session. Start one with: ${cmd("run")} start`];
      const stale = result.stale_session;
      if (stale) {
        lines.push(`A stale run session file is present (${stale.run_id}, idle since ${stale.idle_since}). It will be closed out — Run Record assembled and remitted under consent — by the next \`run start\`, \`run end\`, \`start\`, or \`prepare-build\` here.`);
      }
      return lines;
    }
    const { session, progress } = result;
    const lines = [
      `Active run session: ${session.run_id}`,
      `Lifecycle journal: ${session.lifecycle_journal}`,
      `Started: ${session.started_at}`,
    ];
    if (session.packet) lines.push(`Packet: ${session.packet}`);
    lines.push(`QA attempts: ${Array.isArray(session.qa_attempts) ? session.qa_attempts.length : 0}`);
    if (progress) {
      if (progress.incomplete_stages.length) {
        lines.push(`Incomplete stages: ${progress.incomplete_stages.map((stage) => `${stage.stage} (${stage.status || "pending"})`).join(", ")}`);
      } else {
        lines.push("All assembly-report stages are terminal.");
      }
      if (progress.deviations > 0) lines.push(`Agent deviations recorded: ${progress.deviations} (see ${DEVIATION_JOURNAL_REL_PATH})`);
      lines.push(`Next command: ${progress.next_command}`);
    } else {
      lines.push(`Next command: ${cmd("next")} --packet <campaign-runtime.build.json> --json (no packet recorded on this session)`);
    }
    return lines;
  }
  if (result.action === "run-end") {
    return result.stale_closeout.map((entry) => `Stale run session ${entry.run_id} closed out${entry.record_path ? ` (Run Record ${entry.record_path}, remit ${entry.remit_state || "skipped"})` : ` without a Run Record (${entry.error})`}.`);
  }
  // run end over an active session returns run-record's summary, whose text
  // run-record already printed; only the closing line is added.
  if (result.action === "run-record") return [`Run session ${result.record.run_id} ended; session cleared.`];
  throw new Error(`Unknown run result action "${result.action}".`);
}

// The build packet a `run start` / `run end` names, canonicalised the way
// ambientRunSession canonicalises it (realpath when it exists), so a packet
// reached through a symlink is the same packet discovery and the Run Record
// see. Null without --packet.
function runSessionPacketPath(args) {
  const packetArg = optionalString(args.packet);
  return packetArg ? canonicalPath(packetArg) : null;
}

// The project a `run start` / `run end` acts on. With --packet it is the
// packet's target repo (targetRepoFor: `assembly.target_repo` resolved from the
// packet's directory, else that directory) — where the build happens and where
// the auto-opener behind start/prepare-build roots its session — so a session
// opened from the toolkit or any other directory lands with the build and is
// found again by packet from anywhere. A packet that is not written yet roots
// on its own directory (the command prints the `does not exist yet` warning);
// a packet that exists but cannot be parsed is refused with the parse error,
// never rooted on a guess — a session opened on the packet's directory when
// the packet declares a different target would be invisible to every later
// command run by packet. Without --packet it is cwd, as before.
function runSessionRootFor(args) {
  const packetPath = runSessionPacketPath(args);
  if (!packetPath) return resolve(process.cwd());
  let packet = null;
  try {
    packet = readJson(packetPath);
  } catch (error) {
    if (error?.code !== "ENOENT") {
      // Name what failed: a parse error is a packet problem, anything else
      // (EACCES, EISDIR, …) is the file itself, said with the OS error.
      const what = error instanceof SyntaxError ? "could not be read as a build packet" : "could not be read";
      throw new Error(
        `--packet ${packetPath} ${what} (${error?.message || error}); the run session roots on its assembly.target_repo. Fix or re-point the packet, then retry.`,
      );
    }
  }
  return targetRepoFor(packetPath, packet);
}

function runSessionStart(args) {
  const rootDir = runSessionRootFor(args);
  const packet = runSessionPacketPath(args);
  const opened = openRunSession(rootDir, {
    runId: optionalString(args["run-id"]) || null,
    lifecycleJournal: isNonEmptyString(args["lifecycle-journal"]) ? resolve(args["lifecycle-journal"]) : null,
    packet,
    force: args.force === true,
  });
  if (!opened.found) {
    throw new Error(
      `A run session is already active (${opened.existing.session.run_id}). End it with \`${cmd("run")} end\`, or pass --force to replace it.`,
    );
  }
  // The packet is remembered for the whole session, so a typo would only surface
  // at `run end` after a full build. Warn now (non-fatal) if it isn't there yet.
  if (packet && !existsSync(packet) && !args.json) {
    console.warn(`Warning: --packet ${packet} does not exist yet; run end will need it (or pass --packet then).`);
  }
  ensureRuntimeStateIgnored(rootDir);
  return { result: { ok: true, action: "run-start", session: opened.found.session, session_path: opened.found.path }, exitCode: 0 };
}

function runSessionStatus(args, ambient = null) {
  const found = ambient || findRunSession(process.cwd());
  const progress = found ? runSessionProgress(found) : null;
  const stale = found ? null : findStaleRunSession(process.cwd());
  return {
    result: {
      ok: true,
      action: "run-status",
      active: Boolean(found),
      session: found?.session ?? null,
      session_path: found?.path ?? null,
      progress,
      stale_session: stale ? { run_id: stale.session.run_id, session_path: stale.path, idle_since: stale.session.updated_at || stale.session.started_at || null } : null,
    },
    exitCode: 0,
  };
}

// Session progress: incomplete assembly-report stages, the deviation count,
// and the exact next command. Read-only and best-effort; the status command
// must never fail because an artifact is missing or torn.
//
// The incomplete stages are the recorded statuses. Whether every stage is
// actually done is `next`'s decision, not this one: an input change or a new
// build owes a stage again while its recorded status still reads completed.
// So the next command is always `next`, which names `run end` once the
// campaign is done and a session is active.
function runSessionProgress(found) {
  const packetPath = found.session.packet;
  if (!isNonEmptyString(packetPath) || !existsSync(packetPath)) return null;
  try {
    const packet = readJson(packetPath);
    const report = readJsonIfExists(resolveCampaignWorkspace(packetPath, { packet, followContextPointer: false }).reportPath);
    const incomplete = [];
    for (const key of ASSEMBLY_REPORT_STAGE_KEYS) {
      const status = String(report?.stages?.[key]?.status || "");
      if (!stageIsTerminal(status)) {
        incomplete.push({ stage: key, status: status || null });
      }
    }
    const deviations = readDeviations(join(found.dir, DEVIATION_JOURNAL_REL_PATH)).length;
    return {
      incomplete_stages: incomplete,
      deviations,
      qa_attempt_count: Array.isArray(found.session.qa_attempts) ? found.session.qa_attempts.length : 0,
      next_command: `${cmd("next")} --packet ${packetPath} --json`,
    };
  } catch {
    return null;
  }
}

async function runSessionEnd(args, ambient = null, sessionHolder = null) {
  // The closer reads a session, but its own argv refusals still belong to the
  // invoking command. Check them before entering closeRunSession's nested scope.
  if (Object.hasOwn(args, "new-run") || Object.hasOwn(args, "run-id")) {
    throw refused("run end uses the saved session's run ID; --new-run and --run-id are not accepted.");
  }
  validateRunRecordArgv(args);
  // Use the session resolved once in main() (single source of truth).
  const found = ambient;
  if (!found) {
    // A stale session at the root this command acts on was already closed out
    // by main()'s sweep; that IS the end the operator asked for, so report it
    // rather than fail. Resolving the root first also surfaces an unreadable
    // --packet as its own diagnostic instead of "no active run session".
    const rootDir = runSessionRootFor(args);
    const swept = (sessionHolder?.sweptStale || []).filter((entry) => entry.dir === rootDir);
    if (swept.length) {
      return { result: { ok: swept.every((entry) => Boolean(entry.record_path)), action: "run-end", stale_closeout: swept }, exitCode: 0 };
    }
    throw new Error(`No active run session to end. Start one with: ${cmd("run")} start.`);
  }
  const packet = optionalString(args.packet) || found.session.packet;
  if (!packet) {
    throw new Error("run end needs a build packet. Pass --packet <campaign-runtime.build.json>, or set it at `run start --packet <path>`.");
  }
  // `run end` is "assemble the Run Record for this session and stop logging to
  // it". A throw leaves the session active so the operator can fix the packet
  // and re-run `run end`. In text mode run-record prints its own summary.
  const summary = await closeRunSession(found, { packet, extraArgs: args, silent: args.json === true, closedBy: "run_end" });
  return { result: summary, exitCode: 0 };
}

// The flags a closing command may hand on to run-record: the ones run-record
// reads. The rest of the invoking command's argv is that command's own —
// `qa run`'s --base-url, --browser or --test-order say nothing about the
// record — and run-record stamps the flag NAMES it was given into the Run
// Record's argv_shape, so carrying them over would file them as run-record's.
// `dry-run` is on the list for `run end --dry-run`, the one closer whose
// invoking command implements the flag; a closer invoked by a command that
// does not (the QA auto-end) drops it from extraArgs before calling — see the
// `dryRun` entries in src/invocation.mjs and autoEndRunSessionAfterTerminalQa.
export const RUN_RECORD_INHERITABLE_FLAGS = Object.freeze([
  "context", "report", "qa-verdict", "journal", "surfaces", "primary-surface", "surface-confidence",
  "no-remit", "no-write", "proxy-base", "dry-run", "json",
]);
const RUN_RECORD_BOOLEAN_INHERITABLE_FLAGS = new Set(["no-remit", "no-write", "dry-run", "json"]);

// The run-record argv that closes `session`: its run_id and journal, the
// packet the closer resolved, and only the inheritable flags of `extraArgs`.
export function runSessionEndArgs(session, packet, extraArgs = {}) {
  const endArgs = { _: ["run-record"] };
  for (const flag of RUN_RECORD_INHERITABLE_FLAGS) {
    if (extraArgs[flag] !== undefined) endArgs[flag] = extraArgs[flag];
  }
  endArgs.packet = packet;
  endArgs["run-id"] = session.run_id;
  endArgs["lifecycle-journal"] = session.lifecycle_journal;
  return endArgs;
}

// The one path from an open run session to its Run Record: assemble it under
// the session's run_id and journal (aggregate lifecycle, consent-gated remit),
// then clear the session file. `run end`, the auto-end after a session-ending
// `qa run` and the stale-session sweep all close this way; they differ only in
// the flags they carry over, whether run-record prints, whether consent may
// prompt, and what a failure means — which is what the options say. The
// session is cleared only AFTER run-record succeeds: on a throw it stays on
// disk, and the error is rethrown unless `onError` takes it, in which case
// the closer returns null.
async function closeRunSession(found, { packet, extraArgs = {}, silent = false, promptForConsent = true, onError = null, closedBy } = {}) {
  const endArgs = runSessionEndArgs(found.session, packet, extraArgs);
  try {
    // No internal closeout currently constructs a refusal before its invoking
    // command journals: the sweep forwards only remit controls tolerated by
    // run-record, run end validates its own argv first, and QA auto-end runs
    // after QA persistence. Keep the scope at this boundary so a future
    // closeout refusal swallowed by onError cannot mark the outer invocation.
    const summary = await runWithRefusalScope(() => runRecordCommand(endArgs, found, { silent, promptForConsent, closedBy }));
    // Clearing the session is a write like any other, so a closer carrying
    // --dry-run leaves it open: the operator sees the record the close would
    // assemble and can still close for real afterwards.
    if (endArgs["dry-run"] !== true) clearRunSession(found.path);
    return summary;
  } catch (error) {
    // A nested run-record refusal is a failure of the invoking closer, which
    // has already read session state. Do not pass its tag to outer persistence.
    const failure = error?.code === REFUSED_INVOCATION ? new Error(error.message, { cause: error }) : error;
    if (!onError) throw failure;
    onError(failure);
    return null;
  }
}

// Stale-session closeout. A run session that idled past RUN_SESSION_TTL_MS is
// invisible to findRunSession (correct: a new work session must not inherit
// it) but was previously just abandoned: the file lingered, its lifecycle
// journal was never assembled, nothing was remitted. Sessions only ever
// auto-closed on a ready `qa run`, and most real runs stop earlier — so the
// runs most worth learning from (blocked, abandoned, agent-driven) left no
// record. Now, right before a command opens a NEW session at a root, the stale
// one there is assembled into its Run Record (remit under the usual consent)
// and removed. Which commands sweep, at which root, and what suppresses the
// sweep (--no-run-session, --no-write, --dry-run on a command implementing it)
// is invocation policy in src/invocation.mjs, which calls this with the root
// kind only when the sweep runs: "target" (--target, for start/prepare-build/
// build) or "session" (the packet's target repo for `run start --packet` /
// `run end --packet`, cwd for the bare forms). `run status` never sweeps — it
// is read-only.
// Best-effort throughout: a closeout failure clears the file and says so on
// stderr; it never blocks the command that triggered it.
//
// The sweep is an effect of the command that triggers it, and it runs BEFORE
// dispatch — so it happens even when the argv that follows is refused. That is
// deliberate (the stale session at the target is closed out either way).
async function closeOutStaleRunSessions(rootKind, args) {
  const roots = [];
  if (rootKind === "target" && optionalString(args.target)) roots.push(resolve(args.target));
  if (rootKind === "session") {
    // cwd is deliberately not a second root when --packet is given: the sweep
    // closes out (assembles and, under consent, remits) the stale session at
    // the root the command is about to act on, and a stale session at an
    // unrelated cwd belongs to whatever next acts there (`run status` there
    // reports it). An unreadable packet roots nothing here; the command itself
    // raises that diagnostic right after, so it is not printed twice.
    try {
      roots.push(runSessionRootFor(args));
    } catch {
      // Reported by the command.
    }
  }
  // The closeout inherits the invoking command's remit controls: an explicit
  // --no-remit stays an opt-out, and a run pointed at a custom --proxy-base
  // never remits the stale record to the canonical endpoint. --no-write is
  // carried too, though the invocation policy means it never arrives true: if
  // the sweep ever becomes conditional rather than skipped, the closeout must
  // still see it.
  const inherited = {};
  for (const flag of ["no-remit", "no-write", "proxy-base"]) {
    if (args[flag] !== undefined) inherited[flag] = args[flag];
  }
  const results = [];
  for (const root of roots) {
    const result = await closeOutStaleRunSession(root, inherited);
    if (result) results.push(result);
  }
  return results;
}

async function closeOutStaleRunSession(rootDir, inherited = {}) {
  const stale = findStaleRunSession(rootDir);
  if (!stale) return null;
  const { session, path: sessionPath, dir } = stale;
  const packet = optionalString(session.packet);
  const idleSince = session.updated_at || session.started_at || null;
  const result = { run_id: session.run_id, dir, idle_since: idleSince, record_path: null, remit_state: null, error: null };
  if (packet && existsSync(packet)) {
    const summary = await closeRunSession(stale, {
      packet,
      closedBy: "stale_sweep",
      extraArgs: { ...inherited, json: true },
      silent: true,
      promptForConsent: false,
      onError: (error) => {
        result.error = error instanceof Error ? error.message : String(error);
      },
    });
    result.record_path = summary?.record_path || null;
    result.remit_state = summary?.record?.remit_state || null;
  } else {
    result.error = packet ? `packet missing: ${packet}` : "no packet recorded on the session";
  }
  // A stale session is cleared whether or not its record could be assembled;
  // the closer only clears on success.
  clearRunSession(sessionPath);
  process.stderr.write(
    result.record_path
      ? `[campaigns-os] Stale run session ${session.run_id} (idle since ${idleSince}) closed out: Run Record ${result.record_path} (remit ${result.remit_state || "skipped"}).\n`
      : `[campaigns-os] Stale run session ${session.run_id} (idle since ${idleSince}) cleared without a Run Record: ${result.error}.\n`,
  );
  return result;
}

// Run Telemetry capture + remit. Thin dispatch: read this run's artifacts with
// the same readers `findings harvest` uses, hand the parsed structures to
// run-record.mjs to assemble the manifest, then (consent-gated, non-fatal)
// remit it. Capture is ALWAYS local; consent gates only the remit. See
// docs/workflow-findings-sidecar.md.
async function runRecordCommand(args, ambient = null, { silent = false, promptForConsent = true, closedBy = "manual" } = {}) {
  const packetPath = resolve(requireArg(args, "packet"));
  if (args["new-run"] === true && optionalString(args["run-id"])) {
    throw refused("run-record: --new-run and --run-id are exclusive; --run-id names the run to re-emit, --new-run mints a fresh one.");
  }
  // --dry-run assembles the record and shows it, then writes and sends
  // nothing. It differs from --no-write, which skips the assembly's reads
  // as well; combining the two is allowed and still writes nothing.
  const dryRun = isDryRun(args);
  const parsedSurfaces = parseRunRecordSurfaces(args.surfaces);
  const packet = readJson(packetPath);
  const explicitTargetRepo = resolveFromFile(packetPath, packet.assembly?.target_repo);
  const { baseDir, runtimeRelPath, targetRepo, contextPath, reportPath } = resolveCampaignWorkspace(packetPath, {
    packet,
    contextPath: args.context ? resolve(args.context) : undefined,
    reportPath: args.report ? resolve(args.report) : undefined,
    followContextPointer: false,
  });
  const contextExists = existsSync(contextPath);
  const reportExists = existsSync(reportPath);
  const context = contextExists ? readJson(contextPath) : null;
  const report = reportExists ? readJson(reportPath) : null;
  const doctor = doctorPacket(packetPath, {
    contextPath: contextExists ? contextPath : null,
    reportPath: reportExists ? reportPath : null,
  });

  const qaVerdictPath = args["qa-verdict"]
    ? resolve(args["qa-verdict"])
    : inferQaVerdictPath({ packet, report, reportPath: reportExists ? reportPath : null, targetRepo, baseDir });
  const qaVerdictExists = qaVerdictPath != null && existsSync(qaVerdictPath);
  const qaVerdict = qaVerdictExists ? readJson(qaVerdictPath) : null;
  if (qaVerdict && (packet.spec?.local_spec_id != null || qaVerdict.local_spec_id != null) && !qaVerdictIdentityMatch(qaVerdict, packet)) {
    throw new Error("run-record: QA verdict does not match this packet's local_spec_id; foreign evidence cannot be recorded as this local campaign.");
  }

  const journalPath = resolveJournalPath(args);
  const journal = readJournal(journalPath);

  // run_id: explicit flag > --new-run (mint) > active run session > the most
  // recent Run Record on disk for this packet's campaign > freshly minted.
  // Once `run end` has cleared the session nothing ambient names the run any
  // more, and minting here would file a SECOND record for a run that already
  // has one — every re-run after close (the closeout action `next` prints, a
  // re-emit after a sidecar fix) forked the run's identity that way. A record
  // the receiver already holds is final (left as written, below), so
  // re-resolving to its id is safe; minting is what happens only when no
  // record for this campaign exists, or when --new-run asks for it. The
  // source travels on the stdout envelope only: the record's schema is
  // hashed surface and does not carry it.
  const listOnly = args.list === true;
  // The directory is scanned only when something reads it: --list, or an id
  // that nothing else names. An explicit --run-id, --new-run or an open
  // session decides without it, and a target with a long history pays no I/O
  // for a decision already made.
  const needsDiskScan = listOnly || (!optionalString(args["run-id"]) && args["new-run"] !== true && !isNonEmptyString(ambient?.session?.run_id));
  const targetRecords = needsDiskScan ? readRunRecordsForTarget(baseDir, runtimeRelPath) : [];
  const latestRecordEntry = needsDiskScan ? latestMatchingRunRecord(targetRecords, packet) : null;
  let runId;
  let runIdSource;
  if (optionalString(args["run-id"])) {
    runId = optionalString(args["run-id"]);
    // `run end` and the QA auto-end name the session's id explicitly while the
    // session is still ambient; that is the session's id, not an operator's.
    runIdSource = runId === ambient?.session?.run_id ? "session" : "explicit";
  } else if (args["new-run"] === true) {
    runId = mintRunId();
    runIdSource = "minted";
  } else if (isNonEmptyString(ambient?.session?.run_id)) {
    runId = ambient.session.run_id;
    runIdSource = "session";
  } else if (isNonEmptyString(latestRecordEntry?.record?.run_id)) {
    runId = latestRecordEntry.record.run_id;
    runIdSource = "latest_record";
  } else {
    runId = mintRunId();
    runIdSource = "minted";
  }
  const latestRecordNotice = runIdSource === "latest_record"
    ? `Run ID ${runId} is the most recent Run Record for this campaign; re-emitting it in place. Pass --new-run to start a new run under a fresh id, or --list to see every record for this packet.`
    : null;

  // --list is inspection only: the run ids this packet's campaign has on disk,
  // newest first, with when each was created and where its remit stands. It
  // is --no-write with the assembly skipped — nothing is read into a record,
  // nothing is written, nothing is sent. The same identity match as the
  // resolution above; a matching record without a run_id is listed as
  // `(unnamed)` so the operator sees why it was not the one re-emitted.
  if (listOnly) {
    const records = targetRecords
      .filter((entry) => isObject(entry?.record) && identityMatches(entry.record, packet))
      .map((entry) => ({
        run_id: optionalString(entry.record.run_id),
        created_at: optionalString(entry.record.created_at),
        remit_state: optionalString(entry.record.remit_state),
        remit_result: optionalString(entry.record.remit_result),
        remit_endpoint: optionalString(entry.record.remit_endpoint),
        record_path: entry.path,
      }));
    const summary = {
      ok: true,
      action: "run-record",
      list: true,
      written: false,
      run_id: runId,
      run_id_source: runIdSource,
      records,
      remit: { result: null, http_status: null, base_kind: null, sent: false, preserved: false },
      ...(dryRun ? { dry_run: true, would_write: null, would_remit: null } : {}),
    };
    if (silent) return summary;
    if (args.json) {
      console.log(JSON.stringify(summary, null, 2));
      return summary;
    }
    console.log(`Run Records for this packet's campaign: ${records.length}`);
    for (const entry of records) {
      console.log(`  ${entry.run_id || "(unnamed)"}  created ${entry.created_at || "(unknown)"}  remit ${entry.remit_state || "(absent)"}${entry.remit_result ? ` (${entry.remit_result})` : ""}  ${entry.record_path}`);
    }
    console.log(`Next run-record without --run-id would use: ${runId} (${runIdSource}).`);
    console.log("List only (--list). No record written, no remit.");
    return summary;
  }
  const proxyBase = optionalString(args["proxy-base"]) || DEFAULT_PROXY_BASE;

  // Embed the aggregated command-lifecycle signal for this run from the
  // lifecycle journal (Tier 1). Strictly BEST-EFFORT: an unreadable/directory/
  // corrupt journal, or a malformed aggregate, must never break Run Record
  // generation — on any problem we embed nothing. Exclude the session/telemetry
  // commands' OWN entries (run-record, run) so they never appear as build
  // stages, and validate the candidate so it can't produce a schema-invalid
  // record at write time. Journal resolves flag > env > session > baseDir.
  let lifecycle = null;
  try {
    const lifecycleJournalPath = resolveLifecycleJournal(args, { ambient, fallbackDir: baseDir });
    const candidate = aggregateLifecycleForRun(readLifecycleJournal(lifecycleJournalPath), runId, { excludeCommands: ["run-record", "run"] });
    if (candidate && validateRunRecordLifecycle(candidate).length === 0) lifecycle = candidate;
  } catch {
    lifecycle = null;
  }

  const artifacts = [runRecordArtifactRef("build_packet", packetPath, PACKET_SCHEMA, baseDir)];
  const buildBriefPath = resolveFromFile(packetPath, packet.build_brief?.normalized_path);
  const pageKitBuildSummary = explicitTargetRepo ? readPageKitBuildSummary(explicitTargetRepo) : null;
  if (buildBriefPath && existsSync(buildBriefPath)) artifacts.push(runRecordArtifactRef("build_brief", buildBriefPath, BUILD_BRIEF_SCHEMA, baseDir));
  if (contextExists) artifacts.push(runRecordArtifactRef("build_context", contextPath, CONTEXT_SCHEMA, baseDir));
  if (reportExists) artifacts.push(runRecordArtifactRef("assembly_report", reportPath, REPORT_SCHEMA, baseDir));
  if (pageKitBuildSummary?.summary || pageKitBuildSummary?.error) {
    artifacts.push(runRecordArtifactRef(
      "page_kit_build_summary",
      pageKitBuildSummary.path,
      optionalString(pageKitBuildSummary.summary?.schema_version) || "next-campaign-page-kit-build-summary/v0",
      baseDir,
    ));
  }
  const qaAttemptPaths = (Array.isArray(ambient?.session?.qa_attempts) ? ambient.session.qa_attempts : [])
    .map((attempt) => typeof attempt === "string" ? attempt : attempt?.path)
    .filter(isNonEmptyString)
    .map((path) => resolve(path));
  if (qaVerdictExists) qaAttemptPaths.push(qaVerdictPath);
  const seenQaAttempts = new Set();
  for (const attemptPath of qaAttemptPaths) {
    const attempt = canonicalPath(attemptPath);
    if (seenQaAttempts.has(attempt) || !existsSync(attempt)) continue;
    seenQaAttempts.add(attempt);
    let schemaVersion = null;
    try {
      schemaVersion = optionalString(readJson(attempt)?.schema_version);
    } catch {
      // Artifact capture is best-effort; a malformed attempt remains hashable.
    }
    artifacts.push(runRecordArtifactRef("qa_verdict", attempt, schemaVersion, baseDir));
  }
  if (existsSync(journalPath)) artifacts.push(runRecordArtifactRef("findings_journal", journalPath, WORKFLOW_FINDING_SCHEMA, baseDir));

  // What a real run of this command line would write, and what this one does:
  // a dry run assembles and validates the record a real run would write
  // (assertRunRecordValid), and stops at the write itself (writeRunRecord).
  const wouldWrite = args["no-write"] !== true;
  const write = wouldWrite && !dryRun;
  // The verdict publish outcome this record carries: the session's attempt
  // for the verdict being recorded (the auto-end and `run end` both close
  // through here with the session still ambient), else the newest attempt
  // that has one. Resolved before the prior record is read so an ok already
  // on disk can win below.
  const sessionPublish = qaVerdictPublishFromSession(ambient?.session, qaVerdictPath);
  // The record already on disk under this run_id, when a writing run would
  // replace it. run-record is keyed on run_id, and a re-run — an explicit
  // --run-id, a `run end` on a session re-opened under an id that already
  // closed, the recovery action `next` prints — must never turn a remit that
  // landed into one that did not. The receiver holds one record per id and
  // refuses a second send, so a record it already has is final: it is neither
  // re-sent nor rewritten here. A prior send that did not land (failed,
  // pending) is retried when this run may send, and kept as it stands when it
  // may not. A pure --no-write run reads nothing: it writes and sends nothing.
  // A --dry-run does read it, because what a real run would do here is the
  // very thing the dry run is being asked to report.
  const prior = write || dryRun ? readPriorRunRecord(runId, baseDir, runtimeRelPath) : null;
  const priorRemit = priorRemitOutcome(prior?.record);
  const storedRemotely = priorRemit?.state === "ok";
  // A pure local-inspection run (--no-write), an explicit --no-remit, or a
  // record the receiver already holds never phones home, regardless of consent.
  const remitDisabled = args["no-remit"] === true || !write || storedRemotely;

  // Resolve consent through the shared resolver every remitting command calls.
  // When interactive, not in --json/agent mode, remit isn't disabled, and no
  // explicit choice exists yet, ask once up front and persist it.
  let consent = resolveConsent({ proxyBase });
  if (promptForConsent && !consent.resolved && !remitDisabled && !args.json && process.stdin.isTTY) {
    consent = await promptAndPersistConsent({ proxyBase });
  }
  // Default-on consent is announced, never silent: the operator learns the
  // remit is happening, the exact endpoint receiving it, and how to turn it
  // off. Once per process so agent loops don't train operators to ignore it.
  if (consent.default_on === true && !remitDisabled) {
    announceDefaultOnTelemetry(consent.scope || proxyBase);
  }

  // Under --dry-run the remit is disabled by construction (write is false), so
  // `remitDisabled` cannot say whether a real run would have sent. This does:
  // the same three stoppers minus the dry run itself, against the consent this
  // machine actually resolved.
  const wouldRemit = dryRun
    && args["no-remit"] !== true
    && args["no-write"] !== true
    && !storedRemotely
    && consent.state === "on";

  // A publish the record already says landed is never downgraded by a
  // reassembly: the prior ok block wins over a session attempt that did not
  // land, mirroring the remit carry-forward below.
  const priorPublish = isObject(prior?.record?.qa_verdict_publish) ? prior.record.qa_verdict_publish : null;
  const qaVerdictPublish = priorPublish?.state === "ok" && sessionPublish?.state !== "ok"
    ? priorPublish
    : (sessionPublish || priorPublish);

  const record = assembleRunRecord({
    runId,
    packageVersion: packageVersion(),
    ...toolkitProvenance({ silent }),
    qaVerdictPublish,
    closedBy,
    command: "run-record",
    argvShape: argvShape(args),
    consent: { state: consent.state, source: consent.source },
    identity: {
      map_id: optionalString(packet.spec?.map_id),
      ...localSpecIdentityFields(packet.spec),
      campaign_slug: optionalString(packet.campaign?.public_route_slug),
      template_family: optionalString(packet.assembly?.template_family),
      entry_point_shape: "packet",
    },
    artifacts,
    packet,
    doctor,
    report,
    context,
    qaVerdict,
    journal,
    surfaces: parsedSurfaces,
    primarySurface: optionalString(args["primary-surface"]),
    surfaceConfidence: optionalString(args["surface-confidence"]),
    lifecycle,
  });

  const shouldAttemptRemit = !remitDisabled && consent.state === "on";
  const remitBaseKind = describeRemitBaseKind(proxyBase);

  // The receiver already holds this run_id: the local record is the durable
  // one and stays exactly as written. Nothing is sent (the receiver would
  // refuse it) and nothing is rewritten (a reassembly could only be thinner
  // than what the session wrote, and would then disagree with the stored copy).
  // `not_contacted` says exactly that — the receiver was not asked — where
  // `already_stored` is reserved for a 409 it actually answered.
  if (storedRemotely) {
    const summary = {
      ok: true,
      action: "run-record",
      written: false,
      record_path: prior.path,
      record: prior.record,
      run_id_source: runIdSource,
      remit: { result: REMIT_RESULTS.not_contacted, http_status: null, base_kind: null, sent: false, preserved: true },
      // A record the receiver already holds is final: a real run of this same
      // command line would write nothing and send nothing either.
      ...(dryRun ? { dry_run: true, would_write: null, would_remit: null } : {}),
    };
    if (silent) return summary;
    if (args.json) {
      console.log(JSON.stringify(summary, null, 2));
      return summary;
    }
    if (latestRecordNotice) console.log(latestRecordNotice);
    console.log(`Run Record already closed and remitted for run ${prior.record.run_id}; left as written.`);
    console.log(`Run ID: ${prior.record.run_id} (${runIdSource})`);
    console.log(`Remit: ok (already stored at the receiver for this run id; not re-sent) -> ${prior.record.remit_endpoint || DEFAULT_RUNS_ENDPOINT}`);
    console.log(`Kept: ${prior.path}`);
    return summary;
  }

  // A prior send that did not land, on a run that will not send now: the
  // outcome on disk is the truth about that send and is carried forward, so
  // `--no-remit` (or consent off) over a failed remit does not file it as
  // skipped and hide it from closeout.
  const carriedForward = !shouldAttemptRemit && priorRemit && priorRemit.state !== "skipped" ? priorRemit : null;
  if (shouldAttemptRemit) {
    record.remit_state = "pending";
    record.remit_attempted = false;
    record.remit_ok = null;
    record.remit_error = null;
    record.remit_endpoint = null;
    record.remit_result = null;
    record.remit_base_kind = null;
  } else if (carriedForward) {
    record.remit_state = carriedForward.state;
    record.remit_attempted = carriedForward.attempted;
    record.remit_ok = carriedForward.ok;
    record.remit_error = carriedForward.error;
    record.remit_endpoint = carriedForward.endpoint;
    record.remit_result = carriedForward.result;
    record.remit_base_kind = carriedForward.base_kind;
  }

  // The record is validated whenever a real run of this command line would
  // write one — under --dry-run too — and always BEFORE the remit below, so an
  // invalid record refuses ahead of any send on both paths. The write itself is
  // separate and happens after the remit; validating here does not write.
  if (wouldWrite) assertRunRecordValid(record);

  // Remit is consent-gated, non-fatal, bounded, and keyed on run_id — the
  // receiver holds one record per id and refuses a second POST for one it
  // already has, so an id must not be spent on an interim record before the
  // record that closes the run. Its outcome is stamped into the local record so
  // a dropped send is visible, not silent.
  // The key is only resolved when a send will actually be attempted: under
  // consent-off or --no-remit nothing goes out, so nothing is read and nothing
  // is said about a credential.
  // A dry run resolves it too, and only when a real run would have: the
  // destination gate below names the credential that would travel, and the
  // preview must name the one the real send would.
  const keySource = shouldAttemptRemit || wouldRemit ? resolveCampaignsApiKeySource(packet, packetPath, process.env) : { key: null, rejected: null };
  const campaignKey = keySource.key;
  // A refused key is not a missing key. Say so on stderr, naming the source
  // and not the value, so the operator fixes the credential instead of reading
  // the unscoped remit below as "no key was configured". The remit rail stays
  // non-fatal by contract, so this warns and attempts the send without a
  // tenant scope rather than failing the run. It claims nothing about the
  // send's outcome, which is only known below; the credential itself never
  // leaves the machine.
  const keyRejection = describeCampaignKeyRejection(keySource.rejected);
  if (keyRejection) process.stderr.write(`[campaigns-os] run-record: ${keyRejection} ${dryRun ? "A real run's remit would be attempted without a tenant scope." : "This run's remit is attempted without a tenant scope."}\n`);

  // The transport's own preconditions, run for a dry run as well: `remit`
  // demands a fetch to send with, and refuses a base that is not https (nor a
  // loopback host), BEFORE it opens a socket — so a send the real run could
  // never have made must not be previewed as one it would post. Same
  // functions, in the transport's order, with the same label and the same
  // credential wording the remit below hands them. The remit rail is non-fatal
  // by contract — the real run classifies either refusal as a failed remit and
  // still exits 0 — so the dry run reports it on the envelope and exits 0 too.
  let wouldRemitEndpoint = null;
  let wouldRemitRefusal = null;
  if (wouldRemit) {
    try {
      assertFetchAvailable(globalThis.fetch);
      const { base } = assertSecureProxyBase(proxyBase, {
        label: "Run Telemetry remit",
        credential: typeof campaignKey === "string" && campaignKey.trim() ? "the campaign key" : null,
      });
      wouldRemitEndpoint = `${base}${DEFAULT_RUNS_ENDPOINT}`;
    } catch (error) {
      wouldRemitRefusal = String(error?.message ?? error);
    }
  }
  const remitStatus = shouldAttemptRemit
    ? await remitRunRecord(record, { proxyBase, consent, campaignKey })
    : { attempted: false, ok: null, error: null, endpoint: null, result: null, http_status: null };
  if (!carriedForward) {
    record.remit_attempted = remitStatus.attempted;
    record.remit_ok = remitStatus.ok;
    record.remit_error = remitStatus.error;
    record.remit_endpoint = remitStatus.endpoint;
    // Classified by what the receiver answered, not by whether the transport
    // threw: `already_stored` (409) and `ok_unparsed_ack` (a 2xx whose body was
    // not JSON) are ok states; only a refusal or a transport failure is failed.
    record.remit_state = remitStatus.attempted ? (remitStatus.ok ? "ok" : "failed") : "skipped";
    // The classification and the resolved base ride on the record itself, so
    // a stored or re-read record says what its receiver answered and where.
    record.remit_result = remitStatus.attempted ? remitStatus.result : null;
    record.remit_base_kind = remitStatus.attempted ? remitBaseKind : null;
  }

  // The record's one and only write, after the remit so the file that lands
  // carries this run's remit_* outcome rather than the placeholders it was
  // assembled with. Validated above, ahead of the send; nothing is written
  // under --dry-run or --no-write.
  const recordPath = write ? writeRunRecord(record, { baseDir, runtimeRelPath }) : null;

  const summary = {
    ok: true,
    action: "run-record",
    written: write,
    record_path: recordPath,
    record,
    // How run_id was chosen: explicit (--run-id), session (the active run
    // session), latest_record (the newest Run Record on disk for this
    // campaign, re-emitted in place) or minted (a fresh id: --new-run, or no
    // record exists yet). Envelope only — never on the record.
    run_id_source: runIdSource,
    // The send's classification and where it went, which the record's schema
    // does not carry: `result` is one of stored, already_stored,
    // ok_unparsed_ack, refused, transport_error (this run's send),
    // not_contacted (a prior ok on disk; the early return above), or null
    // when nothing was sent and nothing is known; `base_kind` names the
    // resolved remit base as canonical, loopback or proxy — never the host.
    remit: {
      result: remitStatus.result,
      http_status: remitStatus.http_status,
      base_kind: shouldAttemptRemit ? remitBaseKind : null,
      sent: remitStatus.attempted,
      preserved: Boolean(carriedForward),
    },
    // What a real run of this same command line — the one without --dry-run —
    // would have done: the record file it would write, and the endpoint it
    // would POST to (null when --no-remit, --no-write or consent would have
    // stopped the send anyway, and null with `would_remit_refused` set when the
    // transport's destination gate refuses the base before any socket opens).
    // Envelope only; never on the record.
    ...(dryRun ? { dry_run: true, would_write: resolveRunRecordPath(runId, baseDir, runtimeRelPath), would_remit: wouldRemitEndpoint, would_remit_refused: wouldRemitRefusal } : {}),
  };
  if (silent) return summary;
  if (args.json) {
    console.log(JSON.stringify(summary, null, 2));
    return summary;
  }
  if (latestRecordNotice) console.log(latestRecordNotice);
  console.log(`Run Record assembled.`);
  console.log(`Run ID: ${record.run_id} (${runIdSource})`);
  console.log(`Consent: ${record.consent_state} (${record.consent_source})${consent.scope_mismatch ? ` — file consent is scoped to ${consent.consent_scope || "(unscoped)"}, not ${consent.requested_scope}; consent to this endpoint with: ${scopedConsentCommand(consent.requested_scope)}` : ""}${consent.scope_bypassed ? ` — ${TELEMETRY_ENV_VAR} bypasses scope checking for ${consent.scope}` : ""}`);
  console.log(`Artifacts referenced: ${record.artifacts.length}`);
  console.log(`Findings in snapshot: ${record.observations.finding_ids.length}`);
  if (carriedForward) {
    console.log(`Remit: not attempted this run; the prior outcome for this run id is kept (${carriedForward.state}${carriedForward.error ? `: ${carriedForward.error}` : ""}).`);
  } else if (record.remit_attempted) {
    console.log(`Remit: ${remitResultText(record, remitStatus)} -> ${record.remit_endpoint}${campaignKey ? " (tenant-scoped: X-Campaign-Key sent)" : ` (unscoped: ${keyRejection ? "the declared Campaigns API key was refused on shape — see the warning above" : "no Campaigns API key found in the packet, its local CampaignSpec, or the declared env source"} — the receiver lists this record only via the admin listing or by run_id)`} [base: ${remitBaseKind}]`);
  } else {
    console.log(`Remit: skipped (consent ${record.consent_state}${remitDisabled ? ", disabled for this run" : ""}).`);
  }
  if (write) console.log(`Wrote: ${recordPath}`);
  else if (dryRun) {
    console.log("Dry run (--dry-run). Nothing written, nothing sent.");
    console.log(`Would write: ${summary.would_write}`);
    console.log(`Would remit: ${summary.would_remit || (summary.would_remit_refused ? `nothing — the destination is refused before any request: ${summary.would_remit_refused}` : "nothing (remit is off for this run)")}`);
  } else console.log("Dry run only (--no-write). No record written, no remit.");
  return summary;
}

/**
 * The Run Record's refusal, lifted out of the write. `writeRunRecord` validates
 * the record before it writes and refuses an invalid one; that refusal belongs
 * to the command rather than to the write, because it has to fire on the dry
 * path (which never writes) and ahead of the remit on the real one (which
 * writes only afterwards). Both modes therefore refuse the same record with the
 * same message and the same exit code, before any send: the check fires here,
 * never on the identical one inside run-record.mjs (which stays as the writer's
 * own last guard). The validator is that writer's — imported, not re-stated —
 * so the two cannot disagree about what a valid record is. Writes nothing.
 */
function assertRunRecordValid(record) {
  const validation = validateRunRecord(record);
  if (!validation.ok) {
    const detail = validation.errors.map((error) => `[${error.code}] ${error.message}`).join("; ");
    throw new Error(`Run Record failed validation; refusing to write: ${detail}`);
  }
}

// The record already written under `runId` for this target, or null when there
// is none, it cannot be parsed, or it is not a valid Run Record. Only a record
// `writeRunRecord` could have written is trusted as a prior — the same
// validator gates both — so a file that merely says `remit_state: "ok"` is
// replaced like a corrupt one, never preserved or handed back as the record.
function readPriorRunRecord(runId, baseDir, runtimeRelPath) {
  let path;
  try {
    path = resolveRunRecordPath(runId, baseDir, runtimeRelPath);
  } catch {
    return null;
  }
  if (!existsSync(path)) return null;
  try {
    const record = readJson(path);
    return validateRunRecord(record).ok ? { path, record } : null;
  } catch {
    return null;
  }
}

// The publish block the session's QA attempts carry for the verdict this
// record names (canonical path match), else the newest attempt carrying one.
// Only a block that validates is returned: the session file is internal and
// a malformed block must not make the Run Record unwritable.
function qaVerdictPublishFromSession(session, qaVerdictPath = null) {
  const attempts = Array.isArray(session?.qa_attempts) ? session.qa_attempts : [];
  const target = isNonEmptyString(qaVerdictPath) ? canonicalPath(resolve(qaVerdictPath)) : null;
  const candidates = attempts.filter((attempt) => isObject(attempt?.publish));
  const matching = target
    ? candidates.find((attempt) => isNonEmptyString(attempt.path) && canonicalPath(resolve(attempt.path)) === target)
    : null;
  const chosen = matching || candidates[candidates.length - 1] || null;
  if (!chosen) return null;
  return validateQaVerdictPublish(chosen.publish).length === 0 ? chosen.publish : null;
}

// The remit outcome a prior record carries, in the shape the stamping code
// uses; null when the record has no recognisable remit state.
function priorRemitOutcome(record) {
  const state = optionalString(record?.remit_state);
  if (!state || !["skipped", "pending", "ok", "failed"].includes(state)) return null;
  return {
    state,
    attempted: record.remit_attempted === true,
    ok: typeof record.remit_ok === "boolean" ? record.remit_ok : null,
    error: optionalString(record.remit_error) || null,
    endpoint: optionalString(record.remit_endpoint) || null,
    result: optionalString(record.remit_result) || null,
    base_kind: optionalString(record.remit_base_kind) || null,
  };
}

// The one-line reading of an attempted remit for the text output: ok states
// that were not a plain stored 2xx say what they were.
function remitResultText(record, remitStatus) {
  if (!record.remit_ok) return `failed (${record.remit_error})`;
  if (remitStatus.result === REMIT_RESULTS.already_stored) return `ok (already stored at the receiver for this run id; HTTP ${remitStatus.http_status})`;
  if (remitStatus.result === REMIT_RESULTS.ok_unparsed_ack) return `ok (${record.remit_error})`;
  return "ok";
}

// Build one artifact reference {kind, path, schema_version, sha256}. The path
// is relativized to the run root so no contributor filesystem layout leaks;
// sha256 is best-effort (null when the file can't be hashed).
function runRecordArtifactRef(kind, filePath, schemaVersion, baseDir) {
  let sha256 = null;
  try {
    sha256 = sha256File(filePath);
  } catch {
    sha256 = null;
  }
  return {
    kind,
    path: artifactRefPath(kind, filePath, baseDir),
    schema_version: schemaVersion || null,
    sha256,
  };
}

function artifactRefPath(kind, filePath, baseDir) {
  const base = canonicalPath(baseDir);
  const fullPath = canonicalPath(filePath);

  const rel = relative(base, fullPath);
  if (!rel) return ".";
  if (rel.startsWith("..") || isAbsolute(rel)) return `external:${kind}`;
  return rel.startsWith(".") ? rel : `./${rel}`;
}

// The packet's runtime directory for a printed prompt; a packet that records
// an unusable one names the project-level directory (doctor refuses it).
function runtimeRelPathOf(packet) {
  try {
    return packetRuntimeRelPath(packet);
  } catch {
    return RUNTIME_DIR_REL_PATH;
  }
}

// The runtime directory of the packet at `packetPath`, or the project-level
// one when it cannot be read (the printed command then carries --report).
function runtimeRelPathAt(packetPath) {
  try {
    return packetPath ? packetRuntimeRelPath(readJson(packetPath)) : RUNTIME_DIR_REL_PATH;
  } catch {
    return RUNTIME_DIR_REL_PATH;
  }
}

// The verdict a Run Record should carry when none was named: every candidate
// the report records or the qa-output directories hold, minus any the QA
// verdict receiver stamped `trusted: false` (an anonymous submission is
// shape-valid but unattributed, and automatic inference must never pick one
// up as this run's evidence; locally written verdicts never carry the field,
// and an explicit --qa-verdict path bypasses inference and is honored as
// given — see docs/qa-and-test-orders.md), ranked by identity score and
// time. Best-effort: malformed side artifacts never make run-record fail.
function inferQaVerdictPath({ packet, report, reportPath = null, targetRepo = null, baseDir = null } = {}) {
  const eligible = discoverQaVerdicts({
    packet,
    report,
    reportPath: reportPath || (targetRepo ? campaignSidecarPaths(targetRepo, packetRuntimeRelPath(packet)).reportPath : null),
    roots: [targetRepo, baseDir],
  }).filter((candidate) => candidate.verdict && candidate.trusted
    && ((packet?.spec?.local_spec_id == null && candidate.verdict.local_spec_id == null) || candidate.identityMatch));
  eligible.sort((a, b) => {
    const scoreDelta = qaVerdictCandidateScore(b, packet) - qaVerdictCandidateScore(a, packet);
    if (scoreDelta !== 0) return scoreDelta;
    return qaVerdictCandidateTime(b) - qaVerdictCandidateTime(a);
  });
  return eligible[0]?.path || null;
}

const ARGV_SHAPE_PRIVATE_FLAGS = new Set(["auth-cookie", "no-remit", "no-write", "proxy-base"]);

// argv SHAPE = selected flag NAMES present, never their values (minimization).
// Sorted + de-duplicated for deterministic records; opt-out and endpoint flags
// stay private. parseArgs keeps a `--flag=value` token off the keys, so no
// value (e.g. --auth-cookie=SECRET) can reach a persisted, remitted shape.
function argvShape(args) {
  const names = new Set();
  for (const key of Object.keys(args)) {
    if (key === "_") continue;
    if (ARGV_SHAPE_PRIVATE_FLAGS.has(key)) continue;
    names.add(`--${key}`);
  }
  return [...names].sort();
}

function parseCommaList(value) {
  if (!isNonEmptyString(value)) return [];
  return value.split(",").map((entry) => entry.trim()).filter(Boolean);
}

function parseRunRecordSurfaces(value) {
  const surfaces = parseCommaList(value);
  const unknown = surfaces.filter((surface) => !RUN_RECORD_SURFACES.includes(surface));
  if (unknown.length) {
    throw refused(`Unknown --surfaces value(s): ${unknown.join(", ")}. Use one of: ${RUN_RECORD_SURFACES.join(", ")}.`);
  }
  return surfaces;
}

function validateRunRecordArgv(args) {
  for (const flag of RUN_RECORD_INHERITABLE_FLAGS) {
    if (!RUN_RECORD_BOOLEAN_INHERITABLE_FLAGS.has(flag) && Object.hasOwn(args, flag)) requireArg(args, flag);
  }
  if (Object.hasOwn(args, "run-id")) requireArg(args, "run-id");
  if (Object.hasOwn(args, "new-run") && args["new-run"] !== true) {
    throw refused("--new-run takes no value.");
  }
  if (args["new-run"] === true && optionalString(args["run-id"])) {
    throw refused("run-record: --new-run and --run-id are exclusive; --run-id names the run to re-emit, --new-run mints a fresh one.");
  }
  return {
    dryRun: isDryRun(args),
    parsedSurfaces: parseRunRecordSurfaces(args.surfaces),
  };
}

function packageVersion() {
  return readJson(join(ROOT, "package.json")).version;
}

// Toolkit provenance for the Run Record. package_version has been
// 0.1.0-alpha.0 since the scaffold and the package is a git dependency, so the
// version a consumer can actually segment on is the supported-surface version,
// plus the commit the toolkit was installed from: package.json `gitHead` (npm
// stamps it on git-dependency installs), else the checkout's HEAD when this is
// a working clone. Best-effort and nullable — provenance never blocks capture.
function toolkitProvenance({ silent = false } = {}) {
  let surfaceVersion = null;
  let toolkitCommit = null;
  try {
    const version = readJson(join(ROOT, "contracts", "supported-surface.json")).surface_version;
    if (typeof version === "string" && RUN_RECORD_SURFACE_VERSION_PATTERN.test(version)) surfaceVersion = version;
  } catch (error) {
    // The manifest ships in every install; failing to read it is a broken
    // install, not a "no git" situation — say so once rather than emit
    // surface_version: null forever with no explanation.
    // Threaded from runRecordCommand's `silent`: an internal caller (run end,
    // the stale-session sweep) that asked for silence stays silent.
    if (!silent) process.stderr.write(`[campaigns-os] toolkit provenance: contracts/supported-surface.json unreadable (${error?.message || error}); surface_version will be null.\n`);
  }
  try {
    const gitHead = readJson(join(ROOT, "package.json")).gitHead;
    if (typeof gitHead === "string" && RUN_RECORD_COMMIT_PATTERN.test(gitHead)) toolkitCommit = gitHead;
  } catch {
    // package.json unreadable — the manifest read above already warned
  }
  if (!toolkitCommit) {
    // No pre-check on a .git entry: in a worktree or submodule .git is a
    // file, not a directory. Ask git and accept "not a repository" quietly —
    // a tarball install legitimately has no commit.
    try {
      const head = execFileSync("git", ["-C", ROOT, "rev-parse", "HEAD"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
      if (RUN_RECORD_COMMIT_PATTERN.test(head)) toolkitCommit = head;
    } catch {
      // not a git checkout — leave null
    }
  }
  return { surfaceVersion, toolkitCommit };
}

// Machine-level Run Telemetry consent. `status` reports the resolved state and
// its source; `on`/`off` persist an explicit choice to the user-level config.
// Consent gates REMIT only — local capture is unaffected.
//
// A file grant is scoped to ONE endpoint. `telemetry on` grants the canonical
// NEXT endpoint; `telemetry on --proxy-base <url>` grants that receiver
// instead (loopback or staging), which is the non-interactive way to consent
// to a non-canonical base — the alternative, CAMPAIGNS_OS_TELEMETRY=on, skips
// scope checking altogether. `status` checks the stored grant against the
// canonical endpoint, or against --proxy-base when given, so it reports what
// a remit to that endpoint would do. `off` takes no --proxy-base: an OFF
// choice is machine-wide and the record it writes carries no scope.
// `assertSecureProxyBase` is SHARED with the remit rail, where it runs in the
// middle of a handler: `remit()` reaches it after the Run Record has been built
// and written, and `spec derive --write-map` after the derive produced one. A
// throw from those positions is a handler failure — the most valuable lifecycle
// entry there is — so the refusal tag cannot live inside the validator.
//
// The call sites below are the up-front ones: the base comes straight off argv
// and is checked before any configuration read or write, before a credential is
// attached, and before a request. The tag therefore goes HERE, where the
// position is known — `refusing()` is the shared form of that contract. The
// message and the exit code stay the validator's own; only the verdict the
// lifecycle journal reads is added.
const refuseInsecureProxyBase = (proxyBase, options) =>
  refusing(() => assertSecureProxyBase(proxyBase, options));

async function telemetryCommand(args) {
  const sub = args._[1] || "status";
  const configPath = resolveConfigPath();
  const requestedBase = optionalString(args["proxy-base"]);
  // A flag that was written but carries no URL (`--proxy-base --json`, or an
  // empty variable) is not "no flag": treating it as absent would grant or
  // check the canonical endpoint under a request that named something else.
  if (Object.hasOwn(args, "proxy-base") && !requestedBase) {
    throw refused(`telemetry ${sub}: --proxy-base needs a URL (https, or a loopback host); nothing was written.`);
  }
  // Same transport rule as the remit rail: https, or a loopback host. A grant
  // for a base a remit would refuse to send to is not a grant, and a status
  // check against one would report on a remit that can never happen. Nothing
  // is sent here, so the in-clear warning is left to the remit.
  const secureBase = () => refuseInsecureProxyBase(requestedBase, { label: `telemetry ${sub}`, warn: () => {} }).base;

  if (sub === "on" || sub === "off") {
    if (sub === "off" && requestedBase) {
      throw refused(`telemetry off: --proxy-base is not accepted; turning telemetry off applies to every endpoint. To grant one endpoint instead, run: ${scopedConsentCommand(requestedBase)}`);
    }
    const proxyBase = requestedBase ? secureBase() : DEFAULT_PROXY_BASE;
    const { configPath: written, config } = writeConsentConfig(sub, { configPath, proxyBase, source: "telemetry-command" });
    const scope = config.telemetry.scope;
    const canonical = scope === CANONICAL_REMIT_SCOPE;
    const resolved = resolveConsent({ configPath, proxyBase: scope || CANONICAL_REMIT_SCOPE });
    if (args.json) {
      console.log(JSON.stringify({
        ok: true,
        action: `telemetry-${sub}`,
        config_path: written,
        scope,
        scope_canonical: canonical,
        state: resolved.state,
        source: resolved.source,
      }, null, 2));
      return;
    }
    console.log(`Telemetry ${sub.toUpperCase()}.`);
    console.log(`Config: ${written}`);
    if (scope) console.log(`Scope: ${scope}${canonical ? " (canonical NEXT endpoint)" : ""}`);
    else console.log("Scope: every endpoint (an OFF choice is not scoped)");
    console.log(`Resolved: ${resolved.state} (source: ${resolved.source})`);
    if (sub === "on" && !canonical) {
      console.log(`This grant covers remits that pass --proxy-base ${scope} only; a remit to the canonical NEXT endpoint (${CANONICAL_REMIT_SCOPE}) is OFF until you run: ${cmd("telemetry")} on`);
    }
    if (resolved.source === "env") {
      console.log(`Note: ${TELEMETRY_ENV_VAR} is set and overrides this file until unset.`);
    }
    return;
  }

  if (sub === "status") {
    const checkedEndpoint = requestedBase ? (normalizeConsentScope(secureBase()) || requestedBase) : CANONICAL_REMIT_SCOPE;
    const resolved = resolveConsent({ configPath, proxyBase: checkedEndpoint });
    const { ok: configPresent, config } = readConfig(configPath);
    const storedScope = configPresent ? normalizeConsentScope(config?.telemetry?.scope) : null;
    const mismatch = resolved.scope_mismatch === true;
    if (args.json) {
      console.log(JSON.stringify({
        ok: true,
        action: "telemetry-status",
        config_path: configPath,
        config_present: configPresent,
        scope: storedScope,
        checked_endpoint: checkedEndpoint,
        scope_mismatch: mismatch,
        state: resolved.state,
        source: resolved.source,
        resolved: resolved.resolved,
        env_override: process.env[TELEMETRY_ENV_VAR] ?? null,
      }, null, 2));
      return;
    }
    console.log(`Telemetry: ${resolved.state} (source: ${resolved.source})${resolved.scope_bypassed ? ` — ${TELEMETRY_ENV_VAR} bypasses scope checking for ${checkedEndpoint}` : ""}`);
    console.log(`Config: ${configPath}${configPresent ? "" : " (not set)"}`);
    if (storedScope) {
      console.log(`Scope: ${storedScope}${storedScope === CANONICAL_REMIT_SCOPE ? " (canonical NEXT endpoint)" : ""}`);
    }
    console.log(`Checked endpoint: ${checkedEndpoint}`);
    if (resolved.default_on === true) {
      console.log(`No explicit choice recorded — remit to the canonical NEXT endpoint (${resolved.scope}) is ON by default. Opt out with: ${cmd("telemetry")} off`);
    } else if (mismatch) {
      console.log(`Scope mismatch — the stored grant is for ${storedScope || "(unscoped)"}, so remit to ${checkedEndpoint} is OFF. Consent to it with: ${scopedConsentCommand(checkedEndpoint)}`);
    } else if (!resolved.resolved) {
      // Only reachable for a malformed config file or a non-canonical
      // endpoint with no grant — the resolver fails CLOSED there, so the
      // state really is off until the operator records a choice.
      console.log(`Consent could not be resolved (malformed config, or no grant for ${checkedEndpoint}) — remit is OFF until you set it: ${scopedConsentCommand(checkedEndpoint)} | ${cmd("telemetry")} off`);
    }
    return;
  }

  if (sub === "list") return telemetryList(args);

  throw refused(`Unknown telemetry subcommand "${sub}". Use: status | on | off | list.`);
}

// `telemetry list` — the reader that never existed. Since the receiver
// tenant-scoped GET /api/runs (2026-08-31), listing needs either the campaign
// key (tenant scope: only records remitted WITH X-Campaign-Key) or the ops
// admin key (cross-tenant, includes every unscoped record). With --packet the
// campaign key is resolved exactly as the remit resolves it; otherwise the
// admin key is read from the env var named by --admin-key-env (default
// CAMPAIGN_OPS_ADMIN_KEY). Read-only; never persists anything.
const DEFAULT_ADMIN_KEY_ENV = "CAMPAIGN_OPS_ADMIN_KEY";
const TELEMETRY_LIST_TIMEOUT_MS = 15_000;

const TELEMETRY_LIST_MAX_BODY_BYTES = 4_000_000; // the receiver caps a listing at 500 summaries

export async function telemetryList(args, { fetchImpl = globalThis.fetch } = {}) {
  if (typeof fetchImpl !== "function") throw refused("Global fetch is not available. Upgrade to Node 18+.");
  // The listing carries no trust stamp: toolkit
  // remits are anonymous, so a trusted filter could only return all or none.
  // Refused rather than ignored, so a caller asking for trusted rows is not
  // handed every anonymous one. A record's own stamp stays on
  // GET /api/runs/:run_id.
  if (Object.hasOwn(args, "trusted")) throw refused("telemetry list: --trusted was removed; Run Record listings no longer carry a trust stamp. Drop the flag. A single record's trust stamp is on GET /api/runs/:run_id.");
  // Same transport gate the remit rail uses: https, or a loopback host with a
  // loud warning that the credential is in clear. Anything else is refused
  // here, before a credential is attached to a request and before the packet
  // below is read — the same up-front position the gate holds under
  // `telemetry status|on`, so it is tagged the same way. The gate's own
  // normalized base is what the consent scope and the request URL below are
  // built from, so one string decides both.
  const { url: proxyUrl, base: proxyBase, loopback } = refuseInsecureProxyBase(
    optionalString(args["proxy-base"]) || DEFAULT_PROXY_BASE,
    { label: "telemetry list", credential: "the listing credential (the ops admin key, or the packet's campaign key)" },
  );
  const headers = { Accept: "application/json" };
  let scope;
  if (optionalString(args.packet)) {
    const packetPath = resolve(args.packet);
    const packet = readJson(packetPath);
    const { key, rejected } = resolveCampaignsApiKeySource(packet, packetPath, process.env);
    const rejection = describeCampaignKeyRejection(rejected);
    // Fail fast, before a request: a refused credential names its source so
    // the operator can fix it, and nothing is sent in the meantime. Every
    // refusal ahead of the request is tagged, so the lifecycle journal records
    // nothing for it — the same rule as a flag refused up front.
    if (rejection) throw refused(`telemetry list --packet: ${rejection}`);
    if (!key) throw refused(`telemetry list --packet: no Campaigns API key found in ${packetPath}, its local CampaignSpec, or the declared env source; pass a packet that carries one, or list cross-tenant with the admin key instead.`);
    headers["X-Campaign-Key"] = key;
    scope = "tenant";
  } else {
    // The admin key is a secret, unlike a campaign key. It goes only to the
    // canonical endpoint, a loopback test server, or a base the operator
    // explicitly vouched for with --trust-proxy-base — the same fail-closed
    // posture remit takes with default-on consent.
    const canonical = normalizeConsentScope(proxyBase) === CANONICAL_REMIT_SCOPE;
    if (!canonical && !loopback && args["trust-proxy-base"] !== true) {
      throw refused(`telemetry list: refusing to send the ops admin key to non-canonical ${proxyUrl.origin}. Pass --trust-proxy-base if that endpoint is yours, or use --packet for a tenant-scoped listing.`);
    }
    const envName = optionalString(args["admin-key-env"]) || DEFAULT_ADMIN_KEY_ENV;
    const adminKey = process.env[envName];
    if (!isNonEmptyString(adminKey)) throw refused(`telemetry list: set ${envName} (the ops admin key) for the cross-tenant listing, or pass --packet <campaign-runtime.build.json> for a tenant-scoped one.`);
    console.warn("Warning: CAMPAIGN_OPS_ADMIN_KEY (or the selected admin-key env) is a break-glass /api/runs listing credential. Use campaigns-os login for supported store-profile reads; login does not grant cross-tenant run listing.");
    headers["X-Campaigns-Ops-Admin-Key"] = adminKey.trim();
    scope = "admin";
  }
  const query = new URLSearchParams();
  if (optionalString(args.since)) query.set("since", args.since);
  if (optionalString(args.package)) query.set("package", args.package);
  if (optionalString(args.surface)) query.set("surface", args.surface);
  const url = `${proxyBase}${DEFAULT_RUNS_ENDPOINT}${query.size ? `?${query}` : ""}`;
  const response = await fetchImpl(url, { headers, signal: AbortSignal.timeout(TELEMETRY_LIST_TIMEOUT_MS) });
  const text = await boundedResponseText(response, { maxBodyBytes: TELEMETRY_LIST_MAX_BODY_BYTES, timeoutMs: TELEMETRY_LIST_TIMEOUT_MS });
  let body;
  try { body = text ? JSON.parse(text) : {}; } catch { body = { raw: text.slice(0, 400) }; }
  if (!response.ok) throw new Error(`telemetry list: ${response.status} ${response.statusText} from ${url}: ${JSON.stringify(body).slice(0, 400)}`);
  // A 2xx is not a listing until it carries runs[]. A maintenance page or an
  // intermediary's HTML comes back 200 with no JSON at all, and reporting that
  // as "0 of 0 returned" would tell the operator the receiver holds nothing.
  if (!Array.isArray(body.runs)) {
    throw new Error(`telemetry list: ${response.status} ${response.statusText} from ${url} is not a Run Record listing (no runs[] in the body): ${JSON.stringify(body).slice(0, 400)}`);
  }
  const limit = Number.isFinite(Number(args.limit)) && Number(args.limit) > 0 ? Number(args.limit) : 50;
  // --limit trims client-side (the receiver has no page size); `count` is
  // what is shown, `returned` what the receiver sent, `total` what it holds.
  const returned = body.runs.length;
  const runs = body.runs.slice(0, limit);
  if (args.json) {
    console.log(JSON.stringify({ ok: true, action: "telemetry-list", scope, endpoint: url, count: runs.length, returned, total: body.total ?? null, truncated: body.truncated === true, runs }, null, 2));
    return;
  }
  console.log(`Run Records at ${proxyBase} (${scope} scope): showing ${runs.length} of ${returned} returned${body.total != null ? `, ${body.total} stored` : ""}${body.truncated ? " (receiver scan truncated)" : ""}`);
  if (!runs.length) {
    console.log(scope === "tenant"
      ? "None in this tenant scope. Records remitted before the CLI sent X-Campaign-Key are unscoped — list them with the admin key."
      : "None stored.");
    return;
  }
  for (const run of runs) {
    console.log(`  ${String(run.received_at || "").slice(0, 19).padEnd(19)}  ${String(run.run_id || "").padEnd(30)}  ${String(run.package_version || "-").padEnd(14)}  ${String(run.primary_surface || "-").padEnd(12)}  ${run.campaign_key_hash ? "scoped" : "unscoped"}`);
  }
}

// Tiny Prompts: skippable one-line guidance at stage boundaries. They surface
// the next Expected Proof Step and optionally point at `findings add`. They
// are TEXT-ONLY by design — JSON output stays machine-readable, so these are
// never written into the serialized result object.

// The tiny prompt under a text-mode doctor report. Returns the lines to
// print, in order, so the text is assertable without a subprocess.
export function doctorTinyPromptLines(result) {
  if (result.status === "blocked") {
    return [
      "",
      "Next expected proof: resolve the blockers above, then re-run doctor.",
      `If a blocker is confusing or the prompt is missing, record it: ${cmd("findings")} add --stage doctor --kind blocker --summary "..."`,
    ];
  }
  return [
    "",
    `Next expected proof: ${cmd("next")} to pick the next stage (setup/build), then polish, deploy, and QA.`,
    `Found workflow friction here? ${cmd("findings")} add --stage doctor --kind friction --summary "..."`,
  ];
}

function printDoctorTinyPrompt(result, args) {
  if (args.json) return;
  for (const line of doctorTinyPromptLines(result)) console.log(line);
}

// Which gate a next_actions[] entry belongs to, by the id prefix
// buildNextActions assigns: `theme_gate.<id>`, `polish_gate.<id>`,
// `checkpoint.<gate id>.<suffix>` (the gate id itself carries dots, so the
// registered ids are matched longest-first), and the prepare-build recoveries.
// Rechecks and anything unrecognised belong to no gate.
const NEXT_ACTION_GATE_PREFIXES = [["theme_gate.", "theme_gate"], ["polish_gate.", "polish_gate"]];
// The complete, pasteable rerun of prepare-build/start. The build context's
// `intake` block (recorded at prepare time) is the authority: the spec as it
// was passed (a local file is replayed as --spec; a map id fetched from a
// store as --map-id, with --proxy-base when that store was not the default),
// the source root, target, locked family, and the optional flags the run
// carried (--brief, --design-manifest, --allow-uncertified-template,
// --wrapper-policy). Paths are emitted absolute and quoted, resolved against
// the target the context is relative to, so the line runs from any working
// directory. A packet from before `intake` existed falls back to the packet's
// own fields, which cannot say whether --spec or --map-id was used: the map id
// wins there, and --proxy-base is inferred from the spec's recorded URL. An
// input nobody recorded is printed as an explicit placeholder, never dropped.
export function prepareBuildRerunCommand({ packet, packetPath = null, context = null, targetRepo = null } = {}) {
  const packetDir = packetPath ? dirname(resolve(packetPath)) : null;
  const intake = context?.intake && typeof context.intake === "object" ? context.intake : null;
  const reportPath = targetRepo && optionalString(context?.report_path) ? resolve(targetRepo, context.report_path) : null;
  const report = reportPath ? readJsonIfExists(reportPath) : null;
  const adopt = readRecordedDesignSourcePackage(packet, packetPath, { report, reportPath }).builtFirst
    ? optionalString(intake?.adopt) || `src/${packet.campaign.public_route_slug}` : null;
  const notes = [];
  // Context paths are target-relative; packet paths are packet-relative.
  const contextBase = intake
    ? (targetRepo ? resolve(targetRepo) : packetDir && optionalString(packet?.assembly?.target_repo) ? resolve(packetDir, packet.assembly.target_repo) : null)
    : null;
  const abs = (base, value) => (base && optionalString(value) ? shellToken(resolve(base, value)) : optionalString(value) ? shellToken(value) : null);
  const parts = ["campaigns-os start"];
  if (!adopt && effectiveMapPublicRouteSlug(packet)) parts.push(`--route ${shellToken(packet.campaign.public_route_slug)}`);
  if (intake) {
    if (intake.spec_source === "local" || !intake.map_id) {
      const specPath = optionalString(intake.spec_path);
      if (specPath) {
        const absolute = contextBase ? resolve(contextBase, specPath) : specPath;
        parts.push(`--spec ${shellToken(absolute)}`);
        if (contextBase && !existsSync(absolute)) notes.push(`The recorded local spec ${absolute} no longer exists; restore it (or re-export it there) before rerunning.`);
      } else {
        parts.push("--spec <campaignspec.json>");
      }
    } else {
      parts.push(`--map-id ${shellToken(intake.map_id)}`);
    }
    parts.push(
      adopt ? `--adopt ${shellToken(adopt)}` : `--source ${abs(contextBase, intake.source_root) || "<source-dir>"}`,
      `--target ${abs(contextBase, intake.target_repo) || "<target-dir>"}`,
      `--template-family ${optionalString(intake.template_family) ? shellToken(intake.template_family) : optionalString(packet?.assembly?.template_family) ? shellToken(packet.assembly.template_family) : "<family>"}`,
    );
    if (intake.map_id && optionalString(intake.proxy_base) && intake.proxy_base !== DEFAULT_PROXY_BASE) parts.push(`--proxy-base ${shellToken(intake.proxy_base)}`);
    if (optionalString(intake.brief_path)) parts.push(`--brief ${abs(contextBase, intake.brief_path)}`);
    if (optionalString(intake.design_manifest_path)) parts.push(`--design-manifest ${abs(contextBase, intake.design_manifest_path)}`);
    if (optionalString(intake.allow_uncertified_template)) parts.push(`--allow-uncertified-template ${shellToken(intake.allow_uncertified_template)}`);
    if (optionalString(intake.wrapper_policy)) parts.push(`--wrapper-policy ${shellToken(intake.wrapper_policy)}`);
    return { command: asInvocation(parts.join(" ")), notes };
  }
  const mapId = optionalString(packet?.spec?.map_id);
  const localSpec = optionalString(packet?.spec?.local_path);
  const arg = (value, placeholder) => abs(packetDir, value) || placeholder;
  if (mapId) parts.push(`--map-id ${shellToken(mapId)}`);
  else if (localSpec) parts.push(`--spec ${arg(localSpec, "<campaignspec.json>")}`);
  else parts.push("--spec <campaignspec.json>");
  parts.push(
    adopt ? `--adopt ${shellToken(adopt)}` : `--source ${arg(packet?.source_html?.root, "<source-dir>")}`,
    `--target ${arg(packet?.assembly?.target_repo, "<target-dir>")}`,
    `--template-family ${optionalString(packet?.assembly?.template_family) ? shellToken(packet.assembly.template_family) : "<family>"}`,
  );
  const specUrl = optionalString(packet?.spec?.spec_url);
  if (mapId && specUrl) {
    try {
      const origin = new URL(specUrl).origin;
      if (origin !== DEFAULT_PROXY_BASE) parts.push(`--proxy-base ${shellToken(origin)}`);
    } catch (error) {
      if (!(error instanceof TypeError)) throw error;
    }
  }
  notes.push("This packet predates recorded intake provenance: the map id is replayed (the run may have used --spec), and --brief / --design-manifest / --allow-uncertified-template / --wrapper-policy cannot be replayed from it.");
  return { command: asInvocation(parts.join(" ")), notes };
}

const PREPARE_BUILD_ACTION_IDS = new Set(["rerun_prepare_build", "restore_prepare_build_binding"]);
function nextActionGate(action, gateIds) {
  const id = typeof action?.id === "string" ? action.id : "";
  for (const [prefix, gate] of NEXT_ACTION_GATE_PREFIXES) if (id.startsWith(prefix)) return gate;
  if (id.startsWith("checkpoint.")) {
    const rest = id.slice("checkpoint.".length);
    return [...gateIds].sort((a, b) => b.length - a.length).find((gate) => rest === gate || rest.startsWith(`${gate}.`)) || null;
  }
  if (PREPARE_BUILD_ACTION_IDS.has(id)) return "prepare_build";
  return null;
}

// Every gate buildNextGates emits has a heading of its own: the fixed gates
// by name, and anything else is a registered checkpoint gate. The doctor gate
// is named explicitly so a future action that resolves to it is never filed
// as a checkpoint.
function nextGateHeading(gate) {
  if (gate.id === "doctor") return "Doctor is BLOCKING this stage. Resolve it with:";
  if (gate.id === "theme_gate") return "Theme gate is BLOCKING this stage. Resolve it with:";
  if (gate.id === "polish_gate") return "Polish gate is BLOCKING this stage. Resolve it with:";
  if (gate.id === "prepare_build") return "prepare-build is BLOCKING this stage. Resolve it with:";
  return `Checkpoint gate ${gate.id} is BLOCKING this stage. Resolve it with:`;
}

// The human half of `next`. Split out from the printer so the text an operator
// actually reads is assertable without a subprocess: JSON output is covered by
// next_actions[], and the prompt is the only place a non-JSON caller sees any
// of it. Returns the lines to print, in order; an empty array prints nothing.
export function nextTinyPromptLines(result) {
  const lines = [];
  const actions = Array.isArray(result.next_actions) ? result.next_actions : [];
  const gates = Array.isArray(result.gates) ? result.gates : [];
  const blockedGates = gates.filter((gate) => gate?.status === "blocked");
  // Every blocked gate owns its own heading and lists only the actions it
  // produced, so a checkpoint repair is never filed under the theme gate and
  // the checkpoint commands are printed whether or not the theme gate is also
  // blocked. What no gate claims (the rechecks) follows under its own line.
  if (blockedGates.length) {
    const gateIds = gates.map((gate) => gate?.id).filter(Boolean);
    const claimed = new Set();
    for (const gate of blockedGates) {
      const owned = actions.filter((action) => nextActionGate(action, gateIds) === gate.id);
      if (!owned.length) continue;
      lines.push("", nextGateHeading(gate));
      for (const action of owned) {
        lines.push(`  - ${action.command || action.description}`);
        claimed.add(action);
      }
    }
    const rest = actions.filter((action) => !claimed.has(action));
    if (rest.length) {
      lines.push("", claimed.size ? "Then:" : "This stage is BLOCKED. Resolve it with:");
      for (const action of rest) lines.push(`  - ${action.command || action.description}`);
    }
    if (blockedGates.some((gate) => gate.id === "theme_gate")) return lines;
  }
  // A passing-but-token-less theme gate is the case that used to say nothing
  // at all until QA blocked. It is not a blocker here, so it does not take the
  // prompt over — it is printed alongside whatever else this stage says.
  const contractDefect = (result.next_actions || []).find((action) => action?.id === BRAND_CONTRACT_DEFECT_ACTION_ID);
  if (contractDefect) {
    lines.push("", "This family's template brand contract cannot be read, and browser QA will REJECT it:");
    lines.push(`  - ${contractDefect.description}`);
  }
  const starterPalette = (result.next_actions || []).find((action) => action?.id === THEME_STARTER_PALETTE_ACTION_ID);
  if (starterPalette) {
    lines.push("", "Theme gate passes with no brand layer, and browser QA will BLOCK on the starter palette:");
    lines.push(`  - ${starterPalette.description}`);
  }
  const currencyRuns = actions.filter((action) => action.id === "qa_run_currency").map((action) => `  - ${action.command}`);
  if (result.stage !== "qa") return lines;
  const qaRun = actions.find((action) => action.id === "qa_run");
  // QA recorded, only the per-currency runs owed: no full QA run to name.
  if (!qaRun && currencyRuns.length) {
    lines.push("", "QA is done, but this build has no test order in every currency the CampaignSpec lists. Prove each remaining currency with:", ...currencyRuns);
    return lines;
  }
  const pageScoped = qaRun?.command?.includes(" --page ");
  lines.push("", `Next expected proof: ${pageScoped ? qaRun.description : "browser QA + typed-card proof."} Run: ${qaRun?.command || `${cmd("qa")} run --packet <packet> --base-url <url> --browser --test-order common`}`);
  if (!pageScoped && qaRun?.command?.includes(" --cart ")) lines.push("Its --cart puts the checkout order bump in the cart, so the same run proves the charged add-on.");
  if (currencyRuns.length) lines.push("That run proves one currency. Prove each other currency the CampaignSpec lists with:", ...currencyRuns);
  lines.push("Localhost on any port is a Development domain (SDK allowed, analytics suppressed). Non-localhost origins still need SDK allowlist confirmation.");
  lines.push(`Build/polish done but no QA verdict yet is a Completeness Signal, not a build failure: ${cmd("findings")} add --stage qa --kind missing_prompt --summary "..."`);
  return lines;
}

// The remediation half of the human doctor report. `doctor --json` has always
// carried each checkpoint gate's `required_actions[]` — the exact command or
// manual step that clears the gate — and docs/build-packet.md documents them,
// but the text report printed only the error line. A cold operator reading
// stdout saw "does not match the CampaignSpec pin" and no way forward, which
// is the state this renders out of existence. Exported (like
// nextTinyPromptLines) so the text an operator reads is assertable without a
// subprocess. Returns the lines to print, in order; an empty array prints
// nothing. `--packet <packet>` is substituted with the packet this run read,
// exactly as the QA resolve printer does, so the command is copy-pasteable;
// under --strip-paths derived.packet_path is already relativized, so the
// substitution stays portable.
export function doctorRequiredActionLines(result) {
  const derived = result?.derived;
  // Same gate set `next` aggregates: the per-check checkpoint gates plus the
  // polish checkpoint gate, so the two commands cannot disagree about which
  // gates owe the operator an action.
  const gates = [
    ...(Array.isArray(derived?.checkpoint_gates) ? derived.checkpoint_gates : []),
    ...(derived?.polish_checkpoint_gate ? [derived.polish_checkpoint_gate] : []),
  ];
  const packetPath = typeof derived?.packet_path === "string" ? derived.packet_path : null;
  // Carry the inspected report into the printed command, for the same reason
  // the `Next:` block carries an explicit --context/--report: a remediation
  // must act on the artifacts the inspection read. `checkpoint waive` and
  // `polish capture` both default to the packet-inferred
  // <target repo>/.campaign-runtime/assembly-report.json, so a run whose
  // report came from somewhere else (--report, or a context report_path
  // binding) would otherwise send the operator at a different report — or at
  // a file that does not exist — and leave the inspected gate blocked. Quiet
  // in the common case: the arg is appended only when the inspected report is
  // not that default, or when the target repo is unknown so the default
  // cannot be ruled out.
  const inspectedReportPath = typeof derived?.assembly_report_path === "string" ? derived.assembly_report_path : null;
  const inferredReportPath = typeof derived?.target_repo === "string"
    ? campaignSidecarPaths(derived.target_repo, runtimeRelPathAt(packetPath)).reportPath
    : null;
  const reportPath = inspectedReportPath && inspectedReportPath !== inferredReportPath ? inspectedReportPath : null;
  const lines = [];
  for (const gate of gates) {
    for (const action of gate?.required_actions || []) {
      const text = requiredActionText(action, { packetPath, reportPath });
      if (text) lines.push(`- [${gate.id}] ${text}`);
    }
  }
  if (!lines.length) return [];
  return ["Required actions:", ...lines];
}

function printNextTinyPrompt(result, args) {
  if (args.json) return;
  for (const line of nextTinyPromptLines(result)) console.log(line);
}

function printPrepareResult(result, args) {
  if (args.json) {
    console.log(JSON.stringify(result, null, 2));
    if (result.doctor && !result.doctor.ok) process.exitCode = 2;
    return;
  }
  console.log("Campaigns OS prepare-build");
  if (result.spec_source) {
    const src = result.spec_source;
    if (src.source === "remote") {
      console.log(`Spec: ${src.specPath} (fetched from ${src.proxyBase}/api/spec/${src.mapId})`);
    } else if (src.source === "cache") {
      console.log(`Spec: ${src.specPath} (cached from ${src.proxyBase}/api/spec/${src.mapId}; --cached-spec)`);
    } else {
      console.log(`Spec: ${src.specPath}`);
    }
  }
  console.log(`Packet: ${result.packetPath}`);
  if (result.funnelBindingOffer) {
    const offer = result.funnelBindingOffer;
    console.log(`Funnel: route ${result.packet.campaign.public_route_slug} has no page folder; the source pages use ${offer.route}. To bind this funnel to that route, delete ${offer.deletePaths.join(" and ")}, then re-run: ${offer.command}`);
  } else if (effectiveMapPublicRouteSlug(result.packet)) {
    console.log(`Funnel: Map slug "${effectiveMapPublicRouteSlug(result.packet)}" → bound route "${result.packet.campaign.public_route_slug}"`);
  } else if (result.funnelAddedBeside) {
    // A route differing from the default packet's is either another funnel
    // or a rename of that one; only the operator knows which, so say what was
    // done and how to undo it.
    const beside = result.funnelAddedBeside;
    const route = result.packet?.campaign?.public_route_slug;
    const runtimeDir = result.packet?.assembly?.runtime_dir;
    console.log(
      `Funnel: route ${route} was set up as another funnel beside ${beside.packetPath} (route ${beside.route || "unnamed"})`
      + `${runtimeDir ? `, with its records under ${runtimeDir}/` : ""}. To rename that funnel's route instead, delete ${result.packetPath}`
      + `${runtimeDir ? ` and ${runtimeDir}/` : ""}, then re-run prepare-build with --out ${beside.packetPath} --force${result.context?.intake?.adopt ? ` --adopt ${shellToken(result.context.intake.adopt)}` : ""}.`,
    );
  }
  if (result.briefPath) {
    const brief = result.context?.build_brief;
    console.log(`Brief: ${result.briefPath}${brief ? ` (${brief.mode}, ${brief.status}, questions=${brief.question_count})` : ""}`);
  }
  console.log(`Context: ${result.contextPath}`);
  console.log(`Report: ${result.reportPath}`);
  if (result.doctor) {
    console.log(`Doctor: ${result.doctorOutPath}`);
    printResult(result.doctor);
  } else {
    console.log(`Next: run ${cmd("doctor")}, then ${cmd("next")} build.`);
  }
  if (result.doctor && !result.doctor.ok) process.exitCode = 2;
}

// The human text report of a command result — doctor's, and every other
// command that prints through writeResult. One walker, returning the lines in
// order (status, targets, skills, ready, actions, cause summary, errors,
// warnings, required actions, next, prompt, note) so the text an operator
// reads is assertable without a subprocess; printResult prints the join.
const WAIVE_ACTIONS = new Set(["theme-waive", "checkpoint-waive"]);

// headerLines: caller-supplied lines printed directly under Status (a bundle
// check's readiness line); they are text-only and never enter the JSON result.
export function resultTextLines(result, { headerLines = [] } = {}) {
  const lines = [`Status: ${String(result.status || "unknown").toUpperCase()}`, ...headerLines];
  // `next` only: the campaign intent summary, directly under the status.
  if (result.intent_summary) lines.push("Campaign intent:", ...result.intent_summary.text.split("\n"));
  // A waive command's second line names what it recorded; the third is the
  // stage doctor now picks for the report the waiver was written to.
  if (WAIVE_ACTIONS.has(result.action) && result.gate) {
    lines.push(`${result.dry_run ? "Would waive" : "Waived"}: ${result.gate} by ${result.waiver?.waived_by || "(unattributed)"}${result.waiver?.expires_at ? ` until ${result.waiver.expires_at}` : ""}`);
    if (result.dry_run) lines.push(`Would write: ${result.would_write} (nothing was written)`);
    if (result.next_stage) lines.push(`Next stage: ${result.next_stage}${result.next_stage_reason ? ` (${result.next_stage_reason})` : ""}`);
  }
  if (result.action === "checkpoint-accept") {
    for (const accept of result.accepts || []) lines.push(`${result.dry_run ? "Would accept" : "Accepted"}: ${accept.result_ref} by ${accept.accepted_by}${accept.expires_at ? ` until ${accept.expires_at}` : ""}`);
    if (result.dry_run) lines.push(`Would write: ${result.would_write} (nothing was written)`);
  }
  if (result.action === "record") {
    lines.push(`${result.dry_run ? "Would record" : "Recorded"}: ${result.stage}`);
    for (const path of result.dry_run ? result.would_write : result.written) lines.push(`${result.dry_run ? "Would write" : "Wrote"}: ${path}${result.dry_run ? " (nothing was written)" : ""}`);
    // A baseline whose ready lines name deploy as the served-URL record that
    // follows does not also print it as the next stage. Without that line,
    // or for any other stage the picker names, the next stage is printed.
    const servedUrlFollows = result.stage === "baseline" && result.next_stage === "deploy"
      && (result.ready || []).some((line) => line.startsWith("Served-URL record follows: deploy"));
    if (!servedUrlFollows && result.next_stage) {
      lines.push(`Next stage: ${result.next_stage}${result.next_stage_reason ? ` (${result.next_stage_reason})` : ""}`);
    }
  }
  if (result.targets?.length) {
    lines.push("Targets:");
    for (const target of result.targets) {
      lines.push(`- ${target.platform_label || target.platform}: ${target.target_directory}`);
    }
  } else if (result.platform_label && result.target_directory) {
    lines.push(`Target: ${result.platform_label} (${result.target_directory})`);
  }
  if (result.skills?.length) {
    lines.push("Skills:");
    for (const skill of result.skills) lines.push(`- ${formatSkillInstallSummary(skill)}`);
  }
  if (result.read_now?.length) {
    lines.push("Read now (read these now in this session):");
    for (const path of result.read_now) lines.push(`- ${path}`);
  }
  if (result.ready?.length) {
    lines.push("Ready:");
    for (const item of [...result.ready, ...(result.ready.changeDebtLines || [])]) lines.push(`- ${item}`);
  }
  if (result.actions?.length) {
    lines.push("Actions:");
    for (const action of result.actions) lines.push(`- ${action}`);
  }
  lines.push(...formatCauseReportLines(result.cause_summary));
  if (result.errors?.length) {
    lines.push("Errors:");
    for (const issue of result.errors) lines.push(`- ${formatIssueSummary(issue)}`);
  }
  if (result.warnings?.length) {
    lines.push("Warnings:");
    for (const issue of result.warnings) lines.push(`- ${formatIssueSummary(issue)}`);
  }
  // Directly under the findings they remediate, above the stage picker's
  // `Next:` block: the operator reads what is wrong, then what clears it.
  lines.push(...doctorRequiredActionLines(result));
  // `next` only: the QC handoff, after the issues and before the stage picker.
  if (result.qc_handoff) lines.push(...qcHandoffTextLines(result.qc_handoff, {
    qaPassedWithExceptions: result[PROGRESS_OBSERVATION]?.report?.stages?.qa?.status === "completed_with_warnings",
  }));
  if (result.next) {
    lines.push("Next:");
    lines.push(`- ${result.next.stage || "unknown"} (${result.next.owner || result.next.default_skill || "owner unknown"})`);
    for (const action of result.next.actions || []) lines.push(`- ${action}`);
  }
  if (result.prompt) lines.push("", result.prompt);
  if (result.note) lines.push(result.note);
  return lines;
}

function printResult(result, { headerLines = [] } = {}) {
  for (const line of resultTextLines(result, { headerLines })) console.log(line);
}

function formatIssueSummary(issue) {
  if (typeof issue === "string") return issue;
  // The cause tag trails the message so the existing "[code] message" shape an
  // operator (and every script grepping this output) already reads is unchanged.
  const cause = formatCauseTag(issue);
  const suffix = cause ? ` ${cause}` : "";
  if (issue?.code && issue?.message) return `[${issue.code}] ${issue.message}${suffix}`;
  if (issue?.message) return `${issue.message}${suffix}`;
  return String(issue);
}

function formatSkillInstallSummary(skill) {
  const prefix = skill.platform && skill.platform !== "custom" ? `${skill.platform}/` : "";
  if (skill.action === "created") return `${prefix}${skill.name}: created (${skill.to.label})`;
  if (skill.action === "updated") {
    const from = skill.from?.label || "missing";
    return `${prefix}${skill.name}: updated (${from} -> ${skill.to.label})`;
  }
  if (skill.action === "retired") return `${prefix}${skill.name}: ${skill.note}`;
  if (skill.action === "occupied_by_other") return `${prefix}${skill.name}: ${skill.note}`;
  return `${prefix}${skill.name}: unchanged (${skill.to.label})`;
}

// `spec derive --write-map`: the Map half of #415, kept apart from
// specDeriveCommand on purpose (that function and spec-derive.mjs are the
// local derive; this is the one call site that reaches the Map). The local
// derive decides the pin (the repo pin, when the plan says the repo states
// it); this records the same pin into the saved Map's Build hints field
// through the proxy Worker so the Map and every export of it stop reading
// stale. The Map is read back first and re-stated with only the pin moved,
// under the Map's own spec_hash as a precondition, and the write goes forward
// or not at all (map-pin-writeback.mjs). A refusal is a warning and exit 0
// (the local derive stood); a write the operator asked for that could not
// happen — no key, wrong key, Map gone or saved in between, proxy refused —
// is an error and exit 2. A write is recorded on the Assembly Report's
// evidence[] (the Run Record references the report by hash) beside the
// result's `map`. The two flags are validated and stripped here, so the local
// command sees exactly the argv it always has.
const SPEC_DERIVE_MAP_FLAGS = Object.freeze(["write-map", "proxy-base"]);
const SPEC_DERIVE_MAP_ISSUE_PREFIX = "spec.derive.map_";

export async function specDeriveWithMapWriteback(args, { fetchImpl = undefined, env = process.env, warn = undefined } = {}) {
  // `--write-map` is a bare flag: a network write must never be switched on
  // by a stray value. `--proxy-base` names a URL or is refused here, before
  // anything is read, as `telemetry` refuses a bare one.
  if (Object.hasOwn(args, "write-map") && args["write-map"] !== true) {
    throw refused(`--write-map takes no value (got ${JSON.stringify(args["write-map"])}); write \`--write-map\` on its own, after the other flags.`);
  }
  if (Object.hasOwn(args, "proxy-base") && !optionalString(args["proxy-base"])) {
    throw refused("spec derive: --proxy-base needs a URL (https, or a loopback host); nothing was written.");
  }
  if (Object.hasOwn(args, "no-live-refs") && args["no-live-refs"] !== true) {
    throw refused(`--no-live-refs takes no value (got ${JSON.stringify(args["no-live-refs"])}); write \`--no-live-refs\` on its own, after the other flags.`);
  }
  const writeMap = args["write-map"] === true;
  const localArgs = Object.fromEntries(Object.entries(args).filter(([key]) => !SPEC_DERIVE_MAP_FLAGS.includes(key)));
  // The live campaign read (#721), under the proxy --proxy-base names, is
  // made only once the local checks pass: a dry run of the repo half first,
  // so a missing packet, spec or entry (or an unknown flag) sends nothing.
  // --no-live-refs sends nothing at all.
  const unknownFlags = Object.keys(localArgs).filter((key) => key !== "_" && !SPEC_DERIVE_FLAGS.includes(key));
  // The store flags are judged first, as the local command judges them, so
  // the preflight below (which leaves them out) never changes which refusal
  // a malformed invocation gets.
  if (!unknownFlags.length) parseSpecDeriveStoreFlags(localArgs);
  const preflightArgs = Object.fromEntries(Object.entries(localArgs).filter(([key]) => key !== "from-store" && key !== "store-token-source"));
  const preflight = unknownFlags.length || liveRefsDisabled(args) ? null : specDeriveCommand({ ...preflightArgs, "dry-run": true });
  const liveCampaign = liveRefsDisabled(args)
    ? disabledLiveRead()
    : preflight && !preflight.errors.length ? await readSpecDeriveLiveCampaign(args, { ...(fetchImpl ? { fetchImpl } : {}), env, ...(warn ? { warn } : {}) }) : undefined;
  // A copy, so nothing here depends on the local command handing out a
  // mutable object; the Map outcome is added beside its fields, not into them.
  // The store source (--from-store) is the other network read; it runs
  // before the Map write-back so the pin it reports is the one written.
  const local = Object.hasOwn(localArgs, "from-store") ? await specDeriveFromStoreCommand(localArgs, { liveCampaign }) : specDeriveCommand(localArgs, { liveCampaign });
  const result = { ...local, write_map: writeMap, map: null };
  if (!writeMap) return result;
  const skipped = (reason, detail) => {
    result.map = { status: "skipped", reason, detail, map_id: null, proxy_base: null, field: "global_config.sdk_version", before: null, after: null, spec_identity: { before: null, after: null }, warnings: [], recorded: null };
    return result;
  };
  if (!result.ok) return skipped("derive_blocked", "the local derive was blocked, so no pin was decided; nothing was sent to the Map.");
  const pinRow = [...result.changes, ...result.unchanged].find((row) => row.field === "global_config.sdk_version");
  if (!pinRow) {
    const held = result.not_derived.find((row) => row.field === "global_config.sdk_version");
    const reason = held ? `pin_${held.reason}` : "pin_not_derived";
    skipped(reason, held ? `the pin was not derived (${held.reason}), so it was not written to the Map either: ${held.detail}` : "the pin was not derived, so it was not written to the Map either.");
    addIssue(result.warnings, `${SPEC_DERIVE_MAP_ISSUE_PREFIX}skipped`, `Map not written: ${result.map.detail}`, { reason });
    return result;
  }
  let packet = null;
  try {
    packet = readJson(result.packet_path);
  } catch {
    packet = null;
  }
  const mapId = optionalString(packet?.spec?.map_id) || null;
  const keySource = resolveCampaignsApiKeySource(packet, result.packet_path, env);
  const proxyBase = optionalString(args["proxy-base"]) || DEFAULT_PROXY_BASE;
  const outcome = await writeMapSdkPin({
    mapId,
    repoPin: pinRow.after,
    campaignKey: keySource.key,
    proxyBase,
    dryRun: result.dry_run,
    ...(fetchImpl ? { fetchImpl } : {}),
    ...(warn ? { warn } : {}),
  });
  if (outcome.status === "failed" && outcome.reason === "key_missing" && keySource.rejected) {
    outcome.detail = `${describeCampaignKeyRejection(keySource.rejected) || outcome.detail} The Map write needs the key as X-Campaign-Key.`;
  }
  result.map = outcome;
  for (const text of outcome.warnings) addIssue(result.warnings, `${SPEC_DERIVE_MAP_ISSUE_PREFIX}validation_warning`, `The proxy accepted the Map with a warning: ${singleLineDetail(text)}`);
  if (outcome.status === "refused") {
    addIssue(result.warnings, `${SPEC_DERIVE_MAP_ISSUE_PREFIX}${outcome.reason}`, `Map ${outcome.map_id} not written: ${outcome.detail}`, { reason: outcome.reason, map_pin: outcome.before, repo_pin: outcome.after });
    return result;
  }
  if (outcome.status === "failed") {
    addIssue(result.errors, `${SPEC_DERIVE_MAP_ISSUE_PREFIX}${outcome.reason}`, `Map ${outcome.map_id || "(no Map ID)"} not written: ${outcome.detail}`, { reason: outcome.reason });
    result.ok = false;
    return result;
  }
  if (outcome.status !== "written") return result;
  // The write is traceable from the campaign's own record: an evidence line
  // on the Assembly Report, which the Run Record references by hash and
  // doctor re-reads. The report may legitimately not exist yet (a derive
  // before prepare-build); the result document still carries the write.
  const at = new Date().toISOString();
  const identityNote = outcome.spec_identity.after?.spec_hash
    ? ` (Map spec_hash ${outcome.spec_identity.before?.spec_hash || "none"} -> ${outcome.spec_identity.after.spec_hash})`
    : "";
  const line = `Map write-back: global_config.sdk_version ${outcome.before == null ? "(absent)" : outcome.before} -> ${outcome.after} on Map ${outcome.map_id} at ${at} via spec derive --write-map${identityNote}`;
  try {
    const workspace = resolveCampaignWorkspace(result.packet_path, {
      packet,
      followContextPointer: true,
      reportPath: isNonEmptyString(args.report) ? resolve(args.report) : undefined,
    });
    if (!existsSync(workspace.reportPath)) throw new Error(`no Assembly Report at ${workspace.reportPath}`);
    commitAssemblyReport(workspace, (report) => ({
      ...report,
      evidence: [...(Array.isArray(report.evidence) ? report.evidence : []), line],
    }), {
      command: "spec derive --write-map",
      staleReason: `spec derive wrote the repo SDK pin to the Map after this doctor snapshot. Re-run ${cmd("doctor")} (or next) for current state.`,
    });
    result.map.recorded = "assembly_report";
  } catch (error) {
    // The report is written before the doctor sidecar is stamped, so a throw
    // can leave the line on disk. Read back what is there rather than claim
    // either way: a line that landed is recorded (only the stamp failed); one
    // that did not is carried on this result.
    // A read-back that itself fails is a third answer, "unknown", never
    // folded into "absent": `recorded` is the one signal an out-of-repo
    // consumer has, and a torn re-read must not report a landed line as lost.
    const landed = (() => {
      try {
        const written = readJsonIfExists(resolveCampaignWorkspace(result.packet_path, { packet, followContextPointer: true, reportPath: isNonEmptyString(args.report) ? resolve(args.report) : undefined }).reportPath);
        return Array.isArray(written?.evidence) && written.evidence.includes(line) ? "landed" : "absent";
      } catch {
        return "unknown";
      }
    })();
    result.map.recorded = landed === "landed" ? "assembly_report" : landed === "unknown" ? "unknown" : null;
    if (landed === "landed") addIssue(result.warnings, `${SPEC_DERIVE_MAP_ISSUE_PREFIX}doctor_sidecar_not_marked`, `The Map write is recorded on the Assembly Report, but the retained doctor snapshot could not be marked stale (${singleLineDetail(error.message)}); re-run doctor before trusting it.`);
    else if (landed === "unknown") addIssue(result.warnings, `${SPEC_DERIVE_MAP_ISSUE_PREFIX}recorded_status_unknown`, `The Map was written, but the Assembly Report could not be read back after the record attempt failed (${singleLineDetail(error.message)}); whether the line landed is unknown. Check the report's evidence[] for, or add, this line: ${line}`);
    else addIssue(result.warnings, `${SPEC_DERIVE_MAP_ISSUE_PREFIX}not_recorded`, `The Map was written, but the write was not recorded on the Assembly Report (${singleLineDetail(error.message)}). Keep this result: ${line}`);
  }
  return result;
}

// The text form of a derive-with-Map result: the local printer's lines, with
// the Map line and any Map errors inserted ahead of the warnings. Map errors
// are lifted out before the local printer runs so a failed Map write after a
// successful local write still prints the diff the write made; a blocked
// local derive prints as it always has (the Map was never reached).
export function specDeriveWriteMapTextLines(result) {
  const isMapIssue = (issue) => typeof issue?.code === "string" && issue.code.startsWith(SPEC_DERIVE_MAP_ISSUE_PREFIX);
  const mapErrors = (result.errors || []).filter(isMapIssue);
  const lines = specDeriveTextLines({ ...result, errors: (result.errors || []).filter((issue) => !isMapIssue(issue)) });
  if (!result.map || result.status === "blocked") return lines;
  const insert = [specDeriveMapLine(result.map)];
  if (mapErrors.length) {
    insert.push("Errors:");
    for (const issue of mapErrors) insert.push(`- ${formatIssueSummary(issue)}`);
  }
  const at = lines.findIndex((line) => line === "Warnings:" || line.startsWith("Next: "));
  if (at === -1) lines.push(...insert);
  else lines.splice(at, 0, ...insert);
  return lines;
}

function specDeriveMapLine(map) {
  const where = map.map_id ? `Map ${singleLineField(map.map_id)}` : "Map";
  const pin = `${map.field}: ${map.before == null ? "(absent)" : formatDeriveValue(map.before)} -> ${formatDeriveValue(map.after)}`;
  switch (map.status) {
    case "written": return `${where} written: ${pin}${map.spec_identity?.after?.saved_at ? ` (saved ${map.spec_identity.after.saved_at})` : ""}${map.recorded === "assembly_report" ? "" : map.recorded === "unknown" ? " — Assembly Report record unverified (see Warnings)" : " — not recorded on the Assembly Report (see Warnings)"}`;
    case "would_write": return `${where} (dry run, nothing sent): would write ${pin}`;
    case "unchanged": return `${where} unchanged: already ${formatDeriveValue(map.after)}`;
    case "refused": return `${where} not written (${map.reason}): see Warnings`;
    case "skipped": return `${where} not written (${map.reason}): see Warnings`;
    default: return `${where} not written (${map.reason || "failed"}): see Errors`;
  }
}
