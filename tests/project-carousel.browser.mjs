import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
const { chromium } = await import(process.env.PORTFOLIO_PLAYWRIGHT_PATH ? pathToFileURL(process.env.PORTFOLIO_PLAYWRIGHT_PATH).href : 'playwright');
const base = process.env.PORTFOLIO_BASE_URL || 'http://127.0.0.1:5184';
const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
  for (const [width, count] of [[375, 1], [900, 2], [1536, 3]]) {
    const context = await browser.newContext({ viewport: { width, height: 1000 }, reducedMotion: 'reduce' });
    await context.route('**/*', route => new URL(route.request().url()).origin === base ? route.continue() : route.fulfill({ status: 200, body: '[]', contentType: 'application/json' }));
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(`${base}/projects`);
    const viewport = page.locator('.carousel-viewport');
    await page.locator('.carousel-slide').first().waitFor();
    const geometry = await page.evaluate(() => {
      const viewport = document.querySelector('.carousel-viewport').getBoundingClientRect();
      const slides = [...document.querySelectorAll('.carousel-slide')].map(el => el.getBoundingClientRect());
      return { count: Math.round((viewport.width + 20) / slides[0].width), overflow: document.documentElement.scrollWidth > innerWidth, heights: slides.map(r => r.height) };
    });
    assert.equal(geometry.count, count);
    assert.equal(geometry.overflow, false);
    assert.equal(new Set(geometry.heights).size, 1);
    const position = page.locator('.carousel-position');
    const number = async () => Number((await position.innerText()).match(/\d+/)[0]);
    assert.equal(await number(), 1);
    await page.getByRole('button', { name: 'Previous project', exact: true }).click();
    assert.equal(await number(), 16);
    await page.getByRole('button', { name: 'Next project', exact: true }).click();
    assert.equal(await number(), 1);
    await viewport.focus();
    await page.keyboard.press('ArrowRight');
    assert.equal(await number(), 2);
    await page.keyboard.press('ArrowLeft');
    assert.equal(await number(), 1);
    const box = await viewport.boundingBox();
    await page.mouse.move(box.x + box.width * .8, box.y + 60);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * .2, box.y + 60, { steps: 20 });
    await page.mouse.up();
    await page.waitForTimeout(600);
    assert.equal(page.url(), `${base}/projects`);
    assert.notEqual(await number(), 1);
    await page.getByRole('searchbox').fill('CollabCanvas');
    await page.waitForTimeout(200);
    assert.equal(await page.locator('.carousel-slide').count(), 1);
    assert.equal(await page.getByRole('button', { name: 'Next project', exact: true }).isDisabled(), true);
    await page.locator('.carousel-slide .text-link').click();
    await page.waitForURL('**/projects/collabcanvas');
    await page.goto(base);
    assert.equal(await page.locator('.carousel-slide').count(), 16);
    assert.deepEqual(errors, []);
    await page.screenshot({ path: `portfolio-screenshots/carousel-${width}.png`, fullPage: true });
    console.log(`PASS ${width}px: ${count} cards, equal heights, no overflow, loop, keyboard, drag, filters, links, home`);
    await context.close();
  }
  const context = await browser.newContext({ viewport: { width: 390, height: 900 }, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  await page.goto(`${base}/projects`);
  const gallery = page.locator('.carousel-viewport');
  await gallery.scrollIntoViewIfNeeded();
  const box = await gallery.boundingBox();
  const cdp = await context.newCDPSession(page);
  const y = Math.max(box.y + 80, 150);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 330, y }] });
  for (let x = 310; x >= 60; x -= 25) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y }] });
    await page.waitForTimeout(16);
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(700);
  assert.notEqual(await page.locator('.carousel-position [aria-hidden]').innerText(), '01 / 16');
  assert.equal(page.url(), `${base}/projects`);
  await page.locator('.carousel-slide').nth(8).locator('a').first().focus();
  await page.waitForTimeout(600);
  const focusedVisible = await page.evaluate(() => {
    const a = document.activeElement.getBoundingClientRect();
    const v = document.querySelector('.carousel-viewport').getBoundingClientRect();
    return a.left >= v.left - 2 && a.right <= v.right + 2;
  });
  assert.equal(focusedVisible, true);
  console.log('PASS touch swipe with normal motion and offscreen link focus reveal');
  await context.close();
} finally { await browser.close(); }
