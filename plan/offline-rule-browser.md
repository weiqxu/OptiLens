# Offline Rule Explorer

## Implemented scope

Rule Explorer can select every catalogued database without installing its
optimizer runtime. Query Lab and Plan Lab continue to disable unavailable
runtimes. Selecting an unavailable engine never creates optimizer jobs.

The detail view separates catalog identity, case/report evidence, and execution
readiness. Unmapped enum entries remain visible and are labelled as references,
not executable implementations. Prerequisites are not evidence of missing
optimizer capabilities. This release does not introduce a cross-engine support
matrix or claim complete semantic coverage of the upstream source tree.

## Sources and evidence

`GET /api/rules/{ruleId}?database={database}` returns a read-only catalog detail,
source file identities, source line counts, available illustrative patterns and
upstream test references. It looks up catalog entries without applying the
execution eligibility check. Unknown rule IDs are rejected.

`GET /api/rule-sources/{fileId}:{startLine}` returns at most 100 lines from the
bundled source index. It never reads caller-supplied filesystem paths or fetches
external URLs. The viewer shows file, pinned version/commit, checksum and line
numbers, with previous/next navigation. Selection changes invalidate outstanding
source responses. Source viewing does not require configuring Assistant.

The existing Calcite/StarRocks source archive is reused. Trafodion's supplement
contains the two inventoried implementation files and four rule/base headers or
implementations from the exact rule-inventory commit. Upstream notice and Apache
license text are preserved inside the archive. The source baseline may differ
from an installed native worker's adapted build and is labelled independently.

Regenerate the supplement with:

```sh
python3 adapters/trafodion/build-source-index.py /path/to/Trafodion-Lite
```

The generator reads the pinned Git objects, checks the inventory's source hashes,
and emits a deterministic ZIP. Current mapping tests cover 227 Calcite catalog
entries (including five convenience groups), 282 StarRocks entries and 66
Trafodion entries. The explorer omits the five convenience groups from its rule
list. Mapping a source file is not proof that an entry has a runnable rule or
that all semantic dependencies have been indexed.

Illustrative diagrams are project-owned JSON in
`src/main/resources/rule-browser/illustrations.json`. Each pattern names its
applicable catalog entries and contains schematic before/after snapshots and
explicit semantic assumptions. They are always labelled illustrative and never
contribute to Verified status. Five starter patterns describe constant folding,
filter merging, filter/project movement, inner join commutation with restored
output order, and a single-input UNION ALL. Other entries explicitly show that
no illustrative pattern is documented yet.

StarRocks upstream test paths come from the pinned source inventory; they are
external references and are not fetched or claimed as executed by browsing.
Missing test references mean incomplete indexing, not an absence of upstream
tests. Locally verified cases retain their existing report/version semantics.

## Validation

Run Maven tests and formatting checks, `npm test`, and browser checks:

```sh
npm run test:rules
npm run test:database-options
npm run test:offline-rules
```

The offline browser check requires both `OPTILENS_STARROCKS_HOME` and
`OPTILENS_TRAFODION_HOME` to be unset in the server environment. It blocks external
HTTPS requests, reads Java/C++ source, browses unavailable enum entries, pages
source lines and confirms no native optimizer jobs were submitted. Existing
runtime selector tests continue to assert Lab restrictions independently.

Next work follows [the capability roadmap](optimizer-capability-roadmap.md):
source-scope manifests, reviewed capability vocabulary and a small cross-engine
mapping pilot. No unsupported or missing capability should be inferred from the
runtime, example or source-index state introduced here.
