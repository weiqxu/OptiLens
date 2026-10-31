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
