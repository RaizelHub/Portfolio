import assert from 'node:assert/strict';
import { chromium } from 'file:///D:/MySystems/collab-canvas/node_modules/playwright/index.mjs';
import { mkdir } from 'node:fs/promises';
const board='55d8c1db-9654-41c4-bfb2-76e3ac0c6dfc', label='Live sync — two users';
async function attach(port){const b=await chromium.connectOverCDP(`http://127.0.0.1:${port}`);const p=b.contexts().flatMap(c=>c.pages()).find(p=>p.url().includes(board));if(!p)throw Error(`No board on ${port}`);await p.getByText('Connected',{exact:false}).first().waitFor({timeout:90000});return {b,p};}
const owner=await attach(9222), guest=await attach(9223), out='portfolio-screenshots/two-user-frames';await mkdir(out,{recursive:true});
const source=owner.p.locator('.tl-note__container').filter({hasText:label});assert.equal(await source.count(),0);
let frame=0,recording=true;const capture=(async()=>{while(recording){const name=String(frame++).padStart(4,'0');await Promise.all([owner.p.screenshot({path:`${out}/owner-${name}.png`,animations:'disabled'}),guest.p.screenshot({path:`${out}/guest-${name}.png`,animations:'disabled'})]);await owner.p.waitForTimeout(350);}})();
try{
 const start=Date.now();await owner.p.getByRole('button',{name:'Note — N',exact:true}).click();await owner.p.mouse.click(950,430);const editor=owner.p.locator('[contenteditable="true"]').last();await editor.waitFor({timeout:10000});await editor.pressSequentially(label,{delay:80});await owner.p.keyboard.press('Escape');
 const remoteNote=guest.p.locator('.tl-note__container').filter({hasText:label});await remoteNote.waitFor({state:'visible',timeout:25000});await owner.p.waitForTimeout(1200);
 const a=await source.last().boundingBox(),b=await remoteNote.boundingBox();assert.ok(a&&b);assert.ok(Math.abs(a.x-b.x)<4&&Math.abs(a.y-b.y)<4,'new note position matches in both users');
 await owner.p.mouse.move(a.x+a.width/2,a.y+24);await owner.p.mouse.down();await owner.p.mouse.move(a.x+a.width/2+110,a.y+100,{steps:20});await owner.p.mouse.up();
 await guest.p.waitForFunction(({text,x})=>{const e=[...document.querySelectorAll('.tl-note__container')].find(e=>e.innerText.includes(text));return !!e&&Math.abs(e.getBoundingClientRect().x-x)<5},{text:label,x:a.x+110},{timeout:15000});
 await owner.p.waitForTimeout(Math.max(0,18000-(Date.now()-start)));const moved=await remoteNote.boundingBox();assert.ok(moved&&moved.x>a.x+70,'collaborator sees moved note');
 console.log(JSON.stringify({verified:true,label,initialX:a.x,ownerFinalX:(await source.last().boundingBox()).x,guestFinalX:moved.x,frames:frame,duration:(Date.now()-start)/1000}));
}finally{recording=false;await capture;owner.b.close();guest.b.close();}
process.exit(0);
