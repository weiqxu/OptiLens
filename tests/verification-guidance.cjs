const { chromium, expect } = require('@playwright/test');
const assert = require('node:assert/strict');

(async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    const base = process.env.OPTILENS_TEST_URL || 'http://127.0.0.1:8080';
    const page = await browser.newPage({ viewport: { width: 1500, height: 1000 } });
    const errors = [];
    let submissions = 0;
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('request', (r) => {
      if (r.method() === 'POST' && new URL(r.url()).pathname === '/api/runs') submissions++;
    });
    const open = async (db, rule) => {
      await page.goto(base + '/rules?database=' + db + '&rule=' + encodeURIComponent(rule));
      await expect(page.locator('#detail-id')).toHaveText(rule);
      await expect(page.locator('#verification-gap')).toHaveAttribute('aria-busy', 'false');
    };
    await open('calcite', 'CoreRules.SORT_REMOVE');
    await expect(page.locator('#verification-gap')).toBeVisible();
    await expect(page.locator('#verification-actions')).toContainText('ordering traits');
    await expect(page.locator('#verification-diagnostics')).toBeHidden();
    await open('calcite', 'JdbcRules.JdbcJoinRule');
    await expect(page.locator('#verification-reasons')).toContainText('JDBC');
    await expect(page.locator('#verification-actions')).toContainText('dialect');
    await open('starrocks', 'StarRocks.ReplaceScalarOperatorRule');
    await expect(page.locator('#verification-actions')).toContainText('scalar-to-column');
    await page.locator('#verification-diagnostics > summary').click();
    await expect(page.locator('#verification-diagnostic-note')).toContainText('not rerun');
    await expect(page.locator('#verification-diagnostic-content')).toContainText(
      'NoSuchMethodException',
    );
    await open('starrocks', 'StarRocks.LimitImplementationRule');
    await expect(page.locator('#verification-reasons')).toContainText('GLOBAL');
    const catalog = await (await page.request.get(base + '/api/catalog?database=starrocks')).json();
    const reference = catalog.rules.find((r) => r.category === 'Unmapped enum entries');
    await open('starrocks', reference.id);
    await expect(page.locator('#verification-actions')).toContainText('Map the enum');
    await expect(page.locator('#open-lab')).toBeHidden();
    await open('trafodion', 'Trafodion.IndexJoinRule1');
    await expect(page.locator('#verification-reasons')).toContainText('native-exit--6');
    await expect(page.locator('#verification-actions')).toContainText('stack trace');
    await expect(page.locator('#verification-actions')).toContainText('index descriptors');
    await expect(page.locator('#verification-note')).toContainText(
      'not confirmed rejection branches',
    );
    assert.equal(submissions, 0, 'Diagnostics must never start optimizer jobs');
    await page.setViewportSize({ width: 390, height: 844 });
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      true,
    );
    await page.setViewportSize({ width: 1500, height: 1000 });
    await open('calcite', 'CoreRules.PROJECT_REDUCE_EXPRESSIONS');
    await expect(page.locator('#verification-gap')).toBeHidden();
    await expect(page.locator('#detail-evidence')).toHaveText('Verified example');

    // Backend text is rendered literally, including diagnostic/error strings.
    const pattern = '**/api/rules/CoreRules.SORT_REMOVE?*';
    await page.route(pattern, async (route) => {
      const response = await route.fetch();
      const detail = await response.json();
      detail.verification.reasons = ['<img src=x onerror="window.untrustedExecuted=true">'];
      await route.fulfill({ json: detail });
    });
    await open('calcite', 'CoreRules.SORT_REMOVE');
    await expect(page.locator('#verification-reasons')).toContainText('<img');
    assert.equal(await page.locator('#verification-gap img').count(), 0);
    assert.equal(await page.evaluate(() => Boolean(window.untrustedExecuted)), false);
    await page.unroute(pattern);
    await page.route(pattern, (route) =>
      route.fulfill({ status: 503, json: { error: 'Details temporarily unavailable' } }),
    );
    await open('calcite', 'CoreRules.SORT_REMOVE');
    await expect(page.locator('#verification-reasons')).toContainText('Details request failed');
    await expect(page.locator('#verification-actions')).toContainText('Retry selecting');
    await page.route('**/api/rules/CoreRules.PROJECT_REDUCE_EXPRESSIONS?*', (route) =>
      route.fulfill({ status: 503, json: { error: 'Details temporarily unavailable' } }),
    );
    await open('calcite', 'CoreRules.PROJECT_REDUCE_EXPRESSIONS');
    await expect(page.locator('#verification-gap')).toBeHidden();
    await expect(page.locator('#detail-evidence')).toHaveText('Verified example');
    assert.deepEqual(errors, []);
    console.log(
      'Unverified reasons/actions, phase/configuration/enum guidance, historical diagnostics, no execution, safe text, mobile layout and details failures passed.',
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
