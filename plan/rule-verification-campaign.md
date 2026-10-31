# Rule verification campaign

## Objective and stage policy

Account for every catalog entry in the three pinned engines and obtain as many
real target-rule transformations as the available native environment and fixtures
allow. Commit each completed stage separately, with explicit remaining blockers.
Never convert source indexing, attempted matches, no-change cases, adapter
lowerings or enum references into verified transformation evidence.

## Stages

0. Preserve offline browsing implementation: committed as `a70679b`.
1. Generate a complete per-rule triage ledger, keeping runtime, case and
   configuration blockers independent. Priorities are catalog/name heuristics,
   not a claim of reviewed semantic capability mapping.
2. Install pinned native runtimes and execute existing cases; retain failures
   rather than marking them verified.
3. Add targeted Calcite fixtures, including logical/physical conversion cases
   where an authentic native rule can run in the controlled planner.
4. Expand Trafodion and StarRocks native cases, recording actual changed candidates
   and configuration/environment failures.
5. Regenerate complete reports and the ledger; run regression tests and publish
   exact per-rule blockers for the remaining entries.

The campaign does not require a false 100% number. Unmapped enum entries have no
executable target, and external connectors, materialized views, table functions,
statistics or conventions may require additional adapter capabilities.

## Ledger

```sh
java -cp target/optilens.jar dev.optilens.RuleVerificationAudit target/rule-verification-worklist.json
```

The ledger records every non-group catalog entry: 222 Calcite, 282 StarRocks
(including 20 unmapped enum references), and 66 Trafodion entries. It includes
case IDs, current report state, independent blockers, next actions and source
locations. Generate it with the same runtime environment variables used for the
verification campaign. Snapshot files are historical triage, not permanent
support claims; rerun the exporter after cases/reports/runtimes change.

## Stage 2 result

Installed the checksum-pinned StarRocks 4.0.14 FE runtime and compiled its native
adapter. All 88 existing cases passed the common isolated-worker verifier with
real target changes. The bundled report replaces the earlier skipped evidence;
remaining StarRocks entries are not promoted. Runtime files stay in the local
cache, outside version control.

## Stage 3 result

Added 23 native Calcite physical conversion witnesses (158 total Calcite cases),
all passed in isolated workers. Logical stages use Hep; physical stages register
only the selected rule in the node's owning Volcano planner. Physical candidate
events are observable even when the planner retains the logical root. These are
compile-only candidate proofs, not executable-plan or cost-improvement claims.
The allowlist is explicit; conversions lacking a genuine witness remain disabled.
The two Bindables set-op IDs are aliases, not two different transformations.

## Stage 4 result

Trafodion now has 20 passing cases for 19 distinct rule IDs (previously 3 cases
for 2 rules), including the existing multi-step replay case. Eleven new SQL
witnesses observe the full native optimizer; six manual witnesses observe only
the selected native rule. The Values witnesses exposed a missing bridge encoding;
raw editable rows are now translated to typed native literals, retaining NULL,
precision and scale. The original plan document is unchanged.

The native campaign tried 23 SQL shapes and 1,168 independent manual requests.
`src/main/resources/verification/trafodion-campaign-audit.json` retains per-rule
probe outcomes and build provenance. Probes alone never grant verification.
`adapters/trafodion/audit-fixtures.json` retains all 46 inputs. Reproduce a probe:

```sh
OPTILENS_TRAFODION_HOME=/path/to/runtime python3 adapters/trafodion/audit.py \
  --fixture values --rule Trafodion.PhysicalTupleListRule --output target/native-probe.json
```

Omit filters to probe the whole corpus/catalog. No-candidate results and errors
are scoped to these inputs and environment, not proof that an engine lacks a
transformation. SQL rules are observed within full search; manual rules run
independently. Candidate generation does not certify compatibility or adoption.

## Stage 5 result

The complete StarRocks implementation audit used 277 fixtures across all 262
registered implementation classes, retaining 88 witnessed, 104 no-observable-
change, 58 no-match, 9 environment-or-fixture and 3 configuration outcomes. The
20 unmapped enum references are tracked separately. This historical audit is in
`src/main/resources/verification/starrocks-campaign-audit.json`; regenerate with
`adapters/starrocks/audit.sh`. It does not replace current common-verifier reports.

Targeted manual predicates add `ArithmeticCommutativeRule` and
`ConvertToEqualForNullRule`, for 90 cases. The arithmetic input preserves an
addition inside a comparison; the join input preserves equality OR both sides
IS NULL. SQL normalization can otherwise remove these patterns before tracing.
The audit's earlier no-change status is scoped to its original fixture corpus.

## Remaining work and interpretation

Every catalog entry remains browsable even without a verified example. The latest
ledger attaches native diagnostic outcomes independently of current verification;
an old audit cannot upgrade a rule, invalidate a newer successful case, or prove
that an optimizer lacks the capability. Different rule IDs can be aliases, rule
families or phase-specific implementations. Compare reviewed transformation
capabilities rather than raw rule counts.

Calcite's six enabled rules without witnesses need distinct prerequisites:

- `AGGREGATE_JOIN_TRANSPOSE`: a query/metadata combination that changes the
  default variant, separately from the already verified extended variant.
- `COERCE_INPUTS`: a native child row type requiring coercion; the manual builder
  rejects ill-typed set inputs before tracing. Do not bypass that validation.
- `FILTER_TABLE_FUNCTION_TRANSPOSE`: an actual table function with column mapping.
- `MATCH`: a MATCH_RECOGNIZE input for which the rule changes structure; an
  equivalent copy is not a transformation witness.
- `SORT_REMOVE`: collation traits and a planner phase demonstrating redundant sort
  removal; mere absence of ordering in a fixture is insufficient.
- `EMPTY_TABLE_INSTANCE`: explicit zero-row metadata. Schema-only tables do not
  imply empty tables.

Other Calcite gaps include real adapter tables for scan pushdown/physical scan,
registered materializations/star schemas, streaming metadata, MEASURE/spatial
inputs, JDBC conventions and physical prerequisites. Table modifications remain
outside the read-only query product. Do not invent rows/statistics or executable
physical plans to promote these rules.

Remaining StarRocks rules include external connector scans, materialized views,
statistics/constraints, session-gated rewrites and phase-specific physical trees.
Some scalar patterns are normalized before SQL tracing. Use well-typed manual
expressions where possible; do not manufacture invalid input to exercise casts.
Three parameterized rewrite classes need explicit configuration; 20 enum-only
entries need mapping to real implementations before an execution test exists.

Remaining Trafodion rules need additional native phases, required physical
properties, specialized plan shapes or metadata/services unavailable in this
Lite environment. Inspect each retained rule probe and its pinned implementation.
A native error is an unresolved fixture/environment issue until investigated,
not an unsupported-transformation claim. Keep candidate generation, plan adoption
and cost selection as separate evidence.
