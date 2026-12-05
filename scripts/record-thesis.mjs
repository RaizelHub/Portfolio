import { chromium } from 'file:///D:/MySystems/collab-canvas/node_modules/playwright/index.mjs';
import {writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const browser=await chromium.launch({channel:'chrome',headless:true});
const context=await browser.newContext({viewport:{width:1920,height:1080},recordVideo:{dir:'portfolio-screenshots/thesis-raw',size:{width:1920,height:1080}}});
const epoch=Date.now(); const page=await context.newPage();
try {
await page.goto('http://127.0.0.1:5190/');
await page.getByRole('button',{name:'Pages',exact:true}).click();
const editor=page.getByRole('textbox',{name:'Manuscript text'});
await editor.waitFor(); await editor.scrollIntoViewIfNeeded(); await page.waitForTimeout(1000);
await page.evaluate(() => window.scrollTo(0, 560)); await page.waitForTimeout(500);
const start=(Date.now()-epoch)/1000;
await editor.click(); await editor.press('Control+Home'); await editor.press('End');
await page.keyboard.type(' — Sample thesis',{delay:100});
assert.ok((await editor.innerText()).includes('Sample thesis'));
await page.waitForTimeout(1500);
await page.getByRole('button',{name:'Toggle chapter navigator'}).click();
await page.getByRole('navigation').filter({has:page.getByRole('button',{name:'Chapter 1: Introduction',exact:true})}).getByRole('button',{name:'Chapter 1: Introduction',exact:true}).click();
await page.waitForTimeout(1200);
await page.getByRole('combobox',{name:'Paragraph style'}).selectOption('2');
assert.ok((await editor.locator('h2').allTextContents()).some(t=>t.includes('Chapter 1')));
await page.waitForTimeout(1800);
await editor.press('Control+End'); await editor.press('End'); await editor.press('Enter');
await page.keyboard.type('Sample research note: document the method and review the evidence.',{delay:65});
assert.ok((await editor.innerText()).includes('Sample research note'));
await page.waitForTimeout(2000);
const elapsed=(Date.now()-epoch)/1000-start; if(elapsed<24) await page.waitForTimeout((24-elapsed)*1000);
await page.screenshot({path:'portfolio-screenshots/thesis-final.png'});
const video=page.video(); await context.close();
await writeFile('portfolio-screenshots/thesis-recording.json',JSON.stringify({raw:await video.path(),start}));
console.log('PASS thesis editing, chapter navigation, heading style, sample paragraph');
} finally {await browser.close();}

