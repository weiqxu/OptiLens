const { chromium, expect } = require('@playwright/test');
const assert = require('node:assert/strict');

(async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    const base = process.env.OPTILENS_TEST_URL || 'http://127.0.0.1:8080';
    const page = await browser.newPage({ viewport: { width: 1500, height: 1000 } });
    const errors = [];
    let runs = 0;
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('request', (request) => {
      if (request.method() === 'POST' && new URL(request.url()).pathname === '/api/runs') runs++;
    });
    // The browser must not fetch GitHub or any other external service to read sources.
    await page.route('https://**/*', (route) => route.abort());
    const catalog = await (await page.request.get(base + '/api/catalog')).json();
    const starrocks = catalog.databases.find((d) => d.id === 'starrocks');
    assert.equal(
      starrocks.available,
      false,
      'Run offline tests with native runtime variables unset.',
    );
    await page.goto(base + '/rules?database=starrocks&rule=StarRocks.FoldConstantsRule');
    await expect(page.locator('#explorer-database')).toHaveValue('starrocks');
    for (const id of ['starrocks', 'trafodion'])
      await expect(page.locator(`#explorer-database option[value="${id}"]`)).toHaveJSProperty(
        'disabled',
        false,
      );
    await expect(page.locator('#detail-runtime')).toContainText('Runtime not installed');
    await expect(page.locator('#source-code')).toContainText('FoldConstantsRule');
    await expect(page.locator('#rerun-example')).toBeDisabled();
    await expect(page.locator('#source-identity')).toContainText('7c18dd9');
    await page.locator('#illustration-section summary').click();
    await expect(page.locator('#illustration-before svg')).toBeVisible();
    await expect(page.locator('#illustration-status')).toContainText('not generated');
    await page.selectOption('#explorer-category', 'Unmapped enum entries');
    await page.locator('.rule-item:visible').first().click();
    await expect(page.locator('#detail-entry')).toContainText('Unmapped enum entry');
    await expect(page.locator('#source-controls')).toBeVisible();
    await expect(page.locator('#open-lab')).toBeHidden();

    await page.selectOption('#explorer-database', 'trafodion');
    await expect(page.locator('.rule-item')).toHaveCount(66);
    await page.locator('[data-rule="Trafodion.JoinCommutativityRule"]').click();
    await expect(page.locator('#source-code')).toContainText('JoinCommutativityRule');
    await expect(page.locator('#source-identity')).toContainText('ecbf9e0');
    await expect(page.locator('#detail-runtime')).toContainText('Runtime not installed');
    await expect(page.locator('#rerun-example')).toBeDisabled();
    const lines = await page.locator('#source-lines').textContent();
    await page.click('#source-next');
    await expect(page.locator('#source-lines')).not.toHaveText(lines);
    await page.click('#source-previous');
    await expect(page.locator('#source-lines')).toHaveText(lines);
    assert.equal(runs, 0, 'Browsing unavailable engines must never create optimizer jobs.');

    for (const [path, select] of [
      ['/', '#database'],
      ['/plan-lab', '#lab-database'],
    ]) {
      await page.goto(base + path);
      await expect(page.locator(select)).toBeEnabled();
      await expect(page.locator(`${select} option[value="starrocks"]`)).toHaveJSProperty(
        'disabled',
        true,
      );
    }
    assert.deepEqual(errors, []);
    console.log(
      'Offline sources, illustrations, enum browsing, source paging and Lab execution boundaries passed.',
    );
  } finally {
    await browser.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
