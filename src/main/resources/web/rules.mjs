import { databaseOptions } from './database-options.mjs';
import { mountAssistant, highlightNode } from './assistant.mjs';
import { diffPlans, drawPlan, layoutPlan } from './graph.mjs';
const $ = (id) => document.getElementById(id);
const text = (id, value) => {
  $(id).textContent = value;
};
const counted = (n, label) => `${n} ${label}${n === 1 ? '' : 's'}`;
let catalog,
  rules = [],
  examples = new Map(),
  coverage = new Map(),
  selected = null,
  job = null,
  revision = 0,
  startTimer;
let assistantSelectedResult = null;
let sourceFiles = [],
  sourceRevision = 0,
  sourceStart = 1;
const runs = new Map(),
  zoom = { before: 1, after: 1 };
async function api(path, options = {}) {
  const response = await fetch(path, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...options.headers },
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
  return data;
}
function displayName(rule) {
  const constant = rule.id.split('.').slice(1).join('.');
  return constant.includes('_')
    ? constant
        .toLowerCase()
        .replaceAll('_', ' ')
        .replace(/^./, (c) => c.toUpperCase())
    : rule.title;
}
function verified(ruleId) {
  return coverage.get(ruleId)?.status === 'verified';
}
function verifiedCount() {
  return rules.filter((rule) => verified(rule.id)).length;
}
function renderList() {
  const query = $('explorer-search').value.trim().toLowerCase(),
    category = $('explorer-category').value,
    onlyExamples = $('examples-only').checked;
  let visible = 0;
  for (const button of $('explorer-list').children) {
    const rule = rules.find((r) => r.id === button.dataset.rule);
    button.hidden = !(
      button.dataset.search.includes(query) &&
      (!category || rule.category === category) &&
      (!onlyExamples || verified(rule.id))
    );
    button.setAttribute('aria-pressed', String(rule.id === selected?.id));
    if (!button.hidden) visible++;
  }
  text('list-count', `${visible} of ${rules.length} rules · ${verifiedCount()} verified examples`);
  $('list-empty').hidden = visible > 0;
  const active = [...$('explorer-list').children].find(
    (button) => button.dataset.rule === selected?.id && !button.hidden,
  );
  if (active) {
    const list = $('explorer-list'),
      row = active.getBoundingClientRect(),
      bounds = list.getBoundingClientRect();
    if (row.top < bounds.top) list.scrollTop -= bounds.top - row.top;
    else if (row.bottom > bounds.bottom) list.scrollTop += row.bottom - bounds.bottom;
  }
}
function clearResult() {
  job = null;
  zoom.before = zoom.after = 1;
  $('example-result').hidden = true;
  for (const id of ['example-before', 'example-after', 'example-node-content'])
    $(id).replaceChildren();
  $('example-node').open = false;
}
function choose(rule) {
  clearTimeout(startTimer);
  const token = ++revision;
  selected = rule;
  clearResult();
  renderList();
  const url = new URL(location.href);
  url.searchParams.set('rule', rule.id);
  url.searchParams.set('database', catalog.database);
  history.replaceState(null, '', url);
  $('detail-empty').hidden = true;
  $('detail-content').hidden = false;
  text('detail-category', rule.category);
  text('detail-title', displayName(rule));
  text('detail-id', rule.id);
  text(
    'detail-availability',
    rule.category === 'Unmapped enum entries' ? 'Unmapped enum entry' : 'Catalogued rule',
  );
  text('detail-entry', rule.category);
  text('detail-version', `${catalog.database} · ${catalog.engineVersion} · Fixed source catalog`);
  text(
    'detail-evidence',
    verified(rule.id)
      ? 'Verified example'
      : examples.has(rule.id)
        ? `Example available · ${coverage.get(rule.id)?.status || 'unverified'}`
        : 'No execution example',
  );
  text(
    'detail-evidence-note',
    coverage.get(rule.id)?.reason || 'No transformation evidence is implied.',
  );
  text(
    'detail-runtime',
    catalog.runtime.available ? 'Runtime installed' : 'Runtime not installed · Browsing available',
  );
  text(
    'detail-execution',
    !catalog.runtime.available
      ? catalog.runtime.message
      : rule.runnable
        ? 'This rule is eligible for an experiment. Matching prerequisites still apply.'
        : rule.unavailableReason,
  );
  resetVerification(rule);
  loadDetails(rule, token);
  text('detail-description', rule.description);
  text('detail-conditions', rule.conditions);
  $('detail-source').href = rule.source;
  $('open-lab').textContent = 'Try in Query lab →';
  $('open-lab').hidden = !rule.runnable;
  $('open-lab').href = `/?database=${catalog.database}&rule=${encodeURIComponent(rule.id)}`;
  const example = examples.get(rule.id);
  $('example-section').hidden = !example;
  $('no-example').hidden = Boolean(example);
  if (!example) {
    text(
      'no-example-title',
      rule.runnable ? 'No verified example yet' : 'Additional environment required',
    );
    text(
      'no-example-note',
      coverage.get(rule.id)?.reason ||
        (rule.runnable
          ? 'This rule is in the catalog, but a reproducible example has not been added. Try it with your own SQL in Query lab. No transformation is implied.'
          : rule.unavailableReason + '. A runnable example is not available in this environment.'),
    );
    return;
  }
  const manual = example.input.inputMode === 'plan';
  $('open-lab').href =
    `/${manual ? 'plan-lab' : ''}?database=${catalog.database}&rule=${encodeURIComponent(rule.id)}`;
  $('open-lab').textContent = manual ? 'Try in Plan lab →' : 'Try in Query lab →';
  $('example-sql').setAttribute('aria-label', manual ? 'Manual plan JSON' : 'Example SQL');
  text('example-title', example.title);
  text('example-note', `${example.note} ${coverage.get(rule.id)?.reason || ''}`);
  text('example-sql', manual ? JSON.stringify(example.input.plan, null, 2) : example.input.sql);
  text('example-schema', JSON.stringify(example.input.schema, null, 2));
  $('example-program').replaceChildren(
    ...example.input.rules.map((id) => {
      const li = document.createElement('li');
      li.textContent = (id === example.id ? 'Target: ' : 'Preparation: ') + id;
      return li;
    }),
  );
  const options = example.input.options;
  $('example-initialization-section').hidden = !options?.initialization;
  text('example-initialization', JSON.stringify(options?.initialization || {}, null, 2));
  text(
    'example-settings',
    catalog.executionMode === 'native-search' && manual
      ? 'Native manual rule experiment. Only the current target rule generates candidates; no candidate is selected automatically. Open Plan lab to choose and replay. No query is executed.'
      : catalog.executionMode === 'native-search'
        ? `Full native SQL optimization. Selected rules filter observations. Up to ${Math.min(80, options?.matchLimit ?? 100)} candidate events are recorded across the search; no user query is executed.`
        : `Match limit per stage: ${options?.matchLimit ?? 100}. Input: ${manual ? 'hand-built logical plan; SQL conversion is bypassed' : `SQL; subquery expansion ${options?.expandSubqueries === false ? 'disabled, preserving subqueries for the target rule' : 'enabled'}`}. Planner time zone: UTC. A bounded demonstration does not imply a fixed point or a globally optimal plan.`,
  );
  $('rerun-example').disabled = true;
  if (!catalog.runtime.available || !rule.runnable) {
    setStatus(!catalog.runtime.available ? catalog.runtime.message : rule.unavailableReason);
    return;
  }
  setStatus('Preparing the example…');
  startTimer = setTimeout(() => showExample(example, token), 200);
}
function fillVerificationList(id, values) {
  $(id).replaceChildren(
    ...values.map((value) => {
      const li = document.createElement('li');
      li.textContent = value;
      return li;
    }),
  );
}
function resetVerification(rule) {
  $('verification-gap').hidden = verified(rule.id);
  $('verification-gap').setAttribute('aria-busy', 'true');
  fillVerificationList('verification-reasons', ['Loading current verification details…']);
  fillVerificationList('verification-actions', []);
  text('verification-note', '');
  $('verification-diagnostics').hidden = true;
  $('verification-diagnostics').open = false;
  text('verification-diagnostic-content', '');
  text('verification-diagnostic-note', '');
}
function renderVerification(rule, guidance) {
  $('verification-gap').setAttribute('aria-busy', 'false');
  $('verification-gap').hidden = verified(rule.id) && guidance?.status === 'verified';
  if ($('verification-gap').hidden) return;
  const reasons = guidance?.reasons?.length
    ? guidance.reasons
    : [
        coverage.get(rule.id)?.reason ||
          'No current verified target-rule change is recorded for this rule.',
      ];
  const actions = guidance?.nextActions?.length
    ? guidance.nextActions
    : [
        'Reload the catalog and inspect the current case verification report before rerunning the common verifier.',
      ];
  fillVerificationList('verification-reasons', reasons);
  fillVerificationList('verification-actions', actions);
  text(
    'verification-note',
    guidance?.note ||
      'Missing verification does not prove that the database lacks this transformation.',
  );
  $('verification-diagnostics').hidden = !guidance?.diagnostics;
  if (guidance?.diagnostics) {
    text('verification-diagnostic-note', guidance.diagnostics.authority);
    text('verification-diagnostic-content', JSON.stringify(guidance.diagnostics, null, 2));
  }
}
async function loadDetails(rule, token) {
  ++sourceRevision;
  sourceFiles = [];
  $('source-controls').hidden = true;
  text('source-code', '');
  text('source-status', 'Loading the bundled source index…');
  $('illustration-content').hidden = true;
  text('illustration-status', 'No illustrative pattern has been documented for this entry.');
  $('upstream-tests').replaceChildren();
  text(
    'upstream-test-note',
    'No upstream test references indexed for this rule. This does not mean the upstream project has no tests.',
  );
  try {
    const detail = await api(
      `/api/rules/${encodeURIComponent(rule.id)}?database=${catalog.database}`,
    );
    if (token !== revision) return;
    renderVerification(rule, detail.verification);
    sourceFiles = detail.sources;
    text('detail-entry', `${detail.entryKind} · ${rule.category}`);
    $('source-file').replaceChildren(
      ...sourceFiles.map(
        (source) => new Option(`${source.file.path} · ${source.role}`, source.file.id),
      ),
    );
    $('source-controls').hidden = !sourceFiles.length;
    text(
      'source-status',
      sourceFiles.length
        ? detail.sourceNote
        : 'Source is not bundled for this entry. The fixed-version external source link is available above; no local implementation is implied.',
    );
    if (sourceFiles.length) showSource(sourceFiles[0].startLine);
    if (detail.upstreamTests.length) {
      text(
        'upstream-test-note',
        'Source references only. These tests have not been executed by this browsing view.',
      );
      $('upstream-tests').replaceChildren(
        ...detail.upstreamTests.map((test) => {
          const li = document.createElement('li'),
            link = document.createElement('a');
          link.href = test.url;
          link.target = '_blank';
          link.rel = 'noopener noreferrer';
          link.textContent = test.path;
          li.append(link);
          return li;
        }),
      );
    }
    if (detail.illustration) {
      const pattern = detail.illustration;
      text(
        'illustration-status',
        'Illustrative pattern. It was not generated by running this rule.',
      );
      text('illustration-title', pattern.title);
      text('illustration-note', pattern.note);
      $('illustration-content').hidden = false;
      for (const side of ['before', 'after'])
        drawPlan($('illustration-' + side), pattern[side], new Map(), side, () => {}, 0.65);
    }
  } catch (error) {
    if (token === revision) {
      text('source-status', 'Unable to load source details: ' + error.message);
      renderVerification(rule, {
        status: coverage.get(rule.id)?.status || 'unverified',
        reasons: [
          coverage.get(rule.id)?.reason || 'Current verification details could not be loaded.',
          'Details request failed: ' + error.message,
        ],
        nextActions: [
          'Retry selecting this rule or reload the page. Consult the case verification report; a details failure is not a rule execution result.',
        ],
      });
    }
  }
}
async function showSource(start) {
  const source = sourceFiles.find((s) => s.file.id === $('source-file').value);
  if (!source) return;
  const token = ++sourceRevision;
  sourceStart = Math.max(1, Math.min(start, source.lineCount));
  $('source-previous').disabled = true;
  $('source-next').disabled = true;
  text('source-code', 'Loading source excerpt…');
  text(
    'source-identity',
    `${source.file.version} · ${source.file.commit} · SHA-256 ${source.file.sha256}`,
  );
  try {
    const excerpt = await api(
      '/api/rule-sources/' + encodeURIComponent(source.file.id + ':' + sourceStart),
    );
    if (token !== sourceRevision) return;
    text(
      'source-code',
      excerpt.text
        .split('\n')
        .map((line, index) => `${excerpt.startLine + index}  ${line}`)
        .join('\n'),
    );
    text('source-lines', `Lines ${excerpt.startLine}–${excerpt.endLine} of ${source.lineCount}`);
    $('source-previous').disabled = sourceStart <= 1;
    $('source-next').disabled = excerpt.endLine >= source.lineCount;
  } catch (error) {
    if (token === sourceRevision) text('source-code', error.message);
  }
}
$('source-file').onchange = () =>
  showSource(sourceFiles.find((s) => s.file.id === $('source-file').value)?.startLine || 1);
