import test from 'node:test';
import assert from 'node:assert/strict';
const key='fieldwork.game.v1';
const startup=process.env.FIELDWORK_STARTUP;
test(startup ? 'the app handles '+startup+' startup state' : 'difficulty, marking, loss, recovery and win through the app handlers',async()=>{
 let timer,now=1000,focused,seed=42;
 const store=new Map();
 if(startup==='damaged')store.set(key,'{truncated');
 if(startup==='restore'){
  const {createGame,reveal,encode,seeded}=await import('../../src/game.ts');
  const g=createGame('intermediate');
  reveal(g,85,500,seeded(42));
  store.set(key,encode(g,950));
 }
 class E{
  children=[];attrs={};events={};dataset={};style={setProperty(){}};classList={toggle(){}};
  append(e){this.children.push(e);}
  replaceChildren(){this.children=[];}
  setAttribute(k,v){this.attrs[k]=v;}
  addEventListener(k,f){this.events[k]=f;}
  emit(k,e={}){let prevented=false;this.events[k]?.({target:this,preventDefault(){prevented=true;},...e});return prevented;}
  querySelectorAll(){return this.children.flatMap(r=>r.children);}
  querySelector(s){return this.querySelectorAll().find(x=>x.dataset.index===s.match(/"(\d+)"/)?.[1]);}
  closest(s){return s==='.cell'&&this.dataset.index!==undefined?this:null;}
  focus(){focused=Number(this.dataset.index);}
 }
 const ids=new Map();
 const el=id=>{if(!ids.has(id))ids.set(id,new E());return ids.get(id);};
 const presets=['beginner','intermediate','expert'].map(d=>Object.assign(new E(),{dataset:{difficulty:d}}));
 const saved=()=>JSON.parse(store.get(key)).game;
 const cell=i=>el('board').querySelectorAll()[i];
 const event=(kind,i,patch)=>el('board').emit(kind,{target:cell(i),...patch});
 const k=(i,key,repeat=false)=>event('keydown',i,{key,repeat});
 const originalNow=Date.now,originalInterval=globalThis.setInterval,originalRandom=Math.random;
 Math.random=()=>((seed=(1664525*seed+1013904223)>>>0)/4294967296);
 Date.now=()=>now;
 Object.assign(globalThis,{document:{querySelector:s=>el(s.slice(1)),getElementById:el,createElement:()=>new E(),querySelectorAll:()=>presets},window:new E(),localStorage:{getItem:k=>{if(startup==='unavailable')throw new Error('read blocked');return store.get(k)??null;},setItem:(k,v)=>{if(startup==='unavailable')throw new Error('write blocked');store.set(k,v);}},setInterval(fn){timer=fn;}});
 try {
  await import('../../src/main.ts');
  if(startup==='unavailable'){
   assert.equal(el('state-label').textContent,'Uncharted ground');
   assert.match(el('storage-note').textContent,/Device storage is unavailable/);
   event('click',40);
   assert.equal(el('state-label').textContent,'One square at a time');
   assert.equal(store.size,0);
   return;
  }
  if(startup==='restore'){
   assert.match(el('status').textContent,/Your field is restored/);
   assert.equal(el('board').attrs['aria-colcount'],'16');
   assert.equal(saved().elapsedMs,450);
   return;
  }
  if(startup==='damaged'){
   assert.match(el('status').textContent,/could not be restored/);
   assert.equal(saved().status,'ready');
   return;
  }
  assert.equal(el('state-label').textContent,'Uncharted ground');
  presets[1].emit('click');assert.equal(el('board').attrs['aria-colcount'],'16');
  assert.equal(presets[1].attrs['aria-pressed'],'true');
  presets[0].emit('click');assert.equal(el('board').attrs['aria-colcount'],'9');
  event('focusin',0);assert.equal(cell(0).tabIndex,0);
  assert.ok(k(0,'End'));assert.equal(focused,8);
  assert.ok(k(8,'ArrowDown'));assert.equal(focused,17);
  assert.ok(k(17,'Home'));assert.equal(focused,9);
  assert.ok(k(9,'f'));assert.equal(cell(9).textContent,'⚑');
  k(9,'f',true);assert.equal(cell(9).textContent,'⚑');
  el('flag-mode').emit('click');assert.equal(el('mode-value').textContent,'on');
  event('click',9);assert.equal(el('status').textContent,'Flag removed.');
  event('click',9);assert.equal(cell(9).textContent,'⚑');
  el('flag-mode').emit('click');
  k(9,'Enter');assert.match(el('status').textContent,/Remove the flag/);
  assert.ok(event('contextmenu',9));assert.equal(cell(9).textContent,'');
  k(40,' ',true);assert.equal(saved().status,'ready');
  k(40,' ');assert.equal(saved().status,'active');
  event('contextmenu',40);assert.match(el('status').textContent,/cannot be flagged/);
  now=4000;timer();assert.equal(el('timer').textContent,'00:03');
  const loss=saved();const safe=loss.cells.findIndex(c=>!c.mine&&!c.revealed);
  assert.ok(safe>=0);
  event('contextmenu',safe);
  const mine=loss.cells.findIndex(c=>c.mine);
  event('click',mine);assert.equal(saved().status,'lost');assert.equal(cell(safe).textContent,'×');
  assert.match(cell(mine).className,/exploded/);assert.equal(cell(mine).attrs['aria-disabled'],'true');
  event('click',safe);assert.equal(saved().status,'lost');
  el('restart').emit('click');assert.equal(saved().status,'ready');assert.equal(el('mode-value').textContent,'off');
  event('click',40);const win=saved();now=8750;
  for(let i=0;i<win.cells.length;i++)if(!win.cells[i].mine)event('click',i);
  assert.equal(saved().status,'won');
  assert.equal(JSON.parse(store.get('fieldwork.best.v1')).beginner,4750);
  assert.equal(el('best').textContent,'PERSONAL BEST 00:04');
  assert.equal(el('progress').style.width,'100%');
  assert.equal(cell(win.cells.findIndex(c=>c.mine)).textContent,'⚑');
  timer();assert.equal(el('timer').textContent,'00:04');
  window.emit('pagehide');assert.equal(saved().status,'won');
  assert.equal(el('board').emit('click'),false);
  const oldFocus=focused;el('board').emit('focusin');assert.equal(focused,oldFocus);
  assert.equal(el('board').emit('contextmenu'),false,'a non-cell context menu is not intercepted');
  assert.equal(el('board').emit('keydown',{key:'ArrowLeft'}),false,'the board background is not a cell');
  assert.equal(k(0,'Tab'),false,'unrelated keyboard navigation is not intercepted');
  const oldSave=store.get(key);
  localStorage.setItem=()=>{throw new Error('storage not available');};
  el('restart').emit('click');
  assert.match(el('storage-note').textContent,/Device storage is unavailable/);
  assert.equal(el('state-label').textContent,'Uncharted ground');
  event('click',40);
  assert.equal(el('state-label').textContent,'One square at a time');
  assert.equal(store.get(key),oldSave,'blocked persistence does not change the last saved field');

 } finally {
  Date.now=originalNow;globalThis.setInterval=originalInterval;Math.random=originalRandom;
  for(const name of ['document','window','localStorage'])delete globalThis[name];
 }
});
