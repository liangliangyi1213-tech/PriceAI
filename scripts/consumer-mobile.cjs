/* eslint-disable @typescript-eslint/no-require-imports -- standalone offline browser acceptance */
const { chromium } = require('playwright-core');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');

// Use only with preview:offline. Touch emulation is not physical-phone acceptance.
(async () => {
  const output = fs.mkdtempSync(path.join(os.tmpdir(), 'priceai-consumer-mobile-'));
  const browser = await chromium.launch({ channel: 'msedge', headless: true,
    args: ['--disable-background-networking', '--disable-component-update', '--no-first-run'] });
  const device = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1, serviceWorkers: 'block' };
  const context = await browser.newContext(device);
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  const origin = 'http://127.0.0.1:3415', a = 'apple-iphone-16-pro', b = 'xiaomi-15';
  const first = `${a}-256GB-黑色`, second = `${a}-512GB-白色`;
  const results = [], targets = [], errors = [], blockedRequests = [];
  page.setDefaultTimeout(20000);
  page.on('pageerror', () => errors.push('page_error'));
  await context.route('**/*', (route) => {
    if (new URL(route.request().url()).origin !== origin) { blockedRequests.push('non_local_resource'); return route.abort(); }
    return route.continue();
  });
  const params = () => new URL(page.url()).searchParams;
  const group = (name) => page.locator('main section').filter({ has: page.getByRole('heading', { name, exact: true }) }).first();
  const card = (name) => page.locator('article').filter({ has: page.getByRole('heading', { name, exact: true }) });
  const metric = (label, column = 0) => page.locator('tbody tr').filter({ has: page.getByRole('rowheader', { name: label, exact: true }) }).locator('td').nth(column).innerText();
  const filters = () => page.getByRole('complementary', { name: '商品筛选' }).locator('details');
  async function settled() {
    await page.waitForLoadState('networkidle');
    await page.getByText('离线测试数据，非真实平台报价；网络与生产依赖已隔离。', { exact: true }).waitFor();
  }
  async function geometry(locator, name) {
    await locator.scrollIntoViewIfNeeded();
    const measurements = await locator.evaluate((element) => {
      const r = element.getBoundingClientRect(), style = getComputedStyle(element);
      const points = [[.5, .5], [.2, .5], [.8, .5]];
      return { width: r.width, height: r.height, x: r.x, y: r.y, fontSize: style.fontSize,
        hit: points.map(([x, y]) => { const top = document.elementFromPoint(r.x + r.width * x, r.y + r.height * y); return top === element || element.contains(top); }),
        inViewport: r.x >= -1 && r.right <= innerWidth + 1 && r.y >= 0 && r.bottom <= innerHeight + 1 };
    });
    targets.push({ name, url: page.url(), ...measurements });
    assert.ok(measurements.width >= 44 && measurements.height >= 44, `${name}: target below 44x44`);
    assert.ok(measurements.inViewport && measurements.hit.every(Boolean), `${name}: clipped or overlapped target`);
    return measurements;
  }
  async function tap(locator, name, navigates = true) {
    await geometry(locator, name);
    if (navigates) {
      const before = page.url();
      await Promise.all([page.waitForURL((url) => url.href !== before), locator.tap()]);
      await settled();
    } else await locator.tap();
  }
  async function search(text) {
    await page.locator('#results-query').fill(text);
    await tap(page.getByRole('button', { name: '搜索比价', exact: true }), 'search submit');
  }
  async function step(name, action, capture = false) {
    try {
      await action();
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false, 'page-level horizontal overflow');
      assert.equal(errors.length, 0); assert.equal(blockedRequests.length, 0);
      const record = { name, status: 'PASS', url: page.url(), variants: Object.fromEntries([...params()].filter(([key]) => key.startsWith('variant.') || key === 'viewVariant')),
        products: params().get('products'), compare: params().getAll('compare'),
        controls: await page.locator('main select').evaluateAll((items) => items.map((e) => ({ name: e.name, value: e.value }))),
        table: await page.locator('tbody tr').evaluateAll((items) => items.map((row) => [...row.cells].map((cell) => cell.innerText))) };
      if (capture) {
        record.screenshot = `${String(results.length + 1).padStart(2, '0')}.png`;
        await page.screenshot({ path: path.join(output, record.screenshot) });
      }
      results.push(record);
    } catch (error) {
      await page.screenshot({ path: path.join(output, 'failure.png'), fullPage: true }).catch(() => {});
      results.push({ name, status: 'FAIL', url: page.url(), reason: String(error.message).slice(0, 600), screenshot: 'failure.png',
        controls: await page.locator('main select').evaluateAll((items) => items.map((e) => ({ name: e.name, value: e.value }))).catch(() => []),
        table: await page.locator('tbody tr').evaluateAll((items) => items.map((row) => [...row.cells].map((cell) => cell.innerText))).catch(() => []) });
      throw error;
    }
  }
  let focus, scrolling, reading;
  const compareFocus = [];
  try {
    await step('01 home touch search opens results', async () => {
      assert.equal((await page.goto(origin, { timeout: 120000 })).status(), 200); await settled();
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false, 'home horizontal overflow');
      await page.screenshot({ path: path.join(output, 'home.png') });
      await page.locator('#compare-search-input').fill('iPhone 16 Pro');
      await tap(page.getByRole('button', { name: '开始比价', exact: true }), 'home search');
      assert.equal(await card('iPhone 16 Pro').count(), 1);
    }, true);
    await step('02 keyboard Tab focus is visible on search action', async () => {
      await page.locator('#results-query').tap();
      await page.keyboard.press('Tab');
      focus = await page.evaluate(() => { const e = document.activeElement, s = getComputedStyle(e); return { text: e.textContent.trim(), visible: e.matches(':focus-visible'), outlineWidth: s.outlineWidth, outlineStyle: s.outlineStyle, boxShadow: s.boxShadow }; });
      assert.equal(focus.text, '搜索比价'); assert.equal(focus.visible, true);
      assert.ok(parseFloat(focus.outlineWidth) > 0 && focus.outlineStyle !== 'none' || focus.boxShadow !== 'none');
    }, true);
    await step('03 open and close mobile filters by touch', async () => {
      const summary = filters().locator('summary');
      await tap(summary, 'filter expand', false); assert.equal(await filters().getAttribute('open'), '');
      await tap(summary, 'filter collapse', false); assert.equal(await filters().getAttribute('open'), null);
    });
    await step('04 apply mobile price filter', async () => {
      await tap(filters().locator('summary'), 'filter reopen', false);
      await filters().locator('input[name="maxPrice"]').fill('9000');
      await tap(filters().getByRole('button', { name: '应用筛选' }), 'apply filter');
      assert.equal(params().get('maxPrice'), '9000'); assert.equal(await card('iPhone 16 Pro').count(), 1);
    });
    await step('05 touch sort and open non-first detail', async () => {
      await tap(page.getByRole('link', { name: '价格从低到高', exact: true }), 'price sort'); assert.equal(params().get('sort'), 'price_asc');
      await tap(card('iPhone 16 Pro').getByRole('link', { name: '查看详情与比价', exact: true }), 'open details');
      assert.equal(params().get('viewVariant'), second);
      assert.equal(await page.locator('select[name="viewVariant"]').inputValue(), second);
      await page.getByLabel('PriceAI 评分：73，可以关注', { exact: true }).waitFor();
      await page.getByText('¥6,500', { exact: true }).first().waitFor();
    });
    await step('06 change detail Variant updates price and Score', async () => {
      await geometry(page.locator('select[name="viewVariant"]'), 'detail specification selector');
      await page.locator('select[name="viewVariant"]').selectOption(first);
      await tap(page.getByRole('button', { name: '查看此规格', exact: true }), 'submit detail specification');
      assert.equal(params().get('viewVariant'), first);
      await page.getByLabel('PriceAI 评分：68，表现一般', { exact: true }).waitFor();
      await page.getByText('¥7,599', { exact: true }).first().waitFor();
    }, true);
    await step('07 add current detail specification to Compare', async () => {
      await tap(page.getByRole('button', { name: '加入对比', exact: true }), 'add current product');
      assert.equal(params().get(`variant.${a}`), first); assert.equal(params().get('viewVariant'), first);
      assert.equal(await page.getByRole('button', { name: '已加入对比', exact: true }).getAttribute('aria-pressed'), 'true');
    });
    await step('08 return search and add second phone', async () => {
      await tap(page.getByRole('link', { name: '返回搜索继续添加对比商品', exact: true }), 'return search from detail');
      assert.equal(params().get(`variant.${a}`), first);
      await search('小米 15'); await tap(card('小米 15').getByRole('button', { name: '加入对比', exact: true }), 'add second product');
      assert.equal(params().get(`variant.${a}`), first);
      assert.equal(params().has(`variant.${b}`), false);
    });
    await step('09 enter Compare with explicit first and automatic second', async () => {
      await tap(page.getByRole('link', { name: '开始对比', exact: true }), 'start Compare');
      assert.equal(params().get('products'), `${a},${b}`); assert.equal(params().get(`variant.${a}`), first);
      assert.equal(await group('iPhone 16 Pro').locator('select').inputValue(), first);
      await group('小米 15').getByText('自动选择：目录首个规格', { exact: true }).waitFor();
      assert.equal(await metric('PriceAI 评分'), '68'); assert.match(await metric('已收录最低价（非实时）'), /7,599/);
    });
    await step('10 touch Compare specification update', async () => {
      await geometry(group('iPhone 16 Pro').locator('select'), 'Compare specification selector');
      await group('iPhone 16 Pro').locator('select').selectOption(second);
      await tap(group('iPhone 16 Pro').getByRole('button', { name: '更新比较规格' }), 'update Compare specification');
      assert.equal(params().get(`variant.${a}`), second);
      assert.match(await metric('当前比较规格'), /512GB.*白色/);
      assert.match(await metric('已收录最低价（非实时）'), /6,500/); assert.equal(await metric('PriceAI 评分'), '73');
    }, true);
    await step('10a Compare selector, update and remove have visible keyboard focus', async () => {
      const pending = new Set(['selector', 'update', 'remove']);
      for (let i = 0; i < 40 && pending.size; i++) {
        await page.keyboard.press('Tab');
        const entry = await page.evaluate(() => {
          const e = document.activeElement, s = getComputedStyle(e);
          return { tag: e.tagName, name: e.getAttribute('name'), text: e.textContent.trim().slice(0, 50),
            visible: e.matches(':focus-visible'), outlineWidth: s.outlineWidth, outlineStyle: s.outlineStyle, boxShadow: s.boxShadow };
        });
        const kind = entry.tag === 'SELECT' && entry.name === `variant.${a}` ? 'selector'
          : entry.tag === 'BUTTON' && entry.text === '更新比较规格' ? 'update'
          : entry.tag === 'A' && entry.text === '移除此商品' ? 'remove' : null;
        if (kind && pending.has(kind)) {
          compareFocus.push({ kind, ...entry });
          assert.equal(entry.visible, true);
          assert.ok(parseFloat(entry.outlineWidth) > 0 && entry.outlineStyle !== 'none' || entry.boxShadow !== 'none', `${kind}: no visible focus`);
          pending.delete(kind);
        }
      }
      assert.equal(pending.size, 0, 'critical Compare controls not keyboard reachable');
    });
    await step('11 touch table horizontal gesture and sticky first column', async () => {
      const hint = page.getByText('左右滑动查看其他商品，左侧对比项保持固定。', { exact: true });
      await hint.scrollIntoViewIfNeeded(); assert.equal(await hint.isVisible(), true);
      const cell = page.getByRole('rowheader', { name: '当前比较规格', exact: true }); await cell.scrollIntoViewIfNeeded();
      const scroller = page.locator('table').locator('..');
      const before = await scroller.evaluate((e) => ({ left: e.scrollLeft, width: e.clientWidth, content: e.scrollWidth }));
      const stickyBefore = await cell.boundingBox(); const bounds = await scroller.boundingBox();
      assert.ok(before.content > before.width);
      const x = Math.min(bounds.x + bounds.width - 25, 360), y = stickyBefore.y + stickyBefore.height / 2;
      scrolling = { before, stickyBefore, bounds, x, y, input: 'CDP dispatched touchStart/touchMove/touchEnd, no DOM scrollLeft mutation' };
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
      for (let i = 1; i <= 10; i++) {
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x - i * 23, y }] });
        await page.evaluate(() => new Promise(requestAnimationFrame));
      }
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await page.waitForFunction(() => document.querySelector('table').parentElement.scrollLeft > 20);
      const after = await scroller.evaluate((e) => ({ left: e.scrollLeft, width: e.clientWidth, content: e.scrollWidth }));
      const stickyAfter = await cell.boundingBox();
      assert.ok(Math.abs(stickyBefore.x - stickyAfter.x) < 2, 'first column moved');
      scrolling = { ...scrolling, after, stickyAfter };
    }, true);
    await step('12 demo and non-live disclosures readable after scrolling', async () => {
      const label = page.locator('tbody tr').filter({ has: page.getByRole('rowheader', { name: '价格数据类型', exact: true }) });
      assert.match(await label.innerText(), /演示数据.*非实时平台价格/); assert.match(await label.innerText(), /平台同步记录.*非实时平台价格/);
      reading = await label.locator('td').evaluateAll((cells) => cells.map((cell) => { const s = getComputedStyle(cell); return { text: cell.innerText, font: s.fontSize, line: s.lineHeight, clipped: cell.scrollWidth > cell.clientWidth + 1, color: s.color }; }));
      assert.ok(reading.every((r) => parseFloat(r.font) >= 12 && !r.clipped));
      assert.match(await metric('PriceAI 评分', 1), /数据不足/);
    });
    await step('13 refresh restores Compare current specification', async () => {
      await page.reload(); await settled(); assert.equal(params().get(`variant.${a}`), second);
      assert.equal(await group('iPhone 16 Pro').locator('select').inputValue(), second);
      assert.match(await metric('已收录最低价（非实时）'), /6,500/);
    });
    const compareUrl = page.url();
    await step('14 browser back and forward restores prior and current specification', async () => {
      await Promise.all([page.waitForURL((url) => url.searchParams.get(`variant.${a}`) === first), page.goBack()]);
      await settled(); assert.equal(params().get(`variant.${a}`), first);
      // App Router history can update URL before the server-rendered controls.
      // Wait on the actual control contract, never repair its selected value.
      await page.waitForFunction((id) => document.querySelector('select[name="variant.apple-iphone-16-pro"]')?.value === id, first);
      assert.equal(await group('iPhone 16 Pro').locator('select').inputValue(), first);
      await Promise.all([page.waitForURL(compareUrl), page.goForward()]); await settled(); assert.equal(page.url(), compareUrl);
      await page.waitForFunction((id) => document.querySelector('select[name="variant.apple-iphone-16-pro"]')?.value === id, second);
      assert.equal(await group('iPhone 16 Pro').locator('select').inputValue(), second);
    });
    await step('15 remove second product preserves first explicit specification', async () => {
      await tap(group('小米 15').getByRole('link', { name: '移除此商品', exact: true }), 'remove product');
      assert.equal(params().get('products'), a); assert.equal(params().has(`variant.${b}`), false);
      assert.equal(params().get(`variant.${a}`), second);
    });
    await step('16 return search and re-add second; bar remove target', async () => {
      await tap(page.getByRole('link', { name: '返回搜索添加商品（最多4款）', exact: true }), 'return search from Compare');
      await search('小米 15'); await tap(card('小米 15').getByRole('button', { name: '加入对比', exact: true }), 're-add second');
      const remove = page.getByRole('region', { name: '商品对比栏' }).getByRole('button', { name: /移除 小米 15/ });
      await tap(remove, 'Compare bar remove');
      assert.equal(params().get('compare'), a); assert.equal(params().get(`variant.${a}`), second);
      await tap(card('小米 15').getByRole('button', { name: '加入对比', exact: true }), 're-add after bar removal');
      await tap(page.getByRole('link', { name: '开始对比', exact: true }), 'return Compare');
    });
    await step('17 no eligible quote never borrows another Variant', async () => {
      await group('iPhone 16 Pro').locator('select').selectOption('offline-unpriced-variant');
      await tap(group('iPhone 16 Pro').getByRole('button', { name: '更新比较规格' }), 'select unpriced specification');
      assert.equal(await metric('已收录最低价（非实时）'), '暂无数据'); assert.match(await metric('PriceAI 评分'), /数据不足/);
      await group('iPhone 16 Pro').getByText('当前规格暂无合格 已收录报价，不借用其他规格价格。', { exact: true }).waitFor();
    }, true);
    results.push({ name: 'offer expand target', status: 'BLOCKED', reason: 'Existing fixture has three Catalog offers and no live offers, so no extra-quote expand control exists; no invented data.' });
  } catch { process.exitCode = 1; }
  finally {
    fs.writeFileSync(path.join(output, 'result.json'), JSON.stringify({ source: 'offline_fixture', browser: `Microsoft Edge / ${browser.version()}`, device,
      userAgent: await page.evaluate(() => navigator.userAgent).catch(() => null), results, targets, focus, compareFocus, scrolling, reading,
      externalPageRequestsBlocked: blockedRequests.length, pageErrors: errors.length,
      limitations: ['Emulated touch, not physical phone comfort', 'No live/product_only quote fixture or four-product fixture', 'Unexecuted later dependent steps after FAIL are not PASS'] }, null, 2));
    console.log(JSON.stringify({ output, results: results.map(({ name, status, reason }) => ({ name, status, reason })) }));
    await browser.close();
  }
})().catch(() => { console.error('Offline mobile acceptance could not start; no raw dependency data logged.'); process.exitCode = 1; });