$('source-previous').onclick = () => showSource(sourceStart - 100);
$('source-next').onclick = () => showSource(sourceStart + 100);
function setStatus(message, error = false) {
  text('example-status', message);
  $('example-status').className = 'status' + (error ? ' error' : '');
}
async function execute(example) {
  const submitted = await api('/api/runs', { method: 'POST', body: JSON.stringify(example.input) });
  const deadline = Date.now() + 180000;
  while (Date.now() < deadline) {
    const result = await api(`/api/runs/${submitted.id}`);
    if (result.status === 'succeeded') return result;
    if (result.status === 'failed') throw new Error(result.error || 'The example failed.');
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error('The example is still pending. Check Recent runs in Query lab.');
}
async function showExample(example, token) {
  if (token !== revision) return;
  setStatus(`Running this rule in ${catalog.database}…`);
  let pending = runs.get(example.id);
  if (!pending) {
    pending = execute(example);
    runs.set(example.id, pending);
  }
  try {
    const result = await pending;
    if (token !== revision) return;
    job = result;
    const stage = targetStage();
    $('example-view').replaceChildren(
      new Option(
        catalog.executionMode === 'native-search'
          ? stage.pending
            ? 'Current input · no candidate selected'
            : 'Complete plan · native search boundaries'
          : 'Complete plan · stage boundary',
        'stage',
      ),
      ...(stage.candidates || []).flatMap((candidate, index) => [
        new Option(`Candidate ${index + 1} · full plan preview`, `candidate:${index}:full`),
        new Option(`Candidate ${index + 1} · local conversion`, `candidate:${index}:local`),
      ]),
      ...stage.events.map(
        (event, index) => new Option(`Local event ${index + 1} · ${event.rule}`, String(index)),
      ),
    );
    $('download-example').href = `/api/runs/${job.id}/download`;
    $('example-result').hidden = false;
    setStatus(
      stage.pending
        ? `Completed · ${counted(stage.candidates.length, 'native candidate')} · no candidate selected. Preview candidates in View; open Plan lab to choose and continue.`
        : stage.events.length
          ? `Completed · ${counted(stage.events.length, catalog.executionMode === 'native-search' ? 'candidate' : 'transformation')} · ${counted(stage.attempts.length, 'attempt')} · ${job.result.engine} ${job.result.engineVersion}`
          : 'Completed without a recorded transformation. Inspect the plans and attempts; no rewrite is claimed.',
    );
    $('example-limitations').replaceChildren(
      ...job.result.limitations.map((value) => {
        const li = document.createElement('li');
        li.textContent = value;
        return li;
      }),
    );
    renderPlans(true);
  } catch (error) {
    if (runs.get(example.id) === pending) runs.delete(example.id);
    if (token === revision) setStatus(error.message, true);
  } finally {
    if (token === revision) $('rerun-example').disabled = false;
  }
}
function targetStage() {
  const stage = job.result.stages.find((stage) => stage.id === selected.id);
  if (stage) return stage;
  const trace = job.result.nativeTrace;
  if (trace && !trace.complete && job.result.input.rules[trace.stepIndex] === selected.id)
    return {
      pending: true,
      before: job.result.finalPlan,
      after: job.result.finalPlan,
      events: [],
      attempts: [],
      candidates: trace.candidates,
    };
  throw Error('No target stage or pending rule experiment was returned.');
}
function renderPlans(fit = false) {
  if (!job) return;
  const stage = targetStage(),
    value = $('example-view').value;
  const candidateView = value.startsWith('candidate:');
  const candidate = candidateView ? stage.candidates[Number(value.split(':')[1])] : null;
  const pair = candidate
    ? value.endsWith(':local')
      ? candidate
      : { before: stage.before, after: candidate.preview }
    : value === 'stage'
      ? stage
      : stage.events[Number(value)];
  text(
    'example-scope',
    stage.pending
      ? candidateView
        ? `Unselected native candidate preview · ${candidate.compatible ? 'Output compatible' : 'Incompatible outputs'} · Candidate generation does not prove adoption or lower cost. The original input remains unchanged.`
        : 'Current prepared input. No candidate has been selected; choose a candidate preview in View.'
      : value === 'stage'
        ? `Complete plans immediately before and after ${selected.id}. ${job.result.stages.length - 1} preparation stages precede the target; their transformations are excluded from this comparison. Local events are available in the View menu.`
        : 'Local expressions from one rule invocation. This event does not represent the entire query plan or prove final candidate selection.',
  );
  const diff = diffPlans(pair.before, pair.after);
  if (fit)
    for (const side of ['before', 'after'])
      zoom[side] = Math.min(
        1,
        Math.max(0.65, ($('example-' + side).clientWidth - 16) / layoutPlan(pair[side]).width),
      );
  assistantSelectedResult = null;
  const inspect = (node, mark, side) => {
    assistantSelectedResult = stage.pending ? null : { kind: 'result', side, nodeId: node.id };
    text(
      'example-node-content',
      JSON.stringify({ side, difference: mark || 'No marked difference', ...node }, null, 2),
    );
    $('example-node').open = true;
  };
  drawPlan($('example-before'), pair.before, diff.left, 'before', inspect, zoom.before);
  drawPlan($('example-after'), pair.after, diff.right, 'after', inspect, zoom.after);
  text('difference-summary', `${diff.left.size} before / ${diff.right.size} after nodes marked`);
  text('example-raw-before', pair.before.raw);
  text('example-raw-after', pair.after.raw);
  text('example-attempts', JSON.stringify(stage.attempts, null, 2));
  $('example-node').open = false;
  text('example-node-content', 'Select an operator to inspect its expressions and attributes.');
}
$('explorer-search').addEventListener('input', renderList);
$('explorer-category').addEventListener('change', renderList);
$('examples-only').addEventListener('change', renderList);
$('explorer-database').addEventListener('change', () =>
  loadEngine($('explorer-database').value).catch((error) => text('catalog-status', error.message)),
);
$('example-view').addEventListener('change', () => renderPlans(true));
$('rerun-example').addEventListener('click', () => {
  const example = examples.get(selected.id);
  if (!example || !catalog.runtime.available || !selected.runnable) return;
  runs.delete(example.id);
  clearResult();
  $('rerun-example').disabled = true;
  showExample(example, ++revision);
});
document.querySelectorAll('[data-zoom]').forEach((button) =>
  button.addEventListener('click', () => {
    const [side, delta] = button.dataset.zoom.split(':');
    zoom[side] =
      Number(delta) === 0 ? 1 : Math.min(1.6, Math.max(0.65, zoom[side] + Number(delta) * 0.15));
    renderPlans();
  }),
);
async function loadEngine(database, requested) {
  document.querySelectorAll('.page-nav a').forEach((link) => {
    const url = new URL(link.href);
    url.searchParams.set('database', database);
    link.href = url.pathname + url.search;
  });

  const token = ++revision;
  ++sourceRevision;
  clearTimeout(startTimer);
  clearResult();
  text('catalog-status', 'Loading the engine catalog…');
  const [loaded, library] = await Promise.all([
    api('/api/catalog?database=' + database),
    api('/api/rule-examples?database=' + database),
  ]);
  if (token !== revision) return;
  catalog = loaded;
  $('explorer-list').replaceChildren();
  $('explorer-search').value = '';
  $('examples-only').checked = false;
  rules = catalog.rules.filter((rule) => rule.category !== 'Common rule groups');
  examples = new Map(library.examples.map((example) => [example.id, example]));
  coverage = new Map(library.coverage.map((item) => [item.id, item]));
  $('explorer-database').replaceChildren(
    ...databaseOptions(catalog.databases, undefined, { browsing: true }),
  );
  $('explorer-database').value = database;
  $('explorer-category').replaceChildren(
    new Option('All categories', ''),
    ...Array.from(
      new Set(rules.map((rule) => rule.category)),
      (category) => new Option(category, category),
    ),
  );
  text('catalog-total', rules.length);
  text('catalog-scope', catalog.scope);
  for (const rule of rules) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'rule-item';
    button.dataset.rule = rule.id;
    button.dataset.search = [rule.id, rule.description, rule.category, ...rule.implementations]
      .join(' ')
      .toLowerCase();
    const title = document.createElement('strong');
    title.textContent = displayName(rule);
    const id = document.createElement('small');
    id.textContent = rule.id;
    const tag = document.createElement('small');
    tag.textContent = verified(rule.id)
      ? '● Verified example'
      : examples.has(rule.id)
        ? `Example · ${coverage.get(rule.id)?.status || 'unverified'}`
        : rule.category === 'Unmapped enum entries'
          ? 'Unmapped enum entry'
          : rule.runnable
            ? 'No example yet'
            : 'Requires setup';
    if (verified(rule.id)) tag.className = 'example-tag';
    button.append(title, id, tag);
    button.addEventListener('click', () => choose(rule));
    $('explorer-list').append(button);
  }
  for (const id of ['explorer-database', 'explorer-search', 'explorer-category', 'examples-only'])
    $(id).disabled = false;
  const initial =
    rules.find((rule) => rule.id === requested) ||
    rules.find((rule) => rule.id === 'CoreRules.PROJECT_REDUCE_EXPRESSIONS') ||
    rules.find((rule) => examples.has(rule.id)) ||
    rules[0];
  text(
    'catalog-status',
    `${rules.length} catalog rules · ${verifiedCount()} verified examples / ${rules.filter((rule) => rule.runnable).length} runnable rules · Select a rule to explore. Examples run locally and appear in Query lab history.`,
  );
  if (requested && !rules.some((rule) => rule.id === requested))
    text(
      'catalog-status',
      'The requested rule was not found. Showing the constant projection example.',
    );
  if (!catalog.runtime.available)
    text(
      'catalog-status',
      `${rules.length} catalog entries · ${verifiedCount()} verified examples · Runtime not installed. All entries remain available for browsing.`,
    );
  $('verification-link').hidden = false;
  $('verification-link').href = '/api/examples/verification?database=' + database;
  $('verification-link').textContent = 'Case verification report ↗';
  choose(initial);
}
try {
  const params = new URL(location.href).searchParams;
  await loadEngine(params.get('database') || 'calcite', params.get('rule'));
} catch (error) {
  text('catalog-status', 'Unable to load the rule explorer: ' + error.message);
  $('catalog-status').className = 'status error';
}

