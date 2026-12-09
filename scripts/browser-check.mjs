import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { chromium } from 'playwright-core';

const require = createRequire(import.meta.url);
const axe = require.resolve('axe-core/axe.min.js');
const origin = 'http://127.0.0.1:4173';
const server = spawn(process.execPath, ['scripts/site.mjs', 'serve', '4173'], { stdio: ['ignore', 'pipe', 'inherit'] });
let browser;

try {
  await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('Preview did not start')), 8000);
    server.once('error', reject);
    server.once('exit', (code) => reject(new Error('Preview exited: ' + code)));
    server.stdout.once('data', () => { clearTimeout(timeout); resolve(); });
  });
  browser = await chromium.launch({ channel: 'chrome' });

  for (const [width,height,touch] of [[320,568,true],[390,844,true],[430,932,true],[667,375,true],[768,1024,true],[820,1180,true],[844,390,true],[1024,768,true],[1280,900,false],[1920,1080,false]]) {
    const page = await browser.newPage({ viewport: { width, height }, isMobile: touch, hasTouch: touch });
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.context().route('**/*', (route) => route.request().url().startsWith(origin + '/') ? route.continue() : route.abort());
    await page.goto(origin);
    await page.evaluate(() => document.fonts.ready);
    await page.addStyleTag({content:'html {scroll-behavior:auto !important}' });
    assert(await page.locator('.hero video').evaluate((video) => video.loop && video.muted && video.playsInline));
    const geometry = await page.evaluate(() => {
      const viewport = document.documentElement.clientWidth;
      const titleRange = document.createRange();
      titleRange.selectNodeContents(document.querySelector('h1'));
      const title = titleRange.getBoundingClientRect();
      const clipped = [...document.querySelectorAll('.site-header a, .hero-actions a, .mobile-actions a')]
        .filter((link) => link.getClientRects().length)
        .filter((link) => {
          const box = link.getBoundingClientRect();
          return box.left < -1 || box.right > viewport + 1;
        })
        .map((link) => link.innerText);
      return { overflow: document.documentElement.scrollWidth > viewport, title: title.right <= viewport + 1, clipped };
    });
    assert.equal(geometry.overflow, false, width + 'px horizontal overflow');
    assert(geometry.title, width + 'px hero heading clipped');
    assert.deepEqual(geometry.clipped, [], width + 'px links clipped');
    assert.equal(await page.locator('.mobile-actions').isVisible(), width < 768 && height > 520);

    await page.waitForFunction(() => document.querySelector('video').currentTime > .1);
    assert.equal(await page.locator('.motion,.timeline,video[controls]').count(),0);
    const toggle=page.locator('.motion-setting');
    await toggle.focus();
    await toggle.press('Enter');
    assert(await page.locator('.hero video').evaluate(v=>v.paused));
    await toggle.press('Enter');
    await page.waitForFunction(()=>!document.querySelector('video').paused);
    await toggle.press('Tab');
    if(width<=900){
      await page.locator('.compact-nav summary').tap();
      await page.locator('.compact-nav a[href="#work"]').tap();
      assert.equal(await page.locator('.compact-nav').evaluate(m=>m.open),false);
    }
    for(const selector of ['.estimate-car','[data-service="dent"] img']){
      await page.locator(selector).evaluate(img=>{img.loading='eager';return img.decode()});
    }
    if(touch){
      const lamp=page.locator('.lamp');
      await lamp.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
      const box=await lamp.boundingBox();
      await page.touchscreen.tap(box.x+box.width*.42,Math.max(box.y+5,Math.min(height/2,box.y+box.height*.5)));
      const first=await page.locator('#beam').inputValue();
      await page.touchscreen.tap(box.x+box.width*.58,Math.max(box.y+5,Math.min(height/2,box.y+box.height*.5)));
      assert.notEqual(await page.locator('#beam').inputValue(),first,'touch lamp '+width);
    }
    await page.locator('#beam').press('ArrowRight');
    assert(await page.locator('.lamp canvas').evaluate(c=>c.getContext('2d').getImageData(0,0,c.width,c.height).data.some(x=>x)));
    const slider = page.getByRole('slider', { name: /до и после/ });
    await slider.press('ArrowRight');
    assert.equal(await slider.getAttribute('aria-valuetext'), '61% изображения до ремонта');
    await page.waitForFunction(() => document.querySelector('.before-image').naturalWidth > 0);
    await page.getByRole('button', { name: 'Полировка', exact: true }).click();
    await page.waitForFunction(() => document.querySelector('.before-image').src.includes('polish-after.webp'));
    assert.equal(await page.getByRole('button', { name: 'Полировка', exact: true }).getAttribute('aria-pressed'), 'true');
    assert(await page.locator('.swirls').isVisible());
    await page.getByRole('button',{name:'Вмятина',exact:true}).click();
    await page.waitForSelector('.before-image:visible');
    assert(await page.locator('.before-image').evaluate(img=>getComputedStyle(img).maskImage.includes('radial-gradient')));
    for (const selector of ['.polish-scene','.tile.reel','.reviews-section']) {
      const reel=page.locator(selector).first();
      await reel.evaluate(el=>el.scrollIntoView({behavior:'instant',block:'center'}));
      await reel.locator('video').evaluate(v=>new Promise((resolve,reject)=>{
        if(v.currentTime>0&&!v.paused)return resolve();
        v.addEventListener('timeupdate',()=>resolve(),{once:true});
        setTimeout(()=>reject(Error('Video did not start '+v.src)),10000);
      }));
    }
    await page.locator('.tile [data-pick="chip"]').click();
    assert.equal(await page.locator('#calc-service').inputValue(),'chip');
    await page.getByLabel('Услуга', { exact: true }).selectOption('polish');
    await page.getByLabel('Количество участков').selectOption('3');
    assert.match(await page.locator('#calc-total').innerText(), /3\s*000/);
    const message = new URL(await page.getByRole('link', { name: 'Уточнить в Telegram' }).getAttribute('href')).searchParams.get('text');
    assert.match(message, /Локальная полировка/);
    assert.match(message, /Количество участков: 3/);
    await page.getByText('Какие фото прислать?', { exact: true }).click();
    assert(await page.getByText(/Сделайте общий кадр детали/).isVisible());
    assert.deepEqual(errors, [], width + 'px script errors');

    if ([390,768,1280].includes(width)) {
      await page.addScriptTag({ path: axe });
      const violations = await page.evaluate(async () => {
        const { violations } = await window.axe.run({ runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] });
        return violations.map((item) => [item.id, item.nodes.map((node) => node.target.join(' '))]);
      });
      assert.deepEqual(violations, [], width + 'px accessibility violations');
    }
    await page.close();
    console.log('Chrome passed at ' + width + 'px.');
  }

  const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce' });
  await page.context().route('**/*', (route) => route.request().url().startsWith(origin + '/') ? route.continue() : route.abort());
  await page.goto(origin);
  assert(await page.locator('.hero video').evaluate(v=>v.paused));
  assert(await page.locator('#beam').isVisible());
  await page.getByRole('link', { name: 'Открыть Telegram' }).click();
  await page.waitForURL('**/thanks.html');
  assert(await page.getByRole('heading', { name: 'Спасибо, что заглянули.' }).isVisible());
  const missing = await page.goto(origin + '/deep/missing/page');
  assert.equal(missing.status(), 404);
  await page.getByRole('link', { name: 'Вернуться на главную' }).click();
  assert.equal(page.url(), origin + '/');
  console.log('Reduced motion, contact handoff and 404 passed.');
} finally {
  await browser?.close();
  server.kill();
}
