/* eslint-disable @typescript-eslint/no-require-imports -- offline browser acceptance */
const { chromium } = require('playwright-core'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
(async () => {
  const output = fs.mkdtempSync(path.join(os.tmpdir(), 'priceai-boundaries-'));
  const browser = await chromium.launch({ channel:'msedge', headless:true, args:['--disable-background-networking','--disable-component-update','--no-first-run'] });
  const results = []; let denied = 0, errors = 0;
  const slugs = ['apple-iphone-16-pro','xiaomi-15','huawei-mate-70-pro','oppo-find-x8','vivo-x200'];
  const names = ['iPhone 16 Pro','小米 15','Mate 70 Pro','Find X8','X200'];
  const a = slugs[0], v = `${a}-512GB-白色`, origin = 'http://127.0.0.1:3415';
  try {
    for (const width of [1280,390]) {
      const context = await browser.newContext({ viewport:{width,height:width===390?844:720}, hasTouch:width===390,isMobile:width===390,serviceWorkers:'block' });
      await context.route('**/*', r => { if(new URL(r.request().url()).origin!==origin){denied++;return r.abort();}return r.continue(); });
      const page = await context.newPage(); page.setDefaultTimeout(15000); page.on('pageerror',()=>errors++);
      const card = name => page.locator('article').filter({has:page.getByRole('heading',{name,exact:true})});
      async function settle(){await page.waitForLoadState('networkidle');await page.getByText('离线测试数据，非真实平台报价；网络与生产依赖已隔离。',{exact:true}).waitFor();}
      async function go(route){const r=await page.goto(origin+route,{timeout:120000});await settle();return r.status();}
      async function press(target, changes=true){const before=page.url(); if(changes)await Promise.all([page.waitForURL(u=>u.href!==before),width===390?target.tap():target.click()]);else await(width===390?target.tap():target.click());await settle();}
      async function check(name, fn){try{await fn();assert.equal(denied,0);assert.equal(errors,0);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);results.push({name,width,status:'PASS',url:page.url(),controls:await page.locator('main select').evaluateAll(es=>es.map(e=>({name:e.name,value:e.value}))),table:await page.locator('tbody').innerText().catch(()=>null)});}catch(e){const screenshot=`failure-${width}-${results.length}.png`;await page.screenshot({path:path.join(output,screenshot),fullPage:true});results.push({name,width,status:'FAIL',url:page.url(),reason:e.message,screenshot});process.exitCode=1;}}
      await check('synthetic product_only and conditional cards expand/collapse',async()=>{
        await go('/search?q=iPhone%2016%20Pro'); const section=page.getByRole('region',{name:'实时拼多多报价',exact:true});
        assert.equal(await section.locator('li').count(),3);await press(section.getByRole('button',{name:'查看其余 3 条拼多多报价'}),false);
        assert.equal(await section.locator('li').count(),6); assert.match(await section.innerText(),/合成测试参考报价/);assert.match(await section.innerText(),/需满足平台拼团条件/);assert.match(await section.innerText(),/具体规格待确认/);
        assert.match(await card(names[0]).innerText(),/6,500/);assert.match(await card(names[0]).innerText(),/73/);
        const button=section.getByRole('button',{name:'收起拼多多报价'});await button.scrollIntoViewIfNeeded();const box=await button.boundingBox();assert.ok(box.height>=44);
        await page.screenshot({path:path.join(output,`expanded-${width}.png`)});await press(button,false);assert.equal(await section.locator('li').count(),3);
        await go(`/compare?products=${a},${slugs[1]}&variant.${a}=${encodeURIComponent(v)}`);
        const row=page.locator('tbody tr').filter({has:page.getByRole('rowheader',{name:'已收录最低价（非实时）',exact:true})});assert.match(await row.locator('td').first().innerText(),/6,500/);
      });
      await check('four-item limit; fifth denied; native toggle and re-add',async()=>{
        await go('/search');for(let i=0;i<4;i++)await press(card(names[i]).getByRole('button',{name:'加入对比',exact:true}));
        await press(card(names[4]).getByRole('button',{name:'加入对比',exact:true}),false);await page.getByText('最多可同时对比 4 款商品',{exact:true}).waitFor();
        assert.equal(new URL(page.url()).searchParams.get('compare').split(',').length,4);
        await press(card(names[0]).getByRole('button',{name:'已加入对比',exact:true}));await press(card(names[4]).getByRole('button',{name:'加入对比',exact:true}));
        assert.equal(new URL(page.url()).searchParams.get('compare').split(',').length,4);
      });
      await check('overflow/duplicate products URL keeps first four and explicit Variant',async()=>{
        await go(`/compare?products=${slugs.join(',')},${a}&variant.${a}=${encodeURIComponent(v)}`);assert.equal(await page.locator('main select').count(),4);assert.equal(await page.locator(`select[name="variant.${a}"]`).inputValue(),v);
      });
      for(const [label,suffix] of [['missing','foreign'],['cross-product',`${slugs[1]}-256GB-黑色`],['duplicate',`${encodeURIComponent(v)}&variant.${a}=${encodeURIComponent(v)}`],['empty','']]){
        await check(`invalid Compare Variant ${label} with valid other product`,async()=>{
          await go(`/compare?products=${a},${slugs[1]}&variant.${a}=${suffix}`);await page.reload();await settle();assert.equal(await page.locator(`select[name="variant.${a}"]`).inputValue(),'');
          const row=page.locator('tbody tr').filter({has:page.getByRole('rowheader',{name:'已收录最低价（非实时）',exact:true})});assert.equal(await row.locator('td').first().innerText(),'暂无数据');
          assert.notEqual(await page.locator(`select[name="variant.${slugs[1]}"]`).inputValue(),'');
        });
      }
      await check('invalid detail viewVariant; duplicate parameter; cross Product',async()=>{
        for(const value of ['foreign',`${slugs[1]}-256GB-黑色`,`${encodeURIComponent(v)}&viewVariant=${encodeURIComponent(v)}`]){
          await go(`/products/${a}?viewVariant=${value}`);await page.getByText('所选规格无效或不属于此商品，请重新选择。当前无有效规格报价，暂不评分，AI 购买建议暂不可用。',{exact:true}).waitFor();
        }
      });
      await check('nonexistent Product gives 404',async()=>{assert.equal(await go('/products/nonexistent-product'),404);});
      await check('incomplete products and orphan Variant never add product',async()=>{
        await go(`/compare?products=,,missing,${slugs[1]},${slugs[1]}&variant.${a}=${encodeURIComponent(v)}`);assert.equal(await page.locator('main select').count(),1);
        await press(page.getByRole('link',{name:'返回搜索添加商品（最多4款）'}));assert.equal(new URL(page.url()).searchParams.has(`variant.${a}`),false);
      });
      await check('invalid detail history restores invalid state',async()=>{
        await go(`/products/${a}?viewVariant=foreign`);await go(`/products/${a}?viewVariant=${encodeURIComponent(v)}`);await page.goBack();await settle();await page.getByText(/所选规格无效或不属于此商品，请重新选择。当前无有效规格报价/).waitFor();await page.goForward();await settle();assert.equal(await page.locator('select[name="viewVariant"]').inputValue(),v);
      });
      await check('unpriced Variant never borrows price',async()=>{
        await go(`/compare?products=${a},${slugs[1]}&variant.${a}=offline-unpriced-variant`);assert.match(await page.locator('tbody').innerText(),/暂无数据/);await page.getByText('当前规格暂无合格 已收录报价，不借用其他规格价格。',{exact:true}).waitFor();
      });
      await context.close();
    }
  } finally { fs.writeFileSync(path.join(output,'result.json'),JSON.stringify({source:'offline_fixture',browser:browser.version(),denied,errors,results},null,2));console.log(JSON.stringify({output,results:results.map(({name,width,status,reason})=>({name,width,status,reason}))}));await browser.close(); }
})().catch(()=>{console.error('Offline boundaries failed');process.exitCode=1;});