if (catalog)
  await mountAssistant({
    page: 'rules',
    context() {
      return {
        page: 'rules',
        database: catalog.database,
        engineVersion: catalog.engineVersion,
        input: examples.get(selected?.id)?.input || null,
        ruleId: selected?.id,
        stamp: { revision, ruleId: selected?.id },
        selectedNode: assistantSelectedResult,
        validationMessage: $('example-status').textContent,
        runId: job?.id || null,
        stage: job ? job.result.stages.findIndex((s) => s.id === selected.id) : -1,
        event: job && /^\d+$/.test($('example-view').value) ? Number($('example-view').value) : -1,
      };
    },
    async apply() {
      throw Error('Open the suggestion in a Lab to apply it.');
    },
    async focus(ref) {
      const record = await api('/api/runs/' + encodeURIComponent(ref.runId));
      const ruleId = record.result.stages[ref.stage]?.id;
      if (!ruleId) throw Error('Rule stage is no longer available.');
      if (catalog.database !== ref.database) await loadEngine(ref.database, ruleId);
      const rule = rules.find((r) => r.id === ruleId);
      if (!rule) throw Error('This rule is not in the current catalog.');
      choose(rule);
      clearTimeout(startTimer);
      ++revision;
      job = record;
      const stage = targetStage();
      $('example-result').hidden = false;
      $('example-section').hidden = false;
      $('example-view').replaceChildren(
        new Option(
          catalog.executionMode === 'native-search'
            ? 'Complete plan · native search boundaries'
            : 'Complete plan · stage boundary',
          'stage',
        ),
        ...stage.events.map((e, i) => new Option('Local event ' + (i + 1), String(i))),
      );
      $('example-view').value = ref.event < 0 ? 'stage' : String(ref.event);
      renderPlans();
      highlightNode($('example-' + ref.side), ref.nodeId);
    },
  });
