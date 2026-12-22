/* eslint-disable @typescript-eslint/no-require-imports -- standalone Node preload/CLI */
const { chromium } = require('playwright-core');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');

(async () => {
  const output = fs.mkdtempSync(path.join(os.tmpdir(), 'priceai-consumer-smoke-'));
  const browser = await chromium.launch({ channel: 'msedge', headless: true,
    args: ['--disable-background-networking', '--disable-component-update', '--no-first-run'] });
  const results = [];
  try {
    for (const width of [1280, 390]) {
      const context = await browser.newContext({ viewport: { width, height: width === 390 ? 844 : 720 }, serviceWorkers: 'block' });
      let denied = 0;
      await context.route('**/*', (route) => {
        const url = new URL(route.request().url());
        if (url.origin !== 'http://127.0.0.1:3415') { denied++; return route.abort(); }
        return route.continue();
      });
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', () => errors.push('page_error'));
      for (const [name, route] of [
        ['home', '/'], ['search', '/search?q=iPhone%2016%20Pro'],
        ['detail', '/products/apple-iphone-16-pro?viewVariant=apple-iphone-16-pro-512GB-%E7%99%BD%E8%89%B2'],
        ['compare', '/compare?products=apple-iphone-16-pro,xiaomi-15'],
      ]) {
        const response = await page.goto('http://127.0.0.1:3415' + route, { waitUntil: 'networkidle', timeout: 120000 });
        if (!response || response.status() !== 200) throw Error('local_page_failed');
        await page.getByText('离线测试数据，非真实平台报价；网络与生产依赖已隔离。').waitFor();
        if (name === 'detail' && await page.locator('select[name="viewVariant"]').inputValue() !== 'apple-iphone-16-pro-512GB-白色') throw Error('variant_mismatch');
        if (name === 'compare') {
          await page.getByRole('heading', { name: 'iPhone 16 Pro', exact: true }).waitFor();
          await page.getByRole('heading', { name: '小米 15', exact: true }).waitFor();
          if (width === 390) await page.getByText('左右滑动查看其他商品，左侧对比项保持固定。').waitFor({ state: 'visible' });
          await page.locator('select').first().selectOption('apple-iphone-16-pro-512GB-白色');
          await Promise.all([page.waitForURL(/variant\./), page.getByRole('button', { name: '更新比较规格' }).first().click()]);
          await page.getByText('用户已选择规格').waitFor();
        }
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
        if (overflow) throw Error('page_horizontal_overflow');
        await page.screenshot({ path: path.join(output, `${name}-${width}.png`), fullPage: true });
        if (name === 'home') {
          await page.locator('#compare-search-input').fill('iPhone 16 Pro');
          await Promise.all([page.waitForURL(/\/search\?/), page.getByRole('button', { name: '开始比价', exact: true }).click()]);
          await page.getByRole('heading', { name: /iPhone 16 Pro/ }).first().waitFor();
        }
        if (name === 'detail') {
          await page.locator('select[name="viewVariant"]').selectOption('apple-iphone-16-pro-256GB-黑色');
          await Promise.all([page.waitForURL((url) => url.searchParams.get('viewVariant') === 'apple-iphone-16-pro-256GB-黑色'), page.getByRole('button', { name: '查看此规格' }).click()]);
        }
        if (name === 'compare' && width === 390) {
          const scrolled = await page.locator('table').locator('..').evaluate((element) => { element.scrollLeft = 180; return element.scrollLeft > 0; });
          if (!scrolled) throw Error('contained_scroll_failed');
        }
        results.push({ page: name, width, status: 'pass', pageHorizontalOverflow: overflow });
      }
      if (denied || errors.length) throw Error('unexpected_resource_or_page_error');
      await context.close();
    }
    fs.writeFileSync(path.join(output, 'result.json'), JSON.stringify({ source: 'offline_fixture', results, externalRequestsSent: 0 }, null, 2));
    console.log(JSON.stringify({ output, results }));
  } finally { await browser.close(); }
})().catch(() => { console.error('Offline consumer smoke failed; no raw network data logged.'); process.exitCode = 1; });
