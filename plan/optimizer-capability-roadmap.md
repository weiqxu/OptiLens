# OptiLens evolution: optimizer capability comparison

Date: 2026-10-31
Status: Proposed roadmap; no release dates committed

## Product objective

Evolve OptiLens from a rule experiment viewer into an evidence-backed optimizer
capability reference. Users should be able to browse a pinned engine without
installing it, understand its transformations, compare semantic variants across
engines, and investigate useful capability gaps.

The initial engine scope is Calcite, StarRocks and Trafodion Lite. "All rules"
means complete accounting within a declared source/version/build scope, not a
claim about every release or all databases. Trafodion Lite support must not be
reported as support in upstream Trafodion, or vice versa.

A runnable example is one evidence source. Its absence, an unavailable runtime,
a failed adapter request, or a no-match result does not establish a missing
optimizer capability. Raw rule counts do not measure comparative capability.

## Starting point and preserved behavior

The application has Query Lab, Plan Lab, Rule Explorer, Assistant, fixed source
inventories, JSON rule cases and a bounded common verifier. The current report
set has 135 passing Calcite cases, three passing Trafodion cases (including
candidate replay), and 88 skipped StarRocks cases because its runtime was not
available for that verification. These are historical build-specific results,
not permanent claims about future builds or exhaustive rule coverage.

Preserve existing experiments, candidate selection, replay, record compatibility,
source attribution, input limits and report invalidation. Native-to-editor export
remains an independent limitation; browsing and comparison must not depend on it.

## Information model

Keep these dimensions independent:

| Dimension | Meaning |
| --- | --- |
| Inventory | Which source artifacts, registered rules, rewrite passes and unmapped entries were found within the declared scope |
| Capability | A semantic transformation and a precisely defined variant |
| Implementation | One or more native rules, helpers, compiler passes or rule compositions that may implement a variant |
| Support extent | Supported for the stated conditions, partial, unknown, or explicitly unsupported within the stated scope |
| Evidence | Reviewed source analysis, upstream test expectations, observed local transformations, or external semantic/performance results |
| Experiment readiness | Runtime installation, adapter support, metadata requirements and case availability |
| Activation | Whether the implementation is enabled and reachable in the relevant compiler/planner configuration |

Do not collapse these into a single supported/unsupported flag. A useful matrix
cell might read "Source confirmed / partial / requires uniqueness metadata".
A rule may be implemented but disabled in the default pipeline. An upstream test
file is evidence of test intent until its execution has been independently
recorded. An illustrative transformation is explanatory content, not execution
evidence or proof of semantic equivalence.

Plan new versioned JSON resources alongside the existing case library:

- `capabilities`: engine-independent definitions and semantic variants.
- `implementations`: many-to-many engine/rule/pass-to-variant mappings.
- `evidence`: versioned source, test, observation and review references.
- `inventory-manifests`: extraction scope, registrations, exclusions and unresolved entries.
- `comparisons`: reviewed assessments and investigation findings, referencing evidence.

IDs must be stable and distinct for capabilities, variants, native rules, cases,
reports and source fragments. Mappings must support multiple rules per capability
and multiple capabilities per rule. Reuse case/report identities rather than
copying a `verified` flag into capability JSON.

## Milestone 1: browse every catalog entry without a runtime

Implementation note (2026-10-31): the first offline browsing increment is
implemented in [Offline Rule Explorer](offline-rule-browser.md). It separates
browsing and execution eligibility, indexes pinned sources for all current
catalog entries, and adds five explicitly illustrative patterns. Comprehensive
explanations, semantic dependency mapping and capability inventory audits remain
subsequent work; no capability-completeness claim is made.

Deliver an offline-capable Rule Explorer. Query Lab and Plan Lab keep execution
restrictions; the explorer lists uninstalled databases as selectable, with an
explicit runtime label. Source fragments bundled with OptiLens are available
without a network connection; external links remain optional references.

Show every catalog entry, including unavailable implementations and unmapped
enumerations. Separate logical transformations, scalar rewrites, physical
implementations, property enforcers, whole-tree passes and unresolved entries.
Preserve the engine's native classification alongside the common classification.

Each detail page shows version, native ID, implementation location, source and
known prerequisites. It can show an illustrative before/after graph, an upstream
test expectation, and a locally verified case as separately labelled evidence.
Missing explanations are explicit documentation gaps, not reasons to hide rules.

Acceptance:

