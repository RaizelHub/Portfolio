import assert from 'node:assert/strict';
import {chromium} from 'file:///D:/MySystems/collab-canvas/node_modules/playwright/index.mjs';
import {mkdir} from 'node:fs/promises';
const id='55d8c1db-9654-41c4-bfb2-76e3ac0c6dfc', label='One screen sync demo';
async function attach(port){const b=await chromium.connectOverCDP(`http://127.0.0.1:${port}`);const p=b.contexts().flatMap(c=>c.pages()).find(p=>p.url().includes(id));if(!p)throw Error(`No shared board at CDP ${port}`);await p.getByText('Connected',{exact:false}).first().waitFor({timeout:90000});return {b,p};}
const owner=await attach(9222),guest=await attach(9223),page=owner.p,other=guest.p;
assert.equal(await other.getByText(label,{exact:true}).count(),0);
const dir='portfolio-screenshots/single-view-frames';await mkdir(dir,{recursive:true});let i=0,active=true;
const capture=(async()=>{while(active){try{await page.screenshot({path:`${dir}/frame-${String(i++).padStart(4,'0')}.png`,animations:'disabled'});}catch{}await page.waitForTimeout(250);}})();
try{const start=Date.now();await page.getByRole('button',{name:'Note — N',exact:true}).click();await page.mouse.click(900,470);const input=page.locator('[contenteditable="true"]').last();await input.waitFor({timeout:10000});await input.pressSequentially(label,{delay:90});await page.keyboard.press('Escape');
const note=page.locator('.tl-note__container').filter({hasText:label}).last();await note.waitFor({state:'visible',timeout:10000});await other.locator('.tl-note__container').filter({hasText:label}).last().waitFor({state:'attached',timeout:30000});let a=await note.boundingBox(),b=await other.locator('.tl-note__container').filter({hasText:label}).last().boundingBox();assert.ok(a&&b&&Math.abs(a.x-b.x)<4&&Math.abs(a.y-b.y)<4,'note created at same position in collaborator view');
await page.waitForTimeout(800);await page.mouse.move(a.x+a.width/2,a.y+24);await page.mouse.down();await page.mouse.move(a.x+a.width/2+130,a.y+110,{steps:24});await page.mouse.up();
await other.waitForFunction(({label,x,y})=>{const e=[...document.querySelectorAll('.tl-note__container')].find(el=>el.innerText.includes(label));if(!e)return false;const r=e.getBoundingClientRect();return Math.abs(r.x-x)<5&&Math.abs(r.y-y)<5},{label,x:a.x+130,y:a.y+86},{timeout:20000});
await page.waitForTimeout(Math.max(0,16000-(Date.now()-start)));const final=await note.boundingBox(),guestBox=await other.locator('.tl-note__container').filter({hasText:label}).last().boundingBox();assert.ok(final&&guestBox&&final.x> a.x+80&&Math.abs(final.x-guestBox.x)<5&&Math.abs(final.y-guestBox.y)<5);
console.log(JSON.stringify({verified:true,label,initial:[a.x,a.y],ownerFinal:[final.x,final.y],guestFinal:[guestBox.x,guestBox.y],frames:i,seconds:(Date.now()-start)/1000}));
}finally{active=false;await capture;owner.b.close();guest.b.close();}
process.exit(0);



