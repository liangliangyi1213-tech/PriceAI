/* eslint-disable @typescript-eslint/no-require-imports -- standalone offline browser acceptance */
const { chromium } = require('playwright-core');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');

// Reuses preview:offline; never starts an ordinary server or repairs product state.
(async () => {
  const output = fs.mkdtempSync(path.join(os.tmpdir(), 'priceai-consumer-desktop-'));
  const browser = await chromium.launch({ channel: 'msedge', headless: true,
    args: ['--disable-background-networking', '--disable-component-update', '--no-first-run'] });
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, serviceWorkers: 'block' });
  const origin = 'http://127.0.0.1:3415';
  const a = 'apple-iphone-16-pro', b = 'xiaomi-15';
  const first = `${a}-256GB-黑色`, second = `${a}-512GB-白色`;
  const results = [], errors = [], blockedRequests = [];
  const page = await context.newPage();
  page.setDefaultTimeout(20000);
  page.on('pageerror', () => errors.push('page_error'));
  await context.route('**/*', (route) => {
    if (new URL(route.request().url()).origin !== origin) {
      blockedRequests.push('non_local_resource');
      return route.abort();
    }
    return route.continue();
  });
  const params = () => new URL(page.url()).searchParams;
  const group = (name) => page.locator('main section').filter({ has: page.getByRole('heading', { name, exact: true }) }).first();
  const card = (name) => page.locator('article').filter({ has: page.getByRole('heading', { name, exact: true }) });
  const metric = async (label, column = 0) => page.locator('tbody tr').filter({ has: page.getByRole('rowheader', { name: label, exact: true }) }).locator('td').nth(column).innerText();
  async function settled() {
    await page.waitForLoadState('networkidle');
    await page.getByText('离线测试数据，非真实平台报价；网络与生产依赖已隔离。', { exact: true }).waitFor();
  }
  async function click(target) {
    const before = page.url();
    await Promise.all([page.waitForURL((url) => url.href !== before), target.click()]);
    await settled();
  }
  async function search(text) {
    await page.locator('#results-query').fill(text);
    await click(page.getByRole('button', { name: '搜索比价', exact: true }));
  }
  async function chosen(slugs, variant) {
    const selected = (params().getAll('compare').join(',') || params().get('products') || '').split(',').filter(Boolean);
    assert.deepEqual(selected, slugs);
    assert.equal(params().get(`variant.${a}`), variant ?? null);
  }
  async function state() {
    return { url: page.url(), compare: params().getAll('compare'), products: params().get('products'),
      variants: Object.fromEntries([...params()].filter(([key]) => key.startsWith('variant.'))),
      controls: await page.locator('main select').evaluateAll((items) => items.map((item) => ({ name: item.name, value: item.value }))),
      table: await page.locator('tbody tr').evaluateAll((items) => items.map((row) => [...row.cells].map((cell) => cell.innerText))) };
  }
  async function step(name, action, screenshot = false) {
    try {
      await action();
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false, 'page overflow');
      assert.equal(errors.length, 0, 'page errors');
      assert.equal(blockedRequests.length, 0, 'unexpected external resource');
      const record = { name, status: 'PASS', ...await state() };
      if (screenshot) {
        record.screenshot = `${String(results.length + 1).padStart(2, '0')}.png`;
        // Capture sticky controls at their natural top position, not midway through
        // a full-page capture after Playwright scrolled to a lower action button.
        await page.evaluate(() => window.scrollTo(0, 0));
        await page.screenshot({ path: path.join(output, record.screenshot), fullPage: true });
        record.viewportScreenshot = record.screenshot.replace('.png', '-viewport.png');
        await page.screenshot({ path: path.join(output, record.viewportScreenshot) });
      }
      results.push(record);
    } catch (error) {
      await page.screenshot({ path: path.join(output, 'failure.png'), fullPage: true }).catch(() => {});
      results.push({ name, status: 'FAIL', ...await state(), reason: String(error.message).slice(0, 400), screenshot: 'failure.png' });
      throw error;
    }
  }
  try {
    await step('01 home search to list', async () => {
      assert.equal((await page.goto(origin, { timeout: 120000 })).status(), 200); await settled();
      await page.locator('#compare-search-input').fill('iPhone 16 Pro');
      await click(page.getByRole('button', { name: '开始比价', exact: true }));
      assert.equal(await card('iPhone 16 Pro').count(), 1);
    });
    await step('02 add first; automatic Variant stays implicit', async () => {
      await click(card('iPhone 16 Pro').getByRole('button', { name: '加入对比', exact: true }));
      await chosen([a]); assert.equal(await page.getByRole('button', { name: '开始对比', exact: true }).isDisabled(), true);
      assert.equal(await card('iPhone 16 Pro').getByRole('button', { name: '已加入对比' }).getAttribute('aria-pressed'), 'true');
    }, true);
    await step('03 search second without losing first', async () => { await search('小米 15'); await chosen([a]); });
    await step('04 add second and enter Compare', async () => {
      await click(card('小米 15').getByRole('button', { name: '加入对比', exact: true })); await chosen([a, b]);
      await click(page.getByRole('link', { name: '开始对比', exact: true })); await chosen([a, b]);
      assert.equal(await group('iPhone 16 Pro').locator('select').inputValue(), first);
      assert.equal(await page.getByText('自动选择：目录首个规格', { exact: true }).count(), 2);
      assert.match(await metric('已收录最低价（非实时）'), /7,599/);
      assert.equal(await metric('PriceAI 评分'), '68');
    }, true);
    await step('05 select non-first Variant; bound price and Score', async () => {
      await group('iPhone 16 Pro').locator('select').selectOption(second);
      await click(group('iPhone 16 Pro').getByRole('button', { name: '更新比较规格' })); await chosen([a, b], second);
      assert.match(await metric('当前比较规格'), /512GB.*白色/);
      assert.match(await metric('已收录最低价（非实时）'), /6,500/);
      assert.equal(await metric('PriceAI 评分'), '73');
      await group('iPhone 16 Pro').getByText('用户已选择规格', { exact: true }).waitFor();
      assert.match(await metric('PriceAI 评分', 1), /数据不足/);
    }, true);
    await step('06 return search preserves explicit Variant', async () => {
      await click(page.getByRole('link', { name: '返回搜索添加商品（最多4款）' })); await chosen([a, b], second);
    });
    await step('07 sorting preserves selection', async () => {
      await click(page.getByRole('link', { name: '价格从低到高', exact: true })); await chosen([a, b], second);
      assert.equal(params().get('sort'), 'price_asc');
    });
    await step('08 filtering preserves selection', async () => {
      const form = page.getByRole('complementary', { name: '商品筛选' }).locator('form').first();
      await form.locator('input[name="maxPrice"]').fill('9000');
      await click(form.getByRole('button', { name: '应用筛选' })); await chosen([a, b], second);
      assert.equal(params().get('maxPrice'), '9000');
    });
    await step('09 resubmit search preserves selection', async () => { await search('iPhone 16 Pro'); await chosen([a, b], second); });
    await step('10 viewing Variant does not overwrite Compare Variant', async () => {
      await click(card('iPhone 16 Pro').getByRole('link', { name: '查看详情与比价', exact: true }));
      await page.locator('select[name="viewVariant"]').selectOption(first);
      await click(page.getByRole('button', { name: '查看此规格', exact: true }));
      assert.equal(params().get('viewVariant'), first); await chosen([a, b], second);
      await page.getByText('对比保留原有规格；如需比较当前规格，请先移除再加入。', { exact: true }).waitFor();
      await click(page.getByRole('link', { name: '开始对比', exact: true }));
      assert.equal(await group('iPhone 16 Pro').locator('select').inputValue(), second);
    });
    await step('11 reload restores explicit selection', async () => {
      await page.reload(); await settled(); await chosen([a, b], second);
      assert.match(await metric('已收录最低价（非实时）'), /6,500/);
    });
    const beforeHistory = page.url();
    await step('12 back restores viewed detail Variant', async () => {
      await page.goBack(); await settled(); assert.equal(new URL(page.url()).pathname, `/products/${a}`);
      assert.equal(params().get('viewVariant'), first); await chosen([a, b], second);
    });
    await step('13 forward restores Compare Variant and price', async () => {
      await page.goForward(); await settled(); assert.equal(page.url(), beforeHistory); await chosen([a, b], second);
      assert.equal(await group('iPhone 16 Pro').locator('select').inputValue(), second);
      assert.match(await metric('已收录最低价（非实时）'), /6,500/);
    });
    await step('14 explicit choice for other product', async () => {
      const target = group('小米 15'); const value = await target.locator('select').inputValue();
      await click(target.getByRole('button', { name: '更新比较规格' })); assert.equal(params().get(`variant.${b}`), value);
    });
    await step('15 remove product and its explicit Variant only', async () => {
      const kept = params().get(`variant.${b}`);
      await click(group('iPhone 16 Pro').getByRole('link', { name: '移除此商品', exact: true }));
      assert.equal(params().get('products'), b); assert.equal(params().has(`variant.${a}`), false);
      assert.equal(params().get(`variant.${b}`), kept); assert.equal(await page.getByRole('heading', { name: 'iPhone 16 Pro', exact: true }).count(), 0);
    }, true);
    await step('16 return search and re-add removed product', async () => {
      await click(page.getByRole('link', { name: '返回搜索添加商品（最多4款）' }));
      await search('iPhone 16 Pro'); await click(card('iPhone 16 Pro').getByRole('button', { name: '加入对比', exact: true }));
      await chosen([b, a]); assert.equal(await page.getByRole('region', { name: '商品对比栏' }).getByRole('button', { name: /移除 iPhone 16 Pro/ }).count(), 1);
      await click(page.getByRole('link', { name: '开始对比', exact: true }));
    });
    await step('17 duplicate product URL is deduplicated', async () => {
      const url = new URL(page.url()); url.searchParams.set('products', `${a},${b},${a}`);
      await page.goto(url.href); await settled();
      assert.equal(await group('iPhone 16 Pro').count(), 1); assert.equal(await page.locator('main select').count(), 2);
      assert.equal(await page.locator('thead th').count(), 3);
    });
    await step('17a existing selection toggles off/on without duplicate or other-state loss', async () => {
      const kept = params().get(`variant.${b}`);
      await click(page.getByRole('link', { name: '返回搜索添加商品（最多4款）' }));
      await search('iPhone 16 Pro');
      await click(card('iPhone 16 Pro').getByRole('button', { name: '已加入对比', exact: true }));
      await chosen([b]); assert.equal(params().get(`variant.${b}`), kept);
      await click(card('iPhone 16 Pro').getByRole('button', { name: '加入对比', exact: true }));
      await chosen([b, a]); assert.equal(params().get(`variant.${b}`), kept);
      assert.equal(await page.getByRole('region', { name: '商品对比栏' }).getByRole('button', { name: /移除 iPhone 16 Pro/ }).count(), 1);
      await click(page.getByRole('link', { name: '开始对比', exact: true }));
    });
    await step('18 no eligible offer never borrows other Variant price', async () => {
      await group('iPhone 16 Pro').locator('select').selectOption('offline-unpriced-variant');
      await click(group('iPhone 16 Pro').getByRole('button', { name: '更新比较规格' }));
      assert.equal(params().get(`variant.${a}`), 'offline-unpriced-variant');
      const column = params().get('products').split(',').indexOf(a);
      assert.equal(await metric('已收录最低价（非实时）', column), '暂无数据');
      assert.match(await metric('PriceAI 评分', column), /数据不足/);
      await group('iPhone 16 Pro').getByText('当前规格暂无合格 已收录报价，不借用其他规格价格。', { exact: true }).waitFor();
    }, true);
    await step('19 invalid Variant remains invalid after reload', async () => {
      const url = new URL(page.url()); url.searchParams.set(`variant.${a}`, `${b}-256GB-黑色`);
      await page.goto(url.href); await settled(); await page.reload(); await settled();
      assert.equal(await group('iPhone 16 Pro').locator('select').inputValue(), '');
      const column = params().get('products').split(',').indexOf(a);
      assert.equal(await metric('已收录最低价（非实时）', column), '暂无数据');
      assert.match(await metric('PriceAI 评分', column), /数据不足/);
      await group('iPhone 16 Pro').getByText('所选规格已失效或不属于此商品，请重新选择', { exact: true }).waitFor();
    }, true);
  } catch { process.exitCode = 1; }
  finally {
    const report = { source: 'offline_fixture', browser: `Microsoft Edge / ${browser.version()}`, viewport: { width: 1280, height: 720 },
      environment: 'guarded local preview; Browser plugin not available; explicit Playwright Edge workflow',
      externalPageRequestsBlocked: blockedRequests.length, pageErrors: errors.length, results,
      limitations: ['No live product_only quote in existing fixture: browser injection/isolation of such a quote is BLOCKED; existing policy regressions cover rejection.',
        'Single selected product intentionally cannot start Compare; the native search form adds the second product.',
        'Already-selected toggle removes a product by design; duplicate ID URL verifies deduplication without rewriting this behavior.'],
      remaining: results.some((r) => r.status === 'FAIL') ? 'Subsequent scenarios BLOCKED by preceding failure; rerun after diagnosis.' : 'Mobile touch, keyboard, full visual and production validation excluded.' };
    fs.writeFileSync(path.join(output, 'result.json'), JSON.stringify(report, null, 2));
    console.log(JSON.stringify({ output, results: results.map(({ name, status }) => ({ name, status })) }));
    await browser.close();
  }
})().catch(() => { console.error('Offline desktop acceptance could not start; no raw network data logged.'); process.exitCode = 1; });