- All three engine catalogs can be selected with native runtime variables unset.
- Catalog entries never disappear because installation or case coverage is missing.
- The source identity, evidence type and experiment readiness are visible separately.
- Running remains disabled where required, with an actionable reason.
- Existing Lab execution and Verified report semantics remain unchanged.

## Milestone 2: establish a complete inventory and common capability vocabulary

Audit current inventory boundaries before claiming completeness. Enumerate source
implementations, registrations and configurations, compiler preparation passes,
scalar helpers, and relevant upstream tests. Account for entries outside the
current rule abstraction; do not manufacture executable rules from enum names.
Generated manifests identify covered paths, excluded paths, conditional build
features, unresolved registrations and extraction failures.

Define transformation families: predicate movement, projection pruning, join
simplification and elimination, join reordering, aggregation, subquery and
correlation rewrites, set operations, expression simplification, ordering/limits,
constraint-based rewrites, partition pruning, materialized views and distribution.
Keep physical implementation and enforcement families in separate comparison views.

Define variants using precise operator/expression patterns and preconditions:
join type, NULL behavior, duplicate semantics, aggregate filters, uniqueness,
foreign keys, ordering/distribution requirements, determinism and error behavior.
Use engine-independent graphs to explain the intended transformation; retain
native plans as evidence rather than forcing them into an allegedly lossless IR.

Acceptance:

- Every discovered inventory entry is classified, mapped, or explicitly unresolved.
- A source/version scope manifest exists for each engine, with completeness limits.
- The JSON schema rejects dangling references, invalid variants and incompatible versions.
- A reviewed initial set of 30-50 valuable capability variants establishes the vocabulary.
- The remaining inventory has a visible mapping backlog; the initial set is not called exhaustive.

## Milestone 3: map implementations and build the comparison workbench

Map the initial variants across all three engines, then expand until every
inventoried transformation/pass has a reviewed mapping or an unresolved status.
A mapping records source fragments, relevant helpers, pipeline stage, activation
conditions, metadata dependencies, variant boundaries and review status.

Add a comparison page: choose engines/versions, filter transformation families,
and inspect a capability-by-engine matrix. Cells expand to applicability,
native implementation paths, source citations, upstream test references, cases
and observation reports. Support reverse navigation from a native rule to all
mapped capabilities. Distinguish capability coverage from variant coverage and
case execution coverage; never rank engines by raw implementation counts.

Review high-value families first: outer-join simplification, join elimination,
filter movement, aggregate movement, DISTINCT elimination, decorrelation and
ordering elimination. This prioritizes annotation work without hiding the rest
of the inventory or abandoning complete accounting.

Acceptance:

- One capability can map to a rule combination or a preparation pass.
- Different engine rule names can be compared under the same semantic variant.
- Partial support and unknown support are visibly different.
- Every positive comparison assertion links to evidence for the selected version.
- Matrix entries with no runtime can still expose reviewed source evidence.

## Milestone 4: add comparable experiments and richer verification

Extend JSON cases with references to capability variants and explicit engine
bindings. A shared logical scenario may have different SQL dialects, native
preparation, schemas or metadata setup per engine. Compare the intended semantic
transformation, not identical SQL strings or native plan text.

Preserve preparation, target-rule candidates, final plan adoption and replay as
different observations. Allow multiple cases and boundary/negative cases per
variant. The explorer must expose case selection instead of assuming one example
per rule. Add the metadata fixtures needed for uniqueness, constraints,
statistics and traits as explicit adapter capabilities and recorded inputs.

Verification reports add source/mapping/fixture identity and a declared evidence
level. A failed build is an adapter failure; no-match is an observation, not an
unsupported verdict. Truncated or stale evidence cannot support stronger claims.
Do not treat an expected no-change case as a verified transformation.

Where feasible, introduce a separate semantic-checking layer for small fixtures
covering NULLs, duplicates, empty inputs, outer joins and ordering/limits. It must
state its operator/type coverage and limitations. Native row execution is not
added to the core product merely to increase rule coverage. External correctness
results may be imported with provenance and their trust level displayed.

Acceptance:

- Selected variants have engine-specific positive and boundary cases.
- Reports distinguish construction, target changes, selected candidates and final adoption.
- Candidate paths are explicit and replay/version mismatches fail visibly.
- Every missing fixture/runtime is reported separately from optimizer support.
- Old observations expire when inputs, fixtures, mappings or execution identities change.

