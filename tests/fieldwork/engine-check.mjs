import test from "node:test";
import assert from "node:assert/strict";
import {createGame,reveal,flag,neighbors,elapsed,encode,decode,recordBest,decodeBest,seeded} from "../../src/game.ts";
test("protected opening and an illegal second revealed mine never become a valid save",()=>{
 const g=createGame("beginner"); flag(g,40);reveal(g,40,1000,seeded(42));assert.equal(g.status,"ready");
 flag(g,40);reveal(g,40,1000,seeded(42));
 assert.equal(g.status,"active");
 assert.equal(g.cells.filter(c=>c.mine).length,10);
 assert.ok([40,...neighbors(g,40)].every(i=>!g.cells[i].mine));
 const mines=g.cells.flatMap((c,i)=>c.mine?[i]:[]);
 reveal(g,mines[0],2000);assert.equal(g.status,"lost");assert.equal(elapsed(g,8000),1000);
 assert.equal(decode(encode(g,2000),50000)?.status,"lost");
 g.cells[mines[1]].revealed=true;assert.equal(decode(encode(g,2000),50000),null);
});
test("win survives restore and only improves a best-time record",()=>{
 const g=createGame("beginner");reveal(g,40,1000,seeded(42));
 g.cells.forEach((c,i)=>{if(!c.mine)reveal(g,i,3000)});
 assert.equal(g.status,"won");
 const restored=decode(encode(g,3000),60000);assert.ok(restored);
 assert.equal(elapsed(restored,80000),2000);
 assert.deepEqual(recordBest({},restored),{beginner:2000});
 assert.deepEqual(recordBest({beginner:1500},restored),{beginner:1500});
});


test("matching flags let a revealed number open its remaining neighbors",()=>{
 const g=createGame("beginner");
 reveal(g,40,1000,seeded(42));
 const i=g.cells.findIndex((c,j)=>c.revealed&&c.count>0&&neighbors(g,j).some(n=>!g.cells[n].mine&&!g.cells[n].revealed));
 assert.ok(i>=0);
 const adjacent=neighbors(g,i);
 const before=encode(g,1000);
 reveal(g,i,1000);
 assert.equal(encode(g,1000),before,"without matching flags a chord changes nothing");
 for(const n of adjacent)if(g.cells[n].mine)flag(g,n);
 reveal(g,i,1100);
 assert.ok(adjacent.filter(n=>!g.cells[n].mine).every(n=>g.cells[n].revealed));
 assert.ok(adjacent.filter(n=>g.cells[n].mine).every(n=>!g.cells[n].revealed));
});

test("ready, running, and terminal saves enforce their own invariants",()=>{
 const initial=createGame("beginner");
 flag(initial,0);
 const ready=encode(initial,900);
 assert.equal(decode(ready,1000)?.cells[0].flagged,true);
 for(const tamper of [
  s=>{s.version=2;},
  s=>{s.game.cells.pop();},
  s=>{s.game.cells[0].mine=true;},
  s=>{s.game.cells[1].count=1;},
  s=>{s.game.cells[2].revealed=true;},
  s=>{s.game.elapsedMs=1;},
  s=>{s.game.exploded=0;},
  s=>{s.game.elapsedMs=-1;},
  s=>{s.game.difficulty="unknown";},
 ]){const s=JSON.parse(ready);tamper(s);assert.equal(decode(JSON.stringify(s),1000),null);}
 reveal(initial,40,1000,seeded(42));
 const active=encode(initial,1600);
 const recovered=decode(active,9000);
 assert.equal(recovered?.startedAt,9000);
 assert.equal(elapsed(recovered,9400),1000);
 const mine=initial.cells.findIndex(c=>c.mine);
 for(const tamper of [
  g=>{g.status="won";},
  g=>{g.cells[mine].revealed=true;},
  g=>{g.exploded=mine;},
  g=>{g.cells[mine].mine=false;},
  g=>{g.cells.find(c=>c.revealed).count=8;},
  g=>{g.cells.find(c=>c.revealed).flagged=true;},
  g=>{g.cells.forEach(c=>{c.revealed=!c.mine;c.flagged=false;});},
 ]){const s=JSON.parse(active);tamper(s.game);assert.equal(decode(JSON.stringify(s),15000),null);}
});

test("best time restore keeps only supported difficulties and bounded times",()=>{
 assert.deepEqual(decodeBest('{"beginner":0,"intermediate":1000,"expert":31536000000,"other":10}'),
  {beginner:0,intermediate:1000,expert:31536000000});
 assert.deepEqual(decodeBest('{"beginner":-1,"intermediate":31536000001,"expert":1e400}'),{});
 assert.deepEqual(decodeBest('broken'),{});
});
