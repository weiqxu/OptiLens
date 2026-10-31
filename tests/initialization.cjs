const { chromium, expect } = require('@playwright/test');
const assert = require('node:assert/strict');

(async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    const base = process.env.OPTILENS_TEST_URL || 'http://127.0.0.1:8080';
    const page = await browser.newPage({ viewport: { width: 1600, height: 1050 } });
    const nativeCatalog = await (
      await page.request.get(base + '/api/catalog?database=starrocks')
    ).json();
    assert.ok(
      nativeCatalog.initialization.sessionVariables.includes('cbo_derive_range_join_predicate'),
    );
    assert.ok(
      !nativeCatalog.initialization.sessionVariables.includes(
        'enable_cbo_derive_range_join_predicate',
      ),
    );
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    const completed = (id) => expect(page.locator(id)).toHaveText(/^Completed/, { timeout: 40000 });
    const library = await (
      await page.request.get(base + '/api/rule-examples?database=calcite')
    ).json();
    const example = library.examples.find((e) => e.id === 'PruneEmptyRules.EMPTY_TABLE_INSTANCE');
    assert.equal(example.input.options.initialization.tableMaxRowCounts.empty_demo, 0);
    await page.goto(base + '/rules?database=calcite&rule=' + example.id);
    await completed('#example-status');
    await page.locator('#example-program-details > summary').click();
    await expect(page.locator('#example-initialization-section')).toBeVisible();
    await expect(page.locator('#example-initialization')).toContainText('tableMaxRowCounts');
    await expect(page.locator('#example-raw-before')).toContainText('TableScan');
    await expect(page.locator('#example-raw-after')).toContainText('Values');
    await page.click('#open-lab');
    await expect(page.locator('#database')).toHaveValue('calcite');
    await expect(page.locator('#initialization')).toHaveValue(
      JSON.stringify(example.input.options.initialization, null, 2),
    );
    const submitted = page.waitForRequest(
      (r) => r.method() === 'POST' && new URL(r.url()).pathname === '/api/runs',
    );
    await page.click('#run');
    assert.deepEqual(
      (await submitted).postDataJSON().options.initialization,
      example.input.options.initialization,
    );
    await completed('#status');
    await expect(page.locator('#raw-after')).toContainText('Values');

    // The manual builder uses the same metadata and preserves it in JSON and history.
    const manual = {
      ...example.input,
      inputMode: 'plan',
      sql: null,
      scopeNodeId: null,
      plan: {
        planVersion: 1,
        rootId: 'scan',
        nodes: [{ id: 'scan', op: 'TableScan', inputs: [], attributes: { table: 'empty_demo' } }],
      },
    };
    await page.goto(base + '/plan-lab?database=calcite');
    await expect(page.locator('#lab-status')).toContainText('Ready');
    await page.selectOption('#lab-mode', 'json');
    await page.fill('#lab-json', JSON.stringify(manual));
    await page.click('#lab-json-apply');
    await page.selectOption('#lab-mode', 'canvas');
    await expect(page.locator('#lab-initialization')).toContainText('empty_demo');
    await page.click('#lab-validate');
    await expect(page.locator('#lab-status')).toContainText('Valid plan', { timeout: 40000 });
    await page.click('#lab-run');
    await completed('#lab-status');
    await page.selectOption('#lab-mode', 'json');
    assert.deepEqual(
      JSON.parse(await page.inputValue('#lab-json')).options.initialization,
      manual.options.initialization,
    );

    // Explicitly enabling/disabling the StarRocks prerequisite changes the target's behavior.
    await page.goto(base + '/rules?database=starrocks&rule=StarRocks.SplitJoinORToUnionRule');
    await completed('#example-status');
    await expect(page.locator('#example-status')).toContainText('1 transformation');
    await page.locator('#example-program-details > summary').click();
    await expect(page.locator('#example-initialization')).toContainText(
      'enable_rewrite_or_to_union_all_join',
    );
    await page.click('#open-lab');
    await expect(page.locator('#lab-database')).toHaveValue('starrocks');
    await expect(page.locator('#lab-status')).toContainText('Ready');
    await page.selectOption('#lab-mode', 'json');
    const enabled = JSON.parse(await page.inputValue('#lab-json'));
    assert.equal(
      enabled.options.initialization.sessionVariables.enable_rewrite_or_to_union_all_join,
      true,
    );
    enabled.options.initialization.sessionVariables.enable_rewrite_or_to_union_all_join = false;
    await page.fill('#lab-json', JSON.stringify(enabled));
    await page.click('#lab-json-apply');
    await page.selectOption('#lab-mode', 'canvas');
    await page.click('#lab-run');
    await completed('#lab-status');
    await expect(page.locator('#lab-status')).toContainText('0 transformations');
    const recordUrl = await page.locator('#lab-download').getAttribute('href');
    const record = await (await page.request.get(base + recordUrl)).json();
    assert.equal(
      record.input.options.initialization.sessionVariables.enable_rewrite_or_to_union_all_join,
      false,
    );
    assert.equal(record.stages[0].events.length, 0);
    const invalid = structuredClone(enabled);
    invalid.options.initialization.sessionVariables = { arbitrary_setting: true };
    const rejected = await page.request.post(base + '/api/runs', { data: invalid });
    assert.equal(rejected.status(), 400);
    assert.deepEqual(errors, []);
    console.log(
      'Explicit initialization, target-only evidence, Query/Plan Lab handoff, JSON/history preservation, disabled controls and rejection passed.',
    );
  } finally {
    await browser.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