## Milestone 5: produce useful, defensible gap investigations

Turn matrix unknowns and partial variants into investigation records. Record the
candidate gap, version/configuration scope, related implementations, source paths
reviewed, metadata/environment dependencies and attempted experiments.

Use the following conclusions conservatively:

- Source confirmed: a reviewed implementation exists for the stated conditions.
- Execution confirmed: a relevant run demonstrates the stated transformation.
- Partial: a bounded subset is supported, with the missing variants identified.
- Not found in the audited scope: no implementation was found; investigation remains open.
- Explicitly unsupported: direct, reviewed evidence establishes a limitation in the stated scope.

A source search with no result, different final plans, failed cases or cost-based
rejection do not independently prove absence. Check binding/normalization, helper
rewrites, rule compositions, activation settings and metadata before proposing
an optimizer change.

Prioritize investigations using query-pattern relevance, semantic coverage,
potential work reduction and implementation/validation cost. Mark relevance as
user-supplied or workload-derived. Potential benefit is a hypothesis until measured.
Generate an exportable report with evidence links, uncertainty, suggested test
fixtures and a proposed implementation entry point.

Acceptance:

- Every proposed gap is scoped and has a review trail and an uncertainty statement.
- Users can distinguish a missing optimizer feature from missing OptiLens integration.
- No numerical score implies measured performance without benchmark evidence.
- At least one investigation is completed end-to-end before automated gap ranking ships.

## Milestone 6: sustain coverage, versions and additional engines

Add repeatable source extraction, inventory diffs and mapping review queues for
new engine versions. Version-to-version comparisons show added, removed and
changed variants, with stale mappings and evidence excluded from current claims.

An additional engine first provides a pinned inventory/source package and scope
manifest, then reviewed capability mappings, and finally an optional execution
adapter. Browsing and comparison must not require implementing a worker first.

Assistant may retrieve evidence, suggest mappings, identify inconsistencies and
prepare investigation drafts. Model output remains unreviewed until checked;
it cannot grant Verified status or assert that another engine lacks a feature.
Preserve source licenses and provenance in redistributed indexes and exports.

Keep performance experiments as a separate, optional external evidence workflow:
record datasets, engine settings, statistics, hardware and measured results.
OptiLens continues to compile/inspect rather than execute arbitrary user queries.

Acceptance:

- Engine upgrades produce explicit inventory/mapping/evidence diffs.
- Old reports remain inspectable with their original version and trust labels.
- A new engine can ship useful browsing without an executable adapter.
- Automated suggestions cannot silently become reviewed capability claims.

## Delivery sequence and progress measures

The main dependency path is milestones 1 -> 2 -> 3 -> 4 -> 5. Inventory breadth
and source enrichment can progress while detailed mappings/cases are added.
Milestone 6's provenance and version fields begin in milestone 2; automation and
additional-engine rollout follow a proven comparison workflow.

The first release should complete milestone 1 and define a small, reviewed
vocabulary pilot from milestone 2. The next release should deliver the first
usable matrix and per-cell evidence. Run a cross-engine pilot on approximately
ten variants to measure source-review and case-authoring effort before promising
calendar dates or scaling the entire mapping backlog.

Track separate denominators:

- Inventory accounting: covered registrations/passes versus discovered entries in scope.
- Documentation: entries with readable source, explanation and illustrative patterns.
- Mapping: reviewed variants and explicitly unresolved entries, per engine/version.
- Evidence: source-confirmed and execution-confirmed variants, reported separately.
- Readiness: cases runnable in the configured environment and reasons for unavailable cases.
- Investigations: reviewed partial/unknown variants, resolved findings and remaining uncertainty.

Do not count a successful build, a selectable rule, an illustrative graph, or a
rule registration as a verified optimizer transformation. Do not count adapter
lowerings as upstream native optimization rules.

## Immediate next implementation

1. Split database browsing availability from execution availability.
2. Enrich Rule Explorer with independent inventory, evidence and readiness states.
3. Add illustrative pattern/source/test sections without requiring a runnable case.
4. Publish source scope manifests and a first ten-variant mapping pilot.
5. Use the pilot to finalize capability JSON, evidence review rules and matrix UX.

Related plans: [JSON examples and verification](json-example-verification.md),
[Plan Lab](plan-lab.md), [Assistant](assistant.md), and
[Trafodion adapter](trafodion-native-adapter.md).
