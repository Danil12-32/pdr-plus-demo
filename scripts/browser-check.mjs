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

  for (const width of [320, 390, 768, 1280]) {
    const page = await browser.newPage({ viewport: { width, height: 900 }, isMobile: false, hasTouch: width < 600 });
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.context().route('**/*', (route) => route.request().url().startsWith(origin + '/') ? route.continue() : route.abort());
    await page.goto(origin);
    await page.evaluate(() => document.fonts.ready);
    assert(await page.locator('.hero-photo').evaluate((image) => image.complete && image.naturalWidth > 0));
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
    assert.equal(await page.locator('.mobile-actions').isVisible(), width < 768);

    if (width === 1280) {
      await page.waitForFunction(() => document.querySelector('[data-intro]').dataset.introState === 'playing');
      await page.getByRole('button', { name: 'Пропустить вступление' }).click();
      assert(await page.locator('video').evaluate((movie) => movie.paused));
      assert(await page.locator('[data-brand-visible]').count());
      await page.getByRole('button', { name: 'Смотреть вступление' }).click();
      await page.waitForFunction(() => document.querySelector('video').currentTime > .1 && !document.querySelector('video').paused);
    }

    const slider = page.getByRole('slider', { name: /до и после/ });
    await slider.press('ArrowRight');
    assert.equal(await slider.getAttribute('aria-valuetext'), '61% изображения до ремонта');
    await page.waitForFunction(() => document.querySelector('.before-image').naturalWidth > 0);
    await page.getByRole('button', { name: 'Полировка', exact: true }).click();
    await page.waitForFunction(() => document.querySelector('.before-image').src.includes('polish-before.webp'));
    assert.equal(await page.getByRole('button', { name: 'Полировка', exact: true }).getAttribute('aria-pressed'), 'true');
    await page.getByRole('button', { name: 'Мойка', exact: true }).click();
    await page.waitForFunction(() => document.querySelector('.before-image').src.includes('wash-before.webp'));
    await page.getByRole('button', { name: 'Салон', exact: true }).click();
    await page.waitForFunction(() => document.querySelector('.before-image').src.includes('interior-before.webp'));
    await page.getByLabel('Услуга', { exact: true }).selectOption('polish');
    await page.getByLabel('Количество участков').selectOption('3');
    assert.match(await page.locator('#calc-total').innerText(), /3\s*000/);
    const message = new URL(await page.getByRole('link', { name: 'Уточнить в Telegram' }).getAttribute('href')).searchParams.get('text');
    assert.match(message, /Локальная полировка/);
    assert.match(message, /Количество участков: 3/);
    if (width >= 820) {
      await page.waitForSelector('[data-repair][data-js-motion]');
      for (const stage of ['before', 'during', 'after', 'before']) {
        await page.locator('#stage-' + stage).evaluate((element) => element.scrollIntoView({ behavior: 'instant', block: 'center' }));
        await page.waitForFunction((id) => document.querySelector('[data-repair]').dataset.current === id, stage);
      }
      for (const stage of ['open', 'exploded', 'reassembled', 'depart']) {
        await page.locator('#tech-' + stage).evaluate((element) => element.scrollIntoView({ behavior: 'instant', block: 'center' }));
        await page.waitForFunction((id) => document.querySelector('[data-cutaway]').dataset.current === id, stage);
      }
    } else {
      assert(await page.locator('.chapter-photo').first().isVisible());
    }
    await page.getByText('Какие фото прислать?', { exact: true }).click();
    assert(await page.getByText(/Сделайте общий кадр детали/).isVisible());
    assert.deepEqual(errors, [], width + 'px script errors');

    if (width === 390 || width === 1280) {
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
  assert.equal(await page.locator('.film').first().isVisible(), false, 'Sticky film should respect reduced motion');
  assert.equal(await page.locator('video').getAttribute('src'), null, 'Intro should not autoplay with reduced motion');
  assert(await page.locator('.chapter-photo').first().isVisible());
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
