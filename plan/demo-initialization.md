# Explicit demo prerequisites

A demonstration may initialize documented prerequisites before constructing its
input. OptiLens keeps this setup separate from rule execution: declared metadata
and session variables configure the environment, while an ordered rule program
can prepare the native input shape in separately recorded stages. Only actual
changes from the target rule satisfy its verification expectation.

## Supported initialization

Requests may supply `options.initialization` in SQL or manual-plan mode. It is
optional; historical records without it retain their previous defaults.

| Engine | Initialization | Scope |
| --- | --- | --- |
| Calcite | `tableMaxRowCounts` | Explicit upper bounds for tables in the request schema |
| StarRocks | `sessionVariables` | Two boolean session variables from the allowlist below |
| Trafodion | None yet | Nonempty metadata/session initialization is rejected |

`/api/catalog` and `/api/plan-capabilities` expose the initialization capabilities.

Calcite example:

```json
{
  "matchLimit": 10,
  "initialization": {
    "tableMaxRowCounts": { "empty_demo": 0 }
  }
}
```

A maximum row count is a declared bound, not an estimated or measured row count.
Zero explicitly declares that the demonstration table is empty. Calcite receives
this declaration through its native `BuiltInMetadata.MaxRowCount.Handler` table
interface. `PruneEmptyRules.EMPTY_TABLE_INSTANCE` can then produce empty Values;
without rules, setup retains the original TableScan. Bounds must be whole,
finite numbers from zero to 1,000,000,000,000. Unknown table names and duplicate
names differing only in case are rejected. No bound is inferred for other tables.

StarRocks example:

```json
{
  "matchLimit": 2,
  "initialization": {
    "sessionVariables": {
      "enable_rewrite_or_to_union_all_join": true
    }
  }
}
```

The worker sets the actual native session variable before input construction.
The allowlist is:

- `enable_rewrite_or_to_union_all_join`
- `enable_cbo_derive_range_join_predicate`

Each value may explicitly be true or false. Enabling a flag does not guarantee
a match: the rule's operator, expression, metadata and planner-phase prerequisites
still apply. For example, range-join derivation can also require column statistics;
this feature does not invent them. Initialization belongs to a fresh request
session and does not change global engine defaults.

## Display, editing and reproduction

Rule Explorer lists the initialization under **Preparation and execution
settings**, before the ordered preparation/target rules. Stage comparisons and
local events keep their existing identities; initialization is not a synthetic
rule event and does not contribute to coverage.

**Try in Query lab** loads the full input, including the editable **Prerequisite
initialization (JSON)** field under execution settings. **Try in Plan lab** keeps
initialization in the request JSON and displays a summary beside the rule program.
Edit the full Plan Lab JSON to change it. Canvas edits and match-limit changes
preserve it. Query Lab includes it in Assistant context; both Lab handoff paths,
run records, downloads and reruns retain it. As with all imported records, saved
initialization does not verify an imported record's claimed execution provenance.

The built-in cases demonstrate an explicitly empty Calcite table and a StarRocks
OR join with its required switch enabled. Tests also cover disabled controls,
rule-free construction, invalid/cross-engine settings and request isolation.
Case hashes include initialization; validator and execution identity changes
expire older proof. Run the common verifier before claiming coverage:

```sh
OPTILENS_STARROCKS_HOME=/path/to/starrocks-runtime \
OPTILENS_TRAFODION_HOME=/path/to/trafodion-runtime \
java -cp target/optilens.jar dev.optilens.CaseVerifier \
  --database all --require-runtime --output target/initialization-reports
```

Copy successful reports into `src/main/resources/examples/reports/`, rebuild,
and regenerate the complete worklist. Browser verification is available through
`OPTILENS_TEST_URL=http://127.0.0.1:PORT npm run test:initialization`.

## Boundaries and extension

This is an explicit prerequisite mechanism, not arbitrary startup code. It does
not run initialization SQL, shell commands, storage services or user queries.
Unknown properties, unsupported session variables and settings for another engine
are rejected. It does not yet create materialized views, indexes, populated
partitions, JDBC conventions, streaming catalogs or custom table functions.

Future prerequisites should add typed, bounded fields, engine-specific native
initialization, capability declarations and a fixture that preserves setup in
records and Lab handoff. Each addition needs a positive native witness and a
control showing what happens when the prerequisite is absent or disabled.
Preparation must never silently run other optimization rules to manufacture a
target match. Ordinary planner preparation rules remain explicit earlier stages;
the target stage index excludes their effects from the verification count.
