# Reasons and next steps for unverified rules

Rule Explorer shows **Why this rule is not Verified** between the evidence summary
and pinned source. It lists current reasons and next steps for every entry lacking
a verified transformation example. It remains available without a native runtime.
A current verified example hides the warning, even when an older audit recorded
failed fixtures. Missing verification never implies missing engine capability.

## Sources and precedence

`GET /api/rules/{id}?database=...` includes a read-only `verification` object with
`status`, `reasons`, `nextActions`, `note`, and optional `diagnostics`.

- Current case/report status is authoritative: a case can be unverified, stale,
  skipped, failed, verified-no-change, or verified. A negative control is not a
  positive transformation witness. Fresh failed/skipped cases include their actual
  report reason; obsolete case hashes are not presented as current errors.
- Catalog execution requirements explain missing configuration and distinguish
  unmapped enum references from executable implementations.
- `rule-browser/verification-guidance.json` provides documented prerequisites and
  follow-up actions for particular entries. Generic guidance covers other rules.
  Suggestions can require adapter extensions; they are not promises that an
  initializer already exists or that it guarantees a target match.
- Historical native probes come from the campaign audits, independently of current
  proof. Their details are collapsed under **Historical diagnostics · not a new
  run**. At most three error samples are displayed, each bounded and explicitly
  marked if truncated. Old samples do not establish the failure branch of an
  arbitrary current input.

Examples include native constructor mappings, GLOBAL versus INIT/LOCAL limit
phases, selected partition metadata, collation traits, table adapters, and shared
Trafodion sort-fixture aborts. A shared abort is an unresolved preparation/native
failure until its stage and stack trace have been investigated. Property rewrites
may also require richer snapshots instead of relying on textual plan changes.
The historical `matchingFixtures` count represents fixtures with attempts, not
proof that native `check()` succeeded.

## Behavior and maintenance

Selecting a different rule clears old explanations and diagnostic samples before
loading new details. Existing selection revision checks prevent late responses
from replacing a newer selection. Loading failures offer retry/report actions;
they do not revoke an already verified example. Text and errors are rendered as
text, never executable HTML. The reason/action layout stacks on narrow screens.
Browsing the guidance never constructs a native plan or submits an optimizer job.

Add reviewed prerequisites to the JSON resource, preserving the distinction
between a general prerequisite and an observed rejection branch. Tests check that
all listed IDs exist in the catalog and every unverified entry has reasons and
next actions. Updating explanatory guidance does not alter optimizer execution
or grant verification; the existing common verifier and reports remain the proof
source. Relevant checks:

```sh
mvn spotless:apply test -Dtest=RuleVerificationGuidanceTest,RuleVerificationAuditTest,RuleBrowserTest
OPTILENS_TEST_URL=http://127.0.0.1:PORT npm run test:verification-guidance
```
