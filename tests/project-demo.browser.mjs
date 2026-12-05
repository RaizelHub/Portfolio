import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
const { chromium } = await import(process.env.PORTFOLIO_PLAYWRIGHT_PATH ? pathToFileURL(process.env.PORTFOLIO_PLAYWRIGHT_PATH).href : 'playwright');
const browser=await chromium.launch({channel:'chrome',headless:true});
try {
 for(const mobile of [false,true]) {
  const context=await browser.newContext({viewport:{width:mobile?390:1440,height:900},hasTouch:mobile,isMobile:mobile});
  const page=await context.newPage();
  await page.goto('http://127.0.0.1:5184/projects');
  const media=page.locator('.project-demo-media');
  await media.scrollIntoViewIfNeeded();
  const preview=media.locator('video');
  assert.equal(await preview.getAttribute('src'),null);
  if(!mobile) {
   await media.hover();
   await page.waitForFunction(()=>document.querySelector('.project-demo-preview').currentTime > .1);
   assert.equal(await preview.evaluate(v=>v.muted),true);
   await page.mouse.move(0,0);
   assert.equal(await preview.evaluate(v=>v.paused),true);
  }
  await page.getByRole('button',{name:'Play CollabCanvas demo',exact:true}).click();
  const player=page.locator('dialog video');
  await page.waitForFunction(()=>document.querySelector('dialog video').currentTime>.1);
  const meta=await player.evaluate(v=>({width:v.videoWidth,height:v.videoHeight,duration:v.duration,muted:v.muted}));
  assert.equal(meta.width,1920);assert.equal(meta.height,1080);assert.ok(meta.duration>=23 && meta.duration<=25);assert.equal(meta.muted,true);
  await page.getByRole('button',{name:'Thesis / Pages',exact:true}).click();
  await page.waitForFunction(()=>document.querySelector('dialog video').currentSrc.includes('thesis') && document.querySelector('dialog video').currentTime>.1);
  assert.equal(await player.evaluate(v=>v.videoWidth),1920);
  await page.getByRole('button',{name:'Two users',exact:true}).click();
  await page.waitForFunction(()=>document.querySelector('dialog video').currentSrc.includes('live-collaboration') && document.querySelector('dialog video').currentTime>.1);
  const collaboration=await player.evaluate(v=>({width:v.videoWidth,height:v.videoHeight,duration:v.duration}));
  assert.equal(collaboration.width,1920);assert.equal(collaboration.height,1080);assert.ok(collaboration.duration>=15);
  await page.keyboard.press('Escape');
  await page.waitForFunction(()=>document.querySelector('dialog video').paused);
  assert.equal(await page.locator('dialog').isVisible(),false);
  await page.emulateMedia({reducedMotion:'reduce'});
  await media.hover();
  assert.equal(await preview.evaluate(v=>v.paused),true);
  const route=await media.locator('a').getAttribute('href');
  await media.locator('a').click({position:{x:20,y:20}});
  await page.waitForURL(`**${route}`);
  console.log(`PASS ${mobile?'mobile':'desktop'}: lazy playback, whiteboard/thesis/two-user videos, 1080p, mute, close/Escape, reduced motion, case-study link`);
  await context.close();
 }
} finally {await browser.close();}


